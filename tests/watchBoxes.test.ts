import { describe, expect, it } from "vitest";
import {
  defaultWatchBoxName,
  detectWatchEntries,
  hitsInsideBox,
  isValidWatchBox,
  normalizeWatchBox,
  occupancyKey,
  pointInWatchBox,
} from "../lib/watchBoxes";

describe("watch boxes", () => {
  it("normalizes a dragged rectangle and rejects tiny or huge boxes", () => {
    const box = normalizeWatchBox(
      { latitude: 27, longitude: 51 },
      { latitude: 26, longitude: 50 },
    );
    expect(box).toEqual({ south: 26, west: 50, north: 27, east: 51 });
    expect(
      normalizeWatchBox(
        { latitude: 26, longitude: 50 },
        { latitude: 26.001, longitude: 50.001 },
      ),
    ).toBeNull();
    expect(
      normalizeWatchBox(
        { latitude: 0, longitude: 0 },
        { latitude: 40, longitude: 10 },
      ),
    ).toBeNull();
    expect(isValidWatchBox({ south: 26, west: 50, north: 27, east: 51 })).toBe(
      true,
    );
  });

  it("detects points inside a box", () => {
    const box = { south: 26, west: 50, north: 27, east: 51 };
    expect(pointInWatchBox(26.5, 50.5, box)).toBe(true);
    expect(pointInWatchBox(25.9, 50.5, box)).toBe(false);
    const hits = hitsInsideBox(
      [
        {
          id: "adsb:1",
          kind: "adsb",
          title: "RCH1",
          latitude: 26.4,
          longitude: 50.2,
        },
        {
          id: "firms:9",
          kind: "firms",
          title: "hotspot",
          latitude: 10,
          longitude: 10,
        },
      ],
      box,
    );
    expect(hits.map((h) => h.id)).toEqual(["adsb:1"]);
  });

  it("alerts only after occupancy is primed and a contact enters", () => {
    const boxId = "box1";
    const inside = [
      {
        id: "ais:1",
        kind: "ais" as const,
        title: "VESSEL",
        latitude: 26.5,
        longitude: 50.5,
      },
    ];
    const primed = detectWatchEntries(new Set(), boxId, inside, false);
    expect(primed.entered).toHaveLength(0);
    expect(primed.nextInside.has(occupancyKey(boxId, "ais:1"))).toBe(true);

    const stay = detectWatchEntries(primed.nextInside, boxId, inside, true);
    expect(stay.entered).toHaveLength(0);

    const left = detectWatchEntries(stay.nextInside, boxId, [], true);
    expect(left.nextInside.has(occupancyKey(boxId, "ais:1"))).toBe(false);

    const entered = detectWatchEntries(left.nextInside, boxId, inside, true);
    expect(entered.entered.map((h) => h.id)).toEqual(["ais:1"]);
  });

  it("names boxes in order", () => {
    expect(defaultWatchBoxName(0)).toBe("Watch 1");
    expect(defaultWatchBoxName(3)).toBe("Watch 4");
  });
});
