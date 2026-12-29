/**
 * Shared operations timeline. Ties existing COP contacts and events
 * to the same minute and nearby place. Public feeds only.
 */

import { haversineKm } from "./spatialJoin";

export const MINUTE_MS = 60_000;
export const TIMELINE_SPAN_MS = 24 * 60 * 60 * 1000;
export const TRACK_SKEW_MS = 5 * 60_000;
export const MOMENT_WINDOW_MS = 15 * 60_000;
export const SAME_PLACE_KM = 50;

export type OpsKind =
  | "adsb"
  | "ais"
  | "webcam"
  | "quake"
  | "firms"
  | "news";

export type OpsItem = {
  id: string;
  kind: OpsKind;
  title: string;
  latitude: number;
  longitude: number;
  at: number;
};

export type TrackSample = {
  t: number;
  latitude: number;
  longitude: number;
};

export type StoredTrack = {
  contactId: string;
  kind: "adsb" | "ais" | "firms";
  points: TrackSample[];
};

export function minuteStart(t: number): number {
  if (!Number.isFinite(t)) return 0;
  return Math.floor(t / MINUTE_MS) * MINUTE_MS;
}

export function formatMinuteUtc(t: number): string {
  return `${new Date(minuteStart(t)).toISOString().slice(0, 16).replace("T", " ")}Z`;
}

export function clampPlayhead(t: number, now: number, spanMs = TIMELINE_SPAN_MS): number {
  const end = minuteStart(now);
  const start = end - spanMs;
  const m = minuteStart(t);
  if (m < start) return start;
  if (m > end) return end;
  return m;
}

export function timelineMinutes(now: number, spanMs = TIMELINE_SPAN_MS): number[] {
  const end = minuteStart(now);
  const start = end - spanMs;
  const out: number[] = [];
  for (let t = start; t <= end; t += MINUTE_MS) out.push(t);
  return out;
}

export function positionAtTime(
  points: TrackSample[],
  t: number,
  maxSkewMs = TRACK_SKEW_MS,
): TrackSample | null {
  if (!points.length || !Number.isFinite(t)) return null;
  let best: TrackSample | null = null;
  let bestDt = Infinity;
  for (const p of points) {
    if (!Number.isFinite(p.t) || !Number.isFinite(p.latitude) || !Number.isFinite(p.longitude)) {
      continue;
    }
    const dt = Math.abs(p.t - t);
    if (dt < bestDt) {
      best = p;
      bestDt = dt;
    }
  }
  if (!best || bestDt > maxSkewMs) return null;
  return best;
}

function inMoment(at: number, playhead: number, windowMs: number): boolean {
  return Number.isFinite(at) && at <= playhead + MINUTE_MS && at >= playhead - windowMs;
}

export function itemsInMinute(items: OpsItem[], minute: number): OpsItem[] {
  const start = minuteStart(minute);
  const end = start + MINUTE_MS;
  return items.filter((item) => item.at >= start && item.at < end);
}

export function camerasNearItems(
  cameras: Array<{
    id: string;
    name: string;
    latitude: number;
    longitude: number;
  }>,
  items: OpsItem[],
  radiusKm = SAME_PLACE_KM,
): OpsItem[] {
  if (!items.length || !cameras.length) return [];
  const out: OpsItem[] = [];
  const seen = new Set<string>();
  for (const cam of cameras) {
    if (seen.has(cam.id)) continue;
    const near = items.some(
      (item) =>
        item.kind !== "webcam" &&
        haversineKm(cam, item) <= radiusKm,
    );
    if (!near) continue;
    seen.add(cam.id);
    const anchor = items[0];
    out.push({
      id: cam.id,
      kind: "webcam",
      title: cam.name,
      latitude: cam.latitude,
      longitude: cam.longitude,
      at: anchor.at,
    });
  }
  return out;
}

export function attachCamerasToMinute(
  timed: OpsItem[],
  cameras: Array<{
    id: string;
    name: string;
    latitude: number;
    longitude: number;
  }>,
  minute: number,
): OpsItem[] {
  const atMinute = itemsInMinute(timed, minute);
  const cams = camerasNearItems(cameras, atMinute).map((cam) => ({
    ...cam,
    at: minuteStart(minute),
  }));
  return [...atMinute, ...cams];
}

export function centroidOf(items: Array<{ latitude: number; longitude: number }>): {
  latitude: number;
  longitude: number;
} | null {
  if (!items.length) return null;
  let lat = 0;
  let lon = 0;
  for (const item of items) {
    lat += item.latitude;
    lon += item.longitude;
  }
  return { latitude: lat / items.length, longitude: lon / items.length };
}

export type TimelineSources = {
  now: number;
  snapshotAt: number | null;
  adsb: Array<{ id: string; callsign: string; latitude: number; longitude: number }>;
  ais: Array<{ id: string; name: string; latitude: number; longitude: number }>;
  quakes: Array<{ id: string; title: string; latitude: number; longitude: number; occurredAt: number }>;
  firms: Array<{ id: string; latitude: number; longitude: number; acquiredAt: number }>;
  news: Array<{ id: string; headline: string; latitude: number; longitude: number; occurredAt: number }>;
  tracks: StoredTrack[];
};

export function buildTimedItems(src: TimelineSources): OpsItem[] {
  const out: OpsItem[] = [];
  const snapAt = src.snapshotAt ?? src.now;
  const tracksById = new Map(src.tracks.map((t) => [t.contactId, t]));

  for (const a of src.adsb) {
    const track = tracksById.get(a.id);
    if (track?.points.length) {
      for (const p of track.points) {
        out.push({
          id: a.id,
          kind: "adsb",
          title: a.callsign,
          latitude: p.latitude,
          longitude: p.longitude,
          at: p.t,
        });
      }
    } else {
      out.push({
        id: a.id,
        kind: "adsb",
        title: a.callsign,
        latitude: a.latitude,
        longitude: a.longitude,
        at: snapAt,
      });
    }
  }

  for (const a of src.ais) {
    const track = tracksById.get(a.id);
    if (track?.points.length) {
      for (const p of track.points) {
        out.push({
          id: a.id,
          kind: "ais",
          title: a.name,
          latitude: p.latitude,
          longitude: p.longitude,
          at: p.t,
        });
      }
    } else {
      out.push({
        id: a.id,
        kind: "ais",
        title: a.name,
        latitude: a.latitude,
        longitude: a.longitude,
        at: snapAt,
      });
    }
  }

  for (const q of src.quakes) {
    out.push({
      id: q.id,
      kind: "quake",
      title: q.title,
      latitude: q.latitude,
      longitude: q.longitude,
      at: q.occurredAt,
    });
  }
  for (const f of src.firms) {
    out.push({
      id: f.id,
      kind: "firms",
      title: `FIRMS ${f.id}`,
      latitude: f.latitude,
      longitude: f.longitude,
      at: f.acquiredAt,
    });
  }
  for (const n of src.news) {
    out.push({
      id: n.id,
      kind: "news",
      title: n.headline,
      latitude: n.latitude,
      longitude: n.longitude,
      at: n.occurredAt,
    });
  }
  return out;
}

export function contactsAtPlayhead<T extends { id: string; latitude: number; longitude: number }>(
  live: T[],
  tracks: StoredTrack[],
  playhead: number,
  liveMode: boolean,
  snapshotAt: number | null,
): T[] {
  if (liveMode) return live;
  const byId = new Map(tracks.map((t) => [t.contactId, t]));
  const out: T[] = [];
  for (const c of live) {
    const track = byId.get(c.id);
    const pos = track ? positionAtTime(track.points, playhead) : null;
    if (pos) {
      out.push({ ...c, latitude: pos.latitude, longitude: pos.longitude });
      continue;
    }
    if (
      snapshotAt != null &&
      Math.abs(snapshotAt - playhead) <= TRACK_SKEW_MS
    ) {
      out.push(c);
    }
  }
  return out;
}

export function filterByMoment<T>(
  rows: T[],
  playhead: number,
  liveMode: boolean,
  atOf: (row: T) => number,
  windowMs = MOMENT_WINDOW_MS,
): T[] {
  if (liveMode) return rows;
  return rows.filter((row) => inMoment(atOf(row), playhead, windowMs));
}

export function uniqueMinuteMarks(items: OpsItem[], now: number): number[] {
  const start = minuteStart(now) - TIMELINE_SPAN_MS;
  const end = minuteStart(now);
  const set = new Set<number>();
  for (const item of items) {
    const m = minuteStart(item.at);
    if (m >= start && m <= end) set.add(m);
  }
  return [...set].sort((a, b) => a - b);
}
