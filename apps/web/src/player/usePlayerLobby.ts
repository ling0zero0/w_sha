import {
  actionIdSchema,
  nicknameSchema,
  playerCredentialsSchema,
  type ActionId,
  type ChatMessage,
  type ChatSendRequest,
  type DaySkillRequest,
  type ClientToServerEvents,
  type JoinLobbyRequest,
  type PlayerCredentials,
  type PlayerLobbyView,
  type PlayerSession,
  type PublicGameState,
  type RoomActionResult,
  type ServerToClientEvents,
  type WolfVoteTarget
} from "@werewolf/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { createActionId } from "../socket/action-id";
import { isRevisionCurrent } from "../shared/state-revision";

interface PlayerLobbyState {
  socket: "checking" | "connected" | "disconnected";
  lobby: PlayerLobbyView | null;
  game: PublicGameState | null;
  joining: boolean;
  restoring: boolean;
  canRequestTakeover: boolean;
  takeoverPending: boolean;
  error: string;
  removed: boolean;
  replaced: boolean;
}

interface PendingLifecycleAction {
  actionId: ActionId;
  nickname: string;
}

type PlayerActionEvent =
  | "player:confirm-role"
  | "player:finish-speaking"
  | "wolf:select-target"
  | "wolf:confirm-vote"
  | "seer:inspect"
  | "witch:submit-action"
  | "guard:protect"
  | "hunter:shoot"
  | "day:skill"
  | "day:select-vote"
  | "day:confirm-vote";

const reconnectRetryBaseMs = 500;
const reconnectRetryMaxMs = 8_000;

const initialState: PlayerLobbyState = {
  socket: "checking",
  lobby: null,
  game: null,
  joining: false,
  restoring: false,
  canRequestTakeover: false,
  takeoverPending: false,
  error: "",
  removed: false,
  replaced: false
};

function storageKey(roomCode: string): string {
  return `werewolf-lan:player:${roomCode}`;
}

function takeoverStorageKey(roomCode: string): string {
  return `werewolf-lan:player-takeover:${roomCode}`;
}

function loadCredentials(roomCode: string): PlayerCredentials | null {
  try {
    const raw = window.localStorage.getItem(storageKey(roomCode));
    if (!raw) return null;
    return playerCredentialsSchema.parse(JSON.parse(raw));
  } catch {
    clearCredentials(roomCode);
    return null;
  }
}

function loadPendingTakeover(roomCode: string): PendingLifecycleAction | null {
  try {
    const raw = window.sessionStorage.getItem(takeoverStorageKey(roomCode));
    if (!raw) return null;
    const value = JSON.parse(raw) as { actionId?: unknown; nickname?: unknown };
    return {
      actionId: actionIdSchema.parse(value.actionId),
      nickname: nicknameSchema.parse(value.nickname)
    };
  } catch {
    clearPendingTakeover(roomCode);
    return null;
  }
}

function savePendingTakeover(roomCode: string, pending: PendingLifecycleAction): void {
  try {
    window.sessionStorage.setItem(takeoverStorageKey(roomCode), JSON.stringify(pending));
  } catch {
    return;
  }
}

function clearPendingTakeover(roomCode: string): void {
  try {
    window.sessionStorage.removeItem(takeoverStorageKey(roomCode));
  } catch {
    return;
  }
}

function saveSession(session: PlayerSession): void {
  try {
    window.localStorage.setItem(storageKey(session.credentials.roomCode), JSON.stringify(session.credentials));
  } catch {
    return;
  }
}

function clearCredentials(roomCode: string): void {
  try {
    window.localStorage.removeItem(storageKey(roomCode));
  } catch {
    return;
  }
}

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

function lastLobbySequence(lobby: PlayerLobbyView): number {
  return [...lobby.publicChat.messages, ...(lobby.wolfAction?.messages ?? [])].reduce((latest, message) => Math.max(latest, message.sequence), 0);
}

function appendChatMessage(lobby: PlayerLobbyView, message: ChatMessage): PlayerLobbyView {
  if (message.channel === "day-public" || message.channel === "system") {
    return {
      ...lobby,
      publicChat: {
        ...lobby.publicChat,
        messages: appendMessage(lobby.publicChat.messages, message)
      }
    };
  }
  if (message.channel === "wolf-private" && lobby.wolfAction) {
    return {
      ...lobby,
      wolfAction: {
        ...lobby.wolfAction,
        messages: appendMessage(lobby.wolfAction.messages, message)
      }
    };
  }
  return lobby;
}

export function usePlayerLobby(invitation: Omit<JoinLobbyRequest, "nickname"> | null) {
  const [state, setState] = useState(initialState);
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const credentialsRef = useRef<PlayerCredentials | null>(invitation ? loadCredentials(invitation.roomCode) : null);
  const pendingTakeover = invitation ? loadPendingTakeover(invitation.roomCode) : null;
  const lastNicknameRef = useRef(pendingTakeover?.nickname ?? "");
  const joinActionRef = useRef<PendingLifecycleAction | null>(null);
  const reconnectActionRef = useRef<ActionId | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef(0);
  const reconnectRetryDelayRef = useRef(0);
  const takeoverActionRef = useRef<PendingLifecycleAction | null>(pendingTakeover);
  const chatSessionRef = useRef<string | null>(null);
  const chatCursorRef = useRef(0);
  const replayLoadedRef = useRef(false);

  const clearReconnectRetry = useCallback(() => {
    if (reconnectTimerRef.current !== null) clearTimeout(reconnectTimerRef.current);
    reconnectTimerRef.current = null;
  }, []);

  const invalidateReconnectAttempt = useCallback(() => {
    reconnectAttemptRef.current += 1;
    reconnectRetryDelayRef.current = 0;
    clearReconnectRetry();
  }, [clearReconnectRetry]);

  const clearLifecycleActions = useCallback(() => {
    joinActionRef.current = null;
    reconnectActionRef.current = null;
    invalidateReconnectAttempt();
  }, [invalidateReconnectAttempt]);

  const transmitTakeoverRequest = useCallback(
    (socket: Socket<ServerToClientEvents, ClientToServerEvents>, pending: PendingLifecycleAction) => {
      if (!invitation || !socket.connected) return;
      lastNicknameRef.current = pending.nickname;
      takeoverActionRef.current = pending;
      savePendingTakeover(invitation.roomCode, pending);
      setState((current) => ({ ...current, takeoverPending: true, canRequestTakeover: false, error: "" }));
      socket.emit(
        "player:request-takeover",
        {
          ...invitation,
          nickname: pending.nickname,
          actionId: pending.actionId
        },
        (result) => {
          if (socketRef.current !== socket || takeoverActionRef.current?.actionId !== pending.actionId) return;
          if (result.ok) {
            setState((current) => ({ ...current, takeoverPending: true }));
          } else {
            takeoverActionRef.current = null;
            clearPendingTakeover(invitation.roomCode);
            setState((current) => ({ ...current, takeoverPending: false, error: result.message }));
          }
        }
      );
    },
    [invitation]
  );

  useEffect(() => {
    let disposed = false;
    clearLifecycleActions();
    if (!invitation) return;
    const roomCode = invitation.roomCode;
    if (takeoverActionRef.current) {
      setState((current) => ({ ...current, takeoverPending: true, canRequestTakeover: false }));
    }

    const resetChatHistory = () => {
      chatSessionRef.current = null;
      chatCursorRef.current = 0;
      replayLoadedRef.current = false;
    };

    const mergeHistory = (messages: ChatMessage[], clearExisting: boolean) => {
      setState((current) => {
        if (!current.lobby) return current;
        const publicMessages = messages.filter((message) => message.channel === "day-public" || message.channel === "system");
        const wolfMessages = messages.filter((message) => message.channel === "wolf-private");
        return {
          ...current,
          lobby: {
            ...current.lobby,
            publicChat: {
              ...current.lobby.publicChat,
              messages: mergeMessages(clearExisting ? [] : current.lobby.publicChat.messages, publicMessages)
            },
            wolfAction: current.lobby.wolfAction
              ? {
                  ...current.lobby.wolfAction,
                  messages: mergeMessages(clearExisting ? [] : current.lobby.wolfAction.messages, wolfMessages)
                }
              : null
          }
        };
      });
    };

    const requestHistory = (socket: Socket<ServerToClientEvents, ClientToServerEvents>, view: PlayerLobbyView, fromStart = false) => {
      if (view.phase === "lobby" || (fromStart && replayLoadedRef.current)) return;
      const initialAfterSequence = fromStart ? 0 : Math.max(chatCursorRef.current, lastLobbySequence(view));

      const requestPage = (afterSequence: number, clearExisting: boolean) => {
        socket.emit("chat:history", { afterSequence, limit: 100 }, (result) => {
          if (!result.ok) {
            setState((current) => ({ ...current, error: result.message }));
            return;
          }

          const sessionChanged = chatSessionRef.current !== null && chatSessionRef.current !== result.data.sessionId;
          chatSessionRef.current = result.data.sessionId;
          if (sessionChanged && afterSequence > 0) {
            chatCursorRef.current = 0;
            replayLoadedRef.current = false;
            mergeHistory([], true);
            requestPage(0, true);
            return;
          }

          mergeHistory(result.data.messages, clearExisting || sessionChanged);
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

    const applyLobbyView = (socket: Socket<ServerToClientEvents, ClientToServerEvents>, lobby: PlayerLobbyView) => {
      setState((current) => {
        const startsNewView = lobby.phase === "lobby" || (current.lobby?.phase === "game-over" && lobby.phase !== "game-over");
        if (current.lobby && !startsNewView && !isRevisionCurrent(current.lobby.revision, lobby.revision)) return current;
        if (startsNewView) resetChatHistory();
        return {
          ...current,
          lobby:
            startsNewView || !current.lobby
              ? lobby
              : {
                  ...lobby,
                  publicChat: {
                    ...lobby.publicChat,
                    messages: mergeMessages(current.lobby.publicChat.messages, lobby.publicChat.messages)
                  },
                  wolfAction: lobby.wolfAction
                    ? {
                        ...lobby.wolfAction,
                        messages: mergeMessages(current.lobby.wolfAction?.messages ?? [], lobby.wolfAction.messages)
                      }
                    : null
                }
        };
      });
      requestHistory(socket, lobby, lobby.phase === "game-over");
    };

    const applySession = (session: PlayerSession) => {
      takeoverActionRef.current = null;
      clearPendingTakeover(roomCode);
      clearLifecycleActions();
      credentialsRef.current = session.credentials;
      saveSession(session);
      setState((current) => ({
        ...current,
        lobby: session.lobby,
        joining: false,
        restoring: false,
        canRequestTakeover: false,
        takeoverPending: false,
        removed: false,
        replaced: false,
        error: ""
      }));
      const activeSocket = socketRef.current;
      if (activeSocket) requestHistory(activeSocket, session.lobby, session.lobby.phase === "game-over");
    };

    function scheduleReconnectRetry(socket: Socket<ServerToClientEvents, ClientToServerEvents>): void {
      if (disposed) return;
      clearReconnectRetry();
      const nextDelay =
        reconnectRetryDelayRef.current === 0
          ? reconnectRetryBaseMs
          : Math.min(reconnectRetryDelayRef.current * 2, reconnectRetryMaxMs);
      reconnectRetryDelayRef.current = nextDelay;
      reconnectTimerRef.current = setTimeout(() => {
        reconnectTimerRef.current = null;
        if (disposed || socketRef.current !== socket || !socket.connected) return;
        restore(socket, true);
      }, nextDelay);
    }

    function restore(socket: Socket<ServerToClientEvents, ClientToServerEvents>, retry = false): void {
      if (disposed) return;
      const credentials = credentialsRef.current;
      if (!credentials || credentials.roomCode !== roomCode) return;
      if (!retry) {
        clearReconnectRetry();
        reconnectRetryDelayRef.current = 0;
      }
      const attempt = ++reconnectAttemptRef.current;
      const actionId = reconnectActionRef.current ?? createActionId();
      reconnectActionRef.current = actionId;
      setState((current) => ({ ...current, restoring: true, error: retry ? current.error : "" }));
      socket.emit("player:reconnect", { ...credentials, actionId }, (result) => {
        if (disposed || attempt !== reconnectAttemptRef.current || reconnectActionRef.current !== actionId) return;
        if (result.ok) {
          applySession(result.data);
          return;
        }
        if (result.code !== "INVALID_RECONNECT_CREDENTIALS") {
          setState((current) => ({
            ...current,
            restoring: true,
            error: result.message || "重连暂时失败，正在自动重试"
          }));
          scheduleReconnectRetry(socket);
          return;
        }
        clearCredentials(roomCode);
        credentialsRef.current = null;
        clearLifecycleActions();
        setState((current) => ({
          ...current,
          lobby: null,
          restoring: false,
          error: "原设备凭证已失效，请重新加入或申请接管"
        }));
      });
    }

    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
      transports: ["websocket", "polling"]
    });
    socketRef.current = socket;
    socket.on("connect", () => {
      if (disposed) return;
      invalidateReconnectAttempt();
      setState((current) => ({ ...current, socket: "connected", error: "" }));
      const pending = takeoverActionRef.current;
      if (pending) {
        transmitTakeoverRequest(socket, pending);
        return;
      }
      restore(socket);
    });
    socket.on("connect_error", () => {
      if (disposed) return;
      invalidateReconnectAttempt();
      setState((current) => ({ ...current, socket: "disconnected" }));
    });
    socket.on("disconnect", () => {
      if (disposed) return;
      invalidateReconnectAttempt();
      setState((current) => ({ ...current, socket: "disconnected" }));
    });
    socket.on("player:state", (lobby) => applyLobbyView(socket, lobby));
    socket.on("game:public-state", (game) => setState((current) => current.game && !isRevisionCurrent(current.game.revision, game.revision) ? current : { ...current, game }));
    socket.on("chat:message", (message) => {
      chatCursorRef.current = Math.max(chatCursorRef.current, message.sequence);
      setState((current) => ({
        ...current,
        lobby: current.lobby ? appendChatMessage(current.lobby, message) : null
      }));
    });
    socket.on("player:removed", ({ message }) => {
      clearLifecycleActions();
      clearCredentials(invitation.roomCode);
      credentialsRef.current = null;
      setState((current) => ({ ...current, lobby: null, game: null, removed: true, error: message }));
    });
    socket.on("player:session-replaced", ({ message }) => {
      clearLifecycleActions();
      clearCredentials(invitation.roomCode);
      credentialsRef.current = null;
      setState((current) => ({ ...current, lobby: null, game: null, replaced: true, error: message }));
    });
    socket.on("player:takeover-approved", applySession);
    socket.on("player:takeover-rejected", ({ message }) => {
      takeoverActionRef.current = null;
      clearPendingTakeover(roomCode);
      setState((current) => ({ ...current, takeoverPending: false, error: message }));
    });

    return () => {
      disposed = true;
      clearLifecycleActions();
      socketRef.current = null;
      socket.disconnect();
    };
  }, [invitation, clearLifecycleActions, clearReconnectRetry, invalidateReconnectAttempt, transmitTakeoverRequest]);

  const join = useCallback(
    (nickname: string) => {
      const socket = socketRef.current;
      if (!socket || !invitation) return;
      if (!socket.connected) {
        setState((current) => ({ ...current, error: "尚未连接到主机" }));
        return;
      }

      const normalizedNickname = nickname.trim();
      lastNicknameRef.current = normalizedNickname;
      const actionId = joinActionRef.current?.nickname === normalizedNickname ? joinActionRef.current.actionId : createActionId();
      joinActionRef.current = { actionId, nickname: normalizedNickname };
      setState((current) => ({ ...current, joining: true, canRequestTakeover: false, error: "" }));
      socket.emit("player:join", { ...invitation, nickname, actionId }, (result) => {
        if (joinActionRef.current?.actionId === actionId) joinActionRef.current = null;
        if (result.ok) {
          takeoverActionRef.current = null;
          clearPendingTakeover(invitation.roomCode);
          credentialsRef.current = result.data.credentials;
          saveSession(result.data);
          setState((current) => ({ ...current, joining: false, lobby: result.data.lobby, error: "" }));
        } else {
          setState((current) => ({
            ...current,
            joining: false,
            canRequestTakeover: result.code === "NICKNAME_TAKEN",
            error: result.message
          }));
        }
      });
    },
    [invitation]
  );

  const requestTakeover = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected || !invitation || !lastNicknameRef.current) return;
    const nickname = lastNicknameRef.current;
    const actionId = takeoverActionRef.current?.nickname === nickname ? takeoverActionRef.current.actionId : createActionId();
    takeoverActionRef.current = { actionId, nickname };
      savePendingTakeover(invitation.roomCode, { actionId, nickname });
    setState((current) => ({ ...current, takeoverPending: true, canRequestTakeover: false, error: "" }));
    socket.emit(
      "player:request-takeover",
      {
        ...invitation,
        nickname,
        actionId
      },
      (result) => {
        if (socketRef.current !== socket || takeoverActionRef.current?.actionId !== actionId) return;
        if (result.ok) {
          setState((current) => ({ ...current, error: "接管申请已发送，请等待主机批准" }));
        } else {
          if (takeoverActionRef.current?.actionId === actionId) {
            takeoverActionRef.current = null;
            clearPendingTakeover(invitation.roomCode);
          }
          setState((current) => ({ ...current, takeoverPending: false, error: result.message }));
        }
      }
    );
  }, [invitation]);

  const applyPlayerView = useCallback((result: RoomActionResult<PlayerLobbyView>) => {
    if (result.ok) {
      setState((current) => {
        const startsNewView = result.data.phase === "lobby" || (current.lobby?.phase === "game-over" && result.data.phase !== "game-over");
        if (current.lobby && !startsNewView && !isRevisionCurrent(current.lobby.revision, result.data.revision)) return current;
        return {
          ...current,
          lobby:
            startsNewView || !current.lobby
              ? result.data
              : {
                  ...result.data,
                  publicChat: {
                    ...result.data.publicChat,
                    messages: mergeMessages(current.lobby.publicChat.messages, result.data.publicChat.messages)
                  },
                  wolfAction: result.data.wolfAction
                    ? {
                        ...result.data.wolfAction,
                        messages: mergeMessages(current.lobby.wolfAction?.messages ?? [], result.data.wolfAction.messages)
                      }
                    : null
                },
          error: ""
        };
      });
    } else {
      setState((current) => ({ ...current, error: result.message }));
    }
  }, []);

  const emitPlayerAction = useCallback(
    (event: PlayerActionEvent, payload: Record<string, unknown> = {}) => {
      const socket = socketRef.current;
      if (!socket?.connected) return;
      socket.emit(event, { ...payload, actionId: createActionId() } as never, applyPlayerView as never);
    },
    [applyPlayerView]
  );

  const confirmRole = useCallback(() => emitPlayerAction("player:confirm-role"), [emitPlayerAction]);

  const selectWolfTarget = useCallback((target: WolfVoteTarget) => emitPlayerAction("wolf:select-target", { target }), [emitPlayerAction]);

  const confirmWolfVote = useCallback((confirmed: boolean) => emitPlayerAction("wolf:confirm-vote", { confirmed }), [emitPlayerAction]);

  const sendChatMessage = useCallback((payload: ChatSendRequest) => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    socket.emit("chat:send", { ...payload, actionId: createActionId() }, (result) => {
      if (!result.ok) setState((current) => ({ ...current, error: result.message }));
    });
  }, []);

  const inspectAsSeer = useCallback((target: string) => emitPlayerAction("seer:inspect", { target }), [emitPlayerAction]);

  const submitWitchAction = useCallback(
    (action: "none" | "save" | "poison", target?: string) => {
      if (action === "poison" && target) {
        emitPlayerAction("witch:submit-action", { action, target });
        return;
      }
      if (action !== "poison") {
        emitPlayerAction("witch:submit-action", { action });
      }
    },
    [emitPlayerAction]
  );

  const protectAsGuard = useCallback((target: string | null) => emitPlayerAction("guard:protect", { target }), [emitPlayerAction]);

  const shootAsHunter = useCallback((target: string | null) => emitPlayerAction("hunter:shoot", { target }), [emitPlayerAction]);

  const submitDaySkill = useCallback((payload: DaySkillRequest) => emitPlayerAction("day:skill", payload), [emitPlayerAction]);

  const finishSpeaking = useCallback(() => emitPlayerAction("player:finish-speaking"), [emitPlayerAction]);

  const selectDayVote = useCallback(
    (target: string | "abstain" | null) => emitPlayerAction("day:select-vote", { target }),
    [emitPlayerAction]
  );

  const confirmDayVote = useCallback((confirmed: boolean) => emitPlayerAction("day:confirm-vote", { confirmed }), [emitPlayerAction]);

  return {
    ...state,
    takeoverNickname: takeoverActionRef.current?.nickname ?? "",
    join,
    requestTakeover,
    confirmRole,
    selectWolfTarget,
    confirmWolfVote,
    sendChatMessage,
    inspectAsSeer,
    submitWitchAction,
    protectAsGuard,
    shootAsHunter,
    submitDaySkill,
    finishSpeaking,
    selectDayVote,
    confirmDayVote
  };
}
