import { describe, expect, it } from "vitest";
import { finishHostCue, initialHostCueState, syncHostCue, type HostCueSnapshot } from "./host-cue-state";

const stage = (phase: HostCueSnapshot["phase"], extra: Partial<HostCueSnapshot> = {}): HostCueSnapshot => ({
  phase,
  connected: true,
  reduced: false,
  nightStage: null,
  verdict: null,
  ...extra
});

describe("host stage cues", () => {
  it("queues the wolf cue until nightfall actually finishes", () => {
    const role = syncHostCue(initialHostCueState, stage("role-reveal"));
    const night = syncHostCue(role, stage("first-night", { nightStage: "wolf" }));
    const queued = syncHostCue(night, stage("first-night", { nightStage: "seer" }));
    expect(queued.active?.kind).toBe("nightfall");
    expect(queued.pendingWolf).toBe(true);
    const wolf = finishHostCue(queued, night.serial);
    expect(wolf.active?.kind).toBe("wolf-action");
    expect(finishHostCue(wolf, night.serial)).toBe(wolf);
  });

  it("drops old cues when the phase advances, including when a vote ends early", () => {
    const role = syncHostCue(initialHostCueState, stage("role-reveal"));
    const night = syncHostCue(role, stage("first-night", { nightStage: "wolf" }));
    const queued = syncHostCue(night, stage("first-night", { nightStage: "seer" }));
    const dawn = syncHostCue(queued, stage("dawn"));
    expect(dawn.active?.kind).toBe("dawn");
    expect(finishHostCue(dawn, dawn.serial).active).toBeNull();
    const vote = syncHostCue(dawn, stage("day-vote"));
    expect(vote.active?.kind).toBe("vote-opening");
    const result = syncHostCue(vote, stage("exile-result"));
    expect(result.active).toBeNull();
    const verdict = syncHostCue(result, stage("exile-result", { verdict: "day-1" }));
    expect(verdict.active?.kind).toBe("vote-verdict");
    expect(syncHostCue(verdict, stage("exile-result")).active).toBeNull();
  });

  it("starts the verdict cue immediately when exile result already carries a verdict", () => {
    const vote = syncHostCue(initialHostCueState, stage("day-vote"));
    const result = syncHostCue(syncHostCue(vote, stage("day-speech")), stage("exile-result", { verdict: "day-1:all" }));
    expect(result.active?.kind).toBe("vote-verdict");
  });

  it("does not replay a current-phase cue on connection, reconnection or after reduced motion", () => {
    const vote = syncHostCue(initialHostCueState, stage("day-vote"));
    expect(vote.active).toBeNull();
    const disconnected = syncHostCue(vote, stage("day-vote", { connected: false }));
    const result = syncHostCue(disconnected, stage("exile-result"));
    expect(syncHostCue(result, stage("exile-result", { verdict: "day-1" })).active).toBeNull();
    const nextVote = syncHostCue(result, stage("day-vote"));
    const stopped = syncHostCue(nextVote, stage("day-vote", { reduced: true }));
    expect(stopped.active).toBeNull();
    expect(syncHostCue(stopped, stage("day-vote")).active).toBeNull();
  });
});
