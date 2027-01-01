"use client";

import type { WatchHit } from "@/lib/watchBoxes";

export type WatchBoxRow = {
  _id: string;
  name: string;
  enabled: boolean;
  south: number;
  west: number;
  north: number;
  east: number;
};

export type WatchAlert = {
  id: string;
  boxName: string;
  hit: WatchHit;
  at: number;
};

export function WatchBoxPanel({
  drawing,
  boxes,
  alerts,
  storageNote,
  collapsed = false,
  onToggleCollapsed,
  onToggleDraw,
  onToggleEnabled,
  onRemove,
  onFocusAlert,
  onDismissAlert,
}: {
  drawing: boolean;
  boxes: WatchBoxRow[];
  alerts: WatchAlert[];
  storageNote?: string;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  onToggleDraw: () => void;
  onToggleEnabled: (id: string, enabled: boolean) => void;
  onRemove: (id: string) => void;
  onFocusAlert: (alert: WatchAlert) => void;
  onDismissAlert: (id: string) => void;
}) {
  return (
    <aside className="gsm-watch-panel" aria-label="Watch boxes">
      <div className="flex items-center justify-between gap-2 px-2 py-1 border-b border-[var(--border)]">
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--high)]">
          Watch boxes
        </span>
        <div className="flex items-center gap-2">
          {onToggleCollapsed ? (
            <button
              type="button"
              className="text-[10px] underline-offset-2 hover:underline"
              onClick={onToggleCollapsed}
              aria-expanded={!collapsed}
            >
              {collapsed ? "Show" : "Hide"}
            </button>
          ) : null}
          <button
            type="button"
            className="text-[10px] underline-offset-2 hover:underline"
            onClick={onToggleDraw}
            aria-pressed={drawing}
          >
            {drawing ? "Cancel draw" : "Draw area"}
          </button>
        </div>
      </div>
      {collapsed ? (
        <p className="px-2 py-1 text-[10px] text-[var(--text-faint)]">
          {boxes.length} box{boxes.length === 1 ? "" : "es"}
          {alerts.length ? ` · ${alerts.length} alert${alerts.length === 1 ? "" : "s"}` : ""}
        </p>
      ) : (
        <>
          {drawing ? (
            <p className="px-2 py-1 text-[10px] text-[var(--text-muted)]">
              Drag a rectangle on the Leaflet map. Public tracks, fires, and events
              that enter it raise an alert.
            </p>
          ) : null}
          {storageNote ? (
            <p className="px-2 py-1 text-[10px] text-[var(--text-muted)]">
              {storageNote}
            </p>
          ) : null}
          {alerts.length > 0 ? (
            <ul className="max-h-36 overflow-y-auto gsm-scroll divide-y divide-[var(--border)]">
              {alerts.slice(0, 12).map((alert) => (
                <li key={alert.id} className="flex items-start gap-1 px-2 py-1">
                  <button
                    type="button"
                    className="flex-1 text-left text-[10px] text-[var(--critical)]"
                    onClick={() => onFocusAlert(alert)}
                  >
                    {alert.hit.kind === "news"
                      ? `${alert.boxName}: ${alert.hit.title}`
                      : `${alert.boxName}: ${alert.hit.kind.toUpperCase()} ${alert.hit.title} entered`}
                  </button>
                  <button
                    type="button"
                    className="text-[10px] text-[var(--text-faint)]"
                    onClick={() => onDismissAlert(alert.id)}
                    aria-label="Dismiss alert"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-2 py-1 text-[10px] text-[var(--text-faint)]">
              No entries yet.
            </p>
          )}
          <ul className="max-h-28 overflow-y-auto gsm-scroll divide-y divide-[var(--border)]">
            {boxes.map((box) => (
              <li
                key={box._id}
                className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-mono"
              >
                <label className="inline-flex items-center gap-1 flex-1 min-w-0">
                  <input
                    type="checkbox"
                    checked={box.enabled}
                    onChange={(e) => onToggleEnabled(box._id, e.target.checked)}
                    className="accent-[var(--accent-dim)]"
                  />
                  <span className="truncate">{box.name}</span>
                </label>
                <button
                  type="button"
                  className="text-[var(--text-faint)] hover:text-[var(--critical)]"
                  onClick={() => onRemove(box._id)}
                >
                  Del
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}
