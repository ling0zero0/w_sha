import type { FormEvent } from "react";
import { Check, CircleAlert } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { ChatMessage, ChatSendRequest, PrivateGuardAction, PrivateHunterAction, PrivateWitchAction, PrivateWolfAction, WolfVoteTarget } from "@werewolf/shared";
import { ChatTimeline } from "../shared/ChatTimeline";
import { GameIcon } from "../shared/GameIcon";

export function GuardActionPanel({
  action,
  paused,
  connected,
  onSubmit
}: {
  action: PrivateGuardAction;
  paused: boolean;
  connected: boolean;
  onSubmit: (target: string | null) => void;
}) {
  const [target, setTarget] = useState<string | null>(action.protectedPlayer?.id ?? null);

  useEffect(() => {
    setTarget(action.protectedPlayer?.id ?? null);
    void action.active;
  }, [action.protectedPlayer?.id, action.active]);

  return (
    <div className="night-role-panel guard-action-panel">
      <h2>
        <GameIcon name="checked-shield" />
        选择今晚守护的玩家
      </h2>
      <p>选择一名玩家进行守护。提交后本夜不可修改。</p>
      {action.submitted ? (
        <>
          <div className="role-confirmed">
            <Check size={18} aria-hidden="true" />
            {action.protectedPlayer ? `已守护 ${action.protectedPlayer.number} 号` : "守护目标已提交"}
          </div>
          <small className="confirmation-count">已提交，等待其他角色行动</small>
        </>
      ) : (
        <>
          <div className="night-targets">
            {action.candidates.map((candidate) => (
              <button
                className={target === candidate.id ? "is-selected" : ""}
                aria-pressed={target === candidate.id}
                type="button"
                key={candidate.id}
                aria-label={`${candidate.number} 号`}
                disabled={!connected || paused || !action.active}
                onClick={() => setTarget(candidate.id)}
              >
                <span>{candidate.number}</span>
              </button>
            ))}
          </div>
          <button
            className="confirm-role-button"
            type="button"
            disabled={!connected || paused || !action.active || !target}
            onClick={() => target && onSubmit(target)}
          >
            提交守护目标
          </button>
          <button className="night-secondary-button" type="button" disabled={!connected || paused || !action.active} onClick={() => onSubmit(null)}>
            今晚空守
          </button>
        </>
      )}
    </div>
  );
}

export function HunterActionPanel({
  action,
  connected,
  paused,
  onSubmit,
  roleLabel = "猎人技能"
}: {
  action: PrivateHunterAction;
  connected: boolean;
  paused: boolean;
  onSubmit: (target: string | null) => void;
  roleLabel?: string;
}) {
  const [target, setTarget] = useState<string | null>(action.shotPlayer?.id ?? null);

  useEffect(() => {
    setTarget(action.shotPlayer?.id ?? null);
    void action.active;
  }, [action.shotPlayer?.id, action.active]);

  return (
    <section className="hunter-action-panel" aria-label={roleLabel}>
      {action.submitted ? (
        <div className="hunter-action-result" role="status">
          <Check size={20} aria-hidden="true" />
          <div>
            <strong>技能已发送</strong>
            <small>
              {action.shotPlayer
                ? `开枪带走 ${action.shotPlayer.number} 号玩家，不可更改`
                : "已放弃开枪，本局不再开枪"}
            </small>
          </div>
        </div>
      ) : (
        <>
          <p className="hunter-action-hint">选择一名玩家带走，或放弃开枪。提交后不可修改。</p>
          <div className="hunter-targets">
            {action.candidates.map((candidate) => (
              <button
                className={target === candidate.id ? "is-selected" : ""}
                aria-pressed={target === candidate.id}
                type="button"
                key={candidate.id}
                aria-label={`${candidate.number} 号`}
                disabled={!connected || paused || !action.active}
                onClick={() => setTarget(candidate.id)}
              >
                <span>{candidate.number}</span>
              </button>
            ))}
          </div>
          <div className="hunter-action-buttons">
            <button className="shape-chamfer" type="button" disabled={!connected || paused || !action.active || !target} onClick={() => target && onSubmit(target)}>
              确认开枪
            </button>
            <button type="button" disabled={!connected || paused || !action.active} onClick={() => onSubmit(null)}>
              放弃开枪
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export function WitchActionPanel({
  action,
  disabled,
  onSubmit
}: {
  action: PrivateWitchAction;
  disabled: boolean;
  onSubmit: (choice: "none" | "save" | "poison", target?: string) => void;
}) {
  const [poisonTarget, setPoisonTarget] = useState<string | null>(null);

  if (action.submitted) {
    return (
      <div className="night-role-panel witch-action-panel">
        <h2>
          <GameIcon name="bubbling-flask" />
          女巫行动
        </h2>
        <div className="role-confirmed">
          <Check size={18} aria-hidden="true" />
          行动已提交
        </div>
        <small className="confirmation-count">等待其他角色行动</small>
      </div>
    );
  }

  return (
    <div className="night-role-panel witch-action-panel">
      <h2>
        <GameIcon name="bubbling-flask" />
        女巫行动
      </h2>
      <p>{action.attackedPlayer ? `今晚 ${action.attackedPlayer.number} 号 被狼人袭击。` : "今晚无人被狼人袭击。"}</p>
      <div className="witch-tools">
        <button className="shape-chamfer" type="button" disabled={disabled || !action.antidoteAvailable || !action.attackedPlayer} onClick={() => onSubmit("save")}>
          <GameIcon name="bubbling-flask" />
          使用解药
        </button>
        <button type="button" disabled={disabled} className="secondary-night-action" onClick={() => onSubmit("none")}>
          不使用药物
        </button>
      </div>
      {action.poisonAvailable ? (
        <div className="poison-choice">
          <span>
            <GameIcon name="poison-bottle" />
            或选择一名玩家使用毒药
          </span>
          <div className="night-targets">
            {action.poisonCandidates.map((candidate) => (
              <button
                aria-pressed={poisonTarget === candidate.id}
                className={poisonTarget === candidate.id ? "is-selected" : ""}
                type="button"
                key={candidate.id}
                aria-label={`${candidate.number} 号`}
                disabled={disabled}
                onClick={() => setPoisonTarget(candidate.id)}
              >
                <span>{candidate.number}</span>
              </button>
            ))}
          </div>
          <button
            className="confirm-role-button poison-submit"
            type="button"
            disabled={disabled || !poisonTarget}
            onClick={() => poisonTarget && onSubmit("poison", poisonTarget)}
          >
            确认使用毒药
          </button>
        </div>
      ) : null}
    </div>
  );
}

export type WolfRejectedAlertState = { seen: boolean; open: boolean };

export function syncWolfRejectedAlert(current: WolfRejectedAlertState, rejectedNow: boolean): WolfRejectedAlertState {
  if (current.seen === rejectedNow) return current;
  return { seen: rejectedNow, open: rejectedNow ? true : current.open };
}

function suggestionInfoFromMessage(
  message: PrivateWolfAction["messages"][number]
): { target: WolfVoteTarget; label: string } | null {
  const content = message.content;
  if (content.kind === "target-suggestion") return { target: content.target.id, label: `${content.target.number} 号` };
  if (content.kind === "quick" && content.code === "no-kill") return { target: "no-kill", label: "空刀" };
  return null;
}

function isTeammateMessage(message: PrivateWolfAction["messages"][number], selfId: string): boolean {
  return message.sender.kind !== "system" && message.sender.id !== selfId;
}

export function latestWolfSuggestionInfo(
  messages: PrivateWolfAction["messages"],
  selfId: string
): { target: WolfVoteTarget; label: string } | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]!;
    if (!isTeammateMessage(message, selfId)) continue;
    const info = suggestionInfoFromMessage(message);
    if (info) return info;
  }
  return null;
}

export function latestWolfSuggestion(messages: PrivateWolfAction["messages"], selfId: string): string | null {
  return latestWolfSuggestionInfo(messages, selfId)?.label ?? null;
}

export function teammateWolfRecommendations(messages: PrivateWolfAction["messages"], selfId: string): Set<WolfVoteTarget> {
  const latestBySender = new Map<string, WolfVoteTarget>();
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]!;
    if (message.sender.kind === "system" || message.sender.id === selfId) continue;
    if (latestBySender.has(message.sender.id)) continue;
    const info = suggestionInfoFromMessage(message);
    if (info) latestBySender.set(message.sender.id, info.target);
  }
  return new Set(latestBySender.values());
}

export function WolfActionPanel({
  action,
  selfId,
  connected,
  paused,
  onSend,
  onSelectTarget,
  onConfirm
}: {
  action: PrivateWolfAction;
  selfId: string;
  connected: boolean;
  paused: boolean;
  onSend: (payload: ChatSendRequest) => void;
  onSelectTarget: (target: WolfVoteTarget) => void;
  onConfirm: (confirmed: boolean) => void;
}) {
  const [message, setMessage] = useState("");
  const rejectedTitleId = useId();
  const rejectedDescriptionId = useId();
  const actionsDisabled = !connected || paused;
  const chatDisabled = actionsDisabled || !action.chatEnabled;
  const suggestionInfo = latestWolfSuggestionInfo(action.messages, selfId);
  const teammateRecommendations = teammateWolfRecommendations(action.messages, selfId);
  const rejectedNow = Boolean(action.rejected);
  const [rejectedAlert, setRejectedAlert] = useState<WolfRejectedAlertState>({ seen: rejectedNow, open: rejectedNow });
  // 提示框一旦弹出就保持到玩家手动关闭；之后其他狼人改选清空 rejected 也不自动收起。
  const synchronizedAlert = syncWolfRejectedAlert(rejectedAlert, rejectedNow);
  if (synchronizedAlert !== rejectedAlert) setRejectedAlert(synchronizedAlert);
  const rejectedOpen = synchronizedAlert.open;


  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (chatDisabled || !text) return;
    onSend({ channel: "wolf-private", content: { kind: "text", text } });
    setMessage("");
  }

  return (
    <section className="wolf-action-panel" aria-label="狼人夜间行动">
      {action.confirmed ? (
        <div className="wolf-lock-flash" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      ) : null}
      <header className="wolf-action-header">
        <span>
          <GameIcon name="wolf-head" />
          狼人夜间行动
        </span>
        {action.confirmed && !action.locked ? (
          <small className="wolf-confirm-badge" role="status" aria-live="polite">
            <i aria-hidden="true" />
            等待其他狼人确认
          </small>
        ) : paused || !action.chatEnabled ? (
          <small>{paused ? "阶段已暂停" : "本夜聊天已关闭"}</small>
        ) : null}
      </header>

      <div className="wolf-target-section">
        <h2>
          <GameIcon name="werewolf" />
          今晚目标
        </h2>
        <p>选择目标或空刀，所有狼人确认一致后生效。</p>
        {action.rejected ? (
          <p className="night-revote-alert" role="alert">
            选择已清空，请重新协商并确认目标。
          </p>
        ) : null}
        <div className="night-targets">
          {action.candidates.map((candidate) => {
            const recommended = teammateRecommendations.has(candidate.id);
            return (
              <button
                aria-pressed={action.target === candidate.id}
                className={[action.target === candidate.id ? "is-selected" : "", recommended ? "is-recommended" : ""]
                  .filter(Boolean)
                  .join(" ")}
                type="button"
                key={candidate.id}
                aria-label={`${candidate.number} 号`}
                disabled={action.locked || actionsDisabled}
                onClick={() => onSelectTarget(candidate.id)}
              >
                {recommended ? <small className="target-recommendation">队友推荐</small> : null}
                <span>{candidate.number}</span>
              </button>
            );
          })}
          <button
            aria-pressed={action.target === "no-kill"}
            className={[
              action.target === "no-kill" ? "is-selected" : "",
              teammateRecommendations.has("no-kill") ? "is-recommended" : ""
            ]
              .filter(Boolean)
              .join(" ")}
            type="button"
            disabled={action.locked || actionsDisabled}
            onClick={() => onSelectTarget("no-kill")}
          >
            {teammateRecommendations.has("no-kill") ? <small className="target-recommendation">队友推荐</small> : null}
            空刀
          </button>
        </div>
        {action.locked ? (
          <div className="role-confirmed">
            <Check size={18} aria-hidden="true" />
            狼人行动已锁定
          </div>
        ) : (
          <button
            className="confirm-role-button"
            type="button"
            disabled={action.target === null || actionsDisabled}
            onClick={() => onConfirm(!action.confirmed)}
          >
            {action.confirmed ? "取消确认并修改" : "确认本次选择"}
          </button>
        )}
      </div>

      <div className="wolf-chat-section" aria-label="狼人私密协作">
        <div className="wolf-suggestion-bar" role="status" aria-live="polite">
          <span>当前建议</span>
          <strong>{suggestionInfo?.label ?? "等待队友提议"}</strong>
        </div>
        <ChatTimeline
          messages={action.messages}
          emptyText="还没有消息，选择目标或等待队友建议。"
          className="wolf-messages"
          renderMessageActions={(message: ChatMessage) => {
            if (!isTeammateMessage(message, selfId)) return null;
            const isSuggestion =
              message.content.kind === "target-suggestion" ||
              (message.content.kind === "quick" && message.content.code === "no-kill");
            if (!isSuggestion) return null;
            return (
              <div className="chat-suggestion-actions" aria-label="针对建议表态">
                <button
                  type="button"
                  disabled={chatDisabled}
                  onClick={() => onSend({ channel: "wolf-private", content: { kind: "quick", code: "agree" } })}
                >
                  支持
                </button>
                <button
                  type="button"
                  disabled={chatDisabled}
                  onClick={() => onSend({ channel: "wolf-private", content: { kind: "quick", code: "disagree" } })}
                >
                  反对
                </button>
              </div>
            );
          }}
        />
        <form className="wolf-chat-form" onSubmit={submit}>
          <input
            value={message}
            maxLength={80}
            disabled={chatDisabled}
            placeholder="输入狼人私密消息"
            aria-label="狼人私密消息"
            onChange={(event) => setMessage(event.target.value)}
          />
          <button type="submit" disabled={chatDisabled || !message.trim()}>
            发送
          </button>
        </form>
      </div>

      {rejectedOpen ? (
        <div className="wolf-reject-backdrop" role="presentation">
          <div
            className="wolf-reject-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={rejectedTitleId}
            aria-describedby={rejectedDescriptionId}
          >
            <CircleAlert className="wolf-reject-icon" size={30} aria-hidden="true" />
            <h3 id={rejectedTitleId}>狼人意见不一致</h3>
            <p id={rejectedDescriptionId}>已清空本次选择，请和队友重新商量，全部狼人选择一致后再确认。</p>
            <button type="button" autoFocus onClick={() => setRejectedAlert((current) => ({ ...current, open: false }))}>
              关闭并重新选择
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
