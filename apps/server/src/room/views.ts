import { findPlayer } from "./state.js";
import { getChannelMessages, getPublicChatMessages } from "./chat.js";
import { canSendPublicChat, getPublicDayState } from "./day-procedure.js";
import { getRoleConfirmationProgress, publicPlayers, toNightCandidate, type GameState, type RoomViewContext } from "./state.js";
import { evaluateStartReadiness } from "../role-configuration.js";
import { canWhiteWolfKingExplode } from "./day-actions.js";
import { hostLobbyViewSchema, isWolfRole, playerLobbyViewSchema, playerSessionSchema } from "@werewolf/shared";
import type { HostLobbyView, PlayerId, PlayerLobbyView, PlayerSession } from "@werewolf/shared";

function getRevealedHunterId(state: GameState): PlayerId | null {
  return state.players.find((player) => player.role === "hunter" && !player.alive)?.id ?? null;
}

export function createSession(state: GameState, playerId: PlayerId, reconnectToken: string, context: RoomViewContext): PlayerSession {
  return playerSessionSchema.parse({
    credentials: { roomCode: context.roomCode, playerId, reconnectToken },
    lobby: getPlayerView(state, playerId, context)
  });
}

export function getHostView(state: GameState, context: RoomViewContext): HostLobbyView {
  return hostLobbyViewSchema.parse({
    phase: state.phase,
    roomCode: context.roomCode,
    revision: state.revision,
    players: publicPlayers(state),
    chatMode: state.chatMode,
    phaseDurations: { ...state.phaseDurations },
    revealedIdiotId: state.revealedIdiotId,
    revealedHunterId: getRevealedHunterId(state),
    joinUrl: context.joinUrl,
    localAddress: context.localAddress,
    takeoverRequests: state.takeoverRequests.map(({ id, playerId, nickname, requestedAt }) => ({ id, playerId, nickname, requestedAt })),
    roleConfiguration: state.roleConfiguration,
    startReadiness: evaluateStartReadiness(state.roleConfiguration, state.players.filter((player) => player.connection !== "departed").length),
    roleConfirmation: getRoleConfirmationProgress(state),
    nightProgress: getNightProgress(state),
    dawnResult:
      state.phase === "dawn"
        ? {
            deaths: state.dawnDeathIds.flatMap((id) => {
              const candidate = toNightCandidate(state, id);
              return candidate ? [candidate] : [];
            })
          }
        : null,
    dayState: getPublicDayState(state, { includeVoteVotes: true }),
    gameResult: getGameResult(state),
    publicChat: {
      canSend: false,
      messages: getPublicChatMessages(state)
    }
  });
}

export function getPlayerView(state: GameState, playerId: PlayerId, context: RoomViewContext): PlayerLobbyView | null {
  const player = findPlayer(state, playerId);
  if (!player) return null;
  return playerLobbyViewSchema.parse({
    phase: state.phase,
    roomCode: context.roomCode,
    revision: state.revision,
    players: publicPlayers(state),
    chatMode: state.chatMode,
    revealedIdiotId: state.revealedIdiotId,
    revealedHunterId: getRevealedHunterId(state),
    selfId: playerId,
    privateRole: player.role
      ? {
          role: player.role,
          confirmed: player.roleConfirmed,
          wolfTeammates:
            isWolfRole(player.role)
              ? state.players
                  .filter((candidate) => candidate.id !== player.id && isWolfRole(candidate.role) && candidate.alive)
                  .map(({ id, number, nickname }) => ({ id, number, nickname }))
              : []
        }
      : null,
    roleConfirmation: getRoleConfirmationProgress(state),
    nightProgress: getNightProgress(state),
    wolfAction:
      state.phase === "first-night" && isWolfRole(player.role) && player.alive
        ? {
            candidates: state.players
              .filter((candidate) => candidate.alive && candidate.connection !== "departed")
              .map(({ id, number, nickname }) => ({ id, number, nickname })),
            target: player.wolfVoteTarget,
            confirmed: player.wolfVoteConfirmed,
            locked: state.wolfVoteLocked,
            rejected: state.wolfVoteRejected,
            chatEnabled: state.nightStage === "wolf" && !state.wolfVoteLocked,
            messages: getChannelMessages(state, "wolf-private")
          }
        : null,
    seerInsight:
      player.role === "seer" && player.seerInspectedPlayerId
        ? {
            inspectedPlayer: toNightCandidate(state, player.seerInspectedPlayerId)!,
            result: isWolfRole(findPlayer(state, player.seerInspectedPlayerId)?.role) ? "wolf" : "good"
          }
        : null,
    seerAction:
      state.phase === "first-night" && player.role === "seer" && player.alive
        ? {
            active: state.nightStage === "seer",
            candidates: state.players
              .filter((candidate) => candidate.alive && candidate.connection !== "departed" && candidate.id !== player.id)
              .map(({ id, number, nickname }) => ({ id, number, nickname })),
            inspectedPlayer: player.seerInspectedPlayerId ? toNightCandidate(state, player.seerInspectedPlayerId) : null,
            result: player.seerInspectedPlayerId
              ? isWolfRole(findPlayer(state, player.seerInspectedPlayerId)?.role)
                ? "wolf"
                : "good"
              : null
          }
        : null,
    witchAction:
      state.phase === "first-night" && player.role === "witch" && player.alive
        ? {
            active: state.nightStage === "witch",
            attackedPlayer: state.wolfAttackTargetId ? toNightCandidate(state, state.wolfAttackTargetId) : null,
            antidoteAvailable: player.witchAntidoteAvailable,
            poisonAvailable: player.witchPoisonAvailable,
            poisonCandidates: state.players
              .filter((candidate) => candidate.alive && candidate.connection !== "departed" && candidate.id !== player.id)
              .map(({ id, number, nickname }) => ({ id, number, nickname })),
            submitted: state.witchActionSubmitted
          }
        : null,
    guardAction:
      state.phase === "first-night" && player.role === "guard" && player.alive
        ? {
            active: state.nightStage === "guard",
            candidates: state.players
              .filter((candidate) => candidate.alive && candidate.connection !== "departed" && candidate.id !== state.lastGuardTargetId)
              .map(({ id, number, nickname }) => ({ id, number, nickname })),
            protectedPlayer: state.guardTargetId ? toNightCandidate(state, state.guardTargetId) : null,
            submitted: state.guardActionSubmitted
          }
        : null,
    hunterAction:
      player.role === "hunter" || player.role === "wolf-king"
        ? {
            active: state.pendingHunterResolution?.hunterId === player.id && !state.hunterActionSubmitted,
            candidates:
              state.pendingHunterResolution?.hunterId === player.id && !state.hunterActionSubmitted
                ? state.players
                    .filter((candidate) => candidate.alive && candidate.connection !== "departed" && candidate.id !== player.id)
                    .map(({ id, number, nickname }) => ({ id, number, nickname }))
                : [],
            shotPlayer: state.hunterShotPlayerId ? toNightCandidate(state, state.hunterShotPlayerId) : null,
            submitted: state.hunterActionSubmitted
          }
        : null,
    daySkillAction:
      player.role === "white-wolf-king" || player.role === "knight"
        ? (() => {
            const kind = player.role === "white-wolf-king" ? "self-explode" as const : "duel" as const;
            const used = state.daySkillUses.some((use) => use.playerId === player.id && use.kind === kind);
            const active =
              state.phase === "day-speech" &&
              player.alive &&
              player.connection !== "departed" &&
              !used &&
              (player.role !== "white-wolf-king" || canWhiteWolfKingExplode(state, player.id));
            return {
              active,
              kind,
              targetCandidates: active
                ? state.players
                    .filter((candidate) => candidate.alive && candidate.connection !== "departed" && candidate.id !== player.id)
                    .map(({ id, number, nickname }) => ({ id, number, nickname }))
                : [],
              used
            };
          })()
        : null,
    gravekeeperInsight:
      state.phase === "first-night" && player.role === "gravekeeper" && player.alive
        ? state.dayNumber === 1
          ? "not-yet"
          : state.lastExiledPlayerId
            ? isWolfRole(findPlayer(state, state.lastExiledPlayerId)?.role)
              ? "wolf"
              : "good"
            : "no-exile"
        : null,
    dawnResult:
      state.phase === "dawn"
        ? {
            deaths: state.dawnDeathIds.flatMap((id) => {
              const candidate = toNightCandidate(state, id);
              return candidate ? [candidate] : [];
            })
          }
        : null,
    dayState: getPublicDayState(state),
    dayVote:
      state.phase === "day-vote" && player.alive
        ? {
            eligible: !player.idiotRevealed,
            candidates: player.idiotRevealed
              ? []
              : state.players
                  .filter((candidate) => candidate.alive && candidate.connection !== "departed" && candidate.id !== player.id && !candidate.idiotRevealed)
                  .map(({ id, number, nickname }) => ({ id, number, nickname })),
            target: player.dayVoteTarget,
            confirmed: player.dayVoteConfirmed
          }
        : null,
    gameResult: getGameResult(state),
    publicChat: {
      canSend: canSendPublicChat(state, player),
      messages: getPublicChatMessages(state)
    }
  });
}

export function getNightProgress(state: GameState): { stage: "night-action"; confirmed: number; required: number; locked: boolean } | null {
  if (state.phase !== "first-night") return null;
  return {
    stage: "night-action",
    confirmed: 0,
    required: 0,
    locked: false
  };
}

export function getGameResult(state: GameState) {
  if (state.phase !== "game-over" || !state.gameOutcome) return null;
  return {
    outcome: state.gameOutcome,
    revealedPlayers: state.players.flatMap((player) =>
      player.role
        ? [
            {
              id: player.id,
              number: player.number,
              nickname: player.nickname,
              role: player.role,
              alive: player.alive,
              departed: player.connection === "departed"
            }
          ]
        : []
    ),
    records: state.gameRecords.map((record) => ({ ...record }))
  };
}
