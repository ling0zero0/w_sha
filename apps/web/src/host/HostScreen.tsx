import {
  ArrowRight,
  Bot,
  Check,
  CircleAlert,
  CircleMinus,
  CirclePlus,
  Copy,
  HeartPulse,
  Maximize2,
  Minimize2,
  PawPrint,
  Pause,
  Play,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Skull,
  Smartphone,
  Trash2,
  UsersRound,
  X
} from "lucide-react";
import {
  DEFAULT_PHASE_DURATION_SECONDS,
  PHASE_DURATION_MAX_SECONDS,
  PHASE_DURATION_MIN_SECONDS,
  type PhaseDurations,
  type RoomPhase,
  type TimedStage
} from "@werewolf/shared";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { GameOverPanel } from "../game/GameOverPanel";
import { getPhasePresentation, phaseIconSrc } from "../game/phase-presentation";
import { roleLabels } from "../game/role-meta";
import { RoleConfigurationPanel } from "./RoleConfigurationPanel";
import { DawnNews } from "./DawnNews";
import { useHostLobby } from "./useHostLobby";
import { Brand, HostConnectionStatus, PhaseClockDisplay } from "../shared/AppChrome";
import { QrCode } from "../shared/QrCode";
import { ChatTimeline } from "../shared/ChatTimeline";
import { BotBadge } from "../shared/BotBadge";
import { HostBotControls } from "./HostBotControls";
import { HostPublicSeat } from "./HostPublicSeat";
import { HostStageCues } from "./HostStageCues";
import { useHostVoteReveal } from "./useHostVoteReveal";
import { getVoteArrowDelay, routeVoteArrow } from "./vote-arrow-layout";
import {
  DEFAULT_TARGET_PLAYER_COUNT,
  readTargetPlayerCountPreference,
  saveTargetPlayerCountPreference
} from "./quick-start";
import { useScene } from "../shared/useScene";
import { useScreenWakeLock } from "../shared/useScreenWakeLock";
import { stageAudio } from "../shared/stage-audio";
import { useScrollToTopOnPhase } from "../shared/useScrollToTopOnPhase";

type OrbitPlayer = { id: string; number: number; nickname: string; alive?: boolean };
export type OrbitArrowTone = "top" | "secondary" | "tertiary" | "quaternary" | "abstain" | "default";
export type OrbitArrow = { from: string; to: string; tone?: OrbitArrowTone };

const defaultOrbitBox = { width: 1000, height: 600, seatRadius: 41 };

function orbitPoint(index: number, total: number) {
  const angle = (index / Math.max(total, 1)) * Math.PI * 2 - Math.PI / 2;
  return { x: 500 + Math.cos(angle) * 360, y: 300 + Math.sin(angle) * 225 };
}

export function PlayerOrbit({
  players,
  currentId,
  doneIds = [],
  arrows = [],
  interactive = false,
  decorative = false,
  label
}: {
  players: OrbitPlayer[];
  currentId?: string | null | undefined;
  doneIds?: string[];
  arrows?: OrbitArrow[];
  interactive?: boolean;
  decorative?: boolean;
  label: string;
}) {
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [box, setBox] = useState(defaultOrbitBox);
  const orbitRef = useRef<HTMLDivElement>(null);
  const hasArrows = arrows.length > 0;
  const firstPlayerId = players[0]?.id;

  useLayoutEffect(() => {
    const orbit = orbitRef.current;
    const avatar = orbit?.querySelector<HTMLElement>(".player-orbit-avatar");
    if (!orbit || !avatar || (!interactive && !hasArrows)) return;

    const measure = () => {
      const { width, height } = orbit.getBoundingClientRect();
      const seatRadius = avatar.getBoundingClientRect().width / 2;
      if (!width || !height || !seatRadius) return;
      setBox((previous) => previous.width === width && previous.height === height && previous.seatRadius === seatRadius
        ? previous
        : { width, height, seatRadius });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(orbit);
    observer.observe(avatar);
    return () => observer.disconnect();
  }, [hasArrows, interactive, firstPlayerId]);

  const positions = players.map((_, index) => orbitPoint(index, players.length));
  const points = new Map(players.map((player, index) => {
    const { x, y } = positions[index]!;
    return [player.id, { x: x * box.width / 1000, y: y * box.height / 600 }];
  }));
  const seatPoints = [...points.values()];
  const nearestNeighbor = seatPoints.length > 1 ? Math.min(...seatPoints.map((point, index) => {
    const next = seatPoints[(index + 1) % seatPoints.length]!;
    return Math.hypot(point.x - next.x, point.y - next.y);
  })) : Infinity;
  // Leave room for a complete arrow even between adjacent seats at a crowded table.
  const avatarLimit = Math.min(box.width * 0.28, box.height * 0.25, nearestNeighbor * 0.77);
  const routeRadius = interactive ? Math.min(box.seatRadius, avatarLimit / 2) : box.seatRadius;
  const votesByVoter = new Map(arrows.map(({ from, to }) => [from, to]));
  const incomingVotes = new Map<string, OrbitArrow[]>();
  for (const arrow of arrows) incomingVotes.set(arrow.to, [...(incomingVotes.get(arrow.to) ?? []), arrow]);
  const center = { x: box.width / 2, y: box.height / 2 };
  return (
    <div
      ref={orbitRef}
      className={`player-orbit${hasArrows ? " has-arrows" : ""}${interactive ? " is-interactive" : ""}${focusedId ? " has-focus" : ""}`}
      style={interactive ? { "--vote-orbit-avatar-limit": `${avatarLimit}px` } as CSSProperties : undefined}
      role={decorative ? undefined : "group"}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? true : undefined}
    >
      <svg className="player-orbit-arrows" viewBox={`0 0 ${box.width} ${box.height}`} preserveAspectRatio="none" aria-hidden="true">
        {interactive || hasArrows ? (
          <ellipse className="vote-orbit-guide" cx={center.x} cy={center.y} rx={box.width * 0.36} ry={box.height * 0.375} />
        ) : null}
        {arrows.map((arrow, index) => {
          const from = points.get(arrow.from);
          const to = points.get(arrow.to);
          if (!from || !to) return null;
          const incoming = incomingVotes.get(arrow.to) ?? [];
          const laneOffset = (incoming.indexOf(arrow) - (incoming.length - 1) / 2) * Math.min(14, box.seatRadius * 0.34);
          const route = routeVoteArrow(from, to, center, routeRadius, votesByVoter.get(arrow.to) === arrow.from, laneOffset);
          if (!route) return null;
          const { start, control, base, tip, left, right } = route;
          const focused = focusedId === arrow.from || focusedId === arrow.to;
          return (
            <g
              className={`vote-arrow${focused ? " is-focused" : ""}`}
              data-tone={arrow.tone ?? "default"}
              key={`${arrow.from}-${arrow.to}`}
              style={{ "--vote-route-delay": `${getVoteArrowDelay(index, arrows.length)}ms` } as CSSProperties}
            >
              <path className="vote-arrow-shaft" d={`M${start.x},${start.y} Q${control.x},${control.y} ${base.x},${base.y}`} pathLength={1} />
              <polygon className="vote-arrowhead" points={`${tip.x},${tip.y} ${left.x},${left.y} ${right.x},${right.y}`} />
            </g>
          );
        })}
      </svg>
      {players.map((player, index) => {
        const point = positions[index]!;
        const state = player.id === currentId ? " is-current" : doneIds.includes(player.id) ? " is-done" : "";
        const dead = player.alive === false;
        const focused = player.id === focusedId;
        const seatLabel = String(player.number).padStart(2, "0");
        return (
          <button
            aria-label={`${player.number} 号${dead ? "，已死亡" : ""}${interactive ? focused ? "，已聚焦票线" : "，点击聚焦票线" : ""}`}
            aria-pressed={interactive ? focused : undefined}
            className={`player-orbit-seat${state}${dead ? " is-dead" : ""}${focused ? " is-focused" : ""}`}
            key={player.id}
            onClick={interactive ? () => setFocusedId((current) => current === player.id ? null : player.id) : undefined}
            style={{
              left: `${(point.x / 1000) * 100}%`,
              top: `${(point.y / 600) * 100}%`
            }}
            tabIndex={decorative ? -1 : undefined}
            type="button"
          >
            <span className="player-orbit-avatar" aria-hidden="true">
              <span className="player-orbit-initial">{seatLabel}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** 夜间有行动的角色：按本局配置列出，并标注当前阶段对应角色。 */
const NIGHT_STAGE_ROLE: Record<string, string> = {
  wolf: "wolf",
  seer: "seer",
  guard: "guard",
  witch: "witch"
};

type NightRole = "wolf" | "seer" | "guard" | "witch";
function configuredNightRoles(configuration: {
  wolf: number;
  wolfKing?: number | undefined;
  whiteWolfKing?: number | undefined;
  seer: number;
  guard: number;
  witch: number;
}): NightRole[] {
  const roles: NightRole[] = [];
  if (configuration.wolf + (configuration.wolfKing ?? 0) + (configuration.whiteWolfKing ?? 0) > 0) roles.push("wolf");
  if (configuration.seer > 0) roles.push("seer");
  if (configuration.guard > 0) roles.push("guard");
  if (configuration.witch > 0) roles.push("witch");
  return roles;
}

const PHASE_DURATION_FIELDS: Array<{ stage: TimedStage; label: string }> = [
  { stage: "role-reveal", label: "身份确认" },
  { stage: "wolf", label: "狼人行动" },
  { stage: "seer", label: "预言家" },
  { stage: "guard", label: "守卫" },
  { stage: "witch", label: "女巫" },
  { stage: "hunter", label: "猎人" },
  { stage: "dawn", label: "天亮公布" },
  { stage: "last-words", label: "遗言" },
  { stage: "day-speech", label: "白天发言" },
  { stage: "day-vote", label: "放逐投票" },
  { stage: "exile-result", label: "放逐结果" }
];

export function HostScreen() {
  const {
    api,
    socket,
    lobby,
    game,
    error,
    refreshJoin,
    reorderPlayers,
    removePlayer,
    addBot,
    fillBots,
    resolveTakeover,
    pausePhase,
    resumePhase,
    adjustPhaseTime,
    forceEndPhase,
    skipNightPhase,
    updateRoleConfiguration,
    updatePhaseDurations,
    startGame,
      continueFromExile,
    skipDayPhase,
    playAgain,
    returnToLobby
  } = useHostLobby();
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [targetPlayerCount, setTargetPlayerCount] = useState(DEFAULT_TARGET_PLAYER_COUNT);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [durationDraft, setDurationDraft] = useState<PhaseDurations>(() => ({ ...DEFAULT_PHASE_DURATION_SECONDS }));
  const [draggingPlayerId, setDraggingPlayerId] = useState<string | null>(null);
  const [dragOverPlayerId, setDragOverPlayerId] = useState<string | null>(null);
  const [projectionMode, setProjectionMode] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(() => stageAudio.isEnabled());
  const [stagePrefs, setStagePrefs] = useState<{ showChat: boolean; showVotes: boolean }>(() => {
    if (typeof window === "undefined") return { showChat: true, showVotes: true };
    try {
      const stored = window.localStorage.getItem("werewolf-host-stage-prefs");
      if (!stored) return { showChat: true, showVotes: true };
      const parsed = JSON.parse(stored) as Partial<{ showChat: boolean; showVotes: boolean }>;
      return { showChat: parsed.showChat !== false, showVotes: parsed.showVotes !== false };
    } catch {
      return { showChat: true, showVotes: true };
    }
  });
  const loadedTargetPreferenceRoom = useRef<string | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);
  const scene = useScene(lobby?.phase, lobby?.gameResult);
  const presentation = getPhasePresentation(lobby?.phase, lobby?.gameResult?.outcome, lobby?.dayState);
  const phase = lobby?.phase ?? null;
  const day = lobby?.dayState ?? null;
  const isActivePhase = Boolean(lobby && !["lobby", "game-over"].includes(lobby.phase));
  const dayPhases = ["last-words", "day-speech", "day-vote", "exile-result"];
  const isDayPanel = Boolean(day && phase && dayPhases.includes(phase));
  const speechOrder = day?.speechOrder ?? [];
  const currentSpeaker = day?.currentSpeaker ?? null;
  const currentSpeakerIndex = currentSpeaker ? speechOrder.findIndex((player) => player.id === currentSpeaker.id) : -1;
  const speakingPhase = phase === "last-words" || phase === "day-speech";
  useScreenWakeLock(isActivePhase);
  useScrollToTopOnPhase(lobby?.phase);
  const liveVotes = day?.voteProgress?.votes ?? [];
  const liveVoteByPlayerId = new Map(liveVotes.map((vote) => [vote.voter.id, vote]));
  const ballots = day?.voteResult?.ballots ?? [];
  const rosterPlayers = lobby?.players ?? [];
  const voteOrbitPlayers: OrbitPlayer[] = rosterPlayers.length > 0 ? rosterPlayers : ballots.map((ballot) => ({ ...ballot.voter, alive: true }));
  const tallyMap = new Map<string, { id: string; label: string; shortLabel: string; count: number; voters: string[] }>();
  for (const ballot of ballots) {
    const key = ballot.target?.id ?? "abstain";
    const entry = tallyMap.get(key) ?? {
      id: key,
      label: ballot.target ? `${ballot.target.number} 号 ${ballot.target.nickname}` : "弃票",
      shortLabel: ballot.target ? `${ballot.target.number} 号` : "弃票",
      count: 0,
      voters: []
    };
    entry.count += 1;
    entry.voters.push(String(ballot.voter.number));
    tallyMap.set(key, entry);
  }
  const voteTally = [...tallyMap.values()].sort((a, b) => b.count - a.count);
  const maxVotes = Math.max(1, ...voteTally.map((entry) => entry.count));
  const targetTones = new Map<string, OrbitArrowTone>();
  const secondaryTones: OrbitArrowTone[] = ["secondary", "tertiary", "quaternary"];
  let secondaryToneIndex = 0;
  for (const entry of voteTally) {
    if (entry.id === "abstain") {
      targetTones.set(entry.id, "abstain");
    } else if (entry.count === maxVotes) {
      targetTones.set(entry.id, "top");
    } else {
      targetTones.set(entry.id, secondaryTones[Math.min(secondaryToneIndex, secondaryTones.length - 1)]!);
      secondaryToneIndex += 1;
    }
  }
  const voteArrows: OrbitArrow[] = ballots
    .filter((ballot) => ballot.target)
    .map((ballot) => ({
      from: ballot.voter.id,
      to: ballot.target!.id,
      tone: targetTones.get(ballot.target!.id) ?? "default"
    }));

  useEffect(() => {
    const roomCode = lobby?.roomCode;
    if (!roomCode || loadedTargetPreferenceRoom.current === roomCode) return;

    loadedTargetPreferenceRoom.current = roomCode;
    setTargetPlayerCount(readTargetPlayerCountPreference(roomCode));
  }, [lobby?.roomCode]);

  const serverDurationKey = lobby ? PHASE_DURATION_FIELDS.map(({ stage }) => lobby.phaseDurations[stage]).join(",") : "";

  const voteRevealKey = day?.voteResult
    ? `${day.dayNumber}:${day.voteResult.ballots.map((ballot) => `${ballot.voter.id}-${ballot.target?.id ?? "abstain"}`).join(",")}`
    : "";
  const showVoteBoard = phase === "exile-result" && Boolean(day?.voteResult) && stagePrefs.showVotes;
  const voteReveal = useHostVoteReveal(phase === "exile-result" && day?.voteResult ? voteRevealKey : "", voteArrows.length);

  useEffect(() => {
    setSettingsOpen(false);
  }, [phase]);

  useEffect(() => {
    if (!lobby) return;
    setDurationDraft({ ...lobby.phaseDurations });
    // 仅在服务端时长真正变化时同步，避免其他大厅更新覆盖正在编辑的草稿。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverDurationKey]);

  useEffect(() => {
    if (!settingsOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (!settingsRef.current?.contains(event.target as Node)) setSettingsOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSettingsOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [settingsOpen]);

  useEffect(() => {
    stageAudio.setScene(scene, true);
  }, [scene]);

  function changeTargetPlayerCount(nextTargetPlayerCount: number) {
    setTargetPlayerCount(nextTargetPlayerCount);
    if (!lobby) return;
    saveTargetPlayerCountPreference(lobby.roomCode, nextTargetPlayerCount);
  }

  function updateStagePref(key: "showChat" | "showVotes", value: boolean) {
    setStagePrefs((current) => {
      const next = { ...current, [key]: value };
      try {
        window.localStorage.setItem("werewolf-host-stage-prefs", JSON.stringify(next));
      } catch {
        // localStorage unavailable: keep in-memory preference only.
      }
      return next;
    });
  }

  function setStageDuration(stage: TimedStage, raw: string) {
    const parsed = Number.parseInt(raw, 10);
    setDurationDraft((current) => ({ ...current, [stage]: Number.isFinite(parsed) ? parsed : current[stage] }));
  }

  function savePhaseDurations() {
    const clamped = Object.fromEntries(
      PHASE_DURATION_FIELDS.map(({ stage }) => [
        stage,
        Math.min(
          PHASE_DURATION_MAX_SECONDS,
          Math.max(PHASE_DURATION_MIN_SECONDS, Math.round(durationDraft[stage] || DEFAULT_PHASE_DURATION_SECONDS[stage]))
        )
      ])
    ) as PhaseDurations;
    setDurationDraft(clamped);
    updatePhaseDurations(clamped);
  }

  function toggleStageAudio() {
    const next = !audioEnabled;
    stageAudio.setEnabled(next);
    setAudioEnabled(next);
  }

  function toggleProjectionMode() {
    const next = !projectionMode;
    setProjectionMode(next);
    if (next) {
      if (typeof document !== "undefined" && document.documentElement.requestFullscreen) {
        void document.documentElement.requestFullscreen().catch(() => undefined);
      }
    } else if (typeof document !== "undefined" && document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => undefined);
    }
  }

  function finishReorder(targetId: string, draggedId: string) {
    setDraggingPlayerId(null);
    setDragOverPlayerId(null);
    if (!lobby || !draggedId || draggedId === targetId) return;
    const ids = lobby.players.map((player) => player.id);
    const fromIndex = ids.indexOf(draggedId);
    const toIndex = ids.indexOf(targetId);
    if (fromIndex < 0 || toIndex < 0) return;
    const next = [...ids];
    next.splice(fromIndex, 1);
    next.splice(toIndex, 0, draggedId);
    reorderPlayers(next);
  }

  async function copyJoinUrl() {
    if (!lobby) return;
    try {
      await navigator.clipboard.writeText(lobby.joinUrl);
      setCopied(true);
      setCopyFailed(false);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  }

  return (
    <main className={`host-shell${projectionMode ? " is-projection is-live-game" : isActivePhase ? " is-live-game" : ""}`} data-phase={lobby?.phase ?? "lobby"} data-stage={presentation.kind} data-player-count={lobby?.players.length ?? 0}>
      <div key={scene} className="lobby-scene" data-scene={scene} aria-hidden="true" />
      <header className="topbar">
        <Brand />
        <div className="topbar-actions">
          {lobby ? (
            <div className="topbar-room">
              <span>房间号</span>
              <strong data-testid="room-code">{lobby.roomCode}</strong>
            </div>
          ) : null}
          <HostConnectionStatus api={api} socket={socket} />
          <div className="host-settings" ref={settingsRef}>
            <button
              className="settings-toggle"
              type="button"
              aria-label="设置"
              aria-expanded={settingsOpen}
              aria-controls="host-settings-panel"
              title="设置"
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <Settings2 size={17} aria-hidden="true" />
              <span className="settings-toggle-label">设置</span>
            </button>
            {settingsOpen ? (
              <div className="host-settings-panel" id="host-settings-panel">
                <div className="host-settings-group" role="group" aria-label="投屏显示设置">
                  <span className="host-settings-title">投屏显示</span>
                  <button type="button" aria-pressed={stagePrefs.showChat} onClick={() => updateStagePref("showChat", !stagePrefs.showChat)}>
                    公开文字：{stagePrefs.showChat ? "显示" : "隐藏"}
                  </button>
                  <button type="button" aria-pressed={stagePrefs.showVotes} onClick={() => updateStagePref("showVotes", !stagePrefs.showVotes)}>
                    票型：{stagePrefs.showVotes ? "显示" : "隐藏"}
                  </button>
                  <button type="button" aria-pressed={audioEnabled} onClick={toggleStageAudio}>
                    舞台音效：{audioEnabled ? "开" : "关"}
                  </button>
                </div>
                <details className="host-settings-advanced">
                  <summary>高级设置 · 阶段时长</summary>
                  <div className="host-settings-group" role="group" aria-label="阶段时长设置">
                  <span className="host-settings-title">单位：秒，下一阶段生效</span>
                  <div className="phase-duration-grid">
                    {PHASE_DURATION_FIELDS.map(({ stage, label }) => (
                      <label key={stage} className="phase-duration-field">
                        <span>{label}</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={PHASE_DURATION_MIN_SECONDS}
                          max={PHASE_DURATION_MAX_SECONDS}
                          value={durationDraft[stage]}
                          onChange={(event) => setStageDuration(stage, event.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                  <div className="phase-duration-actions">
                    <button type="button" onClick={() => setDurationDraft({ ...DEFAULT_PHASE_DURATION_SECONDS })}>
                      恢复默认
                    </button>
                    <button
                      type="button"
                      disabled={
                        socket !== "connected" ||
                        !lobby ||
                        PHASE_DURATION_FIELDS.every(({ stage }) => durationDraft[stage] === lobby.phaseDurations[stage])
                      }
                      onClick={savePhaseDurations}
                    >
                      保存时长
                    </button>
                  </div>
                  </div>
                </details>
              </div>
            ) : null}
          </div>
          <button
            className="projection-toggle"
            type="button"
            aria-pressed={projectionMode}
            aria-label={projectionMode ? "退出投屏模式" : "进入投屏模式"}
            onClick={toggleProjectionMode}
            title={projectionMode ? "退出投屏模式" : "进入投屏模式（全屏并隐藏多余控件）"}
          >
            {projectionMode ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
            <span className="projection-toggle-label">{projectionMode ? "退出投屏" : "投屏模式"}</span>
          </button>
        </div>
      </header>

      <section className="lobby-workspace host-workspace">
        {error ? (
          <div className="host-error" role="alert">
            <CircleAlert size={19} aria-hidden="true" />
            {error}
          </div>
        ) : null}

        {lobby && lobby.phase !== "lobby" ? (
          <header className={`host-stage host-stage-${presentation.kind}`} data-testid="host-stage">
            <div className="host-stage-meta">
              <div className="host-stage-title-row">
                <span
                  className="stage-phase-icon"
                  aria-hidden="true"
                  style={{ ["--icon-url" as string]: `url("${phaseIconSrc(lobby.phase)}")` }}
                />
                <h1 className="host-stage-title">{presentation.label}</h1>
              </div>
            </div>

            <div className="host-stage-side">
              {game ? (
                <div className="host-stage-clock">
                  <PhaseClockDisplay clock={game.clock} variant="host" heartbeatOnUrgent={speakingPhase} />
                </div>
              ) : null}
            </div>

            <aside className={`host-public-seats${showVoteBoard ? " has-vote-board" : ""}`} aria-label="公共玩家席位">
              {lobby.players.map((player) => (
                <HostPublicSeat
                  key={player.id}
                  number={player.number}
                  alive={player.alive}
                  isSpeaker={speakingPhase && currentSpeaker?.id === player.id}
                  identityConfirmed={
                    lobby.phase === "role-reveal" ? lobby.confirmedPlayerIds?.includes(player.id) ?? false : undefined
                  }
                  voteConfirmed={
                    lobby.phase === "day-vote"
                      ? (() => {
                          const vote = liveVoteByPlayerId.get(player.id);
                          return vote?.eligible ? vote.confirmed : undefined;
                        })()
                      : undefined
                  }
                />
              ))}
              {showVoteBoard ? (
                <section className={`host-public-vote-board is-${voteReveal.view}`} aria-label={`放逐投票结果，共 ${ballots.length} 票`}>
                  <header className="host-vote-board-head">
                    <div className="host-vote-board-heading">
                      <span className="host-vote-board-day">第 {day?.dayNumber ?? 1} 天 · 投票阶段</span>
                      <h2>放逐投票</h2>
                    </div>
                    <div className="host-vote-board-switch" role="group" aria-label="投票结果展示方式">
                      <button type="button" aria-pressed={voteReveal.view === "summary"} onClick={() => voteReveal.selectView("summary")}>
                        票数统计
                      </button>
                      <button type="button" aria-pressed={voteReveal.view === "graph"} onClick={() => voteReveal.selectView("graph")}>
                        投票关系
                      </button>
                    </div>
                  </header>
                  {voteReveal.view === "summary" ? (
                    <div className="host-vote-board-body">
                      <ol className="host-vote-board-bars" aria-label="票数排名">
                        {voteTally.map((entry, index) => (
                          <li className={entry.count === maxVotes ? "is-top" : ""} key={entry.id}>
                            <span className="host-vote-board-rank">{entry.shortLabel}</span>
                            <span
                              aria-hidden="true"
                              className="host-vote-board-bar"
                              style={{ width: `${Math.max(0.05, entry.count / maxVotes) * 100}%`, animationDelay: `${getVoteArrowDelay(index, voteTally.length)}ms` }}
                            />
                            <span className="host-vote-board-count">
                              <b>{entry.count} 票</b>
                              <small>（{entry.voters.join("、")}）</small>
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : (
                    <div className="host-vote-board-graph">
                      <PlayerOrbit players={voteOrbitPlayers} arrows={voteArrows} interactive label={`完整投票箭头图，共 ${ballots.length} 票`} />
                    </div>
                  )}
                  <footer className="host-vote-board-foot">
                    <ol className="host-vote-board-seats" aria-label="本日玩家席位">
                      {voteOrbitPlayers.map((player) => (
                        <li
                          className={`host-vote-seat-chip${day?.voteResult?.exiledPlayer?.id === player.id ? " is-exiled" : ""}${player.alive === false ? " is-dead" : ""}`}
                          key={player.id}
                        >
                          {player.number}
                        </li>
                      ))}
                    </ol>
                  </footer>
                </section>
              ) : null}
            </aside>

            <div className="host-info-column">
            {lobby.phase === "first-night" ? (
              <section className="role-confirmation-panel night-stage-panel" aria-live="polite">
                <div className="night-stage-roles" aria-label="夜间可行动角色">
                  <ul className="night-stage-role-list">
                    {configuredNightRoles(lobby.roleConfiguration).map((role) => (
                      <li
                        className={NIGHT_STAGE_ROLE[lobby.nightStage ?? "wolf"] === role ? "is-active" : undefined}
                        key={role}
                      >
                        {roleLabels[role]}
                      </li>
                    ))}
                  </ul>
                </div>

              </section>
            ) : null}

            {isDayPanel ? (
              <section className="host-day-panel" data-testid="host-day-panel">
                {!speakingPhase ? (
                  lobby.phase === "day-vote" ? (
                    <div className="host-vote-spotlight">
                      <p className="eyebrow">玩家投票中</p>
                      <h2>投票确认 {lobby.dayState?.voteProgress?.confirmed ?? 0} / {lobby.dayState?.voteProgress?.total ?? 0}</h2>
                      <p>投票结束后短暂展示完整票型。</p>
                    </div>
                  ) : (
                    <h2 className="host-vote-result-title">
                      {lobby.dayState?.hunterPending
                        ? "等待猎人完成技能"
                        : lobby.dayState?.voteResult?.exiledPlayer
                          ? `${lobby.dayState.voteResult.exiledPlayer.number} 号被放逐`
                          : "平票，无人放逐"}
                    </h2>
                  )
                ) : null}

                {lobby.phase === "exile-result" ? (
                  <button className="host-continue-button" type="button" onClick={continueFromExile} disabled={socket !== "connected" || game?.clock.status === "paused" || lobby.dayState?.hunterPending}>
                    <ArrowRight size={18} aria-hidden="true" />
                    {lobby.dayState?.voteResult?.exiledPlayer ? "进入放逐遗言" : "进入下一夜"}
                  </button>
                ) : null}

                <div className="host-day-details">
                  {stagePrefs.showChat ? (
                    speakingPhase ? (
                      <section className="host-chat-log host-chat-live" aria-label="公开文字发言">
                        <header>
                          <strong>公开发言记录</strong>
                          <small>{lobby.publicChat.messages.length} 条</small>
                        </header>
                        <ChatTimeline messages={lobby.publicChat.messages} emptyText="还没有公开发言。" />
                      </section>
                    ) : (
                      <details className="host-chat-fold">
                        <summary>
                          公开文字发言 · {lobby.publicChat.messages.length} 条
                        </summary>
                        <section className="host-chat-log" aria-label="公开文字发言">
                          <ChatTimeline messages={lobby.publicChat.messages} emptyText="本局还没有公开文字发言。" />
                        </section>
                      </details>
                    )
                  ) : null}
                  {lobby.phase === "exile-result" ? null : (
                    <PlayerOrbit
                      players={lobby.players}
                      currentId={currentSpeaker?.id}
                      doneIds={currentSpeakerIndex > 0 ? speechOrder.slice(0, currentSpeakerIndex).map((player) => player.id) : []}
                      label={`圆桌发言顺序，共 ${lobby.players.length} 位玩家，本轮 ${speechOrder.length} 位发言${currentSpeaker ? `，当前 ${currentSpeaker.number} 号 ${currentSpeaker.nickname}` : ""}`}
                    />
                  )}
                </div>
              </section>
            ) : null}

            </div>

            {lobby.phase === "dawn" ? (
              <DawnNews
                dayNumber={day?.dayNumber ?? 1}
                deaths={lobby.dawnResult?.deaths ?? []}
                aliveCount={lobby.players.filter((player) => player.alive).length}
                totalPlayers={lobby.players.length}
                players={lobby.players}
                hunterPending={Boolean(day?.hunterPending)}
                clock={game?.clock ?? null}
              />
            ) : null}

            {isActivePhase && game ? (
              <div className="host-controls-drawer">
                <div className="host-controls-bar">
                  <div className="phase-controls">
                    {projectionMode ? (
                      <button className="projection-exit-control" type="button" onClick={toggleProjectionMode}>
                        <Minimize2 size={16} aria-hidden="true" />
                        退出投屏
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={game.clock.status === "paused" ? resumePhase : pausePhase}
                      disabled={socket !== "connected" || !["running", "paused"].includes(game.clock.status)}
                    >
                      {game.clock.status === "paused" ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
                      {game.clock.status === "paused" ? "继续" : "暂停"}
                    </button>
                    <button
                      type="button"
                      title="减少 15 秒"
                      aria-label="减少 15 秒"
                      onClick={() => adjustPhaseTime(-15_000)}
                      disabled={socket !== "connected" || !["running", "paused"].includes(game.clock.status)}
                    >
                      <CircleMinus size={16} aria-hidden="true" />
                      15 秒
                    </button>
                    <button
                      type="button"
                      title="增加 15 秒"
                      aria-label="增加 15 秒"
                      onClick={() => adjustPhaseTime(15_000)}
                      disabled={socket !== "connected" || !["running", "paused"].includes(game.clock.status)}
                    >
                      <CirclePlus size={16} aria-hidden="true" />
                      15 秒
                    </button>
                    <button
                      className="force-end-control"
                      type="button"
                      onClick={() => window.confirm("确定要终止整局游戏吗？终止后将公开全部身份和对局记录。") && forceEndPhase()}
                      disabled={socket !== "connected" || !lobby || ["lobby", "game-over"].includes(lobby.phase)}
                    >
                      <X size={16} aria-hidden="true" />
                      终止对局
                    </button>
                    {lobby.phase === "first-night" || ["last-words", "day-speech", "day-vote"].includes(lobby.phase) ? (
                      <button
                        className="force-end-control"
                        type="button"
                        onClick={() => {
                          const night = lobby.phase === "first-night";
                          const message = night ? "确定跳过当前夜晚阶段并采用默认结果吗？" : "确定跳过当前白天阶段吗？";
                          if (!window.confirm(message)) return;
                          if (night) skipNightPhase();
                          else skipDayPhase();
                        }}
                        disabled={socket !== "connected" || !["running", "paused"].includes(game.clock.status)}
                      >
                        <ArrowRight size={16} aria-hidden="true" />
                        跳过当前阶段
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}
          </header>
        ) : null}

        {lobby?.phase === "game-over" && lobby.gameResult ? (
          <GameOverPanel result={lobby.gameResult} publicMessages={lobby.publicChat.messages} hostActions={{ playAgain, returnToLobby }} />
        ) : null}

        {lobby ? (
          <div className="lobby-grid">
            {lobby.phase === "lobby" ? (
              <section className="join-station" aria-labelledby="join-title">
                <div className="section-title">
                  <span className="section-icon">
                    <Smartphone size={19} aria-hidden="true" />
                  </span>
                  <div>
                    <h2 id="join-title">扫码加入</h2>
                    <p>手机连接同一 Wi-Fi 后扫描</p>
                  </div>
                </div>

                <div className="qr-frame" data-testid="join-qr">
                  <QrCode value={lobby.joinUrl} />
                </div>

                <div className="join-address">
                  <span>局域网地址</span>
                  <code>{new URL(lobby.joinUrl).host}</code>
                </div>
                <div className="join-tools">
                  <button className="icon-command" type="button" onClick={() => void copyJoinUrl()} title="复制加入链接">
                    <Copy size={18} aria-hidden="true" />
                    <span>{copied ? "已复制" : "复制链接"}</span>
                  </button>
                  <button className="icon-command" type="button" onClick={refreshJoin} title="刷新二维码">
                    <RefreshCw size={18} aria-hidden="true" />
                    <span>刷新二维码</span>
                  </button>
                </div>
                {copyFailed ? (
                  <div className="copy-fallback">
                    <p role="status">浏览器无法自动复制，请选中下方完整链接后手动复制。</p>
                    <label htmlFor="manual-join-url">完整加入链接</label>
                    <input id="manual-join-url" readOnly value={lobby.joinUrl} onFocus={(event) => event.currentTarget.select()} />
                  </div>
                ) : null}
              </section>
            ) : null}

            <section className="roster" aria-labelledby="roster-title">
              <div className="roster-header">
                <div className="section-title">
                  <span className="section-icon">
                    <UsersRound size={19} aria-hidden="true" />
                  </span>
                  <div>
                    <h1 id="roster-title">玩家名册</h1>
                    <p>{lobby.phase === "lobby" ? "拖拽卡片可调整座位顺序。" : "玩家状态实时同步。"}</p>
                  </div>
                </div>
                <strong className="player-count" data-testid="player-count">
                  {lobby.players.length}
                </strong>
              </div>

              {lobby.takeoverRequests.length > 0 ? (
                <div className="takeover-queue" role="region" aria-label="设备接管申请">
                  {lobby.takeoverRequests.map((request) => (
                    <div className="takeover-request" key={request.id} data-testid="takeover-request">
                      <span>
                        <Smartphone size={17} aria-hidden="true" />
                      </span>
                      <p>
                        <strong>{request.nickname}</strong>
                        <small>申请在新设备上接管</small>
                      </p>
                      <button type="button" className="approve-button" onClick={() => resolveTakeover(request.id, true)} title="批准设备接管">
                        <Check size={17} aria-hidden="true" />
                      </button>
                      <button type="button" onClick={() => resolveTakeover(request.id, false)} title="拒绝设备接管">
                        <X size={17} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}

              {lobby.phase === "lobby" ? (
                <HostBotControls
                  players={lobby.players}
                  connected={socket === "connected"}
                  targetPlayerCount={targetPlayerCount}
                  onAddBot={addBot}
                  onFillBots={fillBots}
                />
              ) : null}

              <div className="roster-list">
                {lobby.players.length === 0 ? (
                  <div className="empty-roster">
                    <UsersRound size={29} aria-hidden="true" />
                    <p>等待玩家扫码加入</p>
                    <div className="empty-seats" aria-hidden="true">
                      {[1, 2, 3, 4, 5, 6].map((seat) => (
                        <span key={seat}>{String(seat).padStart(2, "0")}</span>
                      ))}
                    </div>
                  </div>
                ) : (
                  lobby.players.map((player) => (
                    <article
                      className={`roster-row${!player.alive ? " is-dead" : ""}${currentSpeaker?.id === player.id ? " is-current-speaker" : ""}${draggingPlayerId === player.id ? " is-dragging" : ""}${dragOverPlayerId === player.id && draggingPlayerId !== player.id ? " is-drag-over" : ""}`}
                      key={player.id}
                      data-testid="host-player"
                      data-nickname={player.nickname}
                      draggable={lobby.phase === "lobby"}
                      onDragStart={(event) => {
                        if (lobby.phase !== "lobby") return;
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", player.id);
                        setDraggingPlayerId(player.id);
                      }}
                      onDragOver={(event) => {
                        if (lobby.phase !== "lobby") return;
                        const draggedId = draggingPlayerId ?? event.dataTransfer.getData("text/plain");
                        if (!draggedId || draggedId === player.id) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                        if (dragOverPlayerId !== player.id) setDragOverPlayerId(player.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverPlayerId === player.id) setDragOverPlayerId(null);
                      }}
                      onDrop={(event) => {
                        if (lobby.phase !== "lobby") return;
                        event.preventDefault();
                        finishReorder(player.id, draggingPlayerId ?? event.dataTransfer.getData("text/plain"));
                      }}
                      onDragEnd={() => {
                        setDraggingPlayerId(null);
                        setDragOverPlayerId(null);
                      }}
                    >
                      {lobby.phase === "lobby" ? (
                        <>
                          <span className="seat-number">{String(player.number).padStart(2, "0")}</span>
                          <span className="host-roster-avatar" aria-hidden="true">
                            <span>{Array.from(player.nickname)[0] ?? String(player.number)}</span>
                          </span>
                          <span className="player-name">
                            <span className="player-name-text">{player.nickname}</span>
                            {player.controller === "bot" ? <BotBadge /> : null}
                          </span>
                          {player.controller === "bot" ? null : (
                            <span className={`presence presence-${player.connection}`}>
                              <i />
                              {player.connection === "online"
                                ? "在线"
                                : player.connection === "reconnecting"
                                  ? "重连中"
                                  : player.connection === "departed"
                                    ? "已离场"
                                    : "离线"}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="host-roster-avatar" aria-hidden="true">
                          <span>{String(player.number).padStart(2, "0")}</span>
                          {!player.alive ? <PawPrint className="host-roster-paw" size={44} /> : null}
                        </span>
                      )}
                      <div className="row-actions">
                        {lobby.phase === "lobby" ? (
                          <button className="danger-button" type="button" onClick={() => removePlayer(player.id)} title="移除玩家">
                            <Trash2 size={17} aria-hidden="true" />
                          </button>
                        ) : null}
                        {!["lobby", "game-over"].includes(lobby.phase) ? (
                          <span
                            className={`life-status-badge${player.alive ? "" : " is-dead"}`}
                            aria-label={`${player.number} 号${player.nickname}${player.alive ? "存活" : "已死亡"}`}
                            title={player.alive ? "存活" : "已死亡"}
                          >
                            {player.alive ? <HeartPulse size={17} aria-hidden="true" /> : <Skull size={17} aria-hidden="true" />}
                          </span>
                        ) : null}
                      </div>
                    </article>
                  ))
                )}
              </div>

              <footer className="roster-footer">
                {lobby.players.some((player) => player.controller === "bot") ? (
                  <Bot size={17} aria-hidden="true" />
                ) : (
                  <ShieldCheck size={17} aria-hidden="true" />
                )}
                {lobby.phase === "lobby" ? "开局前不会分配或显示任何身份" : "公共屏不会显示任何玩家身份"}
              </footer>
            </section>
          </div>
        ) : (
          <div className="host-loading" role="status">
            <RefreshCw className="spin" size={24} aria-hidden="true" />
            正在创建局域网房间
          </div>
        )}

        {lobby?.phase === "lobby" ? (
          <RoleConfigurationPanel
            configuration={lobby.roleConfiguration}
            readiness={lobby.startReadiness}
            connected={socket === "connected"}
            targetPlayerCount={targetPlayerCount}
            onTargetPlayerCountChange={changeTargetPlayerCount}
            onChange={updateRoleConfiguration}
            onStart={startGame}
          />
        ) : null}
      </section>
      <HostStageCues
        connected={socket === "connected"}
        phase={phase}
        nightStage={lobby?.nightStage}
        verdict={voteReveal.announcing ? voteRevealKey : null}
        targetNumber={day?.voteResult?.exiledPlayer?.number ?? null}
      />
    </main>
  );
}
