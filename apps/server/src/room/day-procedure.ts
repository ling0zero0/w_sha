import { roomFailures as failures } from "../room-failures.js";
import { startNextNight, toNightCandidate, type GameState, type InternalPlayer } from "./state.js";
import { onlineEligibleVoters, prepareDayVote } from "./voting.js";
import type { PlayerId, RoomActionFailure } from "@werewolf/shared";

export function isCurrentSpeaker(state: GameState, playerId: PlayerId): boolean {
  return (state.phase === "last-words" || state.phase === "day-speech") && state.speechOrderIds[state.currentSpeakerIndex] === playerId;
}

export function canSendPublicChat(state: GameState, player: InternalPlayer): boolean {
  if (player.connection === "departed") return false;
  if (state.phase === "last-words") return isCurrentSpeaker(state, player.id);
  if (state.phase !== "day-speech" || !player.alive) return false;
  return state.chatMode === "open" || isCurrentSpeaker(state, player.id);
}

// 发言顺序规则（按座位号升序循环）：
// - 平安夜（昨夜无人死亡）：以当前时间（分钟数）对存活人数取模，决定从哪一位存活玩家开始；
// - 昨夜有人死亡：从最靠前的死者下一位存活玩家顺位继承开始；
// - 起始玩家之后按座位号升序绕回一圈，已离场/死亡玩家不参与。
export function orderDaySpeakers(
  players: ReadonlyArray<{ id: PlayerId; number: number; alive: boolean; connection: string }>,
  dawnDeathIds: readonly PlayerId[],
  nowMs: number
): PlayerId[] {
  const alive = players.filter((player) => player.alive && player.connection !== "departed").sort((left, right) => left.number - right.number);
  if (alive.length === 0) return [];
  const deadIdSet = new Set(dawnDeathIds);
  const deadPlayers = players.filter((player) => deadIdSet.has(player.id)).sort((left, right) => left.number - right.number);
  let startIndex: number;
  if (deadPlayers.length > 0) {
    const anchor = deadPlayers[0]!;
    const nextIndex = alive.findIndex((player) => player.number > anchor.number);
    startIndex = nextIndex >= 0 ? nextIndex : 0;
  } else {
    startIndex = Math.floor(nowMs / 60_000) % alive.length;
  }
  return [...alive.slice(startIndex), ...alive.slice(0, startIndex)].map((player) => player.id);
}

export function startDaySpeech(state: GameState, nowMs = Date.now()): void {
  state.speechOrderIds = orderDaySpeakers(state.players, state.dawnDeathIds, nowMs);
  state.currentSpeakerIndex = state.speechOrderIds.length > 0 ? 0 : -1;
  state.currentSpeakerFinished = false;
  state.phase = state.speechOrderIds.length > 0 ? "day-speech" : "day-vote";
  if (state.phase === "day-vote") prepareDayVote(state);
}

export function advanceSpeaker(state: GameState): void {
  state.currentSpeakerIndex += 1;
  state.currentSpeakerFinished = false;
  if (state.currentSpeakerIndex < state.speechOrderIds.length) return;
  if (state.phase === "last-words") {
    if (state.exiledPlayerId && state.speechOrderIds.length === 1) startNextNight(state);
    else startDaySpeech(state);
    return;
  }
  prepareDayVote(state);
}

export function reconcileUnavailableSpeaker(state: GameState, playerId: PlayerId): void {
  const index = state.speechOrderIds.indexOf(playerId);
  if (index < 0) return;
  if (isCurrentSpeaker(state, playerId)) {
    advanceSpeaker(state);
    return;
  }
  if (index > state.currentSpeakerIndex) state.speechOrderIds.splice(index, 1);
}

export function continueFromDawn(state: GameState): RoomActionFailure | null {
  if (state.phase !== "dawn" || state.pendingHunterResolution) return failures.invalidPhaseControl();
  const lastWords = state.dawnDeathIds.filter((id) => state.players.some((player) => player.id === id && player.connection !== "departed"));
  if (state.dayNumber === 1 && lastWords.length > 0) {
    state.speechOrderIds = lastWords;
    state.currentSpeakerIndex = 0;
    state.phase = "last-words";
  } else {
    startDaySpeech(state);
  }
  return null;
}

export function continueFromExile(state: GameState): RoomActionFailure | null {
  if (state.phase !== "exile-result" || state.pendingHunterResolution) return failures.invalidPhaseControl();
  if (state.exiledPlayerId) {
    state.speechOrderIds = [state.exiledPlayerId];
    state.currentSpeakerIndex = 0;
    state.phase = "last-words";
  } else {
    startNextNight(state);
  }
  return null;
}

export function getPublicDayState(state: GameState, options: { includeVoteVotes?: boolean } = {}) {
  if (!["dawn", "last-words", "day-speech", "day-vote", "exile-result"].includes(state.phase)) return null;
  const currentId = state.currentSpeakerIndex >= 0 ? state.speechOrderIds[state.currentSpeakerIndex] : null;
  const currentSpeaker = currentId ? toNightCandidate(state, currentId) : null;
  const eligibleVoters = onlineEligibleVoters(state);
  return {
    dayNumber: state.dayNumber,
    alivePlayerIds: state.players.filter((player) => player.alive).map((player) => player.id),
    revealedIdiot: state.revealedIdiotId ? toNightCandidate(state, state.revealedIdiotId) : null,
    hunterPending: state.pendingHunterResolution !== null,
    currentSpeaker,
    speechOrder: state.speechOrderIds.flatMap((id) => {
      const candidate = toNightCandidate(state, id);
      return candidate ? [candidate] : [];
    }),
    voteProgress:
      state.phase === "day-vote"
        ? {
            confirmed: eligibleVoters.filter((player) => player.dayVoteConfirmed).length,
            total: eligibleVoters.length,
            votes: options.includeVoteVotes
              ? state.players
                  .filter((player) => player.alive)
                  .sort((left, right) => left.number - right.number)
                  .map((player) => {
                    const eligible = player.connection !== "departed" && !player.idiotRevealed;
                    const confirmed = eligible && player.dayVoteConfirmed;
                    const target =
                      confirmed && player.dayVoteTarget && player.dayVoteTarget !== "abstain"
                        ? toNightCandidate(state, player.dayVoteTarget)
                        : null;
                    return {
                      voter: toNightCandidate(state, player.id)!,
                      eligible,
                      confirmed,
                      target
                    };
                  })
              : undefined
          }
        : null,
    voteResult: state.dayVoteResult
      ? {
          ballots: state.dayVoteResult.flatMap(({ voterId, targetId }) => {
            const voter = toNightCandidate(state, voterId);
            return voter ? [{ voter, target: targetId ? toNightCandidate(state, targetId) : null }] : [];
          }),
          exiledPlayer: state.exiledPlayerId ? toNightCandidate(state, state.exiledPlayerId) : null,
          turnout: {
            confirmed: state.dayVoteResult.filter(({ voterId }) => state.players.find((player) => player.id === voterId)?.dayVoteConfirmed).length,
            total: state.dayVoteResult.length
          }
        }
      : null,
    voteHistory: state.dayVoteHistory.map((record) => ({
      dayNumber: record.dayNumber,
      ballots: record.ballots.flatMap(({ voterId, targetId }) => {
        const voter = toNightCandidate(state, voterId);
        return voter ? [{ voter, target: targetId ? toNightCandidate(state, targetId) : null }] : [];
      }),
      exiledPlayer: record.exiledPlayerId ? toNightCandidate(state, record.exiledPlayerId) : null
    }))
  };
}
