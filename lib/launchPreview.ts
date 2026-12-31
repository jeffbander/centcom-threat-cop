/**
 * Client-only launch-detected drill. Sample contacts stay in memory.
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
    title: "PREVIEW / DRILL armed",
    detail:
      "Simulated launch watch. Sample contacts are local to this browser and are not live detections.",
  },
  {
    id: "track",
    atMs: 2200,
    level: "high",
    sound: "high",
    title: "HIGH-SEVERITY TRACK — SIMULATED",
    detail:
      "SIM DRILL track approaching the drill watch box. This is a preview, not a live ADS-B contact.",
  },
  {
    id: "watch",
    atMs: 5000,
    level: "high",
    sound: "high",
    title: "WATCH-BOX ENTRY — SIMULATED",
    detail:
      "SIM DRILL entered the drill watch box. Preview alert only; no Convex watch box is created.",
  },
  {
    id: "launch",
    atMs: 8200,
    level: "launch",
    sound: "launch",
    title: "LAUNCH DETECTED — SIMULATED",
    detail:
      "Drill launch alarm. Sample pad and track stay on this COP until you stop preview. Not a live Launch Library event.",
  },
];

export const PREVIEW_FOCUS = {
  latitude: 26.55,
  longitude: 56.35,
  zoom: 7,
};

export const PREVIEW_WATCH_BOX = {
  id: `${PREVIEW_ID_PREFIX}watch:drill`,
  name: "SIM DRILL BOX",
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
    id: `${PREVIEW_ID_PREFIX}track:sim-drill`,
    hex: "51D001",
    callsign: "SIM DRILL",
    registration: "PREVIEW",
    typeCode: "DRILL",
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
    id: `${PREVIEW_ID_PREFIX}launch:sim-drill`,
    name: "SIMULATED DRILL LAUNCH",
    provider: "PREVIEW",
    rocket: "SIM",
    pad: "DRILL PAD",
    location: "Simulated — not live LL2",
    netAt: now,
    status: "SIMULATED",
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
        title: "SIM DRILL",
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
        title: "SIMULATED DRILL LAUNCH",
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
      title: "SIM DRILL (preview)",
      latitude: track.latitude,
      longitude: track.longitude,
      at: now,
    });
  }
  if (showLaunch) {
    timelineItems.push({
      id: launch.id,
      kind: "launch",
      title: "SIMULATED DRILL LAUNCH",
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
