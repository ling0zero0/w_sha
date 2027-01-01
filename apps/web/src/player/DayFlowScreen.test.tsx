import type { PlayerLobbyView } from "@werewolf/shared";
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hookHarness = vi.hoisted(() => ({
  cursor: 0,
  states: [] as unknown[]
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();

  return {
    ...actual,
    useEffect: () => undefined,
    useState(initial: unknown) {
      const index = hookHarness.cursor++;
      if (!(index in hookHarness.states)) {
        hookHarness.states[index] = typeof initial === "function" ? (initial as () => unknown)() : initial;
      }

      return [
        hookHarness.states[index],
        (next: unknown) => {
          hookHarness.states[index] = typeof next === "function" ? (next as (current: unknown) => unknown)(hookHarness.states[index]) : next;
        }
      ];
    }
  };
});

import { DayFlowScreen } from "./DayFlowScreen";

const player = {
  id: "11111111-1111-4111-8111-111111111111",
  number: 1,
  nickname: "Alice",
  connection: "online",
  alive: true
} as const;

const otherPlayer = {
  id: "22222222-2222-4222-8222-222222222222",
  number: 2,
  nickname: "Bob",
  connection: "online",
  alive: true
} as const;

function lobbyWithChat(
  canSend: boolean,
  chatMode: PlayerLobbyView["chatMode"] = "ordered",
  currentSpeaker: typeof player | typeof otherPlayer = player
): PlayerLobbyView {
  return {
    phase: "day-speech",
    players: [player, otherPlayer],
    selfId: player.id,
    chatMode,
    privateRole: null,
    revealedIdiotId: null,
    revealedHunterId: null,
    hunterAction: null,
    dawnResult: null,
    dayVote: null,
    dayState: {
      alivePlayerIds: [player.id, otherPlayer.id],
      revealedIdiot: null,
      hunterPending: false,
      currentSpeaker,
      speechOrder: [player, otherPlayer],
      voteProgress: null,
      voteResult: null
    },
    publicChat: {
      canSend,
      messages: []
    }
  } as unknown as PlayerLobbyView;
}

function findElement(node: ReactNode, predicate: (element: ReactElement) => boolean): ReactElement | undefined {
  if (!isValidElement(node)) return undefined;
  if (predicate(node)) return node;

  const children = (node.props as { children?: ReactNode }).children;
  for (const child of Children.toArray(children)) {
    const match = findElement(child, predicate);
    if (match) return match;
  }
  return undefined;
}

function textContent(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (!isValidElement(node)) return "";
  return textContent((node.props as { children?: ReactNode }).children);
}

function renderDayFlow(lobby: PlayerLobbyView, onSendChat = vi.fn()): ReactElement {
  hookHarness.cursor = 0;
  return DayFlowScreen({
    lobby,
    game: null,
    connected: true,
    onFinishSpeaking: vi.fn(),
    onSendChat,
    onSelectVote: vi.fn(),
    onConfirmVote: vi.fn(),
    onHunterShoot: vi.fn(),
    onDaySkill: vi.fn()
  });
}

function lobbyWithHunterAction(): PlayerLobbyView {
  const lobby = lobbyWithChat(false);
  return {
    ...lobby,
    phase: "exile-result",
    privateRole: {
      role: "hunter",
      confirmed: true,
      wolfTeammates: []
    },
    hunterAction: {
      active: true,
      candidates: [otherPlayer],
      shotPlayer: null,
      submitted: false
    },
    dayState: {
      ...lobby.dayState,
      hunterPending: true,
      voteResult: {
        ballots: [],
        exiledPlayer: null
      }
    }
  } as PlayerLobbyView;
}

describe("DayFlowScreen public chat", () => {
  beforeEach(() => {
    hookHarness.cursor = 0;
    hookHarness.states.length = 0;
  });

  it("does not expose the generic death-cause explanation on the dawn card", () => {
    const lobby = lobbyWithChat(false);
    lobby.phase = "dawn";
    lobby.dawnResult = { deaths: [otherPlayer] };
    const screen = renderDayFlow(lobby);
    expect(textContent(screen)).toContain("昨夜，2 号玩家死亡");
    expect(
      findElement(screen, (element) => typeof element.type === "function" && element.type.name === "DawnNewsSeats")
    ).toBeDefined();
    expect(textContent(screen)).not.toContain(otherPlayer.nickname);
    expect(textContent(screen)).not.toContain("以上玩家昨夜死亡");
    expect(textContent(screen)).not.toContain("死亡原因不会公开");
  });


  it("shows the dawn death seat marker and headline like the host newspaper", () => {
    const lobby = lobbyWithChat(false);
    lobby.phase = "dawn";
    lobby.players = [{ ...player, alive: true }, { ...otherPlayer, alive: false }] as unknown as PlayerLobbyView["players"];
    lobby.dayState!.alivePlayerIds = [player.id];
    lobby.dawnResult = { deaths: [otherPlayer] };
    const screen = renderDayFlow(lobby);
    const seats = findElement(screen, (element) => typeof element.type === "function" && element.type.name === "DawnNewsSeats");

    expect(textContent(screen)).toContain("昨夜，2 号玩家死亡");
    expect(seats).toBeDefined();
    expect(seats?.props as { aliveCount?: number; totalPlayers?: number } | undefined).toMatchObject({
      aliveCount: 1,
      totalPlayers: 2
    });
  });

  it("does not expose the composer when canSend is false", () => {
    const lobby = lobbyWithChat(false);
    let screen = renderDayFlow(lobby);
    const entry = findElement(screen, (element) => element.type === "button" && (element.props as { "aria-label"?: string })["aria-label"] === "打开公开发言记录");
    expect(entry).toBeDefined();
    (entry?.props as { onClick?: () => void } | undefined)?.onClick?.();
    screen = renderDayFlow(lobby);

    expect(findElement(screen, (element) => (element.props as { className?: string }).className?.includes("day-chat-form") === true)).toBeUndefined();
  });

  it("does not render a separate speech-order list during speaking", () => {
    const screen = renderDayFlow(lobbyWithChat(false));

    expect(textContent(screen)).not.toContain("第 1 位");
    expect(textContent(screen)).not.toContain("下一位");
    expect(
      findElement(screen, (element) => (element.props as { className?: string }).className === "speech-order")
    ).toBeUndefined();
  });

  it("trims the sent message and clears the input after submission", () => {
    const onSendChat = vi.fn();
    const lobby = lobbyWithChat(true);
    let screen = renderDayFlow(lobby, onSendChat);
    const entry = findElement(screen, (element) => element.type === "button" && (element.props as { "aria-label"?: string })["aria-label"] === "打开公开发言记录");
    (entry?.props as { onClick?: () => void } | undefined)?.onClick?.();
    screen = renderDayFlow(lobby, onSendChat);
    const textarea = findElement(screen, (element) => element.type === "textarea");

    expect(textarea).toBeDefined();
    (textarea?.props as { onChange: (event: { target: { value: string } }) => void } | undefined)?.onChange({ target: { value: "  ready to vote  " } });

    screen = renderDayFlow(lobby, onSendChat);
    const form = findElement(screen, (element) => (element.props as { className?: string }).className?.includes("day-chat-form") === true);
    const enabledButton = findElement(screen, (element) => element.type === "button" && (element.props as { "aria-label"?: string })["aria-label"] === "发送公开发言");

    expect((enabledButton?.props as { disabled?: boolean } | undefined)?.disabled).toBe(false);
    (form?.props as { onSubmit: (event: { preventDefault: () => void }) => void } | undefined)?.onSubmit({ preventDefault: vi.fn() });

    expect(onSendChat).toHaveBeenCalledWith({
      channel: "day-public",
      content: { kind: "text", text: "ready to vote" }
    });

    screen = renderDayFlow(lobby, onSendChat);
    const clearedTextarea = findElement(screen, (element) => element.type === "textarea");
    const disabledButton = findElement(screen, (element) => element.type === "button" && (element.props as { "aria-label"?: string })["aria-label"] === "发送公开发言");

    expect((clearedTextarea?.props as { value?: string } | undefined)?.value).toBe("");
    expect((disabledButton?.props as { disabled?: boolean } | undefined)?.disabled).toBe(true);
  });

  it("shows the composer to a non-current speaker in open mode without exposing finish speaking", () => {
    const lobby = lobbyWithChat(true, "open", otherPlayer);
    let screen = renderDayFlow(lobby);
    const entry = findElement(screen, (element) => element.type === "button" && (element.props as { "aria-label"?: string })["aria-label"] === "打开公开发言记录");
    (entry?.props as { onClick?: () => void } | undefined)?.onClick?.();
    screen = renderDayFlow(lobby);

    expect(findElement(screen, (element) => (element.props as { className?: string }).className?.includes("day-chat-form") === true)).toBeDefined();
    expect(
      findElement(screen, (element) => element.type === "button" && (element.props as { children?: ReactNode }).children === "结束我的发言")
    ).toBeUndefined();
  });

  it("distinguishes exile from first-night last words and explains the chat restriction in open mode", () => {
    const lobby = lobbyWithChat(false, "open", otherPlayer);
    lobby.phase = "last-words";
    expect(textContent(renderDayFlow(lobby))).toContain("第一夜遗言");
    lobby.dayState!.voteResult = { ballots: [], exiledPlayer: otherPlayer };
    const screen = renderDayFlow(lobby);
    expect(textContent(screen)).toContain("放逐遗言");
    expect(textContent(screen)).toContain("仅当前遗言者可发送");
    expect(findElement(screen, (element) => element.type === "textarea")).toBeUndefined();
  });

  it("lets the exiled dead speaker finish their last words and use the public chat", () => {
    const lobby = lobbyWithChat(true, "ordered", player);
    lobby.phase = "last-words";
    lobby.players = [{ ...player, alive: false }, otherPlayer] as unknown as PlayerLobbyView["players"];
    lobby.dayState!.alivePlayerIds = [otherPlayer.id];
    lobby.dayState!.currentSpeaker = player;
    lobby.dayState!.speechOrder = [player];
    lobby.dayState!.voteResult = { ballots: [], exiledPlayer: player };
    let screen = renderDayFlow(lobby);

    expect(textContent(screen)).toContain("放逐遗言");
    expect(
      findElement(screen, (element) => element.type === "button" && (element.props as { children?: ReactNode }).children === "结束我的发言")
    ).toBeDefined();
    const entry = findElement(screen, (element) => element.type === "button" && (element.props as { "aria-label"?: string })["aria-label"] === "打开公开发言记录");
    (entry?.props as { onClick?: () => void } | undefined)?.onClick?.();
    screen = renderDayFlow(lobby);
    expect(findElement(screen, (element) => element.type === "textarea")).toBeDefined();
  });

  it("shows only a concise summary to a dead observer instead of a duplicate phase title", () => {
    const lobby = lobbyWithChat(false);
    lobby.phase = "day-vote";
    lobby.players = [{ ...player, alive: false }, otherPlayer] as unknown as PlayerLobbyView["players"];
    lobby.dayState!.alivePlayerIds = [otherPlayer.id];
    const screen = renderDayFlow(lobby);
    const panel = findElement(screen, (element) => (element.props as { "data-testid"?: string })["data-testid"] === "player-task-panel");

    expect(textContent(panel)).toContain("你已死亡，只能查看公开流程。");
    expect(textContent(panel)).not.toContain("放逐投票");
    expect(textContent(panel)).not.toContain("不能聊天");
    expect(findElement(panel, (element) => element.type === "h1")).toBeUndefined();
  });

  it("shows the hunter action to a dead hunter instead of the dead-observer notice", () => {
    const lobby = lobbyWithHunterAction();
    lobby.phase = "dawn";
    lobby.players = [{ ...player, alive: false }, otherPlayer] as unknown as PlayerLobbyView["players"];
    lobby.dayState!.alivePlayerIds = [otherPlayer.id];
    const screen = renderDayFlow(lobby);

    expect(textContent(screen)).toContain("猎人技能");
    expect(textContent(screen)).not.toContain("你已死亡，只能查看公开流程");
  });

  it("shows who the hunter took after shooting", () => {
    const lobby = lobbyWithHunterAction();
    lobby.phase = "dawn";
    lobby.players = [{ ...player, alive: false }, otherPlayer] as unknown as PlayerLobbyView["players"];
    lobby.hunterAction = {
      active: false,
      candidates: [],
      shotPlayer: otherPlayer,
      submitted: true
    };
    const screen = renderDayFlow(lobby);

    expect(textContent(screen)).toContain("猎人技能");
    const panel = findElement(screen, (element) => typeof element.type === "function" && element.type.name === "HunterActionPanel");
    expect((panel?.props as { action?: { shotPlayer?: { number?: number } } } | undefined)?.action?.shotPlayer?.number).toBe(2);
  });

  it("describes a hunter who gave up shooting without ambiguous settlement wording", () => {
    const lobby = lobbyWithHunterAction();
    lobby.phase = "dawn";
    lobby.players = [{ ...player, alive: false }, otherPlayer] as unknown as PlayerLobbyView["players"];
    lobby.hunterAction = {
      active: false,
      candidates: [],
      shotPlayer: null,
      submitted: true
    };
    const screen = renderDayFlow(lobby);
    const text = textContent(screen);

    expect(text).toContain("猎人技能");
    expect(text).not.toContain("已结算");
    expect(text).not.toContain("已放弃开枪");
    expect(text).not.toContain("技能已使用");
  });

  it("opens read-only chat in a full-screen dialog during non-speaking phases", () => {
    const lobby = lobbyWithChat(false);
    lobby.phase = "day-vote";
    lobby.publicChat.messages = [
      {
        id: "22222222-2222-4222-8222-222222222222",
        sequence: 1,
        channel: "day-public",
        day: 1,
        phase: "day-speech",
        sender: { kind: "player", id: player.id, number: 1, nickname: "Alice" },
        content: { kind: "text", text: "我先过" },
        createdAt: "2026-01-01T00:00:00.000Z"
      }
    ] as unknown as PlayerLobbyView["publicChat"]["messages"];
    let screen = renderDayFlow(lobby);
    const entry = findElement(screen, (element) => element.type === "button" && (element.props as { "aria-label"?: string })["aria-label"] === "打开公开发言记录");
    expect(entry).toBeDefined();
    expect(textContent(entry)).toContain("1 条");
    expect(findElement(screen, (element) => (element.props as { role?: string }).role === "dialog")).toBeUndefined();
    (entry?.props as { onClick?: () => void } | undefined)?.onClick?.();
    screen = renderDayFlow(lobby);
    const dialog = findElement(screen, (element) => (element.props as { role?: string }).role === "dialog");
    const timeline = findElement(screen, (element) => typeof element.type === "function" && element.type.name === "ChatTimeline");

    expect(dialog).toBeDefined();
    expect(dialog?.props as { "aria-label"?: string } | undefined).toMatchObject({ "aria-label": "公开发言记录" });
    expect(timeline).toBeDefined();
    expect((timeline?.props as { messages?: unknown[] } | undefined)?.messages).toHaveLength(1);
    expect(findElement(screen, (element) => element.type === "textarea")).toBeUndefined();
  });

  it("keeps the public player roster visible during the game", () => {
    const screen = renderDayFlow(lobbyWithChat(false));
    const roster = findElement(screen, (element) => typeof element.type === "function" && element.type.name === "PublicPlayerRoster");

    expect(roster).toBeDefined();
    expect((roster?.props as { players?: unknown[] } | undefined)?.players).toHaveLength(2);
  });

  it("shows a pending hunter action directly during the day", () => {
    const screen = renderDayFlow(lobbyWithHunterAction());
    const heading = findElement(screen, (element) => element.type === "h1") as ReactElement<{ children?: ReactNode }> | undefined;

    expect(findElement(screen, (element) => typeof element.type === "function" && element.type.name === "HunterActionPanel")).toBeDefined();
    expect(textContent(heading?.props.children)).toBe("猎人技能");
  });
});
