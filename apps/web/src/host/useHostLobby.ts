import {
  hostBootstrapSchema,
  type ChatMode,
  type ChatMessage,
  type ClientToServerEvents,
  type HostAddBotRequest,
  type HostLobbyView,
  type PhaseDurations,
  type PlayerId,
  type PublicGameState,
  type RoleConfiguration,
  type RoomActionResult,
  type ServerToClientEvents
} from "@werewolf/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { createActionId } from "../socket/action-id";
import { isRevisionCurrent } from "../shared/state-revision";

type ConnectionState = "checking" | "connected" | "disconnected";

interface HostLobbyState {
  api: ConnectionState;
  socket: ConnectionState;
  lobby: HostLobbyView | null;
  game: PublicGameState | null;
  error: string;
}

const initialState: HostLobbyState = {
  api: "checking",
  socket: "checking",
  lobby: null,
  game: null,
  error: ""
};

type HostSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

type HostLobbyActionEvent =
  | "host:refresh-join"
  | "host:add-bot"
  | "host:move-player"
  | "host:reorder-players"
  | "host:remove-player"
  | "host:correct-player-life"
  | "host:resolve-takeover"
  | "host:update-role-configuration"
  | "host:update-chat-mode"
  | "host:update-phase-durations"
  | "host:start-game"
  | "host:continue-from-dawn"
  | "host:continue-from-exile"
  | "host:play-again"
  | "host:return-to-lobby"
  | "host:fill-bots";

type HostGameActionEvent =
  | "host:pause-phase"
  | "host:resume-phase"
  | "host:adjust-phase-time"
  | "host:force-end-phase"
  | "host:skip-night-phase"
  | "host:skip-day-phase";

const authTimeoutMs = 5_000;
const reconnectDelayMs = 250;

function appendMessage(messages: ChatMessage[], message: ChatMessage): ChatMessage[] {
  return mergeMessages(messages, [message]);
}

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const messages = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) {
    if (!messages.has(message.id)) messages.set(message.id, message);
  }
  return [...messages.values()].sort((left, right) => left.sequence - right.sequence);
}

function lastSequence(messages: ChatMessage[]): number {
  return messages.reduce((latest, message) => Math.max(latest, message.sequence), 0);
}

function mergeHostLobby(current: HostLobbyView | null, incoming: HostLobbyView, startsNewView: boolean): HostLobbyView {
  if (current && !startsNewView && !isRevisionCurrent(current.revision, incoming.revision)) return current;
  if (startsNewView || !current) return incoming;
  return {
    ...incoming,
    publicChat: {
      ...incoming.publicChat,
      messages: mergeMessages(current.publicChat.messages, incoming.publicChat.messages)
    }
  };
}

export function useHostLobby() {
  const [state, setState] = useState(initialState);
  const socketRef = useRef<HostSocket | null>(null);
  const authenticatedRef = useRef(false);
  const generationRef = useRef(0);
  const disposedRef = useRef(false);
  const chatSessionRef = useRef<string | null>(null);
  const chatCursorRef = useRef(0);
  const replayLoadedRef = useRef(false);

  const isCurrentSession = useCallback(
    (generation: number, socket: HostSocket) =>
      !disposedRef.current && generationRef.current === generation && socketRef.current === socket,
    []
  );

  useEffect(() => {
    disposedRef.current = false;
    let bootstrapController: AbortController | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let authTimer: ReturnType<typeof setTimeout> | null = null;

    const clearReconnectTimer = () => {
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      reconnectTimer = null;
    };

    const clearAuthTimer = () => {
      if (authTimer !== null) clearTimeout(authTimer);
      authTimer = null;
    };

    const resetChatHistory = () => {
      chatSessionRef.current = null;
      chatCursorRef.current = 0;
      replayLoadedRef.current = false;
    };

    const isCurrentGeneration = (generation: number) => !disposedRef.current && generationRef.current === generation;

    const mergeHistory = (generation: number, socket: HostSocket, messages: ChatMessage[], clearExisting: boolean) => {
      if (!isCurrentSession(generation, socket)) return;
      const publicMessages = messages.filter((message) => message.channel === "day-public" || message.channel === "system");
      setState((current) =>
        current.lobby
          ? {
              ...current,
              lobby: {
                ...current.lobby,
                publicChat: {
                  ...current.lobby.publicChat,
                  messages: mergeMessages(clearExisting ? [] : current.lobby.publicChat.messages, publicMessages)
                }
              }
            }
          : current
      );
    };

    const requestHistory = (socket: HostSocket, generation: number, view: HostLobbyView, fromStart = false) => {
      if (!isCurrentSession(generation, socket) || !authenticatedRef.current) return;
      if (view.phase === "lobby" || (fromStart && replayLoadedRef.current)) return;
      const initialAfterSequence = fromStart ? 0 : Math.max(chatCursorRef.current, lastSequence(view.publicChat.messages));

      const requestPage = (afterSequence: number, clearExisting: boolean) => {
        if (!isCurrentSession(generation, socket) || !authenticatedRef.current) return;
        socket.emit("chat:history", { afterSequence, limit: 100 }, (result) => {
          if (!isCurrentSession(generation, socket) || !authenticatedRef.current) return;
          if (!result.ok) {
            setState((current) => ({ ...current, error: result.message }));
            return;
          }

          const sessionChanged = chatSessionRef.current !== null && chatSessionRef.current !== result.data.sessionId;
          chatSessionRef.current = result.data.sessionId;
          if (sessionChanged && afterSequence > 0) {
            chatCursorRef.current = 0;
            replayLoadedRef.current = false;
            mergeHistory(generation, socket, [], true);
            requestPage(0, true);
            return;
          }

          mergeHistory(generation, socket, result.data.messages, clearExisting || sessionChanged);
          const pageCursor = result.data.messages.at(-1)?.sequence ?? afterSequence;
          chatCursorRef.current = result.data.hasMore ? pageCursor : Math.max(pageCursor, result.data.latestSequence);

          if (result.data.hasMore) {
            requestPage(pageCursor, false);
          } else if (fromStart) {
            replayLoadedRef.current = true;
          }
        });
      };

      requestPage(initialAfterSequence, fromStart);
    };

    const applyLobbyView = (socket: HostSocket, generation: number, lobby: HostLobbyView) => {
      if (!isCurrentSession(generation, socket)) return;
      setState((current) => {
        const startsNewView = lobby.phase === "lobby" || (current.lobby?.phase === "game-over" && lobby.phase !== "game-over");
        if (startsNewView) resetChatHistory();
        return {
          ...current,
          lobby: mergeHostLobby(current.lobby, lobby, startsNewView),
          error: ""
        };
      });
      requestHistory(socket, generation, lobby, lobby.phase === "game-over");
    };

    const scheduleReconnect = (generation: number) => {
      if (!isCurrentGeneration(generation) || reconnectTimer !== null) return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!isCurrentGeneration(generation)) return;
        void authenticate();
      }, reconnectDelayMs);
    };

    const armAuthTimeout = (socket: HostSocket, generation: number) => {
      clearAuthTimer();
      authTimer = setTimeout(() => {
        authTimer = null;
        if (!isCurrentSession(generation, socket) || authenticatedRef.current) return;
        authenticatedRef.current = false;
        setState((current) => ({ ...current, socket: "disconnected" }));
        socket.disconnect();
        scheduleReconnect(generation);
      }, authTimeoutMs);
    };

    const openSocket = (generation: number, sessionToken: string) => {
      if (!isCurrentGeneration(generation)) return;
      const socket: HostSocket = io({
        auth: { hostSession: sessionToken },
        transports: ["websocket", "polling"],
        autoConnect: false,
        reconnection: false
      });
      socketRef.current = socket;
      authenticatedRef.current = false;

      socket.on("connect", () => {
        if (!isCurrentSession(generation, socket)) return;
        armAuthTimeout(socket, generation);
      });
      socket.on("connect_error", () => {
        if (!isCurrentSession(generation, socket)) return;
        authenticatedRef.current = false;
        setState((current) => ({ ...current, socket: "disconnected" }));
        scheduleReconnect(generation);
      });
      socket.on("disconnect", () => {
        if (!isCurrentSession(generation, socket)) return;
        clearAuthTimer();
        authenticatedRef.current = false;
        setState((current) => ({ ...current, socket: "disconnected" }));
        scheduleReconnect(generation);
      });
      socket.on("host:state", (lobby) => {
        if (!isCurrentSession(generation, socket)) return;
        clearAuthTimer();
        authenticatedRef.current = true;
        setState((current) => ({ ...current, socket: "connected" }));
        applyLobbyView(socket, generation, lobby);
      });
      socket.on("game:public-state", (game) => {
        if (!isCurrentSession(generation, socket) || !authenticatedRef.current) return;
        setState((current) => current.game && !isRevisionCurrent(current.game.revision, game.revision) ? current : { ...current, game, error: "" });
      });
      socket.on("chat:message", (message) => {
        if (!isCurrentSession(generation, socket) || !authenticatedRef.current) return;
        chatCursorRef.current = Math.max(chatCursorRef.current, message.sequence);
        setState((current) => ({
          ...current,
          lobby:
            current.lobby && (message.channel === "day-public" || message.channel === "system")
              ? {
                  ...current.lobby,
                  publicChat: {
                    ...current.lobby.publicChat,
                    messages: appendMessage(current.lobby.publicChat.messages, message)
                  }
                }
              : current.lobby
        }));
      });
      socket.connect();
    };

    async function authenticate(): Promise<void> {
      if (disposedRef.current) return;
      clearReconnectTimer();
      clearAuthTimer();
      bootstrapController?.abort();

      const generation = ++generationRef.current;
      authenticatedRef.current = false;
      const previousSocket = socketRef.current;
      socketRef.current = null;
      previousSocket?.disconnect();
      setState((current) => ({ ...current, api: "checking", socket: "checking", error: "" }));

      const controller = new AbortController();
      bootstrapController = controller;
      try {
        const response = await fetch("/api/host-bootstrap", { signal: controller.signal });
        if (!isCurrentGeneration(generation)) return;
        if (!response.ok) {
          const error = new Error(response.status === 403 ? "主机控制台只能从本机打开" : "主机服务暂时不可用");
          if (response.status === 403) {
            setState((current) => ({ ...current, api: "disconnected", socket: "disconnected", error: error.message }));
            return;
          }
          throw error;
        }
        const bootstrap = hostBootstrapSchema.parse(await response.json());
        if (!isCurrentGeneration(generation)) return;
        setState((current) => {
          const startsNewView =
            bootstrap.lobby.phase === "lobby" || (current.lobby?.phase === "game-over" && bootstrap.lobby.phase !== "game-over");
          return {
            ...current,
            api: "connected",
            lobby: mergeHostLobby(current.lobby, bootstrap.lobby, startsNewView),
            error: ""
          };
        });
        openSocket(generation, bootstrap.sessionToken);
      } catch (error: unknown) {
        if (!isCurrentGeneration(generation)) return;
        if (controller.signal.aborted) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        setState((current) => ({
          ...current,
          api: "disconnected",
          socket: "disconnected",
          error: error instanceof Error ? error.message : "主机服务暂时不可用"
        }));
        scheduleReconnect(generation);
      }
    }

    void authenticate();

    return () => {
      disposedRef.current = true;
      generationRef.current += 1;
      authenticatedRef.current = false;
      clearReconnectTimer();
      clearAuthTimer();
      bootstrapController?.abort();
      const socket = socketRef.current;
      socketRef.current = null;
      socket?.disconnect();
    };
  }, []);

  const applyResult = useCallback((result: RoomActionResult<HostLobbyView>) => {
    if (result.ok) {
      setState((current) => {
        const startsNewView = result.data.phase === "lobby" || (current.lobby?.phase === "game-over" && result.data.phase !== "game-over");
        return {
          ...current,
          lobby: mergeHostLobby(current.lobby, result.data, startsNewView),
          error: ""
        };
      });
    } else {
      setState((current) => ({ ...current, error: result.message }));
    }
  }, []);

  const applyGameResult = useCallback((result: RoomActionResult<PublicGameState>) => {
    if (result.ok) {
      setState((current) => current.game && !isRevisionCurrent(current.game.revision, result.data.revision) ? current : { ...current, game: result.data, error: "" });
    } else {
      setState((current) => ({ ...current, error: result.message }));
    }
  }, []);

  const emitLobbyAction = useCallback(
    (event: HostLobbyActionEvent, payload: Record<string, unknown> = {}) => {
      const socket = socketRef.current;
      if (!authenticatedRef.current || !socket?.connected) return;
      const generation = generationRef.current;
      const acknowledge = (result: RoomActionResult<HostLobbyView>) => {
        if (!authenticatedRef.current || !isCurrentSession(generation, socket)) return;
        applyResult(result);
      };
      const actionPayload = { ...payload, actionId: createActionId() };
      socket.emit(event, actionPayload as never, acknowledge as never);
    },
    [applyResult, isCurrentSession]
  );

  const emitGameAction = useCallback(
    (event: HostGameActionEvent, payload: Record<string, unknown> = {}) => {
      const socket = socketRef.current;
      if (!authenticatedRef.current || !socket?.connected) return;
      const generation = generationRef.current;
      socket.emit(
        event,
        { ...payload, actionId: createActionId() } as never,
        ((result: RoomActionResult<PublicGameState>) => {
          if (!authenticatedRef.current || !isCurrentSession(generation, socket)) return;
          applyGameResult(result);
        }) as never
      );
    },
    [applyGameResult, isCurrentSession]
  );

  const refreshJoin = useCallback(() => {
    emitLobbyAction("host:refresh-join");
  }, [emitLobbyAction]);

  const movePlayer = useCallback(
    (playerId: PlayerId, direction: "up" | "down") => {
      emitLobbyAction("host:move-player", { playerId, direction });
    },
    [emitLobbyAction]
  );

  const reorderPlayers = useCallback(
    (playerIds: PlayerId[]) => {
      emitLobbyAction("host:reorder-players", { playerIds });
    },
    [emitLobbyAction]
  );

  const removePlayer = useCallback(
    (playerId: PlayerId) => {
      emitLobbyAction("host:remove-player", { playerId });
    },
    [emitLobbyAction]
  );

  const addBot = useCallback(
    (request: HostAddBotRequest) => {
      emitLobbyAction("host:add-bot", { ...request });
    },
    [emitLobbyAction]
  );

  const fillBots = useCallback(
    (targetPlayerCount: number) => {
      emitLobbyAction("host:fill-bots", { targetPlayerCount });
    },
    [emitLobbyAction]
  );

  const correctPlayerLife = useCallback(
    (playerId: PlayerId, alive: boolean) => {
      emitLobbyAction("host:correct-player-life", { playerId, alive });
    },
    [emitLobbyAction]
  );

  const resolveTakeover = useCallback(
    (requestId: string, approved: boolean) => {
      emitLobbyAction("host:resolve-takeover", { requestId, approved });
    },
    [emitLobbyAction]
  );

  const pausePhase = useCallback(() => {
    emitGameAction("host:pause-phase");
  }, [emitGameAction]);

  const resumePhase = useCallback(() => {
    emitGameAction("host:resume-phase");
  }, [emitGameAction]);

  const adjustPhaseTime = useCallback(
    (deltaMs: number) => {
      emitGameAction("host:adjust-phase-time", { deltaMs });
    },
    [emitGameAction]
  );

  const forceEndPhase = useCallback(() => {
    emitGameAction("host:force-end-phase");
  }, [emitGameAction]);

  const skipNightPhase = useCallback(() => {
    emitGameAction("host:skip-night-phase");
  }, [emitGameAction]);

  const updateRoleConfiguration = useCallback(
    (configuration: RoleConfiguration) => {
      emitLobbyAction("host:update-role-configuration", { ...configuration });
    },
    [emitLobbyAction]
  );

  const updateChatMode = useCallback(
    (chatMode: ChatMode) => {
      emitLobbyAction("host:update-chat-mode", { chatMode });
    },
    [emitLobbyAction]
  );

  const updatePhaseDurations = useCallback(
    (phaseDurations: PhaseDurations) => {
      emitLobbyAction("host:update-phase-durations", { phaseDurations });
    },
    [emitLobbyAction]
  );

  const startGame = useCallback(() => {
    emitLobbyAction("host:start-game");
  }, [emitLobbyAction]);

  const continueFromDawn = useCallback(() => {
    emitLobbyAction("host:continue-from-dawn");
  }, [emitLobbyAction]);

  const continueFromExile = useCallback(() => {
    emitLobbyAction("host:continue-from-exile");
  }, [emitLobbyAction]);

  const skipDayPhase = useCallback(() => {
    emitGameAction("host:skip-day-phase");
  }, [emitGameAction]);

  const playAgain = useCallback(() => {
    emitLobbyAction("host:play-again");
  }, [emitLobbyAction]);

  const returnToLobby = useCallback(() => {
    emitLobbyAction("host:return-to-lobby");
  }, [emitLobbyAction]);

  return {
    ...state,
    refreshJoin,
    movePlayer,
    reorderPlayers,
    removePlayer,
    addBot,
    fillBots,
    correctPlayerLife,
    resolveTakeover,
    pausePhase,
    resumePhase,
    adjustPhaseTime,
    forceEndPhase,
    skipNightPhase,
    updateRoleConfiguration,
    updateChatMode,
    updatePhaseDurations,
    startGame,
    continueFromDawn,
    continueFromExile,
    skipDayPhase,
    playAgain,
    returnToLobby
  };
}
