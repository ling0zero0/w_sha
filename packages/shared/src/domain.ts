import { z } from "zod";
import { aiBotProfileIdSchema } from "./ai.js";

export const roomCodeSchema = z.string().regex(/^\d{6}$/);
export type RoomCode = z.infer<typeof roomCodeSchema>;

export const joinTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{32,128}$/);
export type JoinToken = z.infer<typeof joinTokenSchema>;

export const playerIdSchema = z.uuid();
export type PlayerId = z.infer<typeof playerIdSchema>;

export const nicknameSchema = z.string().trim().min(1).max(12);
export type Nickname = z.infer<typeof nicknameSchema>;

export const playerConnectionSchema = z.enum(["online", "reconnecting", "offline", "departed"]);
export type PlayerConnection = z.infer<typeof playerConnectionSchema>;

export const playerControllerSchema = z.enum(["human", "bot"]).default("human");
export type PlayerController = z.infer<typeof playerControllerSchema>;

export const botKindSchema = z.enum(["deterministic", "llm"]);
export type BotKind = z.infer<typeof botKindSchema>;

export const botConfigurationSchema = z.union([
  z
    .object({
      controller: z.literal("human"),
      botKind: z.null(),
      botProfileId: z.null()
    })
    .strict(),
  z
    .object({
      controller: z.literal("bot"),
      botKind: z.literal("deterministic"),
      botProfileId: z.null()
    })
    .strict(),
  z
    .object({
      controller: z.literal("bot"),
      botKind: z.literal("llm"),
      botProfileId: aiBotProfileIdSchema
    })
    .strict()
]);
export type BotConfiguration = z.infer<typeof botConfigurationSchema>;

export const chatModeSchema = z.enum(["ordered", "open"]).default("ordered");
export type ChatMode = z.infer<typeof chatModeSchema>;

export const reconnectTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{32,128}$/);
export type ReconnectToken = z.infer<typeof reconnectTokenSchema>;

const lobbyPlayerBaseSchema = z.object({
  id: playerIdSchema,
  number: z.number().int().positive(),
  nickname: nicknameSchema,
  connection: playerConnectionSchema,
  alive: z.boolean().default(true),
  controller: playerControllerSchema,
  botKind: botKindSchema.nullable().default(null),
  botProfileId: aiBotProfileIdSchema.nullable().default(null)
});

export const lobbyPlayerSchema = lobbyPlayerBaseSchema.superRefine((player, context) => {
  const configuration = {
    controller: player.controller,
    botKind: player.botKind,
    botProfileId: player.botProfileId
  };
  if (!botConfigurationSchema.safeParse(configuration).success) {
    context.addIssue({
      code: "custom",
      path: ["botProfileId"],
      message: "controller, botKind, and botProfileId must describe a valid player controller"
    });
  }
});
lobbyPlayerSchema.pick = lobbyPlayerBaseSchema.pick.bind(lobbyPlayerBaseSchema);
export type LobbyPlayer = z.infer<typeof lobbyPlayerSchema>;

export const roomPhaseSchema = z.enum(["lobby", "role-reveal", "first-night", "dawn", "last-words", "day-speech", "day-vote", "exile-result", "game-over"]);
export type RoomPhase = z.infer<typeof roomPhaseSchema>;

export const lobbyViewBaseSchema = z.object({
  phase: roomPhaseSchema,
  roomCode: roomCodeSchema,
  revision: z.number().int().nonnegative(),
  players: z.array(lobbyPlayerSchema),
  chatMode: chatModeSchema,
  revealedIdiotId: playerIdSchema.nullable().default(null),
  revealedHunterId: playerIdSchema.nullable().default(null)
});

export const takeoverRequestSchema = z.object({
  id: z.uuid(),
  playerId: playerIdSchema,
  nickname: nicknameSchema,
  requestedAt: z.iso.datetime()
});
export type TakeoverRequest = z.infer<typeof takeoverRequestSchema>;

export const roleSchema = z.enum(["wolf", "wolf-king", "white-wolf-king", "villager", "seer", "witch", "guard", "hunter", "idiot", "gravekeeper", "knight"]);
export type Role = z.infer<typeof roleSchema>;

export const roleFactionSchema = z.enum(["wolf", "good"]);
export type RoleFaction = z.infer<typeof roleFactionSchema>;

const roleFactionByRole: Record<Role, RoleFaction> = {
  wolf: "wolf",
  "wolf-king": "wolf",
  "white-wolf-king": "wolf",
  villager: "good",
  seer: "good",
  witch: "good",
  guard: "good",
  hunter: "good",
  idiot: "good",
  gravekeeper: "good",
  knight: "good"
};

const godRoles: ReadonlySet<Role> = new Set(["seer", "witch", "guard", "hunter", "idiot", "gravekeeper", "knight"]);

export function getRoleFaction(role: Role | null | undefined): RoleFaction | null {
  return role == null ? null : roleFactionByRole[role];
}

export function isWolfRole(role: Role | null | undefined): boolean {
  return getRoleFaction(role) === "wolf";
}

export function isGodRole(role: Role | null | undefined): boolean {
  return role != null && godRoles.has(role);
}

export const winConditionSchema = z.enum(["slaughter-side", "slaughter-city"]);
export type WinCondition = z.infer<typeof winConditionSchema>;
export const DEFAULT_WIN_CONDITION: WinCondition = "slaughter-side";

export const roleConfigurationSchema = z
  .object({
    wolf: z.number().int().nonnegative().safe(),
    wolfKing: z.number().int().min(0).max(1).optional(),
    whiteWolfKing: z.number().int().min(0).max(1).optional(),
    villager: z.number().int().nonnegative().safe(),
    seer: z.number().int().min(0).max(1),
    witch: z.number().int().min(0).max(1),
    guard: z.number().int().min(0).max(1).default(0),
    hunter: z.number().int().min(0).max(1).default(0),
    idiot: z.number().int().min(0).max(1).default(0),
    gravekeeper: z.number().int().min(0).max(1).default(0),
    knight: z.number().int().min(0).max(1).optional(),
    winCondition: winConditionSchema.optional()
  })
  .strict();
export type RoleConfigurationInput = z.input<typeof roleConfigurationSchema>;
export type NormalizedRoleConfiguration = z.output<typeof roleConfigurationSchema>;
export type RoleConfiguration = NormalizedRoleConfiguration;

export const startReadinessIssueCodeSchema = z.enum(["WOLF_REQUIRED", "VILLAGER_REQUIRED", "GOD_REQUIRED", "ROLE_TOTAL_MISMATCH"]);
export type StartReadinessIssueCode = z.infer<typeof startReadinessIssueCodeSchema>;

export const startReadinessIssueSchema = z.object({
  code: startReadinessIssueCodeSchema,
  message: z.string().min(1)
});
export type StartReadinessIssue = z.infer<typeof startReadinessIssueSchema>;

export const startReadinessSchema = z.object({
  ready: z.boolean(),
  participantCount: z.number().int().nonnegative(),
  configuredRoleCount: z.number().int().nonnegative(),
  issues: z.array(startReadinessIssueSchema)
});
export type StartReadiness = z.infer<typeof startReadinessSchema>;

export const roleConfirmationProgressSchema = z.object({
  confirmed: z.number().int().nonnegative(),
  total: z.number().int().nonnegative()
});
export type RoleConfirmationProgress = z.infer<typeof roleConfirmationProgressSchema>;

export const wolfVoteTargetSchema = z.union([playerIdSchema, z.literal("no-kill")]).nullable();
export type WolfVoteTarget = z.infer<typeof wolfVoteTargetSchema>;

export const nightProgressSchema = z
  .object({
    stage: z.literal("night-action"),
    confirmed: z.number().int().nonnegative(),
    required: z.number().int().nonnegative(),
    locked: z.boolean()
  })
  .nullable();
export type NightProgress = z.infer<typeof nightProgressSchema>;

export const timedStageSchema = z.enum([
  "role-reveal",
  "wolf",
  "seer",
  "guard",
  "witch",
  "hunter",
  "dawn",
  "last-words",
  "day-speech",
  "day-vote",
  "exile-result"
]);
export type TimedStage = z.infer<typeof timedStageSchema>;

export const PHASE_DURATION_MIN_SECONDS = 5;
export const PHASE_DURATION_MAX_SECONDS = 900;

export const DEFAULT_PHASE_DURATION_SECONDS: Record<TimedStage, number> = {
  "role-reveal": 120,
  wolf: 90,
  seer: 30,
  guard: 30,
  witch: 30,
  hunter: 30,
  dawn: 8,
  "last-words": 60,
  "day-speech": 60,
  "day-vote": 30,
  "exile-result": 8
};

/** 放逐结果展示节奏：总览 6 秒 → 票线箭头逐条播放 → 静止 3 秒后进入下一阶段。 */
export const EXILE_VOTE_SUMMARY_MS = 6_000;
export const EXILE_VOTE_HOLD_MS = 3_000;
export const EXILE_VOTE_ARROW_STEP_MS = 380;
export const EXILE_VOTE_ARROW_DRAW_MS = 420;
export const EXILE_VOTE_ARROW_HEAD_DELAY_MS = 300;
export const EXILE_VOTE_ARROW_HEAD_MS = 140;

export function exileVotePresentationMs(arrowCount: number): number {
  const arrows = Math.max(0, Math.floor(arrowCount));
  const arrowMs =
    arrows > 0
      ? (arrows - 1) * EXILE_VOTE_ARROW_STEP_MS +
        Math.max(EXILE_VOTE_ARROW_DRAW_MS, EXILE_VOTE_ARROW_HEAD_DELAY_MS + EXILE_VOTE_ARROW_HEAD_MS)
      : 0;
  return EXILE_VOTE_SUMMARY_MS + arrowMs + EXILE_VOTE_HOLD_MS;
}

export const phaseDurationSecondsSchema = z.number().int().min(PHASE_DURATION_MIN_SECONDS).max(PHASE_DURATION_MAX_SECONDS);

export const phaseDurationsSchema = z
  .object({
    "role-reveal": phaseDurationSecondsSchema,
    wolf: phaseDurationSecondsSchema,
    seer: phaseDurationSecondsSchema,
    guard: phaseDurationSecondsSchema,
    witch: phaseDurationSecondsSchema,
    hunter: phaseDurationSecondsSchema,
    dawn: phaseDurationSecondsSchema,
    "last-words": phaseDurationSecondsSchema,
    "day-speech": phaseDurationSecondsSchema,
    "day-vote": phaseDurationSecondsSchema,
    "exile-result": phaseDurationSecondsSchema
  })
  .strict();
export type PhaseDurations = z.infer<typeof phaseDurationsSchema>;
