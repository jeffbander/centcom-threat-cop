/** Orthographic globe math for the live COP globe. Front hemisphere only. */

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

export type GlobePose = {
  /** Longitude at the center of the disk, degrees. */
  lon0: number;
  /** Latitude at the center of the disk, degrees. */
  lat0: number;
};

export type GlobeScreen = {
  x: number;
  y: number;
  visible: boolean;
};

export function wrapLon(lon: number): number {
  return ((lon + 540) % 360) - 180;
}

export function clampLat(lat: number): number {
  return Math.max(-80, Math.min(80, lat));
}

export function latLonToXyz(
  latitude: number,
  longitude: number,
): { x: number; y: number; z: number } {
  const lat = latitude * D2R;
  const lon = longitude * D2R;
  const clat = Math.cos(lat);
  return {
    x: clat * Math.sin(lon),
    y: Math.sin(lat),
    z: clat * Math.cos(lon),
  };
}

function rotate(
  p: { x: number; y: number; z: number },
  pose: GlobePose,
): { x: number; y: number; z: number } {
  const lon = -pose.lon0 * D2R;
  const lat = pose.lat0 * D2R;
  const cosLon = Math.cos(lon);
  const sinLon = Math.sin(lon);
  const x1 = p.x * cosLon + p.z * sinLon;
  const z1 = -p.x * sinLon + p.z * cosLon;
  const y1 = p.y;
  const cosLat = Math.cos(lat);
  const sinLat = Math.sin(lat);
  return {
    x: x1,
    y: y1 * cosLat - z1 * sinLat,
    z: y1 * sinLat + z1 * cosLat,
  };
}

function unrotate(
  p: { x: number; y: number; z: number },
  pose: GlobePose,
): { x: number; y: number; z: number } {
  const lat = -pose.lat0 * D2R;
  const lon = pose.lon0 * D2R;
  const cosLat = Math.cos(lat);
  const sinLat = Math.sin(lat);
  const y1 = p.y * cosLat - p.z * sinLat;
  const z1 = p.y * sinLat + p.z * cosLat;
  const x1 = p.x;
  const cosLon = Math.cos(lon);
  const sinLon = Math.sin(lon);
  return {
    x: x1 * cosLon + z1 * sinLon,
    y: y1,
    z: -x1 * sinLon + z1 * cosLon,
  };
}

export function projectLatLon(
  latitude: number,
  longitude: number,
  pose: GlobePose,
  cx: number,
  cy: number,
  radius: number,
): GlobeScreen {
  const r = rotate(latLonToXyz(latitude, longitude), pose);
  if (r.z < 0.02) {
    return { x: 0, y: 0, visible: false };
  }
  return {
    x: cx + r.x * radius,
    y: cy - r.y * radius,
    visible: true,
  };
}

export function unprojectScreen(
  x: number,
  y: number,
  pose: GlobePose,
  cx: number,
  cy: number,
  radius: number,
): { latitude: number; longitude: number } | null {
  const nx = (x - cx) / radius;
  const ny = (cy - y) / radius;
  const rr = nx * nx + ny * ny;
  if (rr > 1) return null;
  const nz = Math.sqrt(Math.max(0, 1 - rr));
  const world = unrotate({ x: nx, y: ny, z: nz }, pose);
  const latitude = Math.asin(Math.max(-1, Math.min(1, world.y))) * R2D;
  const longitude = wrapLon(Math.atan2(world.x, world.z) * R2D);
  return { latitude, longitude };
}

export function hitTestMarkers<T extends { latitude: number; longitude: number }>(
  markers: T[],
  x: number,
  y: number,
  pose: GlobePose,
  cx: number,
  cy: number,
  radius: number,
  maxPx = 10,
): T | null {
  let best: T | null = null;
  let bestD = maxPx;
  for (const m of markers) {
    const p = projectLatLon(m.latitude, m.longitude, pose, cx, cy, radius);
    if (!p.visible) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= bestD) {
      best = m;
      bestD = d;
    }
  }
  return best;
}

export function poseFacing(
  latitude: number,
  longitude: number,
): GlobePose {
  return { lat0: clampLat(latitude), lon0: wrapLon(longitude) };
}
