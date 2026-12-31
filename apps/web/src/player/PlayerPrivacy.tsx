import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useEffect, useState } from "react";
import "../styles/privacy.css";

type PrivacyState = {
  phase: string | null;
  revealed: boolean;
};

export function shouldCollapsePrivacyReveal(visibilityState: string): boolean {
  return visibilityState === "hidden";
}

export function usePlayerPrivacy(phase: string | null | undefined) {
  const currentPhase = phase ?? null;
  const [state, setState] = useState<PrivacyState>({ phase: currentPhase, revealed: false });

  useEffect(() => {
    setState((current) => (current.phase === currentPhase ? current : { phase: currentPhase, revealed: false }));
  }, [currentPhase]);

  useEffect(() => {
    const hide = () => setState((current) => (current.revealed ? { ...current, revealed: false } : current));
    const onVisibilityChange = () => {
      if (shouldCollapsePrivacyReveal(document.visibilityState)) hide();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", hide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", hide);
    };
  }, []);

  const revealed = currentPhase !== null && state.revealed && state.phase === currentPhase;
  const reveal = () => {
    if (currentPhase !== null) setState({ phase: currentPhase, revealed: true });
  };
  const hide = () => setState((current) => (current.revealed ? { ...current, revealed: false } : current));
  const toggle = () => {
    if (currentPhase === null) return;
    setState((current) =>
      current.revealed && current.phase === currentPhase ? { ...current, revealed: false } : { phase: currentPhase, revealed: true }
    );
  };

  return { revealed, reveal, hide, toggle };
}

export function PrivacyCardBack() {
  return (
    <div className="privacy-card-back">
      <picture>
        <source type="image/webp" srcSet="/assets/roles/card-back-320.webp 320w, /assets/roles/card-back-640.webp 640w" sizes="180px" />
        <img src="/assets/roles/card-back.png" alt="身份牌背面" decoding="async" />
      </picture>
      <span className="privacy-card-lock">
        <LockKeyhole size={22} aria-hidden="true" />
        <small>已遮挡</small>
      </span>
    </div>
  );
}

export function PrivateIdentityGate({
  onReveal,
  className = "",
  showCard = true,
  showAction = true
}: {
  onReveal: () => void;
  className?: string;
  showCard?: boolean;
  showAction?: boolean;
}) {
  return (
    <section className={`private-identity-gate ${className}`.trim()} aria-label="私密身份">
      {showCard ? <PrivacyCardBack /> : null}
      <p className="eyebrow">私密身份</p>
      <h1>身份已遮挡</h1>
      <p>确认周围无人后再查看。切到后台、锁屏或阶段变化后会立即收起。</p>
      {showAction ? (
        <button className="confirm-role-button" type="button" onClick={onReveal}>
          <Eye size={19} aria-hidden="true" />
          查看身份
        </button>
      ) : null}
    </section>
  );
}

export function PrivacyHideButton({ onHide }: { onHide: () => void }) {
  return (
    <button className="privacy-hide-button" type="button" onClick={onHide}>
      <EyeOff size={18} aria-hidden="true" />
      收起身份
    </button>
  );
}
