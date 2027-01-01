import { expect, test, devices } from "@playwright/test";
import path from "node:path";

const screenshotDirectory = path.resolve(process.env.SCREENSHOT_OUTPUT_DIR ?? "assets/screenshots");

test("capture the village stage, invitations and occupied seats", async ({ browser, page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "玩家名册" })).toBeVisible();
  await page.getByRole("heading", { name: "身份配置" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("heading", { name: "身份配置" })).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(screenshotDirectory, "host-experience-upgrade.png"), fullPage: true });
  const invitation = await page.evaluate(async () => {
    const response = await fetch("/api/host-bootstrap");
    return (await response.json()).lobby.joinUrl as string;
  });
  const url = new URL(invitation);
  const context = await browser.newContext({ ...devices["iPhone 13"], reducedMotion: "reduce" });
  try {
    const player = await context.newPage();
    await player.goto(`${new URL(page.url()).origin}${url.pathname}${url.search}`);
    await expect(player.getByRole("heading", { name: "加入游戏" })).toBeVisible();
    await player.screenshot({ path: path.join(screenshotDirectory, "player-experience-upgrade.png"), fullPage: true });
    await player.setViewportSize({ width: 320, height: 667 });
    await player.screenshot({ path: path.join(screenshotDirectory, "player-entry-320.png"), fullPage: true });
    await player.setViewportSize(devices["iPhone 13"].viewport);
    await player.getByLabel("昵称").fill("月下旅人");
    await player.getByRole("button", { name: "进入大厅" }).click();
    await expect(player.getByRole("heading", { name: "已进入大厅" })).toBeVisible();
    await page.locator("details.bot-add-details summary").click();
    for (const nickname of ["烛火旅人", "钟楼守夜人"]) {
      await page.getByLabel("机器人昵称").fill(nickname);
      await page.getByRole("button", { name: "添加", exact: true }).click();
      await expect(page.locator(`[data-testid="host-player"][data-nickname="${nickname}"]`)).toHaveCount(1);
    }
    for (const label of ["狼人数量", "村民数量", "预言家数量"]) {
      await page.getByLabel(label).fill("1");
    }
    await expect(page.getByTestId("start-readiness")).toHaveText("配置就绪");
    await expect(player.locator(".mobile-roster > div")).toHaveCount(3);
    await player.screenshot({ path: path.join(screenshotDirectory, "player-waiting-immersion.png"), fullPage: true });
    await page.screenshot({ path: path.join(screenshotDirectory, "host-seats-immersion.png"), fullPage: true });
  } finally {
    for (const nickname of ["月下旅人", "烛火旅人", "钟楼守夜人"]) {
      const row = page.locator(`[data-testid="host-player"][data-nickname="${nickname}"]`);
      if (await row.count()) {
        await row.getByTitle("移除玩家").click();
        await expect(row).toHaveCount(0);
      }
    }
    await context.close();
  }
});
