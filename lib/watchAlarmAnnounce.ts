/** Announce each watch-box alert once. Dismissing a newer alert must not replay older ones. */

export function takeUnannouncedWatchAlerts<T extends { id: string }>(
  alerts: T[],
  announcedIds: Set<string>,
): T[] {
  const fresh: T[] = [];
  for (const alert of alerts) {
    if (announcedIds.has(alert.id)) continue;
    announcedIds.add(alert.id);
    fresh.push(alert);
  }
  return fresh;
}
