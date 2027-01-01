import type { PlayerLobbyView } from "@werewolf/shared";
import { HostStageCues } from "../host/HostStageCues";

export function playerVoteVerdictKey(lobby: PlayerLobbyView | null): string | null {
  if (!lobby || lobby.phase !== "exile-result" || !lobby.dayState?.voteResult) return null;
  const result = lobby.dayState.voteResult;
  return `${lobby.dayState.dayNumber}:${result.ballots
    .map((ballot) => `${ballot.voter.id}-${ballot.target?.id ?? "abstain"}`)
    .join(",")}`;
}

export function PlayerStageCues({ lobby, connected }: { lobby: PlayerLobbyView | null; connected: boolean }) {
  return (
    <HostStageCues
      connected={connected}
      phase={lobby?.phase ?? null}
      nightStage={undefined}
      verdict={playerVoteVerdictKey(lobby)}
      targetNumber={lobby?.dayState?.voteResult?.exiledPlayer?.number ?? null}
      audio={false}
    />
  );
}
