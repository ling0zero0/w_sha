import { Moon, Sparkles } from "lucide-react";

export function VillageEmblem() {
  return (
    <div className="village-emblem" aria-hidden="true">
      <span className="village-emblem-orbit" />
      <Moon size={38} strokeWidth={1} />
      <Sparkles className="village-emblem-star" size={14} strokeWidth={1.5} />
    </div>
  );
}

export function VillageInvitation() {
  return (
    <div className="village-invitation">
      <VillageEmblem />
      <p className="eyebrow">等待玩家加入</p>
    </div>
  );
}
