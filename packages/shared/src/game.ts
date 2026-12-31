import { z } from "zod";
import { chatMessageSchema } from "./chat.js";
import { lobbyPlayerSchema, playerIdSchema, roleSchema, wolfVoteTargetSchema } from "./domain.js";

export const daySkillKindSchema = z.enum(["self-explode", "duel"]);
export type DaySkillKind = z.infer<typeof daySkillKindSchema>;

export const nightCandidateSchema = lobbyPlayerSchema.pick({
  id: true,
  number: true,
  nickname: true
});

export const privateRoleSchema = z.object({
  role: roleSchema,
  confirmed: z.boolean(),
  wolfTeammates: z.array(nightCandidateSchema)
});
export type PrivateRole = z.infer<typeof privateRoleSchema>;

export const gravekeeperInsightSchema = z.enum(["not-yet", "no-exile", "wolf", "good"]);
export type GravekeeperInsight = z.infer<typeof gravekeeperInsightSchema>;

export const wolfChatMessageSchema = z.object({
  id: z.uuid(),
  sender: nightCandidateSchema,
  kind: z.enum(["text", "quick", "target-suggestion"]),
  text: z.string().min(1).max(80),
  target: nightCandidateSchema.nullable(),
  createdAt: z.iso.datetime()
});
export type WolfChatMessage = z.infer<typeof wolfChatMessageSchema>;

export const privateWolfActionSchema = z.object({
  candidates: z.array(nightCandidateSchema),
  target: wolfVoteTargetSchema,
  confirmed: z.boolean(),
  locked: z.boolean(),
  rejected: z.boolean().optional(),
  chatEnabled: z.boolean(),
  messages: z.array(chatMessageSchema)
});
export type PrivateWolfAction = z.infer<typeof privateWolfActionSchema>;

export const privateSeerActionSchema = z.object({
  active: z.boolean(),
  candidates: z.array(nightCandidateSchema),
  inspectedPlayer: nightCandidateSchema.nullable(),
  result: z.enum(["wolf", "good"]).nullable()
});
export type PrivateSeerAction = z.infer<typeof privateSeerActionSchema>;

export const seerInsightSchema = z.object({
  inspectedPlayer: nightCandidateSchema,
  result: z.enum(["wolf", "good"])
});
export type SeerInsight = z.infer<typeof seerInsightSchema>;

export const witchActionChoiceSchema = z.enum(["none", "save", "poison"]);
export type WitchActionChoice = z.infer<typeof witchActionChoiceSchema>;

export const privateWitchActionSchema = z.object({
  active: z.boolean(),
  attackedPlayer: nightCandidateSchema.nullable(),
  antidoteAvailable: z.boolean(),
  poisonAvailable: z.boolean(),
  poisonCandidates: z.array(nightCandidateSchema),
  submitted: z.boolean()
});
export type PrivateWitchAction = z.infer<typeof privateWitchActionSchema>;

export const privateGuardActionSchema = z
  .object({
    active: z.boolean(),
    candidates: z.array(nightCandidateSchema),
    protectedPlayer: nightCandidateSchema.nullable(),
    submitted: z.boolean()
  })
  .strict();
export type PrivateGuardAction = z.infer<typeof privateGuardActionSchema>;

export const privateHunterActionSchema = z
  .object({
    active: z.boolean(),
    candidates: z.array(nightCandidateSchema),
    shotPlayer: nightCandidateSchema.nullable(),
    submitted: z.boolean()
  })
  .strict();
export type PrivateHunterAction = z.infer<typeof privateHunterActionSchema>;

export const privateDaySkillActionSchema = z
  .object({
    active: z.boolean(),
    kind: daySkillKindSchema.nullable(),
    targetCandidates: z.array(nightCandidateSchema),
    used: z.boolean()
  })
  .strict();
export type PrivateDaySkillAction = z.infer<typeof privateDaySkillActionSchema>;

export const dawnResultSchema = z
  .object({
    deaths: z.array(nightCandidateSchema)
  })
  .nullable();
export type DawnResult = z.infer<typeof dawnResultSchema>;

export const gameRecordSchema = z.object({
  type: z.enum(["death", "seer-inspection", "witch-action", "guard-action", "hunter-shot", "idiot-reveal", "day-vote", "day-action", "host-intervention"]),
  day: z.number().int().positive(),
  detail: z.string().min(1)
});
export type GameRecord = z.infer<typeof gameRecordSchema>;

export const daySkillUseSchema = z
  .object({
    playerId: playerIdSchema,
    kind: daySkillKindSchema,
    targetId: playerIdSchema,
    day: z.number().int().positive()
  })
  .strict();
export type DaySkillUse = z.infer<typeof daySkillUseSchema>;

export const gameResultSchema = z
  .object({
    outcome: z.enum(["good-win", "wolf-win", "draw", "terminated"]),
    revealedPlayers: z.array(
      nightCandidateSchema.extend({
        role: roleSchema,
        alive: z.boolean(),
        departed: z.boolean().default(false)
      })
    ),
    records: z.array(gameRecordSchema)
  })
  .nullable();
export type GameResult = z.infer<typeof gameResultSchema>;

export const publicVoteProgressSchema = z.object({
  confirmed: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  /**
   * 仅主机公共屏视图携带：每位存活玩家的实时投票状态。
   * 玩家端视图保留为 undefined，避免投票期间向手机泄露其他玩家选择。
   */
  votes: z
    .array(
      z.object({
        voter: nightCandidateSchema,
        eligible: z.boolean(),
        confirmed: z.boolean(),
        target: nightCandidateSchema.nullable()
      })
    )
    .optional()
});
export type PublicVoteProgress = z.infer<typeof publicVoteProgressSchema>;

export const publicVoteRecordSchema = z.object({
  dayNumber: z.number().int().positive(),
  ballots: z.array(
    z.object({
      voter: nightCandidateSchema,
      target: nightCandidateSchema.nullable()
    })
  ),
  exiledPlayer: nightCandidateSchema.nullable()
});
export type PublicVoteRecord = z.infer<typeof publicVoteRecordSchema>;

export const publicDayStateSchema = z
  .object({
    dayNumber: z.number().int().positive().default(1),
    alivePlayerIds: z.array(playerIdSchema),
    revealedIdiot: nightCandidateSchema.nullable(),
    hunterPending: z.boolean(),
    currentSpeaker: nightCandidateSchema.nullable(),
    speechOrder: z.array(nightCandidateSchema),
    voteProgress: publicVoteProgressSchema.nullable(),
    voteHistory: z.array(publicVoteRecordSchema).optional(),
    voteResult: z
      .object({
        ballots: z.array(
          z.object({
            voter: nightCandidateSchema,
            target: nightCandidateSchema.nullable()
          })
        ),
        exiledPlayer: nightCandidateSchema.nullable(),
        turnout: z
          .object({
            confirmed: z.number().int().nonnegative(),
            total: z.number().int().nonnegative()
          })
          .optional()
      })
      .nullable()
  })
  .nullable();
export type PublicDayState = z.infer<typeof publicDayStateSchema>;

export const dayVoteTargetSchema = z.union([playerIdSchema, z.literal("abstain")]).nullable();
export type DayVoteTarget = z.infer<typeof dayVoteTargetSchema>;

export const privateDayVoteSchema = z
  .object({
    eligible: z.boolean(),
    candidates: z.array(nightCandidateSchema),
    target: dayVoteTargetSchema,
    confirmed: z.boolean()
  })
  .nullable();
export type PrivateDayVote = z.infer<typeof privateDayVoteSchema>;

export const clockStatusSchema = z.enum(["idle", "running", "paused", "ended"]);
export type ClockStatus = z.infer<typeof clockStatusSchema>;

export const publicPhaseClockSchema = z.object({
  status: clockStatusSchema,
  deadlineAt: z.iso.datetime().nullable(),
  remainingMs: z.number().int().nonnegative()
});
export type PublicPhaseClock = z.infer<typeof publicPhaseClockSchema>;

export const hostInterventionTypeSchema = z.enum(["pause", "resume", "adjust-time", "force-end", "skip-phase", "depart-player", "correct-life"]);
export type HostInterventionType = z.infer<typeof hostInterventionTypeSchema>;

export const publicHostInterventionSchema = z.object({
  id: z.uuid(),
  type: hostInterventionTypeSchema,
  createdAt: z.iso.datetime(),
  detail: z.string().min(1)
});
export type PublicHostIntervention = z.infer<typeof publicHostInterventionSchema>;

export const publicGameStateSchema = z.object({
  revision: z.number().int().nonnegative(),
  clock: publicPhaseClockSchema,
  interventions: z.array(publicHostInterventionSchema)
});
export type PublicGameState = z.infer<typeof publicGameStateSchema>;
