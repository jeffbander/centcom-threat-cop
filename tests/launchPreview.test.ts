import { describe, expect, it } from "vitest";
import {
  PREVIEW_ID_PREFIX,
  PREVIEW_STEPS,
  buildPreviewOverlay,
  isPreviewId,
  previewStepAt,
  previewTrackAt,
} from "../lib/launchPreview";

const NOW = Date.parse("2026-12-30T18:00:00Z");

describe("launch preview drill", () => {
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
    expect(overlay.launch?.status).toBe("SIMULATED");
    expect(overlay.alerts.every((a) => a.id.startsWith(PREVIEW_ID_PREFIX))).toBe(
      true,
    );
    expect(overlay.timelineItems.some((i) => i.kind === "launch")).toBe(true);
    expect(overlay.step.title).toMatch(/SIMULATED/);
  });

  it("moves the drill track toward the watch box over time", () => {
    const start = previewTrackAt(0);
    const later = previewTrackAt(8200);
    expect(later.latitude).toBeGreaterThan(start.latitude);
    expect(later.longitude).toBeGreaterThan(start.longitude);
    expect(buildPreviewOverlay(0, NOW).showLaunch).toBe(false);
    expect(buildPreviewOverlay(0, NOW).track).toBeNull();
  });
});
