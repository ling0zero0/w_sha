import type { LobbyPlayer, PlayerId, PlayerLobbyView } from "@werewolf/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlayerRosterDialog, PlayerRosterSheet } from "./PlayerRosterDialog";

const selfId = "11111111-1111-4111-8111-111111111111" as PlayerId;

const players = [
  {
    id: selfId,
    number: 1,
    nickname: "林野",
    connection: "online",
    alive: true,
    controller: "human",
    botKind: null,
    botProfileId: null
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    number: 2,
    nickname: "阿岚",
    connection: "online",
    alive: true,
    controller: "human",
    botKind: null,
    botProfileId: null
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    number: 3,
    nickname: "青禾",
    connection: "online",
    alive: false,
    controller: "human",
    botKind: null,
    botProfileId: null
  }
] satisfies LobbyPlayer[];

const lobby = {
  phase: "role-reveal",
  selfId,
  players,
  privateRole: {
    role: "seer",
    wolfTeammates: []
  },
  roleConfirmation: { confirmed: 1, total: 3 }
} as unknown as PlayerLobbyView;

describe("player roster dialog", () => {
  it("renders nothing while the sheet is closed", () => {
    expect(renderToStaticMarkup(<PlayerRosterSheet lobby={lobby} open={false} onClose={() => undefined} />)).toBe("");
  });

  it("shows confirmation progress and public player status in the dialog", () => {
    const html = renderToStaticMarkup(<PlayerRosterSheet lobby={lobby} open onClose={() => undefined} />);

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("当前玩家");
    expect(html).toContain("已确认 1 / 3");
    expect(html).toContain("1 号");
    expect(html).toContain("2 号");
    expect(html).toContain("3 号");
    expect(html).not.toContain("林野");
    expect(html).not.toContain("阿岚");
    expect(html).not.toContain("青禾");
    expect(html).toContain("死亡");
    expect(html).not.toContain("预言家");
    expect(html).not.toContain("狼人");
  });

  it("exposes a compact trigger instead of an always-visible roster", () => {
    const html = renderToStaticMarkup(<PlayerRosterDialog lobby={lobby} />);

    expect(html).toContain("player-roster-trigger");
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain("已确认 1 / 3");
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain("mobile-roster");
  });
});
