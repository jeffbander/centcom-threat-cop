import { describe, expect, it } from "vitest";
import {
  hitTestMarkers,
  poseFacing,
  projectLatLon,
  unprojectScreen,
  wrapLon,
} from "@/lib/globe";

describe("globe projection", () => {
  const pose = poseFacing(20, 40);
  const cx = 200;
  const cy = 200;
  const radius = 150;

  it("puts the facing point at the disk center", () => {
    const p = projectLatLon(20, 40, pose, cx, cy, radius);
    expect(p.visible).toBe(true);
    expect(p.x).toBeCloseTo(cx, 5);
    expect(p.y).toBeCloseTo(cy, 5);
  });

  it("hides the antipode", () => {
    const p = projectLatLon(-20, wrapLon(40 + 180), pose, cx, cy, radius);
    expect(p.visible).toBe(false);
  });

  it("round-trips a screen click back to lat/lon", () => {
    const tokyo = projectLatLon(35.66, 139.7, poseFacing(35.66, 139.7), cx, cy, radius);
    const back = unprojectScreen(tokyo.x, tokyo.y, poseFacing(35.66, 139.7), cx, cy, radius);
    expect(back).not.toBeNull();
    expect(back?.latitude).toBeCloseTo(35.66, 4);
    expect(back?.longitude).toBeCloseTo(139.7, 4);
  });

  it("hits the nearest visible marker", () => {
    const markers = [
      { id: "a", latitude: 20, longitude: 40 },
      { id: "b", latitude: 22, longitude: 42 },
    ];
    const hit = hitTestMarkers(markers, cx, cy, pose, cx, cy, radius, 12);
    expect(hit?.id).toBe("a");
  });

  it("returns null for a click outside the disk", () => {
    expect(unprojectScreen(10, 10, pose, cx, cy, radius)).toBeNull();
  });
});
