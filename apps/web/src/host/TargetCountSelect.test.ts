import { describe, expect, it } from "vitest";
import { nextTargetOptionIndex } from "./TargetCountSelect";

describe("nextTargetOptionIndex", () => {
  it("wraps arrow navigation across the option list", () => {
    expect(nextTargetOptionIndex(0, "ArrowDown", 3)).toBe(1);
    expect(nextTargetOptionIndex(2, "ArrowDown", 3)).toBe(0);
    expect(nextTargetOptionIndex(0, "ArrowUp", 3)).toBe(2);
    expect(nextTargetOptionIndex(1, "ArrowUp", 3)).toBe(0);
  });

  it("supports Home and End and ignores unrelated keys", () => {
    expect(nextTargetOptionIndex(1, "Home", 4)).toBe(0);
    expect(nextTargetOptionIndex(1, "End", 4)).toBe(3);
    expect(nextTargetOptionIndex(1, "Enter", 4)).toBeNull();
    expect(nextTargetOptionIndex(0, "ArrowDown", 0)).toBeNull();
  });
});
