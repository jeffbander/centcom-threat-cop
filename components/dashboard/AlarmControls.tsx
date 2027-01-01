"use client";

import { useAlarm } from "./AlarmContext";

export function AlarmControls() {
  const {
    audioUnlocked,
    muted,
    volume,
    previewActive,
    enableAudio,
    setMuted,
    setVolume,
    startPreview,
    stopPreview,
  } = useAlarm();

  return (
    <>
      <div
        className="gsm-header-cluster"
        data-cluster="audio"
        aria-label="Audio controls"
      >
        <span className="gsm-header-cluster-label">Audio</span>
        {!audioUnlocked ? (
          <button
            type="button"
            onClick={() => void enableAudio()}
            className="rounded border border-[var(--high)] px-2 py-1 text-[var(--high)] hover:bg-[var(--high-wash)]"
          >
            Enable audio
          </button>
        ) : (
          <span className="text-[10px] uppercase tracking-[0.12em] text-[var(--ok)]">
            Audio on
          </span>
        )}
        <button
          type="button"
          onClick={() => setMuted(!muted)}
          aria-pressed={muted}
          className="rounded border border-[var(--border)] px-2 py-1 text-[var(--text-muted)] hover:text-[var(--text)]"
        >
          {muted ? "Unmute" : "Mute"}
          <span className="ml-1 text-[9px] text-[var(--text-faint)]">M</span>
        </button>
        <label className="flex items-center gap-1 text-[var(--text-muted)]">
          <span className="sr-only">Alarm volume</span>
          <span aria-hidden>Vol</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="w-16 accent-[var(--accent-dim)]"
            aria-label="Alarm volume"
          />
        </label>
      </div>

      <div
        className="gsm-header-cluster"
        data-cluster="launch"
        aria-label="Launch watch"
      >
        <span className="gsm-header-cluster-label">Watch</span>
        <button
          type="button"
          onClick={() => (previewActive ? stopPreview() : startPreview())}
          aria-pressed={previewActive}
          className={`rounded border px-2 py-1 uppercase tracking-[0.1em] ${
            previewActive
              ? "border-[var(--demo)] bg-[var(--demo-wash)] text-[var(--demo)]"
              : "border-[var(--border-strong)] text-[var(--text)] hover:bg-[var(--bg-hover)]"
          }`}
        >
          {previewActive ? "Stand down" : "Launch watch"}
          <span className="ml-1 text-[9px] opacity-70">
            {previewActive ? "S" : "W"}
          </span>
        </button>
      </div>
    </>
  );
}
