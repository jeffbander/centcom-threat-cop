"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Category, PreferredView, Severity, TimeWindow } from "@/lib/constants";
import type { Id } from "@/convex/_generated/dataModel";

export type SelectedContact = {
  kind:
    | "firms"
    | "satellite"
    | "adsb"
    | "quake"
    | "ais"
    | "launch"
    | "acled"
    | "webcam";
  id: string;
  latitude: number;
  longitude: number;
  title: string;
  subtitle: string;
  details: Array<{ label: string; value: string }>;
  provenance: string;
  /** Per-contact narrative. FIRMS uses this instead of generic articles. */
  assessment?: string;
};

export type FilterState = {
  categories: Category[];
  severities: Severity[];
  regions: string[];
  timeWindow: TimeWindow;
  bookmarkedOnly: boolean;
  search: string;
};

export type DashboardContextValue = {
  filters: FilterState;
  setFilters: (patch: Partial<FilterState>) => void;
  resetFilters: () => void;
  selectedEventId: Id<"events"> | null;
  setSelectedEventId: (id: Id<"events"> | null) => void;
  selectedContact: SelectedContact | null;
  setSelectedContact: (contact: SelectedContact | null) => void;
  mapFocus: { latitude: number; longitude: number; zoom: number; nonce: number } | null;
  requestMapFocus: (latitude: number, longitude: number, zoom: number) => void;
  preferredView: PreferredView;
  setPreferredView: (v: PreferredView) => void;
  detailOpen: boolean;
  setDetailOpen: (open: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  contactTrack: {
    contactId: string;
    points: Array<{ t: number; latitude: number; longitude: number }>;
  } | null;
  setContactTrack: (
    track: {
      contactId: string;
      points: Array<{ t: number; latitude: number; longitude: number }>;
    } | null,
  ) => void;
  analysisPlace: {
    latitude: number;
    longitude: number;
    label: string;
  } | null;
  setAnalysisPlace: (
    place: { latitude: number; longitude: number; label: string } | null,
  ) => void;
  shadowOverlay: {
    latitude: number;
    longitude: number;
    sunAzimuthDeg: number;
    shadowAzimuthDeg: number | null;
    shadowLengthKm: number;
    daylight: boolean;
  } | null;
  setShadowOverlay: (
    overlay: {
      latitude: number;
      longitude: number;
      sunAzimuthDeg: number;
      shadowAzimuthDeg: number | null;
      shadowLengthKm: number;
      daylight: boolean;
    } | null,
  ) => void;
  waybackTileUrl: string | null;
  setWaybackTileUrl: (url: string | null) => void;
};

const DEFAULT_FILTERS: FilterState = {
  categories: [],
  severities: [],
  regions: [],
  timeWindow: "7d",
  bookmarkedOnly: false,
  search: "",
};

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function DashboardProvider({
  children,
  initial,
}: {
  children: ReactNode;
  initial?: Partial<FilterState> & { preferredView?: PreferredView };
}) {
  const [filters, setFiltersState] = useState<FilterState>({
    ...DEFAULT_FILTERS,
    ...initial,
  });
  const [selectedEventId, setSelectedEventId] = useState<Id<"events"> | null>(
    null,
  );
  const [selectedContact, setSelectedContact] =
    useState<SelectedContact | null>(null);
  const [preferredView, setPreferredView] = useState<PreferredView>(
    initial?.preferredView ?? "split",
  );
  const [detailOpen, setDetailOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [contactTrack, setContactTrack] = useState<{
    contactId: string;
    points: Array<{ t: number; latitude: number; longitude: number }>;
  } | null>(null);
  const [mapFocus, setMapFocus] = useState<{
    latitude: number;
    longitude: number;
    zoom: number;
    nonce: number;
  } | null>(null);
  const [analysisPlace, setAnalysisPlace] = useState<{
    latitude: number;
    longitude: number;
    label: string;
  } | null>(null);
  const [shadowOverlay, setShadowOverlay] = useState<{
    latitude: number;
    longitude: number;
    sunAzimuthDeg: number;
    shadowAzimuthDeg: number | null;
    shadowLengthKm: number;
    daylight: boolean;
  } | null>(null);
  const [waybackTileUrl, setWaybackTileUrl] = useState<string | null>(null);

  const setFilters = useCallback((patch: Partial<FilterState>) => {
    setFiltersState((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetFilters = useCallback(() => {
    setFiltersState(DEFAULT_FILTERS);
  }, []);

  const value = useMemo(
    () => ({
      filters,
      setFilters,
      resetFilters,
      selectedEventId,
      setSelectedEventId: (id: Id<"events"> | null) => {
        setSelectedEventId(id);
        if (id) setSelectedContact(null);
        setDetailOpen(!!id);
      },
      selectedContact,
      setSelectedContact: (contact: SelectedContact | null) => {
        setSelectedContact(contact);
        if (contact) {
          setSelectedEventId(null);
          setDetailOpen(false);
          setAnalysisPlace({
            latitude: contact.latitude,
            longitude: contact.longitude,
            label: contact.title,
          });
        } else {
          setContactTrack(null);
        }
      },
      mapFocus,
      requestMapFocus: (latitude: number, longitude: number, zoom: number) => {
        setMapFocus({ latitude, longitude, zoom, nonce: Date.now() });
      },
      preferredView,
      setPreferredView,
      detailOpen,
      setDetailOpen,
      settingsOpen,
      setSettingsOpen,
      paletteOpen,
      setPaletteOpen,
      contactTrack,
      setContactTrack,
      analysisPlace,
      setAnalysisPlace,
      shadowOverlay,
      setShadowOverlay,
      waybackTileUrl,
      setWaybackTileUrl,
    }),
    [
      filters,
      setFilters,
      resetFilters,
      selectedEventId,
      selectedContact,
      mapFocus,
      preferredView,
      detailOpen,
      settingsOpen,
      paletteOpen,
      contactTrack,
      analysisPlace,
      shadowOverlay,
      waybackTileUrl,
    ],
  );

  return (
    <DashboardContext.Provider value={value}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error("useDashboard must be used within DashboardProvider");
  return ctx;
}
