import { describe, expect, it } from "vitest";
import {
  ALERT_PREFS_KEY,
  clampVolume,
  loadAlertPrefs,
  parseAlertPrefs,
  saveAlertPrefs,
} from "../lib/alertPrefs";

function memoryStorage(initial?: Record<string, string>) {
  const data = { ...(initial ?? {}) };
  return {
    getItem(key: string) {
      return data[key] ?? null;
    },
    setItem(key: string, value: string) {
      data[key] = value;
    },
    data,
  };
}

describe("alert prefs", () => {
  it("clamps volume into 0–1", () => {
    expect(clampVolume(-2)).toBe(0);
    expect(clampVolume(1.8)).toBe(1);
    expect(clampVolume(0.456)).toBe(0.46);
    expect(clampVolume(Number.NaN)).toBe(0.55);
  });

  it("defaults when storage is empty or corrupt", () => {
    expect(loadAlertPrefs(null)).toEqual({ muted: false, volume: 0.55 });
    expect(parseAlertPrefs(null)).toEqual({ muted: false, volume: 0.55 });
    const storage = memoryStorage({ [ALERT_PREFS_KEY]: "{not json" });
    expect(loadAlertPrefs(storage)).toEqual({ muted: false, volume: 0.55 });
  });

  it("persists mute and volume without an audio-unlock flag", () => {
    const storage = memoryStorage();
    saveAlertPrefs(storage, { muted: true, volume: 0.2 });
    expect(JSON.parse(storage.data[ALERT_PREFS_KEY])).toEqual({
      muted: true,
      volume: 0.2,
    });
    expect(loadAlertPrefs(storage)).toEqual({ muted: true, volume: 0.2 });
  });
});
