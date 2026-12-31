import type { AnimationEventHandler, ReactNode } from "react";

type Cue = "vote-opening" | "wolf-action" | "vote-verdict";
type CueEvents = { onAnimationEnd?: AnimationEventHandler<HTMLDivElement> | undefined };

function HostCeremony({ cue, children, onAnimationEnd }: CueEvents & { cue: Cue; children: ReactNode }) {
  return (
    <div className={`host-ceremony host-${cue}`} data-testid={`host-${cue}`} aria-hidden="true" onAnimationEnd={onAnimationEnd}>
      {children}
    </div>
  );
}

export function HostVoteOpening(props: CueEvents) {
  return (
    <HostCeremony cue="vote-opening" {...props}>
      <div className="host-ceremony-backdrop" />
      <div className="host-vote-opening-content">
        <svg className="host-ballot" viewBox="0 0 280 172" focusable="false" aria-hidden="true">
          <path d="M30 104 54 76H226L250 104Z" fill="#5c4837" stroke="#e0bc7b" strokeWidth="2" />
          <path d="M88 93H192" stroke="#090b12" strokeWidth="7" strokeLinecap="round" />
          <defs>
            <clipPath id="host-ballot-slot"><rect x="0" y="-50" width="280" height="144" /></clipPath>
          </defs>
          <g clipPath="url(#host-ballot-slot)">
            <g className="host-ballot-paper">
              <rect x="101" y="12" width="78" height="72" rx="4" fill="#f7e6c2" stroke="#d9a15c" strokeWidth="2" />
              <path d="M123 47l11 11 23-23" fill="none" stroke="#674b32" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
          <path d="M30 104H250V156H30Z" fill="#2b2828" stroke="#e0bc7b" strokeWidth="2" />
          <path d="M42 116H238V144H42Z" fill="none" stroke="#9a7b53" />
          <path d="m140 120 10 10-10 10-10-10z" fill="#e8c17f" />
        </svg>
        <p className="host-ceremony-kicker">村庄议会 · 放逐投票</p>
        <strong className="host-ceremony-title">开始投票</strong>
      </div>
    </HostCeremony>
  );
}

export function HostWolfAction(props: CueEvents) {
  return (
    <HostCeremony cue="wolf-action" {...props}>
      <div className="host-ceremony-backdrop" />
      <div className="host-wolf-stage">
        <span className="host-wolf-moon" />
        <div className="host-wolf-silhouette" />
      </div>
      <div className="host-wolf-caption">
        <p className="host-ceremony-kicker">夜间行动</p>
        <strong className="host-ceremony-title">狼影掠过</strong>
      </div>
    </HostCeremony>
  );
}

export function HostVoteVerdict({ targetNumber, ...props }: CueEvents & { targetNumber: number | null }) {
  return (
    <HostCeremony cue="vote-verdict" {...props}>
      <div className="host-ceremony-backdrop" />
      {targetNumber === null ? (
        <div className="host-verdict-no-exile">
          <p className="host-ceremony-kicker">村庄裁决</p>
          <strong className="host-ceremony-title">无人放逐</strong>
        </div>
      ) : (
        <div className="host-verdict-stage">
          <div className="host-verdict-ripple" />
          <div className="host-verdict-impact">
            <div className="host-verdict-block" />
            <svg className="host-verdict-gavel" viewBox="0 0 250 140" focusable="false" aria-hidden="true">
              <path d="M83 71H226Q234 71 234 80T226 89H83Z" fill="#563d2b" stroke="#f0cc8a" strokeWidth="2" />
              <path d="M92 76H223" stroke="#a98353" strokeWidth="2" strokeLinecap="round" />
              <path d="M37 41H88V113H37Z" fill="#775534" stroke="#d2ac70" strokeWidth="2" />
              <rect x="27" y="31" width="71" height="16" rx="4" fill="#ad854f" stroke="#f0cc8a" strokeWidth="2" />
              <rect x="27" y="110" width="71" height="16" rx="4" fill="#ad854f" stroke="#f0cc8a" strokeWidth="2" />
              <path d="M46 53H79M46 104H79" stroke="#e1b677" opacity=".65" />
            </svg>
          </div>
          <div className="host-verdict-number">
            <strong>{String(targetNumber).padStart(2, "0")}</strong>
            <span>号被放逐</span>
          </div>
        </div>
      )}
    </HostCeremony>
  );
}
