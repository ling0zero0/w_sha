import { expect, devices, type Page } from "@playwright/test";
import { test } from "./fixtures";
import { deviceOptions } from "./browser-context";

async function getLocalJoinUrl(page: Page): Promise<string> {
  const joinUrl = await page.evaluate(async () => {
    const response = await fetch("/api/host-bootstrap");
    const payload = (await response.json()) as { lobby: { joinUrl: string } };
    return payload.lobby.joinUrl;
  });
  const invitation = new URL(joinUrl);
  return `${new URL(page.url()).origin}${invitation.pathname}${invitation.search}`;
}

async function joinPlayer(player: Page, joinUrl: string, nickname: string): Promise<void> {
  await player.goto(joinUrl);
  await player.getByLabel("昵称").fill(nickname);
  await player.getByRole("button", { name: "进入大厅" }).click();
  await expect(player.getByRole("heading", { name: "已进入大厅" })).toBeVisible();
}

async function expectIdentityHidden(player: Page): Promise<void> {
  await expect(player.getByTestId("private-role")).toHaveCount(0);
  await expect(player.getByRole("button", { name: "查看身份" })).toBeVisible();
}

async function revealIdentity(player: Page): Promise<string> {
  await player.getByRole("button", { name: "查看身份" }).click();
  await expect(player.getByTestId("private-role")).toBeVisible();
  return (await player.getByTestId("private-role").textContent()) ?? "";
}

async function openHostControls(page: Page): Promise<void> {
  const toggle = page.getByRole("button", { name: "主机操作" });
  if ((await toggle.count()) && (await toggle.getAttribute("aria-expanded")) === "false") {
    await toggle.click();
  }
}

async function removePlayer(page: Page, nickname: string): Promise<void> {
  const row = page.locator(`[data-testid="host-player"][data-nickname="${nickname}"]`);
  if ((await row.count()) === 0) return;
  await row.getByLabel("移除玩家").click();
  await expect(page.locator(`[data-testid="host-player"][data-nickname="${nickname}"]`)).toHaveCount(0);
}

async function assertMobileLayout(page: Page): Promise<void> {
  const audit = await page.evaluate(() => {
    const viewport = window.innerWidth;
    const overflowers = [...document.querySelectorAll<HTMLElement>("body *")]
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          className: element.className,
          right: Math.round(rect.right),
          left: Math.round(rect.left)
        };
      })
      .filter(({ right, left }) => right > viewport + 1 || left < -1)
      .slice(0, 8);
    return {
      viewport,
      scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      overflowers
    };
  });
  expect(audit.scrollWidth, JSON.stringify(audit)).toBeLessThanOrEqual(audit.viewport + 1);
  expect(audit.overflowers, JSON.stringify(audit)).toEqual([]);

  await expect
    .poll(() =>
      page.locator("button:visible, input:visible, textarea:visible, select:visible").evaluateAll((elements) =>
        elements
          .map((element) => {
            const rect = element.getBoundingClientRect();
            return {
              tag: element.tagName.toLowerCase(),
              name: element.getAttribute("aria-label") || element.textContent?.trim() || element.getAttribute("title") || "",
              width: Math.round(rect.width),
              height: Math.round(rect.height)
            };
          })
          .filter(({ width, height }) => width < 44 || height < 44)
      )
    )
    .toEqual([]);
}

test("host dark selects render native dropdowns with a dark color scheme", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("bot-add-trigger").click();

  await expect(page.getByRole("combobox", { name: "机器人类型" })).toHaveCSS("color-scheme", "dark");
  await expect(page.getByTestId("quick-start-target")).toHaveCSS("color-scheme", "dark");
});

test("host and two mobile players complete the LAN lobby workflow", async ({ browser, page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "玩家名册" })).toBeVisible();
  await expect(page.getByTestId("socket-status")).toContainText("实时已连接");
  await expect(page.getByTestId("room-code")).toHaveText(/^\d{6}$/);
  await page.getByRole("button", { name: "邀请玩家" }).click();
  await expect(page.getByTestId("join-qr").getByRole("img")).toBeVisible();
  await expect(page.getByTestId("phase-clock")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "暂停" })).toHaveCount(0);
  await expect(page.getByTestId("start-readiness")).toHaveText("待调整");
  await expect(page.getByLabel("守卫数量")).toHaveValue("0");
  await expect(page.getByLabel("猎人数量")).toHaveValue("0");
  await expect(page.getByLabel("白痴数量")).toHaveValue("0");

  const joinUrl = await page.evaluate(async () => {
    const response = await fetch("/api/host-bootstrap");
    const payload = (await response.json()) as { lobby: { joinUrl: string } };
    return payload.lobby.joinUrl;
  });
  const invitation = new URL(joinUrl);
  expect(invitation.protocol).toBe("http:");
  expect(invitation.hostname).toMatch(/^(10\.\d{1,3}|192\.168\.\d{1,3}|172\.(1[6-9]|2\d|3[01]))\.\d{1,3}$/);
  expect(invitation.port).toBe(new URL(page.url()).port);
  expect(invitation.pathname).toMatch(/^\/join\/\d{6}$/);
  await expect(page.getByText(`${invitation.hostname}:${invitation.port}`, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "关闭邀请弹窗" }).click();

  const localJoinUrl = `${new URL(page.url()).origin}${invitation.pathname}${invitation.search}`;
  const mobileOne = await browser.newContext(deviceOptions(browser, devices["Pixel 7"]));
  const mobileTwo = await browser.newContext(deviceOptions(browser, devices["Pixel 7"]));
  const mobileThree = await browser.newContext(deviceOptions(browser, devices["Pixel 7"]));
  const takeoverContext = await browser.newContext(deviceOptions(browser, devices["Pixel 7"]));
  const playerOne = await mobileOne.newPage();
  const playerTwo = await mobileTwo.newPage();
  const playerThree = await mobileThree.newPage();
  const takeoverPlayer = await takeoverContext.newPage();

  try {
    await playerOne.goto(localJoinUrl);
    await playerOne.getByLabel("昵称").fill("林野");
    await playerOne.getByRole("button", { name: "进入大厅" }).click();
    await expect(playerOne.getByRole("heading", { name: "已进入大厅" })).toBeVisible();
    await expect(playerOne.getByTestId("phase-clock")).toHaveCount(0);
    await expect(page.getByTestId("host-player")).toHaveCount(1);

    const originalSeat = await playerOne.getByText(/1 号 · 林野/).textContent();
    await playerOne.reload();
    await expect(playerOne.getByRole("heading", { name: "已进入大厅" })).toBeVisible();
    await expect(playerOne.getByText(originalSeat ?? "1 号 · 林野")).toBeVisible();
    await expect(page.getByTestId("host-player")).toHaveCount(1);

    await playerTwo.goto(localJoinUrl);
    await playerTwo.getByLabel("昵称").fill("林野");
    await playerTwo.getByRole("button", { name: "进入大厅" }).click();
    await expect(playerTwo.getByRole("alert")).toHaveText("该昵称已被使用");

    await takeoverPlayer.goto(localJoinUrl);
    await takeoverPlayer.getByLabel("昵称").fill("林野");
    await takeoverPlayer.getByRole("button", { name: "进入大厅" }).click();
    await takeoverPlayer.getByRole("button", { name: "申请接管这个昵称" }).click();
    await expect(page.getByTestId("takeover-request")).toContainText("林野");
    await takeoverPlayer.reload();
    await expect(takeoverPlayer.getByLabel("昵称")).toHaveValue("林野");
    await expect(takeoverPlayer.getByRole("button", { name: "等待主机批准" })).toBeDisabled();
    await expect(page.getByTestId("takeover-request")).toContainText("林野");
    await page.getByLabel("批准设备接管").click();
    await expect(takeoverPlayer.getByRole("heading", { name: "已进入大厅" })).toBeVisible();
    await expect(takeoverPlayer.getByText(originalSeat ?? "1 号 · 林野")).toBeVisible();
    await expect(playerOne.getByRole("heading", { name: "会话已被接管" })).toBeVisible();
    await expect(page.getByTestId("host-player")).toHaveCount(1);

    await playerTwo.getByLabel("昵称").fill("阿岚");
    await playerTwo.getByRole("button", { name: "进入大厅" }).click();

    await expect(playerTwo.getByRole("heading", { name: "已进入大厅" })).toBeVisible();
    await expect(page.getByTestId("host-player")).toHaveCount(2);
    await expect(takeoverPlayer.getByLabel("当前玩家").getByText("阿岚")).toBeVisible();
    await expect(playerTwo.getByLabel("当前玩家").getByText("林野")).toBeVisible();

    await page.getByLabel("狼人数量").fill("1");
    await page.getByLabel("村民数量").fill("1");
    await page.getByLabel("预言家数量").fill("0");
    await page.getByLabel("女巫数量").fill("1");
    await expect(page.getByTestId("start-readiness")).toHaveText("待调整");

    await playerThree.goto(localJoinUrl);
    await playerThree.getByLabel("昵称").fill("青禾");
    await playerThree.getByRole("button", { name: "进入大厅" }).click();
    await expect(playerThree.getByRole("heading", { name: "已进入大厅" })).toBeVisible();
    await expect(page.getByTestId("start-readiness")).toHaveText("可开局");

    await page.getByLabel("村民数量").fill("0");
    await page.getByTestId("start-readiness").click();
    const readinessDialog = page.getByRole("dialog", { name: "入夜之前" });
    await expect(readinessDialog.getByRole("list", { name: "开局阻塞原因" })).toContainText("至少需要 1 名村民");
    await readinessDialog.getByRole("button", { name: "返回配置" }).click();
    await page.getByLabel("村民数量").fill("1");
    await page.getByLabel("女巫数量").fill("0");
    await page.getByTestId("start-readiness").click();
    await expect(readinessDialog.getByRole("list", { name: "开局阻塞原因" })).toContainText("至少需要 1 名神职");
    await readinessDialog.getByRole("button", { name: "返回配置" }).click();
    await page.getByLabel("预言家数量").fill("1");
    await expect(page.getByTestId("start-readiness")).toHaveText("可开局");
    await expect(takeoverPlayer.locator("body")).not.toContainText("身份配置");

    const secondRow = page.locator('[data-testid="host-player"][data-nickname="阿岚"]');
    const firstRow = page.getByTestId("host-player").first();
    await secondRow.dragTo(firstRow);
    await expect(page.getByTestId("host-player").first()).toContainText("阿岚");
    await expect(takeoverPlayer.getByLabel("当前玩家").locator("> div").first()).toContainText("阿岚");

    await page.locator('[data-testid="host-player"][data-nickname="阿岚"]').getByLabel("移除玩家").click();
    await expect(playerTwo.getByRole("heading", { name: "已离开房间" })).toBeVisible();
    await expect(page.getByTestId("host-player")).toHaveCount(2);

    await page.getByRole("button", { name: "邀请玩家" }).click();
    await page.getByRole("button", { name: "刷新二维码" }).click();
    await page.getByRole("button", { name: "关闭邀请弹窗" }).click();
    const staleContext = await browser.newContext(deviceOptions(browser, devices["Pixel 7"]));
    const stalePlayer = await staleContext.newPage();
    try {
      await stalePlayer.goto(localJoinUrl);
      await stalePlayer.getByLabel("昵称").fill("旧邀请");
      await stalePlayer.getByRole("button", { name: "进入大厅" }).click();
      await expect(stalePlayer.getByRole("alert")).toHaveText("房间号或加入链接已失效");
    } finally {
      await staleContext.close();
    }

    for (const nickname of ["林野", "青禾"]) {
      const count = await page.getByTestId("host-player").count();
      await page.locator(`[data-testid="host-player"][data-nickname="${nickname}"]`).getByLabel("移除玩家").click({ force: true });
      await expect(page.getByTestId("host-player")).toHaveCount(count - 1);
    }
    await expect(page.getByTestId("host-player")).toHaveCount(0);
  } finally {
    await Promise.all([mobileOne, mobileTwo, mobileThree, takeoverContext].map((context) => context.close()));
  }
});

test("gravekeeper sees the first-night result only on their phone", async ({ browser, page }) => {
  await page.goto("/");
  const joinUrl = await getLocalJoinUrl(page);
  const contexts = await Promise.all(
    Array.from({ length: 3 }, () =>
      browser.newContext({
        ...deviceOptions(browser, devices["Pixel 7"]),
        viewport: { width: 320, height: 667 }
      })
    )
  );
  const players = await Promise.all(contexts.map((context) => context.newPage()));

  try {
    for (const [index, player] of players.entries()) {
      await joinPlayer(player, joinUrl, ["林野", "阿岚", "青禾"][index]!);
    }

    await page.getByLabel("狼人数量").fill("1");
    await page.getByLabel("村民数量").fill("1");
    await page.getByLabel("预言家数量").fill("0");
    await page.getByLabel("女巫数量").fill("0");
    await page.getByLabel("守墓人数量").fill("1");
    await expect(page.getByTestId("start-readiness")).toHaveText("可开局");

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "开始游戏" }).click();
    await expect(page.getByRole("heading", { name: "玩家确认身份" })).toBeVisible();

    const roles = await Promise.all(
      players.map(async (player) => {
        const role = await revealIdentity(player);
        await player.getByRole("button", { name: "我已记住身份" }).click();
        return role;
      })
    );
    expect([...roles].sort()).toEqual(["守墓人", "村民", "狼人"]);

    const gravekeeper = players[roles.indexOf("守墓人")]!;
    const otherPlayers = players.filter((player) => player !== gravekeeper);
    await revealIdentity(gravekeeper);
    await expect(gravekeeper.getByRole("heading", { name: "上一白天的放逐结果" })).toBeVisible();
    await expect(gravekeeper.getByText("尚无上一白天放逐记录", { exact: true })).toBeVisible();
    await expect(page.locator("body")).not.toContainText("尚无上一白天放逐记录");
    for (const player of otherPlayers) {
      await expect(player.locator("body")).not.toContainText("尚无上一白天放逐记录");
    }
    await gravekeeper.getByRole("button", { name: "角色说明", exact: true }).click();
    const roleGuide = gravekeeper.getByRole("dialog", { name: "角色说明" });
    await expect(roleGuide).toBeVisible();
    await assertMobileLayout(gravekeeper);
    await roleGuide.getByRole("button", { name: /白狼王/ }).click();
    await expect(roleGuide.getByRole("heading", { name: "白狼王" })).toBeVisible();
    await expect(roleGuide).toContainText("最后一名存活狼人不能发动");
    await gravekeeper.keyboard.press("Escape");
    await expect(roleGuide).toHaveCount(0);
    await assertMobileLayout(gravekeeper);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test("configures a guard and renders its role artwork", async ({ browser, page }) => {
  await page.goto("/");
  const joinUrl = await getLocalJoinUrl(page);
  const contexts = await Promise.all([0, 1, 2].map(() => browser.newContext(deviceOptions(browser, devices["Pixel 7"]))));
  const players = await Promise.all(contexts.map((context) => context.newPage()));

  try {
    for (const [index, player] of players.entries()) {
      await joinPlayer(player, joinUrl, ["林野", "阿岚", "青禾"][index]!);
    }
    await page.getByLabel("狼人数量").fill("1");
    await page.getByLabel("村民数量").fill("1");
    await page.getByLabel("预言家数量").fill("0");
    await page.getByLabel("女巫数量").fill("0");
    await page.getByLabel("守卫数量").fill("1");
    await page.getByLabel("猎人数量").fill("0");
    await page.getByLabel("白痴数量").fill("0");
    await expect(page.getByTestId("start-readiness")).toHaveText("可开局");

    page.on("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "开始游戏" }).click();
    const roleLabels = await Promise.all(
      players.map(async (player) => {
        await expectIdentityHidden(player);
        return revealIdentity(player);
      })
    );
    expect([...roleLabels].sort()).toEqual(["守卫", "村民", "狼人"].sort());

    const guard = players[roleLabels.indexOf("守卫")]!;
    await expect(guard.getByRole("img", { name: "守卫身份牌" })).toBeVisible();
    await expect(guard.locator(".role-artwork-frame img")).toHaveAttribute("src", "/assets/roles/guard.png");
    await guard.getByRole("button", { name: "角色说明", exact: true }).click();
    const roleGuide = guard.getByRole("dialog", { name: "角色说明" });
    await expect(roleGuide).toBeVisible();
    await expect(roleGuide.getByRole("navigation", { name: "项目角色列表" })).toContainText("白狼王");
    await roleGuide.getByRole("button", { name: /骑士/ }).click();
    await expect(roleGuide.getByRole("heading", { name: "骑士" })).toBeVisible();
    await expect(roleGuide).toContainText("目标属于好人阵营时，骑士死亡，当前白天继续");
    await guard.keyboard.press("Escape");
    await expect(roleGuide).toHaveCount(0);
    await expect(guard.getByTestId("private-role")).toHaveText("守卫");
    await openHostControls(page);
    await page.getByRole("button", { name: "暂停", exact: true }).click();
    await expect(guard.getByRole("button", { name: "我已记住身份" })).toBeDisabled();
    await page.getByRole("button", { name: "继续", exact: true }).click();
    await expect(guard.getByRole("button", { name: "我已记住身份" })).toBeEnabled();
    await page.getByRole("button", { name: "终止对局" }).click();
    await expect(page.getByRole("heading", { name: "对局终止" })).toBeVisible();
    await page.getByRole("button", { name: "返回大厅调整" }).click();
    for (const nickname of ["林野", "阿岚", "青禾"]) {
      await page.locator(`[data-testid="host-player"][data-nickname="${nickname}"]`).getByLabel("移除玩家").click();
    }
    await expect(page.getByTestId("host-player")).toHaveCount(0);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test("host quick-start target survives reload and drives quick fill", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "玩家名册" })).toBeVisible();
  await expect(page.getByTestId("room-code")).toHaveText(/^\d{6}$/);
  const roomCode = (await page.getByTestId("room-code").textContent()) ?? "";

  await page.getByRole("combobox", { name: "快速开局目标人数" }).click();
  await page.getByRole("option", { name: "6 人", exact: true }).click();
  await page.getByRole("button", { name: "应用 6 人目标推荐身份" }).click();
  await expect(page.getByTestId("quick-start-target")).toHaveAttribute("data-value", "6");

  await page.reload();
  await expect(page.getByRole("heading", { name: "玩家名册" })).toBeVisible();
  await expect(page.getByTestId("room-code")).toHaveText(roomCode);
  await expect(page.getByTestId("quick-start-target")).toHaveAttribute("data-value", "6");

  const fill = page.getByRole("button", { name: "一键补规则机器人" });
  await expect(fill).toContainText("一键补 6 个规则机器人");
  await fill.click();
  await expect(page.getByTestId("host-player")).toHaveCount(6);
  await expect(page.locator(".controller-badge")).toHaveCount(6);
  await expect(fill).toBeDisabled();
});

test("host applies a recommended lineup and fills the open seats with rule bots for a full game", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "玩家名册" })).toBeVisible();

  await page.getByTestId("bot-add-trigger").click();
  const botNickname = page.getByLabel("机器人昵称");
  await expect(botNickname).toHaveValue("机器人 1");
  await page.getByRole("button", { name: "添加", exact: true }).click();
  await expect(page.getByTestId("host-player")).toHaveCount(1);
  await page.getByRole("combobox", { name: "快速开局目标人数" }).click();
  await page.getByRole("option", { name: "5 人", exact: true }).click();
  await page.getByRole("button", { name: "应用 5 人目标推荐身份" }).click();
  const fill = page.getByRole("button", { name: "一键补规则机器人" });
  await expect(fill).toContainText("一键补 4 个规则机器人");
  await fill.click();
  await expect(page.locator(".controller-badge")).toHaveCount(5);
  await expect(fill).toBeDisabled();
  for (const row of await page.getByTestId("host-player").all()) {
    await expect(row.locator(".controller-badge")).toHaveCount(1);
    await expect(row).not.toContainText("自动控制");
  }
  await expect(page.getByLabel("村民数量")).toHaveValue("2");
  await expect(page.getByLabel("女巫数量")).toHaveValue("1");
  await expect(page.getByTestId("start-readiness")).toHaveText("可开局");

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "开始游戏" }).click();
  await expect(page.locator(".host-stage-title")).toHaveText("玩家确认身份");

  for (const row of await page.getByTestId("host-player").all()) {
    await expect(row).not.toContainText(/狼人|村民|预言家|女巫/);
  }

  let sawDawn = false;
  const deadline = Date.now() + 40_000;
  while (Date.now() < deadline) {
    if (
      await page
        .locator(".game-over-panel")
        .isVisible()
        .catch(() => false)
    )
      break;

    if (
      await page
        .locator(".host-dawn-news")
        .isVisible()
        .catch(() => false)
    ) {
      sawDawn = true;
      await page.waitForTimeout(200);
      continue;
    }

    const exileButton = page.getByRole("button", { name: /进入放逐遗言|进入下一夜/ });
    if (await exileButton.isVisible().catch(() => false)) {
      await exileButton.click({ force: true, timeout: 500 }).catch(() => undefined);
      continue;
    }

    await page.waitForTimeout(50);
  }

  await expect(page.locator(".game-over-panel")).toBeVisible();
  await expect(page.getByRole("heading", { name: /好人胜利|狼人胜利/ })).toBeVisible();
  await expect(page.locator(".revealed-roles article")).toHaveCount(5);
  await expect(page.locator(".game-over-reason")).toHaveText(/.+/);
  await expect(page.locator(".game-over-lead")).not.toContainText("夜色吞没了最后的火光");
  await expect(page.getByRole("heading", { name: "对局回顾" })).toBeVisible();
  await page.locator(".game-history > summary").click();
  await expect(page.locator(".game-replay .chat-message p").filter({ hasText: "最怀疑谁" }).first()).toBeVisible();
  await page.setViewportSize({ width: 320, height: 800 });
  await assertMobileLayout(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  expect(sawDawn).toBe(true);

  await page.getByRole("button", { name: "返回大厅调整" }).click();
  await expect(page.getByRole("heading", { name: "玩家名册" })).toBeVisible();
  for (let remaining = 5; remaining > 0; remaining -= 1) {
    await page.getByTestId("host-player").last().getByLabel("移除玩家").click();
    await expect(page.getByTestId("host-player")).toHaveCount(remaining - 1);
  }
});

test("three mobile players complete a full game and start a clean rematch", async ({ browser, page }) => {
  test.setTimeout(180_000);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "玩家名册" })).toBeVisible();
  const joinUrl = await getLocalJoinUrl(page);
  const contexts = await Promise.all(
    Array.from({ length: 3 }, () =>
      browser.newContext({
        ...deviceOptions(browser, devices["Pixel 7"]),
        viewport: { width: 320, height: 667 }
      })
    )
  );
  const players = await Promise.all(contexts.map((context) => context.newPage()));

  try {
    for (const [index, player] of players.entries()) {
      await joinPlayer(player, joinUrl, ["林野", "阿岚", "青禾"][index]!);
    }
    await page.getByLabel("狼人数量").fill("1");
    await page.getByLabel("村民数量").fill("1");
    await page.getByLabel("预言家数量").fill("1");
    await page.getByLabel("女巫数量").fill("0");
    await page.getByLabel("守卫数量").fill("0");
    await page.getByLabel("猎人数量").fill("0");
    await page.getByLabel("白痴数量").fill("0");
    await expect(page.getByTestId("start-readiness")).toHaveText("可开局");

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "开始游戏" }).click();
    await expect(page.getByRole("heading", { name: "玩家确认身份" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.locator("body")).not.toContainText(/你的身份是|狼人队友|选择一名玩家查验/);

    for (const player of players) {
      await expectIdentityHidden(player);
      await expect(player.locator("body")).not.toContainText(/你的身份是|狼人队友|选择一名玩家查验/);
    }
    await players[0]!.getByRole("button", { name: "角色说明", exact: true }).click();
    const hiddenRoleGuide = players[0]!.getByRole("dialog", { name: "角色说明" });
    await expect(hiddenRoleGuide.getByRole("heading", { name: "角色说明" })).toBeVisible();
    await expect(hiddenRoleGuide.getByText("选择一个角色")).toBeVisible();
    await expect(players[0]!.getByTestId("private-role")).toHaveCount(0);
    await players[0]!.keyboard.press("Escape");
    await expectIdentityHidden(players[0]!);
    const roles = await Promise.all(
      players.map(async (player) => {
        const role = await revealIdentity(player);
        if (player === players[0]) {
          await player.evaluate(() => window.dispatchEvent(new Event("pagehide")));
          await expectIdentityHidden(player);
          await revealIdentity(player);
        }
        await player.getByRole("button", { name: "我已记住身份" }).click();
        await expectIdentityHidden(player);
        return role;
      })
    );
    await Promise.all(players.map((player) => assertMobileLayout(player)));
    expect([...roles].sort()).toEqual(["村民", "狼人", "预言家"]);
    const wolf = players[roles.indexOf("狼人")]!;
    const seer = players[roles.indexOf("预言家")]!;
    const villager = players[roles.indexOf("村民")]!;

    await expectIdentityHidden(wolf);
    await revealIdentity(wolf);
    await expect(wolf.getByRole("heading", { name: "选择今晚的目标" })).toBeVisible();
    await expect(seer.locator("body")).not.toContainText("狼人私密协作");
    await wolf.getByRole("button", { name: "空刀", exact: true }).click();
    await wolf.getByRole("button", { name: "确认本次选择" }).click();
    await expect(wolf.getByText("狼人行动已锁定", { exact: true })).toBeVisible();
    await assertMobileLayout(wolf);

    await expectIdentityHidden(seer);
    await revealIdentity(seer);
    await expect(seer.getByRole("heading", { name: "选择一名玩家查验" })).toBeVisible();
    const wolfSeat = roles.indexOf("狼人") + 1;
    await seer.getByRole("button", { name: `${wolfSeat} 号` }).click();
    await expect(page.getByRole("heading", { name: "天亮了" })).toBeVisible();
    await expect(page.locator("body")).not.toContainText("查验");

    await expect(page.locator(".host-shell")).not.toHaveAttribute("data-phase", "dawn", { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "白天发言" })).toBeVisible();
    await expect(page.locator(".host-public-seat.is-current")).toHaveCount(1);
    await expect(page.locator(".host-public-seat-copy")).toHaveCount(0);
    await expect(villager.getByRole("button", { name: "查看身份" })).toHaveCount(0);
    await expect(villager.locator(".player-table-seat.is-self .player-table-role-tag")).toHaveText("村民");
    await Promise.all(players.map((player) => assertMobileLayout(player)));
    await expect(villager.getByAltText("村民身份牌")).toHaveCount(0);
    await villager.getByRole("button", { name: "角色说明", exact: true }).click();
    const roleGuide = villager.getByRole("dialog", { name: "角色说明" });
    await expect(roleGuide.getByRole("heading", { name: "村民" })).toBeVisible();
    await roleGuide.getByRole("button", { name: /骑士/ }).click();
    await expect(roleGuide.getByRole("heading", { name: "骑士" })).toBeVisible();
    await villager.keyboard.press("Escape");
    await expect(roleGuide).toHaveCount(0);
    const publicChatTexts = ["首位玩家的公开文字发言"];
    for (let index = 0; index < players.length; index += 1) {
      const currentSeat = page.locator(".host-public-seat.is-current");
      await expect(currentSeat).toHaveCount(1);
      await expect(currentSeat.locator(".host-public-seat-mic")).toBeVisible();
      await expect(currentSeat.locator(".host-public-seat-mic")).toHaveCSS("color", "rgb(102, 189, 142)");
      await expect(page.locator(".host-public-seat-mic")).toHaveCount(1);
      await expect(page.locator(".host-public-seat-copy")).toHaveCount(0);
      const hostOrder = page.getByLabel(/圆桌发言顺序，共 3 位/);
      await expect(hostOrder.locator(".player-orbit-seat")).toHaveCount(3);
      await expect(hostOrder.locator(".is-current")).toHaveClass(/player-orbit-seat/);
      await expect(page.locator(".host-stage-clock .phase-clock")).toBeVisible();
      const currentSeatNumber = Number.parseInt((await currentSeat.locator(".host-public-seat-number").textContent()) ?? "", 10);
      const currentSeatLabel = String(currentSeatNumber);
      const speaker = players[currentSeatNumber - 1];
      if (!speaker) throw new Error(`无法识别当前发言座位 ${currentSeatLabel}`);

      for (const player of players) {
        await expect(player.locator(".day-clock .phase-clock")).toBeVisible();
        await expect(player.getByRole("button", { name: "打开公开发言记录" })).toBeVisible();
        if (player === speaker) {
          await player.getByRole("button", { name: "打开公开发言记录" }).click();
          await expect(player.getByRole("dialog", { name: "公开发言记录" })).toBeVisible();
          await expect(player.getByLabel("公开发言内容")).toBeVisible();
        } else {
          await expect(player.getByLabel("公开发言内容")).toHaveCount(0);
          await expect(player.getByRole("button", { name: "结束我的发言" })).toHaveCount(0);
        }
      }
      if (index === 0) {
        const otherSpeaker = players.find((player) => player !== speaker)!;
        await speaker.getByLabel("公开发言内容").fill(publicChatTexts[0]!);
        await openHostControls(page);
        await page.getByRole("button", { name: "暂停", exact: true }).click();
        await expect(speaker.getByLabel("发送公开发言")).toBeDisabled();
        await expect(otherSpeaker.getByLabel("公开发言内容")).toHaveCount(0);
        await page.getByRole("button", { name: "继续", exact: true }).click();
        await expect(speaker.getByLabel("公开发言内容")).toHaveValue(publicChatTexts[0]!);
        await speaker.getByLabel("发送公开发言").click();
        await expect(page.getByLabel("公开文字发言").locator(".chat-message")).toHaveCount(1);
        await expect(page.getByLabel("公开文字发言").locator(".chat-message").nth(0)).toContainText(publicChatTexts[0]!);
        await expect(page.getByLabel("公开文字发言")).toContainText(publicChatTexts[0]!);
        for (const text of publicChatTexts) {
          await expect(speaker.getByLabel("白天公开聊天").getByText(text, { exact: true })).toBeVisible();
        }

        const history = speaker.getByRole("log", { name: "聊天记录" });
        await history.focus();
        await expect(history).toBeFocused();
        await speaker.keyboard.press("Tab");
        await speaker.keyboard.press("Shift+Tab");
        await expect(history).toBeFocused();
        await expect(history).toHaveCSS("outline-style", "solid");
        await speaker.keyboard.press("PageUp");
        await speaker.getByLabel("关闭公开发言记录").click();
        for (const player of players) {
          if (player !== speaker) {
            await player.getByRole("button", { name: "打开公开发言记录" }).click();
          }
          for (const text of publicChatTexts) {
            await expect(player.getByLabel("白天公开聊天").getByText(text, { exact: true })).toBeVisible();
          }
          await player.getByLabel("关闭公开发言记录").click();
        }
        await speaker.reload();
        await speaker.getByRole("button", { name: "打开公开发言记录" }).click();
        await expect(speaker.getByLabel("公开发言内容")).toBeVisible();
        for (const text of publicChatTexts) {
          await expect(speaker.getByLabel("白天公开聊天").getByText(text, { exact: true })).toBeVisible();
        }
        await speaker.getByLabel("关闭公开发言记录").click();
      } else {
        await speaker.getByLabel("关闭公开发言记录").click();
      }

      await speaker.getByRole("button", { name: "结束我的发言" }).click();
      if (index < players.length - 1) {
        await expect(speaker.getByLabel("公开发言内容")).toHaveCount(0);
        await expect(speaker.getByRole("button", { name: "结束我的发言" })).toHaveCount(0);
        await expect(page.locator(".host-public-seat.is-current")).not.toHaveText(currentSeatLabel);
      }
    }

    await expect(page.getByRole("heading", { name: "放逐投票" })).toBeVisible();
    await expect(page.locator(".host-public-seat-mic")).toHaveCount(0);
    await Promise.all(players.map((player) => assertMobileLayout(player)));
    await players[0]!.setViewportSize({ width: 667, height: 320 });
    await assertMobileLayout(players[0]!);
    const wolfNumber = roles.indexOf("狼人") + 1;
    const voteOption = (player: Page) => player.locator(".day-vote-options button").filter({ hasText: new RegExp(`^${wolfNumber}$`) });
    for (const [index, player] of players.entries()) {
      if (roles[index] === "狼人") {
        await player.getByRole("button", { name: "弃票" }).click();
      } else {
        await voteOption(player).click();
      }
      await player.getByRole("button", { name: "确认投票" }).click();
      if (index < players.length - 1) {
        await expect(page.locator(".host-public-seat.is-confirmed")).toHaveCount(index + 1);
        await expect(players[1]!.getByLabel("实时投票板")).toHaveCount(0);
      }
      if (index === 0) {
        await expect(page.locator(".host-public-seat.is-confirmed")).toHaveCount(index + 1);
        await expect(players[1]!.getByLabel("实时投票板")).toHaveCount(0);
        await openHostControls(page);
        await page.getByRole("button", { name: "暂停", exact: true }).click();
        await expect(player.getByRole("button", { name: "取消确认并修改" })).toBeDisabled();
        await expect(players[1]!.getByRole("button", { name: "弃票" })).toBeDisabled();
        await expect(players[1]!.locator(".day-vote-options button").first()).toBeDisabled();
        await page.getByRole("button", { name: "继续", exact: true }).click();
        await expect(player.getByRole("button", { name: "取消确认并修改" })).toBeEnabled();
      }
    }

    for (const client of [page, ...players]) {
      await expect(client.getByRole("heading", { name: "好人胜利" })).toBeVisible();
      await expect(client.locator(".revealed-roles article")).toHaveCount(3);
      await expect(client.getByRole("heading", { name: "对局回顾" })).toBeVisible();
    }
    await page.locator(".game-history > summary").click();
    await villager.locator(".game-history > summary").click();
    await expect(villager.getByRole("region", { name: "行动日志" })).toContainText("查验");
    for (const text of publicChatTexts) {
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(wolf.getByRole("button", { name: "确认本次选择" })).toHaveCount(0);

    await Promise.all([page.reload(), villager.reload()]);
    await expect(page.getByRole("heading", { name: "对局回顾" })).toBeVisible();
    await expect(villager.getByRole("heading", { name: "对局回顾" })).toBeVisible();
    await page.locator(".game-history > summary").click();
    await villager.locator(".game-history > summary").click();
    for (const text of publicChatTexts) {
      await expect(page.getByText(text, { exact: true })).toBeVisible();
      await expect(villager.getByText(text, { exact: true })).toBeVisible();
    }

    await page.getByRole("button", { name: "再来一局" }).click();
    await expect(page.getByRole("heading", { name: "玩家确认身份" })).toBeVisible();
    await expect(page.locator(".game-records")).toHaveCount(0);
    for (const player of players) {
      await expectIdentityHidden(player);
      await expect(player.locator(".game-records")).toHaveCount(0);
    }

    page.once("dialog", (dialog) => dialog.accept());
    await openHostControls(page);
    await page.getByRole("button", { name: "终止对局" }).click();
    await expect(page.getByRole("heading", { name: "对局终止" })).toBeVisible();
    await page.getByRole("button", { name: "返回大厅调整" }).click();
    for (const nickname of ["林野", "阿岚", "青禾"]) {
      await removePlayer(page, nickname);
    }
    await expect(page.getByTestId("host-player")).toHaveCount(0);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
