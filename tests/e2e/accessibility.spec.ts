import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("AI tabs support arrow keys, wrapping and named panels", async ({ page }) => {
  await page.goto("/ai");
  const providers = page.getByRole("tab", { name: /服务连接/ });
  const models = page.getByRole("tab", { name: /模型/ });
  const profiles = page.getByRole("tab", { name: /机器人档案/ });
  await expect(providers).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toHaveAccessibleName(/服务连接/);
  const setupGuide = page.getByRole("list", { name: "AI 玩家配置步骤" });
  await expect(setupGuide).toContainText("1. 服务连接");
  await expect(setupGuide).toContainText("2. 模型");
  await expect(setupGuide).toContainText("3. 机器人档案");
  await expect(page.getByText(/请求由运行游戏服务的电脑发出/)).toBeVisible();
  const apiProtocol = page.getByLabel("接口格式");
  await expect(apiProtocol.locator("option")).toHaveCount(2);
  await apiProtocol.selectOption("openai-responses");
  await expect(page.locator(".ai-inline-notice")).toContainText("/responses");
  await apiProtocol.selectOption("openai-compatible-chat");
  await expect(page.locator(".ai-inline-notice")).toContainText("/chat/completions");
  await models.click();
  await expect(page.getByText("保存模型配置后，才能测试它是否可以连接。")).toBeVisible();
  await providers.click();
  await providers.focus();
  await page.keyboard.press("ArrowRight");
  await expect(models).toBeFocused();
  await expect(models).toHaveAttribute("aria-selected", "true");
  await expect(providers).toHaveAttribute("tabindex", "-1");
  await expect(page.getByRole("tabpanel")).toHaveAccessibleName(/模型/);
  await page.keyboard.press("End");
  await expect(profiles).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(providers).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(profiles).toBeFocused();
  await page.keyboard.press("Home");
  await expect(providers).toBeFocused();
});

test("clipboard permission failure exposes a selectable complete invitation", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new DOMException("Permission denied", "NotAllowedError");
        }
      }
    });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "玩家名册" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.scene)).toBe("waiting-hall");
  await page.getByRole("button", { name: "邀请玩家" }).click();
  await page.getByLabel("复制加入链接").click();
  await expect(page.getByRole("status").filter({ hasText: "浏览器无法自动复制" })).toBeVisible();
  const fallback = page.getByLabel("完整加入链接");
  const value = await fallback.inputValue();
  expect(new URL(value).pathname).toMatch(/^\/join\/\d{6}$/);
  expect(new URL(value).search.length).toBeGreaterThan(0);
  await fallback.focus();
  expect(await fallback.evaluate((element: HTMLInputElement) => element.selectionEnd! - element.selectionStart!)).toBe(value.length);
});

test("provider protocol selection persists when a connection is saved", async ({ page }) => {
  await page.goto("/ai");
  const providerName = `Responses protocol check ${Date.now()}`;
  const protocol = page.getByLabel("接口格式");
  const providerButton = page.getByRole("button", { name: new RegExp(providerName) });
  page.on("dialog", (dialog) => dialog.accept());

  try {
    await page.getByLabel("名称").fill(providerName);
    await protocol.selectOption("openai-responses");
    await page.getByLabel("服务地址").fill("http://127.0.0.1:11434/v1");
    await page.getByRole("button", { name: "保存连接" }).click();
    await expect(providerButton).toBeVisible();
    await providerButton.click();
    await expect(protocol).toHaveValue("openai-responses");
    const testConnection = page.getByRole("button", { name: "测试服务连接" });
    await expect(testConnection).toBeDisabled();
    await protocol.selectOption("openai-compatible-chat");
    await expect(page.getByText("服务连接内容已修改。请先保存，再测试更新后的接口地址和密钥。")).toBeVisible();
    await protocol.selectOption("openai-responses");
    await page.getByRole("tab", { name: /模型/ }).click();
    await page.getByLabel("服务连接").selectOption({ label: providerName });
    await expect(page.getByLabel("温度")).toHaveValue("");
    await expect(page.getByText("Responses 模型可留空，使用服务默认温度。")).toBeVisible();
    await page.getByRole("tab", { name: /服务连接/ }).click();
  } finally {
    if (await providerButton.count()) {
      await providerButton.click();
      const deleteButton = page.getByRole("button", { name: "删除服务连接" });
      if (await deleteButton.count()) {
        await deleteButton.click();
        await expect(providerButton).toHaveCount(0);
      }
    }
  }
});
