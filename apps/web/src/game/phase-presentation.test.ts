import type { RoomPhase } from "@werewolf/shared";
import { describe, expect, it } from "vitest";
import { CHAPTERS, chapterIndexForPhase, getPhasePresentation, sceneForPhase, sceneNarration } from "./phase-presentation";

const phases: RoomPhase[] = ["lobby", "role-reveal", "first-night", "dawn", "last-words", "day-speech", "day-vote", "exile-result", "game-over"];

describe("phase presentation", () => {
  it("describes every public phase with a label, chapter and scene", () => {
    for (const phase of phases) {
      const presentation = getPhasePresentation(phase);
      expect(presentation.phase).toBe(phase);
      expect(presentation.label.length).toBeGreaterThan(0);
      expect(presentation.narration.length).toBeGreaterThan(0);
      expect(presentation.chapterLabel).toBe(CHAPTERS[presentation.chapterIndex]?.label);
    }
  });

  it("uses the exact public labels expected by the host stage", () => {
    expect(getPhasePresentation("lobby").label).toBe("等待玩家加入");
    expect(getPhasePresentation("role-reveal").label).toBe("玩家确认身份");
    expect(getPhasePresentation("first-night").label).toBe("夜间行动进行中");
    expect(getPhasePresentation("dawn").label).toBe("天亮了");
    expect(getPhasePresentation("last-words").label).toBe("第一夜遗言");
    expect(getPhasePresentation("day-speech").label).toBe("白天发言");
    expect(getPhasePresentation("day-vote").label).toBe("放逐投票");
    expect(getPhasePresentation("exile-result").label).toBe("放逐结果");
    expect(getPhasePresentation("game-over").label).toBe("对局结束");
  });

  it("never leaks private night roles or sub-stages through public copy", () => {
    for (const phase of phases) {
      const presentation = getPhasePresentation(phase);
      expect(`${presentation.label}${presentation.narration}`).not.toMatch(/预言家|女巫|守卫|猎人|白痴|梦魇|狼美人|狼王/);
    }
  });

  it("keeps chapter mapping and scene mapping aligned with the legacy contract", () => {
    expect(phases.map((phase) => chapterIndexForPhase(phase))).toEqual([0, 1, 2, 3, 3, 3, 4, 4, 5]);
    expect(chapterIndexForPhase(undefined)).toBe(0);
    expect(sceneForPhase("first-night")).toBe("deep-night");
    expect(sceneForPhase("game-over", "wolf-win")).toBe("wolf-victory");
    expect(sceneNarration(null)).toBe("玩家加入后，主持人可以配置并开始游戏。");
  });
});
