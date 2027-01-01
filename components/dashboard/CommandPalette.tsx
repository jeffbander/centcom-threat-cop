"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LAYER_GROUPS, LAYER_LABELS } from "@/lib/copLayout";
import {
  OPS_SHORTCUTS,
  filterPaletteCommands,
  type PaletteCommand,
} from "@/lib/commandPalette";
import { THEATER_MISSIONS } from "@/lib/theaters";
import { dossierFocusZoom } from "@/lib/dossier";
import type { OverlayToggles } from "./ShowOverlayControls";
import { useDashboard } from "./DashboardContext";
import { useAlarm } from "./AlarmContext";

type PaletteAction = PaletteCommand & { run: () => void };

export function CommandPalette({
  overlays,
  onToggleLayer,
}: {
  overlays: OverlayToggles;
  onToggleLayer: (key: keyof OverlayToggles) => void;
}) {
  const {
    paletteOpen,
    setPaletteOpen,
    requestMapFocus,
    selectedContact,
  } = useDashboard();
  const {
    muted,
    previewActive,
    audioUnlocked,
    toggleMute,
    startPreview,
    stopPreview,
    enableAudio,
    setQueueOpen,
  } = useAlarm();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const actions = useMemo((): PaletteAction[] => {
    const rows: PaletteAction[] = [
      {
        id: "search",
        group: "Search",
        label: "Search headlines",
        hint: OPS_SHORTCUTS.search,
        keywords: ["find", "query"],
        run: () => {
          setPaletteOpen(false);
          window.setTimeout(() => {
            document.getElementById("global-search")?.focus();
          }, 0);
        },
      },
      {
        id: "world",
        group: "Theaters",
        label: "World view",
        hint: "0",
        run: () => requestMapFocus(28, 40, 3),
      },
      ...THEATER_MISSIONS.map((mission, index) => ({
        id: `theater:${mission.id}`,
        group: "Theaters",
        label: mission.name,
        hint: String(index + 1),
        keywords: [mission.status, mission.id],
        run: () =>
          requestMapFocus(mission.latitude, mission.longitude, mission.zoom),
      })),
      ...LAYER_GROUPS.flatMap((group) =>
        group.keys.map((key) => ({
          id: `layer:${key}`,
          group: "Layers",
          label: `${overlays[key] ? "Hide" : "Show"} ${LAYER_LABELS[key]}`,
          keywords: [group.label, LAYER_LABELS[key], key],
          run: () => onToggleLayer(key),
        })),
      ),
      {
        id: "launch-watch",
        group: "Watch",
        label: previewActive ? "Launch watch running" : "Launch watch",
        hint: OPS_SHORTCUTS.launchWatch,
        keywords: ["arm"],
        run: () => {
          if (!previewActive) startPreview();
        },
      },
      {
        id: "stand-down",
        group: "Watch",
        label: "Stand down",
        hint: OPS_SHORTCUTS.standDown,
        run: () => {
          if (previewActive) stopPreview();
        },
      },
      {
        id: "enable-audio",
        group: "Audio",
        label: audioUnlocked ? "Audio on" : "Enable audio",
        keywords: ["unlock", "sound"],
        run: () => {
          if (!audioUnlocked) void enableAudio();
        },
      },
      {
        id: "mute",
        group: "Audio",
        label: muted ? "Unmute" : "Mute",
        hint: OPS_SHORTCUTS.mute,
        keywords: ["audio"],
        run: () => toggleMute(),
      },
      {
        id: "queue",
        group: "Alerts",
        label: "Open alert queue",
        keywords: ["ack", "alerts"],
        run: () => setQueueOpen(true),
      },
    ];

    if (selectedContact) {
      rows.unshift({
        id: "focus-contact",
        group: "Contact",
        label: `Focus ${selectedContact.title} on map`,
        keywords: ["dossier", selectedContact.kind],
        run: () =>
          requestMapFocus(
            selectedContact.latitude,
            selectedContact.longitude,
            dossierFocusZoom(selectedContact.kind),
          ),
      });
    }

    return rows;
  }, [
    audioUnlocked,
    enableAudio,
    muted,
    onToggleLayer,
    overlays,
    previewActive,
    requestMapFocus,
    selectedContact,
    setPaletteOpen,
    setQueueOpen,
    startPreview,
    stopPreview,
    toggleMute,
  ]);

  const visible = useMemo(
    () => filterPaletteCommands(actions, query) as PaletteAction[],
    [actions, query],
  );

  useEffect(() => {
    if (!paletteOpen) return;
    setQuery("");
    setActive(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [paletteOpen]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  if (!paletteOpen) return null;

  const runActive = () => {
    const command = visible[active];
    if (!command) return;
    command.run();
    if (command.id !== "search") setPaletteOpen(false);
  };

  return (
    <div
      className="gsm-palette-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setPaletteOpen(false);
      }}
    >
      <div
        className="gsm-palette"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        <label className="sr-only" htmlFor="cop-command-palette">
          Command palette
        </label>
        <input
          id="cop-command-palette"
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Jump to layer, theater, watch, audio, or search"
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((n) => Math.min(visible.length - 1, n + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((n) => Math.max(0, n - 1));
            } else if (event.key === "Enter") {
              event.preventDefault();
              runActive();
            } else if (event.key === "Escape") {
              event.preventDefault();
              setPaletteOpen(false);
            }
          }}
        />
        <ul className="gsm-palette-list gsm-scroll" role="listbox">
          {visible.length === 0 ? (
            <li className="gsm-palette-empty">No matching commands</li>
          ) : (
            visible.map((command, index) => (
              <li key={command.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  className={index === active ? "is-active" : ""}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => {
                    command.run();
                    if (command.id !== "search") setPaletteOpen(false);
                  }}
                >
                  <span>
                    <span className="gsm-palette-group">{command.group}</span>
                    {command.label}
                  </span>
                  {command.hint ? <kbd>{command.hint}</kbd> : null}
                </button>
              </li>
            ))
          )}
        </ul>
        <p className="gsm-palette-foot">
          {OPS_SHORTCUTS.palette} palette · {OPS_SHORTCUTS.mute} mute ·{" "}
          {OPS_SHORTCUTS.launchWatch} launch watch · {OPS_SHORTCUTS.standDown}{" "}
          stand down · Esc close
        </p>
      </div>
    </div>
  );
}
