import { describe, expect, it } from "vitest";
import { loadViewportPublicCameras } from "@/lib/publicCameraLoad";
import {
  bboxTooLarge,
  camerasInBbox,
  mergePublicCameras,
  publicWebcamBboxQuery,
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

  it("asks Overpass only for public webcam tags", () => {
    const query = publicWebcamBboxQuery(35.6, 139.6, 35.8, 139.8);
    expect(query).toContain('nwr["tourism"="webcam"]');
    expect(query).toContain('nwr["surveillance"="webcam"]');
    expect(query).toContain('nwr["information"="webcam"]');
    expect(query?.toLowerCase()).not.toContain("argos");
    expect(query).not.toContain("wayback");
  });

  it("loads viewport cameras without the Wayback catalog", async () => {
    const urls: string[] = [];
    const zoomedOut = await loadViewportPublicCameras(
      { south: -20, west: 10, north: 50, east: 80, zoom: 3 },
      async (input) => {
        urls.push(String(input));
        return new Response("{}", { status: 500 });
      },
    );
    expect(urls).toEqual([]);
    expect(zoomedOut.osmStatus).toBe("SKIPPED");
    expect(zoomedOut.cameras.length).toBeGreaterThan(5);
    expect(zoomedOut.errorSummary ?? "").not.toMatch(/wayback/i);

    const loaded = await loadViewportPublicCameras(
      { south: 40.7, west: -74.02, north: 40.78, east: -73.96, zoom: 13 },
      async (input) => {
        urls.push(String(input));
        expect(String(input).toLowerCase()).not.toContain("wayback");
        expect(String(input).toLowerCase()).not.toContain("argos");
        return new Response(
          JSON.stringify({
            elements: [
              {
                id: 42,
                lat: 40.756,
                lon: -73.986,
                tags: {
                  name: "Times Square North View",
                  surveillance: "webcam",
                  website: "https://www.earthcam.com/cams/newyork/timessquare/",
                },
              },
            ],
          }),
          { status: 200 },
        );
      },
    );
    expect(loaded.osmStatus).toBe("LIVE");
    expect(loaded.cameras.some((c) => c.id === "osm:42")).toBe(true);
    expect(loaded.errorSummary).toBeUndefined();
    expect(urls[0]).toContain("overpass-api.de");
  });

  it("keeps curated cameras when Overpass fails", async () => {
    const result = await loadViewportPublicCameras(
      { south: 40.7, west: -74.02, north: 40.78, east: -73.96, zoom: 13 },
      async () => {
        throw new Error("network");
      },
    );
    expect(result.osmStatus).toBe("UNAVAILABLE");
    expect(result.errorSummary).toBe("OSM Overpass unavailable");
    expect(result.cameras.length).toBeGreaterThan(5);
    expect(result.errorSummary).not.toMatch(/wayback/i);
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
