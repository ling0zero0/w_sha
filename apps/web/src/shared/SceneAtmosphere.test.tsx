import type { RoomPhase } from "@werewolf/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChapterProgress, VillageInvitation } from "./SceneAtmosphere";

describe("ChapterProgress", () => {
  it.each<[RoomPhase | undefined, string]>([
    [undefined, "入席"],
    ["lobby", "入席"],
    ["role-reveal", "身份"],
    ["first-night", "夜幕"],
    ["dawn", "议事"],
    ["last-words", "议事"],
    ["day-speech", "议事"],
    ["day-vote", "裁决"],
    ["exile-result", "裁决"],
    ["game-over", "终章"]
  ])("marks the public chapter for %s", (phase, label) => {
    const html = renderToStaticMarkup(<ChapterProgress phase={phase} />);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toMatch(new RegExp(`aria-current="step"[^>]*>.*?<span>${label}</span>`));
    expect(html).not.toMatch(/狼人|预言家|女巫|守卫|猎人/);
  });

  it("returns to the night chapter on a later night", () => {
    const day = renderToStaticMarkup(<ChapterProgress phase="day-vote" />);
    const night = renderToStaticMarkup(<ChapterProgress phase="first-night" />);
    expect(day).not.toBe(night);
    expect(night).toContain('aria-current="step" class="is-current"><span class="chapter-mark" aria-hidden="true">03</span><span>夜幕</span>');
  });
});

describe("VillageInvitation", () => {
  it("keeps the ornamental emblem hidden from assistive technology", () => {
    const html = renderToStaticMarkup(<VillageInvitation />);
    expect(html).toContain('class="village-emblem" aria-hidden="true"');
    expect(html).toContain("当夜幕落下，每个人都有一个秘密。");
    expect(html).not.toContain("<h1");
  });
});
