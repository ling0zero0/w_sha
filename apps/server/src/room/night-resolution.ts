import { findPlayer } from "./state.js";
import { resolveNightDeaths, resolveWolfVote } from "../game/rules.js";
import { evaluateWinner, recordDeathCause, recordGameEvent, toNightCandidate, type GameState, type InternalPlayer } from "./state.js";
import { isWolfRole, type PlayerId, type Role } from "@werewolf/shared";

export function isDeathSkillRole(role: Role | null | undefined): role is "hunter" | "wolf-king" {
  return role === "hunter" || role === "wolf-king";
}

function canTriggerDeathSkill(state: GameState, player: InternalPlayer): boolean {
  if (!isDeathSkillRole(player.role) || player.alive || player.connection === "departed") return false;
  if (state.deathSkillUsedPlayerIds.includes(player.id)) return false;
  const causes = state.deathCauses.find((record) => record.playerId === player.id)?.causes ?? [];
  if (causes.includes("witch-poison") || causes.includes("host-correction")) return false;
  if (causes.includes("duel") || causes.includes("self-explode")) return false;
  return player.role === "wolf-king" || !causes.includes("hunter-shot");
}

export function queueNextDeathSkill(state: GameState): boolean {
  const next = state.players.find((player) => canTriggerDeathSkill(state, player));
  if (!next) return false;
  state.pendingHunterResolution = {
    hunterId: next.id,
    origin: state.phase === "exile-result" ? "exile" : "night",
    role: next.role === "wolf-king" ? "wolf-king" : "hunter"
  };
  state.hunterActionSubmitted = false;
  state.hunterShotPlayerId = null;
  return true;
}

export function getActiveWolf(state: GameState, playerId: PlayerId): InternalPlayer | null {
  const player = findPlayer(state, playerId);
  if (!player) return null;
  return state.phase === "first-night" && state.nightStage === "wolf" && isWolfRole(player.role) && player.alive && player.connection !== "departed"
    ? player
    : null;
}

export function lockWolfVoteIfComplete(state: GameState): boolean {
  const onlineWolves = state.players.filter((player) => isWolfRole(player.role) && player.alive && player.connection === "online");
  if (onlineWolves.length === 0 || !onlineWolves.every((player) => player.wolfVoteConfirmed)) return false;
  const votes = state.players
    .filter((player) => isWolfRole(player.role) && player.wolfVoteConfirmed && player.wolfVoteTarget)
    .map((player) => player.wolfVoteTarget!);
  if (votes.length === 0 || new Set(votes).size !== 1) {
    for (const player of state.players) {
      if (!isWolfRole(player.role)) continue;
      player.wolfVoteTarget = null;
      player.wolfVoteConfirmed = false;
    }
    state.wolfVoteLocked = false;
    state.wolfVoteRejected = true;
    return false;
  }
  state.wolfVoteLocked = true;
  state.wolfVoteRejected = false;
  return true;
}

export function advanceFromWolfStage(state: GameState): void {
  const votes = state.players
    .filter((player) => isWolfRole(player.role) && player.wolfVoteConfirmed && player.wolfVoteTarget)
    .map((player) => player.wolfVoteTarget!);
  const resolution = resolveWolfVote(votes);
  state.wolfAttackTargetId = resolution.kind === "target" ? resolution.target : null;
  state.wolfVoteRejected = false;
  state.nightStage = "seer";
  if (!state.players.some((player) => player.role === "seer" && player.alive && player.connection !== "departed")) {
    advanceFromSeerStage(state);
  }
}

export function advanceFromSeerStage(state: GameState): void {
  state.nightStage = "guard";
  if (!state.players.some((player) => player.role === "guard" && player.alive && player.connection !== "departed")) {
    state.guardActionSubmitted = true;
    state.guardTargetId = null;
    advanceFromGuardStage(state);
  }
}

export function advanceFromGuardStage(state: GameState): void {
  state.nightStage = "witch";
  if (!state.players.some((player) => player.role === "witch" && player.alive && player.connection !== "departed")) {
    settleFirstNight(state, false, null);
  }
}

export function settleFirstNight(state: GameState, saved: boolean, poisonTargetId: PlayerId | null): void {
  state.dawnDeathIds = resolveNightDeaths(state.players, state.wolfAttackTargetId, saved, poisonTargetId, state.guardTargetId);
  const deaths = new Set(state.dawnDeathIds);
  for (const player of state.players) {
    if (deaths.has(player.id)) {
      player.alive = false;
      if (poisonTargetId === player.id) recordDeathCause(state, player.id, "witch-poison");
      if (state.wolfAttackTargetId === player.id && !saved && state.guardTargetId !== player.id) recordDeathCause(state, player.id, "wolf-attack");
    }
  }
  if (state.dawnDeathIds.length === 0) {
    recordGameEvent(state, "death", "夜间无人死亡");
  } else {
    for (const id of state.dawnDeathIds) {
      const player = toNightCandidate(state, id)!;
      recordGameEvent(state, "death", `${player.number} 号夜间死亡`);
    }
  }
  state.nightStage = "complete";
  state.pendingWitchAction = null;
  state.phase = "dawn";
  if (!queueNextDeathSkill(state)) evaluateWinner(state);
}

export function completeHunterResolution(state: GameState): void {
  const resolution = state.pendingHunterResolution;
  if (!resolution) return;
  if (!state.deathSkillUsedPlayerIds.includes(resolution.hunterId)) state.deathSkillUsedPlayerIds.push(resolution.hunterId);
  state.pendingHunterResolution = null;
  if (!queueNextDeathSkill(state)) evaluateWinner(state);
}

export function applyHunterShot(state: GameState, target: InternalPlayer): void {
  target.alive = false;
  recordDeathCause(state, target.id, state.pendingHunterResolution?.role === "wolf-king" ? "wolf-king-shot" : "hunter-shot");
  if (state.pendingHunterResolution?.origin === "night" && !state.dawnDeathIds.includes(target.id)) {
    state.dawnDeathIds.push(target.id);
    const playerNumbers = new Map(state.players.map((item) => [item.id, item.number]));
    state.dawnDeathIds.sort((left, right) => (playerNumbers.get(left) ?? 0) - (playerNumbers.get(right) ?? 0));
  }
}
