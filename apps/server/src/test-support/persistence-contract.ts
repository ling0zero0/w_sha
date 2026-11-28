export const fixtureRoomCode = "246810";
export const fixtureJoinToken = "fixtureJoinToken_0123456789abcdef";
export const fixtureHostSession = "fixtureHostSession_0123456789abcdef";

export type FixtureCrashMode = "none" | "before-commit" | "after-commit";

export interface FixtureReadyMessage {
  type: "ready";
  port: number;
  roomCode: string;
  joinToken: string;
  hostSession: string;
}

export interface FixtureFatalMessage {
  type: "fatal";
  message: string;
}
