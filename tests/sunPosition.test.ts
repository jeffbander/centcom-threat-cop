import { describe, expect, it } from "vitest";
import {
  estimateShadow,
  longitudeOffsetHours,
  shadowLinePoints,
  sunPosition,
  utcFromLocalClock,
} from "@/lib/sunPosition";

describe("sunPosition", () => {
  it("puts the equinox noon sun high over the equator", () => {
    const when = new Date("2024-03-20T12:07:00Z");
    const sun = sunPosition(when, 0, 0);
    expect(sun.elevationDeg).toBeGreaterThan(80);
    expect(Math.abs(sun.declinationDeg)).toBeLessThan(2);
  });

  it("places the sun below the horizon at local midnight", () => {
    const when = utcFromLocalClock({
      year: 2024,
      month: 6,
      day: 21,
      hour: 0,
      offsetHours: 9,
    });
    const shadow = estimateShadow(when, 35.66, 139.7);
    expect(shadow.daylight).toBe(false);
    expect(shadow.shadowAzimuthDeg).toBeNull();
  });

  it("points the shadow opposite the sun in daylight", () => {
    const when = utcFromLocalClock({
      year: 2024,
      month: 6,
      day: 21,
      hour: 9,
      offsetHours: 9,
    });
    const shadow = estimateShadow(when, 35.66, 139.7);
    expect(shadow.daylight).toBe(true);
    expect(shadow.shadowAzimuthDeg).not.toBeNull();
    const delta = Math.abs(
      ((shadow.shadowAzimuthDeg ?? 0) - shadow.sun.azimuthDeg + 360) % 360,
    );
    expect(delta).toBeGreaterThan(170);
    expect(delta).toBeLessThan(190);
    expect(shadow.shadowLengthRatio).toBeGreaterThan(0);
  });

  it("approximates Tokyo offset from longitude", () => {
    expect(longitudeOffsetHours(139.7)).toBe(9);
  });

  it("draws a shadow segment away from the origin", () => {
    const line = shadowLinePoints(35.66, 139.7, 180, 0.4);
    expect(line).toHaveLength(2);
    expect(line[1][0]).toBeLessThan(line[0][0]);
  });
});
