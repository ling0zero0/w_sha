import type { RoomPhase } from "@werewolf/shared";
import { useEffect } from "react";

// 换阶段时回到舞台顶部，避免主机在大厅底部点“开始游戏”后停在页面中段。
export function useScrollToTopOnPhase(phase: RoomPhase | null | undefined) {
  useEffect(() => {
    if (!phase || typeof window === "undefined") return;
    window.scrollTo(0, 0);
    for (const container of document.querySelectorAll<HTMLElement>(".player-shell > .mobile-state, .player-shell > .join-layout")) {
      container.scrollTop = 0;
    }
  }, [phase]);
}
