import { MoonStar, Radio, ShieldCheck, Timer } from "lucide-react";
import type { PublicGameState, PublicPhaseClock } from "@werewolf/shared";
import { useEffect, useRef, useState } from "react";
import { formatRemainingMs, getRemainingMs } from "../phase-clock";

export const URGENT_COUNTDOWN_THRESHOLD_MS = 10_000;

export type CountdownState = "idle" | "running" | "urgent" | "paused" | "ended";

export type PhaseClockDisplayProps = {
  clock: PublicPhaseClock;
  /** 阈值：剩余时间不超过该值且正在运行时进入 urgent。 */
  urgentThresholdMs?: number;
  /** 尺寸变体：内联 / 主机投屏 / 玩家端。 */
  variant?: "inline" | "host" | "player";
  /** 保留兼容字段；倒计时不再显示进度条。 */
  showProgress?: boolean;
  /** 最后 10 秒在支持震动的设备上给出一次轻震动反馈（P2）。 */
  vibrateOnUrgent?: boolean;
  /** 仅在「当前发言人倒计时」上开启双拍心跳；其他阶段仍保留红色紧迫态与文案。 */
  heartbeatOnUrgent?: boolean;
};

export function countdownStateFor(clock: PublicPhaseClock, remainingMs: number, urgentThresholdMs: number): CountdownState {
  if (clock.status === "paused") return "paused";
  if (clock.status === "ended") return "ended";
  if (clock.status !== "running") return "idle";
  if (remainingMs <= 0) return "ended";
  return remainingMs <= urgentThresholdMs ? "urgent" : "running";
}

export function PhaseClockDisplay({
  clock,
  urgentThresholdMs = URGENT_COUNTDOWN_THRESHOLD_MS,
  variant = "inline",
  vibrateOnUrgent = false,
  heartbeatOnUrgent = true
}: PhaseClockDisplayProps) {
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (clock.status !== "running") return;
    setNowMs(Date.now());
    void clock.deadlineAt;
    const timer = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [clock.status, clock.deadlineAt]);

  const remainingMs = getRemainingMs(clock, nowMs);
  const formatted = formatRemainingMs(remainingMs);
  const state = countdownStateFor(clock, remainingMs, Math.max(0, urgentThresholdMs));
  const statusText =
    state === "urgent"
      ? "最后 10 秒"
      : state === "running"
        ? "阶段进行中"
        : state === "paused"
          ? "阶段已暂停"
          : state === "ended"
            ? clock.status === "ended"
              ? "阶段已结束"
              : "时间到"
            : "阶段计时未开始";

  const formattedRef = useRef(formatted);
  formattedRef.current = formatted;
  const previousStateRef = useRef<CountdownState | null>(null);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const previous = previousStateRef.current;
    previousStateRef.current = state;
    if (state === "urgent" && previous !== "urgent") {
      setAnnouncement(`最后 10 秒，剩余 ${formattedRef.current}`);
      if (vibrateOnUrgent && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate([120, 80, 120]);
      }
    } else if (state === "ended" && previous !== "ended") {
      setAnnouncement("时间到");
    } else if (state === "paused" && previous !== "paused") {
      setAnnouncement("阶段计时已暂停");
    } else if (state === "running" && previous === "paused") {
      setAnnouncement("阶段计时已继续");
    } else {
      setAnnouncement("");
    }
  }, [state, vibrateOnUrgent]);

  const showHeartbeat = state === "urgent" && heartbeatOnUrgent && variant !== "host";

  return (
    <div
      className={`phase-clock phase-clock-${state}${showHeartbeat ? " phase-clock-heartbeat" : ""} phase-clock-size-${variant}`}
      data-state={state}
      data-urgent={state === "urgent" ? "true" : undefined}
      data-heartbeat={showHeartbeat ? "true" : undefined}
      data-paused={state === "paused" ? "true" : undefined}
      role="timer"
      aria-label={variant === "host" ? `剩余 ${formatted}` : `${statusText}，剩余 ${formatted}`}
    >
      {variant !== "host" && (state !== "urgent" || showHeartbeat) ? (
        <div className="phase-clock-head">
          {state !== "urgent" ? (
            <span className="phase-clock-status">
              <Timer size={18} aria-hidden="true" />
              {statusText}
            </span>
          ) : null}
          {showHeartbeat ? (
            <span className="phase-clock-urgent-tag" data-testid="countdown-heartbeat-tag">
              心跳加速
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="phase-clock-body">
        <strong data-testid="phase-clock">
          {formatted.split("").map((char, index) =>
            char === ":" ? (
              <span className="phase-clock-sep" key={`sep-${index}`}>
                :
              </span>
            ) : (
              <span className="phase-clock-digit" key={`digit-${index}`}>
                {char}
              </span>
            )
          )}
        </strong>
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}

export function Brand() {
  return (
    <a className="brand" href="/" aria-label="狼人杀主机主页">
      <MoonStar size={25} strokeWidth={1.4} aria-hidden="true" />
      <span>狼人杀</span>
    </a>
  );
}

export function InterventionNotices({ game }: { game: PublicGameState }) {
  const latest = game.interventions.at(-1);
  if (!latest) return null;

  return (
    <div className="intervention-notice" aria-live="polite" data-testid="intervention-notice">
      <ShieldCheck size={17} aria-hidden="true" />
      <span>
        <small>主机操作</small>
        {latest.detail}
      </span>
    </div>
  );
}

export function HostConnectionStatus({ api, socket }: { api: "checking" | "connected" | "disconnected"; socket: "checking" | "connected" | "disconnected" }) {
  const status = api === "disconnected" || socket === "disconnected" ? "disconnected" : api === "checking" || socket === "checking" ? "checking" : "connected";
  return (
    <div className="host-statuses">
      <span className={`status-chip status-${status}`} data-testid="socket-status">
        <Radio size={15} aria-hidden="true" />
        {status === "connected" ? "实时已连接" : status === "checking" ? "实时连接中" : "实时已断开"}
      </span>
    </div>
  );
}
