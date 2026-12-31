import { DEFAULT_WIN_CONDITION, getRoleFaction, isGodRole, isWolfRole } from "@werewolf/shared";
import type { PlayerId, Role, WinCondition, WolfVoteTarget } from "@werewolf/shared";

export type GameOutcome = "good-win" | "wolf-win" | "draw";

interface NumberedPlayer {
  id: PlayerId;
  number: number;
}

interface OutcomePlayer {
  alive: boolean;
  connection: "online" | "reconnecting" | "offline" | "departed";
  role: Role | null;
}

export function resolvePlurality<T>(votes: readonly T[]): T | null {
  const counts = new Map<T, number>();
  for (const vote of votes) counts.set(vote, (counts.get(vote) ?? 0) + 1);

  const highest = Math.max(0, ...counts.values());
  if (highest === 0) return null;
  const winners = [...counts.entries()].filter(([, count]) => count === highest);
  if (winners.length !== 1) return null;
  const [winner] = winners;
  return winner ? winner[0] : null;
}

export type WolfVoteResolution = { kind: "target"; target: PlayerId } | { kind: "no-kill" } | { kind: "tie" };

export function resolveWolfVote(votes: readonly WolfVoteTarget[]): WolfVoteResolution {
  const validVotes = votes.filter((vote): vote is Exclude<WolfVoteTarget, null> => vote !== null);
  if (validVotes.length === 0) return { kind: "no-kill" };
  const counts = new Map<Exclude<WolfVoteTarget, null>, number>();
  for (const vote of validVotes) counts.set(vote, (counts.get(vote) ?? 0) + 1);
  let highest = 0;
  for (const count of counts.values()) highest = Math.max(highest, count);
  const winners = [...counts.entries()].filter(([, count]) => count === highest);
  if (winners.length !== 1) return { kind: "tie" };
  const winner = winners[0]?.[0];
  return winner && winner !== "no-kill" ? { kind: "target", target: winner } : { kind: "no-kill" };
}

export function resolveWolfAttack(votes: readonly WolfVoteTarget[]): PlayerId | null {
  const resolution = resolveWolfVote(votes);
  return resolution.kind === "target" ? resolution.target : null;
}

export function resolveNightDeaths(
  players: readonly NumberedPlayer[],
  attackedPlayerId: PlayerId | null,
  saved: boolean,
  poisonTargetId: PlayerId | null,
  protectedPlayerId: PlayerId | null = null
): PlayerId[] {
  const deaths = new Set<PlayerId>();
  if (attackedPlayerId && !saved && attackedPlayerId !== protectedPlayerId) deaths.add(attackedPlayerId);
  if (poisonTargetId) deaths.add(poisonTargetId);

  return players
    .filter((player) => deaths.has(player.id))
    .sort((left, right) => left.number - right.number)
    .map((player) => player.id);
}

export function evaluateGameOutcome(players: readonly OutcomePlayer[], winCondition: WinCondition = DEFAULT_WIN_CONDITION): GameOutcome | null {
  const alive = players.filter((player) => player.alive && player.connection !== "departed");
  const goodWin = !alive.some((player) => isWolfRole(player.role));
  const wolfWin =
    winCondition === "slaughter-city"
      ? !alive.some((player) => getRoleFaction(player.role) === "good")
      : !alive.some((player) => player.role === "villager") || !alive.some((player) => isGodRole(player.role));

  if (!goodWin && !wolfWin) return null;
  return goodWin && wolfWin ? "draw" : goodWin ? "good-win" : "wolf-win";
}
