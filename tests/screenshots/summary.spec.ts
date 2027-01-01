import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

const screenshotDirectory = path.resolve(process.env.SCREENSHOT_OUTPUT_DIR ?? "assets/screenshots");

function dataUrl(name: string): string {
  const file = path.join(screenshotDirectory, name);
  const extension = path.extname(name).slice(1);
  return `data:image/${extension === "jpg" ? "jpeg" : extension};base64,${readFileSync(file).toString("base64")}`;
}

test("compose a README overview from the captured screens", async ({ page }) => {
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 48px;
    background: #0b1420;
    color: #e8edf2;
    font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  }
  header { margin-bottom: 28px; }
  h1 { margin: 0 0 8px; font: 700 44px Georgia, "Songti SC", serif; letter-spacing: .04em; }
  p { margin: 0; color: #b8c4d2; font-size: 18px; }
  .grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 20px; }
  .panel {
    grid-column: span 6;
    border: 1px solid rgba(184,196,210,.38);
    background: rgba(16,21,26,.9);
    border-radius: 4px;
    overflow: hidden;
  }
  .panel.three { grid-column: span 2; }
  .panel img { display: block; width: 100%; height: 420px; object-fit: cover; object-position: top center; }
  .panel.three img { height: 520px; object-position: top center; }
  .caption {
    padding: 12px 16px;
    border-top: 1px solid rgba(184,196,210,.2);
    color: #edc688;
    font-size: 17px;
    font-weight: 700;
    letter-spacing: .08em;
  }
</style>
</head>
<body>
  <header>
    <h1>W_SHA 局域网狼人杀 · 界面总览</h1>
    <p>一台 Windows 主机作为公共屏幕，玩家用手机扫码加入；从入席、身份确认到夜间行动、白天投票与结算。</p>
  </header>
  <main class="grid">
    <section class="panel">
      <img src="${dataUrl("host-lobby.jpg")}" alt="主机大厅">
      <div class="caption">01 主机大厅 · 扫码入席 / 身份配置 / 规则机器人补位</div>
    </section>
    <section class="panel three">
      <img src="${dataUrl("player-experience-upgrade.png")}" alt="玩家加入">
      <div class="caption">02 手机加入</div>
    </section>
    <section class="panel three">
      <img src="${dataUrl("player-role.jpg")}" alt="身份确认">
      <div class="caption">03 私密身份</div>
    </section>
    <section class="panel three">
      <img src="${dataUrl("player-vote.jpg")}" alt="放逐投票">
      <div class="caption">04 放逐投票</div>
    </section>
    <section class="panel">
      <img src="${dataUrl("game-result.jpg")}" alt="对局结算">
      <div class="caption">05 对局结算 · 胜负 / 全部身份 / 行动记录</div>
    </section>
  </main>
</body>
</html>`;

  await page.setViewportSize({ width: 1600, height: 1200 });
  await page.setContent(html);
  await expect(page.getByRole("heading", { name: "W_SHA 局域网狼人杀 · 界面总览" })).toBeVisible();
  await page.screenshot({ path: path.join(screenshotDirectory, "overview.png"), fullPage: true });
});
