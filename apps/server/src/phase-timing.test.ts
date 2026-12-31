import { describe, expect, it } from "vitest";
import { NIGHT_STAGE_MINIMUM_MS, resolveStageTiming } from "./phase-timing.js";

describe("resolveStageTiming", () => {
  it("keeps a short visible dwell after night role actions complete", () => {
    expect(resolveStageTiming({ stage: "wolf", configuredMs: 90_000 })).toEqual({
      minimumMs: NIGHT_STAGE_MINIMUM_MS,
      maximumMs: 90_000
    });
    expect(resolveStageTiming({ stage: "seer", configuredMs: 1_000 })).toEqual({
      minimumMs: 1_000,
      maximumMs: 1_000
    });
    expect(resolveStageTiming({ stage: "day-vote", configuredMs: 30_000 })).toEqual({
      minimumMs: 0,
      maximumMs: 30_000
    });
  });

  it("extends exile result to cover its full vote presentation", () => {
    expect(resolveStageTiming({ stage: "exile-result", configuredMs: 8_000, exileArrowCount: 4 })).toEqual({
      minimumMs: 6_000 + 3 * 380 + 440 + 3_000,
      maximumMs: 6_000 + 3 * 380 + 440 + 3_000
    });
  });

  it("respects explicit timing overrides", () => {
    const override = { minimumMs: 50, maximumMs: 30_000 };
    expect(resolveStageTiming({ stage: "wolf", configuredMs: 90_000, override })).toBe(override);
  });
});
