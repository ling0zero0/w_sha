import type { RoomPhase } from "@werewolf/shared";
import { Moon, Sparkles } from "lucide-react";

const chapters = [
  { key: "gather", label: "入席" },
  { key: "identity", label: "身份" },
  { key: "night", label: "夜幕" },
  { key: "day", label: "议事" },
  { key: "verdict", label: "裁决" },
  { key: "ending", label: "终章" }
] as const;

function chapterIndex(phase: RoomPhase | null | undefined): number {
  switch (phase) {
    case "role-reveal": return 1;
    case "first-night": return 2;
    case "dawn":
    case "last-words":
    case "day-speech": return 3;
    case "day-vote":
    case "exile-result": return 4;
    case "game-over": return 5;
    default: return 0;
  }
}

/** Only public room phases belong here; night roles and private actions stay private. */
export function ChapterProgress({ phase }: { phase: RoomPhase | null | undefined }) {
  const current = chapterIndex(phase);
  return (
    <ol className="chapter-progress" aria-label="对局篇章">
      {chapters.map((chapter, index) => (
        <li key={chapter.key} aria-current={index === current ? "step" : undefined} className={index === current ? "is-current" : ""}>
          <span className="chapter-mark" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
          <span>{chapter.label}</span>
        </li>
      ))}
    </ol>
  );
}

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
      <p className="eyebrow">暮色集结 · 静候入席</p>
      <p className="village-whisper">当夜幕落下，每个人都有一个秘密。</p>
    </div>
  );
}
