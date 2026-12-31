type Point = { x: number; y: number };

function moveToward(from: Point, toward: Point, distance: number): Point {
  const dx = toward.x - from.x;
  const dy = toward.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: from.x + (dx / length) * distance, y: from.y + (dy / length) * distance };
}

export function routeVoteArrow(from: Point, to: Point, center: Point, seatRadius: number, reciprocal: boolean, laneOffset = 0) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length <= seatRadius * 2) return null;

  // Keep the chord inside the table; reciprocal routes bend in opposite directions.
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const inward = Math.min(1, length / 140) * 0.25;
  const bend = (reciprocal ? Math.min(26, length * 0.2) : 0) + laneOffset;
  const control = {
    x: middle.x + (center.x - middle.x) * inward - (dy / length) * bend,
    y: middle.y + (center.y - middle.y) * inward + (dx / length) * bend
  };
  const clearance = Math.min(5, (length - seatRadius * 2) / 4);
  const start = moveToward(from, control, seatRadius + clearance);
  const tip = moveToward(to, control, seatRadius + clearance);
  const headLength = Math.min(11, Math.hypot(tip.x - start.x, tip.y - start.y) * 0.32);
  const base = moveToward(tip, control, headLength);
  const wing = { x: (tip.y - base.y) * 0.43, y: (base.x - tip.x) * 0.43 };
  return {
    start, control, base, tip,
    left: { x: base.x + wing.x, y: base.y + wing.y },
    right: { x: base.x - wing.x, y: base.y - wing.y }
  };
}

export function getVoteArrowDelay(index: number, count: number): number {
  return Math.round(index * Math.min(50, 300 / Math.max(1, count - 1)));
}
