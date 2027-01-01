import type { BotIntent, BotKind, PlayerId, PlayerLobbyView } from "@werewolf/shared";
import { describe, expect, it, vi } from "vitest";
import { executeBotIntent } from "./bot-executor.js";
import { BotManager, DeterministicBotAdapter, type BotAdapter, type BotAdapterFactory, type BotTurnContext } from "./bot-manager.js";
import { LobbyRoom } from "./room.js";

function createRoom(): LobbyRoom {
  return new LobbyRoom({
    localAddress: "192.168.1.20",
    webPort: 5173,
    roomCode: "123456",
    joinToken: "abcdefghijklmnopqrstuvwxyz123456"
  });
}

function addBots(room: LobbyRoom, count: number): PlayerId[] {
  for (let index = 0; index < count; index += 1) {
    expect(room.addBot({ nickname: `Bot ${index + 1}`, botKind: "deterministic" })).toMatchObject({ ok: true });
  }
  return room.getBotSeats().map((seat) => seat.playerId);
}

function configureThreePlayers(room: LobbyRoom): void {
  expect(
    room.updateRoleConfiguration({
      wolf: 1,
      villager: 1,
      seer: 1,
      witch: 0,
      guard: 0,
      hunter: 0,
      idiot: 0
    })
  ).toMatchObject({ ok: true });
}

async function waitFor(predicate: () => boolean, timeoutMs = 1_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error("condition was not reached");
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}

class CallbackAdapter implements BotAdapter {
  readonly kind: BotKind = "deterministic";

  constructor(private readonly callback: (view: PlayerLobbyView, context: BotTurnContext) => Promise<BotIntent | null>) {}

  onView(view: PlayerLobbyView, context: BotTurnContext): Promise<BotIntent | null> {
    return this.callback(view, context);
  }

  async dispose(): Promise<void> {}
}

describe("bot seats", () => {
  it("adds lobby-only bot seats and restores them online without exposing reconnect takeover", () => {
    const room = createRoom();
    const added = room.addBot({ nickname: "Atlas", botKind: "deterministic" });
    expect(added).toMatchObject({
      ok: true,
      data: {
        players: [
          expect.objectContaining({
            nickname: "Atlas",
            connection: "online",
            controller: "bot",
            botKind: "deterministic"
          })
        ]
      }
    });
    expect(room.addBot({ nickname: "atlas", botKind: "deterministic" })).toMatchObject({
      ok: false,
      code: "NICKNAME_TAKEN"
    });
    expect(
      room.requestTakeover(
        {
          roomCode: "123456",
          joinToken: "abcdefghijklmnopqrstuvwxyz123456",
          nickname: "Atlas"
        },
        "socket-1"
      )
    ).toMatchObject({ ok: false, code: "PLAYER_NOT_FOUND" });

    const restored = new LobbyRoom({
      localAddress: "192.168.1.20",
      webPort: 5173,
      snapshot: room.createSnapshot()
    });
    expect(restored.getHostView().players[0]).toMatchObject({
      connection: "online",
      controller: "bot",
      botKind: "deterministic"
    });

    addBots(room, 3);
    expect(
      room.updateRoleConfiguration({
        wolf: 2,
        villager: 1,
        seer: 1,
        witch: 0,
        guard: 0,
        hunter: 0,
        idiot: 0
      })
    ).toMatchObject({ ok: true });
    expect(room.startGame()).toMatchObject({ ok: true });
    for (const { playerId } of room.getBotSeats()) {
      expect(room.confirmRole(playerId)).toMatchObject({ ok: true });
    }
    const views = room.getBotSeats().map((seat) => room.getPlayerView(seat.playerId)!);
    const wolfViews = views.filter((view) => view.privateRole?.role === "wolf");
    const goodViews = views.filter((view) => view.privateRole?.role !== "wolf");
    expect(wolfViews).toHaveLength(2);
    expect(wolfViews.every((view) => view.privateRole?.wolfTeammates.length === 1)).toBe(true);
    expect(wolfViews.every((view) => view.wolfAction !== null)).toBe(true);
    expect(goodViews.every((view) => view.wolfAction === null)).toBe(true);
    expect(room.getHostView().players.every((player) => !("role" in player))).toBe(true);
    expect(room.addBot({ nickname: "Late Bot", botKind: "deterministic" })).toMatchObject({
      ok: false,
      code: "GAME_ALREADY_STARTED"
    });
  });
});

describe("BotManager", () => {
  it("lets a deterministic bot speak and ask a public question on each separate day", async () => {
    const botId = "019bf178-7f24-7e40-b8dc-0c2dd948d5aa";
    const otherId = "019bf178-7f24-7e40-b8dc-0c2dd948d5ab";
    const adapter = new DeterministicBotAdapter();
    const view = {
      selfId: botId,
      phase: "day-speech",
      players: [
        { id: botId, number: 1, nickname: "AI", alive: true },
        { id: otherId, number: 2, nickname: "Player", alive: true }
      ],
      dayState: { dayNumber: 1, currentSpeaker: { id: botId, number: 1, nickname: "AI" } },
      publicChat: { canSend: true, messages: [] }
    } as unknown as PlayerLobbyView;
    const firstSpeech = await adapter.onView(view, { playerId: botId, revision: 1, deadlineAt: new Date().toISOString(), signal: new AbortController().signal });
    expect(firstSpeech).toMatchObject({ type: "chat-send", payload: { content: { kind: "text" } } });
    if (firstSpeech?.type !== "chat-send" || firstSpeech.payload.content.kind !== "text") throw new Error("expected public text speech");
    expect(firstSpeech.payload.content.text).toContain("2号");
    expect(firstSpeech.payload.content.text).toContain("最怀疑谁");
    const sameDayLastWordsView = {
      ...view,
      phase: "last-words",
      publicChat: {
        canSend: true,
        messages: [
          {
            id: "019bf178-7f24-7e40-b8dc-0c2dd948d5ac",
            sequence: 1,
            channel: "day-public",
            day: 1,
            phase: "day-speech",
            sender: { kind: "bot", id: botId, number: 1, nickname: "AI" },
            content: firstSpeech.payload.content,
            createdAt: new Date().toISOString()
          }
        ]
      }
    } as unknown as PlayerLobbyView;
    const finalWords = await adapter.onView(sameDayLastWordsView, { playerId: botId, revision: 2, deadlineAt: new Date().toISOString(), signal: new AbortController().signal });
    expect(finalWords).toMatchObject({ type: "chat-send", payload: { content: { kind: "text" } } });
    if (finalWords?.type !== "chat-send" || finalWords.payload.content.kind !== "text") throw new Error("expected final public text");
    expect(finalWords.payload.content.text).toContain("遗言");

    const secondDayView = {
      ...view,
      revision: 3,
      dayState: { dayNumber: 2, currentSpeaker: { id: botId, number: 1, nickname: "AI" } },
      publicChat: {
        canSend: true,
        messages: [
          {
            id: "019bf178-7f24-7e40-b8dc-0c2dd948d5ac",
            sequence: 1,
            channel: "day-public",
            day: 1,
            phase: "day-speech",
            sender: { kind: "bot", id: botId, number: 1, nickname: "AI" },
            content: firstSpeech.payload.content,
            createdAt: new Date().toISOString()
          },
          {
            id: "019bf178-7f24-7e40-b8dc-0c2dd948d5ad",
            sequence: 2,
            channel: "day-public",
            day: 2,
            phase: "day-speech",
            sender: { kind: "player", id: otherId, number: 2, nickname: "Player" },
            content: { kind: "text", text: "我怀疑3号，因为他的说法前后不一致。" },
            createdAt: new Date().toISOString()
          }
        ]
      }
    } as unknown as PlayerLobbyView;
    const nextSpeech = await adapter.onView(secondDayView, { playerId: botId, revision: 3, deadlineAt: new Date().toISOString(), signal: new AbortController().signal });
    expect(nextSpeech).toMatchObject({ type: "chat-send", payload: { content: { kind: "text" } } });
    if (nextSpeech?.type !== "chat-send" || nextSpeech.payload.content.kind !== "text") throw new Error("expected another public text speech");
    expect(nextSpeech.payload.content.text).toContain("2号");
    expect(nextSpeech.payload.content.text).toContain("判断依据");
    await adapter.dispose();
  });

  it("passes exactly the bot's private player view to its adapter", async () => {
    const room = createRoom();
    const [playerId] = addBots(room, 1);
    let received: PlayerLobbyView | null = null;
    const manager = new BotManager({
      room,
      adapterFactory: () =>
        new CallbackAdapter(async (view) => {
          received = structuredClone(view);
          return null;
        }),
      execute: () => false
    });

    manager.notify();
    await waitFor(() => received !== null);
    expect(received).toEqual(room.getPlayerView(playerId!));
    expect(JSON.stringify(received)).not.toContain("joinToken");
    expect(JSON.stringify(received)).not.toContain("reconnectToken");
    await manager.dispose();
  });

  it("rejects stale and timed-out decisions before they mutate the room", async () => {
    const room = createRoom();
    const playerIds = addBots(room, 3);
    configureThreePlayers(room);
    expect(room.startGame()).toMatchObject({ ok: true });
    const targetId = playerIds[0]!;
    let release: ((intent: BotIntent) => void) | null = null;
    const started = vi.fn();
    const factory: BotAdapterFactory = (_kind, playerId) =>
      new CallbackAdapter(async () => {
        if (playerId !== targetId) return null;
        started();
        return new Promise<BotIntent>((resolve) => {
          release = resolve;
        });
      });
    const manager = new BotManager({
      room,
      adapterFactory: factory,
      timeoutMs: 500,
      execute: (playerId, intent, revision) => executeBotIntent(room, playerId, intent, revision).accepted
    });

    manager.notify();
    await waitFor(() => started.mock.calls.length === 1);
    expect(room.confirmRole(playerIds[1]!)).toMatchObject({ ok: true });
    manager.notify();
    release!({ type: "confirm-role" });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(room.getPlayerView(targetId)?.privateRole?.confirmed).toBe(false);
    await manager.dispose();

    const timeoutRoom = createRoom();
    const timeoutIds = addBots(timeoutRoom, 3);
    configureThreePlayers(timeoutRoom);
    expect(timeoutRoom.startGame()).toMatchObject({ ok: true });
    const timeoutManager = new BotManager({
      room: timeoutRoom,
      timeoutMs: 10,
      adapterFactory: (_kind, playerId) =>
        new CallbackAdapter(async () => {
          if (playerId !== timeoutIds[0]) return null;
          await new Promise((resolve) => setTimeout(resolve, 50));
          return { type: "confirm-role" };
        }),
      execute: (playerId, intent, revision) => executeBotIntent(timeoutRoom, playerId, intent, revision).accepted
    });
    timeoutManager.notify();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(timeoutRoom.getPlayerView(timeoutIds[0]!)?.privateRole?.confirmed).toBe(false);
    await timeoutManager.dispose();
  });

  it("honors an adapter-specific turn timeout", async () => {
    const room = createRoom();
    const [playerId] = addBots(room, 1);
    const executed = vi.fn(() => true);
    const manager = new BotManager({
      room,
      timeoutMs: 10,
      adapterFactory: () => ({
        kind: "llm",
        turnTimeoutMs: 100,
        async onView() {
          await new Promise((resolve) => setTimeout(resolve, 30));
          return { type: "confirm-role" };
        },
        async dispose() {}
      }),
      execute: executed
    });

    manager.notify();
    await waitFor(() => executed.mock.calls.length === 1);

    expect(executed).toHaveBeenCalledWith(playerId, { type: "confirm-role" }, 1);
    await manager.dispose();
  });

  it("contains adapter errors and keeps processing after the next room revision", async () => {
    const room = createRoom();
    const playerIds = addBots(room, 3);
    configureThreePlayers(room);
    expect(room.startGame()).toMatchObject({ ok: true });
    const targetId = playerIds[0]!;
    const onError = vi.fn();
    let calls = 0;
    const manager = new BotManager({
      room,
      onError,
      adapterFactory: (_kind, playerId) =>
        new CallbackAdapter(async () => {
          if (playerId !== targetId) return null;
          calls += 1;
          if (calls === 1) throw new Error("adapter failed");
          return { type: "confirm-role" };
        }),
      execute: (playerId, intent, revision) => executeBotIntent(room, playerId, intent, revision).accepted
    });

    manager.notify();
    await waitFor(() => onError.mock.calls.length === 1);
    expect(room.confirmRole(playerIds[1]!)).toMatchObject({ ok: true });
    manager.notify();
    await waitFor(() => room.getPlayerView(targetId)?.privateRole?.confirmed === true);
    expect(calls).toBeGreaterThanOrEqual(2);
    await manager.dispose();
  });

  it.each([false, true])("cancels queued and active turns on disposal (started=%s)", async (started) => {
    vi.useFakeTimers();
    const room = createRoom();
    addBots(room, 1);
    const onView = vi.fn(async () => new Promise<BotIntent | null>(() => undefined));
    const execute = vi.fn(() => true);
    const manager = new BotManager({
      room,
      adapterFactory: () => ({ kind: "deterministic", onView, dispose: async () => undefined }),
      execute
    });
    try {
      manager.notify();
      if (started) {
        await Promise.resolve();
        expect(onView).toHaveBeenCalledOnce();
        expect(vi.getTimerCount()).toBe(1);
      }
      await manager.dispose();
      await Promise.resolve();
      expect(vi.getTimerCount()).toBe(0);
      expect(onView).toHaveBeenCalledTimes(started ? 1 : 0);
      expect(execute).not.toHaveBeenCalled();
    } finally {
      await manager.dispose();
      vi.useRealTimers();
    }
  });

  it("retries the same room revision after a paused execution is resumed", async () => {
    const room = createRoom();
    const playerIds = addBots(room, 3);
    configureThreePlayers(room);
    expect(room.startGame()).toMatchObject({ ok: true });
    const targetId = playerIds[0]!;
    let paused = true;
    const attempts = vi.fn();
    const manager = new BotManager({
      room,
      adapterFactory: (_kind, playerId) =>
        new CallbackAdapter(async (view) => (playerId === targetId && !view.privateRole?.confirmed ? { type: "confirm-role" } : null)),
      execute: (playerId, intent, revision) => {
        if (playerId !== targetId) return false;
        attempts();
        return executeBotIntent(room, playerId, intent, revision, paused).accepted;
      }
    });

    manager.notify();
    await waitFor(() => attempts.mock.calls.length === 1);
    expect(room.getPlayerView(targetId)?.privateRole?.confirmed).toBe(false);

    paused = false;
    manager.notify(true);
    await waitFor(() => room.getPlayerView(targetId)?.privateRole?.confirmed === true);
    expect(attempts).toHaveBeenCalledTimes(2);
    await manager.dispose();
  });

  it("cancels and disposes an in-flight adapter when its bot seat is removed", async () => {
    const room = createRoom();
    const [playerId] = addBots(room, 1);
    let aborted = false;
    let disposed = false;
    const started = vi.fn();
    const manager = new BotManager({
      room,
      adapterFactory: () => ({
        kind: "deterministic",
        async onView(_view, context) {
          started();
          await new Promise<void>((resolve) => {
            context.signal.addEventListener(
              "abort",
              () => {
                aborted = true;
                resolve();
              },
              { once: true }
            );
          });
          return null;
        },
        async dispose() {
          disposed = true;
        }
      }),
      execute: () => false
    });

    manager.notify();
    await waitFor(() => started.mock.calls.length === 1);
    expect(room.removePlayer(playerId!)).toMatchObject({ ok: true });
    manager.notify();
    await waitFor(() => aborted && disposed);
    await manager.dispose();
  });

  it("runs a deterministic all-bot game through the normal state machine", async () => {
    const room = createRoom();
    addBots(room, 5);
    expect(
      room.updateRoleConfiguration({
        wolf: 1,
        villager: 2,
        seer: 1,
        witch: 1,
        guard: 0,
        hunter: 0,
        idiot: 0
      })
    ).toMatchObject({ ok: true });
    expect(room.startGame()).toMatchObject({ ok: true });

    let manager: BotManager;
    manager = new BotManager({
      room,
      execute: (playerId, intent, revision) => {
        const execution = executeBotIntent(room, playerId, intent, revision);
        if (execution.accepted) queueMicrotask(() => manager.notify());
        return execution.accepted;
      }
    });
    manager.notify();

    const deadline = Date.now() + 4_000;
    while (room.getHostView().phase !== "game-over" && Date.now() < deadline) {
      const phase = room.getHostView().phase;
      if (phase === "dawn") {
        expect(room.continueFromDawn()).toMatchObject({ ok: true });
        manager.notify();
      } else if (phase === "exile-result") {
        expect(room.continueFromExile()).toMatchObject({ ok: true });
        manager.notify();
      }
      await new Promise((resolve) => setTimeout(resolve, 2));
    }

    expect(room.getHostView().phase).toBe("game-over");
    expect(room.getHostView().publicChat.messages.length).toBeGreaterThan(0);
    await manager.dispose();
  }, 5_000);
});
