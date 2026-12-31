import { Pause, WifiOff } from "lucide-react";

export function PlayerStatusBanner({ connected, paused }: { connected: boolean; paused: boolean }) {
  if (connected && !paused) return null;
  return (
    <div className="player-status-banners" role="status" aria-live="polite">
      {!connected ? (
        <div className="player-state-banner is-danger">
          <WifiOff size={16} aria-hidden="true" />
          连接中断，正在重连…
        </div>
      ) : null}
      {paused ? (
        <div className="player-state-banner">
          <Pause size={16} aria-hidden="true" />
          主机已暂停计时，暂不能操作
        </div>
      ) : null}
    </div>
  );
}
