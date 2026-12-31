import { describe, expect, it } from "vitest";
import { orderDaySpeakers } from "./day-procedure.js";

function player(number: number, alive = true, connection = "online") {
  return { id: `player-${number}`, number, alive, connection };
}

describe("orderDaySpeakers", () => {
  it("starts from time modulo alive count on a peaceful night and wraps in seat order", () => {
    const players = [player(1), player(2), player(3), player(4)];
    const now = 60_000 * 5; // 5 % 4 = 1
    expect(orderDaySpeakers(players, [], now)).toEqual(["player-2", "player-3", "player-4", "player-1"]);
  });

  it("skips dead and departed seats when counting alive players", () => {
    const players = [player(1), player(2, false), player(3), player(4, true, "departed")];
    const now = 60_000 * 3; // 3 % 2 = 1 -> second alive player (seat 3)
    expect(orderDaySpeakers(players, [], now)).toEqual(["player-3", "player-1"]);
  });

  it("starts from the next alive seat after the earliest death and wraps around", () => {
    const withDeath2 = [player(1), player(2, false), player(3), player(4), player(5)];
    expect(orderDaySpeakers(withDeath2, ["player-2"], 123_456)).toEqual(["player-3", "player-4", "player-5", "player-1"]);
    const withDeath5 = [player(1), player(2), player(3), player(4), player(5, false)];
    expect(orderDaySpeakers(withDeath5, ["player-5"], 123_456)).toEqual(["player-1", "player-2", "player-3", "player-4"]);
    const withDeath23 = [player(1), player(2, false), player(3, false), player(4), player(5)];
    expect(orderDaySpeakers(withDeath23, ["player-2", "player-3"], 123_456)).toEqual(["player-4", "player-5", "player-1"]);
  });

  it("returns an empty order when nobody can speak", () => {
    expect(orderDaySpeakers([player(1, false)], ["player-1"], 0)).toEqual([]);
  });
});
