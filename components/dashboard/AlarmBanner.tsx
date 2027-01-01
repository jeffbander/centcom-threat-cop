"use client";

import { useAlarm } from "./AlarmContext";

export function AlarmBanner() {
  const {
    previewActive,
    previewOverlay,
    visualLevel,
    bannerTitle,
    bannerDetail,
    audioUnlocked,
    stopPreview,
    acknowledgeCurrent,
  } = useAlarm();

  if (visualLevel === "none" && !previewActive) return null;

  const tone =
    visualLevel === "launch"
      ? "gsm-alarm-banner gsm-alarm-launch"
      : visualLevel === "high"
        ? "gsm-alarm-banner gsm-alarm-high"
        : "gsm-alarm-banner gsm-alarm-system";

  const stageLabel = previewOverlay
    ? `Stage ${previewOverlay.stageIndex} / ${previewOverlay.stageCount}`
    : null;

  return (
    <div
      className={tone}
      role="alert"
      aria-live="assertive"
      data-alarm-level={visualLevel}
      data-preview={previewActive ? "true" : "false"}
    >
      <div className="gsm-alarm-mark" aria-hidden>
        {visualLevel === "launch" ? "▲" : visualLevel === "high" ? "■" : "●"}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em]">
          COP alarm
          {visualLevel !== "none" ? ` · ${visualLevel}` : ""}
          {stageLabel ? ` · ${stageLabel}` : ""}
        </p>
        <p className="gsm-alarm-title">{bannerTitle}</p>
        <p className="text-sm opacity-90">{bannerDetail}</p>
        {!audioUnlocked ? (
          <p className="mt-0.5 text-[10px] font-mono uppercase tracking-[0.12em]">
            Audio locked — use Enable audio to hear alarms
          </p>
        ) : null}
      </div>
      {previewActive ? (
        <button
          type="button"
          onClick={stopPreview}
          className="shrink-0 rounded border border-current px-3 py-1.5 text-xs font-mono uppercase tracking-[0.12em]"
        >
          Stand down
        </button>
      ) : (
        <button
          type="button"
          onClick={acknowledgeCurrent}
          className="shrink-0 rounded border border-current px-3 py-1.5 text-xs font-mono uppercase tracking-[0.12em]"
        >
          Acknowledge
        </button>
      )}
    </div>
  );
}
