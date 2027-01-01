import type { AiBotProfileView, HostAddBotRequest, LobbyPlayer } from "@werewolf/shared";
import { Bot, ChevronDown, ExternalLink, Plus, X } from "lucide-react";
import { type CSSProperties, type FormEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createAiAdminClient } from "../ai/ai-client";
import { RoundedSelect } from "../shared/RoundedSelect";
import { activePlayerCount, nextBotNickname } from "./quick-start";
import "./quick-start.css";

export { nextBotNickname };

type BotChoice = "deterministic" | string;

function computeCardPlacement(trigger: HTMLButtonElement | null) {
  if (!trigger) return null;
  const rect = trigger.getBoundingClientRect();
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const width = Math.min(420, viewportWidth - 24);
  const left = Math.min(Math.max(12, rect.left), Math.max(12, viewportWidth - width - 12));
  const below = rect.bottom + 8 + 260 <= viewportHeight;
  const offset = below ? rect.bottom + 8 : viewportHeight - rect.top + 8;
  return { left, width, below, offset };
}

export function HostBotControls({
  players,
  connected,
  targetPlayerCount,
  onAddBot,
  onFillBots
}: {
  players: LobbyPlayer[];
  connected: boolean;
  targetPlayerCount: number;
  onAddBot: (request: HostAddBotRequest) => void;
  onFillBots: (targetPlayerCount: number) => void;
}) {
  const [nickname, setNickname] = useState(() => nextBotNickname(players));
  const [choice, setChoice] = useState<BotChoice>("deterministic");
  const [profiles, setProfiles] = useState<AiBotProfileView[]>([]);
  const [profileError, setProfileError] = useState("");
  const [open, setOpen] = useState(false);
  const [cardPlacement, setCardPlacement] = useState<{
    left: number;
    width: number;
    below: boolean;
    offset: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const seatedCount = activePlayerCount(players);
  const shortfall = Math.max(0, targetPlayerCount - seatedCount);
  const canFill = connected && shortfall > 0;
  const atTarget = connected && shortfall === 0 && seatedCount === targetPlayerCount;

  useEffect(() => {
    const controller = new AbortController();
    const client = createAiAdminClient();
    void client
      .getOverview(controller.signal)
      .then((configuration) => {
        const enabledModels = new Set(configuration.models.filter((model) => model.enabled).map((model) => model.id));
        const enabledProviders = new Set(configuration.providers.filter((provider) => provider.enabled).map((provider) => provider.id));
        const usableModels = new Set(configuration.models.filter((model) => model.enabled && enabledProviders.has(model.providerId)).map((model) => model.id));
        setProfiles(
          configuration.botProfiles.filter(
            (profile) => profile.enabled && enabledModels.has(profile.modelProfileId) && usableModels.has(profile.modelProfileId)
          )
        );
        setProfileError("");
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setProfileError(error instanceof Error ? error.message : "无法加载 AI 机器人档案");
      });
    return () => controller.abort();
  }, []);

  function fillToTarget() {
    if (!canFill) return;
    onFillBots(targetPlayerCount);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedNickname = nickname.trim();
    if (!trimmedNickname || !connected) return;

    const request: HostAddBotRequest =
      choice === "deterministic"
        ? { nickname: trimmedNickname, botKind: "deterministic" }
        : { nickname: trimmedNickname, botKind: "llm", botProfileId: choice };
    onAddBot(request);
    setNickname(nextBotNickname([...players, { nickname: trimmedNickname }]));
    closeCard();
  }

  function changeChoice(next: string) {
    setChoice(next);
    if (next === "deterministic") return;
    const profile = profiles.find((candidate) => candidate.id === next);
    if (profile) setNickname(profile.defaultNickname);
  }

  function openCard() {
    const placement = computeCardPlacement(triggerRef.current);
    if (placement) setCardPlacement(placement);
    setOpen(true);
  }

  function closeCard() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    function close() {
      setOpen(false);
      triggerRef.current?.focus();
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    function handleViewportChange() {
      const placement = computeCardPlacement(triggerRef.current);
      if (placement) setCardPlacement(placement);
    }
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    cardRef.current?.querySelector<HTMLElement>("#bot-nickname")?.focus();
  }, [open]);

  const cardStyle: CSSProperties | undefined = cardPlacement
    ? cardPlacement.below
      ? { left: cardPlacement.left, top: cardPlacement.offset, width: cardPlacement.width }
      : { left: cardPlacement.left, bottom: cardPlacement.offset, width: cardPlacement.width }
    : undefined;

  return (
    <>
      <section className="bot-quick-fill" aria-label="快速补位">
        <div className="bot-quick-fill-header">
          <strong className="bot-quick-fill-title">
            <Bot size={16} aria-hidden="true" />
            规则机器人补位
          </strong>
          <small className="bot-quick-fill-summary">
            目标 {targetPlayerCount} 人 · 已入座 {seatedCount} 人
          </small>
        </div>
        <div className="bot-quick-fill-actions">
          <button className="icon-command" type="button" data-testid="quick-fill-bots" aria-label="一键补规则机器人" disabled={!canFill} onClick={fillToTarget}>
            <Plus size={17} aria-hidden="true" />
            {shortfall === 0 ? "已满员" : `一键补 ${shortfall} 个规则机器人`}
          </button>
          <button
            ref={triggerRef}
            type="button"
            className="bot-add-trigger"
            data-testid="bot-add-trigger"
            aria-expanded={open}
            aria-controls={open ? "bot-add-card" : undefined}
            onClick={open ? closeCard : openCard}
          >
            <Bot size={16} aria-hidden="true" />
            手动添加机器人
            <ChevronDown size={16} aria-hidden="true" className="bot-add-trigger-chevron" />
          </button>
        </div>
        <p
          className={atTarget ? "bot-quick-fill-status sr-only" : "bot-quick-fill-status"}
          role="status"
          aria-live="polite"
          data-testid="quick-fill-status"
        >
          {!connected
            ? "连接已断开，恢复后可补位。"
            : shortfall === 0
              ? seatedCount > targetPlayerCount
                ? "席位已超过目标人数。"
                : "席位已满足目标人数。"
              : `将一次补入 ${shortfall} 个规则机器人（不调用 AI）。`}
        </p>
      </section>
      {open
        ? (() => {
            const card = (
              <>
                <button type="button" className="bot-add-overlay" aria-label="关闭添加机器人" onClick={closeCard} />
                <div
                  ref={cardRef}
                  id="bot-add-card"
                  className="bot-add-card"
                  role="dialog"
                  aria-modal="false"
                  aria-labelledby="bot-add-card-title"
                  style={cardStyle}
                >
                  <div className="bot-add-card-header">
                    <strong id="bot-add-card-title">手动添加机器人</strong>
                    <button type="button" className="bot-add-card-close" aria-label="关闭添加机器人" onClick={closeCard}>
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <form className="bot-add-form" onSubmit={submit}>
                    <label htmlFor="bot-profile-choice">
                      <Bot size={16} aria-hidden="true" />
                      机器人类型
                    </label>
                    <RoundedSelect
                      id="bot-profile-choice"
                      value={choice}
                      options={[
                        { value: "deterministic", label: "确定性机器人（离线可用）" },
                        ...profiles.map((profile) => ({ value: profile.id, label: profile.name }))
                      ]}
                      disabled={!connected}
                      onChange={changeChoice}
                    />
                    <label htmlFor="bot-nickname">机器人昵称</label>
                    <div className="bot-nickname-row">
                      <input
                        id="bot-nickname"
                        name="botNickname"
                        maxLength={12}
                        autoComplete="off"
                        value={nickname}
                        disabled={!connected}
                        onChange={(event) => setNickname(event.target.value)}
                      />
                      <button type="submit" disabled={!connected || !nickname.trim()}>
                        <Plus size={17} aria-hidden="true" />
                        添加
                      </button>
                    </div>
                    <div className="bot-profile-help">
                      <p>
                        {profileError ||
                          (profiles.length === 0 ? "暂无可用 AI 档案；确定性机器人仍可正常使用。" : `已加载 ${profiles.length} 个可用 AI 档案。`)}
                      </p>
                      <a className="bot-manage-button" href="/ai">
                        <ExternalLink size={15} aria-hidden="true" />
                        管理 AI 档案
                      </a>
                    </div>
                  </form>
                </div>
              </>
            );
            return typeof document === "undefined" ? card : createPortal(card, document.body);
          })()
        : null}
    </>
  );
}
