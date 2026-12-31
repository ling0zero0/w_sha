export type StageEffectKind = "nightfall" | "dawn" | "vote-start" | "exile" | "wolf-kill";

/** Detect the wolf stage resolving during a night without revealing the chosen target. */
export function didNightKillStageComplete(
  previousPhase: string | null | undefined,
  previousNightStage: string | null | undefined,
  phase: string | null | undefined,
  nightStage: string | null | undefined
): boolean {
  if (phase !== "first-night" || !nightStage || nightStage === "wolf") return false;
  if (previousPhase !== "first-night") return true;
  return previousNightStage === null || previousNightStage === undefined || previousNightStage === "wolf";
}
