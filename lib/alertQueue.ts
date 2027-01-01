export type AlertQueueSource = "live" | "watch";

export type AlertQueueLevel = "system" | "high" | "launch";

export type AlertQueueItem = {
  id: string;
  source: AlertQueueSource;
  level: AlertQueueLevel;
  title: string;
  detail: string;
  at: number;
  acknowledged: boolean;
  latitude?: number;
  longitude?: number;
};

export const ALERT_QUEUE_LIMIT = 40;

export function enqueueAlert(
  queue: AlertQueueItem[],
  item: Omit<AlertQueueItem, "acknowledged"> & { acknowledged?: boolean },
): AlertQueueItem[] {
  if (queue.some((row) => row.id === item.id)) return queue;
  const next: AlertQueueItem = {
    ...item,
    acknowledged: item.acknowledged ?? false,
  };
  return [next, ...queue].slice(0, ALERT_QUEUE_LIMIT);
}

export function acknowledgeAlert(
  queue: AlertQueueItem[],
  id: string,
): AlertQueueItem[] {
  return queue.map((row) =>
    row.id === id ? { ...row, acknowledged: true } : row,
  );
}

export function acknowledgeAllAlerts(queue: AlertQueueItem[]): AlertQueueItem[] {
  return queue.map((row) =>
    row.acknowledged ? row : { ...row, acknowledged: true },
  );
}

export function unackedAlerts(queue: AlertQueueItem[]): AlertQueueItem[] {
  return queue.filter((row) => !row.acknowledged);
}

export function newestUnacked(
  queue: AlertQueueItem[],
): AlertQueueItem | undefined {
  return queue.find((row) => !row.acknowledged);
}
