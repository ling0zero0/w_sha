import type { LobbyPlayer, PlayerId, RoomPhase } from "@werewolf/shared";
import { Mic } from "lucide-react";
import { DeathClaws } from "./DeathClaws";
import type { ReactNode } from "react";
import { phaseIconSrc } from "../game/phase-presentation";
import { BotBadge } from "./BotBadge";
import type { PlayerRoleHint } from "./player-intel";

function playerStatus(player: LobbyPlayer, selfId: PlayerId, phase: RoomPhase): string {
  if (!player.alive) return "";
  if (player.controller === "bot") return "";
  if (player.id === selfId) return "你";
  if (phase !== "lobby") return "存活";
  if (player.connection === "online") return "在线";
  if (player.connection === "reconnecting") return "重连中";
  if (player.connection === "departed") return "已离场";
  return "离线";
}

type RosterProps = {
  players: LobbyPlayer[];
  selfId: PlayerId;
  phase: RoomPhase;
  layout?: "grid" | "table";
  phaseLabel?: string;
  currentSpeakerId?: PlayerId | null;
  doneIds?: PlayerId[];
  selfRoleLabel?: string | undefined;
  roleHints?: Record<string, PlayerRoleHint> | undefined;
  children?: ReactNode;
};

export function PublicPlayerRoster({
  players,
  selfId,
  phase,
  layout = "grid",
  phaseLabel,
  currentSpeakerId = null,
  doneIds = [],
  selfRoleLabel,
  roleHints,
  children
}: RosterProps) {
  if (layout === "table") {
    const splitAt = Math.ceil(players.length / 2);
    const columns = [players.slice(0, splitAt), players.slice(splitAt)];
    const maxSeatsPerSide = Math.max(columns[0]!.length, columns[1]!.length);
    const densityClass = maxSeatsPerSide <= 4 ? "is-spacious" : maxSeatsPerSide <= 6 ? "is-standard" : "is-compact";
    const aliveCount = players.filter((player) => player.alive).length;
    const currentSpeaker = players.find((player) => player.id === currentSpeakerId);
    const renderColumn = (column: LobbyPlayer[], columnIndex: number) => (
      <div className={`player-table-side is-${columnIndex === 0 ? "left" : "right"}`} key={columnIndex}>
        {column.map((player) => {
          const dead = !player.alive;
          const isCurrent = player.id === currentSpeakerId;
          const speakingNow = isCurrent && !dead;
          const done = doneIds.includes(player.id);
          const isSelf = player.id === selfId;
          const roleLabel = isSelf ? selfRoleLabel : undefined;
          const roleHint = !isSelf ? roleHints?.[player.id] : undefined;
          const tag = dead ? null : isCurrent ? "发言中" : done ? "已发言" : isSelf ? "你" : null;
          const showTag = tag && !(roleLabel && !isCurrent && !dead);
          return (
            <div
              className={`player-table-seat${dead ? " is-dead" : ""}${speakingNow ? " is-current" : ""}${done ? " is-done" : ""}${isSelf ? " is-self" : ""}`}
              key={player.id}
            >
              <span className="player-table-avatar" aria-hidden="true">
                <span>{player.number}</span>
                {dead ? (
                  <span className="death-claws-overlay player-table-claws" aria-hidden="true">
                    <DeathClaws />
                  </span>
                ) : null}
                {roleLabel ? <small className="player-table-role-tag">{roleLabel}</small> : null}
                {roleHint ? (
                  <small className={`player-table-role-tag is-${roleHint.tone}`}>{roleHint.label}</small>
                ) : null}
                {showTag ? (
                  <small className={`player-table-tag${speakingNow ? " is-current" : dead ? " is-dead" : isSelf ? " is-self" : ""}`}>{tag}</small>
                ) : null}
                {speakingNow ? (
                  <span className="player-table-mic" aria-hidden="true">
                    <Mic size={14} />
                  </span>
                ) : null}
              </span>
              {dead ? <span className="sr-only">已死亡</span> : null}
            </div>
          );
        })}
      </div>
    );
    if (children !== undefined) {
      return (
        <section className={`player-table is-room ${densityClass}`} aria-label="玩家座位">
          {renderColumn(columns[0]!, 0)}
          <div className="player-table-center-scroll">{children}</div>
          {renderColumn(columns[1]!, 1)}
        </section>
      );
    }
    return (
      <section className={`player-table ${densityClass}`} aria-label="玩家座位">
        {renderColumn(columns[0]!, 0)}
        {renderColumn(columns[1]!, 1)}
        <div className="player-table-center">
          <span
            className="player-table-phase-icon"
            aria-hidden="true"
            style={{ ["--icon-url" as string]: `url("${phaseIconSrc(phase)}")` }}
          />
          {phaseLabel ? <strong className="player-table-phase-label">{phaseLabel}</strong> : null}
          <small className="player-table-count">
            存活 {aliveCount} / {players.length}
          </small>
          {currentSpeaker ? (
            <small className="player-table-current">
              当前 {currentSpeaker.number} 号
            </small>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section className="mobile-roster public-player-roster" aria-label="当前玩家">
      <header>
        <span>当前玩家</span>
        <strong>{players.length}</strong>
      </header>
      {players.map((player) => (
        <div className={`${player.id === selfId ? "is-self " : ""}${player.alive ? "" : "is-dead"}`} key={player.id} data-controller={player.controller}>
          <span className="mobile-roster-avatar" aria-hidden="true">
            <span>{player.number}</span>
            {!player.alive ? (
              <span className="death-claws-overlay mobile-roster-claws">
                <DeathClaws />
              </span>
            ) : null}
          </span>
          <span className="mobile-player-name">
            <strong>{phase === "lobby" ? player.nickname : `${player.number} 号`}</strong>
            {player.controller === "bot" ? <BotBadge /> : null}
          </span>
          {!player.alive ? <span className="sr-only">已死亡</span> : null}
          {playerStatus(player, selfId, phase) ? <small>{playerStatus(player, selfId, phase)}</small> : null}
        </div>
      ))}
    </section>
  );
}
