import type { ChatMessage, HostLobbyView, PublicGameState } from "@werewolf/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Listener = (...args: unknown[]) => void;

interface TestSocket {
  connected: boolean;
  listeners: Map<string, Listener>;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  emit: ReturnType<typeof vi.fn>;
  on: ReturnType<typeof vi.fn>;
}

const hookHarness = vi.hoisted(() => ({
  cleanups: [] as Array<() => void>,
  state: undefined as unknown
}));

const socketHarness = vi.hoisted(() => {
  const sockets: TestSocket[] = [];
  const io = vi.fn((options: unknown) => {
    void options;
    const listeners = new Map<string, Listener>();
    const socket: TestSocket = {
      connected: false,
      listeners,
      connect: vi.fn(() => {
        if (socket.connected) return;
        socket.connected = true;
        listeners.get("connect")?.();
      }),
      disconnect: vi.fn(() => {
        socket.connected = false;
        listeners.get("disconnect")?.("io client disconnect");
      }),
      emit: vi.fn(),
      on: vi.fn((event: string, listener: Listener) => {
        listeners.set(event, listener);
        return socket;
      })
    };
    sockets.push(socket);
    return socket;
  });
  return { io, sockets };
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
  io: socketHarness.io
}));

vi.mock("@werewolf/shared", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@werewolf/shared")>();
  return {
    ...actual,
    hostBootstrapSchema: {
      parse: (value: unknown) => value
    }
  };
});

import { useHostLobby } from "./useHostLobby";

const actionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const oldToken = "old-host-session-token-0000000000000000";
const newToken = "new-host-session-token-0000000000000001";

interface HostStateSnapshot {
  api: "checking" | "connected" | "disconnected";
  socket: "checking" | "connected" | "disconnected";
  lobby: HostLobbyView | null;
  game: PublicGameState | null;
  error: string;
}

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

function lobby(messages: ChatMessage[], phase: HostLobbyView["phase"] = "day-speech"): HostLobbyView {
  return {
    phase,
    publicChat: {
      canSend: false,
      messages
    }
  } as HostLobbyView;
}

function currentState(): HostStateSnapshot {
  return hookHarness.state as HostStateSnapshot;
}

function stubBootstrap(...replies: Array<{ token: string; lobby?: HostLobbyView; status?: number }>) {
  const fetchMock = vi.fn();
  for (const reply of replies) {
    const status = reply.status ?? 200;
    fetchMock.mockResolvedValueOnce({
      ok: status < 400,
      status,
      json: async () => ({
        sessionToken: reply.token,
        lobby: reply.lobby ?? lobby([])
      })
    });
  }
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function waitForSocket(index = 0): Promise<TestSocket> {
  await vi.waitFor(() => expect(socketHarness.sockets.length).toBeGreaterThan(index));
  return socketHarness.sockets[index]!;
}

function fire(socket: TestSocket, event: string, payload?: unknown): void {
  const listener = socket.listeners.get(event);
  if (!listener) throw new Error(`Missing listener for ${event}`);
  listener(payload);
}

function disconnect(socket: TestSocket): void {
  socket.connected = false;
  socket.listeners.get("disconnect")?.("transport close");
}

function actionCalls(socket: TestSocket, event: string): unknown[][] {
  return socket.emit.mock.calls.filter(([called]) => called === event);
}

function runCleanups(): void {
  for (const cleanup of hookHarness.cleanups.splice(0)) cleanup();
}

describe("useHostLobby host session", () => {
  beforeEach(() => {
    vi.useRealTimers();
    runCleanups();
    hookHarness.state = undefined;
    socketHarness.sockets.length = 0;
    socketHarness.io.mockClear();
    vi.unstubAllGlobals();
  });

  it("waits for authoritative host:state before reporting connected and does not buffer actions", async () => {
    const fetchMock = stubBootstrap({ token: oldToken, lobby: lobby([], "lobby") });
    const host = useHostLobby();
    const socket = await waitForSocket();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/host-bootstrap",
      expect.objectContaining({ signal: expect.anything() })
    );
    expect(socketHarness.io).toHaveBeenCalledWith(
      expect.objectContaining({
        auth: { hostSession: oldToken },
        transports: ["websocket", "polling"],
        autoConnect: false,
        reconnection: false
      })
    );
    expect(socket.connected).toBe(true);
    expect(currentState().api).toBe("connected");
    expect(currentState().socket).toBe("checking");
    expect(currentState().lobby?.phase).toBe("lobby");

    host.startGame();
    expect(actionCalls(socket, "host:start-game")).toHaveLength(0);

    fire(socket, "host:state", lobby([], "lobby"));
    expect(currentState().socket).toBe("connected");

    host.startGame();
    expect(actionCalls(socket, "host:start-game")).toEqual([
      [
        "host:start-game",
        expect.objectContaining({ actionId: expect.stringMatching(actionIdPattern) }),
        expect.any(Function)
      ]
    ]);
  });

  it("ignores out-of-order host and game snapshots", async () => {
    const current = lobby([message("current", 4, "newer room state")], "day-speech") as HostLobbyView & { revision: number };
    current.revision = 7;
    stubBootstrap({ token: oldToken, lobby: current });
    useHostLobby();
    const socket = await waitForSocket();
    fire(socket, "host:state", { ...lobby([message("latest", 5, "latest room state")], "day-vote"), revision: 8 });
    fire(socket, "host:state", { ...lobby([message("stale", 3, "stale room state")], "day-speech"), revision: 6 });
    expect(currentState().lobby?.revision).toBe(8);
    expect(currentState().lobby?.publicChat.messages.map(({ content }) => content.kind === "text" ? content.text : "")).toContain("latest room state");
    expect(currentState().lobby?.publicChat.messages.map(({ content }) => content.kind === "text" ? content.text : "")).not.toContain("stale room state");

    fire(socket, "game:public-state", { revision: 9, clock: { status: "running", deadlineAt: null, remainingMs: 15_000 }, interventions: [] });
    fire(socket, "game:public-state", { revision: 8, clock: { status: "running", deadlineAt: null, remainingMs: 1_000 }, interventions: [] });
    expect(currentState().game?.revision).toBe(9);
    expect(currentState().game?.clock.remainingMs).toBe(15_000);
  });

  it("requests an incremental page after the host view cursor and keeps only public channels", async () => {
    const recent = message("22222222-2222-4222-8222-222222222222", 4, "recent");
    stubBootstrap({ token: oldToken, lobby: lobby([recent]) });

    useHostLobby();
    const socket = await waitForSocket();
    fire(socket, "host:state", lobby([recent]));

    const historyCall = actionCalls(socket, "chat:history")[0];
    expect(historyCall?.[1]).toEqual({ afterSequence: 4, limit: 100 });

    const publicMessage = message("33333333-3333-4333-8333-333333333333", 5, "public");
    const privateMessage = message("44444444-4444-4444-8444-444444444444", 6, "private", "wolf-private");
    const ack = historyCall?.[2] as ((result: unknown) => void) | undefined;
    ack?.({
      ok: true,
      data: {
        sessionId: "55555555-5555-4555-8555-555555555555",
        messages: [privateMessage, publicMessage],
        latestSequence: 6,
        hasMore: false
      }
    });

    expect(currentState().lobby?.publicChat.messages).toEqual([recent, publicMessage]);
  });

  it("emits the selected chat mode through the host event after authentication", async () => {
    stubBootstrap({ token: oldToken, lobby: lobby([], "lobby") });

    const host = useHostLobby();
    const socket = await waitForSocket();
    fire(socket, "host:state", lobby([], "lobby"));

    host.updateChatMode("open");

    expect(socket.emit).toHaveBeenCalledWith(
      "host:update-chat-mode",
      expect.objectContaining({
        chatMode: "open",
        actionId: expect.stringMatching(actionIdPattern)
      }),
      expect.any(Function)
    );
  });

  it("emits a shared deterministic add-bot request after authentication", async () => {
    stubBootstrap({ token: oldToken, lobby: lobby([], "lobby") });

    const host = useHostLobby();
    const socket = await waitForSocket();
    fire(socket, "host:state", lobby([], "lobby"));

    host.addBot({
      nickname: "小灰",
      botKind: "deterministic"
    });

    expect(socket.emit).toHaveBeenCalledWith(
      "host:add-bot",
      expect.objectContaining({
        nickname: "小灰",
        botKind: "deterministic",
        actionId: expect.stringMatching(actionIdPattern)
      }),
      expect.any(Function)
    );
  });

  it("emits host:fill-bots with the target count and applies the authoritative result", async () => {
    const initialView = lobby([], "lobby");
    const resultView = lobby([], "day-speech");
    stubBootstrap({ token: oldToken, lobby: initialView });

    const host = useHostLobby();
    const socket = await waitForSocket();
    fire(socket, "host:state", initialView);

    host.fillBots(8);

    const fillCall = actionCalls(socket, "host:fill-bots")[0];
    expect(fillCall?.[1]).toEqual({
      targetPlayerCount: 8,
      actionId: expect.stringMatching(actionIdPattern)
    });

    const ack = fillCall?.[2] as ((result: unknown) => void) | undefined;
    ack?.({ ok: true, data: resultView });

    expect(currentState().lobby?.phase).toBe("day-speech");
  });

  it("does not emit host:fill-bots before authentication or while offline", async () => {
    stubBootstrap(
      { token: oldToken, lobby: lobby([], "lobby") },
      { token: newToken, lobby: lobby([], "lobby") }
    );

    const host = useHostLobby();
    const firstSocket = await waitForSocket();

    host.fillBots(6);
    expect(actionCalls(firstSocket, "host:fill-bots")).toHaveLength(0);

    fire(firstSocket, "host:state", lobby([], "lobby"));
    host.fillBots(8);
    expect(actionCalls(firstSocket, "host:fill-bots")).toHaveLength(1);

    disconnect(firstSocket);
    host.fillBots(10);
    expect(actionCalls(firstSocket, "host:fill-bots")).toHaveLength(1);
  });

  it("rebootstraps with a rotated token after disconnect and gates actions until the new host:state", async () => {
    const fetchMock = stubBootstrap(
      { token: oldToken, lobby: lobby([], "lobby") },
      { token: newToken, lobby: lobby([], "lobby") }
    );
    const host = useHostLobby();
    const firstSocket = await waitForSocket();
    fire(firstSocket, "host:state", lobby([], "lobby"));
    expect(currentState().socket).toBe("connected");

    disconnect(firstSocket);
    expect(currentState().socket).toBe("disconnected");
    host.startGame();
    expect(actionCalls(firstSocket, "host:start-game")).toHaveLength(0);

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const secondSocket = await waitForSocket(1);
    expect(socketHarness.io.mock.calls[1]?.[0]).toMatchObject({ auth: { hostSession: newToken } });
    expect(currentState().socket).toBe("checking");

    host.startGame();
    expect(actionCalls(secondSocket, "host:start-game")).toHaveLength(0);

    fire(secondSocket, "host:state", lobby([], "lobby"));
    expect(currentState().socket).toBe("connected");

    host.startGame();
    expect(actionCalls(secondSocket, "host:start-game")).toHaveLength(1);
  });

  it("ignores an action response that belongs to the previous socket session", async () => {
    const oldView = lobby([], "lobby");
    const newView = lobby([], "day-speech");
    stubBootstrap({ token: oldToken, lobby: oldView }, { token: newToken, lobby: newView });

    const host = useHostLobby();
    const firstSocket = await waitForSocket();
    fire(firstSocket, "host:state", oldView);
    host.startGame();
    const staleAck = actionCalls(firstSocket, "host:start-game")[0]?.[2] as ((result: unknown) => void) | undefined;

    disconnect(firstSocket);
    const secondSocket = await waitForSocket(1);
    fire(secondSocket, "host:state", newView);
    expect(currentState().lobby?.phase).toBe("day-speech");

    staleAck?.({ ok: true, data: oldView });
    expect(currentState().lobby?.phase).toBe("day-speech");
  });

  it("keeps existing chat while reconnecting after a short disconnect", async () => {
    const recent = message("22222222-2222-4222-8222-222222222222", 1, "recent");
    stubBootstrap({ token: oldToken, lobby: lobby([recent]) }, { token: oldToken, lobby: lobby([recent]) });

    useHostLobby();
    const firstSocket = await waitForSocket();
    fire(firstSocket, "host:state", lobby([recent]));

    const next = message("33333333-3333-4333-8333-333333333333", 2, "next");
    fire(firstSocket, "chat:message", next);
    expect(currentState().lobby?.publicChat.messages.map((item) => item.sequence)).toEqual([1, 2]);

    disconnect(firstSocket);
    const secondSocket = await waitForSocket(1);
    fire(secondSocket, "host:state", lobby([recent]));

    expect(currentState().socket).toBe("connected");
    expect(currentState().lobby?.publicChat.messages.map((item) => item.sequence)).toEqual([1, 2]);
  });

  it("refreshes bootstrap when a connected socket never receives host:state", async () => {
    vi.useFakeTimers();
    const fetchMock = stubBootstrap({ token: oldToken }, { token: newToken });

    useHostLobby();
    await vi.advanceTimersByTimeAsync(0);
    expect(socketHarness.sockets).toHaveLength(1);
    expect(currentState().socket).toBe("checking");

    await vi.advanceTimersByTimeAsync(5_000);
    await vi.advanceTimersByTimeAsync(250);
    await vi.advanceTimersByTimeAsync(0);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(socketHarness.io.mock.calls[1]?.[0]).toMatchObject({ auth: { hostSession: newToken } });
  });

  it("ignores a bootstrap response that resolves after unmount", async () => {
    let resolveBootstrap: ((value: unknown) => void) | undefined;
    const fetchMock = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveBootstrap = resolve;
        })
    );
    vi.stubGlobal("fetch", fetchMock);

    useHostLobby();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const stateBeforeUnmount = hookHarness.state;

    runCleanups();
    resolveBootstrap?.({
      ok: true,
      status: 200,
      json: async () => ({ sessionToken: oldToken, lobby: lobby([]) })
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(socketHarness.sockets).toHaveLength(0);
    expect(hookHarness.state).toBe(stateBeforeUnmount);
  });

  it("ignores socket events that arrive after unmount", async () => {
    stubBootstrap({ token: oldToken, lobby: lobby([], "lobby") });
    useHostLobby();
    const socket = await waitForSocket();
    fire(socket, "host:state", lobby([], "lobby"));
    const stateBeforeUnmount = hookHarness.state;

    runCleanups();
    fire(socket, "host:state", lobby([], "day-speech"));
    fire(socket, "chat:message", message("66666666-6666-4666-8666-666666666666", 7, "late"));

    expect(hookHarness.state).toBe(stateBeforeUnmount);
  });
});
