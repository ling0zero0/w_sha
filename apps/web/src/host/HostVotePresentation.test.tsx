import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HostVoteOpening, HostVoteVerdict, HostWolfAction } from "./HostVotePresentation";

describe("host stage ceremonies", () => {
  it("renders a dedicated vote opener with a ballot and readable prompt", () => {
    const html = renderToStaticMarkup(<HostVoteOpening />);
    expect(html).toContain('class="host-ceremony host-vote-opening"');
    expect(html).toContain("host-ballot-paper");
    expect(html).toContain("开始投票");
  });

  it("does not expose the nocturnal target or claim a kill", () => {
    const html = renderToStaticMarkup(<HostWolfAction />);
    expect(html).toContain("host-wolf-silhouette");
    expect(html).toContain("狼影掠过");
    expect(html).not.toMatch(/\d+\s*号|死亡|击杀|爪痕/);
  });

  it("renders a gavel, ripple and the server-provided seat number", () => {
    const html = renderToStaticMarkup(<HostVoteVerdict targetNumber={2} />);
    expect(html).toContain("host-verdict-gavel");
    expect(html).toContain("host-verdict-ripple");
    expect(html).toContain("<strong>02</strong>");
    expect(html).toContain("号被放逐");
  });

  it("does not show a number or strike the gavel when nobody was exiled", () => {
    const html = renderToStaticMarkup(<HostVoteVerdict targetNumber={null} />);
    expect(html).toContain("无人放逐");
    expect(html).not.toMatch(/host-verdict-(gavel|number|ripple)/);
  });
});
