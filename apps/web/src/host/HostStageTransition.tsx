import type { AnimationEventHandler } from "react";
import type { HostStageTransitionKind } from "./host-stage-transition";

export function HostStageTransition({ kind, onAnimationEnd }: { kind: HostStageTransitionKind; onAnimationEnd: AnimationEventHandler<HTMLDivElement> }) {
  const dawn = kind === "dawn";
  return (
    <div
      aria-hidden="true"
      className={`host-celestial-transition is-${kind}`}
      data-testid="host-stage-transition"
      data-transition={kind}
      onAnimationEnd={onAnimationEnd}
    >
      <div className="host-celestial-sky" />
      <div className="host-celestial-night">
        <svg className="host-celestial-stars" viewBox="0 0 800 220" preserveAspectRatio="none">
          <path d="M139 70v10m-5-5h10m516 34v12m-6-6h12m-94-44v8m-4-4h8" fill="none" stroke="currentColor" />
          <g fill="currentColor" opacity="0.55">
            <circle cx="63" cy="71" r="1.2" /><circle cx="101" cy="38" r="1.4" /><circle cx="159" cy="103" r="1" />
            <circle cx="198" cy="55" r="1.3" /><circle cx="259" cy="34" r="1" /><circle cx="298" cy="90" r="1.3" />
            <circle cx="374" cy="38" r="1.1" /><circle cx="449" cy="57" r="1" /><circle cx="507" cy="110" r="1.4" />
            <circle cx="548" cy="24" r="1.1" /><circle cx="610" cy="82" r="1.4" /><circle cx="726" cy="99" r="1.1" /><circle cx="754" cy="29" r="1.3" />
          </g>
        </svg>
      </div>
      <div className={`host-celestial-orbit ${dawn ? "is-rising" : "is-setting"}`}>
        <div className="host-celestial-symbol is-sun" data-celestial="sun">
          <svg viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="23" fill="currentColor" />
            <circle cx="50" cy="50" r="28.5" fill="none" stroke="currentColor" opacity="0.7" />
            <path d="M50 7v9m0 68v9m43-43h-9m-68 0H7M80 20l-7 7M27 73l-7 7m60 0-7-7M27 27l-7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
      </div>
      <div className={`host-celestial-orbit ${dawn ? "is-setting" : "is-rising"}`}>
        <div className="host-celestial-symbol is-moon" data-celestial="moon">
          <svg viewBox="0 0 100 100" fill="currentColor">
            <path d="M78 62A32 32 0 0 1 44 18 32 32 0 1 0 78 62Z" />
            <path d="m69 21 2.5 9.5L81 33l-9.5 2.5L69 45l-2.5-9.5L57 33l9.5-2.5Z" />
          </svg>
        </div>
      </div>
      <svg className="host-celestial-landscape" viewBox="0 0 1000 176" preserveAspectRatio="none">
        <path fill="var(--night-600)" opacity="0.65" d="M0 80 99 53 211 83 302 61 368 64 433 41 515 68 605 51 686 82 768 47 868 71 1000 43V176H0Z" />
        <path fill="var(--night-700)" d="M0 116 118 96 221 104 340 90 420 113 520 91 635 108 760 84 884 105 1000 83V176H0Z" />
        <path fill="var(--night-900)" d="M0 139 118 126 164 133 164 106 185 89 205 106 205 133 229 134 229 106 253 83 278 106 278 136 332 138 332 108 352 90 372 108 372 141 453 145 453 121 474 103 493 121 493 145 521 145 521 99 550 99 550 145 607 145 607 105 641 76 671 105 671 142 719 138 719 118 745 96 770 118 770 136 843 130 843 102 866 79 891 102 891 129 1000 116V176H0ZM510 100 535 54 560 100Z" />
        <path stroke="var(--night-900)" strokeWidth="3" d="M535 54V41m-5 4h10" />
        <path fill="var(--candle-300)" opacity="0.86" d="M182 109h5v7h-5zm67 3h6v9h-6zm100 1h5v8h-5zm122 13h5v7h-5zm61-18h6v10h-6zm104 4h6v8h-6zm19 0h6v8h-6zm87 10h5v6h-5zm121-14h6v8h-6z" />
      </svg>
      <div className="host-celestial-cue">
        <span>月下入席</span>
        <strong>{dawn ? "天亮了" : "天黑，请闭眼"}</strong>
      </div>
    </div>
  );
}
