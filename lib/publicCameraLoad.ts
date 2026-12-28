/**
 * Load public cameras for the map viewport.
 * Uses curated official pages and OpenStreetMap public webcam tags.
 * Does not call the Wayback catalog and does not scrape Argos Atlas.
 */

import { allCuratedWebcams } from "@/convex/lib/publicWebcams";
import { parseOverpassWebcamsBbox } from "@/convex/lib/tracks";
import {
  bboxTooLarge,
  mergePublicCameras,
  PUBLIC_CAM_MAP_CAP,
  PUBLIC_CAM_VIEWPORT_MIN_ZOOM,
  PUBLIC_WEBCAM_OVERPASS_URLS,
  publicWebcamBboxQuery,
  type MapPublicCam,
} from "@/lib/publicCameras";

export type ViewportCameraResult = {
  cameras: MapPublicCam[];
  osmStatus: "LIVE" | "SKIPPED" | "UNAVAILABLE";
  note: string;
  errorSummary?: string;
  aborted?: boolean;
};

const CURATED_NOTE =
  "Curated public cameras shown. Zoom in to load OpenStreetMap public webcams.";
const LIVE_NOTE =
  "Public cameras: curated NPS/USGS/NOAA pages plus OpenStreetMap public webcams. Not CCTV.";

async function fetchOverpassJson(
  query: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<unknown | null> {
  for (const url of PUBLIC_WEBCAM_OVERPASS_URLS) {
    if (signal?.aborted) return null;
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort);
    const timer = setTimeout(() => controller.abort(), 18_000);
    try {
      const res = await fetchImpl(url, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "data=" + encodeURIComponent(query),
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const text = await res.text();
      if (!text.trim()) continue;
      return JSON.parse(text) as unknown;
    } catch {
      // Try the next public Overpass endpoint.
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }
  return null;
}

export async function loadViewportPublicCameras(
  view: {
    south: number;
    west: number;
    north: number;
    east: number;
    zoom: number;
  },
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<ViewportCameraResult> {
  const origin = {
    latitude: (view.south + view.north) / 2,
    longitude: (view.west + view.east) / 2,
  };
  const curated = allCuratedWebcams(origin);
  if (signal?.aborted) {
    return {
      cameras: curated,
      osmStatus: "SKIPPED",
      note: CURATED_NOTE,
      aborted: true,
    };
  }
  const zoomedIn =
    view.zoom >= PUBLIC_CAM_VIEWPORT_MIN_ZOOM &&
    !bboxTooLarge(view.south, view.west, view.north, view.east);
  if (!zoomedIn) {
    return { cameras: curated, osmStatus: "SKIPPED", note: CURATED_NOTE };
  }
  const query = publicWebcamBboxQuery(
    view.south,
    view.west,
    view.north,
    view.east,
  );
  if (!query) {
    return {
      cameras: curated,
      osmStatus: "UNAVAILABLE",
      note: CURATED_NOTE,
      errorSummary: "Public camera viewport is invalid",
    };
  }
  const json = await fetchOverpassJson(query, fetchImpl, signal);
  if (signal?.aborted) {
    return {
      cameras: curated,
      osmStatus: "SKIPPED",
      note: CURATED_NOTE,
      aborted: true,
    };
  }
  if (!json) {
    return {
      cameras: curated,
      osmStatus: "UNAVAILABLE",
      note: CURATED_NOTE,
      errorSummary: "OSM Overpass unavailable",
    };
  }
  const osm = parseOverpassWebcamsBbox(json, origin);
  return {
    cameras: mergePublicCameras([curated, osm], PUBLIC_CAM_MAP_CAP),
    osmStatus: "LIVE",
    note: LIVE_NOTE,
  };
}
