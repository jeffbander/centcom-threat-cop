/**
 * Optional Windy Webcams API v3 parser. Requires WINDY_WEBCAMS_API_KEY.
 * Public webcam listings only — not a CCTV tap.
 */

import { haversineKm, type PublicCam } from "./tracks";

type WindyWebcam = {
  webcamId?: number | string;
  title?: string;
  status?: string;
  location?: {
    latitude?: number;
    longitude?: number;
    city?: string;
    country?: string;
  };
  urls?: { detail?: string };
  player?: { day?: string; lifetime?: string };
  images?: {
    current?: { preview?: string; thumbnail?: string };
  };
};

function httpsOrEmpty(value: unknown): string {
  return typeof value === "string" && /^https:\/\//i.test(value) ? value : "";
}

export function parseWindyWebcams(
  json: unknown,
  origin: { latitude: number; longitude: number },
  cap = 40,
): PublicCam[] {
  if (!json || typeof json !== "object") return [];
  const rows = (json as { webcams?: unknown }).webcams;
  if (!Array.isArray(rows)) return [];
  const out: PublicCam[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const cam = raw as WindyWebcam;
    const latitude = Number(cam.location?.latitude);
    const longitude = Number(cam.location?.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) continue;
    const id = String(cam.webcamId ?? "").trim();
    if (!id) continue;
    const pageUrl =
      httpsOrEmpty(cam.urls?.detail) ||
      httpsOrEmpty(cam.player?.day) ||
      httpsOrEmpty(cam.player?.lifetime);
    if (!pageUrl) continue;
    const still =
      httpsOrEmpty(cam.images?.current?.preview) ||
      httpsOrEmpty(cam.images?.current?.thumbnail) ||
      null;
    const city = (cam.location?.city ?? "").trim();
    const country = (cam.location?.country ?? "").trim();
    out.push({
      id: `windy:${id}`,
      name: (cam.title ?? "").trim() || `Windy webcam ${id}`,
      operator: "Windy Webcams",
      latitude,
      longitude,
      distanceKm: haversineKm(origin, { latitude, longitude }),
      pageUrl,
      stillUrl: still,
      note: [city, country].filter(Boolean).join(", ") ||
        "Windy public webcam listing — not CCTV",
    });
    if (out.length >= cap) break;
  }
  return out;
}

export function windyBboxQuery(opts: {
  south: number;
  west: number;
  north: number;
  east: number;
  limit?: number;
}): string {
  const limit = Math.min(50, Math.max(1, opts.limit ?? 40));
  const params = new URLSearchParams({
    lang: "en",
    limit: String(limit),
    include: "location,urls,player,images",
    bbox: `${opts.north},${opts.east},${opts.south},${opts.west}`,
  });
  return `https://api.windy.com/webcams/api/v3/webcams?${params.toString()}`;
}
