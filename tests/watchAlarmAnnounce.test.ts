import { describe, expect, it } from "vitest";
import { takeUnannouncedWatchAlerts } from "../lib/watchAlarmAnnounce";

describe("watch alarm announce", () => {
  it("returns only newly seen alerts", () => {
    const announced = new Set<string>();
    const first = takeUnannouncedWatchAlerts(
      [{ id: "a" }, { id: "b" }],
      announced,
    );
    expect(first.map((row) => row.id)).toEqual(["a", "b"]);
    expect(
      takeUnannouncedWatchAlerts([{ id: "b" }, { id: "c" }], announced).map(
        (row) => row.id,
      ),
    ).toEqual(["c"]);
  });

  it("does not re-announce remaining alerts after the newest is dismissed", () => {
    const announced = new Set<string>();
    takeUnannouncedWatchAlerts([{ id: "new" }, { id: "old" }], announced);
    expect(
      takeUnannouncedWatchAlerts([{ id: "old" }], announced),
    ).toEqual([]);
  });
});
