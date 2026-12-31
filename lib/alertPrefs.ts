/** Browser-persisted COP alarm mute and volume. Audio unlock is session-only. */

export const ALERT_PREFS_KEY = "cop.alertAudio";

export type AlertPrefs = {
  muted: boolean;
  volume: number;
};

export const DEFAULT_ALERT_PREFS: AlertPrefs = {
  muted: false,
  volume: 0.55,
};

export type PrefsStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_ALERT_PREFS.volume;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return Math.round(value * 100) / 100;
}

export function parseAlertPrefs(raw: unknown): AlertPrefs {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_ALERT_PREFS };
  const row = raw as { muted?: unknown; volume?: unknown };
  return {
    muted: row.muted === true,
    volume:
      typeof row.volume === "number"
        ? clampVolume(row.volume)
        : DEFAULT_ALERT_PREFS.volume,
  };
}

export function loadAlertPrefs(
  storage: PrefsStorage | null | undefined,
): AlertPrefs {
  if (!storage) return { ...DEFAULT_ALERT_PREFS };
  try {
    const raw = storage.getItem(ALERT_PREFS_KEY);
    if (!raw) return { ...DEFAULT_ALERT_PREFS };
    return parseAlertPrefs(JSON.parse(raw) as unknown);
  } catch {
    return { ...DEFAULT_ALERT_PREFS };
  }
}

export function saveAlertPrefs(
  storage: PrefsStorage | null | undefined,
  prefs: AlertPrefs,
): void {
  if (!storage) return;
  storage.setItem(
    ALERT_PREFS_KEY,
    JSON.stringify({
      muted: prefs.muted === true,
      volume: clampVolume(prefs.volume),
    }),
  );
}
