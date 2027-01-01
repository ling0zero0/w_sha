import { Play, ShieldCheck, Skull, Sparkles, Users, X } from "lucide-react";
import type { NormalizedRoleConfiguration, RoleConfiguration, StartReadiness, StartReadinessIssue, WinCondition } from "@werewolf/shared";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MIN_RECOMMENDED_PLAYER_COUNT, normalizeTargetPlayerCount, QUICK_START_TARGET_OPTIONS, recommendedRoleConfiguration } from "./quick-start";
import { TargetCountSelect } from "./TargetCountSelect";
import "./quick-start.css";

const roleFields: Array<{ key: keyof RoleConfiguration; label: string; max?: number }> = [
  { key: "wolf", label: "狼人" },
  { key: "wolfKing", label: "狼王", max: 1 },
  { key: "whiteWolfKing", label: "白狼王", max: 1 },
  { key: "villager", label: "村民" },
  { key: "seer", label: "预言家", max: 1 },
  { key: "witch", label: "女巫", max: 1 },
  { key: "guard", label: "守卫", max: 1 },
  { key: "hunter", label: "猎人", max: 1 },
  { key: "idiot", label: "白痴", max: 1 },
  { key: "gravekeeper", label: "守墓人", max: 1 },
  { key: "knight", label: "骑士", max: 1 }
];

function normalizeConfiguration(configuration: RoleConfiguration): NormalizedRoleConfiguration {
  return {
    wolf: configuration.wolf,
    ...(configuration.wolfKing === undefined ? {} : { wolfKing: configuration.wolfKing }),
    ...(configuration.whiteWolfKing === undefined ? {} : { whiteWolfKing: configuration.whiteWolfKing }),
    villager: configuration.villager,
    seer: configuration.seer,
    witch: configuration.witch,
    guard: configuration.guard ?? 0,
    hunter: configuration.hunter ?? 0,
    idiot: configuration.idiot ?? 0,
    gravekeeper: configuration.gravekeeper ?? 0,
    ...(configuration.knight === undefined ? {} : { knight: configuration.knight }),
    ...(configuration.winCondition === undefined ? {} : { winCondition: configuration.winCondition })
  };
}

export function readinessIssueGuidance(issue: StartReadinessIssue, readiness: Pick<StartReadiness, "participantCount" | "configuredRoleCount">): string {
  switch (issue.code) {
    case "WOLF_REQUIRED":
      return "至少需要 1 名狼人";
    case "VILLAGER_REQUIRED":
      return "至少需要 1 名村民";
    case "GOD_REQUIRED":
      return "至少需要 1 名神职";
    case "ROLE_TOTAL_MISMATCH":
      return `人数不一致：身份总数 ${readiness.configuredRoleCount}，参赛人数 ${readiness.participantCount}`;
    default:
      return issue.message;
  }
}

export function RoleConfigurationPanel({
  configuration,
  readiness,
  connected,
  targetPlayerCount,
  onTargetPlayerCountChange,
  onChange,
  onStart
}: {
  configuration: RoleConfiguration;
  readiness: StartReadiness;
  connected: boolean;
  targetPlayerCount: number;
  onTargetPlayerCountChange: (targetPlayerCount: number) => void;
  onChange: (configuration: RoleConfiguration) => void;
  onStart: () => void;
}) {
  const [draft, setDraft] = useState(() => normalizeConfiguration(configuration));
  const [issuesOpen, setIssuesOpen] = useState(false);
  const winCondition: WinCondition = configuration.winCondition ?? "slaughter-side";
  const showIssues = issuesOpen && readiness.issues.length > 0;

  useEffect(() => {
    setDraft(normalizeConfiguration(configuration));
  }, [configuration]);

  useEffect(() => {
    if (!showIssues) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIssuesOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [showIssues]);

  const targetOptions = [...new Set([...QUICK_START_TARGET_OPTIONS, targetPlayerCount, readiness.participantCount])]
    .filter((value) => value >= MIN_RECOMMENDED_PLAYER_COUNT)
    .sort((left, right) => left - right);

  function applyRecommended(targetCount: number) {
    const target = normalizeTargetPlayerCount(targetCount);
    const recommended = recommendedRoleConfiguration(target);
    const nextConfiguration = winCondition === "slaughter-side" ? recommended : { ...recommended, winCondition };
    onTargetPlayerCountChange(target);
    setDraft(nextConfiguration);
    onChange(nextConfiguration);
  }

  function applyWinCondition(nextWinCondition: WinCondition) {
    const nextConfiguration = { ...draft, winCondition: nextWinCondition };
    setDraft(nextConfiguration);
    onChange(nextConfiguration);
  }

  return (
    <section id="game-setup" className="role-configuration" aria-labelledby="role-configuration-title" tabIndex={-1}>
      <div className="role-configuration-heading">
        <div>
          <div className="section-title">
            <span className="section-icon">
              <ShieldCheck size={19} aria-hidden="true" />
            </span>
            <div>
              <h2 id="role-configuration-title">身份配置</h2>
            </div>
          </div>
        </div>
        <button
          type="button"
          className={readiness.ready ? "readiness-ready" : "readiness-blocked"}
          data-testid="start-readiness"
          disabled={readiness.ready || !connected}
          onClick={() => setIssuesOpen(true)}
        >
          {readiness.ready ? "可开局" : "待调整"}
        </button>
      </div>

      <div className="quick-start-primary">
        <div>
          <strong>
            <Sparkles size={15} aria-hidden="true" /> 一键推荐配置
          </strong>
        </div>
        <div className="quick-start-primary-controls">
          <div className="quick-start-target">
            <TargetCountSelect
              testId="quick-start-target"
              ariaLabel="快速开局目标人数"
              value={targetPlayerCount}
              options={targetOptions}
              disabled={!connected}
              onChange={(nextValue) => onTargetPlayerCountChange(normalizeTargetPlayerCount(nextValue))}
            />
          </div>
          <button
            className="icon-command quick-start-apply"
            type="button"
            data-testid="apply-recommended"
            aria-label={`应用 ${targetPlayerCount} 人目标推荐身份`}
            disabled={!connected}
            onClick={() => applyRecommended(targetPlayerCount)}
          >
            应用推荐身份
          </button>
        </div>
      </div>

      <div className="role-fields-block">
        <div className="role-fields">
          {roleFields.map((field) => (
            <label key={field.key}>
              <span>{field.label}</span>
              <input
                aria-label={`${field.label}数量`}
                type="number"
                min={0}
                max={field.max}
                step={1}
                value={draft[field.key] ?? 0}
                disabled={!connected}
                onChange={(event) => {
                  const value = Math.max(0, Math.trunc(Number(event.target.value) || 0));
                  const nextConfiguration = {
                    ...draft,
                    [field.key]: field.max === undefined ? value : Math.min(field.max, value)
                  };
                  setDraft(nextConfiguration);
                  onChange(nextConfiguration);
                }}
              />
            </label>
          ))}
        </div>
      </div>

      <div className="win-condition-block">
        <div className="role-fields-label">
          <strong>胜利条件</strong>
          <small>决定狼人何时获胜；好人始终以放逐全部狼人获胜。</small>
        </div>
        <div className="win-condition-options" role="radiogroup" aria-label="胜利条件">
          <label className="win-condition-option">
            <input
              type="radio"
              className="sr-only"
              name="win-condition"
              value="slaughter-side"
              data-testid="win-condition-side"
              checked={winCondition === "slaughter-side"}
              disabled={!connected}
              onChange={() => applyWinCondition("slaughter-side")}
            />
            <span className="win-condition-icon" aria-hidden="true">
              <Users size={18} />
            </span>
            <span>
              <strong>屠边</strong>
              <small>杀光全部村民或全部神职</small>
            </span>
          </label>
          <label className="win-condition-option">
            <input
              type="radio"
              className="sr-only"
              name="win-condition"
              value="slaughter-city"
              data-testid="win-condition-city"
              checked={winCondition === "slaughter-city"}
              disabled={!connected}
              onChange={() => applyWinCondition("slaughter-city")}
            />
            <span className="win-condition-icon" aria-hidden="true">
              <Skull size={18} />
            </span>
            <span>
              <strong>屠城</strong>
              <small>杀光全部好人（村民与神职）</small>
            </span>
          </label>
        </div>
      </div>

      <button
        className={`start-game-button${readiness.ready ? "" : " is-blocked"}`}
        type="button"
        disabled={!connected}
        onClick={() => {
          if (!readiness.ready) {
            setIssuesOpen(true);
            return;
          }
          if (window.confirm("开始后将锁定名单并随机分配身份，确定开始吗？")) onStart();
        }}
      >
        <Play size={17} aria-hidden="true" />
        开始游戏
      </button>
      {showIssues && (() => {
        const modal = (
        <div className="readiness-modal-backdrop" role="presentation" onClick={() => setIssuesOpen(false)}>
          <div
            className="readiness-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="readiness-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="readiness-modal-head">
              <h3 id="readiness-modal-title">入夜之前</h3>
              <button type="button" className="readiness-modal-close" aria-label="关闭" onClick={() => setIssuesOpen(false)}>
                <X size={16} aria-hidden="true" />
              </button>
            </header>
            <ul className="readiness-modal-list" aria-label="开局阻塞原因">
              {readiness.issues.map((issue) => (
                <li key={issue.code}>{readinessIssueGuidance(issue, readiness)}</li>
              ))}
            </ul>
            <button type="button" className="readiness-modal-confirm" onClick={() => setIssuesOpen(false)}>
              返回配置
            </button>
          </div>
        </div>
        );
        return typeof document === "undefined" ? modal : createPortal(modal, document.body);
      })()}
    </section>
  );
}
