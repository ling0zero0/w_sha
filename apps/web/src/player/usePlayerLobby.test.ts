import type { ChatMessage, PlayerLobbyView, PlayerCredentials } from "@werewolf/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hookHarness = vi.hoisted(() => ({
  cleanups: [] as Array<() => void>,
  listeners: new Map<string, (...args: unknown[]) => void>(),
  state: undefined as unknown
}));

const socketHarness = vi.hoisted(() => {
  const socket = {
    connected: true,
    disconnect: vi.fn(),
    emit: vi.fn(),
    on(event: string, listener: (...args: unknown[]) => void) {
      hookHarness.listeners.set(event, listener);
      return socket;
    }
  };
  return { socket };
});

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();

  return {
    ...actual,
    useCallback: (callback: unknown) => callback,
    useEffect(effect: () => void | (() => void)) {
      const cleanup = effect();
      if (cleanup) hookHarness.cleanups.push(cleanup);
    },
    useRef: (initial: unknown) => ({ current: initial }),
    useState(initial: unknown) {
      hookHarness.state = initial;
      return [
        hookHarness.state,
        (next: unknown) => {
          hookHarness.state = typeof next === "function" ? (next as (current: unknown) => unknown)(hookHarness.state) : next;
        }
      ];
    }
  };
});

vi.mock("socket.io-client", () => ({
  io: () => socketHarness.socket
}));

import { usePlayerLobby } from "./usePlayerLobby";

type ReconnectResult =
  | {
      ok: true;
      data: {
        credentials: PlayerCredentials;
        lobby: PlayerLobbyView;
      };
    }
  | {
      ok: false;
      code: string;
      message: string;
    };

const credentialsFixture: PlayerCredentials = {
  roomCode: "123456",
  playerId: "11111111-1111-4111-8111-111111111111",
  reconnectToken: "abcdefghijklmnopqrstuvwxyz123456"
};

function message(id: string, sequence: number, text: string, channel: ChatMessage["channel"] = "day-public"): ChatMessage {
  return {
    id,
    sequence,
    channel,
    day: 1,
    phase: "day-speech",
    sender: {
      kind: "player",
      id: "11111111-1111-4111-8111-111111111111",
      number: 1,
      nickname: "Alice"
    },
    content: { kind: "text", text },
    createdAt: "2026-07-19T08:00:00.000Z"
  };
}

function lobby(
  messages: ChatMessage[],
  options: {
    phase?: PlayerLobbyView["phase"];
    wolfMessages?: ChatMessage[] | null;
  } = {}
): PlayerLobbyView {
  return {
    phase: options.phase ?? "day-speech",
    publicChat: {
      canSend: true,
      messages
    },
    wolfAction: options.wolfMessages
      ? {
          messages: options.wolfMessages
        }
      : null
  } as PlayerLobbyView;
}

function dispatch(event: string, payload: unknown): void {
  const listener = hookHarness.listeners.get(event);
  if (!listener) throw new Error(`Missing listener for ${event}`);
  listener(payload);
}

function historyCall(index = 0) {
  const calls = socketHarness.socket.emit.mock.calls.filter(([event]) => event === "chat:history");
  const call = calls[index];
  if (!call) throw new Error(`Missing chat:history call ${index}`);
  return call as ["chat:history", { afterSequence: number; limit: number }, (result: unknown) => void];
}

function reconnectCall(index = 0) {
  const calls = socketHarness.socket.emit.mock.calls.filter(([event]) => event === "player:reconnect");
  const call = calls[index];
  if (!call) throw new Error(`Missing player:reconnect call ${index}`);
  return call as ["player:reconnect", PlayerCredentials & { actionId: string }, (result: ReconnectResult) => void];
}

function reconnectCalls() {
  return socketHarness.socket.emit.mock.calls.filter(([event]) => event === "player:reconnect");
}

function takeoverCalls() {
  return socketHarness.socket.emit.mock.calls.filter(([event]) => event === "player:request-takeover");
}

function stubCredentials(credentials: PlayerCredentials = credentialsFixture) {
  const storage = {
    getItem: vi.fn(() => JSON.stringify(credentials)),
    setItem: vi.fn(),
    removeItem: vi.fn()
  };
  vi.stubGlobal("window", { localStorage: storage });
  return storage;
}

function runCleanups() {
  for (const cleanup of hookHarness.cleanups.splice(0)) cleanup();
}

describe("usePlayerLobby chat merging", () => {
  beforeEach(() => {
    runCleanups();
    vi.useRealTimers();
    hookHarness.listeners.clear();
    hookHarness.state = undefined;
    socketHarness.socket.connected = true;
    socketHarness.socket.disconnect.mockClear();
    socketHarness.socket.emit.mockClear();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: vi.fn(() => null),
        setItem: vi.fn(),
        removeItem: vi.fn()
      }
    });
  });

  it("does not queue gameplay or chat for replay after a disconnect", () => {
    const api = usePlayerLobby({ roomCode: "123456", joinToken: "abcdefghijklmnopqrstuvwxyz123456" });
    socketHarness.socket.connected = false;
    api.confirmDayVote(true);
    api.sendChatMessage({ channel: "day-public", content: { kind: "text", text: "我已发言" } });
    expect(socketHarness.socket.emit).not.toHaveBeenCalled();
    socketHarness.socket.connected = true;
    api.confirmDayVote(true);
    expect(socketHarness.socket.emit).toHaveBeenCalledWith("day:confirm-vote", expect.objectContaining({ confirmed: true }), expect.any(Function));
  });

  it("sorts incoming messages by sequence and ignores duplicate ids", () => {
    usePlayerLobby({
      roomCode: "123456",
      joinToken: "abcdefghijklmnopqrstuvwxyz123456"
    });

    const first = message("22222222-2222-4222-8222-222222222222", 1, "first");
    const second = message("33333333-3333-4333-8333-333333333333", 2, "second");
    const third = message("44444444-4444-4444-8444-444444444444", 3, "third");

    dispatch("player:state", lobby([third, first]));
    dispatch("chat:message", second);

    let current = hookHarness.state as { lobby: PlayerLobbyView };
    expect(current.lobby.publicChat.messages.map((item) => item.sequence)).toEqual([1, 2, 3]);

    dispatch("chat:message", {
      ...second,
      sequence: 4,
      content: { kind: "text", text: "duplicate should be ignored" }
    });

    current = hookHarness.state as { lobby: PlayerLobbyView };
    expect(current.lobby.publicChat.messages).toEqual([first, second, third]);
  });

  it("requests history after the latest visible sequence and merges authorized channels", () => {
    usePlayerLobby({
      roomCode: "123456",
      joinToken: "abcdefghijklmnopqrstuvwxyz123456"
    });

    const publicMessage = message("22222222-2222-4222-8222-222222222222", 2, "public");
    const wolfMessage = message("33333333-3333-4333-8333-333333333333", 4, "wolf", "wolf-private");
    dispatch("player:state", lobby([publicMessage], { wolfMessages: [wolfMessage] }));

    const [, request, ack] = historyCall();
    expect(request).toEqual({ afterSequence: 4, limit: 100 });

    const systemMessage: ChatMessage = {
      ...message("44444444-4444-4444-8444-444444444444", 5, "system", "system"),
      sender: { kind: "system", label: "系统" },
      content: { kind: "system", text: "system" }
    };
    const nextWolfMessage = message("55555555-5555-4555-8555-555555555555", 6, "next wolf", "wolf-private");
    ack({
      ok: true,
      data: {
        sessionId: "66666666-6666-4666-8666-666666666666",
        messages: [nextWolfMessage, systemMessage],
        latestSequence: 6,
        hasMore: false
      }
    });

    const current = hookHarness.state as { lobby: PlayerLobbyView };
    expect(current.lobby.publicChat.messages.map((item) => item.sequence)).toEqual([2, 5]);
    expect(current.lobby.wolfAction?.messages.map((item) => item.sequence)).toEqual([4, 6]);
  });

  it("loads the complete current-session replay from zero across pages", () => {
    usePlayerLobby({
      roomCode: "123456",
      joinToken: "abcdefghijklmnopqrstuvwxyz123456"
    });

    const recent = message("22222222-2222-4222-8222-222222222222", 3, "recent");
    dispatch("player:state", lobby([recent], { phase: "game-over" }));

    const [, firstRequest, firstAck] = historyCall();
    expect(firstRequest).toEqual({ afterSequence: 0, limit: 100 });

    const first = message("33333333-3333-4333-8333-333333333333", 1, "first");
    firstAck({
      ok: true,
      data: {
        sessionId: "66666666-6666-4666-8666-666666666666",
        messages: [first],
        latestSequence: 1,
        hasMore: true
      }
    });

    const [, secondRequest, secondAck] = historyCall(1);
    expect(secondRequest).toEqual({ afterSequence: 1, limit: 100 });

    const second = message("44444444-4444-4444-8444-444444444444", 2, "second");
    secondAck({
      ok: true,
      data: {
        sessionId: "66666666-6666-4666-8666-666666666666",
        messages: [second, recent],
        latestSequence: 3,
        hasMore: false
      }
    });

    const current = hookHarness.state as { lobby: PlayerLobbyView };
    expect(current.lobby.publicChat.messages).toEqual([first, second, recent]);
  });

  it("reuses lifecycle action ids while acknowledgements are pending", () => {
    const api = usePlayerLobby({
      roomCode: "123456",
      joinToken: "abcdefghijklmnopqrstuvwxyz123456"
    });

    api.join("Alice");
    api.join("Alice");
    api.requestTakeover();
    api.requestTakeover();

    const joinCalls = socketHarness.socket.emit.mock.calls.filter(([event]) => event === "player:join");
    const takeoverCalls = socketHarness.socket.emit.mock.calls.filter(([event]) => event === "player:request-takeover");
    expect(joinCalls).toHaveLength(2);
    expect(takeoverCalls).toHaveLength(2);
    expect((joinCalls[0]![1] as { actionId: string }).actionId).toBe((joinCalls[1]![1] as { actionId: string }).actionId);
    expect((takeoverCalls[0]![1] as { actionId: string }).actionId).toBe((takeoverCalls[1]![1] as { actionId: string }).actionId);
  });

  it("replays a pending takeover after remount and clears it when approved", () => {
    const pendingKey = "werewolf-lan:player-takeover:123456";
    const pendingValues = new Map<string, string>();
    const sessionStorage = {
      getItem: vi.fn((key: string) => pendingValues.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => pendingValues.set(key, value)),
      removeItem: vi.fn((key: string) => pendingValues.delete(key))
    };
    const localStorage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn()
    };
    const invitation = { roomCode: "123456", joinToken: "abcdefghijklmnopqrstuvwxyz123456" };
    vi.stubGlobal("window", { localStorage, sessionStorage });

    const firstApi = usePlayerLobby(invitation);
    firstApi.join("Alice");
    const joinCall = socketHarness.socket.emit.mock.calls.find(([event]) => event === "player:join");
    if (!joinCall) throw new Error("Missing player:join call");
    (joinCall[2] as (result: unknown) => void)({ ok: false, code: "NICKNAME_TAKEN", message: "Nickname already used" });
    firstApi.requestTakeover();

    const firstTakeoverCall = takeoverCalls()[0];
    if (!firstTakeoverCall) throw new Error("Missing player:request-takeover call");
    const originalActionId = (firstTakeoverCall[1] as { actionId: string }).actionId;
    (firstTakeoverCall[2] as (result: unknown) => void)({
      ok: true,
      data: { requestId: "22222222-2222-4222-8222-222222222222", nickname: "Alice" }
    });
    expect(sessionStorage.setItem).toHaveBeenCalledWith(pendingKey, JSON.stringify({ actionId: originalActionId, nickname: "Alice" }));

    runCleanups();
    socketHarness.socket.emit.mockClear();
    const restoredApi = usePlayerLobby(invitation);
    expect(restoredApi.takeoverNickname).toBe("Alice");
    dispatch("connect", undefined);

    const replayCall = takeoverCalls()[0];
    if (!replayCall) throw new Error("Missing replayed player:request-takeover call");
    expect(replayCall[1]).toEqual({ ...invitation, nickname: "Alice", actionId: originalActionId });
    expect((hookHarness.state as { takeoverPending: boolean }).takeoverPending).toBe(true);
    (replayCall[2] as (result: unknown) => void)({
      ok: true,
      data: { requestId: "22222222-2222-4222-8222-222222222222", nickname: "Alice" }
    });

    const approvedSession = { credentials: credentialsFixture, lobby: lobby([], { phase: "lobby" }) };
    dispatch("player:takeover-approved", approvedSession);
    expect(sessionStorage.removeItem).toHaveBeenCalledWith(pendingKey);
    expect(pendingValues.has(pendingKey)).toBe(false);
    expect(localStorage.setItem).toHaveBeenCalledWith("werewolf-lan:player:123456", JSON.stringify(credentialsFixture));
    expect((hookHarness.state as { lobby: PlayerLobbyView; takeoverPending: boolean }).lobby).toBe(approvedSession.lobby);
    expect((hookHarness.state as { takeoverPending: boolean }).takeoverPending).toBe(false);
  });

  it("clears a saved takeover when the host rejects it", () => {
    const pendingKey = "werewolf-lan:player-takeover:123456";
    const sessionStorage = {
      getItem: vi.fn(() => JSON.stringify({ actionId: "22222222-2222-4222-8222-222222222222", nickname: "Alice" })),
      setItem: vi.fn(),
      removeItem: vi.fn()
    };
    vi.stubGlobal("window", {
      localStorage: { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() },
      sessionStorage
    });

    usePlayerLobby({ roomCode: "123456", joinToken: "abcdefghijklmnopqrstuvwxyz123456" });
    dispatch("connect", undefined);
    const call = takeoverCalls()[0];
    if (!call) throw new Error("Missing replayed player:request-takeover call");
    (call[2] as (result: unknown) => void)({ ok: true, data: { requestId: "33333333-3333-4333-8333-333333333333", nickname: "Alice" } });

    dispatch("player:takeover-rejected", { message: "Host rejected the request" });

    expect(sessionStorage.removeItem).toHaveBeenCalledWith(pendingKey);
    expect((hookHarness.state as { takeoverPending: boolean; error: string }).takeoverPending).toBe(false);
  });

  it("continues joining when browser storage reads, writes, or cleanup throw", () => {
    const failingStorage = {
      getItem: vi.fn(() => {
        throw new Error("storage unavailable");
      }),
      setItem: vi.fn(() => {
        throw new Error("storage unavailable");
      }),
      removeItem: vi.fn(() => {
        throw new Error("storage unavailable");
      })
    };
    vi.stubGlobal("window", { localStorage: failingStorage, sessionStorage: failingStorage });

    let api: ReturnType<typeof usePlayerLobby> | undefined;
    expect(() => {
      api = usePlayerLobby({ roomCode: "123456", joinToken: "abcdefghijklmnopqrstuvwxyz123456" });
    }).not.toThrow();
    if (!api) throw new Error("Player lobby hook did not initialize");
    api.join("Alice");
    const joinCall = socketHarness.socket.emit.mock.calls.filter(([event]) => event === "player:join").at(-1);
    if (!joinCall) throw new Error("Missing player:join call");
    (joinCall[2] as (result: unknown) => void)({
      ok: true,
      data: { credentials: credentialsFixture, lobby: lobby([], { phase: "lobby" }) }
    });

    expect((hookHarness.state as { lobby: PlayerLobbyView | null; joining: boolean }).lobby).not.toBeNull();
    expect((hookHarness.state as { joining: boolean }).joining).toBe(false);
  });

  it("keeps a takeover pending when session storage is unavailable", () => {
    const sessionStorage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(() => {
        throw new Error("storage unavailable");
      }),
      removeItem: vi.fn(() => {
        throw new Error("storage unavailable");
      })
    };
    vi.stubGlobal("window", {
      localStorage: { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() },
      sessionStorage
    });

    const api = usePlayerLobby({ roomCode: "123456", joinToken: "abcdefghijklmnopqrstuvwxyz123456" });
    api.join("Alice");
    const joinCall = socketHarness.socket.emit.mock.calls.find(([event]) => event === "player:join");
    if (!joinCall) throw new Error("Missing player:join call");
    (joinCall[2] as (result: unknown) => void)({ ok: false, code: "NICKNAME_TAKEN", message: "Nickname already used" });
    api.requestTakeover();

    const call = takeoverCalls()[0];
    if (!call) throw new Error("Missing player:request-takeover call");
    (call[2] as (result: unknown) => void)({
      ok: true,
      data: { requestId: "33333333-3333-4333-8333-333333333333", nickname: "Alice" }
    });

    expect(sessionStorage.setItem).toHaveBeenCalledTimes(1);
    expect((hookHarness.state as { takeoverPending: boolean; error: string }).takeoverPending).toBe(true);
    expect((hookHarness.state as { error: string }).error).not.toBe("");
  });

  it("reuses the reconnect action id across automatic socket reconnects", () => {
    stubCredentials();

    usePlayerLobby({
      roomCode: "123456",
      joinToken: "abcdefghijklmnopqrstuvwxyz123456"
    });
    dispatch("connect", undefined);
    dispatch("connect", undefined);

    const reconnectCalls = socketHarness.socket.emit.mock.calls.filter(([event]) => event === "player:reconnect");
    expect(reconnectCalls).toHaveLength(2);
    expect((reconnectCalls[0]![1] as { actionId: string }).actionId).toBe((reconnectCalls[1]![1] as { actionId: string }).actionId);
  });

  it("keeps credentials and retries transient reconnect failures with capped backoff", async () => {
    vi.useFakeTimers();
    const storage = stubCredentials();

    usePlayerLobby({
      roomCode: "123456",
      joinToken: "abcdefghijklmnopqrstuvwxyz123456"
    });
    dispatch("connect", undefined);

    const actionId = reconnectCall()[1].actionId;
    reconnectCall()[2]({ ok: false, code: "INVALID_REQUEST", message: "操作失败" });

    let current = hookHarness.state as { restoring: boolean; error: string; lobby: PlayerLobbyView | null };
    expect(current.restoring).toBe(true);
    expect(current.error).toBe("操作失败");
    expect(storage.removeItem).not.toHaveBeenCalled();

    for (const delay of [500, 1_000, 2_000, 4_000, 8_000]) {
      await vi.advanceTimersByTimeAsync(delay);
      const call = reconnectCall(reconnectCalls().length - 1);
      expect(call[1].actionId).toBe(actionId);
      expect(call[1]).toEqual({ ...credentialsFixture, actionId });
      call[2]({ ok: false, code: "INVALID_REQUEST", message: "操作失败" });
      current = hookHarness.state as { restoring: boolean; error: string; lobby: PlayerLobbyView | null };
      expect(current.restoring).toBe(true);
      expect(current.error).toBe("操作失败");
    }

    const cappedCallCount = reconnectCalls().length;
    await vi.advanceTimersByTimeAsync(7_999);
    expect(reconnectCalls()).toHaveLength(cappedCallCount);
    await vi.advanceTimersByTimeAsync(1);
    expect(reconnectCalls()).toHaveLength(cappedCallCount + 1);
    expect(reconnectCall(cappedCallCount)[1].actionId).toBe(actionId);

    reconnectCall(cappedCallCount)[2]({
      ok: true,
      data: { credentials: credentialsFixture, lobby: lobby([], { phase: "lobby" }) }
    });

    current = hookHarness.state as { restoring: boolean; error: string; lobby: PlayerLobbyView | null };
    expect(current.restoring).toBe(false);
    expect(current.error).toBe("");
    expect(storage.setItem).toHaveBeenCalledWith("werewolf-lan:player:123456", JSON.stringify(credentialsFixture));
    expect(storage.removeItem).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(20_000);
    expect(reconnectCalls()).toHaveLength(cappedCallCount + 1);
  });

  it("clears stored credentials and stops retrying only when reconnect credentials are revoked", async () => {
    vi.useFakeTimers();
    const storage = stubCredentials();

    usePlayerLobby({
      roomCode: "123456",
      joinToken: "abcdefghijklmnopqrstuvwxyz123456"
    });
    dispatch("connect", undefined);

    reconnectCall()[2]({
      ok: false,
      code: "INVALID_RECONNECT_CREDENTIALS",
      message: "重连凭证无效"
    });

    const current = hookHarness.state as { restoring: boolean; error: string; lobby: PlayerLobbyView | null };
    expect(current.restoring).toBe(false);
    expect(current.lobby).toBeNull();
    expect(current.error).toBe("原设备凭证已失效，请重新加入或申请接管");
    expect(storage.removeItem).toHaveBeenCalledWith("werewolf-lan:player:123456");

    await vi.advanceTimersByTimeAsync(20_000);
    expect(reconnectCalls()).toHaveLength(1);

    dispatch("connect", undefined);
    expect(reconnectCalls()).toHaveLength(1);
  });

  it("ignores stale reconnect acknowledgements after a newer restore succeeds", async () => {
    vi.useFakeTimers();
    const storage = stubCredentials();

    usePlayerLobby({
      roomCode: "123456",
      joinToken: "abcdefghijklmnopqrstuvwxyz123456"
    });
    dispatch("connect", undefined);
    const firstAck = reconnectCall()[2];
    const actionId = reconnectCall()[1].actionId;
    firstAck({ ok: false, code: "INVALID_REQUEST", message: "操作失败" });

    dispatch("connect", undefined);
    expect(reconnectCalls()).toHaveLength(2);
    expect(reconnectCall(1)[1].actionId).toBe(actionId);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(reconnectCalls()).toHaveLength(2);

    const restoredLobby = lobby([message("22222222-2222-4222-8222-222222222222", 1, "restored")]);
    reconnectCall(1)[2]({
      ok: true,
      data: { credentials: credentialsFixture, lobby: restoredLobby }
    });
    expect(storage.setItem).toHaveBeenCalledTimes(1);

    firstAck({
      ok: true,
      data: { credentials: credentialsFixture, lobby: lobby([], { phase: "lobby" }) }
    });
    firstAck({
      ok: false,
      code: "INVALID_RECONNECT_CREDENTIALS",
      message: "重连凭证无效"
    });

    const current = hookHarness.state as { restoring: boolean; error: string; lobby: PlayerLobbyView | null };
    expect(current.restoring).toBe(false);
    expect(current.error).toBe("");
    expect(current.lobby?.publicChat.messages.map((item) => item.id)).toEqual([
      "22222222-2222-4222-8222-222222222222"
    ]);
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    expect(storage.removeItem).not.toHaveBeenCalled();
  });

  it("clears pending reconnect retries on unmount and ignores late acknowledgements", async () => {
    vi.useFakeTimers();
    const storage = stubCredentials();

    usePlayerLobby({
      roomCode: "123456",
      joinToken: "abcdefghijklmnopqrstuvwxyz123456"
    });
    dispatch("connect", undefined);
    const ack = reconnectCall()[2];
    ack({ ok: false, code: "INVALID_REQUEST", message: "操作失败" });

    runCleanups();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(reconnectCalls()).toHaveLength(1);

    ack({ ok: false, code: "INVALID_RECONNECT_CREDENTIALS", message: "重连凭证无效" });
    expect(storage.removeItem).not.toHaveBeenCalled();
  });
});
