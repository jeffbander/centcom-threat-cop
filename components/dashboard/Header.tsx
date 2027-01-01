"use client";

import { UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { formatZuluDtg } from "@/lib/coords";
import { useDashboard } from "./DashboardContext";
import { AlarmControls } from "./AlarmControls";
import { FeatureErrorBoundary } from "./FeatureErrorBoundary";
import { trackProductEvent } from "@/lib/analytics";

export function Header() {
  const { filters, setFilters, setSettingsOpen, setPaletteOpen } = useDashboard();
  const freshness = useQuery(api.ingestion.freshness);
  const requestRefresh = useMutation(api.ingestion.requestRefresh);
  const requestLayerRefresh = useMutation(api.layers.requestRefresh);
  const track = useMutation(api.analytics.track);
  const [clock, setClock] = useState(() => formatZuluDtg());
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setClock(formatZuluDtg()), 1000);
    return () => clearInterval(id);
  }, []);

  const onRefresh = async () => {
    setRefreshError(null);
    setRefreshing(true);
    try {
      await requestRefresh({});
      try {
        await requestLayerRefresh({ layer: "all" });
      } catch {
        /* layer rate-limit is independent */
      }
      trackProductEvent({ name: "refresh_requested" });
      void track({ name: "refresh_requested" });
    } catch (e) {
      setRefreshError(e instanceof Error ? e.message : "Refresh failed");
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <header className="gsm-cop-header">
      <div className="gsm-header-row">
        <div
          className="gsm-header-cluster gsm-header-identity"
          data-cluster="identity"
        >
          <span
            className="w-2 h-2 rounded-full bg-[var(--accent)] shrink-0"
            aria-hidden
          />
          <Link
            href="/"
            className="font-semibold tracking-tight text-[var(--text)] truncate"
          >
            CENTCOM · Threat COP
          </Link>
          <time
            dateTime={new Date().toISOString()}
            aria-live="polite"
            className="text-[var(--accent)] font-mono text-xs"
            title="Zulu / UTC"
          >
            <span className="text-[var(--text-faint)] mr-1">ZULU</span>
            {clock}
          </time>
          <span className="hidden lg:inline text-xs font-mono text-[var(--text-faint)]">
            LINK UP · AUTH VALID
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-xs font-mono ${
              freshness?.isStale
                ? "border-[var(--high)] text-[var(--high)]"
                : "border-[var(--border)] text-[var(--text-muted)]"
            }`}
            title="Data freshness"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                freshness?.isStale ? "bg-[var(--high)]" : "bg-[var(--ok)]"
              }`}
              aria-hidden
            />
            {freshness === undefined
              ? "Loading…"
              : freshness?.isStale
                ? "Stale data"
                : "Data current"}
          </span>
          {freshness?.liveOpenSourceActive && (
            <span
              className="px-2 py-0.5 rounded border border-[var(--ok)] text-[var(--ok)] font-semibold text-xs font-mono"
              role="status"
              title={(freshness.providers ?? [])
                .filter((provider) => provider !== "synthetic")
                .join(", ")}
            >
              LIVE OPEN-SOURCE
            </span>
          )}
        </div>

        <div className="gsm-header-search">
          <label className="sr-only" htmlFor="global-search">
            Search events
          </label>
          <input
            id="global-search"
            type="search"
            placeholder="Search headlines…"
            value={filters.search}
            onChange={(e) => setFilters({ search: e.target.value })}
            className="w-full px-3 py-1.5 text-sm rounded-[var(--radius)] bg-[var(--bg)] border border-[var(--border)] text-[var(--text)] placeholder:text-[var(--text-faint)]"
          />
        </div>
      </div>

      <div className="gsm-header-row gsm-header-actions">
        <FeatureErrorBoundary name="Alarm controls">
          <AlarmControls />
        </FeatureErrorBoundary>

        <nav
          className="gsm-header-cluster"
          data-cluster="view"
          aria-label="Primary"
        >
          <span className="gsm-header-cluster-label">View</span>
          <Link
            href="/bookmarks"
            className="px-2 py-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)]"
          >
            Bookmarks
          </Link>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="px-2 py-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)]"
            title="Command palette (Ctrl+K)"
          >
            Commands
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="px-2 py-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)]"
          >
            Settings
          </button>
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={refreshing}
            className="px-2.5 py-1 rounded-[var(--radius)] border border-[var(--border-strong)] text-[var(--text)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
          <UserButton afterSignOutUrl="/" />
        </nav>
      </div>
      {refreshError && (
        <p className="w-full text-xs text-[var(--critical)]" role="alert">
          {refreshError}
        </p>
      )}
    </header>
  );
}
