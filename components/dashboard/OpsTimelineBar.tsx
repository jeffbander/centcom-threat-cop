"use client";

import { formatMinuteUtc, minuteStart, type OpsItem } from "@/lib/opsTimeline";

const KIND_LABEL: Record<OpsItem["kind"], string> = {
  adsb: "AIR",
  ais: "SEA",
  webcam: "CAM",
  quake: "EQ",
  firms: "FIRE",
  news: "NEWS",
  launch: "LNCH",
};

export function OpsTimelineBar({
  now,
  playhead,
  live,
  replaying,
  marks,
  momentItems,
  onScrub,
  onToggleLive,
  onToggleReplay,
  onSelectItem,
}: {
  now: number;
  playhead: number;
  live: boolean;
  replaying: boolean;
  marks: number[];
  momentItems: OpsItem[];
  onScrub: (minute: number) => void;
  onToggleLive: () => void;
  onToggleReplay: () => void;
  onSelectItem: (item: OpsItem) => void;
}) {
  const end = minuteStart(now);
  const start = end - 24 * 60 * 60 * 1000;
  const span = Math.max(1, end - start);
  const value = live ? end : playhead;

  return (
    <div
      className="gsm-ops-timeline shrink-0 border-t border-[var(--border)] bg-[#070b10] px-3 py-1.5"
      aria-label="Operations timeline"
    >
      <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.12em]">
        <span className="text-[var(--accent)]">Ops timeline</span>
        <span className="text-[var(--text-muted)] normal-case tracking-normal">
          {live ? "LIVE" : formatMinuteUtc(playhead)}
        </span>
        <button
          type="button"
          className="underline-offset-2 hover:underline text-[var(--text-muted)]"
          onClick={onToggleLive}
          aria-pressed={live}
        >
          {live ? "Scrub" : "Live"}
        </button>
        <button
          type="button"
          className="underline-offset-2 hover:underline text-[var(--text-muted)]"
          onClick={onToggleReplay}
          aria-pressed={replaying}
        >
          {replaying ? "Pause" : "Replay"}
        </button>
        <span className="ml-auto hidden sm:inline text-[var(--text-faint)] normal-case tracking-normal">
          Aircraft · ships · cams · quakes · fires · news
        </span>
      </div>
      <div className="relative mt-1">
        <input
          type="range"
          min={start}
          max={end}
          step={60_000}
          value={value}
          onChange={(e) => onScrub(Number(e.target.value))}
          className="w-full accent-[var(--accent-dim)]"
          aria-label="Scrub operations timeline"
        />
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2">
          {marks.slice(-80).map((m) => (
            <span
              key={m}
              className="absolute top-0 h-1 w-0.5 bg-[var(--accent)]/70"
              style={{ left: `${((m - start) / span) * 100}%` }}
            />
          ))}
        </div>
      </div>
      <ul className="mt-1 flex gap-1.5 overflow-x-auto gsm-scroll pb-0.5">
        {momentItems.length === 0 ? (
          <li className="text-[10px] text-[var(--text-faint)] font-mono">
            No contacts or events in this minute.
          </li>
        ) : (
          momentItems.slice(0, 24).map((item) => (
            <li key={`${item.kind}:${item.id}:${item.at}`}>
              <button
                type="button"
                onClick={() => onSelectItem(item)}
                className="whitespace-nowrap rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--accent)]"
              >
                <span className="text-[var(--accent)]">{KIND_LABEL[item.kind]}</span>{" "}
                {item.title}
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
