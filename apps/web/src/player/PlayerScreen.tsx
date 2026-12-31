import { ArrowLeft, ArrowRight, Check, CircleAlert, LogIn, RefreshCw, Smartphone } from "lucide-react";
import { type FormEvent, useState } from "react";
import { GameOverPanel } from "../game/GameOverPanel";
import { RoleGuideButton, RoleGuideDrawer, useRoleGuide } from "../game/RoleGuide";
import { RoleArtwork } from "../game/RoleArtwork";
import { roleLabels } from "../game/role-meta";
import { getJoinInvitation } from "../routing";
import { Brand, InterventionNotices, PhaseClockDisplay } from "../shared/AppChrome";
import { PublicPlayerRoster } from "../shared/PublicPlayerRoster";
import { ConnectionBadge, DayFlowScreen } from "./DayFlowScreen";
import { PlayerStatusBanner } from "./PlayerStatusBanner";
import { PlayerRosterDialog } from "./PlayerRosterDialog";
import { getPhasePresentation } from "../game/phase-presentation";
import { useScreenWakeLock } from "../shared/useScreenWakeLock";
import { GuardActionPanel, WitchActionPanel, WolfChatPanel } from "./NightActionPanels";
import { GameIcon } from "../shared/GameIcon";
import { PrivacyCardBack, usePlayerPrivacy } from "./PlayerPrivacy";
import { usePlayerLobby } from "./usePlayerLobby";
import { useScene } from "../shared/useScene";
import { VillageInvitation } from "../shared/SceneAtmosphere";
import { useScrollToTopOnPhase } from "../shared/useScrollToTopOnPhase";
import { isWolfRole } from "@werewolf/shared";
import { StageEffect } from "../shared/StageEffect";

function InvalidInvitation() {
  return (
    <main className="player-shell">
      <header className="player-header">
        <Brand />
      </header>
      <section className="mobile-state mobile-state-centered">
        <span className="large-state-icon">
          <CircleAlert size={31} aria-hidden="true" />
        </span>
        <p className="eyebrow">无法加入</p>
        <h1>邀请链接无效</h1>
        <p>请重新扫描主机屏幕上的二维码。</p>
        <a className="secondary-link" href="/">
          <ArrowLeft size={18} aria-hidden="true" />
          返回
        </a>
      </section>
    </main>
  );
}

export function PlayerScreen() {
  const invitation = getJoinInvitation(window.location);
  if (!invitation) return <InvalidInvitation />;
  return <PlayerLobby invitation={invitation} />;
}

function PlayerLobby({ invitation }: { invitation: NonNullable<ReturnType<typeof getJoinInvitation>> }) {
  const {
    socket,
    lobby,
    game,
    joining,
    restoring,
    canRequestTakeover,
    takeoverPending,
    takeoverNickname,
    error,
    removed,
    replaced,
    join,
    requestTakeover,
    confirmRole,
    selectWolfTarget,
    confirmWolfVote,
    sendChatMessage,
    inspectAsSeer,
    submitWitchAction,
    protectAsGuard,
    shootAsHunter,
    submitDaySkill,
    finishSpeaking,
    selectDayVote,
    confirmDayVote
  } = usePlayerLobby(invitation);
  const [nickname, setNickname] = useState(takeoverNickname);
  const connected = socket === "connected" && !restoring;
  const paused = game?.clock.status === "paused";
  const actionsDisabled = !connected || paused;
  useScreenWakeLock(Boolean(lobby && lobby.phase !== "lobby" && lobby.phase !== "game-over"));
  const privacy = usePlayerPrivacy(lobby?.phase);
  const roleGuide = useRoleGuide(lobby?.phase);
  useScene(lobby?.phase, lobby?.gameResult);
  useScrollToTopOnPhase(lobby?.phase);
  const presentation = getPhasePresentation(lobby?.phase, lobby?.gameResult?.outcome, lobby?.dayState);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    join(nickname);
  }

  if (restoring && !lobby) {
    return (
      <main className="player-shell">
        <header className="player-header">
          <Brand />
          <ConnectionBadge connected={socket === "connected"} />
        </header>
        <section className="mobile-state mobile-state-centered">
          <span className="large-state-icon">
            <RefreshCw className="spin" size={28} aria-hidden="true" />
          </span>
          <p className="eyebrow">正在恢复会话</p>
          <h1>重新连接原座位</h1>
          <p role="status">{error || "正在验证此设备保存的玩家凭证。"}</p>
        </section>
      </main>
    );
  }

  if (lobby) {
    const self = lobby.players.find((player) => player.id === lobby.selfId);
    if (lobby.phase === "game-over" && lobby.gameResult) {
      return (
        <main className="player-shell day-shell">
          <header className="player-header">
            <Brand />
            <ConnectionBadge connected={connected} />
          </header>
          <section className="mobile-state">
            <PublicPlayerRoster players={lobby.players} selfId={lobby.selfId} phase={lobby.phase} />
            <GameOverPanel result={lobby.gameResult} publicMessages={lobby.publicChat.messages} selfId={lobby.selfId} />
          </section>
        </main>
      );
    }
    if (["dawn", "last-words", "day-speech", "day-vote", "exile-result"].includes(lobby.phase) || lobby.hunterAction?.active) {
      return (
        <>
          <DayFlowScreen
            lobby={lobby}
            game={game}
            connected={connected}
            onFinishSpeaking={finishSpeaking}
            onSendChat={sendChatMessage}
            onSelectVote={selectDayVote}
            onConfirmVote={confirmDayVote}
            onHunterShoot={shootAsHunter}
            onDaySkill={submitDaySkill}
          />
        </>
      );
    }
    if (lobby.privateRole) {
      const privateRole = lobby.privateRole;
      if (self && !self.alive && lobby.phase !== "dawn") {
        return (
          <DayFlowScreen
            lobby={lobby}
            game={game}
            connected={connected}
            onFinishSpeaking={finishSpeaking}
            onSendChat={sendChatMessage}
            onSelectVote={selectDayVote}
            onConfirmVote={confirmDayVote}
            onHunterShoot={shootAsHunter}
            onDaySkill={submitDaySkill}
          />
        );
      }
      return (
        <main className={`player-shell role-screen ${privacy.revealed ? `role-${privateRole.role}` : "role-private"}`}>
          <header className="player-header">
            <Brand />
            <span className="player-header-actions">
              <RoleGuideButton onClick={() => roleGuide.openGuide(privacy.revealed ? privateRole.role : undefined)} />
              <ConnectionBadge connected={connected} />
            </span>
          </header>
          <PlayerStatusBanner connected={connected} paused={paused} />
          {lobby.phase === "first-night" ? <StageEffect kind="nightfall" variant="player" /> : null}
          <section className="mobile-state role-reveal-state">
            {lobby.phase === "first-night" && game ? (
              <div className="private-night-clock">
                <PhaseClockDisplay clock={game.clock} variant="player" showProgress vibrateOnUrgent heartbeatOnUrgent={false} />
              </div>
            ) : null}
            <p className="eyebrow">{self ? `${self.number} 号 · ${self.nickname}` : `房间 ${lobby.roomCode}`}</p>
            <button
              type="button"
              className={`role-flip-card${privacy.revealed ? " is-revealed" : ""}`}
              aria-label={privacy.revealed ? "收起身份" : "查看身份"}
              aria-pressed={privacy.revealed}
              onClick={() => (privacy.revealed ? privacy.hide() : privacy.reveal())}
            >
              <span className="role-flip-inner">
                <span className="role-flip-face role-flip-face-back" aria-hidden={privacy.revealed}>
                  <PrivacyCardBack />
                </span>
                {privacy.revealed ? (
                  <span className="role-flip-face role-flip-face-front">
                    <RoleArtwork role={privateRole.role} className="role-artwork" plate />
                  </span>
                ) : null}
              </span>
            </button>
            {privacy.revealed ? (
              <>
                <span className="sr-only" data-testid="private-role">
                  {roleLabels[privateRole.role]}
                </span>
                {isWolfRole(privateRole.role) ? (
                  <div className="wolf-teammates">
                    <span>狼人队友</span>
                    {privateRole.wolfTeammates.length > 0 ? (
                      privateRole.wolfTeammates.map((teammate) => (
                        <strong key={teammate.id}>
                          {teammate.number} 号 · {teammate.nickname}
                        </strong>
                      ))
                    ) : (
                      <strong>你是唯一的狼人</strong>
                    )}
                  </div>
                ) : null}
                {lobby.phase === "first-night" ? (
                  <div className="night-action-shell" aria-label="夜间行动">
                  {isWolfRole(privateRole.role) && lobby.wolfAction ? (
                    <div className="wolf-action-panel">
                      {lobby.wolfAction.confirmed ? (
                        <div className="wolf-lock-flash" aria-hidden="true">
                          <i />
                          <i />
                          <i />
                        </div>
                      ) : null}
                      <WolfChatPanel action={lobby.wolfAction} connected={connected} paused={paused} onSend={sendChatMessage} />
                      <h2>
                        <GameIcon name="werewolf" />
                        选择今晚的目标
                      </h2>
                      <p>选择目标或空刀，所有狼人确认后生效。</p>
                      {lobby.wolfAction.rejected ? (
                        <p className="night-revote-alert" role="alert">
                          狼人意见不一致，已清空选择，请重新协商并确认目标。
                        </p>
                      ) : null}
                      <div className="night-targets">
                        {lobby.wolfAction.candidates.map((candidate) => (
                          <button
                            aria-pressed={lobby.wolfAction?.target === candidate.id}
                            className={lobby.wolfAction?.target === candidate.id ? "is-selected" : ""}
                            type="button"
                            key={candidate.id}
                            disabled={lobby.wolfAction?.locked || actionsDisabled}
                            onClick={() => selectWolfTarget(candidate.id)}
                          >
                            <span>{String(candidate.number).padStart(2, "0")}</span>
                            {candidate.nickname}
                          </button>
                        ))}
                        <button
                          aria-pressed={lobby.wolfAction.target === "no-kill"}
                          className={lobby.wolfAction.target === "no-kill" ? "is-selected" : ""}
                          type="button"
                          disabled={lobby.wolfAction.locked || actionsDisabled}
                          onClick={() => selectWolfTarget("no-kill")}
                        >
                          空刀
                        </button>
                      </div>
                      {lobby.wolfAction.locked ? (
                        <div className="role-confirmed">
                          <Check size={18} aria-hidden="true" />
                          狼人行动已锁定
                        </div>
                      ) : (
                        <button
                          className="confirm-role-button"
                          type="button"
                          disabled={lobby.wolfAction.target === null || actionsDisabled}
                          onClick={() => confirmWolfVote(!lobby.wolfAction?.confirmed)}
                        >
                          {lobby.wolfAction.confirmed ? "取消确认并修改" : "确认本次选择"}
                        </button>
                      )}
                      <small className="confirmation-count">
                        {lobby.wolfAction.confirmed ? "等待其他角色行动" : "夜间行动进行中"}
                      </small>
                    </div>
                  ) : privateRole.role === "seer" && (lobby.seerAction?.active || lobby.seerAction?.result) ? (
                    <div className="night-role-panel seer-action-panel">
                      <h2>
                        <GameIcon name="all-seeing-eye" />
                        选择一名玩家查验
                      </h2>
                      <p>查验结果只有你能看到。</p>
                      {lobby.seerAction.result && lobby.seerAction.inspectedPlayer ? (
                        <>
                          <div className={`inspection-result result-${lobby.seerAction.result}`}>
                            <span>
                              {lobby.seerAction.inspectedPlayer.number} 号 · {lobby.seerAction.inspectedPlayer.nickname}
                            </span>
                            <strong>{lobby.seerAction.result === "wolf" ? "狼人" : "好人"}</strong>
                          </div>
                          <small className="confirmation-count">已查验，等待其他角色行动</small>
                        </>
                      ) : (
                        <div className="night-targets">
                          {lobby.seerAction.candidates.map((candidate) => (
                            <button type="button" disabled={actionsDisabled} key={candidate.id} onClick={() => inspectAsSeer(candidate.id)}>
                              <span>{String(candidate.number).padStart(2, "0")}</span>
                              {candidate.nickname}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : privateRole.role === "witch" && lobby.witchAction?.active ? (
                    <WitchActionPanel action={lobby.witchAction} disabled={actionsDisabled} onSubmit={submitWitchAction} />
                  ) : privateRole.role === "guard" && (lobby.guardAction?.active || lobby.guardAction?.submitted) ? (
                    <GuardActionPanel action={lobby.guardAction} paused={paused} connected={connected} onSubmit={protectAsGuard} />
                  ) : privateRole.role === "gravekeeper" && lobby.gravekeeperInsight ? (
                    <div className="night-role-panel gravekeeper-insight" aria-live="polite">
                      <p className="eyebrow">守墓人 · 盖棺</p>
                      <h2>
                        <GameIcon name="tombstone" />
                        上一白天的放逐结果
                      </h2>
                      <strong>
                        {lobby.gravekeeperInsight === "wolf"
                          ? "被放逐者属于狼人阵营"
                          : lobby.gravekeeperInsight === "good"
                            ? "被放逐者属于好人阵营"
                            : lobby.gravekeeperInsight === "no-exile"
                              ? "上一白天无人被放逐"
                              : "尚无上一白天放逐记录"}
                      </strong>
                      <p>这条信息只有你能看到。</p>
                    </div>
                  ) : (
                    <div className="role-confirmed">
                      <RefreshCw size={18} aria-hidden="true" />
                      夜间行动进行中
                    </div>
                  )}
                  </div>
                ) : lobby.phase === "dawn" ? (
                  <div className="dawn-result">
                    <p className="eyebrow">天亮公布</p>
                    <h2>
                      {lobby.dawnResult?.deaths.length
                        ? lobby.dawnResult.deaths.map((player) => `${player.number} 号 · ${player.nickname}`).join("、")
                        : "昨夜平安夜"}
                    </h2>
                    {!lobby.dawnResult?.deaths.length ? <p>昨夜没有玩家死亡。</p> : null}
                  </div>
                ) : privateRole.confirmed ? (
                  <div className="role-confirmed">
                    <Check size={18} aria-hidden="true" />
                    已确认，等待其他玩家
                  </div>
                ) : (
                  <button
                    className="confirm-role-button"
                    type="button"
                    onClick={() => {
                      confirmRole();
                      privacy.hide();
                    }}
                    disabled={actionsDisabled}
                  >
                    <Check size={19} aria-hidden="true" />
                    我已记住身份
                  </button>
                )}
              </>
            ) : (
              <button className="confirm-role-button" type="button" disabled>
                <Check size={19} aria-hidden="true" />
                我已记住身份
              </button>
            )}
            <RoleGuideDrawer
              open={roleGuide.open}
              selectedRole={roleGuide.selectedRole}
              onSelectRole={roleGuide.selectRole}
              onClose={roleGuide.closeGuide}
            />
            <PlayerRosterDialog lobby={lobby} />
          </section>
        </main>
      );
    }
    return (
      <main className="player-shell">
        <header className="player-header">
          <Brand />
          <ConnectionBadge connected={connected} />
        </header>
        <PlayerStatusBanner connected={connected} paused={paused} />
        <section className="mobile-state waiting-state">
          <div className="waiting-heading">
            <VillageInvitation />
            <p className="eyebrow">房间 {lobby.roomCode}</p>
            <h1>已进入大厅</h1>
            <p>{self ? `${self.number} 号 · ${self.nickname}` : "玩家席位已确认"}</p>
          </div>

          {game && lobby.phase !== "lobby" ? (
            <div className="player-phase-panel">
              <PhaseClockDisplay clock={game.clock} variant="player" showProgress vibrateOnUrgent heartbeatOnUrgent={false} />
              <InterventionNotices game={game} />
            </div>
          ) : null}

          <PublicPlayerRoster players={lobby.players} selfId={lobby.selfId} phase={lobby.phase} />

          <div className="waiting-footer">
            <RefreshCw size={18} aria-hidden="true" />
            等待主机开始游戏
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="player-shell">
      <header className="player-header">
        <Brand />
        <ConnectionBadge connected={connected} />
      </header>
      <section className="join-layout">
        <VillageInvitation />
        <div className="join-intro">
          <p className="eyebrow">房间 {invitation.roomCode}</p>
          <h1>{removed ? "已离开房间" : replaced ? "会话已被接管" : "加入游戏"}</h1>
          {removed || replaced ? <p>{removed ? "主机已移除你的席位。" : "此设备已失去该玩家的操作权。"}</p> : null}
        </div>

        {removed || replaced ? (
          <a className="secondary-link wide-link" href={window.location.href}>
            <RefreshCw size={18} aria-hidden="true" />
            重新加入
          </a>
        ) : (
          <form className="join-form" onSubmit={submit}>
            <label htmlFor="nickname">昵称</label>
            <input
              id="nickname"
              name="nickname"
              maxLength={12}
              autoComplete="nickname"
              placeholder="1 至 12 个字符"
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              required
            />
            <button type="submit" disabled={joining || socket !== "connected"}>
              <LogIn size={19} aria-hidden="true" />
              {joining ? "正在加入" : "进入大厅"}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
            {canRequestTakeover || takeoverPending ? (
              <button className="takeover-button" type="button" disabled={takeoverPending || socket !== "connected"} onClick={requestTakeover}>
                <Smartphone size={19} aria-hidden="true" />
                {takeoverPending ? "等待主机批准" : "申请接管这个昵称"}
              </button>
            ) : null}
          </form>
        )}

        {error ? (
          <p className="form-message" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    </main>
  );
}
