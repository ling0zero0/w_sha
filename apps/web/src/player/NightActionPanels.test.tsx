import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GuardActionPanel, WitchActionPanel } from "./NightActionPanels";

describe("NightActionPanels", () => {
  it("shows a waiting state after the witch submits a night action", () => {
    const html = renderToStaticMarkup(
      <WitchActionPanel
        action={{
          active: true,
          attackedPlayer: null,
          antidoteAvailable: true,
          poisonAvailable: true,
          poisonCandidates: [],
          submitted: true
        }}
        disabled={false}
        onSubmit={() => undefined}
      />
    );

    expect(html).toContain("行动已提交");
    expect(html).toContain("等待其他角色行动");
    expect(html).not.toContain("使用解药");
  });

  it("shows a waiting state after the guard submits a night action", () => {
    const html = renderToStaticMarkup(
      <GuardActionPanel
        action={{
          active: true,
          candidates: [],
          protectedPlayer: null,
          submitted: true
        }}
        paused={false}
        connected
        onSubmit={() => undefined}
      />
    );

    expect(html).toContain("守护目标已提交");
    expect(html).toContain("等待其他角色行动");
    expect(html).not.toContain("今晚空守");
  });
});
