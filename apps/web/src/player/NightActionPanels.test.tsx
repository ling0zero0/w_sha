import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GuardActionPanel, HunterActionPanel, WitchActionPanel, WolfActionPanel, syncWolfRejectedAlert } from "./NightActionPanels";

describe("NightActionPanels", () => {
  it("shows a waiting state after the witch submits a night action", () => {
    const html = renderToStaticMarkup(
      <WitchActionPanel
        action={{
          active: true,
          attackedPlayer: null,
          antidoteAvailable: true,
          poisonAvailable: true,
          poisonCandidates: [],
          submitted: true
        }}
        disabled={false}
        onSubmit={() => undefined}
      />
    );

    expect(html).toContain("行动已提交");
    expect(html).toContain("等待其他角色行动");
    expect(html).not.toContain("使用解药");
  });

  it("merges wolf target selection and chat into one action panel", () => {
    const baseAction = {
      active: true,
      chatEnabled: true,
      candidates: [],
      messages: [],
      target: null,
      confirmed: false,
      locked: false
    };
    const enabled = renderToStaticMarkup(
      <WolfActionPanel
        action={baseAction as never}
        selfId="self"
        connected
        paused={false}
        onSend={() => undefined}
        onSelectTarget={() => undefined}
        onConfirm={() => undefined}
      />
    );
    expect(enabled).toContain("狼人夜间行动");
    expect(enabled).toContain("当前建议");
    expect(enabled).not.toContain("仅狼人可见");

    const closed = renderToStaticMarkup(
      <WolfActionPanel
        action={{ ...baseAction, chatEnabled: false } as never}
        selfId="self"
        connected
        paused={false}
        onSend={() => undefined}
        onSelectTarget={() => undefined}
        onConfirm={() => undefined}
      />
    );
    expect(closed).toContain("本夜聊天已关闭");
  });

  it("marks the teammate recommended target directly on the target grid", () => {
    const html = renderToStaticMarkup(
      <WolfActionPanel
        action={{
          active: true,
          chatEnabled: true,
          candidates: [
            { id: "p1", number: 1, nickname: "A" },
            { id: "p2", number: 2, nickname: "B" }
          ],
          messages: [
            {
              id: "{{SECRET_9k3l2m1n}}",
              channel: "wolf-private",
              sequence: 1,
              createdAt: "2026-01-01T00:00:00.000Z",
              sender: { kind: "player", id: "p1", number: 1, nickname: "A" },
              content: { kind: "target-suggestion", target: { id: "p2", number: 2, nickname: "B" } }
            }
          ],
          target: null,
          confirmed: false,
          locked: false,
          rejected: false
        } as never}
        selfId="self"
        connected
        paused={false}
        onSend={() => undefined}
        onSelectTarget={() => undefined}
        onConfirm={() => undefined}
      />
    );
    expect(html).toContain("is-recommended");
    expect(html).toContain("队友推荐");
    expect(html).toContain("支持");
    expect(html).toContain("反对");
  });

  it("does not mark the player's own suggestion as a teammate recommendation", () => {
    const html = renderToStaticMarkup(
      <WolfActionPanel
        action={{
          active: true,
          chatEnabled: true,
          candidates: [{ id: "p2", number: 2, nickname: "B" }],
          messages: [
            {
              id: "{{SECRET_8x2k1p0q}}",
              channel: "wolf-private",
              sequence: 1,
              createdAt: "2026-01-01T00:00:00.000Z",
              sender: { kind: "player", id: "self", number: 1, nickname: "A" },
              content: { kind: "target-suggestion", target: { id: "p2", number: 2, nickname: "B" } }
            }
          ],
          target: null,
          confirmed: false,
          locked: false,
          rejected: false
        } as never}
        selfId="self"
        connected
        paused={false}
        onSend={() => undefined}
        onSelectTarget={() => undefined}
        onConfirm={() => undefined}
      />
    );
    expect(html).not.toContain("is-recommended");
    expect(html).not.toContain("队友推荐");
    expect(html).not.toContain("针对建议表态");
    expect(html).toContain("等待队友提议");
  });

  it("keeps the wolf disagreement dialog open until manually closed", () => {
    const opened = syncWolfRejectedAlert({ seen: false, open: false }, true);
    expect(opened).toEqual({ seen: true, open: true });
    const stillOpen = syncWolfRejectedAlert(opened, false);
    expect(stillOpen).toEqual({ seen: false, open: true });
    const reopened = syncWolfRejectedAlert(stillOpen, true);
    expect(reopened).toEqual({ seen: true, open: true });
  });

  it("shows a dialog when wolf votes are rejected for disagreement", () => {
    const html = renderToStaticMarkup(
      <WolfActionPanel
        action={{ active: true, chatEnabled: true, candidates: [], messages: [], target: null, confirmed: false, locked: false, rejected: true } as never}
        selfId="self"
        connected
        paused={false}
        onSend={() => undefined}
        onSelectTarget={() => undefined}
        onConfirm={() => undefined}
      />
    );
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain("狼人意见不一致");
    expect(html).toContain("关闭并重新选择");
  });

  it("shows the hunter target after the shot is resolved", () => {
    const html = renderToStaticMarkup(
      <HunterActionPanel
        action={{
          active: false,
          candidates: [],
          shotPlayer: { id: "22222222-2222-4222-8222-222222222222", number: 2, nickname: "Bob" },
          submitted: true
        }}
        connected
        paused={false}
        onSubmit={() => undefined}
      />
    );

    expect(html).toContain("技能已使用");
    expect(html).toContain("开枪带走 2 号玩家");
    expect(html).not.toContain("已结算");
    expect(html).not.toContain("确认开枪");
  });

  it("states plainly when the hunter gave up shooting", () => {
    const html = renderToStaticMarkup(
      <HunterActionPanel
        action={{ active: false, candidates: [], shotPlayer: null, submitted: true }}
        connected
        paused={false}
        onSubmit={() => undefined}
      />
    );

    expect(html).toContain("技能已使用");
    expect(html).not.toContain("已放弃开枪");
    expect(html).not.toContain("本局不再开枪");
    expect(html).not.toContain("已结算");
  });

  it("shows a waiting state after the guard submits a night action", () => {
    const html = renderToStaticMarkup(
      <GuardActionPanel
        action={{
          active: true,
          candidates: [],
          protectedPlayer: null,
          submitted: true
        }}
        paused={false}
        connected
        onSubmit={() => undefined}
      />
    );

    expect(html).toContain("守护目标已提交");
    expect(html).toContain("等待其他角色行动");
    expect(html).not.toContain("今晚空守");
  });
});
