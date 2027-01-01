import type { LobbyPlayer, PlayerId } from "@werewolf/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PublicPlayerRoster } from "./PublicPlayerRoster";

const humanId = "11111111-1111-4111-8111-111111111111" as PlayerId;

const human = {
  id: humanId,
  number: 1,
  nickname: "Alice",
  connection: "online",
  alive: true,
  controller: "human",
  botKind: null,
  botProfileId: null
} satisfies LobbyPlayer;

const bot = {
  id: "22222222-2222-4222-8222-222222222222",
  number: 2,
  nickname: "小灰",
  connection: "reconnecting",
  alive: true,
  controller: "bot",
  botKind: "deterministic",
  botProfileId: null
} satisfies LobbyPlayer;

const otherHuman = {
  id: "33333333-3333-4333-8333-333333333333",
  number: 3,
  nickname: "Bob",
  connection: "offline",
  alive: true,
  controller: "human",
  botKind: null,
  botProfileId: null
} satisfies LobbyPlayer;

describe("PublicPlayerRoster", () => {
  it("marks bots without presenting device connection semantics", () => {
    const html = renderToStaticMarkup(<PublicPlayerRoster players={[bot]} selfId={humanId} phase="lobby" />);

    expect(html).toContain('data-controller="bot"');
    expect(html).toContain("机器人");
    expect(html).not.toContain("自动控制");
    expect(html).not.toContain("重连中");
    expect(html).not.toContain("在线");
    expect(html).not.toContain("离线");
  });

  it("uses only public player metadata during the game", () => {
    const html = renderToStaticMarkup(<PublicPlayerRoster players={[human, bot, otherHuman]} selfId={humanId} phase="day-speech" />);

    expect(html).not.toContain("Alice");
    expect(html).not.toContain("小灰");
    expect(html).not.toContain("Bob");
    expect(html).toContain("1 号");
    expect(html).toContain("2 号");
    expect(html).toContain("3 号");
    expect(html).toContain("存活");
    expect(html).not.toContain("村民");
    expect(html).not.toContain("狼人");
  });

  it("overlays a microphone badge on the current speaker avatar", () => {
    const html = renderToStaticMarkup(
      <PublicPlayerRoster players={[human, bot]} selfId={humanId} phase="day-speech" layout="table" currentSpeakerId={bot.id as PlayerId} />
    );

    expect(html).toContain("player-table-seat is-current");
    expect(html).toContain('class="player-table-mic"');
    expect(html.match(/class="player-table-mic"/g)).toHaveLength(1);
  });

  it("does not show the microphone or current-speaker highlight on a dead last-words speaker", () => {
    const deadSpeaker = { ...bot, alive: false };
    const html = renderToStaticMarkup(
      <PublicPlayerRoster players={[human, deadSpeaker]} selfId={humanId} phase="last-words" layout="table" currentSpeakerId={deadSpeaker.id as PlayerId} />
    );

    expect(html).not.toContain("player-table-mic");
    expect(html).not.toContain("is-current");
    expect(html).toContain("is-dead");
  });

  it("uses only the death claws on dead table seats without a visible 死亡 label", () => {
    const deadPlayer = { ...bot, alive: false };
    const html = renderToStaticMarkup(
      <PublicPlayerRoster players={[human, deadPlayer]} selfId={humanId} phase="day-speech" layout="table" />
    );

    expect(html).toContain("player-table-claws");
    expect(html).not.toContain("player-table-tag is-dead");
    expect(html).not.toContain(">死亡<");
    expect(html).toContain('class="sr-only">已死亡</span>');
  });

  it("renders private role hints only for the relevant seats on the table layout", () => {
    const html = renderToStaticMarkup(
      <PublicPlayerRoster
        players={[human, bot, otherHuman]}
        selfId={humanId}
        phase="day-speech"
        layout="table"
        selfRoleLabel="预言家"
        roleHints={{ [otherHuman.id]: { label: "好人", tone: "good" } }}
      />
    );

    expect(html).toContain("预言家");
    expect(html).toContain("好人");
    expect(html).toContain("player-table-role-tag is-good");
    expect(html).not.toContain("Alice");
    expect(html).not.toContain("小灰");
    expect(html).not.toContain("Bob");
  });

  it("adapts seat spacing density to the player count", () => {
    const manyPlayers = Array.from({ length: 12 }, (_, index) => ({
      ...human,
      id: `player-${index + 1}` as PlayerId,
      number: index + 1
    }));
    const crowdedPlayers = Array.from({ length: 18 }, (_, index) => ({
      ...human,
      id: `crowded-${index + 1}` as PlayerId,
      number: index + 1
    }));

    expect(renderToStaticMarkup(<PublicPlayerRoster players={[human, bot, otherHuman]} selfId={humanId} phase="day-speech" layout="table" />)).toContain("is-spacious");
    expect(renderToStaticMarkup(<PublicPlayerRoster players={manyPlayers} selfId={humanId} phase="day-speech" layout="table" />)).toContain("is-standard");
    expect(renderToStaticMarkup(<PublicPlayerRoster players={crowdedPlayers} selfId={humanId} phase="day-speech" layout="table" />)).toContain("is-compact");
  });

  it("keeps dead players in the two-column roster with a visible death marker", () => {
    const deadPlayer = { ...human, alive: false };
    const html = renderToStaticMarkup(<PublicPlayerRoster players={[human, deadPlayer]} selfId={humanId} phase="day-speech" />);

    expect(html.match(/class="[^"]*mobile-roster-avatar/g)).toHaveLength(2);
    expect(html).toContain("is-dead");
    expect(html).toContain("死亡");
    expect(html).not.toContain("狼人");
  });
});
