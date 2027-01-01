/**
 * Live COP alarm decisions. Upcoming Launch Library listings stay quiet
 * until a contact is actually in a launch state. Watch-box alerts announce once.
 */

const LAUNCH_STATE =
  /^(in[\s-]?flight|liftoff|launched|launch|success|failure|partial[\s-]?failure|deployed)$/i;

export function isLaunchState(status: string): boolean {
  const value = status.trim();
  if (!value) return false;
  if (LAUNCH_STATE.test(value)) return true;
  return /in[\s-]?flight|liftoff/i.test(value);
}

export type LaunchAlarmContact = {
  id: string;
  name: string;
  pad: string;
  location: string;
  status: string;
  latitude: number;
  longitude: number;
};

export type LaunchAlarmMemory = {
  primed: boolean;
  statusById: Map<string, string>;
};

export function emptyLaunchAlarmMemory(): LaunchAlarmMemory {
  return { primed: false, statusById: new Map() };
}

/**
 * First snapshot primes without alarming. Later, a new listing alarms only
 * when it is already in a launch state, and a known listing alarms only when
 * it transitions into a launch state.
 */
export function collectLaunchAlarms(
  contacts: LaunchAlarmContact[],
  memory: LaunchAlarmMemory,
): { memory: LaunchAlarmMemory; alarms: LaunchAlarmContact[] } {
  const statusById = new Map(memory.statusById);
  if (!memory.primed) {
    for (const contact of contacts) statusById.set(contact.id, contact.status);
    return { memory: { primed: true, statusById }, alarms: [] };
  }

  const alarms: LaunchAlarmContact[] = [];
  for (const contact of contacts) {
    const previous = statusById.get(contact.id);
    const nowLaunch = isLaunchState(contact.status);
    const wasLaunch = previous != null && isLaunchState(previous);
    if (nowLaunch && !wasLaunch) alarms.push(contact);
    statusById.set(contact.id, contact.status);
  }
  return { memory: { primed: true, statusById }, alarms };
}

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
