import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildVoteTally } from "../shared/vote-tally";
import { PlayerVoteTally } from "./VoteTally";

const ballots = [
  { voter: { number: 3 }, target: { id: "seat-8", number: 8 } },
  { voter: { number: 4 }, target: { id: "seat-3", number: 3 } },
  { voter: { number: 6 }, target: { id: "seat-3", number: 3 } },
  { voter: { number: 7 }, target: { id: "seat-3", number: 3 } },
  { voter: { number: 8 }, target: { id: "seat-3", number: 3 } },
  { voter: { number: 5 }, target: null }
];

describe("PlayerVoteTally", () => {
  it("groups votes by target and sorts by vote count", () => {
    expect(buildVoteTally(ballots)).toEqual([
      { id: "seat-3", shortLabel: "3 号", count: 4, voters: ["4", "6", "7", "8"] },
      { id: "seat-8", shortLabel: "8 号", count: 1, voters: ["3"] },
      { id: "abstain", shortLabel: "弃票", count: 1, voters: ["5"] }
    ]);
  });

  it("renders seat-number bars with voters and no nicknames", () => {
    const html = renderToStaticMarkup(<PlayerVoteTally ballots={ballots} />);

    expect(html).toContain('aria-label="票数统计"');
    expect(html).toContain("3 号");
    expect(html).toContain("<b>4 票</b>");
    expect(html).toContain("（4、6、7、8）");
    expect(html).toContain("8 号");
    expect(html).toContain("弃票");
    expect(html.indexOf("3 号")).toBeLessThan(html.indexOf("8 号"));
    expect(html).not.toContain("nickname");
  });
});
