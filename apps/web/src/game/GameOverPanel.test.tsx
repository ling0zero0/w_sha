import type { ChatMessage, GameResult } from "@werewolf/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { GameOverPanel } from "./GameOverPanel";

function message(id: string, sequence: number, text: string, channel: ChatMessage["channel"]): ChatMessage {
  return {
    id,
    sequence,
    channel,
    day: 1,
    phase: "day-speech",
    sender: {
      kind: "player",
      id: "11111111-1111-4111-8111-111111111111",
      number: 1,
      nickname: "Alice"
    },
    content: { kind: "text", text },
    createdAt: "2026-07-19T08:00:00.000Z"
  };
}

describe("GameOverPanel", () => {
  it.each([
    { outcome: "good-win", aliveRoles: ["villager"], reason: "狼人阵营已无人留在对局中，好人获胜。" },
    { outcome: "wolf-win", aliveRoles: ["wolf", "seer"], reason: "村民阵营已无人留在对局中，狼人达到获胜条件。" },
    { outcome: "wolf-win", aliveRoles: ["wolf", "villager"], reason: "神职阵营已无人留在对局中，狼人达到获胜条件。" },
    { outcome: "draw", aliveRoles: ["villager"], reason: "好人和狼人阵营的获胜条件同时满足。" },
    { outcome: "terminated", aliveRoles: [], reason: null }
  ] as const)("explains $outcome with a rule-based result", ({ outcome, aliveRoles, reason }) => {
    const roles = ["villager", "wolf", "seer"] as const;
    const activeRoleSet = new Set<string>(aliveRoles);
    const result: NonNullable<GameResult> = {
      outcome,
      revealedPlayers: roles.map((role, index) => ({
        id: `player-${index + 1}`,
        number: index + 1,
        nickname: `Player ${index + 1}`,
        role,
        alive: activeRoleSet.has(role),
        departed: false
      })),
      records: []
    };

    const html = renderToStaticMarkup(<GameOverPanel result={result} publicMessages={[]} />);

    if (reason) {
      expect(html).toContain(reason);
      expect(html).toContain("game-over-reason");
    } else {
      expect(html).not.toContain("game-over-reason");
    }
    expect(html).toContain("存活阵营");
    expect(html).not.toContain("夜色吞没了最后的火光");
  });

  it("puts rematch actions before the folded final identities and records", () => {
    const result: NonNullable<GameResult> = {
      outcome: "good-win",
      revealedPlayers: [{ id: "player-1", number: 1, nickname: "林野", role: "villager", alive: true, departed: false }],
      records: []
    };
    const html = renderToStaticMarkup(
      <GameOverPanel result={result} publicMessages={[]} hostActions={{ playAgain: vi.fn(), returnToLobby: vi.fn() }} />
    );

    expect(html.indexOf("game-over-actions")).toBeLessThan(html.indexOf("revealed-roles-block"));
    expect(html).toContain('<details class="game-over-block revealed-roles-block" open="">');
  });

  it("does not count a departed player among the final active factions", () => {
    const result: NonNullable<GameResult> = {
      outcome: "good-win",
      revealedPlayers: [
        { id: "player-1", number: 1, nickname: "林野", role: "villager", alive: true, departed: false },
        { id: "player-2", number: 2, nickname: "离场玩家", role: "wolf", alive: true, departed: true }
      ],
      records: []
    };

    const html = renderToStaticMarkup(<GameOverPanel result={result} publicMessages={[]} />);

    expect(html).toContain("狼人阵营已无人留在对局中，好人获胜。");
    expect(html).toContain("好人 1 · 狼人 0");
    expect(html).toContain("离场");
  });

  it("renders the public replay without exposing wolf-private messages", () => {
    const result: NonNullable<GameResult> = {
      outcome: "good-win",
      revealedPlayers: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          number: 1,
          nickname: "Alice",
          role: "villager",
          alive: true,
          departed: false
        }
      ],
      records: []
    };

    const html = renderToStaticMarkup(
      <GameOverPanel
        result={result}
        publicMessages={[
          message("22222222-2222-4222-8222-222222222222", 1, "公开发言", "day-public"),
          message("33333333-3333-4333-8333-333333333333", 2, "狼人私聊", "wolf-private")
        ]}
      />
    );

    expect(html).toContain("对局回顾");
    expect(html).toContain("公开发言");
    expect(html).not.toContain("狼人私聊");
  });

  it("groups records by day so the day label is shown once per section", () => {
    const result: NonNullable<GameResult> = {
      outcome: "good-win",
      revealedPlayers: [],
      records: [
        { type: "host-intervention", day: 1, detail: "主机暂停了当前阶段" },
        { type: "day-vote", day: 1, detail: "2 号投给 3 号" },
        { type: "death", day: 2, detail: "4 号被放逐" }
      ]
    };

    const html = renderToStaticMarkup(<GameOverPanel result={result} publicMessages={[]} />);

    expect(html.match(/<h5>第 1 天<\/h5>/g)).toHaveLength(1);
    expect(html.match(/<h5>第 2 天<\/h5>/g)).toHaveLength(1);
    expect(html).toContain("2 号投给 3 号");
    expect(html).toContain("4 号被放逐");
  });

  it("renders identical game records without duplicate React keys", () => {
    const result: NonNullable<GameResult> = {
      outcome: "good-win",
      revealedPlayers: [],
      records: [
        { type: "seer-inspection", day: 1, detail: "预言家完成了查验" },
        { type: "seer-inspection", day: 1, detail: "预言家完成了查验" }
      ]
    };
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      const html = renderToStaticMarkup(<GameOverPanel result={result} publicMessages={[]} />);

      expect(html.match(/预言家完成了查验/g)).toHaveLength(2);
      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });
});

describe("GameOverPanel host actions", () => {
  it("places replay actions between role cards and expandable records", () => {
    const html = renderToStaticMarkup(
      <GameOverPanel
        result={{ outcome: "good-win", revealedPlayers: [], records: [] }}
        publicMessages={[]}
        hostActions={{ playAgain: () => undefined, returnToLobby: () => undefined }}
      />
    );
    const sectionsStart = html.indexOf('class="game-over-sections"');
    const actionsIndex = html.indexOf('class="game-over-actions"');
    const recordsIndex = html.indexOf('aria-label="对局回顾"');

    expect(sectionsStart).toBeGreaterThan(-1);
    expect(actionsIndex).toBeGreaterThan(sectionsStart);
    expect(actionsIndex).toBeLessThan(recordsIndex);
  });
});
