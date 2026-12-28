import { v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import {
  mergeTracks,
  parseOpenSkyTrack,
  parseOverpassWebcams,
  parseOverpassWebcamsBbox,
  type PublicCam,
  type TrackPoint,
} from "./lib/tracks";
import { allCuratedWebcams, nearbyCuratedWebcams } from "./lib/publicWebcams";
import { parseWindyWebcams, windyBboxQuery } from "./lib/windyWebcams";
import {
  bboxTooLarge,
  mergePublicCameras,
  PUBLIC_CAM_MAP_CAP,
} from "../lib/publicCameras";
import {
  parseWaybackConfig,
  WAYBACK_CONFIG_URL,
  type WaybackRelease,
} from "../lib/wayback";

const lastInspectByUser = new Map<string, number>();
const INSPECT_RATE_MS = 8_000;

async function fetchText(
  url: string,
  opts?: { timeoutMs?: number; method?: string; body?: string; contentType?: string },
): Promise<{ ok: boolean; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts?.timeoutMs ?? 10_000);
  try {
    const res = await fetch(url, {
      method: opts?.method ?? "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "centcom-threat-cop/1.0 (public COP overlays)",
        ...(opts?.contentType ? { "Content-Type": opts.contentType } : {}),
      },
      body: opts?.body,
      signal: controller.signal,
    });
    const text = await res.text();
    return { ok: res.ok, text };
  } catch {
    return { ok: false, text: "" };
  } finally {
    clearTimeout(timer);
  }
}

async function liveAdsbTrack(hex: string): Promise<TrackPoint[]> {
  const icao = hex.trim().toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(icao)) return [];
  const res = await fetchText(
    `https://opensky-network.org/api/tracks/all?icao24=${icao}&time=0`,
    { timeoutMs: 10_000 },
  );
  if (!res.ok) return [];
  try {
    return parseOpenSkyTrack(JSON.parse(res.text) as unknown);
  } catch {
    return [];
  }
}

const OVERPASS_URLS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
] as const;

async function fetchOverpass(query: string, timeoutMs: number) {
  const body = "data=" + encodeURIComponent(query);
  for (const url of OVERPASS_URLS) {
    const res = await fetchText(url, {
      timeoutMs,
      method: "POST",
      contentType: "application/x-www-form-urlencoded",
      body,
    });
    if (res.ok && res.text.trim()) return res;
  }
  return { ok: false, text: "" };
}

async function liveOsmWebcams(
  lat: number,
  lon: number,
): Promise<PublicCam[]> {
  const q = `[out:json][timeout:12];(nwr["tourism"="webcam"](around:50000,${lat},${lon}););out center tags 12;`;
  const res = await fetchOverpass(q, 14_000);
  if (!res.ok) return [];
  try {
    return parseOverpassWebcams(JSON.parse(res.text) as unknown, {
      latitude: lat,
      longitude: lon,
    });
  } catch {
    return [];
  }
}

async function liveOsmWebcamsBbox(opts: {
  south: number;
  west: number;
  north: number;
  east: number;
  origin: { latitude: number; longitude: number };
}): Promise<{ cams: PublicCam[]; error?: string }> {
  const q = `[out:json][timeout:18];(nwr["tourism"="webcam"](${opts.south},${opts.west},${opts.north},${opts.east}););out center tags 60;`;
  const res = await fetchOverpass(q, 20_000);
  if (!res.ok) return { cams: [], error: "OSM Overpass unavailable" };
  try {
    return {
      cams: parseOverpassWebcamsBbox(JSON.parse(res.text) as unknown, opts.origin),
    };
  } catch {
    return { cams: [], error: "OSM Overpass parse failed" };
  }
}

async function liveWindyWebcams(opts: {
  south: number;
  west: number;
  north: number;
  east: number;
  origin: { latitude: number; longitude: number };
}): Promise<{ cams: PublicCam[]; keyPresent: boolean; error?: string }> {
  const key = (process.env.WINDY_WEBCAMS_API_KEY ?? "").trim();
  if (!key) return { cams: [], keyPresent: false };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(windyBboxQuery(opts), {
      headers: {
        Accept: "application/json",
        "x-windy-api-key": key,
        "User-Agent": "centcom-threat-cop/1.0 (public COP overlays)",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        cams: [],
        keyPresent: true,
        error: `Windy HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as unknown;
    return { cams: parseWindyWebcams(json, opts.origin), keyPresent: true };
  } catch {
    return { cams: [], keyPresent: true, error: "Windy fetch failed" };
  } finally {
    clearTimeout(timer);
  }
}

type InspectResult = {
  track: TrackPoint[];
  cameras: PublicCam[];
  trackProvenance: string;
  cameraNote: string;
};

export const contact = action({
  args: {
    kind: v.union(
      v.literal("adsb"),
      v.literal("ais"),
      v.literal("firms"),
      v.literal("quake"),
      v.literal("launch"),
      v.literal("satellite"),
      v.literal("acled"),
      v.literal("webcam"),
    ),
    contactId: v.string(),
    latitude: v.number(),
    longitude: v.number(),
  },
  handler: async (ctx, args): Promise<InspectResult> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return {
        track: [] as TrackPoint[],
        cameras: [] as PublicCam[],
        trackProvenance: "sign-in required",
        cameraNote: "Public OSM / NPS / USGS / NOAA listings within 50 km.",
      };
    }
    const prev = lastInspectByUser.get(identity.subject) ?? 0;
    if (Date.now() - prev < INSPECT_RATE_MS) {
      const stored = await ctx.runQuery(internal.tracks.getStored, {
        contactId: args.contactId,
      });
      return {
        track: stored?.points ?? [],
        cameras: nearbyCuratedWebcams({
          latitude: args.latitude,
          longitude: args.longitude,
        }),
        trackProvenance: "rate-limited · showing stored snapshots",
        cameraNote: "Public listings within 50 km. Not CCTV.",
      };
    }
    lastInspectByUser.set(identity.subject, Date.now());

    const stored = await ctx.runQuery(internal.tracks.getStored, {
      contactId: args.contactId,
    });
    let live: TrackPoint[] = [];
    let trackProvenance = "our ADS-B/AIS snapshots (2–5 min)";
    if (args.kind === "adsb" && args.contactId.startsWith("adsb:")) {
      const hex = args.contactId.slice(5);
      live = await liveAdsbTrack(hex);
      if (live.length > 0) {
        trackProvenance = "OpenSky Network live track + our snapshots";
      }
    } else if (args.kind === "firms") {
      trackProvenance = "FIRMS 24h heat pixels near this detection (not a vehicle track)";
    } else if (args.kind === "satellite") {
      trackProvenance = "SGP4 predicted ground track is already drawn on the map";
    } else if (args.kind === "ais") {
      trackProvenance = "Open Waters AIS snapshots we stored (5 min)";
    } else if (args.kind === "webcam") {
      trackProvenance = "Public camera listing — no vehicle track";
    } else {
      trackProvenance = "No 24h vehicle track for this contact type";
    }

    const merged = mergeTracks(stored?.points ?? [], live);
    if (merged.length > 0 && (args.kind === "adsb" || args.kind === "ais")) {
      await ctx.runMutation(internal.tracks.mergeLive, {
        contactId: args.contactId,
        kind: args.kind,
        pointsJson: JSON.stringify(merged),
        now: Date.now(),
      });
    }

    const curated = nearbyCuratedWebcams({
      latitude: args.latitude,
      longitude: args.longitude,
    });
    const osm = await liveOsmWebcams(args.latitude, args.longitude);
    const byId = new Map<string, PublicCam>();
    for (const c of [...curated, ...osm]) byId.set(c.id, c);
    const cameras = [...byId.values()]
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 8);

    return {
      track: merged,
      cameras,
      trackProvenance,
      cameraNote:
        "Public webcams only (OSM tourism=webcam, NPS, USGS, NOAA). Not a CCTV tap.",
    };
  },
});

const lastCamViewportByUser = new Map<string, number>();
const CAM_VIEWPORT_RATE_MS = 6_000;

export const publicCameras = action({
  args: {
    south: v.number(),
    west: v.number(),
    north: v.number(),
    east: v.number(),
    zoom: v.number(),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    cameras: PublicCam[];
    osmStatus: "LIVE" | "SKIPPED" | "UNAVAILABLE";
    windyStatus: "LIVE" | "KEY_REQUIRED" | "UNAVAILABLE" | "SKIPPED";
    note: string;
    errorSummary?: string;
    keepPrevious?: boolean;
  }> => {
    const identity = await ctx.auth.getUserIdentity();
    const origin = {
      latitude: (args.south + args.north) / 2,
      longitude: (args.west + args.east) / 2,
    };
    const curated = allCuratedWebcams(origin);
    if (!identity) {
      return {
        cameras: curated,
        osmStatus: "SKIPPED",
        windyStatus: "SKIPPED",
        note: "Sign in to load OSM / Windy public camera listings.",
      };
    }

    const zoomedIn = args.zoom >= 5 && !bboxTooLarge(args.south, args.west, args.north, args.east);
    if (!zoomedIn) {
      return {
        cameras: curated,
        osmStatus: "SKIPPED",
        windyStatus: (process.env.WINDY_WEBCAMS_API_KEY ?? "").trim()
          ? "SKIPPED"
          : "KEY_REQUIRED",
        note: "Curated public cameras shown. Zoom in to load OSM tourism=webcam listings for the viewport.",
      };
    }

    const prev = lastCamViewportByUser.get(identity.subject) ?? 0;
    if (Date.now() - prev < CAM_VIEWPORT_RATE_MS) {
      return {
        cameras: curated,
        osmStatus: "SKIPPED",
        windyStatus: (process.env.WINDY_WEBCAMS_API_KEY ?? "").trim()
          ? "SKIPPED"
          : "KEY_REQUIRED",
        note: "Camera viewport refresh rate-limited. Keeping the last listing.",
        keepPrevious: true,
      };
    }
    lastCamViewportByUser.set(identity.subject, Date.now());

    const south = Math.max(-90, Math.min(args.south, args.north));
    const north = Math.min(90, Math.max(args.south, args.north));
    const west = Math.max(-180, Math.min(180, args.west));
    const east = Math.max(-180, Math.min(180, args.east));

    const osm = await liveOsmWebcamsBbox({ south, west, north, east, origin });
    const windy = await liveWindyWebcams({ south, west, north, east, origin });
    const cameras = mergePublicCameras(
      [curated, osm.cams, windy.cams],
      PUBLIC_CAM_MAP_CAP,
    );
    const errors = [osm.error, windy.error].filter(Boolean);
    return {
      cameras,
      osmStatus: osm.error ? "UNAVAILABLE" : "LIVE",
      windyStatus: !windy.keyPresent
        ? "KEY_REQUIRED"
        : windy.error
          ? "UNAVAILABLE"
          : "LIVE",
      note: windy.keyPresent
        ? "Public cameras: curated NPS/USGS/NOAA + OSM tourism=webcam + Windy listings. Not CCTV."
        : "Public cameras: curated NPS/USGS/NOAA + OSM tourism=webcam. Set WINDY_WEBCAMS_API_KEY for Windy listings. Not CCTV.",
      errorSummary: errors.length ? errors.join("; ").slice(0, 240) : undefined,
    };
  },
});

export const waybackCatalog = action({
  args: {},
  handler: async (ctx): Promise<{
    releases: WaybackRelease[];
    status: "LIVE" | "UNAVAILABLE";
    errorSummary?: string;
  }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return {
        releases: [],
        status: "UNAVAILABLE",
        errorSummary: "Authentication required",
      };
    }
    const res = await fetchText(WAYBACK_CONFIG_URL, { timeoutMs: 12_000 });
    if (!res.ok) {
      return {
        releases: [],
        status: "UNAVAILABLE",
        errorSummary: "Wayback catalog unavailable",
      };
    }
    try {
      const releases = parseWaybackConfig(JSON.parse(res.text) as unknown);
      if (releases.length === 0) {
        return {
          releases: [],
          status: "UNAVAILABLE",
          errorSummary: "Wayback catalog empty",
        };
      }
      return { releases, status: "LIVE" };
    } catch {
      return {
        releases: [],
        status: "UNAVAILABLE",
        errorSummary: "Wayback catalog parse failed",
      };
    }
  },
});
