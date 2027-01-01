import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";

async function assertPageFitsViewport(page: Page): Promise<void> {
  const layout = await page.evaluate(() => {
    const shell = document.querySelector(".host-shell")?.getBoundingClientRect();
    return {
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      documentWidth: document.documentElement.scrollWidth,
      documentHeight: document.documentElement.scrollHeight,
      bodyWidth: document.body.scrollWidth,
      bodyHeight: document.body.scrollHeight,
      shellBottom: shell?.bottom ?? 0
    };
  });

  expect(layout.documentWidth, JSON.stringify(layout)).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.bodyWidth, JSON.stringify(layout)).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.documentHeight, JSON.stringify(layout)).toBeLessThanOrEqual(layout.viewportHeight);
  expect(layout.bodyHeight, JSON.stringify(layout)).toBeLessThanOrEqual(layout.viewportHeight);
  expect(layout.shellBottom, JSON.stringify(layout)).toBeLessThanOrEqual(layout.viewportHeight + 1);
}

async function assertLobbyPanelsInsideViewport(page: Page): Promise<void> {
  const rects = await page.evaluate(() => {
    const selectors = [".join-station", ".roster", ".role-configuration"];
    return {
      viewportHeight: window.innerHeight,
      panels: selectors.map((selector) => {
        const element = document.querySelector(selector);
        const rect = element?.getBoundingClientRect();
        return {
          selector,
          top: rect?.top ?? -1,
          bottom: rect?.bottom ?? Number.POSITIVE_INFINITY
        };
      })
    };
  });

  for (const panel of rects.panels) {
    expect(panel.top, JSON.stringify(panel)).toBeGreaterThanOrEqual(-1);
    expect(panel.bottom, JSON.stringify(panel)).toBeLessThanOrEqual(rects.viewportHeight + 1);
  }
}

test("desktop host layout stays fixed to one screen without a page scrollbar", async ({ page }) => {
  for (const viewport of [
    { width: 1920, height: 1080 },
    { width: 1440, height: 900 },
    { width: 1366, height: 768 },
    { width: 1280, height: 720 }
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "玩家名册" })).toBeVisible();
    await expect(page.locator(".host-stage")).toHaveCount(0);
    await expect(page.locator(".host-footer")).toHaveCount(0);
    await expect(page.locator(".wake-lock-chip")).toHaveCount(0);
    await assertPageFitsViewport(page);
    await assertLobbyPanelsInsideViewport(page);
  }

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "玩家名册" })).toBeVisible();
  await page.getByRole("button", { name: "设置" }).click();
  await expect(page.locator(".host-settings-panel")).toBeVisible();
  const radii = await page.evaluate(() => ({
    room: getComputedStyle(document.querySelector(".topbar-room") as Element).borderTopLeftRadius,
    settings: getComputedStyle(document.querySelector(".host-settings-panel") as Element).borderTopLeftRadius
  }));
  expect(radii).toEqual({ room: "10px", settings: "8px" });
  await page.locator(".host-settings-advanced > summary").click();
  const durationInputRadius = await page
    .locator(".phase-duration-field input")
    .first()
    .evaluate((element) => getComputedStyle(element).borderTopLeftRadius);
  expect(durationInputRadius).toBe("10px");
  await page.getByRole("button", { name: "设置" }).click();
  await expect(page.locator(".host-settings-panel")).toHaveCount(0);
  await page.getByRole("combobox", { name: "快速开局目标人数" }).click();
  await page.getByRole("option", { name: "9 人", exact: true }).click();
  await page.getByRole("button", { name: "应用 9 人目标推荐身份" }).click();
  await page.getByRole("button", { name: "一键补规则机器人" }).click();
  await expect(page.getByTestId("host-player")).toHaveCount(9);

  await assertPageFitsViewport(page);
  await assertLobbyPanelsInsideViewport(page);
  await expect(page.locator(".start-game-button")).toBeInViewport();
  const roster = await page.locator(".roster-list").evaluate((element) => {
    const lastRow = element.querySelector<HTMLElement>("[data-testid=host-player]:last-child");
    const listBounds = element.getBoundingClientRect();
    const rowBounds = lastRow?.getBoundingClientRect();
    return {
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      overflowY: getComputedStyle(element).overflowY,
      lastRowFits: Boolean(rowBounds && rowBounds.bottom <= listBounds.bottom)
    };
  });
  expect(roster.overflowY).toBe("auto");
  expect(roster.scrollHeight > roster.clientHeight || roster.lastRowFits).toBe(true);

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.getByRole("button", { name: "进入投屏模式" }).click();
  await expect(page.locator("main.host-shell")).toHaveClass(/is-projection/);
  await assertPageFitsViewport(page);
  await page.getByRole("button", { name: "退出投屏模式" }).click();
  await expect(page.locator("main.host-shell")).not.toHaveClass(/is-projection/);
});
