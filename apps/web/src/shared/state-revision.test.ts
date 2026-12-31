import { describe, expect, it } from "vitest";
import { isRevisionCurrent } from "./state-revision";

describe("isRevisionCurrent", () => {
  it("accepts first, same and newer snapshots", () => {
    expect(isRevisionCurrent(undefined, 0)).toBe(true);
    expect(isRevisionCurrent(4, 4)).toBe(true);
    expect(isRevisionCurrent(4, 5)).toBe(true);
  });

  it("rejects a delayed snapshot from before the latest state", () => {
    expect(isRevisionCurrent(5, 4)).toBe(false);
  });
});
