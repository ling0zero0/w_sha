import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HostPublicSeat } from "./HostPublicSeat";

describe("HostPublicSeat", () => {
  it("shows only the seat number for a living non-speaker", () => {
    const html = renderToStaticMarkup(<HostPublicSeat number={4} alive isSpeaker={false} />);

    expect(html).toContain(">4<");
    expect(html).not.toContain("host-public-seat-mic");
    expect(html).not.toContain("host-public-seat-claws");
    expect(html).not.toContain("host-public-seat-copy");
  });

  it("layers claw marks over an eliminated seat while keeping its number clear", () => {
    const html = renderToStaticMarkup(<HostPublicSeat number={2} alive={false} isSpeaker={false} />);

    expect(html).toContain('class="host-public-seat is-dead"');
    expect(html).toContain('class="host-public-seat-claws"');
    expect(html).toContain('aria-label="2 号，已死亡"');
    expect(html).toContain(">2<");
  });

  it("shows a green-mic marker only on the active speaker, including an eliminated last-words speaker", () => {
    const html = renderToStaticMarkup(<HostPublicSeat number={9} alive={false} isSpeaker />);

    expect(html).toContain('class="host-public-seat is-dead is-current"');
    expect(html).toContain('aria-label="9 号，已死亡，当前发言"');
    expect(html).toContain("host-public-seat-claws");
    expect(html).toContain("host-public-seat-mic");
    expect(html).toContain("lucide-mic");
  });

  it("marks vote completion on the seat with confirmed and pending states", () => {
    const confirmed = renderToStaticMarkup(<HostPublicSeat number={3} alive isSpeaker={false} voteConfirmed />);
    expect(confirmed).toContain('class="host-public-seat is-confirmed"');
    expect(confirmed).toContain('aria-label="3 号，存活，已投票"');
    expect(confirmed).toContain("lucide-check");

    const pending = renderToStaticMarkup(<HostPublicSeat number={6} alive isSpeaker={false} voteConfirmed={false} />);
    expect(pending).toContain('class="host-public-seat is-pending"');
    expect(pending).toContain('aria-label="6 号，存活，未投票"');
    expect(pending).toContain("lucide-clock");
  });

  it("marks an exiled seat for its reveal animation", () => {
    const html = renderToStaticMarkup(<HostPublicSeat number={3} alive={false} isSpeaker={false} exileReveal />);
    expect(html).toContain("is-dead");
    expect(html).toContain("is-exile-reveal");
  });

  it("retains per-seat identity confirmation without rendering a player name", () => {
    const html = renderToStaticMarkup(<HostPublicSeat number={7} alive identityConfirmed={false} isSpeaker={false} />);

    expect(html).toContain('class="host-public-seat is-pending"');
    expect(html).toContain('aria-label="7 号，存活，待确认身份"');
    expect(html).toContain('class="host-public-seat-status"');
    expect(html).toContain(">7<");
    expect(html).not.toContain("host-public-seat-copy");
  });
});
