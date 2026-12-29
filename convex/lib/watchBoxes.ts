/**
 * Analyst-drawn watch boxes. Alerts when a public track, fire, or event
 * enters the area. Not a targeting or covert-collection tool.
 */

export type WatchBoxGeom = {
  south: number;
  west: number;
  north: number;
  east: number;
};

export type WatchHit = {
  id: string;
  kind: "adsb" | "ais" | "firms" | "quake" | "news" | "acled" | "launch";
  title: string;
  latitude: number;
  longitude: number;
};

export const WATCH_BOX_MIN_SPAN_DEG = 0.02;
export const WATCH_BOX_MAX_SPAN_DEG = 25;
export const WATCH_BOX_MAX_PER_USER = 12;

export function normalizeWatchBox(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): WatchBoxGeom | null {
  const south = Math.min(a.latitude, b.latitude);
  const north = Math.max(a.latitude, b.latitude);
  let west = a.longitude;
  let east = b.longitude;
  if (![south, north, west, east].every(Number.isFinite)) return null;
  if (south < -90 || north > 90) return null;
  if (Math.abs(west) > 180 || Math.abs(east) > 180) return null;
  if (west > east) {
    const tmp = west;
    west = east;
    east = tmp;
  }
  const latSpan = north - south;
  const lonSpan = east - west;
  if (latSpan < WATCH_BOX_MIN_SPAN_DEG || lonSpan < WATCH_BOX_MIN_SPAN_DEG) {
    return null;
  }
  if (latSpan > WATCH_BOX_MAX_SPAN_DEG || lonSpan > WATCH_BOX_MAX_SPAN_DEG) {
    return null;
  }
  return { south, west, north, east };
}

export function isValidWatchBox(box: WatchBoxGeom): boolean {
  return normalizeWatchBox(
    { latitude: box.south, longitude: box.west },
    { latitude: box.north, longitude: box.east },
  ) != null;
}

export function pointInWatchBox(
  latitude: number,
  longitude: number,
  box: WatchBoxGeom,
): boolean {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  if (latitude < box.south || latitude > box.north) return false;
  if (box.west <= box.east) {
    return longitude >= box.west && longitude <= box.east;
  }
  return longitude >= box.west || longitude <= box.east;
}

export function hitsInsideBox(hits: WatchHit[], box: WatchBoxGeom): WatchHit[] {
  return hits.filter((h) => pointInWatchBox(h.latitude, h.longitude, box));
}

export function occupancyKey(boxId: string, hitId: string): string {
  return `${boxId}::${hitId}`;
}

export function detectWatchEntries(
  previousInside: Set<string>,
  boxId: string,
  inside: WatchHit[],
  primed: boolean,
): { entered: WatchHit[]; nextInside: Set<string> } {
  const nextInside = new Set(previousInside);
  const entered: WatchHit[] = [];
  const currentKeys = new Set<string>();
  for (const hit of inside) {
    const key = occupancyKey(boxId, hit.id);
    currentKeys.add(key);
    if (primed && !previousInside.has(key)) entered.push(hit);
    nextInside.add(key);
  }
  for (const key of previousInside) {
    if (key.startsWith(`${boxId}::`) && !currentKeys.has(key)) {
      nextInside.delete(key);
    }
  }
  return { entered, nextInside };
}

export function boxLeafletBounds(
  box: WatchBoxGeom,
): [[number, number], [number, number]] {
  return [
    [box.south, box.west],
    [box.north, box.east],
  ];
}

export function defaultWatchBoxName(existingCount: number): string {
  return `Watch ${existingCount + 1}`;
}
