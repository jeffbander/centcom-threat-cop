import { describe, expect, it } from "vitest";
import { groupedLayerKeys, LAYER_GROUPS, LAYER_LABELS } from "@/lib/copLayout";

describe("COP layer groups", () => {
  it("keeps every visible overlay in exactly one group", () => {
    const keys = groupedLayerKeys();
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual([
      "adsb",
      "ais",
      "satellites",
      "firms",
      "quakes",
      "launches",
      "acled",
      "webcams",
      "aois",
      "osintInfra",
      "xOsint",
      "newsWire",
      "milHud",
    ]);
  });

  it("labels every grouped layer", () => {
    for (const group of LAYER_GROUPS) {
      expect(group.label.length).toBeGreaterThan(0);
      for (const key of group.keys) {
        expect(LAYER_LABELS[key]).toBeTruthy();
      }
    }
  });
});
