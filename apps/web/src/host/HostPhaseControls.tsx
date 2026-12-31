import { ArrowRight, CircleMinus, CirclePlus, Minimize2, Pause, Play, X } from "lucide-react";
import type { PublicGameState, RoomPhase } from "@werewolf/shared";

export function HostPhaseControls({
  game,
  phase,
  connected,
  projectionMode,
  onExitProjection,
  onPause,
  onResume,
  onAdjustTime,
  onForceEnd,
  onSkipNight,
  onSkipDay
}: {
  game: PublicGameState;
  phase: RoomPhase;
  connected: boolean;
  projectionMode: boolean;
  onExitProjection: () => void;
  onPause: () => void;
  onResume: () => void;
  onAdjustTime: (deltaMs: number) => void;
  onForceEnd: () => void;
  onSkipNight: () => void;
  onSkipDay: () => void;
}) {
  const canControlClock = connected && ["running", "paused"].includes(game.clock.status);
  const canSkip = phase === "first-night" || ["last-words", "day-speech", "day-vote"].includes(phase);
  return (
    <div className="host-controls-drawer">
      <div className="host-controls-bar">
        <div className="phase-controls">
          {projectionMode ? (
            <button className="projection-exit-control" type="button" onClick={onExitProjection}>
              <Minimize2 size={16} aria-hidden="true" />
              退出投屏
            </button>
          ) : null}
          <button type="button" onClick={game.clock.status === "paused" ? onResume : onPause} disabled={!canControlClock}>
            {game.clock.status === "paused" ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
            {game.clock.status === "paused" ? "继续" : "暂停"}
          </button>
          <button type="button" title="减少 15 秒" aria-label="减少 15 秒" onClick={() => onAdjustTime(-15_000)} disabled={!canControlClock}>
            <CircleMinus size={16} aria-hidden="true" />
            15 秒
          </button>
          <button type="button" title="增加 15 秒" aria-label="增加 15 秒" onClick={() => onAdjustTime(15_000)} disabled={!canControlClock}>
            <CirclePlus size={16} aria-hidden="true" />
            15 秒
          </button>
          <button
            className="force-end-control"
            type="button"
            onClick={() => window.confirm("确定要终止整局游戏吗？终止后将公开全部身份和对局记录。") && onForceEnd()}
            disabled={!connected || ["lobby", "game-over"].includes(phase)}
          >
            <X size={16} aria-hidden="true" />
            终止对局
          </button>
          {canSkip ? (
            <button
              className="force-end-control"
              type="button"
              onClick={() => {
                const night = phase === "first-night";
                const message = night ? "确定跳过当前夜晚阶段并采用默认结果吗？" : "确定跳过当前白天阶段吗？";
                if (!window.confirm(message)) return;
                if (night) onSkipNight();
                else onSkipDay();
              }}
              disabled={!canControlClock}
            >
              <ArrowRight size={16} aria-hidden="true" />
              跳过当前阶段
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
