import {
  hostFillBotsRequestSchema,
  type HostLobbyView,
  type RoomActionResult
} from "@werewolf/shared";
import type { LobbyRoom } from "../room.js";
import { roomFailures } from "../room-failures.js";

function nextRuleBotNickname(usedNicknames: Set<string>): string {
  let index = 1;
  while (usedNicknames.has(`机器人 ${index}`.toLocaleLowerCase())) {
    index += 1;
  }
  return `机器人 ${index}`;
}

export function fillRuleBots(room: LobbyRoom, targetPlayerCount: number): RoomActionResult<HostLobbyView> {
  const view = room.getHostView();
  if (view.phase !== "lobby") return roomFailures.gameAlreadyStarted();

  const parsed = hostFillBotsRequestSchema.safeParse({ targetPlayerCount });
  if (!parsed.success) {
    return {
      ok: false,
      code: "INVALID_REQUEST",
      message: "补位目标人数必须是 3 到 18 之间的整数"
    };
  }

  const activePlayerCount = view.players.filter((player) => player.connection !== "departed").length;
  const missingPlayerCount = parsed.data.targetPlayerCount - activePlayerCount;
  if (missingPlayerCount <= 0) return { ok: true, data: view };

  const usedNicknames = new Set(view.players.map((player) => player.nickname.toLocaleLowerCase()));
  const rollback = room.createRollbackPoint();
  let latestView = view;

  for (let index = 0; index < missingPlayerCount; index += 1) {
    const nickname = nextRuleBotNickname(usedNicknames);
    const added = room.addBot({ nickname, botKind: "deterministic" });
    if (!added.ok) {
      rollback();
      return added;
    }
    usedNicknames.add(nickname.toLocaleLowerCase());
    latestView = added.data;
  }

  return { ok: true, data: latestView };
}
