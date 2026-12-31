import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { chineseDayNumber, DawnNews } from "./DawnNews";

const baseProps = {
  dayNumber: 2,
  deaths: [{ number: 10 }],
  aliveCount: 10,
  totalPlayers: 12,
  players: Array.from({ length: 12 }, (_, index) => ({ number: index + 1, alive: index + 1 !== 10 && index + 1 !== 3 })),
  hunterPending: false,
  clock: { status: "running" as const, deadlineAt: new Date(Date.now() + 8_000).toISOString(), remainingMs: 8_000 }
};

describe("DawnNews", () => {
  it("renders the morning newspaper with deaths, review and counts", () => {
    const html = renderToStaticMarkup(<DawnNews {...baseProps} />);
    expect(html).toContain("天亮了");
    expect(html).toContain(">第二天<");
    expect(html).not.toContain("月夜晨报");
    expect(html).toContain("昨夜，10 号玩家死亡");
    expect(html).toContain(">10<");
    expect(html).toContain(">2<");
    expect(html).toContain("phase-clock");
    expect(html).not.toContain("进入白天流程");
    expect(html).not.toContain("第二日 / 黎明");
    expect(html).not.toContain("新的一天开始了");
    expect(html).not.toContain("接下来");
    expect(html).not.toContain("dawn-news-photo");
    expect(html).not.toContain("<figure");
    expect(html).not.toContain("<img");
  });

  it("renders a peaceful night and the first-day empty review", () => {
    const html = renderToStaticMarkup(
      <DawnNews {...baseProps} dayNumber={1} deaths={[]} aliveCount={12} totalPlayers={12} />
    );
    expect(html).toContain(">平安夜<");
    expect(html).not.toContain("昨夜，平安夜");
    expect(html).not.toContain("昨日回顾");
  });

  it("shows multiple deaths and keeps the continue action", () => {
    const html = renderToStaticMarkup(
      <DawnNews {...baseProps} dayNumber={1} deaths={[{ number: 1 }, { number: 4 }]} />
    );
    expect(html).toContain("昨夜，1 号、4 号玩家死亡");
  });

  it("formats Chinese day numbers for the page title", () => {
    expect(chineseDayNumber(1)).toBe("一");
    expect(chineseDayNumber(2)).toBe("二");
    expect(chineseDayNumber(10)).toBe("十");
    expect(chineseDayNumber(12)).toBe("十二");
    expect(chineseDayNumber(23)).toBe("二十三");
  });

  it("keeps the hunter pending state", () => {
    const html = renderToStaticMarkup(<DawnNews {...baseProps} hunterPending />);
    expect(html).toContain("等待猎人完成技能");
  });
});
