"use client";

import { useEffect } from "react";
import { THEATER_MISSIONS } from "@/lib/theaters";
import { useDashboard } from "./DashboardContext";
import { useOptionalAlarm } from "./AlarmContext";

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    el.isContentEditable
  );
}

/** 1–5 jump theaters, 0 world, Esc clears subject. M/W/S and Ctrl+K run the desk. */
export function CopHotkeys() {
  const {
    requestMapFocus,
    setSelectedContact,
    setSelectedEventId,
    settingsOpen,
    setSettingsOpen,
    paletteOpen,
    setPaletteOpen,
  } = useDashboard();
  const alarm = useOptionalAlarm();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(!paletteOpen);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (paletteOpen) {
        if (e.key === "Escape") {
          e.preventDefault();
          setPaletteOpen(false);
        }
        return;
      }
      if (isTypingTarget(e.target)) return;
      if (e.key === "Escape") {
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        setSelectedContact(null);
        setSelectedEventId(null);
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        document.getElementById("global-search")?.focus();
        return;
      }
      const letter = e.key.toLowerCase();
      if (letter === "m") {
        alarm?.toggleMute();
        return;
      }
      if (letter === "w") {
        if (alarm && !alarm.previewActive) alarm.startPreview();
        return;
      }
      if (letter === "s") {
        if (alarm?.previewActive) alarm.stopPreview();
        return;
      }
      if (e.key === "0") {
        requestMapFocus(28, 40, 3);
        return;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= THEATER_MISSIONS.length) {
        const m = THEATER_MISSIONS[n - 1];
        requestMapFocus(m.latitude, m.longitude, m.zoom);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    alarm,
    paletteOpen,
    requestMapFocus,
    setPaletteOpen,
    setSelectedContact,
    setSelectedEventId,
    settingsOpen,
    setSettingsOpen,
  ]);

  return null;
}
