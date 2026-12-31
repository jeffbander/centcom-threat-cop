"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertAudioEngine,
  type AlertSound,
} from "@/lib/alertAudio";
import {
  clampVolume,
  loadAlertPrefs,
  saveAlertPrefs,
} from "@/lib/alertPrefs";
import {
  buildPreviewOverlay,
  previewStepAt,
  type PreviewLevel,
  type PreviewOverlay,
} from "@/lib/launchPreview";
import { useDashboard } from "./DashboardContext";

export type AlarmLevel = "none" | PreviewLevel;

export type LiveAlarm = {
  level: Exclude<AlarmLevel, "none">;
  title: string;
  detail: string;
};

type AlarmContextValue = {
  audioUnlocked: boolean;
  muted: boolean;
  volume: number;
  previewActive: boolean;
  previewElapsedMs: number;
  previewOverlay: PreviewOverlay | null;
  visualLevel: AlarmLevel;
  bannerTitle: string;
  bannerDetail: string;
  enableAudio: () => Promise<void>;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  startPreview: () => void;
  stopPreview: () => void;
  raiseLiveAlarm: (alarm: LiveAlarm) => void;
  dismissLiveAlarm: () => void;
};

const AlarmContext = createContext<AlarmContextValue | null>(null);

const LIVE_HOLD_MS = 12_000;

export function AlarmProvider({ children }: { children: ReactNode }) {
  const { requestMapFocus } = useDashboard();
  const engineRef = useRef<AlertAudioEngine | null>(null);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [volume, setVolumeState] = useState(0.55);
  const [previewActive, setPreviewActive] = useState(false);
  const [previewElapsedMs, setPreviewElapsedMs] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [liveAlarm, setLiveAlarm] = useState<LiveAlarm | null>(null);
  const lastPreviewStep = useRef<string | null>(null);
  const liveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const prefs = loadAlertPrefs(window.localStorage);
    // Hydrate persisted mute/volume after mount so SSR markup stays stable.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage read
    setMutedState(prefs.muted);
    setVolumeState(prefs.volume);
    engineRef.current = new AlertAudioEngine();
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const persist = useCallback((nextMuted: boolean, nextVolume: number) => {
    saveAlertPrefs(window.localStorage, {
      muted: nextMuted,
      volume: nextVolume,
    });
  }, []);

  const play = useCallback(
    (sound: AlertSound) => {
      engineRef.current?.play(sound, {
        unlocked: audioUnlocked,
        muted,
        volume,
      });
    },
    [audioUnlocked, muted, volume],
  );

  const enableAudio = useCallback(async () => {
    const engine = engineRef.current ?? new AlertAudioEngine();
    engineRef.current = engine;
    const ok = await engine.unlock();
    setAudioUnlocked(ok);
    if (ok) {
      engine.play("system", { unlocked: true, muted, volume });
    }
  }, [muted, volume]);

  const setMuted = useCallback(
    (next: boolean) => {
      setMutedState(next);
      persist(next, volume);
    },
    [persist, volume],
  );

  const setVolume = useCallback(
    (next: number) => {
      const volumeNext = clampVolume(next);
      setVolumeState(volumeNext);
      persist(muted, volumeNext);
    },
    [muted, persist],
  );

  const stopPreview = useCallback(() => {
    setPreviewActive(false);
    setPreviewElapsedMs(0);
    lastPreviewStep.current = null;
  }, []);

  const startPreview = useCallback(() => {
    lastPreviewStep.current = null;
    setPreviewElapsedMs(0);
    setPreviewActive(true);
    setNow(Date.now());
    const armed = previewStepAt(0);
    requestMapFocus(
      armed.focus.latitude,
      armed.focus.longitude,
      armed.focus.zoom,
    );
  }, [requestMapFocus]);

  const dismissLiveAlarm = useCallback(() => {
    setLiveAlarm(null);
    if (liveTimer.current) {
      clearTimeout(liveTimer.current);
      liveTimer.current = null;
    }
  }, []);

  const raiseLiveAlarm = useCallback(
    (alarm: LiveAlarm) => {
      if (previewActive) return;
      setLiveAlarm(alarm);
      play(
        alarm.level === "launch"
          ? "launch"
          : alarm.level === "high"
            ? "klaxon"
            : "system",
      );
      if (liveTimer.current) clearTimeout(liveTimer.current);
      liveTimer.current = setTimeout(() => {
        setLiveAlarm(null);
        liveTimer.current = null;
      }, LIVE_HOLD_MS);
    },
    [play, previewActive],
  );

  useEffect(() => {
    if (!previewActive) return;
    const started = Date.now();
    const id = setInterval(() => {
      const elapsed = Date.now() - started;
      setPreviewElapsedMs(elapsed);
      setNow(Date.now());
    }, 200);
    return () => clearInterval(id);
  }, [previewActive]);

  useEffect(() => {
    if (!previewActive) return;
    const step = previewStepAt(previewElapsedMs);
    if (lastPreviewStep.current === step.id) return;
    lastPreviewStep.current = step.id;
    play(step.sound);
    requestMapFocus(step.focus.latitude, step.focus.longitude, step.focus.zoom);
  }, [previewActive, previewElapsedMs, play, requestMapFocus]);

  useEffect(() => {
    return () => {
      if (liveTimer.current) clearTimeout(liveTimer.current);
    };
  }, []);

  const previewOverlay = useMemo(() => {
    if (!previewActive) return null;
    return buildPreviewOverlay(previewElapsedMs, now);
  }, [previewActive, previewElapsedMs, now]);

  const visualLevel: AlarmLevel = previewOverlay
    ? previewOverlay.step.level
    : (liveAlarm?.level ?? "none");

  const bannerTitle = previewOverlay
    ? previewOverlay.step.title
    : (liveAlarm?.title ?? "");
  const bannerDetail = previewOverlay
    ? previewOverlay.step.detail
    : (liveAlarm?.detail ?? "");

  const value = useMemo(
    () => ({
      audioUnlocked,
      muted,
      volume,
      previewActive,
      previewElapsedMs,
      previewOverlay,
      visualLevel,
      bannerTitle,
      bannerDetail,
      enableAudio,
      setMuted,
      setVolume,
      startPreview,
      stopPreview,
      raiseLiveAlarm,
      dismissLiveAlarm,
    }),
    [
      audioUnlocked,
      muted,
      volume,
      previewActive,
      previewElapsedMs,
      previewOverlay,
      visualLevel,
      bannerTitle,
      bannerDetail,
      enableAudio,
      setMuted,
      setVolume,
      startPreview,
      stopPreview,
      raiseLiveAlarm,
      dismissLiveAlarm,
    ],
  );

  return (
    <AlarmContext.Provider value={value}>{children}</AlarmContext.Provider>
  );
}

export function useAlarm() {
  const ctx = useContext(AlarmContext);
  if (!ctx) throw new Error("useAlarm must be used within AlarmProvider");
  return ctx;
}

export function useOptionalAlarm() {
  return useContext(AlarmContext);
}
