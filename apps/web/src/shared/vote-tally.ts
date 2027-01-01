export type VoteTallyBallot = {
  voter: { id?: string; number: number };
  target: { id?: string; number: number } | null;
};

export type VoteTallyEntry = {
  id: string;
  shortLabel: string;
  count: number;
  voters: string[];
};

export function buildVoteTally(ballots: ReadonlyArray<VoteTallyBallot>): VoteTallyEntry[] {
  const tally = new Map<string, VoteTallyEntry>();
  for (const ballot of ballots) {
    const id = ballot.target ? String(ballot.target.id ?? ballot.target.number) : "abstain";
    const entry = tally.get(id) ?? {
      id,
      shortLabel: ballot.target ? `${ballot.target.number} 号` : "弃票",
      count: 0,
      voters: []
    };
    entry.count += 1;
    entry.voters.push(String(ballot.voter.number));
    tally.set(id, entry);
  }
  return [...tally.values()].sort((a, b) => b.count - a.count);
}
