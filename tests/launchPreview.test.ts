import { describe, expect, it } from "vitest";
import {
  PREVIEW_ID_PREFIX,
  PREVIEW_STEPS,
  PREVIEW_WATCH_BOX,
  buildPreviewOverlay,
  isPreviewId,
  previewStepAt,
  previewTrackAt,
  previewTracksAt,
} from "../lib/launchPreview";

const NOW = Date.parse("2026-12-30T18:00:00Z");
const DISCLAIMER =
  /simulated|preview|drill|fake|not a live|not confidential|unclassified/i;

function visiblePreviewStrings(elapsedMs: number): string[] {
  const overlay = buildPreviewOverlay(elapsedMs, NOW);
  const launch = overlay.launch;
  return [
    overlay.step.title,
    overlay.step.detail,
    overlay.watchBox?.name ?? "",
    ...overlay.tracks.flatMap((track) => [
      track.callsign,
      track.registration,
      track.typeCode,
    ]),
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
  it("walks sensor, tracks, watch entries, pad status, then launch", () => {
    expect(previewStepAt(0).id).toBe("arm");
    expect(previewStepAt(1800).id).toBe("sensor");
    expect(previewStepAt(4000).id).toBe("track");
    expect(previewStepAt(6200).id).toBe("track2");
    expect(previewStepAt(8600).id).toBe("watch");
    expect(previewStepAt(10800).id).toBe("watch2");
    expect(previewStepAt(13000).id).toBe("status");
    expect(previewStepAt(15400).id).toBe("launch");
    expect(PREVIEW_STEPS.map((s) => s.sound)).toEqual([
      "system",
      "sensor",
      "high",
      "klaxon",
      "klaxon",
      "klaxon",
      "status",
      "launch",
    ]);
    expect(PREVIEW_STEPS).toHaveLength(8);
  });

  it("keeps sample contacts on preview ids and off live feeds", () => {
    const overlay = buildPreviewOverlay(16000, NOW);
    expect(overlay.tracks).toHaveLength(3);
    expect(overlay.tracks.every((track) => isPreviewId(track.id))).toBe(true);
    expect(overlay.track && isPreviewId(overlay.track.id)).toBe(true);
    expect(overlay.launch && isPreviewId(overlay.launch.id)).toBe(true);
    expect(overlay.launch?.status).toBe("DETECTED");
    expect(overlay.alerts.every((a) => a.id.startsWith(PREVIEW_ID_PREFIX))).toBe(
      true,
    );
    expect(overlay.timelineItems.some((i) => i.kind === "launch")).toBe(true);
    expect(overlay.step.title).toBe("LAUNCH DETECTED");
    expect(PREVIEW_WATCH_BOX.id.startsWith(PREVIEW_ID_PREFIX)).toBe(true);
    expect(overlay.alerts.length).toBeGreaterThanOrEqual(5);
  });

  it("adds tracks, watch entries, and timeline items in sequence", () => {
    expect(buildPreviewOverlay(0, NOW).tracks).toHaveLength(0);
    expect(buildPreviewOverlay(1800, NOW).watchBox?.name).toBe("HORMUZ WATCH");
    expect(previewTracksAt(4000).map((t) => t.callsign)).toEqual(["RCH41"]);
    expect(previewTracksAt(6200).map((t) => t.callsign)).toEqual([
      "RCH41",
      "REACH22",
    ]);
    expect(previewTracksAt(13000).map((t) => t.callsign)).toEqual([
      "RCH41",
      "REACH22",
      "NAVY11",
    ]);
    const watch = buildPreviewOverlay(8600, NOW);
    expect(watch.alerts.some((a) => a.hit.title === "RCH41")).toBe(true);
    const second = buildPreviewOverlay(10800, NOW);
    expect(second.alerts.some((a) => a.hit.title === "REACH22")).toBe(true);
    const status = buildPreviewOverlay(13000, NOW);
    expect(status.alerts.some((a) => a.hit.title === "HORMUZ PAD COMMIT")).toBe(
      true,
    );
    expect(status.timelineItems.map((i) => i.title)).toEqual(
      expect.arrayContaining([
        "HORMUZ RADAR SWEEP",
        "RCH41",
        "REACH22",
        "NAVY11",
        "HORMUZ PAD COMMIT",
      ]),
    );
  });

  it("keeps on-screen scenario names free of demo disclaimers", () => {
    for (const elapsed of [0, 1800, 4000, 6200, 8600, 10800, 13000, 16000]) {
      for (const value of visiblePreviewStrings(elapsed)) {
        expect(value).not.toMatch(DISCLAIMER);
      }
    }
  });

  it("moves the watch track toward the watch box over time", () => {
    const start = previewTrackAt(0);
    const later = previewTrackAt(15400);
    expect(later.latitude).toBeGreaterThan(start.latitude);
    expect(later.longitude).toBeGreaterThan(start.longitude);
    expect(buildPreviewOverlay(0, NOW).showLaunch).toBe(false);
    expect(buildPreviewOverlay(0, NOW).track).toBeNull();
  });
});
