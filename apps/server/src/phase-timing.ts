import { exileVotePresentationMs, type TimedStage } from "@werewolf/shared";

// 玩家动作完成后立即进入下一阶段，但夜晚阶段保留最少 2 秒，让行动确认和等待状态可见。
const immediateCompletionStages: ReadonlySet<TimedStage> = new Set([
  "role-reveal",
  "wolf",
  "seer",
  "guard",
  "witch",
  "hunter",
  "last-words",
  "day-speech",
  "day-vote"
]);

const nightStages: ReadonlySet<TimedStage> = new Set(["wolf", "seer", "guard", "witch"]);
export const NIGHT_STAGE_MINIMUM_MS = 2_000;

export interface StageTiming {
  minimumMs: number;
  maximumMs: number;
}

export function resolveStageTiming(input: {
  stage: TimedStage;
  configuredMs: number;
  exileArrowCount?: number | undefined;
  override?: StageTiming | undefined;
}): StageTiming {
  if (input.override) return input.override;
  let maximumMs = input.configuredMs;
  if (input.stage === "exile-result") {
    // 放逐结果必须在「总览 6s + 票线动画 + 静止 3s」全部播完后才进入下一阶段。
    maximumMs = Math.max(maximumMs, exileVotePresentationMs(input.exileArrowCount ?? 0));
  }
  if (!immediateCompletionStages.has(input.stage)) {
    return { minimumMs: maximumMs, maximumMs };
  }
  const minimumMs = nightStages.has(input.stage) ? Math.min(NIGHT_STAGE_MINIMUM_MS, maximumMs) : 0;
  return { minimumMs, maximumMs };
}
