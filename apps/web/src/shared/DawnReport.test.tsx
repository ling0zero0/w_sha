import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { dawnHeadline, DawnNewsSeats } from "./DawnReport";

describe("DawnReport", () => {
  it("formats dawn headlines with seat numbers only", () => {
    expect(dawnHeadline([], false)).toBe("平安夜");
    expect(dawnHeadline([{ number: 6 }], false)).toBe("昨夜，6 号玩家死亡");
    expect(dawnHeadline([{ number: 1 }, { number: 4 }], false)).toBe("昨夜，1 号、4 号玩家死亡");
    expect(dawnHeadline([{ number: 6 }], true)).toBe("等待猎人完成技能");
  });

  it("renders alive and dead seat markers with a death paw", () => {
    const html = renderToStaticMarkup(
      <DawnNewsSeats
        players={[
          { number: 2, alive: false },
          { number: 1, alive: true }
        ]}
        aliveCount={1}
        totalPlayers={2}
      />
    );

    expect(html).toContain('aria-label="存活 1 人，死亡 1 人"');
    expect(html).toContain('aria-label="1 号 · 存活"');
    expect(html).toContain('aria-label="2 号 · 死亡"');
    expect(html).toContain("dawn-news-seat is-dead");
    expect(html).toContain("dawn-news-seat-claws");
    expect(html.indexOf(">1<")).toBeLessThan(html.indexOf(">2<"));
  });
});
