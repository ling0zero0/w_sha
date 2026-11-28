import { randomBytes, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { expect, it, vi } from "vitest";
import type { PlayerLobbyView, RoomActionResult } from "@werewolf/shared";
import { AesGcmSecretBox } from "./ai/secret-box.js";
import { ChatStore } from "./chat-store.js";
import { GameWrites } from "./game-writes.js";
import { GameRuntime } from "./runtime.js";
import { SnapshotStore } from "./snapshot-store.js";
import { ActionLedger, actionFingerprint } from "./socket/action-ledger.js";
import { executeIdempotentAction } from "./socket/context.js";

it("commits a confirmed vote once and restores the same vote from the backup copy", () => {
  const database = new DatabaseSync(":memory:");
  try {
    const snapshots = new SnapshotStore(database);
    const chatStore = new ChatStore(database);
    const actionLedger = new ActionLedger({ database, secretBox: new AesGcmSecretBox(randomBytes(32)) });
    const options = { localAddress: "127.0.0.1", webPort: 5173, chatPersistence: chatStore };
    const runtime = new GameRuntime(options);
    const room = runtime.room;
    const invitation = new URL(room.getJoinUrl());
    for (const nickname of ["甲", "乙", "丙"]) {
      expect(room.join({ roomCode: room.roomCode, joinToken: invitation.searchParams.get("t")!, nickname }, nickname).ok).toBe(true);
    }
    expect(room.updateRoleConfiguration({ wolf: 1, seer: 1, villager: 1, witch: 0 }).ok).toBe(true);
    expect(room.startGame().ok).toBe(true);
    for (let step = 0; step < 24 && room.getTimedStage() !== "day-vote"; step += 1) expect(room.skipCurrentTimedStage().ok).toBe(true);
    expect(room.getTimedStage()).toBe("day-vote");
    const [voterId, targetId] = room.getPlayerIds() as [string, string, ...string[]];
    expect(room.selectDayVote(voterId, targetId).ok).toBe(true);
    const writes = new GameWrites(database, runtime, () => snapshots.save(runtime.createSnapshot()), vi.fn());
    snapshots.save(runtime.createSnapshot());
    const actionId = randomUUID();
    const payload = { confirmed: true };
    const ack = vi.fn<(result: RoomActionResult<PlayerLobbyView>) => void>();
    const broadcast = vi.fn();
    const confirm = vi.fn(() => room.confirmDayVote(voterId, true));
    const vote = () => executeIdempotentAction({ writes, actionLedger }, `player:${voterId}`, "day:confirm-vote", { actionId, payload }, ack, confirm, () => {
      writes.save();
      writes.afterCommit(broadcast);
    });

    database.exec("CREATE TRIGGER refuse_snapshot BEFORE UPDATE ON runtime_snapshot BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    expect(vote).toThrow("disk full");
    expect(ack).not.toHaveBeenCalled();
    expect(broadcast).not.toHaveBeenCalled();
    expect(room.createSnapshot().players.find((player) => player.id === voterId)?.dayVoteConfirmed).toBe(false);
    expect(actionLedger.lookup(`player:${voterId}`, "day:confirm-vote", actionId, actionFingerprint(payload)).kind).toBe("miss");
    database.exec("DROP TRIGGER refuse_snapshot");
    vote();
    vote();
    expect(ack).toHaveBeenCalledTimes(2);
    expect(ack.mock.calls[1]).toEqual(ack.mock.calls[0]);
    expect(broadcast).toHaveBeenCalledOnce();
    expect(confirm).toHaveBeenCalledTimes(2);

    database.prepare("UPDATE runtime_snapshot SET payload = ?").run("broken");
    const restored = new GameRuntime({ ...options, snapshot: snapshots.load()! });
    expect(restored.room.createSnapshot().players.filter((player) => player.dayVoteConfirmed)).toEqual([
      expect.objectContaining({ id: voterId, dayVoteTarget: targetId })
    ]);
    expect(restored.isPhasePaused()).toBe(true);
  } finally {
    database.close();
  }
});
