import type {
  HostLobbyView,
  ChatMessage,
  PlayerSession,
  RoomActionResult,
  ServerToClientEvents,
  ClientToServerEvents
} from "@werewolf/shared";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { io as createClient, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import {
  fixtureHostSession,
  fixtureJoinToken,
  fixtureRoomCode,
  type FixtureCrashMode
} from "./test-support/persistence-contract.js";
import {
  startPersistentFixture,
  type RunningPersistenceFixture
} from "./test-support/persistence-harness.js";

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface SnapshotPlayer {
  id: string;
  nickname: string;
}

interface SnapshotPayload {
  room: {
    players: SnapshotPlayer[];
  };
}

interface EventCollector<T> {
  drain(): T[];
  next(timeoutMs?: number): Promise<T>;
}

const clients: TestSocket[] = [];
const fixtures: RunningPersistenceFixture[] = [];
const temporaryDirectories: string[] = [];

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createCollector<T>(register: (push: (value: T) => void) => void): EventCollector<T> {
  const values: T[] = [];
  const waiters: Array<{
    resolve: (value: T) => void;
    reject: (error: Error) => void;
    timer: NodeJS.Timeout;
  }> = [];

  register((value) => {
    const waiter = waiters.shift();
    if (!waiter) {
      values.push(value);
      return;
    }
    clearTimeout(waiter.timer);
    waiter.resolve(value);
  });

  return {
    drain: () => values.splice(0),
    next: (timeoutMs = 2_000) => {
      const value = values.shift();
      if (value !== undefined) return Promise.resolve(value);
      return new Promise<T>((resolve, reject) => {
        const waiter = {
          resolve,
          reject,
          timer: setTimeout(() => {
            const index = waiters.indexOf(waiter);
            if (index >= 0) waiters.splice(index, 1);
            reject(new Error(`timed out after ${timeoutMs}ms waiting for an event`));
          }, timeoutMs)
        };
        waiters.push(waiter);
      });
    }
  };
}

function createTestClient(url: string, auth?: { hostSession: string }): TestSocket {
  const socket: TestSocket = createClient(url, {
    transports: ["websocket"],
    reconnection: false,
    ...(auth ? { auth } : {})
  });
  clients.push(socket);
  return socket;
}

async function waitForConnection(socket: TestSocket): Promise<void> {
  if (socket.connected) return;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("timed out waiting for socket connection"));
    }, 5_000);
    const cleanup = (): void => {
      clearTimeout(timer);
      socket.off("connect", onConnect);
      socket.off("connect_error", onError);
    };
    const onConnect = (): void => {
      cleanup();
      resolve();
    };
    const onError = (error: Error): void => {
      cleanup();
      reject(error);
    };
    socket.once("connect", onConnect);
    socket.once("connect_error", onError);
  });
}

async function connectHost(fixture: RunningPersistenceFixture): Promise<{
  socket: TestSocket;
  states: EventCollector<HostLobbyView>;
  initialState: HostLobbyView;
}> {
  const socket = createTestClient(fixture.url, { hostSession: fixture.hostSession });
  const states = createCollector<HostLobbyView>((push) => socket.on("host:state", push));
  await waitForConnection(socket);
  const initialState = await states.next(5_000);
  states.drain();
  return { socket, states, initialState };
}

async function waitForHostPhase(
  states: EventCollector<HostLobbyView>,
  phase: HostLobbyView["phase"],
  timeoutMs = 5_000
): Promise<HostLobbyView> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const state = await states.next(Math.max(1, deadline - Date.now()));
    if (state.phase === phase) return state;
  }
  throw new Error(`host did not reach phase ${phase} within ${timeoutMs}ms`);
}

async function createDatabasePath(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "werewolf-game-commit-"));
  temporaryDirectories.push(directory);
  return join(directory, "runtime.sqlite");
}

async function launchFixture(databasePath: string, crashMode: FixtureCrashMode = "none"): Promise<RunningPersistenceFixture> {
  const fixture = await startPersistentFixture({ databasePath, crashMode });
  fixtures.push(fixture);
  return fixture;
}

function joinPayload(nickname: string, actionId: string) {
  return {
    roomCode: fixtureRoomCode,
    joinToken: fixtureJoinToken,
    nickname,
    actionId
  };
}

function withDatabase<T>(databasePath: string, action: (database: DatabaseSync) => T): T {
  const database = new DatabaseSync(databasePath);
  try {
    return action(database);
  } finally {
    database.close();
  }
}

function actionLedgerRowCount(databasePath: string, actionId: string): number {
  return withDatabase(databasePath, (database) => {
    const row = database
      .prepare("SELECT COUNT(*) AS count FROM action_ledger WHERE action_id = ?")
      .get(actionId) as { count: number | bigint };
    return Number(row.count);
  });
}

function snapshotPlayers(databasePath: string): SnapshotPlayer[] {
  return withDatabase(databasePath, (database) => {
    const row = database.prepare("SELECT payload FROM runtime_snapshot WHERE id = 1").get() as
      | { payload: string }
      | undefined;
    if (!row) return [];
    return (JSON.parse(row.payload) as SnapshotPayload).room.players;
  });
}

function chatMessageCount(databasePath: string): number {
  return withDatabase(databasePath, (database) => {
    const row = database.prepare("SELECT COUNT(*) AS count FROM chat_messages").get() as {
      count: number | bigint;
    };
    return Number(row.count);
  });
}

function installLedgerFailureTrigger(databasePath: string): void {
  withDatabase(databasePath, (database) => {
    database.exec(`
      CREATE TRIGGER fixture_fail_action_ledger
      BEFORE INSERT ON action_ledger
      BEGIN
        SELECT RAISE(ABORT, 'fixture injected action ledger failure');
      END
    `);
  });
}

function removeLedgerFailureTrigger(databasePath: string): void {
  withDatabase(databasePath, (database) => {
    database.exec("DROP TRIGGER IF EXISTS fixture_fail_action_ledger");
  });
}

afterEach(async () => {
  for (const client of clients.splice(0)) client.disconnect();
  await Promise.all(fixtures.splice(0).map((fixture) => fixture.stop()));
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 })
    )
  );
});

describe("game commit persistence", () => {
  it(
    "leaves no durable join when the server is killed before COMMIT, then accepts the same actionId",
    async () => {
      const databasePath = await createDatabasePath();
      const actionId = randomUUID();
      const payload = joinPayload("BeforeJoin", actionId);
      const crashed = await launchFixture(databasePath, "before-commit");
      const player = createTestClient(crashed.url);
      const acknowledgements: Array<RoomActionResult<PlayerSession>> = [];
      await waitForConnection(player);

      player.emit("player:join", payload, (result) => {
        acknowledgements.push(result);
      });
      await crashed.waitForExit();
      player.disconnect();

      expect(acknowledgements).toHaveLength(0);
      expect(actionLedgerRowCount(databasePath, actionId)).toBe(0);
      expect(snapshotPlayers(databasePath)).toEqual([]);

      const restarted = await launchFixture(databasePath);
      const host = await connectHost(restarted);
      const retryPlayer = createTestClient(restarted.url);
      await waitForConnection(retryPlayer);
      const retried = await retryPlayer.emitWithAck("player:join", payload);

      expect(retried).toMatchObject({ ok: true });
      if (!retried.ok) throw new Error(`retry should have joined: ${retried.code} ${retried.message}`);
      const hostState = await host.states.next();
      expect(hostState.players.filter((candidate) => candidate.nickname === "BeforeJoin")).toHaveLength(1);
      expect(hostState.players.find((candidate) => candidate.nickname === "BeforeJoin")?.id).toBe(
        retried.data.lobby.selfId
      );
      expect(actionLedgerRowCount(databasePath, actionId)).toBe(1);
      expect(snapshotPlayers(databasePath).filter((candidate) => candidate.nickname === "BeforeJoin")).toHaveLength(1);
    },
    25_000
  );

  it(
    "replays the same actionId and restores the committed join after stopping before ACK",
    async () => {
      const databasePath = await createDatabasePath();
      const actionId = randomUUID();
      const payload = joinPayload("AfterCommit", actionId);
      const crashed = await launchFixture(databasePath, "after-commit");
      const hostBeforeCrash = await connectHost(crashed);
      const player = createTestClient(crashed.url);
      const acknowledgements: Array<RoomActionResult<PlayerSession>> = [];
      await waitForConnection(player);

      player.emit("player:join", payload, (result) => {
        acknowledgements.push(result);
      });
      const exit = await crashed.waitForExit();
      player.disconnect();

      expect(exit.code).toBe(99);
      expect(acknowledgements).toHaveLength(0);
      expect(hostBeforeCrash.states.drain()).toEqual([]);
      expect(actionLedgerRowCount(databasePath, actionId)).toBe(1);
      const committedPlayers = snapshotPlayers(databasePath).filter((candidate) => candidate.nickname === "AfterCommit");
      expect(committedPlayers).toHaveLength(1);

      const restarted = await launchFixture(databasePath);
      const host = await connectHost(restarted);
      const restoredState = host.initialState;
      expect(restoredState.players.filter((candidate) => candidate.nickname === "AfterCommit")).toHaveLength(1);

      const replayPlayer = createTestClient(restarted.url);
      await waitForConnection(replayPlayer);
      const replayed = await replayPlayer.emitWithAck("player:join", payload);

      expect(replayed).toMatchObject({ ok: true });
      if (!replayed.ok) {
        throw new Error(`replay should have returned the committed session: ${replayed.code} ${replayed.message}`);
      }
      const restoredPlayer = restoredState.players.find((candidate) => candidate.nickname === "AfterCommit");
      expect(replayed.data.lobby.selfId).toBe(restoredPlayer?.id);
      expect(replayed.data.lobby.selfId).toBe(committedPlayers[0]?.id);
      expect(actionLedgerRowCount(databasePath, actionId)).toBe(1);
      expect(snapshotPlayers(databasePath).filter((candidate) => candidate.nickname === "AfterCommit")).toHaveLength(1);
    },
    25_000
  );

  it(
    "rolls back a failed SQLite ledger write without a success broadcast and retries in-process",
    async () => {
      const databasePath = await createDatabasePath();
      const actionId = randomUUID();
      const payload = joinPayload("TriggerRetry", actionId);
      const fixture = await launchFixture(databasePath);
      const host = await connectHost(fixture);
      const player = createTestClient(fixture.url);
      await waitForConnection(player);
      installLedgerFailureTrigger(databasePath);

      const failed = await player.emitWithAck("player:join", payload);
      expect(failed.ok).toBe(false);
      await delay(250);
      expect(host.states.drain()).toEqual([]);
      expect(actionLedgerRowCount(databasePath, actionId)).toBe(0);
      expect(snapshotPlayers(databasePath)).toEqual([]);

      removeLedgerFailureTrigger(databasePath);
      const retried = await player.emitWithAck("player:join", payload);

      expect(retried).toMatchObject({ ok: true });
      if (!retried.ok) throw new Error(`in-process retry should have joined: ${retried.code} ${retried.message}`);
      const hostState = await host.states.next();
      expect(hostState.players.filter((candidate) => candidate.nickname === "TriggerRetry")).toHaveLength(1);
      expect(hostState.players.find((candidate) => candidate.nickname === "TriggerRetry")?.id).toBe(
        retried.data.lobby.selfId
      );
      expect(actionLedgerRowCount(databasePath, actionId)).toBe(1);
      expect(snapshotPlayers(databasePath).filter((candidate) => candidate.nickname === "TriggerRetry")).toHaveLength(1);
    },
    25_000
  );

  it(
    "rolls back a failed day-speech chat write, retries the same actionId once, and restores one message after restart",
    async () => {
      const databasePath = await createDatabasePath();
      const fixture = await launchFixture(databasePath);
      const host = await connectHost(fixture);
      const hostChat = createCollector<ChatMessage>((push) => host.socket.on("chat:message", push));
      const players: TestSocket[] = [];

      for (const nickname of ["P1", "P2", "P3"]) {
        const player = createTestClient(fixture.url);
        await waitForConnection(player);
        const joined = await player.emitWithAck("player:join", joinPayload(nickname, randomUUID()));
        expect(joined).toMatchObject({ ok: true });
        players.push(player);
      }

      expect(
        await host.socket.emitWithAck("host:update-role-configuration", {
          wolf: 1,
          villager: 1,
          seer: 0,
          witch: 0,
          hunter: 1
        })
      ).toMatchObject({ ok: true });
      expect(await host.socket.emitWithAck("host:update-chat-mode", { chatMode: "open" })).toMatchObject({
        ok: true
      });
      expect(await host.socket.emitWithAck("host:start-game")).toMatchObject({ ok: true });
      for (const player of players) {
        expect(await player.emitWithAck("player:confirm-role")).toMatchObject({ ok: true });
      }
      await waitForHostPhase(host.states, "first-night");
      const skippedNight = await host.socket.emitWithAck("host:skip-night-phase");
      if (!skippedNight.ok) {
        throw new Error(`skip-night-phase setup should succeed: ${skippedNight.code} ${skippedNight.message}`);
      }
      const daySpeech = await host.socket.emitWithAck("host:continue-from-dawn");
      expect(daySpeech).toMatchObject({
        ok: true,
        data: { phase: "day-speech" }
      });
      if (!daySpeech.ok) throw new Error("day-speech setup should succeed");
      expect(daySpeech.data.players).toHaveLength(3);

      installLedgerFailureTrigger(databasePath);
      const actionId = randomUUID();
      const text = "Persisted day chat";
      const payload = {
        channel: "day-public" as const,
        content: { kind: "text" as const, text },
        actionId
      };
      const failed = await players[0]!.emitWithAck("chat:send", payload);

      expect(failed.ok).toBe(false);
      await delay(250);
      expect(hostChat.drain()).toEqual([]);
      expect(chatMessageCount(databasePath)).toBe(0);
      expect(actionLedgerRowCount(databasePath, actionId)).toBe(0);

      removeLedgerFailureTrigger(databasePath);
      const retried = await players[0]!.emitWithAck("chat:send", payload);

      expect(retried).toMatchObject({ ok: true });
      if (!retried.ok) throw new Error(`chat retry should have succeeded: ${retried.code} ${retried.message}`);
      const delivered = await hostChat.next();
      expect(delivered).toMatchObject({
        channel: "day-public",
        content: { kind: "text", text }
      });
      await delay(150);
      expect(hostChat.drain()).toEqual([]);
      expect(chatMessageCount(databasePath)).toBe(1);
      expect(actionLedgerRowCount(databasePath, actionId)).toBe(1);

      await fixture.stop();
      const restarted = await launchFixture(databasePath);
      const restartedHost = await connectHost(restarted);
      const history = await restartedHost.socket.emitWithAck("chat:history", {
        afterSequence: 0,
        limit: 100
      });

      expect(history).toMatchObject({ ok: true });
      if (!history.ok) throw new Error(`history should load after restart: ${history.code} ${history.message}`);
      expect(history.data.messages).toHaveLength(1);
      expect(history.data.messages[0]).toMatchObject({
        channel: "day-public",
        content: { kind: "text", text }
      });
      expect(chatMessageCount(databasePath)).toBe(1);
    },
    45_000
  );

  it(
    "approves an offline takeover after restart and replays the approved seat for the original actionId",
    async () => {
      const databasePath = await createDatabasePath();
      const fixture = await launchFixture(databasePath);
      const host = await connectHost(fixture);
      const seat = joinPayload("TakeoverSeat", randomUUID());
      const original = createTestClient(fixture.url);
      await waitForConnection(original);
      const joined = await original.emitWithAck("player:join", seat);
      if (!joined.ok) throw new Error(`takeover target join should succeed: ${joined.code} ${joined.message}`);

      const peer = createTestClient(fixture.url);
      await waitForConnection(peer);
      const peerJoined = await peer.emitWithAck("player:join", joinPayload("OfflinePeer", randomUUID()));
      if (!peerJoined.ok) throw new Error(`offline peer join should succeed: ${peerJoined.code} ${peerJoined.message}`);

      const takeoverActionId = randomUUID();
      const takeoverPayload = {
        roomCode: fixtureRoomCode,
        joinToken: fixtureJoinToken,
        nickname: "TakeoverSeat",
        actionId: takeoverActionId
      };
      const requester = createTestClient(fixture.url);
      await waitForConnection(requester);
      const requested = await requester.emitWithAck("player:request-takeover", takeoverPayload);
      if (!requested.ok) {
        throw new Error(`takeover request should succeed: ${requested.code} ${requested.message}`);
      }

      await fixture.stop();
      const restarted = await launchFixture(databasePath);
      const restartedHost = await connectHost(restarted);
      expect(
        restartedHost.initialState.players
          .filter((player) => ["TakeoverSeat", "OfflinePeer"].includes(player.nickname))
          .map((player) => player.connection)
      ).toEqual(["offline", "offline"]);
      expect(restartedHost.initialState.takeoverRequests).toEqual([
        expect.objectContaining({
          id: requested.data.requestId,
          nickname: "TakeoverSeat"
        })
      ]);
      expect(JSON.stringify(restartedHost.initialState)).not.toContain(takeoverActionId);

      const approved = await restartedHost.socket.emitWithAck("host:resolve-takeover", {
        requestId: requested.data.requestId,
        approved: true
      });
      expect(approved).toMatchObject({
        ok: true,
        data: { takeoverRequests: [] }
      });
      if (!approved.ok) throw new Error(`offline takeover approval should succeed: ${approved.code} ${approved.message}`);
      expect(JSON.stringify(approved.data)).not.toContain(takeoverActionId);
      const approvedHostState = await restartedHost.states.next();
      expect(approvedHostState.takeoverRequests).toEqual([]);
      expect(JSON.stringify(approvedHostState)).not.toContain(takeoverActionId);

      const replayRequester = createTestClient(restarted.url);
      const approvals = createCollector<PlayerSession>((push) => replayRequester.on("player:takeover-approved", push));
      await waitForConnection(replayRequester);
      const replayed = await replayRequester.emitWithAck("player:request-takeover", takeoverPayload);
      expect(replayed).toEqual(requested);
      const replacementSession = await approvals.next(5_000);
      expect(replacementSession.lobby.selfId).toBe(joined.data.lobby.selfId);
      expect(replacementSession.credentials.reconnectToken).not.toBe(joined.data.credentials.reconnectToken);

      const stale = createTestClient(restarted.url);
      await waitForConnection(stale);
      expect(await stale.emitWithAck("player:reconnect", joined.data.credentials)).toMatchObject({
        ok: false,
        code: "INVALID_RECONNECT_CREDENTIALS"
      });
    },
    30_000
  );
});
