import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StageEffect } from "./StageEffect";
import { didNightKillStageComplete } from "./stage-effects";

describe("StageEffect", () => {
  it("renders an aria-hidden atmospheric overlay per effect kind", () => {
    const vote = renderToStaticMarkup(<StageEffect kind="vote-start" variant="host" />);
    expect(vote).toContain('data-testid="stage-effect-vote-start"');
    expect(vote).toContain("stage-effect-gavel");
    expect(vote).toContain('aria-hidden="true"');

    const wolf = renderToStaticMarkup(<StageEffect kind="wolf-kill" variant="host" />);
    expect(wolf).toContain("stage-effect-wolf");
    expect(wolf).toContain("stage-effect-claws is-wolf");

    const dawn = renderToStaticMarkup(<StageEffect kind="dawn" variant="player" />);
    expect(dawn).toContain("stage-effect-seam");
    expect(dawn).toContain("is-player");
  });

  it("distinguishes exile claw slashes from a tied vote", () => {
    const exile = renderToStaticMarkup(<StageEffect kind="exile" variant="player" hasExile />);
    expect(exile).toContain("has-exile");
    expect(exile).toContain("stage-effect-claws");

    const tie = renderToStaticMarkup(<StageEffect kind="exile" variant="host" />);
    expect(tie).toContain("is-tie");
    expect(tie).toContain("stage-effect-tie-ring");
    expect(tie).not.toContain("stage-effect-claws");
  });
});

describe("didNightKillStageComplete", () => {
  it("fires once when wolf action resolves into the next night stage", () => {
    expect(didNightKillStageComplete("first-night", "wolf", "first-night", "seer")).toBe(true);
    expect(didNightKillStageComplete("first-night", "wolf", "first-night", "complete")).toBe(true);
    expect(didNightKillStageComplete("last-words", "wolf", "first-night", "seer")).toBe(true);
    expect(didNightKillStageComplete("first-night", "seer", "first-night", "guard")).toBe(false);
    expect(didNightKillStageComplete("first-night", "wolf", "first-night", "wolf")).toBe(false);
    expect(didNightKillStageComplete("first-night", "wolf", "dawn", "complete")).toBe(false);
  });
});
