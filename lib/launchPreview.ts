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

export type PreviewStepId = "arm" | "track" | "watch" | "launch";

export type PreviewStep = {
  id: PreviewStepId;
  atMs: number;
  level: PreviewLevel;
  sound: AlertSound;
  title: string;
  detail: string;
};

export const PREVIEW_STEPS: PreviewStep[] = [
  {
    id: "arm",
    atMs: 0,
    level: "system",
    sound: "system",
    title: "LAUNCH WATCH ARMED",
    detail:
      "Hormuz launch watch is active. Track and pad contacts report on this COP.",
  },
  {
    id: "track",
    atMs: 2200,
    level: "high",
    sound: "high",
    title: "HIGH-SEVERITY TRACK",
    detail:
      "RCH41 approaching the Hormuz watch box on a northeast track.",
  },
  {
    id: "watch",
    atMs: 5000,
    level: "high",
    sound: "high",
    title: "WATCH-BOX ENTRY",
    detail:
      "RCH41 entered Hormuz watch. Track remains on the COP picture.",
  },
  {
    id: "launch",
    atMs: 8200,
    level: "launch",
    sound: "launch",
    title: "LAUNCH DETECTED",
    detail:
      "Launch detected at Hormuz pad. Track and pad remain on this COP.",
  },
];

export const PREVIEW_FOCUS = {
  latitude: 26.55,
  longitude: 56.35,
  zoom: 7,
};

export const PREVIEW_WATCH_BOX = {
  id: `${PREVIEW_ID_PREFIX}watch:hormuz`,
  name: "HORMUZ WATCH",
  enabled: true,
  south: 25.9,
  west: 55.7,
  north: 27.2,
  east: 57.1,
};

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

export function previewTrackAt(elapsedMs: number): AdsbContact {
  const t = Math.max(0, elapsedMs);
  const start = { latitude: 25.35, longitude: 55.15 };
  const end = { latitude: 26.55, longitude: 56.4 };
  const span = 8200;
  const u = Math.min(1, t / span);
  return {
    id: `${PREVIEW_ID_PREFIX}track:rch41`,
    hex: "51D001",
    callsign: "RCH41",
    registration: "00-0174",
    typeCode: "C17",
    latitude: start.latitude + (end.latitude - start.latitude) * u,
    longitude: start.longitude + (end.longitude - start.longitude) * u,
    altitudeFt: 28000,
    groundSpeedKt: 430,
    trackDeg: 48,
    military: true,
  };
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
  showTrack: boolean;
  showLaunch: boolean;
  showWatchBox: boolean;
  track: AdsbContact | null;
  launch: LaunchContact | null;
  watchBox: typeof PREVIEW_WATCH_BOX | null;
  alerts: PreviewAlert[];
  timelineItems: OpsItem[];
};

export function buildPreviewOverlay(
  elapsedMs: number,
  now: number,
): PreviewOverlay {
  const step = previewStepAt(elapsedMs);
  const track = previewTrackAt(elapsedMs);
  const launch = previewLaunchAt(now);
  const showTrack = step.id === "track" || step.id === "watch" || step.id === "launch";
  const showWatchBox = step.id !== "arm";
  const showLaunch = step.id === "launch";
  const alerts: PreviewAlert[] = [];
  if (step.id === "watch" || step.id === "launch") {
    alerts.push({
      id: `${PREVIEW_ID_PREFIX}alert:watch`,
      boxName: PREVIEW_WATCH_BOX.name,
      hit: {
        id: track.id,
        kind: "adsb",
        title: "RCH41",
        latitude: track.latitude,
        longitude: track.longitude,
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
  if (showTrack) {
    timelineItems.push({
      id: track.id,
      kind: "adsb",
      title: "RCH41",
      latitude: track.latitude,
      longitude: track.longitude,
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
    showTrack,
    showLaunch,
    showWatchBox,
    track: showTrack ? track : null,
    launch: showLaunch ? launch : null,
    watchBox: showWatchBox ? PREVIEW_WATCH_BOX : null,
    alerts,
    timelineItems,
  };
}
