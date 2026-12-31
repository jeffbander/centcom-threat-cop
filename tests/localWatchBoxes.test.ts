import { describe, expect, it } from "vitest";
import {
  createLocalWatchBox,
  loadLocalWatchBoxes,
  LOCAL_WATCH_BOX_KEY,
  removeLocalWatchBox,
  saveLocalWatchBoxes,
  setLocalWatchBoxEnabled,
  type WatchBoxStorage,
} from "../lib/localWatchBoxes";

function memoryStorage(initial: Record<string, string> = {}): WatchBoxStorage {
  const data = { ...initial };
  return {
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

const BOX = { south: 24, west: 48, north: 28, east: 54 };

describe("local watch boxes", () => {
  it("round-trips boxes through storage", () => {
    const storage = memoryStorage();
    const created = createLocalWatchBox([], BOX, "Gulf watch", 1_700_000_000_000);
    saveLocalWatchBoxes(storage, created);
    expect(loadLocalWatchBoxes(storage)).toEqual(created);
    expect(storage.getItem(LOCAL_WATCH_BOX_KEY)).toContain("Gulf watch");
  });

  it("toggles and removes a local box", () => {
    const created = createLocalWatchBox([], BOX, "Gulf watch", 1);
    const disabled = setLocalWatchBoxEnabled(created, created[0]._id, false);
    expect(disabled[0]?.enabled).toBe(false);
    expect(removeLocalWatchBox(disabled, created[0]._id)).toEqual([]);
  });

  it("ignores corrupt storage", () => {
    const storage = memoryStorage({ [LOCAL_WATCH_BOX_KEY]: "{not json" });
    expect(loadLocalWatchBoxes(storage)).toEqual([]);
  });
});
