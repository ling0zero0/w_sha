import type { RoomPhase } from "@werewolf/shared";

export type HostStageTransitionKind = "nightfall" | "dawn";

const daylightPhases = new Set<RoomPhase>(["dawn", "last-words", "day-speech", "day-vote", "exile-result"]);

export function getHostStageTransition(from: RoomPhase | null, to: RoomPhase | null): HostStageTransitionKind | null {
  if (from === "first-night" && to === "dawn") return "dawn";
  if (to === "first-night" && from !== null && (from === "role-reveal" || daylightPhases.has(from))) return "nightfall";
  return null;
}
