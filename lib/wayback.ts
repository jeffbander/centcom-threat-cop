/**
 * Esri World Imagery Wayback catalog helpers.
 * Uses the public waybackconfig.json + WMTS tiles. Not a scrape of the
 * Living Atlas Wayback web app.
 */

export const WAYBACK_CONFIG_URL =
  "https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json";

export const WAYBACK_ATTRIBUTION =
  "Esri World Imagery Wayback · Esri, Maxar, Earthstar Geographics";

export type WaybackRelease = {
  releaseNum: number;
  itemTitle: string;
  itemUrl: string;
  tileUrl: string;
  releaseDateLabel: string;
  year: number;
};

const TITLE_DATE = /Wayback\s+(\d{4}-\d{2}-\d{2})/i;
const ALLOWED_TILE_HOST = "wayback.maptiles.arcgis.com";

export function waybackTileUrlFromTemplate(itemUrl: string): string | null {
  try {
    const parsed = new URL(
      itemUrl.replace("{level}", "0").replace("{row}", "0").replace("{col}", "0"),
    );
    if (parsed.protocol !== "https:") return null;
    if (parsed.hostname !== ALLOWED_TILE_HOST) return null;
  } catch {
    return null;
  }
  if (!itemUrl.includes("{level}") || !itemUrl.includes("{row}") || !itemUrl.includes("{col}")) {
    return null;
  }
  return itemUrl
    .replace("{level}", "{z}")
    .replace("{row}", "{y}")
    .replace("{col}", "{x}");
}

export type WaybackCatalogResult = {
  releases: WaybackRelease[];
  status: "LIVE" | "UNAVAILABLE";
  errorSummary?: string;
  aborted?: boolean;
};

/**
 * Load the public Esri Wayback catalog in the caller (browser or action).
 * Does not use Argos Atlas and does not consult the camera layer.
 */
export async function fetchWaybackCatalog(
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<WaybackCatalogResult> {
  if (signal?.aborted) {
    return { releases: [], status: "UNAVAILABLE", aborted: true };
  }
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort);
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetchImpl(WAYBACK_CONFIG_URL, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (signal?.aborted) {
      return { releases: [], status: "UNAVAILABLE", aborted: true };
    }
    if (!res.ok) {
      return {
        releases: [],
        status: "UNAVAILABLE",
        errorSummary: `Wayback catalog HTTP ${res.status}`,
      };
    }
    const releases = parseWaybackConfig(await res.json());
    if (releases.length === 0) {
      return {
        releases: [],
        status: "UNAVAILABLE",
        errorSummary: "Wayback catalog empty",
      };
    }
    return { releases, status: "LIVE" };
  } catch {
    if (signal?.aborted) {
      return { releases: [], status: "UNAVAILABLE", aborted: true };
    }
    return {
      releases: [],
      status: "UNAVAILABLE",
      errorSummary: "Wayback catalog unavailable",
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

export function parseWaybackConfig(json: unknown): WaybackRelease[] {
  if (!json || typeof json !== "object" || Array.isArray(json)) return [];
  const out: WaybackRelease[] = [];
  for (const [key, raw] of Object.entries(json as Record<string, unknown>)) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as {
      itemTitle?: unknown;
      itemURL?: unknown;
    };
    const releaseNum = Number(key);
    if (!Number.isFinite(releaseNum)) continue;
    const itemTitle = typeof row.itemTitle === "string" ? row.itemTitle : "";
    const itemUrl = typeof row.itemURL === "string" ? row.itemURL : "";
    const tileUrl = waybackTileUrlFromTemplate(itemUrl);
    if (!tileUrl) continue;
    const match = TITLE_DATE.exec(itemTitle);
    if (!match) continue;
    const releaseDateLabel = match[1];
    const year = Number(releaseDateLabel.slice(0, 4));
    if (!Number.isFinite(year)) continue;
    out.push({
      releaseNum,
      itemTitle,
      itemUrl,
      tileUrl,
      releaseDateLabel,
      year,
    });
  }
  out.sort((a, b) => b.releaseDateLabel.localeCompare(a.releaseDateLabel));
  return out;
}

/** Newest release in each calendar year, oldest year first. */
export function yearlyWaybackReleases(
  releases: WaybackRelease[],
): WaybackRelease[] {
  const byYear = new Map<number, WaybackRelease>();
  for (const rel of releases) {
    const prev = byYear.get(rel.year);
    if (!prev || rel.releaseDateLabel > prev.releaseDateLabel) {
      byYear.set(rel.year, rel);
    }
  }
  return [...byYear.values()].sort((a, b) => a.year - b.year);
}

export function lonLatToTile(
  longitude: number,
  latitude: number,
  zoom: number,
): { x: number; y: number; z: number } {
  const z = Math.max(0, Math.min(19, Math.round(zoom)));
  const n = 2 ** z;
  const x = Math.floor(((longitude + 180) / 360) * n);
  const latRad = (Math.max(-85.0511, Math.min(85.0511, latitude)) * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  return {
    x: ((x % n) + n) % n,
    y: Math.max(0, Math.min(n - 1, y)),
    z,
  };
}

export function fillWaybackTileUrl(
  template: string,
  tile: { x: number; y: number; z: number },
): string {
  return template
    .replace("{z}", String(tile.z))
    .replace("{y}", String(tile.y))
    .replace("{x}", String(tile.x));
}

export function previewTileGrid(
  latitude: number,
  longitude: number,
  zoom: number,
  radius = 1,
): Array<{ x: number; y: number; z: number }> {
  const center = lonLatToTile(longitude, latitude, zoom);
  const n = 2 ** center.z;
  const tiles: Array<{ x: number; y: number; z: number }> = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const y = center.y + dy;
      if (y < 0 || y >= n) continue;
      tiles.push({
        x: ((center.x + dx) % n + n) % n,
        y,
        z: center.z,
      });
    }
  }
  return tiles;
}
