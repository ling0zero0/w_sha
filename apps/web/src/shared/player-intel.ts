import type { PlayerLobbyView } from "@werewolf/shared";

export type PlayerRoleHint = {
  label: string;
  tone: "wolf" | "good";
};

export function buildPrivateRoleHints(
  lobby: Pick<PlayerLobbyView, "privateRole" | "seerAction" | "seerInsight" | "players" | "revealedHunterId">
): Record<string, PlayerRoleHint> {
  const hints: Record<string, PlayerRoleHint> = {};
  for (const teammate of lobby.privateRole?.wolfTeammates ?? []) {
    hints[teammate.id] = { label: "狼人", tone: "wolf" };
  }
  const insight =
    lobby.seerInsight ??
    (lobby.seerAction?.inspectedPlayer && lobby.seerAction.result
      ? { inspectedPlayer: lobby.seerAction.inspectedPlayer, result: lobby.seerAction.result }
      : null);
  if (insight) {
    hints[insight.inspectedPlayer.id] = {
      label: insight.result === "wolf" ? "狼人" : "好人",
      tone: insight.result === "wolf" ? "wolf" : "good"
    };
  }
  const revealedHunter = lobby.revealedHunterId ? lobby.players.find((player) => player.id === lobby.revealedHunterId) : undefined;
  if (revealedHunter) {
    hints[revealedHunter.id] = { label: "猎人", tone: "good" };
  }
  return hints;
}
