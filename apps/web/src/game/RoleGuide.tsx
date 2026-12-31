import { BookOpen, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Role } from "@werewolf/shared";
import { RoleArtwork } from "./RoleArtwork";
import { roleGuides } from "./role-guide-data";
import { roleLabels } from "./role-meta";

export const roleGuideRoles = Object.keys(roleGuides) as Role[];

export function useRoleGuide(phase: string | null | undefined) {
  const [selectedRole, setSelectedRole] = useState<Role | null | undefined>(undefined);

  useEffect(() => {
    setSelectedRole(undefined);
  }, [phase]);

  useEffect(() => {
    const close = () => setSelectedRole(undefined);
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") close();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", close);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", close);
    };
  }, []);

  return {
    open: selectedRole !== undefined,
    selectedRole: selectedRole ?? null,
    openGuide: (role?: Role) => setSelectedRole(role ?? null),
    selectRole: (role: Role) => setSelectedRole(role),
    closeGuide: () => setSelectedRole(undefined)
  };
}

export function RoleGuideDrawer({
  open,
  selectedRole,
  onSelectRole,
  onClose
}: {
  open: boolean;
  selectedRole: Role | null;
  onSelectRole: (role: Role) => void;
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
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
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
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open]);

  if (!open) return null;

  const entry = selectedRole ? roleGuides[selectedRole] : null;
  const faction = entry?.category === "狼人" ? "狼人阵营" : "好人阵营";

  return (
    <div className="role-guide-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside
        aria-labelledby="role-guide-title"
        aria-modal="true"
        className="role-guide-drawer"
        ref={dialogRef}
        role="dialog"
      >
        <header className="role-guide-header">
          <div>
            <p className="eyebrow">项目角色图鉴</p>
            <h2 id="role-guide-title">角色说明</h2>
          </div>
          <button aria-label="关闭角色说明" className="role-guide-close" onClick={onClose} ref={closeButtonRef} type="button">
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="role-guide-content">
          <nav aria-label="项目角色列表" className="role-guide-list">
            {roleGuideRoles.map((role) => (
              <button
                aria-pressed={selectedRole === role}
                className={selectedRole === role ? "is-selected" : ""}
                key={role}
                onClick={() => onSelectRole(role)}
                type="button"
              >
                <span>{roleLabels[role]}</span>
                <small>{roleGuides[role].category}</small>
              </button>
            ))}
          </nav>

          {entry && selectedRole ? (
            <article aria-live="polite" className="role-guide-detail">
              <RoleArtwork alt={`${roleLabels[selectedRole]}角色图`} loading="lazy" plate role={selectedRole} />
              <p className="role-guide-faction">{faction} · {entry.category}</p>
              <h3>{roleLabels[selectedRole]}</h3>
              <section>
                <h4>能力</h4>
                <p>{entry.ability}</p>
              </section>
              <section>
                <h4>行动时机</h4>
                <p>{entry.timing}</p>
              </section>
              <section>
                <h4>规则要点</h4>
                <ul>
                  {entry.rules.map((rule) => <li key={rule}>{rule}</li>)}
                </ul>
              </section>
            </article>
          ) : (
            <div className="role-guide-empty">
              <BookOpen size={24} aria-hidden="true" />
              <strong>选择一个角色</strong>
              <p>查看本项目已实现角色的阵营、技能和行动时机。</p>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

export function RoleGuideButton({ onClick, label = "角色说明" }: { onClick: () => void; label?: string }) {
  return (
    <button className="role-guide-trigger" onClick={onClick} type="button">
      <BookOpen size={18} aria-hidden="true" />
      {label}
    </button>
  );
}
