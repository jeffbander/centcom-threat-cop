import { describe, expect, it } from "vitest";
import {
  collectLaunchAlarms,
  emptyLaunchAlarmMemory,
  isLaunchState,
  takeUnannouncedWatchAlerts,
} from "../lib/liveAlarms";

const upcoming = {
  id: "launch:abc-1",
  name: "Falcon 9 | Starlink",
  pad: "SLC-40",
  location: "Cape Canaveral",
  status: "Go",
  latitude: 28.56,
  longitude: -80.58,
};

describe("isLaunchState", () => {
  it("treats upcoming listings as not launched", () => {
    expect(isLaunchState("Go")).toBe(false);
    expect(isLaunchState("TBD")).toBe(false);
    expect(isLaunchState("TBC")).toBe(false);
    expect(isLaunchState("Hold")).toBe(false);
  });

  it("treats in-flight and terminal pad results as launch states", () => {
    expect(isLaunchState("In Flight")).toBe(true);
    expect(isLaunchState("Liftoff")).toBe(true);
    expect(isLaunchState("Success")).toBe(true);
    expect(isLaunchState("Failure")).toBe(true);
  });
});

describe("collectLaunchAlarms", () => {
  it("does not alarm on the first snapshot", () => {
    const first = collectLaunchAlarms(
      [{ ...upcoming, status: "In Flight" }],
      emptyLaunchAlarmMemory(),
    );
    expect(first.alarms).toEqual([]);
    expect(first.memory.primed).toBe(true);
  });

  it("does not raise LAUNCH DETECTED for a new upcoming listing", () => {
    const primed = collectLaunchAlarms([upcoming], emptyLaunchAlarmMemory());
    const next = collectLaunchAlarms(
      [
        upcoming,
        {
          id: "launch:new-2",
          name: "Electron | Listed",
          pad: "LC-1",
          location: "Mahia",
          status: "Go",
          latitude: -39.26,
          longitude: 177.86,
        },
      ],
      primed.memory,
    );
    expect(next.alarms).toEqual([]);
  });

  it("alarms when a listing enters a launch state", () => {
    const primed = collectLaunchAlarms([upcoming], emptyLaunchAlarmMemory());
    const next = collectLaunchAlarms(
      [{ ...upcoming, status: "In Flight" }],
      primed.memory,
    );
    expect(next.alarms).toHaveLength(1);
    expect(next.alarms[0]?.id).toBe(upcoming.id);
  });

  it("does not re-alarm while the contact stays in a launch state", () => {
    const primed = collectLaunchAlarms([upcoming], emptyLaunchAlarmMemory());
    const launched = collectLaunchAlarms(
      [{ ...upcoming, status: "In Flight" }],
      primed.memory,
    );
    const again = collectLaunchAlarms(
      [{ ...upcoming, status: "Success" }],
      launched.memory,
    );
    expect(again.alarms).toEqual([]);
  });
});

describe("takeUnannouncedWatchAlerts", () => {
  it("announces each watch-box alert once", () => {
    const announced = new Set<string>();
    const first = takeUnannouncedWatchAlerts(
      [{ id: "a2" }, { id: "a1" }],
      announced,
    );
    expect(first.map((row) => row.id)).toEqual(["a2", "a1"]);
    const afterDismissNewest = takeUnannouncedWatchAlerts(
      [{ id: "a1" }],
      announced,
    );
    expect(afterDismissNewest).toEqual([]);
  });
});
