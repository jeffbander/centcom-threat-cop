/** Merge and cap public camera listings for the COP map. Not CCTV. */

export type MapPublicCam = {
  id: string;
  name: string;
  operator: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  pageUrl: string;
  stillUrl: string | null;
  note: string;
};

export const PUBLIC_CAM_MAP_CAP = 80;
export const PUBLIC_CAM_VIEWPORT_MIN_ZOOM = 5;
export const PUBLIC_CAM_MAX_BBOX_DEG = 12;

export function isFiniteCoord(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  );
}

export function bboxTooLarge(
  south: number,
  west: number,
  north: number,
  east: number,
  maxDeg = PUBLIC_CAM_MAX_BBOX_DEG,
): boolean {
  const latSpan = Math.abs(north - south);
  let lonSpan = Math.abs(east - west);
  if (lonSpan > 180) lonSpan = 360 - lonSpan;
  return latSpan > maxDeg || lonSpan > maxDeg;
}

export function mergePublicCameras(
  batches: MapPublicCam[][],
  cap = PUBLIC_CAM_MAP_CAP,
): MapPublicCam[] {
  const byId = new Map<string, MapPublicCam>();
  for (const batch of batches) {
    for (const cam of batch) {
      if (!isFiniteCoord(cam.latitude, cam.longitude)) continue;
      if (!byId.has(cam.id)) byId.set(cam.id, cam);
    }
  }
  return [...byId.values()]
    .sort((a, b) => a.distanceKm - b.distanceKm || a.name.localeCompare(b.name))
    .slice(0, cap);
}

export function camerasInBbox(
  cams: MapPublicCam[],
  south: number,
  west: number,
  north: number,
  east: number,
): MapPublicCam[] {
  return cams.filter((c) => {
    if (c.latitude < south || c.latitude > north) return false;
    if (west <= east) return c.longitude >= west && c.longitude <= east;
    return c.longitude >= west || c.longitude <= east;
  });
}
