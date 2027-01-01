import type { GameResult, PublicDayState, RoomPhase } from "@werewolf/shared";

/** 每个阶段对应的村庄场景：同一座广场在月夜、深夜、破晓、白天与结局下的不同光线。 */
export const sceneKeys = ["waiting-hall", "deep-night", "dawn-village", "day-square", "good-victory", "wolf-victory"] as const;
export type SceneKey = (typeof sceneKeys)[number];
export type SceneOutcome = NonNullable<GameResult>["outcome"];

export const CHAPTERS = [
  { key: "gather", label: "加入" },
  { key: "identity", label: "身份" },
  { key: "night", label: "夜间" },
  { key: "day", label: "议事" },
  { key: "verdict", label: "投票" },
  { key: "ending", label: "结算" }
] as const;

export type StageKind = "lobby" | "identity" | "night" | "dawn" | "speech" | "vote" | "result" | "over";

export type PhasePresentation = {
  phase: RoomPhase;
  /** 公共屏大标题 / 精确阶段名，不包含任何角色或夜间细分阶段。 */
  label: string;
  /** 帮助玩家理解当前阶段该做什么。 */
  narration: string;
  /** 大章序号（0-5），对应 CHAPTERS。 */
  chapterIndex: number;
  chapterLabel: string;
  kind: StageKind;
  scene: SceneKey;
  /** 与本阶段对应的 game-icons SVG（已本地化，用于 CSS mask 着色）。 */
  icon: string;
};

const presentations: Record<RoomPhase, Omit<PhasePresentation, "scene" | "chapterIndex" | "chapterLabel">> = {
  lobby: { phase: "lobby", label: "等待玩家加入", narration: "玩家加入后，主持人可以配置并开始游戏。", kind: "lobby", icon: "village" },
  "role-reveal": { phase: "role-reveal", label: "玩家确认身份", narration: "请在手机上查看并确认个人身份。", kind: "identity", icon: "drama-masks" },
  "first-night": { phase: "first-night", label: "夜间行动进行中", narration: "请在手机上完成夜间行动，等待其他玩家。", kind: "night", icon: "moon" },
  dawn: { phase: "dawn", label: "天亮了", narration: "请查看昨夜结果，再开始讨论。", kind: "dawn", icon: "sunrise" },
  "last-words": { phase: "last-words", label: "第一夜遗言", narration: "请死亡玩家完成最后发言。", kind: "speech", icon: "scroll-unfurled" },
  "day-speech": { phase: "day-speech", label: "白天发言", narration: "请按顺序发言。", kind: "speech", icon: "public-speaker" },
  "day-vote": { phase: "day-vote", label: "放逐投票", narration: "请选择一位玩家投票，或按主持人提示弃票。", kind: "vote", icon: "vote" },
  "exile-result": { phase: "exile-result", label: "放逐结果", narration: "请查看死亡玩家和遗言安排。", kind: "result", icon: "gavel" },
  "game-over": { phase: "game-over", label: "对局结束", narration: "请查看获胜阵营、身份和对局记录。", kind: "over", icon: "laurel-crown" }
};

const phaseChapter: Record<RoomPhase, number> = {
  lobby: 0,
  "role-reveal": 1,
  "first-night": 2,
  dawn: 3,
  "last-words": 3,
  "day-speech": 3,
  "day-vote": 4,
  "exile-result": 4,
  "game-over": 5
};

export function chapterIndexForPhase(phase: RoomPhase | null | undefined): number {
  return phase ? phaseChapter[phase] : 0;
}

export function sceneForPhase(phase: RoomPhase | null | undefined, outcome?: SceneOutcome | null): SceneKey {
  if (phase === "game-over") {
    if (outcome === "wolf-win") return "wolf-victory";
    if (outcome === "good-win") return "good-victory";
    if (outcome === "terminated") return "deep-night";
    return "dawn-village";
  }

  switch (phase) {
    case "role-reveal":
    case "first-night":
      return "deep-night";
    case "dawn":
      return "dawn-village";
    case "last-words":
    case "day-speech":
    case "day-vote":
    case "exile-result":
      return "day-square";
    case "lobby":
    default:
      return "waiting-hall";
  }
}

export function phaseIconSrc(phase: RoomPhase | null | undefined): string {
  const icon = (phase ? presentations[phase] : presentations.lobby).icon;
  return `/assets/icons/ui/${icon}.svg`;
}

export function sceneNarration(phase: RoomPhase | null | undefined): string {
  return phase ? presentations[phase].narration : presentations.lobby.narration;
}

export function getPhasePresentation(
  phase: RoomPhase | null | undefined,
  outcome?: SceneOutcome | null,
  dayState?: PublicDayState
): PhasePresentation {
  const resolved = phase ?? "lobby";
  const base = presentations[resolved];
  const chapterIndex = chapterIndexForPhase(resolved);
  return {
    ...base,
    label: resolved === "last-words" && dayState?.voteResult?.exiledPlayer ? "放逐遗言" : base.label,
    chapterIndex,
    chapterLabel: CHAPTERS[chapterIndex]?.label ?? CHAPTERS[0].label,
    scene: sceneForPhase(resolved, outcome)
  };
}
