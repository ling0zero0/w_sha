import { Check, Clock, Mic } from "lucide-react";

type HostPublicSeatProps = {
  number: number;
  alive: boolean;
  isSpeaker: boolean;
  identityConfirmed?: boolean | undefined;
  voteConfirmed?: boolean | undefined;
  exileReveal?: boolean | undefined;
};

export function HostPublicSeat({ number, alive, isSpeaker, identityConfirmed, voteConfirmed, exileReveal }: HostPublicSeatProps) {
  const voteState = identityConfirmed === undefined && voteConfirmed !== undefined;
  const confirmation = alive ? (voteState ? voteConfirmed : identityConfirmed) : undefined;
  const confirmationLabel = voteState ? (confirmation ? "已投票" : "未投票") : confirmation ? "身份已确认" : "待确认身份";
  const label = [
    `${number} 号`,
    alive ? "存活" : "已死亡",
    confirmation === undefined ? null : confirmationLabel,
    isSpeaker ? "当前发言" : null
  ].filter(Boolean).join("，");

  return (
    <div
      data-player-number={number}
      className={`host-public-seat${alive ? "" : " is-dead"}${isSpeaker ? " is-current" : ""}${confirmation === undefined ? "" : confirmation ? " is-confirmed" : " is-pending"}${exileReveal ? " is-exile-reveal" : ""}`}
      role="img"
      aria-label={label}
    >
      {!alive ? (
        <div className="host-public-seat-claws" aria-hidden="true">
          <svg viewBox="0 0 200 90" preserveAspectRatio="none" fill="currentColor" focusable="false">
            <path d="M30 86Q53 48 99 7Q70 44 47 75ZM70 89Q94 49 142 6Q104 55 86 78ZM113 89Q142 46 186 8Q153 52 130 78Z" />
          </svg>
        </div>
      ) : null}
      <span className="host-public-seat-number">{number}</span>
      {confirmation !== undefined ? (
        <span className={`host-public-seat-status${confirmation ? " is-confirmed" : ""}`} aria-hidden="true">
          {confirmation ? <Check size={15} /> : <Clock size={15} />}
        </span>
      ) : null}
      {isSpeaker ? (
        <span className="host-public-seat-mic" aria-hidden="true">
          <Mic size={16} />
        </span>
      ) : null}
    </div>
  );
}
