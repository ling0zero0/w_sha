import { Send } from "lucide-react";
import type { ChatSendRequest, DaySkillRequest, PlayerLobbyView, PublicGameState } from "@werewolf/shared";
import { type FormEvent, useState } from "react";
import { RoleGuideButton, RoleGuideDrawer, useRoleGuide } from "../game/RoleGuide";
import { getPhasePresentation, phaseIconSrc } from "../game/phase-presentation";
import { Brand, PhaseClockDisplay } from "../shared/AppChrome";
import { ChatTimeline } from "../shared/ChatTimeline";
import { PublicPlayerRoster } from "../shared/PublicPlayerRoster";
import { HunterActionPanel } from "./NightActionPanels";
import { StageEffect } from "../shared/StageEffect";
import { PlayerStatusBanner } from "./PlayerStatusBanner";
import { roleLabels } from "../game/role-meta";
import { buildPrivateRoleHints } from "../shared/player-intel";

export function ConnectionBadge({ connected }: { connected: boolean }) {
  return (
    <span className={`connection-pill ${connected ? "status-connected" : "status-disconnected"}`}>
      <span />
      {connected ? "已连接" : "连接中断"}
    </span>
  );
}

export function DayFlowScreen({
  lobby,
  game,
  connected,
  onFinishSpeaking,
  onSendChat,
  onSelectVote,
  onConfirmVote,
  onHunterShoot,
  onDaySkill
}: {
  lobby: PlayerLobbyView;
  game: PublicGameState | null;
  connected: boolean;
  onFinishSpeaking: () => void;
  onSendChat: (payload: ChatSendRequest) => void;
  onSelectVote: (target: string | "abstain" | null) => void;
  onConfirmVote: (confirmed: boolean) => void;
  onHunterShoot: (target: string | null) => void;
  onDaySkill: (payload: DaySkillRequest) => void;
}) {
  const day = lobby.dayState;
  const self = lobby.players.find((player) => player.id === lobby.selfId);
  const isCurrentSpeaker = day?.currentSpeaker?.id === lobby.selfId;
  const alive = day?.alivePlayerIds.includes(lobby.selfId) ?? false;
  const deadObserver = Boolean(self && !self.alive);
  const revealedIdiot = lobby.revealedIdiotId ? lobby.players.find((player) => player.id === lobby.revealedIdiotId) : null;
  const hunterAction = lobby.hunterAction;
  const hunterActionActive = hunterAction?.active ?? false;
  const roleGuide = useRoleGuide(lobby.phase);
  const [message, setMessage] = useState("");
  const [voteHistoryOpen, setVoteHistoryOpen] = useState(false);
  const paused = game?.clock.status === "paused";
  const actionsDisabled = !connected || paused;
  const showHunterAction = Boolean(hunterAction && (hunterActionActive || hunterAction.submitted));
  const daySkill = lobby.daySkillAction;
  const presentation = getPhasePresentation(lobby.phase, lobby.gameResult?.outcome, day);
  const speakerIndex = day && day.currentSpeaker ? day.speechOrder.findIndex((player) => player.id === day.currentSpeaker?.id) : -1;
  const speaking = (lobby.phase === "last-words" || lobby.phase === "day-speech") && !deadObserver;
  const voting = lobby.phase === "day-vote" && !deadObserver;
  const doneSpeakerIds = day && speakerIndex > 0 ? day.speechOrder.slice(0, speakerIndex).map((player) => player.id) : [];
  const roleHints = buildPrivateRoleHints(lobby);
  const confirmedVotes = day?.voteProgress?.confirmed ?? 0;
  const totalVotes = day?.voteProgress?.total ?? 0;

  function chatStatus() {
    if (lobby.phase === "last-words") return "仅当前遗言者可发送";
    if (lobby.chatMode === "open") return "自由讨论";
    if (isCurrentSpeaker) return "轮到你发言";
    return day?.currentSpeaker ? `等待${day.currentSpeaker.number} 号发言` : "等待发言";
  }

  function submitChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (actionsDisabled || !text || !lobby.publicChat.canSend) return;
    onSendChat({ channel: "day-public", content: { kind: "text", text } });
    setMessage("");
  }

  const taskEyebrow = deadObserver
    ? "你已经死亡"
    : showHunterAction
    ? lobby.privateRole?.role === "wolf-king"
      ? "狼王技能"
      : "猎人技能"
    : lobby.phase === "dawn"
      ? "天亮公布"
      : lobby.phase === "exile-result"
        ? "投票结果"
        : speaking
          ? isCurrentSpeaker
            ? "轮到你发言"
            : "等待发言"
          : voting
            ? "放逐投票"
            : presentation.label;

  return (
    <main className="player-shell day-shell">
      {lobby.phase === "dawn" ? <StageEffect kind="dawn" variant="player" /> : null}
      {lobby.phase === "day-vote" ? <StageEffect kind="vote-start" variant="player" /> : null}
      {lobby.phase === "exile-result" ? (
        <StageEffect
          key={`exile-${day?.dayNumber ?? 1}-${day?.voteResult?.exiledPlayer?.id ?? "tie"}`}
          kind="exile"
          variant="player"
          hasExile={Boolean(day?.voteResult?.exiledPlayer)}
        />
      ) : null}
      <div className="player-topbar">
        <header className="player-header">
          <Brand />
          <span className="player-header-actions">
            <RoleGuideButton onClick={() => roleGuide.openGuide(lobby.privateRole?.role)} />
            <ConnectionBadge connected={connected} />
          </span>
        </header>
        <div className="player-status-strip">
          <div className="player-status-phase">
            <strong>{taskEyebrow}</strong>
          </div>
          {game && lobby.phase !== "exile-result" ? (
            <div className="day-clock">
              <PhaseClockDisplay clock={game.clock} variant="player" showProgress vibrateOnUrgent heartbeatOnUrgent={speaking} />
            </div>
          ) : null}
        </div>
      </div>

      <section className="mobile-state day-flow">
        <PlayerStatusBanner connected={connected} paused={paused} />

        <PublicPlayerRoster
          players={lobby.players}
          selfId={lobby.selfId}
          phase={lobby.phase}
          layout="table"
          phaseLabel={presentation.label}
          currentSpeakerId={day?.currentSpeaker?.id ?? null}
          doneIds={doneSpeakerIds}
          selfRoleLabel={lobby.privateRole ? roleLabels[lobby.privateRole.role] : undefined}
          roleHints={roleHints}
        >
          <div className="player-table-day-head">
            <span
              className="player-table-day-icon"
              aria-hidden="true"
              style={{ ["--icon-url" as string]: `url("${phaseIconSrc(lobby.phase)}")` }}
            />
            <strong>{deadObserver && !day?.dayNumber ? presentation.label : day?.dayNumber ? `第 ${day.dayNumber} 天` : presentation.label}</strong>
            {self ? (
              <small>{self.number} 号</small>
            ) : null}
          </div>

        {speaking ? (
          isCurrentSpeaker ? (
            <button
              className="confirm-role-button player-primary-action"
              type="button"
              disabled={actionsDisabled}
              onClick={onFinishSpeaking}
            >
              结束我的发言
            </button>
          ) : null
        ) : (
        <section className="player-task-panel" data-testid="player-task-panel" aria-label="当前任务">
          {deadObserver ? (
            <div className="player-task-card">
              <h1>{presentation.label}</h1>
              <p className="player-task-hint">{presentation.narration}</p>
              <p className="player-task-hint">你已死亡，只能查看公开流程，不能聊天、投票或执行角色技能。</p>
            </div>
          ) : showHunterAction && hunterAction ? (
            <div className="player-task-card">
              <h1>选择是否开枪</h1>
              <HunterActionPanel
                action={hunterAction}
                connected={connected}
                paused={paused}
                roleLabel={lobby.privateRole?.role === "wolf-king" ? "狼王技能" : "猎人技能"}
                onSubmit={onHunterShoot}
              />
            </div>
          ) : daySkill?.active ? (
            <div className="player-task-card">
              <h1>{daySkill.kind === "self-explode" ? "白狼王自爆" : "骑士决斗"}</h1>
              <p className="player-task-hint">
                {daySkill.kind === "self-explode" ? "选择一名其他存活玩家带走，立即结束白天并进入下一夜。" : "选择一名其他存活玩家进行决斗。目标为狼人时目标死亡，目标为好人时你死亡。"}
              </p>
              <div className="day-vote-options">
                {daySkill.targetCandidates.map((candidate) => (
                  <button key={candidate.id} type="button" disabled={actionsDisabled} onClick={() => onDaySkill({ kind: daySkill.kind!, target: candidate.id })}>
                    <span>{candidate.number}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : lobby.phase === "dawn" ? (
            <div className="player-task-card">
              <h1>天亮了</h1>
              <p className="player-task-lead">
                {lobby.dawnResult?.deaths.length
                  ? lobby.dawnResult.deaths.map((player) => `${player.number} 号 · ${player.nickname}`).join("、")
                  : "昨夜平安"}
              </p>
              {!lobby.dawnResult?.deaths.length ? <p className="player-task-hint">昨夜没有玩家死亡。</p> : null}
            </div>
          ) : voting ? (
            <div className="player-task-card player-vote-card">
              {alive && lobby.dayVote?.eligible ? (
                <>
                  {lobby.dayVote.confirmed ? (
                    <div className="player-submitted-state" role="status">
                      已提交，等待其他玩家（{confirmedVotes} / {totalVotes}）
                    </div>
                  ) : null}
                  <div className="day-vote-options">
                    {lobby.dayVote.candidates.map((candidate) => (
                      <button
                        aria-pressed={lobby.dayVote?.target === candidate.id}
                        className={lobby.dayVote?.target === candidate.id ? "is-selected" : ""}
                        type="button"
                        key={candidate.id}
                        disabled={lobby.dayVote?.confirmed || actionsDisabled}
                        onClick={() => onSelectVote(candidate.id)}
                      >
                        <span>{candidate.number}</span>
                      </button>
                    ))}
                    <button
                      aria-pressed={lobby.dayVote.target === "abstain"}
                      className={lobby.dayVote.target === "abstain" ? "is-selected" : ""}
                      type="button"
                      disabled={lobby.dayVote.confirmed || actionsDisabled}
                      onClick={() => onSelectVote("abstain")}
                    >
                      弃票
                    </button>
                  </div>
                  <button
                    className="confirm-role-button player-primary-action"
                    type="button"
                    disabled={actionsDisabled || lobby.dayVote.target === null}
                    onClick={() => onConfirmVote(!lobby.dayVote?.confirmed)}
                  >
                    {lobby.dayVote.confirmed ? "取消确认并修改" : "确认投票"}
                  </button>
                  <small className="confirmation-count">
                    已确认 {confirmedVotes} / {totalVotes}
                  </small>
                </>
              ) : (
                <>
                  <h1>等待投票结果</h1>
                  <div className="day-ineligible-notice">
                    {lobby.revealedIdiotId === lobby.selfId ? "你的白痴身份已揭示，本局失去投票权" : "你已死亡，等待存活玩家投票"}
                  </div>
                </>
              )}
            </div>
          ) : lobby.phase === "exile-result" ? (
            <div className="player-task-card player-result-card">
              <h1>{day?.voteResult?.exiledPlayer ? `${day.voteResult.exiledPlayer.number} 号被放逐` : "平票，无人放逐"}</h1>
              <p className="player-task-hint">{day?.voteResult?.exiledPlayer ? "投票结果已公布，请查看完整票型并等待下一步提示。" : "本轮无人死亡，请查看完整票型并等待下一步提示。"}</p>
              {day?.voteResult ? (
                <>
                  <div className="ballot-result" aria-label="完整投票明细">
                    {day.voteResult.ballots.map((ballot) => (
                      <div key={ballot.voter.id}>
                        <strong>
                          {ballot.voter.number} 号 {ballot.voter.nickname}
                        </strong>
                        <span>投给</span>
                        <b>{ballot.target ? `${ballot.target.number} 号 ${ballot.target.nickname}` : "弃票"}</b>
                      </div>
                    ))}
                  </div>
                  <button className="player-secondary-action vote-history-button" type="button" onClick={() => setVoteHistoryOpen((open) => !open)} aria-expanded={voteHistoryOpen}>
                    {voteHistoryOpen ? "收起每日票型" : "查看每日票型"}
                  </button>
                  {voteHistoryOpen ? (
                    <div className="player-vote-history" aria-label="已公开的每日票型">
                      {day.voteHistory && day.voteHistory.length > 0 ? day.voteHistory.map((record) => (
                        <section key={record.dayNumber}>
                          <h2>第 {record.dayNumber} 天 · 放逐票型</h2>
                          {record.ballots.map((ballot) => (
                            <div key={ballot.voter.id}>
                              <span>{ballot.voter.number} 号 {ballot.voter.nickname}</span>
                              <b>{ballot.target ? `→ ${ballot.target.number} 号 ${ballot.target.nickname}` : "→ 弃票"}</b>
                            </div>
                          ))}
                        </section>
                      )) : <p>暂时没有更多已公开票型。</p>}
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}
        </section>
        )}

        <RoleGuideDrawer
          open={roleGuide.open}
          selectedRole={roleGuide.selectedRole}
          onSelectRole={roleGuide.selectRole}
          onClose={roleGuide.closeGuide}
        />

        {revealedIdiot ? (
          <div className="idiot-reveal-notice" role="status">
            <strong>
              {revealedIdiot.number} 号 · {revealedIdiot.nickname} 是白痴
            </strong>
            <span>身份已公开，本局不再拥有投票权。</span>
          </div>
        ) : null}

        {speaking ? (
          <>
            <section className="day-chat" aria-label="白天公开聊天">
              <header>
                <strong>公开发言记录</strong>
                <small>{chatStatus()}</small>
              </header>
              <ChatTimeline messages={lobby.publicChat.messages} emptyText="本局还没有公开文字发言。" />
              {lobby.publicChat.canSend ? (
                <form className="day-chat-form" onSubmit={submitChat}>
                  <textarea
                    value={message}
                    maxLength={200}
                    rows={3}
                    disabled={actionsDisabled}
                    aria-label="公开发言内容"
                    placeholder="输入你的公开发言"
                    onChange={(event) => setMessage(event.target.value)}
                  />
                  <div className="day-chat-submit-row">
                    <small className="day-chat-counter" aria-live="off">
                      {message.length} / 200
                    </small>
                    <button type="submit" disabled={actionsDisabled || !message.trim()} title="发送公开发言">
                      <Send size={18} aria-hidden="true" />
                      <span>发送</span>
                    </button>
                  </div>
                </form>
              ) : null}
            </section>
          </>
        ) : null}

        {!speaking && lobby.publicChat.messages.length > 0 ? (
          <section className="day-chat day-chat-readonly" aria-label="白天公开聊天记录">
            <header>
              <strong>公开发言记录</strong>
              <small>只读</small>
            </header>
            <ChatTimeline messages={lobby.publicChat.messages} emptyText="本局还没有公开文字发言。" />
          </section>
        ) : null}

        </PublicPlayerRoster>
      </section>
    </main>
  );
}
