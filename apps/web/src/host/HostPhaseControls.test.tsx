import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PublicGameState } from "@werewolf/shared";
import { HostPhaseControls } from "./HostPhaseControls";

const game: PublicGameState = {
  revision: 1,
  clock: { status: "running", deadlineAt: "2026-12-31T12:00:00.000Z", remainingMs: 60_000 },
  interventions: []
};

describe("HostPhaseControls", () => {
  it("keeps timer controls and phase skip as separate host actions", () => {
    const html = renderToStaticMarkup(
      <HostPhaseControls
        game={game}
        phase="day-vote"
        connected
        projectionMode={false}
        onExitProjection={vi.fn()}
        onPause={vi.fn()}
        onResume={vi.fn()}
        onAdjustTime={vi.fn()}
        onForceEnd={vi.fn()}
        onSkipNight={vi.fn()}
        onSkipDay={vi.fn()}
      />
    );
    expect(html).toContain('aria-label="减少 15 秒"');
    expect(html).toContain("跳过当前阶段");
    expect(html).toContain("终止对局");
  });
});
