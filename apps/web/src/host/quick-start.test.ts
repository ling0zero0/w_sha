import { describe, expect, it } from "vitest";
import {
  activePlayerCount,
  DEFAULT_TARGET_PLAYER_COUNT,
  nextBotNickname,
  normalizeTargetPlayerCount,
  parseTargetPlayerCountPreference,
  readTargetPlayerCountPreference,
  recommendedRoleConfiguration,
  saveTargetPlayerCountPreference,
  targetPlayerCountStorageKey
} from "./quick-start";
import type { TargetPlayerCountStorage } from "./quick-start";

function configuredCount(configuration: ReturnType<typeof recommendedRoleConfiguration>): number {
  return (
    configuration.wolf +
    configuration.villager +
    configuration.seer +
    configuration.witch +
    configuration.guard +
    configuration.hunter +
    configuration.idiot +
    configuration.gravekeeper
  );
}

function godCount(configuration: ReturnType<typeof recommendedRoleConfiguration>): number {
  return configuration.seer + configuration.witch + configuration.guard + configuration.hunter + configuration.idiot + configuration.gravekeeper;
}

describe("recommendedRoleConfiguration", () => {
  it("covers the common 6, 9 and 12 player boards", () => {
    expect(recommendedRoleConfiguration(6)).toEqual({
      wolf: 2,
      villager: 2,
      seer: 1,
      witch: 1,
      guard: 0,
      hunter: 0,
      idiot: 0,
      gravekeeper: 0
    });
    expect(recommendedRoleConfiguration(9)).toEqual({
      wolf: 3,
      villager: 3,
      seer: 1,
      witch: 1,
      guard: 0,
      hunter: 1,
      idiot: 0,
      gravekeeper: 0
    });
    expect(recommendedRoleConfiguration(12)).toEqual({
      wolf: 4,
      villager: 4,
      seer: 1,
      witch: 1,
      guard: 1,
      hunter: 1,
      idiot: 0,
      gravekeeper: 0
    });
  });

  it("always fills the target seat count with wolves, villagers and at least one god", () => {
    for (let target = 3; target <= 24; target += 1) {
      const configuration = recommendedRoleConfiguration(target);
      expect(configuredCount(configuration)).toBe(target);
      expect(configuration.wolf).toBeGreaterThanOrEqual(1);
      expect(configuration.villager).toBeGreaterThanOrEqual(1);
      expect(godCount(configuration)).toBeGreaterThanOrEqual(1);
      expect(
        Math.max(configuration.seer, configuration.witch, configuration.guard, configuration.hunter, configuration.idiot, configuration.gravekeeper)
      ).toBeLessThanOrEqual(1);
    }
  });

  it("normalizes tiny or non-finite target counts", () => {
    expect(normalizeTargetPlayerCount(Number.NaN)).toBe(3);
    expect(normalizeTargetPlayerCount(0)).toBe(3);
    expect(normalizeTargetPlayerCount(7.9)).toBe(7);
  });
});

describe("bot helpers", () => {
  it("uses the first free deterministic nickname", () => {
    expect(nextBotNickname([])).toBe("机器人 1");
    expect(nextBotNickname([{ nickname: "机器人 1" }, { nickname: "机器人 3" }])).toBe("机器人 2");
  });

  it("counts only non-departed seats", () => {
    const players = [
      { connection: "online" as const },
      { connection: "offline" as const },
      { connection: "departed" as const }
    ];
    expect(activePlayerCount(players)).toBe(2);
  });
});

function createMemoryStorage(): { values: Map<string, string>; storage: TargetPlayerCountStorage } {
  const values = new Map<string, string>();
  return {
    values,
    storage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        values.set(key, value);
      }
    }
  };
}

describe("target player count preference", () => {
  it("round-trips valid counts by room code", () => {
    const { storage } = createMemoryStorage();

    saveTargetPlayerCountPreference("123456", 6, storage);
    saveTargetPlayerCountPreference("654321", 12, storage);

    expect(readTargetPlayerCountPreference("123456", storage)).toBe(6);
    expect(readTargetPlayerCountPreference("654321", storage)).toBe(12);
    expect(targetPlayerCountStorageKey("123456")).not.toBe(targetPlayerCountStorageKey("654321"));
  });

  it("falls back to the default target for missing or invalid values", () => {
    const { values, storage } = createMemoryStorage();
    const key = targetPlayerCountStorageKey("123456");

    expect(readTargetPlayerCountPreference("123456", storage)).toBe(DEFAULT_TARGET_PLAYER_COUNT);
    for (const invalidValue of ["", " ", "2", "19", "4.5", "1e1", "0x9", "not-a-number"]) {
      values.set(key, invalidValue);
      expect(readTargetPlayerCountPreference("123456", storage)).toBe(DEFAULT_TARGET_PLAYER_COUNT);
    }

    expect(parseTargetPlayerCountPreference("6")).toBe(6);
    expect(parseTargetPlayerCountPreference("18")).toBe(18);
    expect(parseTargetPlayerCountPreference(null)).toBe(DEFAULT_TARGET_PLAYER_COUNT);
  });

  it("does not throw when browser storage access fails", () => {
    const blockedStorage: TargetPlayerCountStorage = {
      getItem: () => {
        throw new Error("storage unavailable");
      },
      setItem: () => {
        throw new Error("storage unavailable");
      }
    };

    expect(readTargetPlayerCountPreference("123456", blockedStorage)).toBe(DEFAULT_TARGET_PLAYER_COUNT);
    expect(() => saveTargetPlayerCountPreference("123456", 6, blockedStorage)).not.toThrow();
  });
});
