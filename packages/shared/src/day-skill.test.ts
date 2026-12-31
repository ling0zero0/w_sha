import { describe, expect, it } from "vitest";
import { daySkillKindSchema, daySkillRequestSchema, daySkillUseSchema, gameRecordSchema } from "./index.js";

describe("day skill contracts", () => {
  it("accepts the planned skill kinds and strict target payload", () => {
    const target = "00000000-0000-4000-8000-000000000001";
    expect(daySkillKindSchema.options).toEqual(["self-explode", "duel"]);
    expect(daySkillRequestSchema.parse({ kind: "duel", target })).toEqual({ kind: "duel", target });
    expect(() => daySkillRequestSchema.parse({ kind: "duel", target, extra: true })).toThrow();
  });

  it("keeps a successful use resumable and records it as a game event", () => {
    const playerId = "00000000-0000-4000-8000-000000000001";
    const targetId = "00000000-0000-4000-8000-000000000002";
    expect(daySkillUseSchema.parse({ playerId, kind: "self-explode", targetId, day: 2 })).toEqual({
      playerId,
      kind: "self-explode",
      targetId,
      day: 2
    });
    expect(gameRecordSchema.parse({ type: "day-action", day: 2, detail: "白天技能" }).type).toBe("day-action");
  });
});
