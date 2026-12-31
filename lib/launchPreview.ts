/**
 * Client-only launch-watch scenario. Sample contacts stay in memory.
 * Nothing here writes Convex tracks, events, or watch boxes.
 */

import type { AdsbContact } from "@/convex/lib/adsb";
import type { LaunchContact } from "@/convex/lib/launches";
import type { OpsItem } from "@/lib/opsTimeline";
import type { WatchHit } from "@/lib/watchBoxes";
import type { AlertSound } from "@/lib/alertAudio";

export const PREVIEW_ID_PREFIX = "preview:";

export type PreviewLevel = "system" | "high" | "launch";

export type PreviewStepId =
  | "arm"
  | "sensor"
  | "track"
  | "track2"
  | "watch"
  | "watch2"
  | "status"
  | "launch";

export type PreviewFocus = {
  latitude: number;
  longitude: number;
  zoom: number;
};

export type PreviewStep = {
  id: PreviewStepId;
  atMs: number;
  level: PreviewLevel;
  sound: AlertSound;
  title: string;
  detail: string;
  focus: PreviewFocus;
};

export const PREVIEW_SPAN_MS = 16800;

export const PREVIEW_STEPS: PreviewStep[] = [
  {
    id: "arm",
    atMs: 0,
    level: "system",
    sound: "system",
    title: "LAUNCH WATCH ARMED",
    detail:
      "Hormuz launch watch is active. Track, sensor, and pad contacts report on this COP.",
    focus: { latitude: 26.55, longitude: 56.35, zoom: 7 },
  },
  {
    id: "sensor",
    atMs: 1800,
    level: "system",
    sound: "sensor",
    title: "SENSOR PICTURE UP",
    detail:
      "Hormuz radar sweep is live. Watch box is set and awaiting inbound tracks.",
    focus: { latitude: 26.55, longitude: 56.35, zoom: 7 },
  },
  {
    id: "track",
    atMs: 4000,
    level: "high",
    sound: "high",
    title: "HIGH-SEVERITY TRACK",
    detail: "RCH41 approaching the Hormuz watch box on a northeast track.",
    focus: { latitude: 25.72, longitude: 55.48, zoom: 7 },
  },
  {
    id: "track2",
    atMs: 6200,
    level: "high",
    sound: "klaxon",
    title: "SECOND TRACK",
    detail: "REACH22 inbound from the west. Two military tracks now on the COP.",
    focus: { latitude: 26.82, longitude: 55.35, zoom: 7 },
  },
  {
    id: "watch",
    atMs: 8600,
    level: "high",
    sound: "klaxon",
    title: "WATCH-BOX ENTRY",
    detail: "RCH41 entered Hormuz watch. Track remains on the COP picture.",
    focus: { latitude: 26.18, longitude: 55.92, zoom: 8 },
  },
  {
    id: "watch2",
    atMs: 10800,
    level: "high",
    sound: "klaxon",
    title: "SECOND WATCH ENTRY",
    detail: "REACH22 entered Hormuz watch. Two tracks hold inside the box.",
    focus: { latitude: 26.55, longitude: 56.2, zoom: 8 },
  },
  {
    id: "status",
    atMs: 13000,
    level: "high",
    sound: "status",
    title: "PAD STATUS ALERT",
    detail:
      "Hormuz pad reports launch commit. NAVY11 closing from the south.",
    focus: { latitude: 26.48, longitude: 56.32, zoom: 8 },
  },
  {
    id: "launch",
    atMs: 15400,
    level: "launch",
    sound: "launch",
    title: "LAUNCH DETECTED",
    detail:
      "Launch detected at Hormuz pad. Tracks and pad remain on this COP.",
    focus: { latitude: 26.62, longitude: 56.28, zoom: 8 },
  },
];

export const PREVIEW_FOCUS = PREVIEW_STEPS[0].focus;

export const PREVIEW_WATCH_BOX = {
  id: `${PREVIEW_ID_PREFIX}watch:hormuz`,
  name: "HORMUZ WATCH",
  enabled: true,
  south: 25.9,
  west: 55.7,
  north: 27.2,
  east: 57.1,
};

type TrackSpec = {
  id: string;
  hex: string;
  callsign: string;
  registration: string;
  typeCode: string;
  start: { latitude: number; longitude: number };
  end: { latitude: number; longitude: number };
  appearAt: PreviewStepId;
  altitudeFt: number;
  groundSpeedKt: number;
  trackDeg: number;
};

const TRACK_SPECS: TrackSpec[] = [
  {
    id: `${PREVIEW_ID_PREFIX}track:rch41`,
    hex: "51D001",
    callsign: "RCH41",
    registration: "00-0174",
    typeCode: "C17",
    start: { latitude: 25.35, longitude: 55.15 },
    end: { latitude: 26.55, longitude: 56.4 },
    appearAt: "track",
    altitudeFt: 28000,
    groundSpeedKt: 430,
    trackDeg: 48,
  },
  {
    id: `${PREVIEW_ID_PREFIX}track:reach22`,
    hex: "51D022",
    callsign: "REACH22",
    registration: "00-0188",
    typeCode: "C17",
    start: { latitude: 26.95, longitude: 54.9 },
    end: { latitude: 26.7, longitude: 56.2 },
    appearAt: "track2",
    altitudeFt: 31000,
    groundSpeedKt: 410,
    trackDeg: 92,
  },
  {
    id: `${PREVIEW_ID_PREFIX}track:navy11`,
    hex: "51D011",
    callsign: "NAVY11",
    registration: "168441",
    typeCode: "P8",
    start: { latitude: 25.2, longitude: 56.85 },
    end: { latitude: 26.42, longitude: 56.48 },
    appearAt: "status",
    altitudeFt: 24000,
    groundSpeedKt: 380,
    trackDeg: 338,
  },
];

const STEP_ORDER: PreviewStepId[] = PREVIEW_STEPS.map((step) => step.id);

function stepReached(current: PreviewStepId, target: PreviewStepId): boolean {
  return STEP_ORDER.indexOf(current) >= STEP_ORDER.indexOf(target);
}

function lerpTrack(spec: TrackSpec, elapsedMs: number): AdsbContact {
  const t = Math.max(0, elapsedMs);
  const u = Math.min(1, t / PREVIEW_SPAN_MS);
  return {
    id: spec.id,
    hex: spec.hex,
    callsign: spec.callsign,
    registration: spec.registration,
    typeCode: spec.typeCode,
    latitude: spec.start.latitude + (spec.end.latitude - spec.start.latitude) * u,
    longitude:
      spec.start.longitude + (spec.end.longitude - spec.start.longitude) * u,
    altitudeFt: spec.altitudeFt,
    groundSpeedKt: spec.groundSpeedKt,
    trackDeg: spec.trackDeg,
    military: true,
  };
}

export function isPreviewId(id: string): boolean {
  return id.startsWith(PREVIEW_ID_PREFIX);
}

export function previewStepAt(elapsedMs: number): PreviewStep {
  let current = PREVIEW_STEPS[0];
  for (const step of PREVIEW_STEPS) {
    if (elapsedMs >= step.atMs) current = step;
  }
  return current;
}

export function previewStepIndex(stepId: PreviewStepId): number {
  return STEP_ORDER.indexOf(stepId);
}

export function previewTrackAt(elapsedMs: number): AdsbContact {
  return lerpTrack(TRACK_SPECS[0], elapsedMs);
}

export function previewTracksAt(
  elapsedMs: number,
  stepId: PreviewStepId = previewStepAt(elapsedMs).id,
): AdsbContact[] {
  return TRACK_SPECS.filter((spec) => stepReached(stepId, spec.appearAt)).map(
    (spec) => lerpTrack(spec, elapsedMs),
  );
}

export function previewLaunchAt(now: number): LaunchContact {
  return {
    id: `${PREVIEW_ID_PREFIX}launch:hormuz`,
    name: "HORMUZ PAD LAUNCH",
    provider: "LL2",
    rocket: "SLV",
    pad: "HORMUZ PAD",
    location: "Strait of Hormuz",
    netAt: now,
    status: "DETECTED",
    latitude: 26.62,
    longitude: 56.28,
  };
}

export type PreviewAlert = {
  id: string;
  boxName: string;
  hit: WatchHit;
  at: number;
};

export type PreviewOverlay = {
  step: PreviewStep;
  stageIndex: number;
  stageCount: number;
  showTrack: boolean;
  showLaunch: boolean;
  showWatchBox: boolean;
  track: AdsbContact | null;
  tracks: AdsbContact[];
  launch: LaunchContact | null;
  watchBox: typeof PREVIEW_WATCH_BOX | null;
  alerts: PreviewAlert[];
  timelineItems: OpsItem[];
};

function trackByCallsign(
  tracks: AdsbContact[],
  callsign: string,
): AdsbContact | undefined {
  return tracks.find((track) => track.callsign === callsign);
}

export function buildPreviewOverlay(
  elapsedMs: number,
  now: number,
): PreviewOverlay {
  const step = previewStepAt(elapsedMs);
  const tracks = previewTracksAt(elapsedMs, step.id);
  const lead = tracks[0] ?? null;
  const launch = previewLaunchAt(now);
  const showTrack = tracks.length > 0;
  const showWatchBox = stepReached(step.id, "sensor");
  const showLaunch = step.id === "launch";
  const alerts: PreviewAlert[] = [];

  if (stepReached(step.id, "sensor")) {
    alerts.push({
      id: `${PREVIEW_ID_PREFIX}alert:sensor`,
      boxName: PREVIEW_WATCH_BOX.name,
      hit: {
        id: `${PREVIEW_ID_PREFIX}sensor:hormuz`,
        kind: "news",
        title: "HORMUZ RADAR SWEEP",
        latitude: 26.55,
        longitude: 56.35,
      },
      at: now,
    });
  }

  const rch41 = trackByCallsign(tracks, "RCH41");
  if (rch41 && stepReached(step.id, "watch")) {
    alerts.push({
      id: `${PREVIEW_ID_PREFIX}alert:watch`,
      boxName: PREVIEW_WATCH_BOX.name,
      hit: {
        id: rch41.id,
        kind: "adsb",
        title: "RCH41",
        latitude: rch41.latitude,
        longitude: rch41.longitude,
      },
      at: now,
    });
  }

  const reach22 = trackByCallsign(tracks, "REACH22");
  if (reach22 && stepReached(step.id, "watch2")) {
    alerts.push({
      id: `${PREVIEW_ID_PREFIX}alert:watch2`,
      boxName: PREVIEW_WATCH_BOX.name,
      hit: {
        id: reach22.id,
        kind: "adsb",
        title: "REACH22",
        latitude: reach22.latitude,
        longitude: reach22.longitude,
      },
      at: now,
    });
  }

  const navy11 = trackByCallsign(tracks, "NAVY11");
  if (navy11 && stepReached(step.id, "status")) {
    alerts.push({
      id: `${PREVIEW_ID_PREFIX}alert:watch3`,
      boxName: PREVIEW_WATCH_BOX.name,
      hit: {
        id: navy11.id,
        kind: "adsb",
        title: "NAVY11",
        latitude: navy11.latitude,
        longitude: navy11.longitude,
      },
      at: now,
    });
    alerts.push({
      id: `${PREVIEW_ID_PREFIX}alert:status`,
      boxName: PREVIEW_WATCH_BOX.name,
      hit: {
        id: `${PREVIEW_ID_PREFIX}status:pad`,
        kind: "news",
        title: "HORMUZ PAD COMMIT",
        latitude: launch.latitude,
        longitude: launch.longitude,
      },
      at: now,
    });
  }

  if (showLaunch) {
    alerts.push({
      id: `${PREVIEW_ID_PREFIX}alert:launch`,
      boxName: PREVIEW_WATCH_BOX.name,
      hit: {
        id: launch.id,
        kind: "news",
        title: "HORMUZ PAD LAUNCH",
        latitude: launch.latitude,
        longitude: launch.longitude,
      },
      at: now,
    });
  }

  const timelineItems: OpsItem[] = [];
  if (stepReached(step.id, "sensor")) {
    timelineItems.push({
      id: `${PREVIEW_ID_PREFIX}sensor:hormuz`,
      kind: "news",
      title: "HORMUZ RADAR SWEEP",
      latitude: 26.55,
      longitude: 56.35,
      at: now,
    });
  }
  for (const track of tracks) {
    timelineItems.push({
      id: track.id,
      kind: "adsb",
      title: track.callsign,
      latitude: track.latitude,
      longitude: track.longitude,
      at: now,
    });
  }
  if (stepReached(step.id, "status")) {
    timelineItems.push({
      id: `${PREVIEW_ID_PREFIX}status:pad`,
      kind: "news",
      title: "HORMUZ PAD COMMIT",
      latitude: launch.latitude,
      longitude: launch.longitude,
      at: now,
    });
  }
  if (showLaunch) {
    timelineItems.push({
      id: launch.id,
      kind: "launch",
      title: "HORMUZ PAD LAUNCH",
      latitude: launch.latitude,
      longitude: launch.longitude,
      at: now,
    });
  }

  return {
    step,
    stageIndex: previewStepIndex(step.id) + 1,
    stageCount: PREVIEW_STEPS.length,
    showTrack,
    showLaunch,
    showWatchBox,
    track: lead,
    tracks,
    launch: showLaunch ? launch : null,
    watchBox: showWatchBox ? PREVIEW_WATCH_BOX : null,
    alerts,
    timelineItems,
  };
}
