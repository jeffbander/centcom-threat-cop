import { describe, expect, it } from "vitest";
import {
  PREVIEW_ID_PREFIX,
  PREVIEW_STEPS,
  PREVIEW_WATCH_BOX,
  buildPreviewOverlay,
  isPreviewId,
  previewStepAt,
  previewTrackAt,
} from "../lib/launchPreview";

const NOW = Date.parse("2026-12-30T18:00:00Z");
const DISCLAIMER =
  /simulated|preview|drill|fake|not a live|not confidential|unclassified/i;

function visiblePreviewStrings(elapsedMs: number): string[] {
  const overlay = buildPreviewOverlay(elapsedMs, NOW);
  const track = overlay.track;
  const launch = overlay.launch;
  return [
    overlay.step.title,
    overlay.step.detail,
    overlay.watchBox?.name ?? "",
    track?.callsign ?? "",
    track?.registration ?? "",
    track?.typeCode ?? "",
    launch?.name ?? "",
    launch?.provider ?? "",
    launch?.rocket ?? "",
    launch?.pad ?? "",
    launch?.location ?? "",
    launch?.status ?? "",
    ...overlay.alerts.flatMap((alert) => [alert.boxName, alert.hit.title]),
    ...overlay.timelineItems.map((item) => item.title),
  ].filter(Boolean);
}

describe("launch watch scenario", () => {
  it("walks system, high, watch, then launch-detected", () => {
    expect(previewStepAt(0).id).toBe("arm");
    expect(previewStepAt(2200).id).toBe("track");
    expect(previewStepAt(5000).id).toBe("watch");
    expect(previewStepAt(8200).id).toBe("launch");
    expect(PREVIEW_STEPS.map((s) => s.sound)).toEqual([
      "system",
      "high",
      "high",
      "launch",
    ]);
  });

  it("keeps sample contacts on preview ids and off live feeds", () => {
    const overlay = buildPreviewOverlay(9000, NOW);
    expect(overlay.track && isPreviewId(overlay.track.id)).toBe(true);
    expect(overlay.launch && isPreviewId(overlay.launch.id)).toBe(true);
    expect(overlay.launch?.status).toBe("DETECTED");
    expect(overlay.alerts.every((a) => a.id.startsWith(PREVIEW_ID_PREFIX))).toBe(
      true,
    );
    expect(overlay.timelineItems.some((i) => i.kind === "launch")).toBe(true);
    expect(overlay.step.title).toBe("LAUNCH DETECTED");
    expect(PREVIEW_WATCH_BOX.id.startsWith(PREVIEW_ID_PREFIX)).toBe(true);
  });

  it("keeps on-screen scenario names free of demo disclaimers", () => {
    for (const elapsed of [0, 2200, 5000, 9000]) {
      for (const value of visiblePreviewStrings(elapsed)) {
        expect(value).not.toMatch(DISCLAIMER);
      }
    }
  });

  it("moves the watch track toward the watch box over time", () => {
    const start = previewTrackAt(0);
    const later = previewTrackAt(8200);
    expect(later.latitude).toBeGreaterThan(start.latitude);
    expect(later.longitude).toBeGreaterThan(start.longitude);
    expect(buildPreviewOverlay(0, NOW).showLaunch).toBe(false);
    expect(buildPreviewOverlay(0, NOW).track).toBeNull();
  });
});
