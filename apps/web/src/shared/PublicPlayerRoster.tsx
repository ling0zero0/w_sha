import type { LobbyPlayer, PlayerId, RoomPhase } from "@werewolf/shared";
import { PawPrint } from "lucide-react";
import type { ReactNode } from "react";
import { phaseIconSrc } from "../game/phase-presentation";
import { BotBadge } from "./BotBadge";
import type { PlayerRoleHint } from "./player-intel";

function playerStatus(player: LobbyPlayer, selfId: PlayerId, phase: RoomPhase): string {
  if (!player.alive) return "死亡";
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
    const aliveCount = players.filter((player) => player.alive).length;
    const currentSpeaker = players.find((player) => player.id === currentSpeakerId);
    const renderColumn = (column: LobbyPlayer[], columnIndex: number) => (
      <div className={`player-table-side is-${columnIndex === 0 ? "left" : "right"}`} key={columnIndex}>
        {column.map((player) => {
          const dead = !player.alive;
          const isCurrent = player.id === currentSpeakerId;
          const done = doneIds.includes(player.id);
          const isSelf = player.id === selfId;
          const roleLabel = isSelf ? selfRoleLabel : undefined;
          const roleHint = !isSelf ? roleHints?.[player.id] : undefined;
          const tag = dead ? "死亡" : isCurrent ? "发言中" : done ? "已发言" : isSelf ? "你" : null;
          const showTag = tag && !(roleLabel && !isCurrent && !dead);
          return (
            <div
              className={`player-table-seat${dead ? " is-dead" : ""}${isCurrent ? " is-current" : ""}${done ? " is-done" : ""}${isSelf ? " is-self" : ""}`}
              key={player.id}
            >
              <span className="player-table-avatar" aria-hidden="true">
                <span>{String(player.number).padStart(2, "0")}</span>
                {dead ? <PawPrint className="mobile-roster-paw" size={18} /> : null}
                {roleLabel ? <small className="player-table-role-tag">{roleLabel}</small> : null}
                {roleHint ? (
                  <small className={`player-table-role-tag is-${roleHint.tone}`}>{roleHint.label}</small>
                ) : null}
                {showTag ? (
                  <small className={`player-table-tag${isCurrent ? " is-current" : dead ? " is-dead" : isSelf ? " is-self" : ""}`}>{tag}</small>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
    );
    if (children !== undefined) {
      return (
        <section className="player-table is-room" aria-label="玩家座位">
          {renderColumn(columns[0]!, 0)}
          <div className="player-table-center-scroll">{children}</div>
          {renderColumn(columns[1]!, 1)}
        </section>
      );
    }
    return (
      <section className="player-table" aria-label="玩家座位">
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
              当前 {String(currentSpeaker.number).padStart(2, "0")} 号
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
            <span>{String(player.number).padStart(2, "0")}</span>
            {!player.alive ? <PawPrint className="mobile-roster-paw" size={22} /> : null}
          </span>
          <span className="mobile-player-name">
            <strong>{player.nickname}</strong>
            {player.controller === "bot" ? <BotBadge /> : null}
          </span>
          {playerStatus(player, selfId, phase) ? <small>{playerStatus(player, selfId, phase)}</small> : null}
        </div>
      ))}
    </section>
  );
}
