import { describe, expect, it } from "vitest";
import { submitDaySkill } from "./day-actions.js";
import { createGameState, createHumanPlayer, type GameState } from "./state.js";

function makeState(): { state: GameState; actorId: string; targetId: string } {
  const state = createGameState({ deferCompletedStages: true, chatPersistence: null });
  const actor = createHumanPlayer(state, { nickname: "白狼", socketId: "actor", reconnectToken: "actor-token" });
  const target = createHumanPlayer(state, { nickname: "目标", socketId: "target", reconnectToken: "target-token" });
  actor.role = "wolf";
  target.role = "villager";
  state.players.push(actor, target);
  state.phase = "day-speech";
  state.dayNumber = 2;
  return { state, actorId: actor.id, targetId: target.id };
}

function failureCode(result: ReturnType<typeof submitDaySkill>): string {
  if (!("ok" in result)) throw new Error("expected day skill validation to fail");
  return result.code;
}

describe("day skill foundation", () => {
  const definition = { kind: "self-explode" as const, actorRoles: ["wolf"] as const };

  it("accepts a live authorized actor during day speech and records one use", () => {
    const { state, actorId, targetId } = makeState();
    const result = submitDaySkill(state, actorId, { kind: "self-explode", target: targetId }, definition);

    expect(result).toEqual({ playerId: actorId, kind: "self-explode", targetId, day: 2 });
    expect(state.daySkillUses).toEqual([result]);
    expect(state.gameRecords.at(-1)?.type).toBe("day-action");
  });

  it("rejects wrong phase, unauthorized role, dead targets, self-targeting and duplicate use", () => {
    const { state, actorId, targetId } = makeState();
    state.phase = "day-vote";
    const wrongPhase = submitDaySkill(state, actorId, { kind: "self-explode", target: targetId }, definition);
    expect(failureCode(wrongPhase)).toBe("INVALID_DAY_ACTION");

    state.phase = "day-speech";
    state.players[0]!.role = "seer";
    const wrongRole = submitDaySkill(state, actorId, { kind: "self-explode", target: targetId }, definition);
    expect(failureCode(wrongRole)).toBe("INVALID_DAY_ACTION");

    state.players[0]!.role = "wolf";
    const wrongTarget = submitDaySkill(state, actorId, { kind: "self-explode", target: actorId }, definition);
    expect(failureCode(wrongTarget)).toBe("INVALID_DAY_ACTION");

    const first = submitDaySkill(state, actorId, { kind: "self-explode", target: targetId }, definition);
    expect(first).toMatchObject({ kind: "self-explode" });
    const duplicate = submitDaySkill(state, actorId, { kind: "self-explode", target: targetId }, definition);
    expect(failureCode(duplicate)).toBe("DAY_ACTION_LOCKED");

    state.daySkillUses = [];
    state.players[1]!.alive = false;
    expect(failureCode(submitDaySkill(state, actorId, { kind: "self-explode", target: targetId }, definition))).toBe("INVALID_DAY_ACTION");
  });
});
