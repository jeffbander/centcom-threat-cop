import { describe, expect, it } from "vitest";
import {
  fetchWaybackCatalog,
  fillWaybackTileUrl,
  lonLatToTile,
  parseWaybackConfig,
  previewTileGrid,
  WAYBACK_CONFIG_URL,
  waybackTileUrlFromTemplate,
  yearlyWaybackReleases,
} from "@/lib/wayback";

const SAMPLE = {
  "12718": {
    itemTitle: "World Imagery (Wayback 2026-12-17)",
    itemURL:
      "https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/12718/{level}/{row}/{col}",
  },
  "58924": {
    itemTitle: "World Imagery (Wayback 2025-09-25)",
    itemURL:
      "https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/58924/{level}/{row}/{col}",
  },
  "111": {
    itemTitle: "World Imagery (Wayback 2025-01-01)",
    itemURL:
      "https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/111/{level}/{row}/{col}",
  },
  bad: {
    itemTitle: "Nope",
    itemURL: "https://evil.example/tile/{level}/{row}/{col}",
  },
};

describe("wayback catalog", () => {
  it("parses official Wayback templates and drops foreign hosts", () => {
    const releases = parseWaybackConfig(SAMPLE);
    expect(releases).toHaveLength(3);
    expect(releases[0].releaseDateLabel).toBe("2026-12-17");
    expect(releases[0].tileUrl).toContain("{z}/{y}/{x}");
    expect(releases.every((r) => r.tileUrl.includes("wayback.maptiles.arcgis.com"))).toBe(
      true,
    );
  });

  it("rejects non-Wayback tile hosts", () => {
    expect(
      waybackTileUrlFromTemplate(
        "https://example.com/tile/{level}/{row}/{col}",
      ),
    ).toBeNull();
  });

  it("keeps the newest release in each year", () => {
    const yearly = yearlyWaybackReleases(parseWaybackConfig(SAMPLE));
    expect(yearly.map((r) => r.year)).toEqual([2025, 2026]);
    expect(yearly[0].releaseDateLabel).toBe("2025-09-25");
  });

  it("maps Shibuya to a Web Mercator tile and fills the template", () => {
    const tile = lonLatToTile(139.7005, 35.6595, 13);
    expect(tile.z).toBe(13);
    expect(tile.x).toBeGreaterThan(0);
    expect(tile.y).toBeGreaterThan(0);
    const url = fillWaybackTileUrl(
      "https://wayback.maptiles.arcgis.com/tile/{z}/{y}/{x}",
      tile,
    );
    expect(url).toContain(`/${tile.z}/${tile.y}/${tile.x}`);
    expect(previewTileGrid(35.6595, 139.7005, 13, 1)).toHaveLength(9);
  });

  it("returns an empty list for malformed catalogs", () => {
    expect(parseWaybackConfig(null)).toEqual([]);
    expect(parseWaybackConfig([])).toEqual([]);
  });

  it("loads the public catalog without throwing", async () => {
    const result = await fetchWaybackCatalog(async (input) => {
      expect(String(input)).toBe(WAYBACK_CONFIG_URL);
      return new Response(JSON.stringify(SAMPLE), { status: 200 });
    });
    expect(result.status).toBe("LIVE");
    expect(result.errorSummary).toBeUndefined();
    expect(yearlyWaybackReleases(result.releases).map((r) => r.year)).toEqual([
      2025, 2026,
    ]);
  });

  it("reports an unavailable catalog when the public file fails", async () => {
    const result = await fetchWaybackCatalog(async () => {
      return new Response("nope", { status: 503 });
    });
    expect(result.status).toBe("UNAVAILABLE");
    expect(result.releases).toEqual([]);
    expect(result.errorSummary).toBe("Wayback catalog HTTP 503");
  });
});
