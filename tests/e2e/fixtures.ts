import { expect, test as base, type Page } from "@playwright/test";

async function resetLobby(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("socket-status")).toContainText("实时已连接");
  const accept = (dialog: import("@playwright/test").Dialog) => dialog.accept();
  page.on("dialog", accept);
  try {
    const controlsToggle = page.getByRole("button", { name: "主机操作" });
    if ((await controlsToggle.count()) && (await controlsToggle.getAttribute("aria-expanded")) === "false") {
      await controlsToggle.click();
    }
    const terminate = page.getByRole("button", { name: "终止对局" });
    if ((await terminate.count()) && (await terminate.isEnabled())) {
      await terminate.click();
      await expect(page.getByRole("button", { name: "返回大厅调整" })).toBeVisible();
    }
    const returnToLobby = page.getByRole("button", { name: "返回大厅调整" });
    if (await returnToLobby.count()) await returnToLobby.click();
    await expect(page.getByRole("heading", { name: "玩家名册" })).toBeVisible();
    const rows = page.getByTestId("host-player");
    while (await rows.count()) {
      const count = await rows.count();
      await rows.first().getByTitle("移除玩家").click();
      await expect(rows).toHaveCount(count - 1);
    }
    for (const [label, count] of [
      ["狼人数量", "1"],
      ["村民数量", "1"],
      ["预言家数量", "1"],
      ["女巫数量", "0"],
      ["守卫数量", "0"],
      ["猎人数量", "0"],
      ["白痴数量", "0"],
      ["守墓人数量", "0"]
    ]) {
      await page.getByLabel(label!).fill(count!);
    }
  } finally {
    page.off("dialog", accept);
  }
}

export const test = base.extend<{ cleanLobby: void }>({
  cleanLobby: [
    async ({ page }, use) => {
      await resetLobby(page);
      try {
        await use();
      } finally {
        const cleanupPage = await page.context().newPage();
        try {
          await resetLobby(cleanupPage);
        } finally {
          await cleanupPage.close();
        }
      }
    },
    { auto: true, timeout: 90_000 }
  ]
});
