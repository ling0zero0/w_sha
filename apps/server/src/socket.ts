import {
  chatHistoryRequestSchema,
  clientPingSchema,
  type ChatMessage,
  type ClientToServerEvents,
  type PlayerId,
  type RoomActionFailure,
  type ServerToClientEvents
} from "@werewolf/shared";
import type { FastifyBaseLogger } from "fastify";
import type { Server as HttpServer } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { GameWrites } from "./game-writes.js";
import { Server } from "socket.io";
import { createServiceStatus } from "./app.js";
import { executeBotIntent } from "./bot-executor.js";
import { BotManager } from "./bot-manager.js";
import type { GameRuntime } from "./runtime.js";
import type { AiConfigStore } from "./ai/ai-config-store.js";
import type { AiAuditStore } from "./ai/ai-audit-store.js";
import type { ProviderRegistry } from "./ai/provider-registry.js";
import { BudgetLedger } from "./ai/budget-ledger.js";
import { LlmBotAdapter } from "./ai/llm-bot-adapter.js";
import { DeterministicBotAdapter } from "./bot-manager.js";
import type { TimedStage } from "./room.js";
import { invalidRequest, type GameSocketServer, type SocketData, type SocketHandlerContext } from "./socket/context.js";
import { registerHostHandlers } from "./socket/host-handlers.js";
import { registerPlayerHandlers } from "./socket/player-handlers.js";
import { ActionLedger } from "./socket/action-ledger.js";
import { createSocketOriginPolicy } from "./socket-origin.js";

const reconnectGraceMs = 15_000;

const stageTiming: Record<TimedStage, { minimumMs: number; maximumMs: number }> = {
  "role-reveal": { minimumMs: 5_000, maximumMs: 120_000 },
  wolf: { minimumMs: 10_000, maximumMs: 90_000 },
  seer: { minimumMs: 5_000, maximumMs: 30_000 },
  guard: { minimumMs: 5_000, maximumMs: 30_000 },
  witch: { minimumMs: 5_000, maximumMs: 30_000 },
  hunter: { minimumMs: 5_000, maximumMs: 30_000 },
  dawn: { minimumMs: 8_000, maximumMs: 8_000 },
  "last-words": { minimumMs: 10_000, maximumMs: 60_000 },
  "day-speech": { minimumMs: 10_000, maximumMs: 60_000 },
  "day-vote": { minimumMs: 8_000, maximumMs: 30_000 },
  "exile-result": { minimumMs: 8_000, maximumMs: 8_000 }
};

export interface AttachSocketServerOptions {
  server: HttpServer;
  logger: FastifyBaseLogger;
  runtime: GameRuntime;
  gameDatabase?: DatabaseSync;
  persistSnapshot?: () => void;
  automaticPhaseProgression?: boolean;
  stageTimingOverrides?: Partial<Record<TimedStage, { minimumMs: number; maximumMs: number }>>;
  aiServices?: {
    store: AiConfigStore;
    providers: ProviderRegistry;
    auditStore?: AiAuditStore;
    budgetLedger?: BudgetLedger;
    gameTokenBudget?: number;
  };
  additionalSocketOrigins?: readonly string[];
  actionLedger?: ActionLedger;
}

export function attachSocketServer(options: AttachSocketServerOptions) {
  const {
    server,
    logger,
    runtime,
    persistSnapshot = () => undefined,
    automaticPhaseProgression = false,
    stageTimingOverrides = {},
    aiServices,
    additionalSocketOrigins = [],
    actionLedger: providedActionLedger
  } = options;
  if (automaticPhaseProgression) runtime.room.enableDeferredStageAdvancement();
  const activeStageTiming = { ...stageTiming, ...stageTimingOverrides };
  const socketOriginPolicy = createSocketOriginPolicy({
    publicAddress: runtime.room.localAddress,
    publicPort: runtime.room.webPort,
    additionalOrigins: additionalSocketOrigins
  });
  const io: GameSocketServer = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(server, {
    cors: {
      origin: (origin, callback) => {
        callback(null, socketOriginPolicy.isAllowed(origin));
      },
      credentials: false
    },
    allowRequest: (request, callback) => {
      const origin = request.headers.origin;
      const allowed = socketOriginPolicy.isAllowed(origin);
      if (!allowed) logger.warn({ origin }, "socket connection rejected by origin policy");
      callback(null, allowed);
    }
  });
  const offlineTimers = new Map<PlayerId, NodeJS.Timeout>();
  const deferredOfflineSpeakers = new Map<PlayerId, string>();
  let disposed = false;
  let disposal: Promise<void> | null = null;
  const backgroundRetries = new Set<NodeJS.Timeout>();
  const aiBudgetLedger = aiServices?.budgetLedger ?? new BudgetLedger();
  let activeAiGameId = runtime.room.getGameSessionId();
  const actionLedger = providedActionLedger ?? new ActionLedger();
  const writes = new GameWrites(options.gameDatabase, runtime, persistSnapshot, (error) => logger.error({ err: error }, "game state write or delivery failed"));
  let botManager: BotManager | null = null;
  let phaseTimer: NodeJS.Timeout | null = null;
  let scheduledStageKey: string | null = runtime.isPhasePaused() ? runtime.room.getTimedStageKey() : null;

  function clearPhaseTimer(): void {
    if (phaseTimer) clearTimeout(phaseTimer);
    phaseTimer = null;
  }

  function runBackground(work: () => void): void {
    if (disposed) return;
    try {
      writes.run(work);
    } catch {
      const retry = setTimeout(() => {
        backgroundRetries.delete(retry);
        runBackground(work);
      }, 1_000);
      backgroundRetries.add(retry);
      retry.unref();
    }
  }

  function schedulePhaseTimeout(): void {
    if (disposed) return;
    if (!runtime.isPhasePaused()) {
      for (const [playerId, stageKey] of deferredOfflineSpeakers) {
        deferredOfflineSpeakers.delete(playerId);
        writes.onRollback(() => deferredOfflineSpeakers.set(playerId, stageKey));
        if (runtime.room.getTimedStageKey() !== stageKey || !runtime.room.isCurrentSpeaker(playerId)) continue;
        if (runtime.room.getHostView().players.find((player) => player.id === playerId)?.connection !== "offline") continue;
        runtime.room.skipCurrentDayStage();
        syncPhaseClock();
        return;
      }
    }
    writes.afterCommit(armPhaseTimeout);
  }

  function armPhaseTimeout(): void {
    clearPhaseTimer();
    if (disposed) return;
    const stage = runtime.room.getTimedStage();
    const stageKey = runtime.room.getTimedStageKey();
    const clock = runtime.phaseClock.view();
    if (!stage || !stageKey || clock.status !== "running") return;
    const timing = activeStageTiming[stage];
    const minimumRemainingThreshold = timing.maximumMs - timing.minimumMs;
    const completed = runtime.room.isTimedStageComplete();
    const delayMs = completed ? Math.max(0, clock.remainingMs - minimumRemainingThreshold) : clock.remainingMs;
    const advanceStage = () => {
      if (disposed || runtime.room.getTimedStageKey() !== stageKey) return;
      const currentClock = runtime.phaseClock.view();
      if (currentClock.status !== "running") return;
      const minimumReached = currentClock.remainingMs <= minimumRemainingThreshold;
      if (runtime.room.isTimedStageComplete() && minimumReached) {
        runtime.room.advanceCompletedTimedStage();
      } else if (currentClock.remainingMs === 0) {
        runtime.room.skipCurrentTimedStage();
      } else {
        schedulePhaseTimeout();
        return;
      }
      syncPhaseClock();
      emitLobbyViews();
      emitPublicGameState();
    };
    phaseTimer = setTimeout(() => runBackground(advanceStage), delayMs);
    phaseTimer.unref();
  }

  function syncPhaseClock(): void {
    if (disposed) return;
    const stage = runtime.room.getTimedStage();
    const stageKey = runtime.room.getTimedStageKey();
    const priorStageKey = scheduledStageKey;
    writes.onRollback(() => { scheduledStageKey = priorStageKey; });
    if (!stage || !stageKey) {
      scheduledStageKey = null;
      writes.afterCommit(clearPhaseTimer);
      if (runtime.phaseClock.view().status !== "idle") runtime.phaseClock.forceEnd();
      return;
    }
    if (stageKey !== scheduledStageKey) {
      scheduledStageKey = stageKey;
      runtime.phaseClock.start(activeStageTiming[stage].maximumMs);
    }
    schedulePhaseTimeout();
  }

  function nightActionPaused(): RoomActionFailure | null {
    return runtime.isPhasePaused()
      ? {
          ok: false,
          code: "INVALID_PHASE_CONTROL",
          message: "当前阶段已暂停，暂时不能操作"
        }
      : null;
  }

  function clearOfflineTimer(playerId: PlayerId): void {
    writes.afterCommit(() => {
      const timer = offlineTimers.get(playerId);
      if (timer) clearTimeout(timer);
      offlineTimers.delete(playerId);
      deferredOfflineSpeakers.delete(playerId);
    });
  }

  function emitLobbyViews(): void {
    emitHostLobbyView();
    writes.afterCommit(() => {
      for (const playerId of runtime.room.getPlayerIds()) {
        const view = runtime.room.getPlayerView(playerId);
        if (view) io.to(`player:${playerId}`).emit("player:state", view);
      }
      botManager?.notify();
    });
  }

  function emitHostLobbyView(): void {
    writes.save();
    writes.afterCommit(syncAiBudgetScope);
    writes.afterCommit(() => io.to("host").emit("host:state", runtime.room.getHostView()));
  }

  function emitPublicGameState(): void {
    writes.save();
    writes.afterCommit(syncAiBudgetScope);
    writes.afterCommit(() => {
      const state = runtime.getPublicGameState();
      io.to("host").emit("game:public-state", state);
      for (const playerId of runtime.room.getPlayerIds()) io.to(`player:${playerId}`).emit("game:public-state", state);
    });
  }

  function syncAiBudgetScope(): void {
    const currentGameId = runtime.room.getGameSessionId();
    if (activeAiGameId && activeAiGameId !== currentGameId) {
      aiBudgetLedger.clearGame(activeAiGameId);
    }
    activeAiGameId = currentGameId;
  }

  function emitChatMessage(message: ChatMessage): void {
    writes.save();
    writes.afterCommit(() => {
      if (message.channel === "day-public" || message.channel === "system") io.to("host").emit("chat:message", message);
      for (const playerId of runtime.room.getChatRecipientIds(message.channel)) io.to(`player:${playerId}`).emit("chat:message", message);
      botManager?.notify();
    });
  }

  const handlerContext: SocketHandlerContext = {
    automaticPhaseProgression,
    actionLedger,
    io,
    runtime,
    writes,
    clearOfflineTimer,
    clearPhaseTimer: () => writes.afterCommit(clearPhaseTimer),
    emitChatMessage,
    emitHostLobbyView,
    emitLobbyViews,
    emitPublicGameState,
    nightActionPaused,
    notifyBots: (force = false) => writes.afterCommit(() => botManager?.notify(force)),
    schedulePhaseTimeout,
    syncPhaseClock
  };

  botManager = new BotManager({
    room: runtime.room,
    execute: (playerId, intent, expectedRevision) => {
      if (disposed) return false;
      let accepted = false;
      runBackground(() => {
        const result = executeBotIntent(runtime.room, playerId, intent, expectedRevision, runtime.isPhasePaused());
        if (!result.accepted) return;
        if (result.chatMessage) emitChatMessage(result.chatMessage);
        syncPhaseClock();
        emitLobbyViews();
        emitPublicGameState();
        accepted = true;
      });
      return accepted;
    },
    adapterFactory: (kind, playerId, botProfileId, lockedConfiguration) => {
      if (kind !== "llm" || !botProfileId || !aiServices) {
        return new DeterministicBotAdapter(kind);
      }
      return new LlmBotAdapter({
        playerId,
        botProfileId,
        gameId: () => runtime.room.getGameSessionId() ?? runtime.room.roomCode,
        store: aiServices.store,
        providers: aiServices.providers,
        budgetLedger: aiBudgetLedger,
        ...(aiServices.auditStore ? { auditStore: aiServices.auditStore } : {}),
        ...(aiServices.gameTokenBudget === undefined ? {} : { gameTokenBudget: aiServices.gameTokenBudget }),
        ...(lockedConfiguration ? { lockedConfiguration } : {}),
        onConfigurationLocked: (lock) => {
          writes.run(() => {
            runtime.room.lockBotConfiguration(playerId, lock);
            writes.save();
          });
        },
        onFallback: (reason, modelErrorCode) => logger.warn({ playerId, reason, modelErrorCode }, "LLM bot used deterministic fallback")
      });
    },
    onError: (error, playerId) => {
      logger.warn({ error, playerId }, "bot decision failed");
    }
  });
  botManager.notify();
  function dispose(): Promise<void> {
    if (disposal) return disposal;
    disposed = true;
    clearPhaseTimer();
    for (const timer of offlineTimers.values()) clearTimeout(timer);
    offlineTimers.clear();
    deferredOfflineSpeakers.clear();
    for (const retry of backgroundRetries) clearTimeout(retry);
    backgroundRetries.clear();
    disposal = botManager?.dispose() ?? Promise.resolve();
    if (!providedActionLedger) actionLedger.close();
    return disposal;
  }
  const closeSocketServer = io.close.bind(io);
  io.close = async (callback) => {
    const cleanup = dispose();
    await Promise.all([cleanup, closeSocketServer(callback)]);
  };
  server.once("close", () => {
    void dispose();
  });

  io.on("connection", (socket) => {
    socket.data.isHost = socket.handshake.auth.hostSession === runtime.hostSession;
    if (socket.data.isHost) socket.join("host");

    logger.info({ socketId: socket.id, isHost: socket.data.isHost }, "socket connected");
    socket.emit("system:ready", createServiceStatus());
    if (socket.data.isHost) {
      socket.emit("host:state", runtime.room.getHostView());
      socket.emit("game:public-state", runtime.getPublicGameState());
    }

    socket.on("system:ping", (rawPayload) => {
      const result = clientPingSchema.safeParse(rawPayload);
      if (!result.success) {
        logger.warn({ socketId: socket.id }, "invalid socket ping ignored");
        return;
      }
      socket.emit("system:pong", { sentAt: result.data.sentAt, receivedAt: Date.now() });
    });

    socket.on("chat:history", (rawPayload, ack) => {
      if (typeof ack !== "function") return;
      try {
        const payload = chatHistoryRequestSchema.parse(rawPayload);
        const reader = socket.data.isHost
          ? { kind: "host" as const }
          : socket.data.playerId
            ? { kind: "player" as const, playerId: socket.data.playerId }
            : null;
        if (!reader) {
          return ack({
            ok: false,
            code: "INVALID_RECONNECT_CREDENTIALS",
            message: "玩家会话无效，请重新连接"
          });
        }
        ack(runtime.room.getChatHistory(reader, payload.afterSequence, payload.limit));
      } catch (error) {
        ack(invalidRequest(error));
      }
    });

    registerPlayerHandlers(socket, handlerContext);
    registerHostHandlers(socket, handlerContext);

    socket.on("disconnect", (reason) => runBackground(() => {
      if (disposed) return;
      const changedPlayer = runtime.room.setReconnecting(socket.id);
      const pendingTakeover = socket.data.pendingTakeover;
      const preservedTakeoverRequestId = pendingTakeover?.actionId ? pendingTakeover.requestId : null;
      const removedTakeoverRequest = runtime.room.cancelTakeoverRequests(socket.id, preservedTakeoverRequestId);
      if (changedPlayer) {
        emitLobbyViews();
        clearOfflineTimer(changedPlayer);
        const markOffline = () => {
          if (disposed) return;
          if (runtime.room.setOffline(changedPlayer, socket.id)) {
            if (runtime.room.isCurrentSpeaker(changedPlayer)) {
              const stageKey = runtime.room.getTimedStageKey();
              if (runtime.isPhasePaused() && stageKey) {
                writes.afterCommit(() => deferredOfflineSpeakers.set(changedPlayer, stageKey));
              } else {
                runtime.room.skipCurrentDayStage();
                syncPhaseClock();
                emitPublicGameState();
              }
            }
            emitLobbyViews();
          }
        };
        writes.afterCommit(() => {
          const timer = setTimeout(() => {
            offlineTimers.delete(changedPlayer);
            runBackground(markOffline);
          }, reconnectGraceMs);
          timer.unref();
          offlineTimers.set(changedPlayer, timer);
        });
      }
      if (!changedPlayer && removedTakeoverRequest) emitLobbyViews();
      logger.info({ socketId: socket.id, reason }, "socket disconnected");
    }));
  });

  return io;
}
