import { describe, expect, it } from "vitest";
import {
  bboxTooLarge,
  camerasInBbox,
  mergePublicCameras,
  type MapPublicCam,
} from "@/lib/publicCameras";
import { parseWindyWebcams, windyBboxQuery } from "@/convex/lib/windyWebcams";
import { parseOverpassWebcamsBbox } from "@/convex/lib/tracks";
import { allCuratedWebcams } from "@/convex/lib/publicWebcams";

const cam = (id: string, lat: number, lon: number): MapPublicCam => ({
  id,
  name: id,
  operator: "test",
  latitude: lat,
  longitude: lon,
  distanceKm: 1,
  pageUrl: "https://example.com/cam",
  stillUrl: null,
  note: "public",
});

describe("public camera helpers", () => {
  it("merges by id and caps the list", () => {
    const merged = mergePublicCameras(
      [
        [cam("a", 1, 1), cam("b", 2, 2)],
        [cam("a", 1, 1), cam("c", 3, 3)],
      ],
      2,
    );
    expect(merged.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("flags a world-scale bbox as too large", () => {
    expect(bboxTooLarge(-80, -170, 80, 170)).toBe(true);
    expect(bboxTooLarge(35.6, 139.6, 35.7, 139.8)).toBe(false);
  });

  it("filters cameras to a viewport", () => {
    const hits = camerasInBbox(
      [cam("in", 35.66, 139.7), cam("out", 10, 10)],
      35.6,
      139.6,
      35.7,
      139.8,
    );
    expect(hits.map((c) => c.id)).toEqual(["in"]);
  });

  it("exposes curated cameras for the live map", () => {
    const cams = allCuratedWebcams();
    expect(cams.length).toBeGreaterThan(5);
    expect(cams.every((c) => c.pageUrl.startsWith("https://"))).toBe(true);
  });
});

describe("viewport webcam parsers", () => {
  it("parses OSM bbox webcams with https urls", () => {
    const cams = parseOverpassWebcamsBbox(
      {
        elements: [
          {
            id: 99,
            lat: 35.659,
            lon: 139.7,
            tags: {
              name: "Shibuya public cam",
              tourism: "webcam",
              website: "https://example.com/shibuya",
            },
          },
        ],
      },
      { latitude: 35.6595, longitude: 139.7005 },
    );
    expect(cams).toHaveLength(1);
    expect(cams[0].pageUrl).toBe("https://example.com/shibuya");
  });

  it("parses Windy v3 listings and builds a bbox query", () => {
    const cams = parseWindyWebcams(
      {
        webcams: [
          {
            webcamId: 123,
            title: "Harbor cam",
            location: { latitude: 35.6, longitude: 139.7, city: "Tokyo" },
            urls: { detail: "https://www.windy.com/webcams/123" },
            images: { current: { preview: "https://images.windy.com/preview.jpg" } },
          },
        ],
      },
      { latitude: 35.66, longitude: 139.7 },
    );
    expect(cams).toHaveLength(1);
    expect(cams[0].id).toBe("windy:123");
    expect(cams[0].stillUrl).toContain("https://");
    expect(windyBboxQuery({ south: 35, west: 139, north: 36, east: 140 })).toContain(
      "bbox=36%2C140%2C35%2C139",
    );
  });
});
