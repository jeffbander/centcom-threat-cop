import { describe, expect, it } from "vitest";
import {
  acknowledgeAlert,
  enqueueAlert,
  newestUnacked,
  unackedAlerts,
  type AlertQueueItem,
} from "../lib/alertQueue";

function item(
  id: string,
  title: string,
  at: number,
): Omit<AlertQueueItem, "acknowledged"> {
  return {
    id,
    source: "live",
    level: "high",
    title,
    detail: title,
    at,
  };
}

describe("alert queue", () => {
  it("enqueues unique live and launch-watch alerts", () => {
    let queue = enqueueAlert([], item("w1", "WATCH-BOX ENTRY", 1));
    queue = enqueueAlert(queue, {
      ...item("watch:arm", "LAUNCH WATCH ARMED", 2),
      source: "watch",
      level: "system",
    });
    queue = enqueueAlert(queue, item("w1", "WATCH-BOX ENTRY", 3));
    expect(queue.map((row) => row.id)).toEqual(["watch:arm", "w1"]);
  });

  it("acknowledges without replaying an older alert", () => {
    let queue = enqueueAlert([], item("old", "OLDER ENTRY", 1));
    queue = enqueueAlert(queue, item("new", "NEWEST ENTRY", 2));
    queue = acknowledgeAlert(queue, "new");
    expect(newestUnacked(queue)?.id).toBe("old");
    expect(unackedAlerts(queue).map((row) => row.id)).toEqual(["old"]);
    const replay = enqueueAlert(queue, item("new", "NEWEST ENTRY", 4));
    expect(replay.find((row) => row.id === "new")?.acknowledged).toBe(true);
    expect(newestUnacked(replay)?.id).toBe("old");
  });
});
