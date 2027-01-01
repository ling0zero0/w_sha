import { buildVoteTally, type VoteTallyBallot } from "../shared/vote-tally";

export function PlayerVoteTally({ ballots }: { ballots: ReadonlyArray<VoteTallyBallot> }) {
  const tally = buildVoteTally(ballots);
  if (tally.length === 0) return null;
  const maxVotes = Math.max(1, ...tally.map((entry) => entry.count));

  return (
    <ol className="player-vote-tally" aria-label="票数统计">
      {tally.map((entry, index) => (
        <li className={entry.count === maxVotes ? "is-top" : ""} key={entry.id}>
          <span className="player-vote-tally-rank">{entry.shortLabel}</span>
          <span className="player-vote-tally-bar" aria-hidden="true">
            <i
              style={{
                width: `${Math.max(0.08, entry.count / maxVotes) * 100}%`,
                animationDelay: `${index * 60}ms`
              }}
            />
          </span>
          <span className="player-vote-tally-count">
            <b>{entry.count} 票</b>
            <small>（{entry.voters.join("、")}）</small>
          </span>
        </li>
      ))}
    </ol>
  );
}
