import { describe, expect, it } from "vitest";
import { getHostStageTransition } from "./host-stage-transition";

describe("getHostStageTransition", () => {
  it.each(["dawn", "last-words", "day-speech", "day-vote", "exile-result"] as const)(
    "plays nightfall after %s advances into the next night",
    (phase) => {
      expect(getHostStageTransition(phase, "first-night")).toBe("nightfall");
    }
  );

  it("starts nightfall after role reveal and reveals dawn after a night", () => {
    expect(getHostStageTransition("first-night", "dawn")).toBe("dawn");
    expect(getHostStageTransition("role-reveal", "first-night")).toBe("nightfall");
  });

  it.each([
    ["lobby", "first-night"],
    ["first-night", "last-words"],
    ["day-speech", "day-vote"],
    ["exile-result", "game-over"],
    [null, "dawn"]
  ] as const)("ignores unrelated transition %s → %s", (from, to) => {
    expect(getHostStageTransition(from, to)).toBeNull();
  });
});
