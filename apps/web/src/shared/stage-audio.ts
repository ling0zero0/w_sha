import type { SceneKey } from "../game/phase-presentation";

const STORAGE_KEY = "werewolf-stage-audio-enabled";

const sceneBgm: Record<SceneKey, string> = {
  "waiting-hall": "/assets/audio/bgm/day-mystic.mp3",
  "deep-night": "/assets/audio/bgm/night-sanctum.mp3",
  "dawn-village": "/assets/audio/bgm/day-hope.mp3",
  "day-square": "/assets/audio/bgm/day-mystic.mp3",
  "good-victory": "/assets/audio/bgm/day-hope.mp3",
  "wolf-victory": "/assets/audio/bgm/night-sanctum.mp3"
};

export class StageAudioController {
  private enabled = false;
  private loaded = false;
  private scene: SceneKey = "waiting-hall";
  private bgm: HTMLAudioElement | null = null;

  private restorePreference() {
    if (this.loaded || typeof window === "undefined") return;
    this.loaded = true;
    try {
      this.enabled = window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      this.enabled = false;
    }
  }

  isEnabled(): boolean {
    this.restorePreference();
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.loaded = true;
    this.enabled = enabled;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
      } catch {
        // ignore storage failures
      }
    }
    if (enabled) this.playSceneBgm();
    else this.stopBgm();
  }

  setScene(scene: SceneKey, withCue = false): void {
    this.restorePreference();
    const changed = scene !== this.scene;
    this.scene = scene;
    if (!this.enabled) return;
    if (changed || !this.bgm) this.playSceneBgm();
    if (withCue && changed) {
      if (scene === "deep-night") this.playSfx("bell");
      else if (scene === "dawn-village") this.playSfx("chime");
      else if (scene === "day-square") this.playSfx("gavel");
      else if (scene === "good-victory" || scene === "wolf-victory") this.playSfx(scene === "good-victory" ? "game-win" : "game-lose");
    }
  }

  playSfx(name: string): void {
    this.restorePreference();
    if (!this.enabled || typeof Audio === "undefined") return;
    try {
      const audio = new Audio(`/assets/audio/sfx/${name}.mp3`);
      audio.volume = 0.55;
      void audio.play().catch(() => undefined);
    } catch {
      // Audio unavailable: silently ignore.
    }
  }

  private playSceneBgm(): void {
    if (!this.enabled || typeof Audio === "undefined") return;
    const src = sceneBgm[this.scene];
    if (this.bgm && this.bgm.src.endsWith(src) && !this.bgm.paused) return;
    this.stopBgm();
    try {
      const bgm = new Audio(src);
      bgm.loop = true;
      bgm.volume = 0.26;
      this.bgm = bgm;
      void bgm.play().catch(() => undefined);
    } catch {
      this.bgm = null;
    }
  }

  private stopBgm(): void {
    if (this.bgm) {
      this.bgm.pause();
      this.bgm = null;
    }
  }
}

export const stageAudio = new StageAudioController();
