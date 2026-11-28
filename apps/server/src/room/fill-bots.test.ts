import { describe, expect, it } from "vitest";
import { LobbyRoom } from "../room.js";
import { fillRuleBots } from "./fill-bots.js";

const token = "abcdefghijklmnopqrstuvwxyz123456";

function createRoom() {
  return new LobbyRoom({
    localAddress: "192.168.1.20",
    webPort: 5173,
    roomCode: "123456",
    joinToken: token
  });
}

function join(room: LobbyRoom, nickname: string, socketId: string) {
  const result = room.join({ roomCode: "123456", joinToken: token, nickname }, socketId);
  if (!result.ok) throw new Error("test setup failed");
  return result.data.lobby.selfId;
}

describe("fillRuleBots", () => {
  it("fills from current seats to the target with deterministic bots", () => {
    const room = createRoom();
    join(room, "林野", "socket-a");
    join(room, "阿岚", "socket-b");

    const result = fillRuleBots(room, 6);

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected fill to succeed");
    expect(result.data.players).toHaveLength(6);
    expect(result.data.players.filter((player) => player.controller === "human")).toHaveLength(2);
    expect(result.data.players.filter((player) => player.controller === "bot")).toEqual([
      expect.objectContaining({ nickname: "机器人 1", botKind: "deterministic" }),
      expect.objectContaining({ nickname: "机器人 2", botKind: "deterministic" }),
      expect.objectContaining({ nickname: "机器人 3", botKind: "deterministic" }),
      expect.objectContaining({ nickname: "机器人 4", botKind: "deterministic" })
    ]);
  });

  it("does not add bots at or above the target across repeated requests", () => {
    const room = createRoom();
    join(room, "林野", "socket-a");
    fillRuleBots(room, 4);
    const beforeRepeat = room.getHostView();

    expect(fillRuleBots(room, 4)).toEqual({ ok: true, data: beforeRepeat });
    expect(fillRuleBots(room, 3)).toEqual({ ok: true, data: beforeRepeat });
    expect(room.getHostView().players).toHaveLength(4);
  });

  it("counts only non-departed players and keeps generated nicknames unique", () => {
    const room = createRoom();
    join(room, "机器人 1", "socket-a");
    const departedPlayerId = join(room, "机器人 2", "socket-b");
    expect(room.markPlayerDeparted(departedPlayerId).ok).toBe(true);

    const result = fillRuleBots(room, 3);

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected fill to succeed");
    const activePlayers = result.data.players.filter((player) => player.connection !== "departed");
    expect(activePlayers).toHaveLength(3);
    expect(result.data.players).toHaveLength(4);
    expect(new Set(result.data.players.map((player) => player.nickname.toLocaleLowerCase())).size).toBe(4);
    expect(result.data.players.filter((player) => player.controller === "bot").map((player) => player.nickname)).toEqual([
      "机器人 3",
      "机器人 4"
    ]);
  });

  it("rejects invalid targets before changing the room", () => {
    const room = createRoom();

    expect(fillRuleBots(room, 2)).toMatchObject({ ok: false, code: "INVALID_REQUEST" });
    expect(fillRuleBots(room, 19)).toMatchObject({ ok: false, code: "INVALID_REQUEST" });
    expect(fillRuleBots(room, 4.5)).toMatchObject({ ok: false, code: "INVALID_REQUEST" });
    expect(room.getHostView().players).toHaveLength(0);
  });

  it("rejects requests after the game has started", () => {
    const room = createRoom();
    fillRuleBots(room, 3);
    room.updateRoleConfiguration({ wolf: 1, villager: 1, seer: 1, witch: 0 });
    expect(room.startGame().ok).toBe(true);
    const beforeRequest = room.getHostView();

    expect(fillRuleBots(room, 6)).toMatchObject({ ok: false, code: "GAME_ALREADY_STARTED" });
    expect(room.getHostView().players).toHaveLength(beforeRequest.players.length);
  });
});
