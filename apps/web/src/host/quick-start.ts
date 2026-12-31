import type { LobbyPlayer, RoleConfiguration } from "@werewolf/shared";

export const MIN_RECOMMENDED_PLAYER_COUNT = 3;
export const MAX_QUICK_START_PLAYER_COUNT = 18;
export const DEFAULT_TARGET_PLAYER_COUNT = 9;
export const COMMON_QUICK_START_SIZES = [6, 9, 12] as const;
export const QUICK_START_TARGET_OPTIONS = Array.from(
  { length: MAX_QUICK_START_PLAYER_COUNT - MIN_RECOMMENDED_PLAYER_COUNT + 1 },
  (_, index) => MIN_RECOMMENDED_PLAYER_COUNT + index
);

export type TargetPlayerCountStorage = Pick<Storage, "getItem" | "setItem">;

const godRoleOrder = ["seer", "witch", "hunter", "guard", "idiot"] as const;

const recommendedPresets: Record<number, RoleConfiguration> = {
  3: { wolf: 1, villager: 1, seer: 1, witch: 0, guard: 0, hunter: 0, idiot: 0, gravekeeper: 0 },
  4: { wolf: 1, villager: 2, seer: 1, witch: 0, guard: 0, hunter: 0, idiot: 0, gravekeeper: 0 },
  5: { wolf: 1, villager: 2, seer: 1, witch: 1, guard: 0, hunter: 0, idiot: 0, gravekeeper: 0 },
  6: { wolf: 2, villager: 2, seer: 1, witch: 1, guard: 0, hunter: 0, idiot: 0, gravekeeper: 0 },
  7: { wolf: 2, villager: 3, seer: 1, witch: 1, guard: 0, hunter: 0, idiot: 0, gravekeeper: 0 },
  8: { wolf: 2, villager: 3, seer: 1, witch: 1, guard: 0, hunter: 1, idiot: 0, gravekeeper: 0 },
  9: { wolf: 3, villager: 3, seer: 1, witch: 1, guard: 0, hunter: 1, idiot: 0, gravekeeper: 0 },
  10: { wolf: 3, villager: 4, seer: 1, witch: 1, guard: 0, hunter: 1, idiot: 0, gravekeeper: 0 },
  11: { wolf: 3, villager: 4, seer: 1, witch: 1, guard: 1, hunter: 1, idiot: 0, gravekeeper: 0 },
  12: { wolf: 4, villager: 4, seer: 1, witch: 1, guard: 1, hunter: 1, idiot: 0, gravekeeper: 0 }
};

export function normalizeTargetPlayerCount(value: number): number {
  if (!Number.isFinite(value)) return MIN_RECOMMENDED_PLAYER_COUNT;
  return Math.max(MIN_RECOMMENDED_PLAYER_COUNT, Math.trunc(value));
}

function isQuickStartTargetPlayerCount(value: number): boolean {
  return Number.isInteger(value) && value >= MIN_RECOMMENDED_PLAYER_COUNT && value <= MAX_QUICK_START_PLAYER_COUNT;
}

export function targetPlayerCountStorageKey(roomCode: string): string {
  return `werewolf:host:target-player-count:${roomCode}`;
}

export function parseTargetPlayerCountPreference(rawValue: string | null | undefined): number {
  if (rawValue === null || rawValue === undefined) return DEFAULT_TARGET_PLAYER_COUNT;
  const normalizedValue = rawValue.trim();
  if (!/^\d+$/.test(normalizedValue)) return DEFAULT_TARGET_PLAYER_COUNT;

  const value = Number(normalizedValue);
  return isQuickStartTargetPlayerCount(value) ? value : DEFAULT_TARGET_PLAYER_COUNT;
}

function getBrowserStorage(): TargetPlayerCountStorage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function readTargetPlayerCountPreference(
  roomCode: string,
  storage: TargetPlayerCountStorage | undefined = getBrowserStorage()
): number {
  if (!storage) return DEFAULT_TARGET_PLAYER_COUNT;

  try {
    return parseTargetPlayerCountPreference(storage.getItem(targetPlayerCountStorageKey(roomCode)));
  } catch {
    return DEFAULT_TARGET_PLAYER_COUNT;
  }
}

export function saveTargetPlayerCountPreference(
  roomCode: string,
  targetPlayerCount: number,
  storage: TargetPlayerCountStorage | undefined = getBrowserStorage()
): void {
  if (!storage || !isQuickStartTargetPlayerCount(targetPlayerCount)) return;

  try {
    storage.setItem(targetPlayerCountStorageKey(roomCode), String(targetPlayerCount));
  } catch {
    return;
  }
}

export function recommendedRoleConfiguration(targetPlayerCount: number): RoleConfiguration {
  const count = normalizeTargetPlayerCount(targetPlayerCount);
  const preset = recommendedPresets[count];
  if (preset) return { ...preset };

  const wolf = Math.max(1, Math.floor(count / 3));
  const godCount = count <= 4 ? 1 : count <= 7 ? 2 : count <= 10 ? 3 : count <= 14 ? 4 : 5;
  const configuration: RoleConfiguration = {
    wolf,
    villager: Math.max(1, count - wolf - godCount),
    seer: 0,
    witch: 0,
    guard: 0,
    hunter: 0,
    idiot: 0,
    gravekeeper: 0
  };

  for (const role of godRoleOrder.slice(0, godCount)) {
    configuration[role] = 1;
  }
  return configuration;
}

export function nextBotNickname(players: Pick<LobbyPlayer, "nickname">[]): string {
  const nicknames = new Set(players.map((player) => player.nickname));
  let index = 1;
  while (nicknames.has(`机器人 ${index}`)) index += 1;
  return `机器人 ${index}`;
}

export function activePlayerCount(players: Pick<LobbyPlayer, "connection">[]): number {
  return players.filter((player) => player.connection !== "departed").length;
}
