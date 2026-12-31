import type { PlayerLobbyView } from "@werewolf/shared";
import { UsersRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getPhasePresentation } from "../game/phase-presentation";
import { roleLabels } from "../game/role-meta";
import { PublicPlayerRoster } from "../shared/PublicPlayerRoster";
import { buildPrivateRoleHints } from "../shared/player-intel";

/** 身份页的玩家列表与确认进度弹层，避免常驻内容占用一屏空间。 */
export function PlayerRosterSheet({
  lobby,
  open,
  onClose
}: {
  lobby: PlayerLobbyView;
  open: boolean;
  onClose: () => void;
}) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open]);

  if (!open) return null;

  const presentation = getPhasePresentation(lobby.phase, lobby.gameResult?.outcome, lobby.dayState);
  const { confirmed, total } = lobby.roleConfirmation;

  return (
    <div
      className="player-roster-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="player-roster-title"
        aria-modal="true"
        className="player-roster-sheet"
        ref={dialogRef}
        role="dialog"
      >
        <header className="player-roster-sheet-head">
          <div>
            <p className="eyebrow">
              当前 {lobby.players.length} 人 · 已确认 {confirmed} / {total}
            </p>
            <h2 id="player-roster-title">当前玩家</h2>
          </div>
          <button aria-label="关闭当前玩家" className="player-roster-close" onClick={onClose} ref={closeButtonRef} type="button">
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="player-roster-sheet-body">
          <PublicPlayerRoster
            players={lobby.players}
            selfId={lobby.selfId}
            phase={lobby.phase}
            layout={lobby.phase === "role-reveal" ? "grid" : "table"}
            phaseLabel={presentation.label}
            selfRoleLabel={lobby.privateRole ? roleLabels[lobby.privateRole.role] : undefined}
            roleHints={buildPrivateRoleHints(lobby)}
          />
        </div>
      </section>
    </div>
  );
}

export function PlayerRosterDialog({ lobby }: { lobby: PlayerLobbyView }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [lobby.phase]);

  const { confirmed, total } = lobby.roleConfirmation;

  return (
    <>
      <button
        aria-haspopup="dialog"
        className="player-roster-trigger"
        onClick={() => setOpen(true)}
        type="button"
      >
        <UsersRound size={18} aria-hidden="true" />
        <span>当前玩家</span>
        <small>
          已确认 {confirmed} / {total}
        </small>
      </button>
      <PlayerRosterSheet lobby={lobby} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
