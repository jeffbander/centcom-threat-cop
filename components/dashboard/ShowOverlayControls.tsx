"use client";

import type { LayerSourceState } from "@/convex/lib/layerState";
import {
  LAYER_GROUPS,
  LAYER_LABELS,
  type LayerToggleKey,
} from "@/lib/copLayout";

export type OverlayToggles = {
  forces: boolean;
  satellites: boolean;
  firms: boolean;
  adsb: boolean;
  quakes: boolean;
  ais: boolean;
  launches: boolean;
  acled: boolean;
  newsWire: boolean;
  aois: boolean;
  rangeRings: boolean;
  milHud: boolean;
  xOsint: boolean;
  osintInfra: boolean;
  webcams: boolean;
};

export type LayerChip = {
  status: LayerSourceState | string;
  count: number;
};

function SourceChip({
  label,
  chip,
}: {
  label: string;
  chip?: LayerChip;
}) {
  if (!chip) return null;
  const tone =
    chip.status === "LIVE"
      ? "text-[var(--ok)] border-[var(--ok)]/50"
      : chip.status === "STALE"
        ? "text-[var(--high)] border-[var(--high)]/50"
        : chip.status === "KEY_REQUIRED"
          ? "text-[var(--text-faint)] border-[var(--border)]"
          : "text-[var(--critical)] border-[var(--critical)]/50";
  return (
    <span
      className={`font-mono text-[9px] uppercase tracking-wide px-1 py-0.5 rounded border ${tone}`}
      title={`${label} ${chip.status} · ${chip.count}`}
    >
      {chip.status}
      {chip.status === "LIVE" || chip.status === "STALE"
        ? ` · ${chip.count}`
        : ""}
    </span>
  );
}

function chipFor(
  key: LayerToggleKey,
  chips: {
    firmsChip?: LayerChip;
    satChip?: LayerChip;
    adsbChip?: LayerChip;
    quakeChip?: LayerChip;
    aisChip?: LayerChip;
    launchChip?: LayerChip;
    acledChip?: LayerChip;
  },
) {
  if (key === "firms") return <SourceChip label="FIRMS" chip={chips.firmsChip} />;
  if (key === "satellites") return <SourceChip label="Sats" chip={chips.satChip} />;
  if (key === "adsb") return <SourceChip label="ADS-B" chip={chips.adsbChip} />;
  if (key === "ais") return <SourceChip label="AIS" chip={chips.aisChip} />;
  if (key === "quakes") return <SourceChip label="USGS" chip={chips.quakeChip} />;
  if (key === "launches") return <SourceChip label="LL2" chip={chips.launchChip} />;
  if (key === "acled") return <SourceChip label="ACLED" chip={chips.acledChip} />;
  return null;
}

export function ShowOverlayControls({
  value,
  onChange,
  firmsChip,
  satChip,
  adsbChip,
  quakeChip,
  aisChip,
  launchChip,
  acledChip,
}: {
  value: OverlayToggles;
  onChange: (next: OverlayToggles) => void;
  firmsChip?: LayerChip;
  satChip?: LayerChip;
  adsbChip?: LayerChip;
  quakeChip?: LayerChip;
  aisChip?: LayerChip;
  launchChip?: LayerChip;
  acledChip?: LayerChip;
}) {
  const chips = {
    firmsChip,
    satChip,
    adsbChip,
    quakeChip,
    aisChip,
    launchChip,
    acledChip,
  };

  return (
    <div
      className="gsm-layer-bar"
      role="group"
      aria-label="Military overlay layers"
    >
      <span className="gsm-layer-bar-title">Layers</span>
      {LAYER_GROUPS.map((group) => (
        <div
          key={group.id}
          className="gsm-layer-group"
          role="group"
          aria-label={`${group.label} layers`}
        >
          <span className="gsm-layer-group-label">{group.label}</span>
          {group.keys.map((key) => (
            <label
              key={key}
              className="gsm-layer-chip"
            >
              <input
                type="checkbox"
                checked={value[key]}
                onChange={(e) =>
                  onChange({ ...value, [key]: e.target.checked })
                }
                className="accent-[var(--accent-dim)]"
              />
              {LAYER_LABELS[key]}
              {chipFor(key, chips)}
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}
