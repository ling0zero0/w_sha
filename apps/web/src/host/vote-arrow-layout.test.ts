import { describe, expect, it } from "vitest";
import { getVoteArrowDelay, routeVoteArrow } from "./vote-arrow-layout";

const center = { x: 350, y: 200 };
const start = { x: 110, y: 120 };
const end = { x: 590, y: 120 };

function distance(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

describe("vote arrow layout", () => {
  it("curves inside the orbit and keeps the shaft and arrowhead connected outside circular seats", () => {
    const route = routeVoteArrow(start, end, center, 41, false)!;
    expect(route.control.y).toBeGreaterThan(start.y);
    expect(distance(start, route.start)).toBeCloseTo(46);
    expect(distance(end, route.tip)).toBeCloseTo(46);
    expect((route.left.x + route.right.x) / 2).toBeCloseTo(route.base.x);
    expect((route.left.y + route.right.y) / 2).toBeCloseTo(route.base.y);
  });

  it("separates opposite votes instead of drawing over the same path", () => {
    const forward = routeVoteArrow(start, end, center, 41, true)!;
    const reverse = routeVoteArrow(end, start, center, 41, true)!;
    expect(Math.abs(forward.control.y - reverse.control.y)).toBeGreaterThan(30);
    expect(routeVoteArrow(start, start, center, 41, true)).toBeNull();
    const spreadOne = routeVoteArrow(start, end, center, 41, false, -12)!;
    const spreadTwo = routeVoteArrow(start, end, center, 41, false, 12)!;
    expect(Math.abs(spreadOne.control.y - spreadTwo.control.y)).toBeGreaterThan(20);
  });

  it("keeps drawing starts within a short, overlapping cascade even at large tables", () => {
    expect(getVoteArrowDelay(0, 9)).toBe(0);
    expect(getVoteArrowDelay(1, 9)).toBeGreaterThan(0);
    expect(getVoteArrowDelay(8, 9)).toBeLessThanOrEqual(300);
    expect(getVoteArrowDelay(23, 24)).toBeLessThanOrEqual(300);
  });
});
