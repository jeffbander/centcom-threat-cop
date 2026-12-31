import {
  isValidWatchBox,
  WATCH_BOX_MAX_PER_USER,
  type WatchBoxGeom,
} from "./watchBoxes";

export const LOCAL_WATCH_BOX_KEY = "cop.localWatchBoxes";

export type LocalWatchBox = WatchBoxGeom & {
  _id: string;
  name: string;
  enabled: boolean;
};

export type WatchBoxStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

function isLocalWatchBox(row: unknown): row is LocalWatchBox {
  if (!row || typeof row !== "object") return false;
  const box = row as LocalWatchBox;
  return (
    typeof box._id === "string" &&
    typeof box.name === "string" &&
    typeof box.enabled === "boolean" &&
    isValidWatchBox(box)
  );
}

export function loadLocalWatchBoxes(
  storage: WatchBoxStorage | null | undefined,
): LocalWatchBox[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(LOCAL_WATCH_BOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isLocalWatchBox).slice(0, WATCH_BOX_MAX_PER_USER);
  } catch {
    return [];
  }
}

export function saveLocalWatchBoxes(
  storage: WatchBoxStorage | null | undefined,
  boxes: LocalWatchBox[],
): void {
  if (!storage) return;
  storage.setItem(
    LOCAL_WATCH_BOX_KEY,
    JSON.stringify(boxes.slice(0, WATCH_BOX_MAX_PER_USER)),
  );
}

export function createLocalWatchBox(
  boxes: LocalWatchBox[],
  geom: WatchBoxGeom,
  name: string,
  now = Date.now(),
): LocalWatchBox[] {
  if (boxes.length >= WATCH_BOX_MAX_PER_USER) return boxes;
  if (!isValidWatchBox(geom)) return boxes;
  const next: LocalWatchBox = {
    _id: `local:${now}:${boxes.length}`,
    name: name.trim().slice(0, 40) || `Watch ${boxes.length + 1}`,
    enabled: true,
    south: geom.south,
    west: geom.west,
    north: geom.north,
    east: geom.east,
  };
  return [next, ...boxes];
}

export function setLocalWatchBoxEnabled(
  boxes: LocalWatchBox[],
  id: string,
  enabled: boolean,
): LocalWatchBox[] {
  return boxes.map((box) => (box._id === id ? { ...box, enabled } : box));
}

export function removeLocalWatchBox(
  boxes: LocalWatchBox[],
  id: string,
): LocalWatchBox[] {
  return boxes.filter((box) => box._id !== id);
}
