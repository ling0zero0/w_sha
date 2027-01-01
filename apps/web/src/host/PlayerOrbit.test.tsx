import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlayerOrbit } from "./HostScreen";

const players = Array.from({ length: 10 }, (_, index) => ({
  id: `p${index + 1}`,
  number: index + 1,
  nickname: `玩家 ${index + 1}`,
  alive: true
}));

describe("PlayerOrbit", () => {
  it("stretches the arrow layer to the same percentage box as the seats", () => {
    const html = renderToStaticMarkup(
      <PlayerOrbit
        players={players}
        arrows={[{ from: "p1", to: "p4" }]}
        interactive
        label="完整投票箭头图"
      />
    );

    // 席位用 left/top 百分比定位在任意宽高比的容器里，箭头 SVG 必须同步拉伸铺满，
    // 否则 SVG 会按 viewBox 的 5:3 固有比例溢出容器并和席位错位。
    expect(html).toContain('class="player-orbit-arrows"');
    expect(html).toContain('viewBox="0 0 1000 600"');
    expect(html).toContain('preserveAspectRatio="none"');
  });

  it("renders a guide and curved vote paths with a short stagger and separate tones", () => {
    const html = renderToStaticMarkup(
      <PlayerOrbit
        players={players}
        arrows={[
          { from: "p1", to: "p4", tone: "top" },
          { from: "p2", to: "p5", tone: "secondary" }
        ]}
        interactive
        label="完整投票箭头图"
      />
    );

    expect(html).toContain('data-tone="top"');
    expect(html).toContain('data-tone="secondary"');
    expect(html).toContain("--vote-route-delay:0ms");
    expect(html).toContain("--vote-route-delay:50ms");
    expect(html).toMatch(/class="vote-arrow-shaft" d="M[^\"]+ Q/);
    expect(html).not.toContain('class="vote-orbit-guide"');
    expect(html).toContain('class="vote-arrowhead"');
    expect(html).toContain('pathLength="1"');
  });

  it("renders the compact thumbnail copy as decorative non-focusable seats", () => {
    const html = renderToStaticMarkup(
      <PlayerOrbit players={players} arrows={[{ from: "p1", to: "p4" }]} decorative label="票型缩略图" />
    );

    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('role="group"');
    expect(html).toContain('tabindex="-1"');
  });
});
