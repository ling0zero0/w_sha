import type { HostLobbyView, RoomPhase } from "@werewolf/shared";
import { getHostStageTransition, type HostStageTransitionKind } from "./host-stage-transition";

export type HostCueKind = HostStageTransitionKind | "vote-opening" | "wolf-action" | "vote-verdict";
export type HostCueSnapshot = {
  connected: boolean;
  reduced: boolean;
  phase: RoomPhase | null;
  nightStage: HostLobbyView["nightStage"];
  verdict: string | null;
};

export type HostCueState = {
  snapshot: HostCueSnapshot | null;
  active: { kind: HostCueKind; id: number } | null;
  pendingWolf: boolean;
  liveVerdict: boolean;
  serial: number;
};

export const initialHostCueState: HostCueState = { snapshot: null, active: null, pendingWolf: false, liveVerdict: false, serial: 0 };

function start(state: HostCueState, kind: HostCueKind): HostCueState {
  const id = state.serial + 1;
  return { ...state, active: { kind, id }, serial: id, pendingWolf: false };
}

export function syncHostCue(state: HostCueState, snapshot: HostCueSnapshot): HostCueState {
  const previous = state.snapshot;
  const next = { ...state, snapshot };
  // The first snapshot of a connection is the current room, not a phase transition.
  if (!snapshot.connected || !previous?.connected || snapshot.reduced || previous.reduced) {
    return { ...next, active: null, pendingWolf: false, liveVerdict: false };
  }
  if (previous.phase !== snapshot.phase) {
    const cleared = { ...next, active: null, pendingWolf: false, liveVerdict: snapshot.phase === "exile-result" };
    const celestial = getHostStageTransition(previous.phase, snapshot.phase);
    if (celestial) return start(cleared, celestial);
    if (snapshot.phase === "day-vote") return start(cleared, "vote-opening");
    if (snapshot.phase === "exile-result" && snapshot.verdict) return start(cleared, "vote-verdict");
    return cleared;
  }
  if (snapshot.phase === "first-night" && previous.nightStage === "wolf" && snapshot.nightStage && snapshot.nightStage !== "wolf") {
    if (next.active?.kind === "nightfall") return { ...next, pendingWolf: true };
    return start(next, "wolf-action");
  }
  if (next.liveVerdict && snapshot.phase === "exile-result" && previous.verdict !== snapshot.verdict) {
    if (snapshot.verdict) return start(next, "vote-verdict");
    if (next.active?.kind === "vote-verdict") return { ...next, active: null };
  }
  return next;
}

export function finishHostCue(state: HostCueState, id: number): HostCueState {
  if (state.active?.id !== id) return state;
  if (state.pendingWolf && state.snapshot?.phase === "first-night") return start(state, "wolf-action");
  return { ...state, active: null, pendingWolf: false };
}
