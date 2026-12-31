import {
  hostAddBotRequestSchema,
  hostFillBotsRequestSchema,
  hostAdjustPhaseTimeRequestSchema,
  hostCorrectPlayerLifeRequestSchema,
  hostMovePlayerRequestSchema,
  hostPlayerRequestSchema,
  hostReorderPlayersRequestSchema,
  hostResolveTakeoverRequestSchema,
  hostUpdateChatModeRequestSchema,
  hostUpdatePhaseDurationsRequestSchema,
  roleConfigurationSchema
} from "@werewolf/shared";
import { z } from "zod";
import { fillRuleBots } from "../room/fill-bots.js";
import { handleHostActionRequest, playerLifecycleActionScope, type GameSocket, type SocketHandlerContext } from "./context.js";

const emptyActionSchema = z.object({}).strict();

export function registerHostHandlers(socket: GameSocket, context: SocketHandlerContext): void {
  const {
    actionLedger,
    automaticPhaseProgression,
    clearOfflineTimer,
    clearPhaseTimer,
    emitHostLobbyView,
    emitLobbyViews,
    emitPublicGameState,
    io,
    notifyBots,
    runtime,
    schedulePhaseTimeout,
    syncPhaseClock,
    writes
  } = context;

  socket.on("host:refresh-join", (rawPayloadOrAck, maybeAck) => {
    const ack = typeof rawPayloadOrAck === "function" ? rawPayloadOrAck : maybeAck;
    if (typeof ack !== "function") return;
    const rawPayload = typeof rawPayloadOrAck === "function" ? {} : rawPayloadOrAck;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      emptyActionSchema,
      "host:refresh-join",
      context,
      ack,
      () => ({ ok: true, data: runtime.room.refreshJoinToken() }),
      emitLobbyViews
    );
  });

  socket.on("host:move-player", (rawPayload, ack) => {
    if (typeof ack !== "function") return;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      hostMovePlayerRequestSchema,
      "host:move-player",
      context,
      ack,
      (payload) => runtime.room.movePlayer(payload.playerId, payload.direction),
      emitLobbyViews
    );
  });

  socket.on("host:reorder-players", (rawPayload, ack) => {
    if (typeof ack !== "function") return;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      hostReorderPlayersRequestSchema,
      "host:reorder-players",
      context,
      ack,
      (payload) => runtime.room.reorderPlayers(payload.playerIds),
      emitLobbyViews
    );
  });

  socket.on("host:remove-player", (rawPayload, ack) => {
    if (typeof ack !== "function") return;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      hostPlayerRequestSchema,
      "host:remove-player",
      context,
      ack,
      (payload) => {
        const result = runtime.room.removePlayer(payload.playerId);
        if (!result.ok) return result;
        writes.afterCommit(() => {
          if (result.data.socketId) {
            io.to(result.data.socketId).emit("player:removed", { message: "你已被主机移出房间" });
            io.sockets.sockets.get(result.data.socketId)?.disconnect(true);
          }
        });
        return { ok: true, data: result.data.view };
      },
      emitLobbyViews
    );
  });

  socket.on("host:depart-player", (rawPayload, ack) => {
    if (typeof ack !== "function") return;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      hostPlayerRequestSchema,
      "host:depart-player",
      context,
      ack,
      (payload) => {
        const result = runtime.departPlayer(payload.playerId);
        if (!result.ok) return result;
        clearOfflineTimer(payload.playerId);
        writes.afterCommit(() => {
          for (const takeoverSocketId of result.data.takeoverSocketIds) {
            io.to(takeoverSocketId).emit("player:takeover-rejected", { message: "该玩家已被主机判定离场，接管申请已取消" });
          }
          if (result.data.socketId) {
            io.to(result.data.socketId).emit("player:departed", { message: "主机已将你判定为离场" });
            io.sockets.sockets.get(result.data.socketId)?.disconnect(true);
          }
        });
        return { ok: true, data: result.data.view };
      },
      () => {
        syncPhaseClock();
        emitLobbyViews();
        emitPublicGameState();
      }
    );
  });

  socket.on("host:correct-player-life", (rawPayload, ack) => {
    if (typeof ack !== "function") return;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      hostCorrectPlayerLifeRequestSchema,
      "host:correct-player-life",
      context,
      ack,
      (payload) => {
        const result = runtime.correctPlayerLife(payload.playerId, payload.alive);
        return result.ok ? { ok: true, data: result.data.view } : result;
      },
      () => {
        syncPhaseClock();
        emitLobbyViews();
        emitPublicGameState();
      }
    );
  });

  socket.on("host:resolve-takeover", (rawPayload, ack) => {
    if (typeof ack !== "function") return;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      hostResolveTakeoverRequestSchema,
      "host:resolve-takeover",
      context,
      ack,
      (payload) => {
        const delivery = runtime.room.getTakeoverDelivery(payload.requestId);
        const updateMetadata = delivery?.actionId ? actionLedger.prepareMetadataUpdate(playerLifecycleActionScope, delivery.actionId) : null;
        if (payload.approved && delivery && !io.sockets.sockets.has(delivery.socketId) && !updateMetadata) {
          return { ok: false, code: "TAKEOVER_REQUEST_NOT_FOUND", message: "离线接管申请已过期，请拒绝此申请并让新设备重新申请" };
        }
        const result = runtime.room.resolveTakeover(payload.requestId, payload.approved);
        if (!result.ok) return result;
        updateMetadata?.({
          kind: "takeover",
          requestId: payload.requestId,
          state: result.data.approved ? "approved" : "rejected",
          session: result.data.session
        });
        writes.afterCommit(() => {
          const requestSocket = io.sockets.sockets.get(result.data.requestSocketId);
          if (requestSocket?.data.pendingTakeover?.requestId === payload.requestId) delete requestSocket.data.pendingTakeover;
          if (result.data.approved && result.data.session) {
            const playerId = result.data.session.lobby.selfId;
            clearOfflineTimer(playerId);
            if (requestSocket) {
              requestSocket.data.playerId = playerId;
              requestSocket.join(`player:${playerId}`);
              requestSocket.emit("player:takeover-approved", result.data.session);
              requestSocket.emit("game:public-state", runtime.getPublicGameState());
            }
            if (result.data.replacedSocketId) {
              const replacedSocket = io.sockets.sockets.get(result.data.replacedSocketId);
              replacedSocket?.emit("player:session-replaced", { message: "主机已批准其他设备接管此玩家" });
              replacedSocket?.disconnect(true);
            }
          } else {
            requestSocket?.emit("player:takeover-rejected", { message: "主机拒绝了设备接管申请" });
          }
        });
        return { ok: true, data: result.data.view };
      },
      emitLobbyViews
    );
  });

  socket.on("host:update-role-configuration", (rawPayload, ack) => {
    if (typeof ack !== "function") return;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      roleConfigurationSchema,
      "host:update-role-configuration",
      context,
      ack,
      (payload) => runtime.room.updateRoleConfiguration(payload),
      emitHostLobbyView
    );
  });

  socket.on("host:update-chat-mode", (rawPayload, ack) => {
    if (typeof ack !== "function") return;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      hostUpdateChatModeRequestSchema,
      "host:update-chat-mode",
      context,
      ack,
      (payload) => runtime.room.updateChatMode(payload.chatMode),
      emitLobbyViews
    );
  });

  socket.on("host:update-phase-durations", (rawPayload, ack) => {
    if (typeof ack !== "function") return;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      hostUpdatePhaseDurationsRequestSchema,
      "host:update-phase-durations",
      context,
      ack,
      (payload) => runtime.room.updatePhaseDurations(payload.phaseDurations),
      emitHostLobbyView
    );
  });

  socket.on("host:add-bot", (rawPayload, ack) => {
    if (typeof ack !== "function") return;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      hostAddBotRequestSchema,
      "host:add-bot",
      context,
      ack,
      (payload) => runtime.room.addBot(payload),
      emitLobbyViews
    );
  });

  socket.on("host:fill-bots", (rawPayload, ack) => {
    if (typeof ack !== "function") return;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      hostFillBotsRequestSchema,
      "host:fill-bots",
      context,
      ack,
      (payload) => fillRuleBots(runtime.room, payload.targetPlayerCount),
      emitLobbyViews
    );
  });

  socket.on("host:start-game", (rawPayloadOrAck, maybeAck) => {
    const ack = typeof rawPayloadOrAck === "function" ? rawPayloadOrAck : maybeAck;
    if (typeof ack !== "function") return;
    const rawPayload = typeof rawPayloadOrAck === "function" ? {} : rawPayloadOrAck;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      emptyActionSchema,
      "host:start-game",
      context,
      ack,
      () => {
        const pendingTakeovers = runtime.room.getHostView().takeoverRequests.flatMap((request) => {
          const delivery = runtime.room.getTakeoverDelivery(request.id);
          return delivery ? [{ requestId: request.id, ...delivery }] : [];
        });
        const result = runtime.room.startGame();
        if (!result.ok) return result;

        for (const request of pendingTakeovers) {
          const updateMetadata = request.actionId
            ? actionLedger.prepareMetadataUpdate(playerLifecycleActionScope, request.actionId)
            : null;
          updateMetadata?.({
            kind: "takeover",
            requestId: request.requestId,
            state: "rejected",
            message: "对局已开始，设备接管申请已取消"
          });
          writes.afterCommit(() => {
            const requester = io.sockets.sockets.get(request.socketId);
            if (requester?.data.pendingTakeover?.requestId === request.requestId) {
              delete requester.data.pendingTakeover;
            }
            requester?.emit("player:takeover-rejected", { message: "对局已开始，设备接管申请已取消" });
          });
        }
        return result;
      },
      (result) => {
        if (automaticPhaseProgression && result.ok) syncPhaseClock();
        emitLobbyViews();
        emitPublicGameState();
      }
    );
  });

  socket.on("host:continue-from-dawn", (rawPayloadOrAck, maybeAck) => {
    const ack = typeof rawPayloadOrAck === "function" ? rawPayloadOrAck : maybeAck;
    if (typeof ack !== "function") return;
    const rawPayload = typeof rawPayloadOrAck === "function" ? {} : rawPayloadOrAck;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      emptyActionSchema,
      "host:continue-from-dawn",
      context,
      ack,
      () => context.phasePaused() ?? runtime.room.continueFromDawn(),
      () => {
        syncPhaseClock();
        emitLobbyViews();
        emitPublicGameState();
      }
    );
  });

  socket.on("host:continue-from-exile", (rawPayloadOrAck, maybeAck) => {
    const ack = typeof rawPayloadOrAck === "function" ? rawPayloadOrAck : maybeAck;
    if (typeof ack !== "function") return;
    const rawPayload = typeof rawPayloadOrAck === "function" ? {} : rawPayloadOrAck;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      emptyActionSchema,
      "host:continue-from-exile",
      context,
      ack,
      () => context.phasePaused() ?? runtime.room.continueFromExile(),
      () => {
        syncPhaseClock();
        emitLobbyViews();
        emitPublicGameState();
      }
    );
  });

  socket.on("host:play-again", (rawPayloadOrAck, maybeAck) => {
    const ack = typeof rawPayloadOrAck === "function" ? rawPayloadOrAck : maybeAck;
    if (typeof ack !== "function") return;
    const rawPayload = typeof rawPayloadOrAck === "function" ? {} : rawPayloadOrAck;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      emptyActionSchema,
      "host:play-again",
      context,
      ack,
      () => runtime.room.playAgain(),
      () => {
        syncPhaseClock();
        emitLobbyViews();
        emitPublicGameState();
      }
    );
  });

  socket.on("host:return-to-lobby", (rawPayloadOrAck, maybeAck) => {
    const ack = typeof rawPayloadOrAck === "function" ? rawPayloadOrAck : maybeAck;
    if (typeof ack !== "function") return;
    const rawPayload = typeof rawPayloadOrAck === "function" ? {} : rawPayloadOrAck;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      emptyActionSchema,
      "host:return-to-lobby",
      context,
      ack,
      () => runtime.room.returnToLobby(),
      () => {
        syncPhaseClock();
        emitLobbyViews();
        emitPublicGameState();
      }
    );
  });

  socket.on("host:pause-phase", (rawPayloadOrAck, maybeAck) => {
    const ack = typeof rawPayloadOrAck === "function" ? rawPayloadOrAck : maybeAck;
    if (typeof ack !== "function") return;
    const rawPayload = typeof rawPayloadOrAck === "function" ? {} : rawPayloadOrAck;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      emptyActionSchema,
      "host:pause-phase",
      context,
      ack,
      () => runtime.pausePhase(),
      () => {
        clearPhaseTimer();
        notifyBots(true);
        emitPublicGameState();
        emitLobbyViews();
      }
    );
  });

  socket.on("host:resume-phase", (rawPayloadOrAck, maybeAck) => {
    const ack = typeof rawPayloadOrAck === "function" ? rawPayloadOrAck : maybeAck;
    if (typeof ack !== "function") return;
    const rawPayload = typeof rawPayloadOrAck === "function" ? {} : rawPayloadOrAck;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      emptyActionSchema,
      "host:resume-phase",
      context,
      ack,
      () => runtime.resumePhase(),
      () => {
        schedulePhaseTimeout();
        notifyBots(true);
        emitPublicGameState();
        emitLobbyViews();
      }
    );
  });

  socket.on("host:adjust-phase-time", (rawPayload, ack) => {
    if (typeof ack !== "function") return;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      hostAdjustPhaseTimeRequestSchema,
      "host:adjust-phase-time",
      context,
      ack,
      (payload) => runtime.adjustPhaseTime(payload.deltaMs),
      () => {
        schedulePhaseTimeout();
        emitPublicGameState();
      }
    );
  });

  socket.on("host:force-end-phase", (rawPayloadOrAck, maybeAck) => {
    const ack = typeof rawPayloadOrAck === "function" ? rawPayloadOrAck : maybeAck;
    if (typeof ack !== "function") return;
    const rawPayload = typeof rawPayloadOrAck === "function" ? {} : rawPayloadOrAck;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      emptyActionSchema,
      "host:force-end-phase",
      context,
      ack,
      () => runtime.forceEndPhase(),
      () => {
        clearPhaseTimer();
        syncPhaseClock();
        emitLobbyViews();
        emitPublicGameState();
      }
    );
  });

  socket.on("host:skip-night-phase", (rawPayloadOrAck, maybeAck) => {
    const ack = typeof rawPayloadOrAck === "function" ? rawPayloadOrAck : maybeAck;
    if (typeof ack !== "function") return;
    const rawPayload = typeof rawPayloadOrAck === "function" ? {} : rawPayloadOrAck;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      emptyActionSchema,
      "host:skip-night-phase",
      context,
      ack,
      () => runtime.skipNightPhase(),
      () => {
        syncPhaseClock();
        emitLobbyViews();
        emitPublicGameState();
      }
    );
  });

  socket.on("host:skip-day-phase", (rawPayloadOrAck, maybeAck) => {
    const ack = typeof rawPayloadOrAck === "function" ? rawPayloadOrAck : maybeAck;
    if (typeof ack !== "function") return;
    const rawPayload = typeof rawPayloadOrAck === "function" ? {} : rawPayloadOrAck;
    handleHostActionRequest(
      socket.data.isHost,
      rawPayload,
      emptyActionSchema,
      "host:skip-day-phase",
      context,
      ack,
      () => runtime.skipDayPhase(),
      () => {
        syncPhaseClock();
        emitLobbyViews();
        emitPublicGameState();
      }
    );
  });
}
