import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";

async function startSixBotGame(page: Page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "玩家名册" })).toBeVisible();

  await page.getByRole("combobox", { name: "快速开局目标人数" }).click();
  await page.getByRole("option", { name: "6 人", exact: true }).click();
  await page.getByRole("button", { name: "应用 6 人目标推荐身份" }).click();
  const fill = page.getByRole("button", { name: "一键补规则机器人" });
  if (await fill.isEnabled()) await fill.click();
  await expect(page.getByTestId("host-player")).toHaveCount(6);

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "开始游戏" }).click();
}

test("host plays the sun and moon sequence before revealing the dawn newspaper", async ({ page }, testInfo) => {
  await startSixBotGame(page);
  const transition = page.getByTestId("host-stage-transition");
  await expect(transition).toHaveAttribute("data-transition", "nightfall");
  await expect(transition.getByText("天黑请闭眼", { exact: true })).toBeAttached();
  await expect(transition.locator(".is-rising [data-celestial=moon]")).toHaveCount(1);
  await expect(transition).toHaveAttribute("aria-hidden", "true");
  await expect(transition).toHaveCSS("pointer-events", "none");
  await expect(transition).toHaveCSS("animation-duration", "4s");

  const newspaper = page.getByTestId("host-dawn-news");
  await expect(transition).toHaveAttribute("data-transition", "dawn", { timeout: 20_000 });
  await expect(transition.locator(".is-rising [data-celestial=sun]")).toHaveCount(1);
  await expect(transition.getByText("天亮了", { exact: true })).toBeAttached();
  await expect(newspaper).toBeVisible();
  await testInfo.attach("dawn-celestial-transition", { body: await page.screenshot(), contentType: "image/png" });
  await expect(transition).toHaveCount(0, { timeout: 5_000 });
  await expect(page.getByRole("heading", { name: "天亮了" })).toBeVisible();
  await expect(newspaper.locator(".dawn-news-headline h2")).toContainText(/平安夜|玩家死亡|等待猎人完成技能/);
  await expect(newspaper.locator(".dawn-news-title")).toContainText("第一天");
  await expect(newspaper).not.toContainText("月夜晨报");
  await expect(newspaper).not.toContainText("月夜纪事");
  await expect(newspaper).not.toContainText("接下来");
  await expect(newspaper).not.toContainText("昨日回顾");
  await expect(newspaper.locator(".dawn-news-seats")).toHaveAttribute("aria-label", /存活 \d+ 人，死亡 \d+ 人/);
  await expect(newspaper.locator(".dawn-news-clock .phase-clock")).toBeVisible();
  await expect(page.locator(".host-info-column")).toBeHidden();
  await expect(page.locator(".host-public-seats")).toBeHidden();

  const layout = await page.evaluate(() => ({
    viewportHeight: window.innerHeight,
    viewportWidth: window.innerWidth,
    documentHeight: document.documentElement.scrollHeight,
    documentWidth: document.documentElement.scrollWidth
  }));
  expect(layout.documentHeight, JSON.stringify(layout)).toBeLessThanOrEqual(layout.viewportHeight);
  expect(layout.documentWidth, JSON.stringify(layout)).toBeLessThanOrEqual(layout.viewportWidth);

  await expect(page.locator(".host-shell")).not.toHaveAttribute("data-phase", "dawn", { timeout: 20_000 });
  await expect(page.getByTestId("host-dawn-news")).toHaveCount(0);
});

test("host skips the day and night animations when reduced motion is enabled", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startSixBotGame(page);

  await expect(page.locator(".host-shell")).toHaveAttribute("data-phase", "first-night");
  await expect(page.getByTestId("host-stage-transition")).toHaveCount(0);
  await expect(page.getByTestId("host-dawn-news")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("host-stage-transition")).toHaveCount(0);
});
