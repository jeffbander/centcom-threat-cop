import { describe, expect, it } from "vitest";
import {
  attachCamerasToMinute,
  buildTimedItems,
  camerasNearItems,
  clampPlayhead,
  contactsAtPlayhead,
  filterByMoment,
  formatMinuteUtc,
  itemsInMinute,
  minuteStart,
  positionAtTime,
  uniqueMinuteMarks,
} from "../lib/opsTimeline";

const NOW = Date.parse("2026-12-28T18:07:30Z");

describe("ops timeline", () => {
  it("buckets timestamps to the minute", () => {
    expect(minuteStart(NOW)).toBe(Date.parse("2026-12-28T18:07:00Z"));
    expect(formatMinuteUtc(NOW)).toBe("2026-12-28 18:07Z");
  });

  it("clamps the playhead to the last 24 hours", () => {
    const end = minuteStart(NOW);
    expect(clampPlayhead(end + 60_000, NOW)).toBe(end);
    expect(clampPlayhead(end - 48 * 3600_000, NOW)).toBe(end - 24 * 3600_000);
  });

  it("picks the nearest track sample within five minutes", () => {
    const points = [
      { t: NOW - 10 * 60_000, latitude: 10, longitude: 20 },
      { t: NOW - 60_000, latitude: 11, longitude: 21 },
    ];
    expect(positionAtTime(points, NOW)?.latitude).toBe(11);
    expect(positionAtTime(points, NOW - 20 * 60_000)).toBeNull();
  });

  it("ties cameras to items in the same place and minute", () => {
    const minute = minuteStart(NOW);
    const timed = [
      {
        id: "q1",
        kind: "quake" as const,
        title: "M5.1",
        latitude: 35.6,
        longitude: 139.7,
        at: minute + 12_000,
      },
    ];
    const cameras = [
      {
        id: "cam-near",
        name: "Tokyo public cam",
        latitude: 35.66,
        longitude: 139.72,
      },
      {
        id: "cam-far",
        name: "Osaka public cam",
        latitude: 34.7,
        longitude: 135.5,
      },
    ];
    const tied = attachCamerasToMinute(timed, cameras, minute);
    expect(tied.map((i) => i.id)).toEqual(["q1", "cam-near"]);
    expect(camerasNearItems(cameras, timed).map((c) => c.id)).toEqual([
      "cam-near",
    ]);
  });

  it("builds timed items from tracks, quakes, fires, and news", () => {
    const items = buildTimedItems({
      now: NOW,
      snapshotAt: NOW,
      adsb: [
        {
          id: "adsb:abc",
          callsign: "RCH1",
          latitude: 26,
          longitude: 50,
        },
      ],
      ais: [],
      quakes: [
        {
          id: "us7000",
          title: "M4.2",
          latitude: 27,
          longitude: 51,
          occurredAt: NOW - 120_000,
        },
      ],
      firms: [
        {
          id: "firms:1",
          latitude: 26.2,
          longitude: 50.1,
          acquiredAt: NOW - 30_000,
        },
      ],
      news: [
        {
          id: "evt1",
          headline: "Port disruption",
          latitude: 26.1,
          longitude: 50.2,
          occurredAt: NOW - 10_000,
        },
      ],
      tracks: [
        {
          contactId: "adsb:abc",
          kind: "adsb",
          points: [
            { t: NOW - 180_000, latitude: 25.9, longitude: 49.9 },
            { t: NOW - 20_000, latitude: 26, longitude: 50 },
          ],
        },
      ],
    });
    expect(items.some((i) => i.kind === "adsb" && i.latitude === 25.9)).toBe(
      true,
    );
    expect(itemsInMinute(items, NOW).some((i) => i.kind === "news")).toBe(true);
    expect(uniqueMinuteMarks(items, NOW).length).toBeGreaterThan(0);
  });

  it("replays aircraft at the scrubbed minute and hides stale snapshots", () => {
    const live = [
      { id: "adsb:abc", latitude: 26, longitude: 50, callsign: "RCH1" },
    ];
    const tracks = [
      {
        contactId: "adsb:abc",
        kind: "adsb" as const,
        points: [{ t: NOW - 40 * 60_000, latitude: 24, longitude: 48 }],
      },
    ];
    const replayed = contactsAtPlayhead(
      live,
      tracks,
      NOW - 40 * 60_000,
      false,
      NOW,
    );
    expect(replayed[0]?.latitude).toBe(24);
    const hidden = contactsAtPlayhead(
      live,
      [],
      NOW - 40 * 60_000,
      false,
      NOW,
    );
    expect(hidden).toHaveLength(0);
  });

  it("filters fires and news to the selected moment unless live", () => {
    const rows = [
      { id: "a", at: NOW - 2 * 60_000 },
      { id: "b", at: NOW - 40 * 60_000 },
    ];
    expect(filterByMoment(rows, NOW, true, (r) => r.at)).toHaveLength(2);
    expect(
      filterByMoment(rows, NOW, false, (r) => r.at).map((r) => r.id),
    ).toEqual(["a"]);
  });

  it("replays stored contacts that left the live snapshot", () => {
    const tracks = [
      {
        contactId: "adsb:gone",
        kind: "adsb" as const,
        points: [{ t: NOW - 40 * 60_000, latitude: 24.5, longitude: 48.5 }],
      },
    ];
    const replayed = contactsAtPlayhead(
      [],
      tracks,
      NOW - 40 * 60_000,
      false,
      NOW,
      (track, pos) => ({
        id: track.contactId,
        latitude: pos.latitude,
        longitude: pos.longitude,
        callsign: track.contactId,
      }),
    );
    expect(replayed).toEqual([
      {
        id: "adsb:gone",
        latitude: 24.5,
        longitude: 48.5,
        callsign: "adsb:gone",
      },
    ]);
    const items = buildTimedItems({
      now: NOW,
      snapshotAt: NOW,
      adsb: [],
      ais: [],
      quakes: [],
      firms: [],
      news: [],
      tracks,
    });
    expect(items.some((i) => i.id === "adsb:gone" && i.latitude === 24.5)).toBe(
      true,
    );
  });

  it("timestamps ADS-B and AIS with their own snapshot times", () => {
    const adsbAt = NOW - 2 * 60_000;
    const aisAt = NOW - 5 * 60_000;
    const items = buildTimedItems({
      now: NOW,
      snapshotAt: NOW,
      adsbSnapshotAt: adsbAt,
      aisSnapshotAt: aisAt,
      adsb: [
        {
          id: "adsb:abc",
          callsign: "RCH1",
          latitude: 26,
          longitude: 50,
        },
      ],
      ais: [
        {
          id: "ais:123",
          name: "SEA1",
          latitude: 25,
          longitude: 51,
        },
      ],
      quakes: [],
      firms: [],
      news: [],
      tracks: [],
    });
    expect(items.find((i) => i.id === "adsb:abc")?.at).toBe(adsbAt);
    expect(items.find((i) => i.id === "ais:123")?.at).toBe(aisAt);
  });
});
