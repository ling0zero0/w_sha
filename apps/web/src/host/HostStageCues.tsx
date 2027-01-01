import { useEffect, useLayoutEffect, useRef, useState, type AnimationEvent } from "react";
import { stageAudio } from "../shared/stage-audio";
import type { HostLobbyView, RoomPhase } from "@werewolf/shared";
import { HostStageTransition } from "./HostStageTransition";
import { HostVoteOpening, HostVoteVerdict, HostWolfAction } from "./HostVotePresentation";
import { finishHostCue, initialHostCueState, syncHostCue } from "./host-cue-state";

const durations = { nightfall: 4_000, dawn: 4_000, "vote-opening": 2_000, "wolf-action": 1_650, "vote-verdict": 2_500 };
const reducedMotion = "(prefers-reduced-motion: reduce)";

type Props = {
  connected: boolean;
  phase: RoomPhase | null;
  nightStage: HostLobbyView["nightStage"];
  verdict: string | null;
  targetNumber: number | null;
  audio?: boolean;
};

export function HostStageCues({ connected, phase, nightStage, verdict, targetNumber, audio = true }: Props) {
  const [state, setState] = useState(initialHostCueState);
  const previousAudioStage = useRef<{ connected: boolean; phase: RoomPhase | null; nightStage: HostLobbyView["nightStage"] } | null>(null);

  useEffect(() => {
    const previous = previousAudioStage.current;
    previousAudioStage.current = { connected, phase, nightStage };
    if (!audio || !connected || !previous?.connected) return;
    if (previous.phase !== phase) {
      if (phase === "day-vote") stageAudio.playSfx("gavel");
      else if (phase === "exile-result") stageAudio.playSfx("death");
    } else if (phase === "first-night" && previous.nightStage === "wolf" && nightStage && nightStage !== "wolf") {
      stageAudio.playSfx("creature");
    }
  }, [audio, connected, phase, nightStage]);

  useLayoutEffect(() => {
    const preference = window.matchMedia(reducedMotion);
    const sync = () => setState((current) => syncHostCue(current, { connected, phase, nightStage, verdict, reduced: preference.matches }));
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, [connected, phase, nightStage, verdict]);

  const active = state.active;
  useEffect(() => {
    if (!active) return;
    // animationend is authoritative; this only covers interrupted/missing CSS events.
    const timer = window.setTimeout(() => setState((current) => finishHostCue(current, active.id)), durations[active.kind] + 350);
    return () => window.clearTimeout(timer);
  }, [active]);

  if (!active) return null;
  const finish = (event: AnimationEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || !["host-ceremony-presence", "host-celestial-presence"].includes(event.animationName)) return;
    setState((current) => finishHostCue(current, active.id));
  };
  switch (active.kind) {
    case "dawn":
    case "nightfall":
      return <HostStageTransition key={active.id} onAnimationEnd={finish} kind={active.kind} />;
    case "vote-opening":
      return <HostVoteOpening key={active.id} onAnimationEnd={finish} />;
    case "wolf-action":
      return <HostWolfAction key={active.id} onAnimationEnd={finish} />;
    case "vote-verdict":
      return <HostVoteVerdict key={active.id} onAnimationEnd={finish} targetNumber={targetNumber} />;
  }
}
