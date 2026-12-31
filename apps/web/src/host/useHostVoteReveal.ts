import { useEffect, useState } from "react";
import { EXILE_VOTE_SUMMARY_MS } from "@werewolf/shared";
import { getVoteArrowDelay } from "./vote-arrow-layout";

type View = "summary" | "graph";
type Reveal = { key: string; view: View; manual: boolean; announcing: boolean };

function initialReveal(key: string): Reveal {
  return { key, view: "summary", manual: false, announcing: false };
}

// Allow the last 520 ms shaft and 140 ms arrowhead to finish before the verdict.
export function getHostVoteVerdictDelay(arrowCount: number) {
  return arrowCount > 0 ? getVoteArrowDelay(arrowCount - 1, arrowCount) + 700 : 180;
}

export function useHostVoteReveal(key: string, arrowCount: number) {
  const [state, setState] = useState(() => initialReveal(key));
  const reveal = state.key === key ? state : initialReveal(key);
  const autoSummary = Boolean(key) && !reveal.manual && reveal.view === "summary";
  const autoGraph = Boolean(key) && !reveal.manual && reveal.view === "graph";

  useEffect(() => {
    setState(initialReveal(key));
  }, [key]);

  useEffect(() => {
    if (!autoSummary) return;
    const timer = window.setTimeout(() => {
      setState((current) => (current.key === key && !current.manual ? { ...current, view: "graph" } : current));
    }, EXILE_VOTE_SUMMARY_MS);
    return () => window.clearTimeout(timer);
  }, [autoSummary, key]);

  useEffect(() => {
    if (!autoGraph) return;
    const timer = window.setTimeout(() => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      setState((current) => (current.key === key && !current.manual ? { ...current, announcing: true } : current));
    }, getHostVoteVerdictDelay(arrowCount));
    return () => window.clearTimeout(timer);
  }, [arrowCount, autoGraph, key]);

  return {
    view: reveal.view,
    announcing: reveal.announcing,
    selectView: (view: View) => setState({ key, view, manual: true, announcing: false })
  };
}
