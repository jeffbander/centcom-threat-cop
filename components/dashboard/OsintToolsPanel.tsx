"use client";

import { useEffect, useMemo, useState } from "react";
import { useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  estimateShadow,
  formatUtcHm,
  longitudeOffsetHours,
  utcFromLocalClock,
} from "@/lib/sunPosition";
import {
  fillWaybackTileUrl,
  previewTileGrid,
  WAYBACK_ATTRIBUTION,
  yearlyWaybackReleases,
  type WaybackRelease,
} from "@/lib/wayback";
import { useDashboard } from "./DashboardContext";

function todayUtcParts() {
  const now = new Date();
  return {
    year: now.getUTCFullYear(),
    month: now.getUTCMonth() + 1,
    day: now.getUTCDate(),
  };
}

export function OsintToolsPanel() {
  const {
    selectedContact,
    analysisPlace,
    setAnalysisPlace,
    setShadowOverlay,
    waybackTileUrl,
    setWaybackTileUrl,
    requestMapFocus,
  } = useDashboard();
  const loadCatalog = useAction(api.inspect.waybackCatalog);
  const place = useMemo(() => {
    if (analysisPlace) return analysisPlace;
    if (!selectedContact) return null;
    return {
      latitude: selectedContact.latitude,
      longitude: selectedContact.longitude,
      label: selectedContact.title,
    };
  }, [analysisPlace, selectedContact]);

  const [open, setOpen] = useState(true);
  const [date, setDate] = useState(() => {
    const p = todayUtcParts();
    return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
  });
  const [hour, setHour] = useState(() => new Date().getUTCHours());
  const [objectHeightM, setObjectHeightM] = useState(10);
  const [releases, setReleases] = useState<WaybackRelease[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<
    "idle" | "loading" | "LIVE" | "UNAVAILABLE"
  >("loading");
  const [catalogError, setCatalogError] = useState("");
  const [yearA, setYearA] = useState<number | null>(null);
  const [yearB, setYearB] = useState<number | null>(null);
  const [mapYear, setMapYear] = useState<number | "live">("live");

  useEffect(() => {
    let cancelled = false;
    void loadCatalog({})
      .then((res) => {
        if (cancelled) return;
        setReleases(res.releases);
        setCatalogStatus(res.status);
        setCatalogError(res.errorSummary ?? "");
        const yearly = yearlyWaybackReleases(res.releases);
        if (yearly.length) {
          setYearA(yearly[Math.max(0, yearly.length - 2)]?.year ?? yearly[0].year);
          setYearB(yearly[yearly.length - 1].year);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setCatalogStatus("UNAVAILABLE");
        setCatalogError("Wayback catalog request failed");
      });
    return () => {
      cancelled = true;
    };
  }, [loadCatalog]);

  const yearly = useMemo(() => yearlyWaybackReleases(releases), [releases]);
  const offsetHours = place ? longitudeOffsetHours(place.longitude) : 0;
  const when = useMemo(() => {
    const [y, m, d] = date.split("-").map(Number);
    if (!y || !m || !d) return new Date();
    return utcFromLocalClock({
      year: y,
      month: m,
      day: d,
      hour,
      offsetHours,
    });
  }, [date, hour, offsetHours]);

  const shadow = useMemo(() => {
    if (!place) return null;
    return estimateShadow(when, place.latitude, place.longitude);
  }, [place, when]);

  useEffect(() => {
    if (!place || !shadow) {
      setShadowOverlay(null);
      return;
    }
    const heightKm = Math.max(0.001, objectHeightM / 1000);
    const lengthKm = shadow.shadowLengthRatio
      ? Math.min(2.5, shadow.shadowLengthRatio * heightKm)
      : 0.4;
    setShadowOverlay({
      latitude: place.latitude,
      longitude: place.longitude,
      sunAzimuthDeg: shadow.sun.azimuthDeg,
      shadowAzimuthDeg: shadow.shadowAzimuthDeg,
      shadowLengthKm: Math.max(0.15, lengthKm),
      daylight: shadow.daylight,
    });
  }, [
    place,
    shadow,
    objectHeightM,
    setShadowOverlay,
  ]);

  useEffect(() => {
    if (mapYear === "live") {
      setWaybackTileUrl(null);
      return;
    }
    const rel = yearly.find((r) => r.year === mapYear);
    setWaybackTileUrl(rel?.tileUrl ?? null);
  }, [mapYear, yearly, setWaybackTileUrl]);

  const releaseA = yearly.find((r) => r.year === yearA) ?? null;
  const releaseB = yearly.find((r) => r.year === yearB) ?? null;

  return (
    <div className="gsm-osint-tools" aria-label="OSINT sun and imagery tools">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono uppercase tracking-[0.14em] text-[10px] text-[var(--accent)]">
          OSINT tools
        </p>
        <button
          type="button"
          className="text-[10px] font-mono uppercase text-[var(--text-muted)] hover:underline"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Hide" : "Show"}
        </button>
      </div>
      {open ? (
        <div className="mt-1.5 space-y-2">
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded border border-[var(--border)] text-[var(--accent)] hover:bg-[var(--bg-hover)]"
              onClick={() => {
                setAnalysisPlace({
                  latitude: 35.6595,
                  longitude: 139.7005,
                  label: "Shibuya, Tokyo",
                });
                requestMapFocus(35.6595, 139.7005, 12);
              }}
            >
              Tokyo / Shibuya
            </button>
            {place ? (
              <button
                type="button"
                className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                onClick={() => requestMapFocus(place.latitude, place.longitude, 10)}
              >
                Slew place
              </button>
            ) : null}
          </div>
          <p className="text-[10px] text-[var(--text-faint)]">
            Click the map to set a place. Aircraft, ships, and public cameras
            share this live picture.
          </p>
          {!place ? (
            <p className="text-[11px] text-[var(--text-muted)]">
              No place selected. Click the map, a contact, or Tokyo / Shibuya.
            </p>
          ) : (
            <>
              <p className="text-[11px] text-[var(--text)] truncate">
                {place.label} · {place.latitude.toFixed(3)}°,{" "}
                {place.longitude.toFixed(3)}°
              </p>
              <div>
                <p className="text-[9px] font-mono uppercase tracking-wide text-[var(--text-faint)]">
                  Sun / shadow time
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="bg-[var(--bg)] border border-[var(--border)] rounded px-1 py-0.5 text-[11px]"
                  />
                  <label className="text-[10px] font-mono text-[var(--text-muted)]">
                    Local hour {String(hour).padStart(2, "0")}:00
                    <input
                      type="range"
                      min={0}
                      max={23}
                      value={hour}
                      onChange={(e) => setHour(Number(e.target.value))}
                      className="block w-36 accent-[var(--accent-dim)]"
                    />
                  </label>
                  <label className="text-[10px] font-mono text-[var(--text-muted)]">
                    Object {objectHeightM} m
                    <input
                      type="range"
                      min={2}
                      max={80}
                      value={objectHeightM}
                      onChange={(e) => setObjectHeightM(Number(e.target.value))}
                      className="block w-24 accent-[var(--accent-dim)]"
                    />
                  </label>
                </div>
                {shadow ? (
                  <p className="mt-1 text-[11px] text-[var(--text)]">
                    {shadow.daylight
                      ? `Sun ${shadow.sun.azimuthDeg.toFixed(0)}° · elev ${shadow.sun.elevationDeg.toFixed(1)}° · shadow ${shadow.shadowAzimuthDeg?.toFixed(0)}° · ${((shadow.shadowLengthRatio ?? 0) * objectHeightM).toFixed(1)} m`
                      : "Sun below horizon — no usable shadow."}{" "}
                    <span className="text-[var(--text-faint)]">
                      {formatUtcHm(when)} · UTC{offsetHours >= 0 ? "+" : ""}
                      {offsetHours} approx. Estimate only, not a forensic clock.
                    </span>
                  </p>
                ) : null}
              </div>
            </>
          )}

          <div>
            <p className="text-[9px] font-mono uppercase tracking-wide text-[var(--text-faint)]">
              Satellite imagery by year
            </p>
            {catalogStatus === "loading" || catalogStatus === "idle" ? (
              <p className="text-[11px] text-[var(--text-muted)]">
                Loading Esri World Imagery Wayback catalog…
              </p>
            ) : null}
            {catalogStatus === "UNAVAILABLE" ? (
              <p className="text-[11px] text-[var(--critical)]">
                Wayback catalog unavailable
                {catalogError ? ` — ${catalogError}` : ""}. Live Esri imagery
                stays on the map.
              </p>
            ) : null}
            {catalogStatus === "LIVE" && yearly.length === 0 ? (
              <p className="text-[11px] text-[var(--text-muted)]">
                No Wayback yearly releases parsed.
              </p>
            ) : null}
            {catalogStatus === "LIVE" && yearly.length > 0 ? (
              <div className="mt-1 space-y-1.5">
                <label className="block text-[10px] font-mono text-[var(--text-muted)]">
                  Map year
                  <select
                    className="ml-1 bg-[var(--bg)] border border-[var(--border)] rounded px-1 py-0.5 text-[11px]"
                    value={mapYear === "live" ? "live" : String(mapYear)}
                    onChange={(e) =>
                      setMapYear(
                        e.target.value === "live"
                          ? "live"
                          : Number(e.target.value),
                      )
                    }
                  >
                    <option value="live">Live World Imagery</option>
                    {yearly.map((r) => (
                      <option key={r.releaseNum} value={r.year}>
                        {r.year} · {r.releaseDateLabel}
                      </option>
                    ))}
                  </select>
                </label>
                {place ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    <YearPreview
                      key={`a-${releaseA?.releaseNum ?? "none"}-${place.latitude}-${place.longitude}`}
                      label="Year A"
                      year={yearA}
                      years={yearly}
                      onYear={setYearA}
                      release={releaseA}
                      latitude={place.latitude}
                      longitude={place.longitude}
                    />
                    <YearPreview
                      key={`b-${releaseB?.releaseNum ?? "none"}-${place.latitude}-${place.longitude}`}
                      label="Year B"
                      year={yearB}
                      years={yearly}
                      onYear={setYearB}
                      release={releaseB}
                      latitude={place.latitude}
                      longitude={place.longitude}
                    />
                  </div>
                ) : (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Select a place to compare yearly imagery.
                  </p>
                )}
                <p className="text-[10px] text-[var(--text-faint)]">
                  {WAYBACK_ATTRIBUTION}
                  {waybackTileUrl ? " · map showing selected Wayback year" : ""}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function YearPreview({
  label,
  year,
  years,
  onYear,
  release,
  latitude,
  longitude,
}: {
  label: string;
  year: number | null;
  years: WaybackRelease[];
  onYear: (year: number) => void;
  release: WaybackRelease | null;
  latitude: number;
  longitude: number;
}) {
  const tiles = previewTileGrid(latitude, longitude, 13, 1);
  const [failed, setFailed] = useState(false);

  return (
    <div className="border border-[var(--border)] rounded p-1 bg-[#0a1018]">
      <label className="flex items-center justify-between gap-1 text-[10px] font-mono text-[var(--text-muted)]">
        {label}
        <select
          className="bg-[var(--bg)] border border-[var(--border)] rounded px-1 py-0.5"
          value={year ?? ""}
          onChange={(e) => onYear(Number(e.target.value))}
        >
          {years.map((r) => (
            <option key={r.releaseNum} value={r.year}>
              {r.year}
            </option>
          ))}
        </select>
      </label>
      {!release ? (
        <p className="text-[10px] text-[var(--text-muted)] mt-1">No release</p>
      ) : failed ? (
        <p className="text-[10px] text-[var(--critical)] mt-1">
          Tiles failed for {release.releaseDateLabel}
        </p>
      ) : (
        <div
          className="mt-1 grid grid-cols-3 gap-px bg-black"
          title={release.itemTitle}
        >
          {tiles.map((tile) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${release.releaseNum}-${tile.z}-${tile.x}-${tile.y}`}
              src={fillWaybackTileUrl(release.tileUrl, tile)}
              alt=""
              className="w-full aspect-square object-cover"
              onError={() => setFailed(true)}
            />
          ))}
        </div>
      )}
      {release ? (
        <p className="mt-0.5 text-[9px] font-mono text-[var(--text-faint)]">
          {release.releaseDateLabel}
        </p>
      ) : null}
    </div>
  );
}
