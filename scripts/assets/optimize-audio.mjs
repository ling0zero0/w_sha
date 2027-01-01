#!/usr/bin/env node
/**
 * Transcode selected CC0 source audio into small, offline-friendly MP3 files.
 *
 * Sources are staged under assets/source/external/ (see docs/assets/license-ledger.md).
 * Outputs land in apps/web/public/assets/audio/{bgm,sfx}/ and should stay within
 * the documented audio budget (<= 12 MB total, lazy-loaded after a user gesture).
 *
 * Usage:
 *   node scripts/assets/optimize-audio.mjs
 *   node scripts/assets/optimize-audio.mjs --check
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SRC = path.join(ROOT, "assets", "source", "external");
const OUT = path.join(ROOT, "apps", "web", "public", "assets", "audio");
const CHECK = process.argv.includes("--check");

const OGA = "opengameart";
const KENNEY = "kenney";

/** @type {{group:"bgm"|"sfx", file:string, source:string, stereo?:boolean, bitrate?:string, gain?:string}[]} */
const ITEMS = [
  // --- BGM loops (stereo, 96 kbps) ---
  { group: "bgm", file: "night-sanctum.mp3", source: `${OGA}/dark-shrine-loop/qubodup-yd-DarkShrineLoop-OpenGameArt.ogg`, stereo: true, bitrate: "96k" },
  { group: "bgm", file: "night-whispers.mp3", source: `${OGA}/whispers-in-the-fog/whispers_in_the_fog.ogg`, stereo: true, bitrate: "96k" },
  { group: "bgm", file: "day-mystic.mp3", source: `${OGA}/cco-mystical-music/mystical place.mp3`, stereo: true, bitrate: "96k" },
  { group: "bgm", file: "day-hope.mp3", source: `${OGA}/zeal-soul/zeal-soul.ogg`, stereo: true, bitrate: "96k" },

  // --- SFX (mono, 80 kbps) ---
  { group: "sfx", file: "heartbeat-slow.mp3", source: `${OGA}/heartbeat-sounds/heartbeat_slow_0.wav`, bitrate: "80k" },
  { group: "sfx", file: "heartbeat-fast.mp3", source: `${OGA}/heartbeat-sounds/heartbeat_fast_0.wav`, bitrate: "80k" },
  { group: "sfx", file: "tick.mp3", source: `${OGA}/cc0-sounds-library/clock-1.ogg`, bitrate: "80k" },
  { group: "sfx", file: "creature.mp3", source: `${OGA}/cc0-sounds-library/monster2.mp3`, bitrate: "80k" },
  { group: "sfx", file: "ghost.mp3", source: `${OGA}/cc0-sounds-library/ghost.wav`, bitrate: "80k" },

  { group: "sfx", file: "ui-click.mp3", source: `${KENNEY}/interface-sounds/Audio/click_001.ogg`, bitrate: "80k" },
  { group: "sfx", file: "ui-hover.mp3", source: `${KENNEY}/ui-audio/Audio/rollover1.ogg`, bitrate: "80k" },
  { group: "sfx", file: "ui-select.mp3", source: `${KENNEY}/interface-sounds/Audio/select_001.ogg`, bitrate: "80k" },
  { group: "sfx", file: "ui-back.mp3", source: `${KENNEY}/interface-sounds/Audio/back_001.ogg`, bitrate: "80k" },
  { group: "sfx", file: "ui-confirm.mp3", source: `${KENNEY}/interface-sounds/Audio/confirmation_001.ogg`, bitrate: "80k" },
  { group: "sfx", file: "ui-error.mp3", source: `${KENNEY}/interface-sounds/Audio/error_001.ogg`, bitrate: "80k" },

  { group: "sfx", file: "gavel.mp3", source: `${KENNEY}/impact-sounds/Audio/impactPlank_medium_001.ogg`, bitrate: "80k" },
  { group: "sfx", file: "bell.mp3", source: `${KENNEY}/impact-sounds/Audio/impactBell_heavy_000.ogg`, bitrate: "80k" },
  { group: "sfx", file: "card-flip.mp3", source: `${KENNEY}/rpg-audio/Audio/bookFlip1.ogg`, bitrate: "80k" },
  { group: "sfx", file: "paper-open.mp3", source: `${KENNEY}/rpg-audio/Audio/bookOpen.ogg`, bitrate: "80k" },
  { group: "sfx", file: "potion.mp3", source: `${KENNEY}/interface-sounds/Audio/glass_001.ogg`, bitrate: "80k" },
  { group: "sfx", file: "death.mp3", source: `${KENNEY}/rpg-audio/Audio/knifeSlice.ogg`, bitrate: "80k" },
  { group: "sfx", file: "lock.mp3", source: `${KENNEY}/rpg-audio/Audio/metalLatch.ogg`, bitrate: "80k" },
  { group: "sfx", file: "chime.mp3", source: `${KENNEY}/interface-sounds/Audio/confirmation_004.ogg`, bitrate: "80k" },
  { group: "sfx", file: "game-win.mp3", source: `${KENNEY}/music-jingles/Audio/Steel jingles/jingles_STEEL07.ogg`, bitrate: "96k" },
  { group: "sfx", file: "game-lose.mp3", source: `${KENNEY}/music-jingles/Audio/Pizzicato jingles/jingles_PIZZI07.ogg`, bitrate: "96k" },
];

function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
}

function transcode(item) {
  const src = path.join(SRC, item.source);
  const destDir = path.join(OUT, item.group);
  const dest = path.join(destDir, item.file);
  if (!existsSync(src)) {
    console.error(`missing source: ${item.source}`);
    return { ok: false, size: 0 };
  }
  ensureDir(destDir);
  if (CHECK && existsSync(dest)) {
    return { ok: true, size: statSync(dest).size };
  }
  const loudness = item.group === "bgm" ? -18 : -16;
  const args = [
    "-y", "-hide_banner", "-loglevel", "error", "-i", src,
    "-af", `loudnorm=I=${loudness}:TP=-1.5:LRA=7`,
    "-ar", "44100",
    ...(item.stereo ? ["-ac", "2"] : ["-ac", "1"]),
    "-c:a", "libmp3lame", "-b:a", item.bitrate ?? "80k",
    dest,
  ];
  const result = spawnSync("ffmpeg", args, { stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`ffmpeg failed: ${item.source}`);
    return { ok: false, size: 0 };
  }
  return { ok: true, size: statSync(dest).size };
}

let total = 0;
let failed = 0;
for (const item of ITEMS) {
  const { ok, size } = transcode(item);
  if (!ok) {
    failed += 1;
    continue;
  }
  total += size;
  console.log(`  ${item.group}/${item.file.padEnd(22)} ${(size / 1024).toFixed(1).padStart(7)} KB`);
}
console.log(`total: ${(total / 1024 / 1024).toFixed(2)} MB (${ITEMS.length} files)`);
if (existsSync(OUT)) {
  for (const group of ["bgm", "sfx"]) {
    const dir = path.join(OUT, group);
    if (existsSync(dir)) console.log(`  ${group}: ${readdirSync(dir).length} files`);
  }
}
process.exit(failed ? 1 : 0);
