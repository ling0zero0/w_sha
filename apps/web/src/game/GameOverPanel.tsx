import { isGodRole, isWolfRole, type ChatMessage, type GameResult } from "@werewolf/shared";
import { ChatTimeline } from "../shared/ChatTimeline";
import { RoleArtwork } from "./RoleArtwork";
import { DeathClaws } from "../shared/DeathClaws";
import { outcomeLabels, roleLabels } from "./role-meta";

export function GameOverPanel({
  result,
  publicMessages,
  hostActions,
  selfId
}: {
  result: NonNullable<GameResult>;
  publicMessages: ChatMessage[];
  hostActions?: { playAgain: () => void; returnToLobby: () => void };
  selfId?: string;
}) {
  const replayMessages = publicMessages.filter((message) => message.channel === "day-public" || message.channel === "system");
  const selfPlayer = selfId ? result.revealedPlayers.find((player) => player.id === selfId) : undefined;
  const alivePlayers = result.revealedPlayers.filter((player) => player.alive && !player.departed);
  const aliveCount = alivePlayers.length;
  const aliveWolves = alivePlayers.filter((player) => isWolfRole(player.role)).length;
  const aliveGoodPlayers = alivePlayers.length - aliveWolves;
  const villagersAlive = alivePlayers.some((player) => player.role === "villager");
  const godsAlive = alivePlayers.some((player) => isGodRole(player.role));
  const dayCount = Math.max(1, ...result.records.map((record) => record.day));
  const recordGroups: Array<{ day: number; entries: Array<{ detail: string; index: number }> }> = [];
  result.records.forEach((record, index) => {
    const current = recordGroups.at(-1);
    if (current && current.day === record.day) current.entries.push({ detail: record.detail, index });
    else recordGroups.push({ day: record.day, entries: [{ detail: record.detail, index }] });
  });
  const outcomeReason =
    result.outcome === "good-win"
      ? "狼人阵营已无人留在对局中，好人获胜。"
      : result.outcome === "wolf-win"
          ? !villagersAlive
          ? "村民阵营已无人留在对局中，狼人达到获胜条件。"
          : !godsAlive
            ? "神职阵营已无人留在对局中，狼人达到获胜条件。"
            : "狼人阵营达到获胜条件，村民或神职已无人留在对局中。"
        : result.outcome === "draw"
          ? "好人和狼人阵营的获胜条件同时满足。"
          : "本局由主持人结束。";

  return (
    <section className="game-over-panel" data-outcome={result.outcome}>
      <div className="game-over-hero">
        <h2>{outcomeLabels[result.outcome]}</h2>
        {result.outcome === "terminated" ? null : (
          <div className="game-over-reason">
            <p className="game-over-lead">{outcomeReason}</p>
          </div>
        )}
        <dl className="game-over-stats">
          <div>
            <dt>存活阵营</dt>
            <dd>好人 {aliveGoodPlayers} · 狼人 {aliveWolves}</dd>
          </div>
          <div>
            <dt>存活人数</dt>
            <dd>
              {aliveCount} / {result.revealedPlayers.length}
            </dd>
          </div>
          <div>
            <dt>经历天数</dt>
            <dd>{dayCount} 天</dd>
          </div>
          {selfPlayer ? (
            <div>
              <dt>你的身份</dt>
              <dd>
                {selfPlayer.number} 号 · {roleLabels[selfPlayer.role]}
              </dd>
            </div>
          ) : null}
        </dl>
      </div>

      <div className="game-over-sections">
        {hostActions ? (
          <div className="game-over-actions">
            <button type="button" onClick={hostActions.playAgain}>
              再来一局
            </button>
            <button type="button" onClick={hostActions.returnToLobby}>
              返回大厅调整
            </button>
          </div>
        ) : null}
        <details className="game-over-block revealed-roles-block" open>
          <summary>
            <h3>全体身份</h3>
          </summary>
          <div className="revealed-roles">
            {result.revealedPlayers.map((player) => {
              const state = player.departed ? "离场" : player.alive ? "存活" : "已死亡";
              return (
                <article
                  className={`${player.alive ? "is-alive" : "is-dead"}${player.departed ? " is-departed" : ""}`}
                  key={player.id}
                  aria-label={`${player.number} 号 ${roleLabels[player.role]}，${state}`}
                >
                  <div className="revealed-role-media">
                    <RoleArtwork role={player.role} className="revealed-role-artwork" alt="" loading="lazy" />
                    <span className="revealed-role-number" aria-hidden="true">
                      {player.number}
                    </span>
                    {player.departed ? null : player.alive ? null : (
                      <span className="revealed-role-fallen" aria-hidden="true">
                        <DeathClaws />
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </details>
        <details className="game-over-block game-records game-history" aria-label="对局回顾">
          <summary>
            <h3>对局回顾</h3>
          </summary>
          <div className="game-over-fold-body">
            <div className="game-history-columns">
              <section className="game-history-records" aria-label="行动日志">
                <h4>行动日志</h4>
                {recordGroups.length > 0 ? (
                  <div className="game-record-days">
                    {recordGroups.map((group) => (
                      <section className="game-record-day" key={group.day} aria-label={`第 ${group.day} 天记录`}>
                        <h5>第 {group.day} 天</h5>
                        <ul>
                          {group.entries.map((entry) => (
                            <li key={entry.index}>{entry.detail}</li>
                          ))}
                        </ul>
                      </section>
                    ))}
                  </div>
                ) : (
                  <p>本局暂无行动记录</p>
                )}
              </section>
              <section className="game-history-replay game-replay" aria-label="聊天回顾">
                <h4>聊天回顾</h4>
                <ChatTimeline messages={replayMessages} emptyText="本局没有公开聊天记录。" />
              </section>
            </div>
          </div>
        </details>
      </div>
    </section>
  );
}
