import { DeathClaws } from "./DeathClaws";

export type DawnSeat = {
  number: number;
  alive: boolean;
};

export function dawnHeadline(deaths: ReadonlyArray<{ number: number }>, hunterPending: boolean): string {
  if (hunterPending) return "等待猎人完成技能";
  if (deaths.length === 0) return "平安夜";
  return `昨夜，${deaths.map((player) => `${player.number} 号`).join("、")}玩家死亡`;
}

export function DawnNewsSeats({
  players,
  aliveCount,
  totalPlayers
}: {
  players: ReadonlyArray<DawnSeat>;
  aliveCount?: number;
  totalPlayers?: number;
}) {
  const seats = [...players].sort((a, b) => a.number - b.number);
  const total = totalPlayers ?? seats.length;
  const alive = aliveCount ?? seats.filter((seat) => seat.alive).length;
  const eliminated = Math.max(0, total - alive);

  return (
    <ol className="dawn-news-seats" aria-label={`存活 ${alive} 人，死亡 ${eliminated} 人`}>
      {seats.map((seat) => (
        <li
          className={`dawn-news-seat${seat.alive ? "" : " is-dead"}`}
          key={seat.number}
          aria-label={`${seat.number} 号 · ${seat.alive ? "存活" : "死亡"}`}
        >
          <span>{seat.number}</span>
          {seat.alive ? null : (
            <span className="death-claws-overlay dawn-news-seat-claws" aria-hidden="true">
              <DeathClaws />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
