import type { StageEffectKind } from "./stage-effects";

export function StageEffect({
  kind,
  variant,
  hasExile = false
}: {
  kind: StageEffectKind;
  variant: "host" | "player";
  hasExile?: boolean;
}) {
  const exileState = kind === "exile" ? (hasExile ? " has-exile" : " is-tie") : "";
  return (
    <div
      aria-hidden="true"
      className={`stage-effect is-${kind} is-${variant}${exileState}`}
      data-testid={`stage-effect-${kind}`}
      data-effect={kind}
    >
      <div className="stage-effect-layer" />
      {kind === "dawn" ? <div className="stage-effect-seam" /> : null}
      {kind === "vote-start" ? (
        <>
          <div className="stage-effect-ring" />
          <div className="stage-effect-gavel" />
        </>
      ) : null}
      {kind === "exile" && hasExile ? (
        <div className="stage-effect-claws">
          <i />
          <i />
          <i />
        </div>
      ) : null}
      {kind === "exile" && !hasExile ? <div className="stage-effect-tie-ring" /> : null}
      {kind === "wolf-kill" ? (
        <>
          <div className="stage-effect-wolf" />
          <div className="stage-effect-claws is-wolf">
            <i />
            <i />
            <i />
          </div>
        </>
      ) : null}
    </div>
  );
}
