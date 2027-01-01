import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { countdownStateFor, PhaseClockDisplay } from "./AppChrome";

describe("countdown state", () => {
  it("maps running time into normal and urgent states around the threshold", () => {
    const clock = (remainingMs: number) => ({
      status: "running" as const,
      deadlineAt: new Date(Date.now() + remainingMs).toISOString(),
      remainingMs
    });
    expect(countdownStateFor(clock(11_000), 11_000, 10_000)).toBe("running");
    expect(countdownStateFor(clock(10_000), 10_000, 10_000)).toBe("urgent");
    expect(countdownStateFor(clock(0), 0, 10_000)).toBe("ended");
  });

  it("keeps idle, paused and ended states distinct", () => {
    expect(countdownStateFor({ status: "idle", deadlineAt: null, remainingMs: 0 }, 0, 10_000)).toBe("idle");
    expect(countdownStateFor({ status: "paused", deadlineAt: null, remainingMs: 5_000 }, 5_000, 10_000)).toBe("paused");
    expect(countdownStateFor({ status: "ended", deadlineAt: null, remainingMs: 0 }, 0, 10_000)).toBe("ended");
  });
});

describe("PhaseClockDisplay markup", () => {
  it("renders the urgent heartbeat state with text, color state and meter", () => {
    const remaining = 5_000;
    const clock = { status: "running" as const, deadlineAt: new Date(Date.now() + remaining).toISOString(), remainingMs: remaining };
    const html = renderToStaticMarkup(<PhaseClockDisplay clock={clock} variant="host" showProgress />);
    expect(html).toContain('data-state="urgent"');
    expect(html).toContain('data-urgent="true"');
    expect(html).toContain('aria-label="剩余 00:05"');
    expect(html).not.toContain("最后 10 秒");
    expect(html).not.toContain("心跳加速");
    expect(html).toContain("phase-clock-size-host");
    expect(html).not.toContain("phase-clock-meter");
    expect(html).not.toContain("phase-clock-hourglass");
    expect(html).not.toContain("phase-clock-heart");
    expect(html).not.toContain("phase-clock-heartbeat");
    expect(html).toContain('role="timer"');
    expect(html).toContain('data-testid="phase-clock"');
  });

  it("limits the heartbeat animation and tag to speaker countdowns", () => {
    const remaining = 5_000;
    const clock = { status: "running" as const, deadlineAt: new Date(Date.now() + remaining).toISOString(), remainingMs: remaining };
    const html = renderToStaticMarkup(<PhaseClockDisplay clock={clock} variant="host" showProgress heartbeatOnUrgent={false} />);
    expect(html).toContain('data-state="urgent"');
    expect(html).toContain('data-urgent="true"');
    expect(html).toContain('aria-label="剩余 00:05"');
    expect(html).not.toContain("最后 10 秒");
    expect(html).not.toContain("phase-clock-heartbeat");
    expect(html).not.toContain('data-heartbeat="true"');
    expect(html).not.toContain("心跳加速");
    expect(html).not.toContain("phase-clock-hourglass");
  });

  it("omits heartbeat icons from player-facing countdowns", () => {
    const remaining = 5_000;
    const clock = { status: "running" as const, deadlineAt: new Date(Date.now() + remaining).toISOString(), remainingMs: remaining };
    const html = renderToStaticMarkup(<PhaseClockDisplay clock={clock} variant="player" showProgress heartbeatOnUrgent />);
    expect(html).toContain('data-state="urgent"');
    expect(html).toContain('aria-label="最后 10 秒，剩余 00:05"');
    expect(html).not.toContain('class="phase-clock-status"');
    expect(html).not.toContain(">最后 10 秒<");
    expect(html).not.toContain("phase-clock-heart-slot");
    expect(html).not.toContain('class="phase-clock-heart"');
    expect(html).not.toContain("phase-clock-hourglass");
  });

  it("omits the decorative hourglass from the normal host countdown", () => {
    const clock = { status: "running" as const, deadlineAt: new Date(Date.now() + 30_000).toISOString(), remainingMs: 30_000 };
    const html = renderToStaticMarkup(<PhaseClockDisplay clock={clock} variant="host" />);
    expect(html).toContain('data-state="running"');
    expect(html).not.toContain("phase-clock-hourglass");
    expect(html).toContain('data-testid="phase-clock"');
  });

  it("renders paused and ended labels without urgent flags", () => {
    const paused = renderToStaticMarkup(
      <PhaseClockDisplay clock={{ status: "paused", deadlineAt: null, remainingMs: 8_000 }} variant="player" showProgress />
    );
    expect(paused).toContain('data-state="paused"');
    expect(paused).toContain('data-paused="true"');
    expect(paused).toContain("阶段已暂停");
    expect(paused).not.toContain("phase-clock-meter");
    expect(paused).not.toContain("data-urgent");

    const ended = renderToStaticMarkup(
      <PhaseClockDisplay clock={{ status: "ended", deadlineAt: null, remainingMs: 0 }} variant="inline" />
    );
    expect(ended).toContain('data-state="ended"');
    expect(ended).toContain("阶段已结束");
    expect(ended.replace(/<[^>]+>/g, "")).toContain("00:00");
    expect(ended).toContain('class="phase-clock-digit"');
  });

  it("keeps the countdown itself out of aria-live and announces discrete states separately", () => {
    const clock = { status: "running" as const, deadlineAt: new Date(Date.now() + 30_000).toISOString(), remainingMs: 30_000 };
    const html = renderToStaticMarkup(<PhaseClockDisplay clock={clock} />);
    const statusSpan = html.match(/<span class="sr-only" role="status" aria-live="polite">[^<]*<\/span>/);
    expect(statusSpan).not.toBeNull();
    expect(html).not.toContain("aria-live=\"polite\"><strong");
  });
});
