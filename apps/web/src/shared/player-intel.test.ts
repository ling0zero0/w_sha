import type { PlayerLobbyView } from "@werewolf/shared";
import { describe, expect, it } from "vitest";
import { buildPrivateRoleHints } from "./player-intel";

describe("buildPrivateRoleHints", () => {
  it("adds a public hunter hint only after the server reveals a dead hunter", () => {
    const base = {
      privateRole: null,
      seerAction: null,
      seerInsight: null,
      players: [
        { id: "22222222-2222-4222-8222-222222222222", number: 1, nickname: "A" },
        { id: "33333333-3333-4333-8333-333333333333", number: 2, nickname: "B" }
      ]
    } as unknown as Pick<PlayerLobbyView, "privateRole" | "seerAction" | "seerInsight" | "players" | "revealedHunterId">;

    expect(buildPrivateRoleHints({ ...base, revealedHunterId: null })).toEqual({});
    expect(buildPrivateRoleHints({ ...base, revealedHunterId: "33333333-3333-4333-8333-333333333333" })).toEqual({
      "33333333-3333-4333-8333-333333333333": { label: "猎人", tone: "good" }
    });
  });
});
