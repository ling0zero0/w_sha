import type { DaySkillKind, DaySkillRequest, PlayerId, RoomActionFailure, Role } from "@werewolf/shared";
import { isWolfRole } from "@werewolf/shared";
import { roomFailures as failures } from "../room-failures.js";
import { appendSystemMessage } from "./chat.js";
import { reconcileUnavailableSpeaker } from "./day-procedure.js";
import { evaluateWinner, findPlayer, isLivePlayer, recordDeathCause, recordGameEvent, startNextNight, type GameState } from "./state.js";

export interface DaySkillDefinition {
  kind: DaySkillKind;
  actorRoles: readonly Role[];
}

export interface DaySkillSubmission {
  playerId: PlayerId;
  kind: DaySkillKind;
  targetId: PlayerId;
  day: number;
}

// 白天技能在 day-speech 内即时声明。角色效果由调用方在提交成功后结算，
// 这层只负责阶段、身份、次数和目标边界，避免不同角色各自复制授权逻辑。
export function submitDaySkill(
  state: GameState,
  playerId: PlayerId,
  input: DaySkillRequest,
  definition: DaySkillDefinition
): RoomActionFailure | DaySkillSubmission {
  if (state.phase !== "day-speech") return failures.invalidDayAction();

  const actor = findPlayer(state, playerId);
  if (!isLivePlayer(actor) || !actor.role || !definition.actorRoles.includes(actor.role) || input.kind !== definition.kind) {
    return failures.invalidDayAction();
  }

  if (state.daySkillUses.some((use) => use.playerId === playerId && use.kind === input.kind)) {
    return failures.dayActionLocked();
  }

  const target = findPlayer(state, input.target);
  if (!isLivePlayer(target) || target.id === actor.id) return failures.invalidDayAction();

  const submission = {
    playerId,
    kind: input.kind,
    targetId: target.id,
    day: state.dayNumber
  } satisfies DaySkillSubmission;
  state.daySkillUses.push(submission);
  recordGameEvent(state, "day-action", `${actor.number} 号声明白天技能 ${input.kind}，目标 ${target.number} 号`);
  return submission;
}

export function applyWhiteWolfKingExplosion(state: GameState, submission: DaySkillSubmission): void {
  const actor = findPlayer(state, submission.playerId);
  const target = findPlayer(state, submission.targetId);
  if (!actor || !target) return;

  actor.alive = false;
  target.alive = false;
  recordDeathCause(state, actor.id, "self-explode");
  recordDeathCause(state, target.id, "self-explode");
  recordGameEvent(state, "death", `${actor.number} 号自爆，带走 ${target.number} 号`);
  const targetFaction = isWolfRole(target.role) ? "狼人阵营" : "好人阵营";
  appendSystemMessage(state, `白狼王 ${actor.number} 号${actor.nickname}自爆并带走 ${target.number} 号${target.nickname}，目标为${targetFaction}`);
  startNextNight(state);
  evaluateWinner(state);
}

export function applyKnightDuel(state: GameState, submission: DaySkillSubmission): void {
  const actor = findPlayer(state, submission.playerId);
  const target = findPlayer(state, submission.targetId);
  if (!actor || !target) return;

  if (isWolfRole(target.role)) {
    target.alive = false;
    recordDeathCause(state, target.id, "duel");
    recordGameEvent(state, "death", `${actor.number} 号决斗 ${target.number} 号，目标为狼人并死亡`);
    appendSystemMessage(state, `骑士 ${actor.number} 号${actor.nickname}发动决斗，${target.number} 号${target.nickname}为狼人并死亡`);
    startNextNight(state);
    evaluateWinner(state);
    return;
  }

  actor.alive = false;
  recordDeathCause(state, actor.id, "duel");
  recordGameEvent(state, "death", `${actor.number} 号决斗 ${target.number} 号，目标为好人，骑士死亡`);
  appendSystemMessage(state, `骑士 ${actor.number} 号${actor.nickname}发动决斗，${target.number} 号${target.nickname}为好人，骑士死亡`);
  reconcileUnavailableSpeaker(state, actor.id);
  evaluateWinner(state);
}

export function canWhiteWolfKingExplode(state: GameState, playerId: PlayerId): boolean {
  return state.players.some(
    (player) => player.id !== playerId && player.alive && player.connection !== "departed" && isWolfRole(player.role)
  );
}
