import type { PublicPhaseClock } from "@werewolf/shared";
import { PawPrint } from "lucide-react";
import { PhaseClockDisplay } from "../shared/AppChrome";

const chineseDigits = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

export function chineseDayNumber(dayNumber: number): string {
  if (!Number.isFinite(dayNumber) || dayNumber <= 0) return "一";
  if (dayNumber < 10) return chineseDigits[dayNumber]!;
  if (dayNumber === 10) return "十";
  if (dayNumber < 20) return `十${chineseDigits[dayNumber - 10]}`;
  if (dayNumber < 100) {
    const tens = Math.floor(dayNumber / 10);
    const ones = dayNumber % 10;
    return `${chineseDigits[tens]}十${ones > 0 ? chineseDigits[ones] : ""}`;
  }
  return String(dayNumber);
}

export type DawnNewsSeat = {
  number: number;
  alive: boolean;
};

export type DawnNewsProps = {
  dayNumber: number;
  deaths: ReadonlyArray<{ number: number }>;
  aliveCount: number;
  totalPlayers: number;
  players?: ReadonlyArray<DawnNewsSeat>;
  hunterPending: boolean;
  clock?: PublicPhaseClock | null;
};

export function DawnNews({
  dayNumber,
  deaths,
  aliveCount,
  totalPlayers,
  players,
  hunterPending,
  clock
}: DawnNewsProps) {
  const deathNumbers = deaths.map((player) => `${player.number} 号`);
  const eliminatedCount = Math.max(0, totalPlayers - aliveCount);
  const seats: DawnNewsSeat[] = [...(players ?? Array.from({ length: totalPlayers }, (_, index) => ({ number: index + 1, alive: true })))].sort(
    (a, b) => a.number - b.number
  );
  const headline = hunterPending
    ? "等待猎人完成技能"
    : deathNumbers.length > 0
      ? `昨夜，${deathNumbers.join("、")}玩家死亡`
      : "平安夜";
  return (
    <section className="host-dawn-news" data-testid="host-dawn-news" aria-label="每日晨报">
      <article className="dawn-news-paper">
        <h1 className="sr-only">天亮了</h1>
        <header className="dawn-news-topline">
          <p className="dawn-news-title">第{chineseDayNumber(dayNumber)}天</p>
          {clock ? (
            <div className="dawn-news-clock">
              <PhaseClockDisplay clock={clock} variant="inline" heartbeatOnUrgent={false} />
            </div>
          ) : null}
        </header>

        <div className="dawn-news-headline">
          <h2>{headline}</h2>
        </div>

        <div className="dawn-news-body">
          <ol className="dawn-news-seats" aria-label={`存活 ${aliveCount} 人，死亡 ${eliminatedCount} 人`}>
            {seats.map((seat) => (
              <li
                className={`dawn-news-seat${seat.alive ? "" : " is-dead"}`}
                key={seat.number}
                aria-label={`${seat.number} 号 · ${seat.alive ? "存活" : "死亡"}`}
              >
                <span>{seat.number}</span>
                {seat.alive ? null : <PawPrint className="dawn-news-seat-paw" size={28} aria-hidden="true" />}
              </li>
            ))}
          </ol>
        </div>
      </article>
    </section>
  );
}
