import { describe, expect, it } from "vitest";
import { getHostVoteVerdictDelay } from "./useHostVoteReveal";

describe("host vote verdict timing", () => {
  it("lets the final route arrowhead land before a verdict", () => {
    expect(getHostVoteVerdictDelay(0)).toBe(180);
    expect(getHostVoteVerdictDelay(1)).toBe(700);
    expect(getHostVoteVerdictDelay(8)).toBe(1_000);
  });
});
