"use client";

import { useAlarm } from "./AlarmContext";

export function AlarmBanner() {
  const {
    previewActive,
    visualLevel,
    bannerTitle,
    bannerDetail,
    audioUnlocked,
    stopPreview,
    dismissLiveAlarm,
  } = useAlarm();

  if (visualLevel === "none" && !previewActive) return null;

  const tone =
    visualLevel === "launch"
      ? "gsm-alarm-banner gsm-alarm-launch"
      : visualLevel === "high"
        ? "gsm-alarm-banner gsm-alarm-high"
        : "gsm-alarm-banner gsm-alarm-system";

  return (
    <div
      className={tone}
      role="alert"
      aria-live="assertive"
      data-alarm-level={visualLevel}
      data-preview={previewActive ? "true" : "false"}
    >
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em]">
          {previewActive ? "Preview / drill · simulated" : "COP alarm"}
          {visualLevel !== "none" ? ` · ${visualLevel}` : ""}
        </p>
        <p className="text-sm font-semibold">{bannerTitle}</p>
        <p className="text-xs opacity-90">{bannerDetail}</p>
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
          className="shrink-0 rounded border border-current px-2 py-1 text-xs font-mono uppercase tracking-[0.12em]"
        >
          Stop preview
        </button>
      ) : (
        <button
          type="button"
          onClick={dismissLiveAlarm}
          className="shrink-0 rounded border border-current px-2 py-1 text-xs font-mono uppercase tracking-[0.12em]"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}
