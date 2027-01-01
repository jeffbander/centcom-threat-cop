"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useSafeQuery } from "@/lib/useSafeQuery";
import {
  createLocalWatchBox,
  loadLocalWatchBoxes,
  removeLocalWatchBox,
  saveLocalWatchBoxes,
  setLocalWatchBoxEnabled,
  type LocalWatchBox,
} from "@/lib/localWatchBoxes";
import {
  CATEGORY_LABELS,
  SEVERITY_LABELS,
  type Category,
  type Severity,
} from "@/lib/constants";
import { useDashboard } from "./DashboardContext";
import { formatRelativeTime } from "@/lib/format";
import { trackProductEvent } from "@/lib/analytics";
import type { MapEvent } from "./LeafletMapCanvas";
import type { FirmsDetection } from "@/convex/lib/firms";
import type { AdsbContact } from "@/convex/lib/adsb";
import type { QuakeContact } from "@/convex/lib/quakes";
import type { AisContact } from "@/convex/lib/ais";
import type { LaunchContact } from "@/convex/lib/launches";
import type { AcledContact } from "@/convex/lib/acled";
import { firmsUkraineDelta } from "@/lib/firmsDelta";
import type { SelectedContact } from "./DashboardContext";
import { buildNearbyRoster } from "@/lib/nearby";
import { NearbyRoster } from "./NearbyRoster";
import {
  geodeticFromSatRecord,
  groundTrack,
  satelliteContactId,
  type OmmRecord,
} from "@/lib/sgp4";
import type { LiveSatellite } from "./LeafletMapCanvas";
import { TrackBoard } from "./TrackBoard";
import { OsintToolsPanel } from "./OsintToolsPanel";
import { loadViewportPublicCameras } from "@/lib/publicCameraLoad";
import type { MapPublicCam } from "@/lib/publicCameras";
import { allCuratedWebcams } from "@/convex/lib/publicWebcams";
import {
  attachCamerasToMinute,
  buildTimedItems,
  centroidOf,
  clampPlayhead,
  contactsAtPlayhead,
  filterByMoment,
  minuteStart,
  uniqueMinuteMarks,
  type OpsItem,
  type StoredTrack,
} from "@/lib/opsTimeline";
import {
  defaultWatchBoxName,
  detectWatchEntries,
  hitsInsideBox,
  type WatchHit,
} from "@/lib/watchBoxes";
import { OpsTimelineBar } from "./OpsTimelineBar";
import { FeatureErrorBoundary } from "./FeatureErrorBoundary";
import { useOptionalAlarm } from "./AlarmContext";
import {
  collectLaunchAlarms,
  emptyLaunchAlarmMemory,
  takeUnannouncedWatchAlerts,
} from "@/lib/liveAlarms";
import {
  WatchBoxPanel,
  type WatchAlert,
  type WatchBoxRow,
} from "./WatchBoxPanel";

const LeafletMapCanvas = dynamic(() => import("./LeafletMapCanvas"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[320px] items-center justify-center bg-[#0e1520] text-sm text-[var(--text-muted)]">
      Loading map tiles…
    </div>
  ),
});

const GlobeCanvas = dynamic(() => import("./GlobeCanvas"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[320px] items-center justify-center bg-[#05080d] text-sm text-[var(--text-muted)]">
      Loading globe…
    </div>
  ),
});

type EventRow = MapEvent & {
  summary: string;
};

function hashContactId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return h;
}

export function EventMap({
  showSatellites = true,
  showAois = true,
  showOsintInfra = true,
  showFirms = true,
  showAdsb = true,
  showQuakes = true,
  showAis = true,
  showLaunches = true,
  showAcled = true,
  showWebcams = true,
}: {
  showSatellites?: boolean;
  showAois?: boolean;
  showOsintInfra?: boolean;
  showFirms?: boolean;
  showAdsb?: boolean;
  showQuakes?: boolean;
  showAis?: boolean;
  showLaunches?: boolean;
  showAcled?: boolean;
  showWebcams?: boolean;
}) {
  const {
    filters,
    selectedEventId,
    setSelectedEventId,
    selectedContact,
    setSelectedContact,
    preferredView,
    mapFocus,
    contactTrack,
    setAnalysisPlace,
    shadowOverlay,
    waybackTileUrl,
    requestMapFocus,
  } = useDashboard();
  const alarm = useOptionalAlarm();
  const previewOverlay = alarm?.previewOverlay ?? null;
  const raiseLiveAlarm = alarm?.raiseLiveAlarm;
  const events = useQuery(api.events.list, {
    categories: filters.categories,
    severities: filters.severities,
    regions: filters.regions,
    timeWindow: filters.timeWindow,
    bookmarkedOnly: filters.bookmarkedOnly,
    search: filters.search || undefined,
  });
  const track = useMutation(api.analytics.track);
  const createWatchBox = useMutation(api.watchBoxes.create);
  const setWatchEnabled = useMutation(api.watchBoxes.setEnabled);
  const removeWatchBox = useMutation(api.watchBoxes.remove);
  const [webcamContacts, setWebcamContacts] = useState<MapPublicCam[]>(() =>
    allCuratedWebcams(),
  );
  const [webcamNote, setWebcamNote] = useState(
    "Curated public cameras. Zoom in to load OpenStreetMap public webcams.",
  );
  const [webcamError, setWebcamError] = useState("");
  const viewportTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cameraAbort = useRef<AbortController | null>(null);
  const cameraRequest = useRef(0);
  const latestViewport = useRef<{
    south: number;
    west: number;
    north: number;
    east: number;
    zoom: number;
  } | null>(null);
  const onViewport = useCallback(
    (view: {
      south: number;
      west: number;
      north: number;
      east: number;
      zoom: number;
    }) => {
      if (!showWebcams) return;
      latestViewport.current = view;
      if (viewportTimer.current) clearTimeout(viewportTimer.current);
      viewportTimer.current = setTimeout(() => {
        const requestView = latestViewport.current ?? view;
        cameraAbort.current?.abort();
        const ac = new AbortController();
        cameraAbort.current = ac;
        const requestId = ++cameraRequest.current;
        void loadViewportPublicCameras(requestView, fetch, ac.signal)
          .then((res) => {
            if (requestId !== cameraRequest.current || res.aborted) return;
            setWebcamContacts(res.cameras);
            setWebcamNote(res.note);
            setWebcamError(res.errorSummary ?? "");
          })
          .catch(() => {
            if (requestId !== cameraRequest.current) return;
            setWebcamError("Public camera lookup failed");
          });
      }, 450);
    },
    [showWebcams],
  );
  const onPlaceClick = useCallback(
    (latitude: number, longitude: number) => {
      setAnalysisPlace({
        latitude,
        longitude,
        label: "Map place",
      });
    },
    [setAnalysisPlace],
  );
  const [showList, setShowList] = useState(false);
  const [mapSurface, setMapSurface] = useState<"map" | "globe">("map");
  const [tracksDockOpen, setTracksDockOpen] = useState(true);
  const [watchDockOpen, setWatchDockOpen] = useState(true);
  const [satNow, setSatNow] = useState(() => Date.now());
  const [snapNow, setSnapNow] = useState(() => Date.now());
  const [timelineLive, setTimelineLive] = useState(true);
  const [playhead, setPlayhead] = useState(() => minuteStart(Date.now()));
  const [replaying, setReplaying] = useState(false);
  const [drawingWatchBox, setDrawingWatchBox] = useState(false);
  const [watchAlerts, setWatchAlerts] = useState<WatchAlert[]>([]);
  const occupancyRef = useRef<Set<string>>(new Set());
  const primedBoxesRef = useRef<Set<string>>(new Set());
  const launchAlarmMemoryRef = useRef(emptyLaunchAlarmMemory());
  const announcedWatchAlarmIdsRef = useRef<Set<string>>(new Set());
  const cursorReadout = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = setInterval(() => setSnapNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.innerWidth < 1100) {
      setTracksDockOpen(false);
      setWatchDockOpen(false);
    }
  }, []);
  useEffect(() => {
    return () => {
      if (viewportTimer.current) clearTimeout(viewportTimer.current);
      cameraAbort.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!showSatellites) return;
    const id = setInterval(() => setSatNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [showSatellites]);

  const firmsSnap = useQuery(api.layers.getSnapshot, {
    layer: "firms",
    now: snapNow,
  });
  const satSnap = useQuery(api.layers.getSnapshot, {
    layer: "satellites",
    now: snapNow,
  });
  const adsbSnap = useQuery(api.layers.getSnapshot, {
    layer: "adsb",
    now: snapNow,
  });
  const quakeSnap = useQuery(api.layers.getSnapshot, {
    layer: "quakes",
    now: snapNow,
  });
  const aisSnap = useQuery(api.layers.getSnapshot, {
    layer: "ais",
    now: snapNow,
  });
  const launchSnap = useQuery(api.layers.getSnapshot, {
    layer: "launches",
    now: snapNow,
  });
  const acledSnap = useQuery(api.layers.getSnapshot, {
    layer: "acled",
    now: snapNow,
  });
  const storedTracksQuery = useSafeQuery(
    api.tracks.listRecent,
    { now: snapNow },
    [],
  );
  const watchBoxQuery = useSafeQuery(api.watchBoxes.list, {}, []);
  const xPostsQuery = useSafeQuery(api.xFeed.listPosts, { limit: 40 }, []);
  const storedTracks = storedTracksQuery.data;
  const watchBoxRows = watchBoxQuery.unavailable
    ? undefined
    : watchBoxQuery.data;
  const xPosts = xPostsQuery.data;
  const [localBoxes, setLocalBoxes] = useState<LocalWatchBox[]>([]);
  useEffect(() => {
    setLocalBoxes(loadLocalWatchBoxes(window.localStorage));
  }, []);

  const firmsDetections = useMemo((): FirmsDetection[] => {
    const recs = firmsSnap?.records;
    if (!Array.isArray(recs)) return [];
    return recs.filter((r): r is FirmsDetection => {
      if (!r || typeof r !== "object") return false;
      const d = r as FirmsDetection;
      return (
        typeof d.id === "string" &&
        Number.isFinite(d.latitude) &&
        Number.isFinite(d.longitude)
      );
    });
  }, [firmsSnap]);

  const liveSatellites = useMemo((): LiveSatellite[] => {
    const recs = satSnap?.records;
    if (!Array.isArray(recs)) return [];
    const trackEpoch = Math.floor(satNow / 15_000) * 15_000;
    const out: LiveSatellite[] = [];
    for (const raw of recs) {
      if (!raw || typeof raw !== "object") continue;
      const omm = raw as OmmRecord;
      const geo = geodeticFromSatRecord(omm, satNow);
      if (!geo) continue;
      out.push({
        id: satelliteContactId(omm),
        name: omm.OBJECT_NAME,
        norad: String(omm.NORAD_CAT_ID),
        latitude: geo.latitude,
        longitude: geo.longitude,
        altitudeKm: geo.altitudeKm,
        track: groundTrack(omm, trackEpoch, 90, 90),
      });
    }
    return out;
  }, [satSnap, satNow]);

  const adsbContacts = useMemo((): AdsbContact[] => {
    const recs = adsbSnap?.records;
    if (!Array.isArray(recs)) return [];
    return recs.filter((r): r is AdsbContact => {
      if (!r || typeof r !== "object") return false;
      const a = r as AdsbContact;
      return typeof a.id === "string" && Number.isFinite(a.latitude);
    });
  }, [adsbSnap]);

  const quakeContacts = useMemo((): QuakeContact[] => {
    const recs = quakeSnap?.records;
    if (!Array.isArray(recs)) return [];
    return recs.filter((r): r is QuakeContact => {
      if (!r || typeof r !== "object") return false;
      const q = r as QuakeContact;
      return typeof q.id === "string" && Number.isFinite(q.latitude);
    });
  }, [quakeSnap]);

  const aisContacts = useMemo((): AisContact[] => {
    const recs = aisSnap?.records;
    if (!Array.isArray(recs)) return [];
    return recs.filter((r): r is AisContact => {
      if (!r || typeof r !== "object") return false;
      const a = r as AisContact;
      return typeof a.id === "string" && Number.isFinite(a.latitude);
    });
  }, [aisSnap]);

  const launchContacts = useMemo((): LaunchContact[] => {
    const recs = launchSnap?.records;
    if (!Array.isArray(recs)) return [];
    return recs.filter((r): r is LaunchContact => {
      if (!r || typeof r !== "object") return false;
      const a = r as LaunchContact;
      return typeof a.id === "string" && Number.isFinite(a.latitude);
    });
  }, [launchSnap]);

  const acledContacts = useMemo((): AcledContact[] => {
    const recs = acledSnap?.records;
    if (!Array.isArray(recs)) return [];
    return recs.filter((r): r is AcledContact => {
      if (!r || typeof r !== "object") return false;
      const a = r as AcledContact;
      return typeof a.id === "string" && Number.isFinite(a.latitude);
    });
  }, [acledSnap]);

  const uaFirmsDelta = useMemo(
    () => firmsUkraineDelta(firmsDetections, satNow),
    [firmsDetections, satNow],
  );
  const firmsHighlightIds = useMemo(
    () => new Set(uaFirmsDelta.last24.map((d) => d.id)),
    [uaFirmsDelta],
  );

  const rosterContacts = useMemo((): SelectedContact[] => {
    const out: SelectedContact[] = [];
    for (const a of adsbContacts) {
      out.push({
        kind: "adsb",
        id: a.id,
        latitude: a.latitude,
        longitude: a.longitude,
        title: a.callsign,
        subtitle: a.typeCode,
        details: [],
        provenance: adsbSnap?.provenance ?? "",
      });
    }
    for (const a of aisContacts) {
      out.push({
        kind: "ais",
        id: a.id,
        latitude: a.latitude,
        longitude: a.longitude,
        title: a.name,
        subtitle: a.shipTypeLabel,
        details: [],
        provenance: aisSnap?.provenance ?? "",
      });
    }
    for (const q of quakeContacts) {
      out.push({
        kind: "quake",
        id: q.id,
        latitude: q.latitude,
        longitude: q.longitude,
        title: q.title,
        subtitle: `M${q.magnitude.toFixed(1)}`,
        details: [],
        provenance: quakeSnap?.provenance ?? "",
      });
    }
    for (const ln of launchContacts) {
      out.push({
        kind: "launch",
        id: ln.id,
        latitude: ln.latitude,
        longitude: ln.longitude,
        title: ln.name,
        subtitle: ln.status,
        details: [],
        provenance: launchSnap?.provenance ?? "",
      });
    }
    for (const a of acledContacts) {
      out.push({
        kind: "acled",
        id: a.id,
        latitude: a.latitude,
        longitude: a.longitude,
        title: `${a.eventType} · ${a.location}`,
        subtitle: a.subEventType,
        details: [],
        provenance: acledSnap?.provenance ?? "",
      });
    }
    return out;
  }, [
    adsbContacts,
    aisContacts,
    quakeContacts,
    launchContacts,
    acledContacts,
    adsbSnap,
    aisSnap,
    quakeSnap,
    launchSnap,
    acledSnap,
  ]);

  const nearbyItems = useMemo(() => {
    const origin = selectedContact
      ? {
          latitude: selectedContact.latitude,
          longitude: selectedContact.longitude,
        }
      : null;
    return buildNearbyRoster(origin, rosterContacts, 250);
  }, [selectedContact, rosterContacts]);

  const rows = (events as EventRow[] | undefined) ?? [];
  const tracks = (storedTracks ?? []) as StoredTrack[];
  const playheadMinute = timelineLive ? minuteStart(snapNow) : playhead;

  const displayedAdsb = useMemo(
    () =>
      contactsAtPlayhead(
        adsbContacts,
        tracks.filter((t) => t.kind === "adsb"),
        playheadMinute,
        timelineLive,
        adsbSnap?.fetchedAt ?? null,
        (track, pos) => ({
          id: track.contactId,
          hex: track.contactId.replace(/^adsb:/, ""),
          callsign: track.contactId,
          registration: "",
          typeCode: "",
          latitude: pos.latitude,
          longitude: pos.longitude,
          altitudeFt: null,
          groundSpeedKt: null,
          trackDeg: null,
          military: false,
        }),
      ),
    [adsbContacts, tracks, playheadMinute, timelineLive, adsbSnap],
  );
  const displayedAis = useMemo(
    () =>
      contactsAtPlayhead(
        aisContacts,
        tracks.filter((t) => t.kind === "ais"),
        playheadMinute,
        timelineLive,
        aisSnap?.fetchedAt ?? null,
        (track, pos) => ({
          id: track.contactId,
          mmsi: track.contactId.replace(/^ais:/, ""),
          name: track.contactId,
          shipType: null,
          shipTypeLabel: "vessel",
          latitude: pos.latitude,
          longitude: pos.longitude,
          sogKt: null,
          cogDeg: null,
          headingDeg: null,
          navStatus: null,
        }),
      ),
    [aisContacts, tracks, playheadMinute, timelineLive, aisSnap],
  );
  const displayedFirms = useMemo(
    () =>
      filterByMoment(
        firmsDetections,
        playheadMinute,
        timelineLive,
        (d) => d.acquiredAt,
      ),
    [firmsDetections, playheadMinute, timelineLive],
  );
  const displayedQuakes = useMemo(
    () =>
      filterByMoment(
        quakeContacts,
        playheadMinute,
        timelineLive,
        (q) => q.occurredAt,
      ),
    [quakeContacts, playheadMinute, timelineLive],
  );
  const displayedNews = useMemo(
    () =>
      filterByMoment(rows, playheadMinute, timelineLive, (e) => e.occurredAt),
    [rows, playheadMinute, timelineLive],
  );
  const displayedAcled = useMemo(
    () =>
      filterByMoment(
        acledContacts,
        playheadMinute,
        timelineLive,
        (a) => a.occurredAt,
      ),
    [acledContacts, playheadMinute, timelineLive],
  );

  const timedItems = useMemo(
    () =>
      buildTimedItems({
        now: snapNow,
        snapshotAt: snapNow,
        adsbSnapshotAt: adsbSnap?.fetchedAt ?? null,
        aisSnapshotAt: aisSnap?.fetchedAt ?? null,
        adsb: adsbContacts,
        ais: aisContacts,
        quakes: quakeContacts,
        firms: firmsDetections,
        news: [
          ...rows.map((e) => ({
            id: String(e._id),
            headline: e.headline,
            latitude: e.latitude,
            longitude: e.longitude,
            occurredAt: e.occurredAt,
          })),
          ...(xPosts ?? [])
            .filter(
              (p) =>
                typeof p.inferredLat === "number" &&
                typeof p.inferredLon === "number",
            )
            .map((p) => ({
              id: p._id,
              headline: `@${p.handle}`,
              latitude: p.inferredLat as number,
              longitude: p.inferredLon as number,
              occurredAt: p.postedAt,
            })),
        ],
        tracks,
      }),
    [
      snapNow,
      adsbSnap,
      aisSnap,
      adsbContacts,
      aisContacts,
      quakeContacts,
      firmsDetections,
      rows,
      xPosts,
      tracks,
    ],
  );
  const timelineItems = useMemo(() => {
    const extra = previewOverlay?.timelineItems;
    if (!extra?.length) return timedItems;
    // Stamp drill items onto the live playhead minute. snapNow can lag by up
    // to 15s, so raw Date.now() samples would miss the current timeline bucket.
    return [
      ...timedItems,
      ...extra.map((item) => ({ ...item, at: playheadMinute })),
    ];
  }, [timedItems, previewOverlay, playheadMinute]);
  const timelineMarks = useMemo(
    () => uniqueMinuteMarks(timelineItems, snapNow),
    [timelineItems, snapNow],
  );
  const momentItems = useMemo(
    () => attachCamerasToMinute(timelineItems, webcamContacts, playheadMinute),
    [timelineItems, webcamContacts, playheadMinute],
  );
  const mapAdsb = useMemo(() => {
    if (!previewOverlay?.tracks.length) return displayedAdsb;
    return [...displayedAdsb, ...previewOverlay.tracks];
  }, [displayedAdsb, previewOverlay]);
  const mapLaunches = useMemo(() => {
    if (!previewOverlay?.launch) return launchContacts;
    return [...launchContacts, previewOverlay.launch];
  }, [launchContacts, previewOverlay]);
  const panelAlerts = useMemo(() => {
    if (!previewOverlay?.alerts.length) return watchAlerts;
    return [...previewOverlay.alerts, ...watchAlerts];
  }, [previewOverlay, watchAlerts]);

  const jumpToMoment = useCallback(
    (minute: number, items: OpsItem[]) => {
      const center = centroidOf(items);
      if (center) requestMapFocus(center.latitude, center.longitude, 5);
      setPlayhead(minute);
    },
    [requestMapFocus],
  );

  useEffect(() => {
    if (!replaying) return;
    const id = setInterval(() => {
      setTimelineLive(false);
      setPlayhead((prev) => {
        const next = clampPlayhead(prev + 60_000, Date.now());
        if (next >= minuteStart(Date.now())) {
          setReplaying(false);
          setTimelineLive(true);
        }
        return next;
      });
    }, 700);
    return () => clearInterval(id);
  }, [replaying]);

  useEffect(() => {
    if (timelineLive) return;
    const center = centroidOf(momentItems);
    if (center) requestMapFocus(center.latitude, center.longitude, 5);
    // Jump when the scrubbed minute changes, not when live ticks refresh items.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playheadMinute, timelineLive]);

  const boxes: WatchBoxRow[] = watchBoxQuery.unavailable
    ? localBoxes
    : ((watchBoxRows ?? []) as WatchBoxRow[]);
  const watchHits = useMemo((): WatchHit[] => {
    const hits: WatchHit[] = [];
    for (const a of adsbContacts) {
      hits.push({
        id: a.id,
        kind: "adsb",
        title: a.callsign,
        latitude: a.latitude,
        longitude: a.longitude,
      });
    }
    for (const a of aisContacts) {
      hits.push({
        id: a.id,
        kind: "ais",
        title: a.name,
        latitude: a.latitude,
        longitude: a.longitude,
      });
    }
    for (const f of firmsDetections) {
      hits.push({
        id: f.id,
        kind: "firms",
        title: `FIRMS ${f.frp.toFixed(0)} MW`,
        latitude: f.latitude,
        longitude: f.longitude,
      });
    }
    for (const q of quakeContacts) {
      hits.push({
        id: q.id,
        kind: "quake",
        title: q.title,
        latitude: q.latitude,
        longitude: q.longitude,
      });
    }
    for (const e of rows) {
      hits.push({
        id: String(e._id),
        kind: "news",
        title: e.headline,
        latitude: e.latitude,
        longitude: e.longitude,
      });
    }
    for (const a of acledContacts) {
      hits.push({
        id: a.id,
        kind: "acled",
        title: `${a.eventType} · ${a.location}`,
        latitude: a.latitude,
        longitude: a.longitude,
      });
    }
    return hits;
  }, [
    adsbContacts,
    aisContacts,
    firmsDetections,
    quakeContacts,
    rows,
    acledContacts,
  ]);

  useEffect(() => {
    if (
      (!watchBoxQuery.unavailable && watchBoxRows === undefined) ||
      adsbSnap === undefined
    ) {
      return;
    }
    const enabled = boxes.filter((b) => b.enabled);
    let next = occupancyRef.current;
    const fresh: WatchAlert[] = [];
    for (const box of enabled) {
      const inside = hitsInsideBox(watchHits, box);
      const primed = primedBoxesRef.current.has(box._id);
      const result = detectWatchEntries(next, box._id, inside, primed);
      next = result.nextInside;
      primedBoxesRef.current.add(box._id);
      for (const hit of result.entered) {
        fresh.push({
          id: `${box._id}:${hit.id}:${Date.now()}`,
          boxName: box.name,
          hit,
          at: Date.now(),
        });
      }
    }
    occupancyRef.current = next;
    if (fresh.length) {
      setWatchAlerts((prev) => [...fresh, ...prev].slice(0, 20));
    }
  }, [watchBoxRows, watchHits, adsbSnap, watchBoxQuery.unavailable, boxes]);

  useEffect(() => {
    const unannounced = takeUnannouncedWatchAlerts(
      watchAlerts,
      announcedWatchAlarmIdsRef.current,
    );
    if (!unannounced.length) return;
    const newest = unannounced[0];
    raiseLiveAlarm?.({
      id: newest.id,
      level: "high",
      title: "HIGH-SEVERITY WATCH-BOX ALERT",
      detail: `${newest.boxName}: ${newest.hit.kind.toUpperCase()} ${newest.hit.title} entered`,
      latitude: newest.hit.latitude,
      longitude: newest.hit.longitude,
    });
  }, [watchAlerts, raiseLiveAlarm]);

  useEffect(() => {
    if (launchSnap === undefined) return;
    const result = collectLaunchAlarms(
      launchContacts,
      launchAlarmMemoryRef.current,
    );
    launchAlarmMemoryRef.current = result.memory;
    const newest = result.alarms[0];
    if (!newest) return;
    raiseLiveAlarm?.({
      id: `launch:${newest.id}:${newest.status}`,
      level: "launch",
      title: "LAUNCH DETECTED",
      detail: `${newest.name} · ${newest.pad} · ${newest.location}`,
      latitude: newest.latitude,
      longitude: newest.longitude,
    });
  }, [launchSnap, launchContacts, raiseLiveAlarm]);

  const alertingBoxIds = useMemo(() => {
    const ids = new Set<string>();
    for (const alert of panelAlerts) {
      const box = boxes.find((b) => b.name === alert.boxName);
      if (box) ids.add(box._id);
    }
    if (previewOverlay?.watchBox) ids.add(previewOverlay.watchBox.id);
    return ids;
  }, [panelAlerts, boxes, previewOverlay]);

  const persistLocalBoxes = useCallback((next: LocalWatchBox[]) => {
    setLocalBoxes(next);
    saveLocalWatchBoxes(window.localStorage, next);
  }, []);

  const onWatchBoxDrawn = useCallback(
    (box: { south: number; west: number; north: number; east: number }) => {
      setDrawingWatchBox(false);
      const name = defaultWatchBoxName(boxes.length);
      if (watchBoxQuery.unavailable) {
        persistLocalBoxes(createLocalWatchBox(localBoxes, box, name));
        return;
      }
      void createWatchBox({
        ...box,
        name,
      }).catch(() => {
        persistLocalBoxes(createLocalWatchBox(localBoxes, box, name));
      });
    },
    [
      boxes.length,
      createWatchBox,
      localBoxes,
      persistLocalBoxes,
      watchBoxQuery.unavailable,
    ],
  );

  const onSelect = (id: Id<"events">) => {
    setSelectedEventId(id);
    trackProductEvent({ name: "event_opened", meta: { surface: "map" } });
    void track({
      name: "event_opened",
      meta: JSON.stringify({ surface: "map" }),
    });
  };

  if (preferredView === "list") {
    return (
      <AccessibleEventList
        events={rows}
        loading={events === undefined}
      />
    );
  }

  return (
    <section
      className="flex-none lg:flex-1 min-h-[320px] flex flex-col overflow-visible lg:overflow-hidden border-r border-[var(--border)] bg-[var(--bg)]"
      aria-label="Event map"
    >
      <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--border)] text-xs text-[var(--text-muted)] overflow-hidden">
        <span className="font-mono uppercase tracking-[0.14em] text-[var(--accent)] whitespace-nowrap shrink-0">
          COP · common operating picture
        </span>
        <div className="flex items-center gap-2 flex-nowrap overflow-x-auto min-w-0 justify-end">
          <span className="text-[var(--text-faint)] font-mono text-[10px]">
            {mapSurface === "globe" ? "LIVE GLOBE" : "ESRI imagery"}
          </span>
          <button
            type="button"
            className="underline-offset-2 hover:underline"
            onClick={() =>
              setMapSurface((v) => (v === "map" ? "globe" : "map"))
            }
            aria-pressed={mapSurface === "globe"}
          >
            {mapSurface === "globe" ? "Leaflet map" : "Globe"}
          </button>
          {showAois && (
            <span className="text-[var(--high)] font-mono text-[10px] uppercase">
              AOIs
            </span>
          )}

          {showFirms && (
            <span className="text-[var(--ok)] font-mono text-[10px] uppercase">
              FIRMS {firmsSnap?.status ?? "…"}
            </span>
          )}
          {showSatellites && (
            <span className="text-[var(--ok)] font-mono text-[10px] uppercase">
              SGP4 {satSnap?.status ?? "…"}
            </span>
          )}
          {showAdsb && (
            <span className="text-[#fbbf24] font-mono text-[10px] uppercase">
              ADS-B {adsbSnap?.status ?? "…"} {adsbContacts.length}
            </span>
          )}
          {showAis && (
            <span className="text-[#22d3ee] font-mono text-[10px] uppercase">
              AIS {aisSnap?.status ?? "…"} {aisContacts.length}
            </span>
          )}
          {showQuakes && (
            <span className="text-[#fb7185] font-mono text-[10px] uppercase">
              USGS {quakeSnap?.status ?? "…"} {quakeContacts.length}
            </span>
          )}
          {showLaunches && (
            <span className="text-[#c4b5fd] font-mono text-[10px] uppercase">
              LL2 {launchSnap?.status ?? "…"} {launchContacts.length}
            </span>
          )}
          {showAcled && (
            <span className="text-[#ef4444] font-mono text-[10px] uppercase">
              ACLED {acledSnap?.status ?? "…"} {acledContacts.length}
            </span>
          )}
          {showWebcams && (
            <span className="text-[#67e8f9] font-mono text-[10px] uppercase">
              CAMS {webcamContacts.length}
            </span>
          )}
          {showOsintInfra && (
            <span className="text-[var(--ok)] font-mono text-[10px] uppercase">
              OSINT infra
            </span>
          )}
          <button
            type="button"
            className="underline-offset-2 hover:underline"
            onClick={() => setShowList((v) => !v)}
            aria-expanded={showList}
          >
            {showList ? "Hide list" : "Accessible list"}
          </button>
        </div>
      </div>

      <div className="gsm-map-stage">
        {(showAdsb || Boolean(previewOverlay?.tracks.length) || nearbyItems.length > 0) && (
          <div
            className={`gsm-map-dock gsm-map-dock-left${
              tracksDockOpen ? "" : " is-collapsed"
            }`}
          >
            <button
              type="button"
              className="gsm-map-dock-toggle"
              onClick={() => setTracksDockOpen((v) => !v)}
              aria-expanded={tracksDockOpen}
            >
              {tracksDockOpen ? "Hide tracks" : "Tracks"}
            </button>
            {tracksDockOpen ? (
              <>
                {(showAdsb || Boolean(previewOverlay?.tracks.length)) && (
                  <TrackBoard
                    contacts={mapAdsb}
                    selectedId={
                      selectedContact?.kind === "adsb" ? selectedContact.id : null
                    }
                    provenance={
                      adsbSnap?.provenance ??
                      "adsb.lol military ADS-B (ODbL) · public transponders"
                    }
                    onSelect={setSelectedContact}
                  />
                )}
                <NearbyRoster
                  items={nearbyItems}
                  selectedId={selectedContact?.id ?? null}
                  onSelect={setSelectedContact}
                />
              </>
            ) : null}
          </div>
        )}
      <div
        className={`relative flex-1 min-h-0 gsm-map-shell${
          previewOverlay
            ? ` gsm-map-watch gsm-map-watch-${previewOverlay.step.level}`
            : ""
        }`}
      >
        <span className="gsm-map-corner gsm-map-corner-tl" aria-hidden />
        <span className="gsm-map-corner gsm-map-corner-tr" aria-hidden />
        <span className="gsm-map-corner gsm-map-corner-bl" aria-hidden />
        <span className="gsm-map-corner gsm-map-corner-br" aria-hidden />
        <span className="gsm-map-north" aria-hidden>
          N
        </span>
        {showWebcams && webcamError ? (
          <div className="gsm-cam-status text-[10px] text-[var(--critical)]">
            {webcamError}
          </div>
        ) : showWebcams ? (
          <div className="gsm-cam-status text-[10px] text-[var(--text-faint)]">
            {mapSurface === "globe"
              ? `${webcamNote} Globe plots the same public cameras.`
              : webcamNote}
          </div>
        ) : null}
        <div
          ref={cursorReadout}
          className="gsm-cursor-readout"
          aria-live="off"
          style={{ display: "none" }}
        >
          <span data-dms className="text-[var(--accent)]" />
          <span data-dec className="text-[var(--text-faint)]" />
        </div>
        {events === undefined ? (
          <div className="absolute inset-0 flex items-center justify-center text-[var(--text-muted)] bg-[#0e1520]">
            Loading map…
          </div>
        ) : (
          <div className="absolute inset-0">
            {mapSurface === "globe" ? (
              <GlobeCanvas
                adsbContacts={mapAdsb}
                aisContacts={displayedAis}
                webcamContacts={webcamContacts}
                showAdsb={showAdsb || Boolean(previewOverlay?.tracks.length)}
                showAis={showAis}
                showWebcams={showWebcams}
                selectedContact={selectedContact}
                onSelectContact={setSelectedContact}
                onPlaceClick={onPlaceClick}
                adsbProvenance={
                  adsbSnap?.provenance ??
                  "adsb.lol military ADS-B (ODbL) · public transponders"
                }
                aisProvenance={aisSnap?.provenance ?? "Open Waters AIS"}
                focus={
                  mapFocus
                    ? {
                        latitude: mapFocus.latitude,
                        longitude: mapFocus.longitude,
                        nonce: mapFocus.nonce,
                      }
                    : selectedContact
                      ? {
                          latitude: selectedContact.latitude,
                          longitude: selectedContact.longitude,
                          nonce: hashContactId(selectedContact.id),
                        }
                      : null
                }
              />
            ) : (
            <LeafletMapCanvas
              events={displayedNews}
              selectedEventId={selectedEventId}
              onSelectEvent={onSelect}
              showSatellites={showSatellites}
              showAois={showAois}
              showOsintInfra={showOsintInfra}
              showFirms={showFirms}
              showAdsb={showAdsb || Boolean(previewOverlay?.tracks.length)}
              showQuakes={showQuakes}
              showAis={showAis}
              showLaunches={showLaunches || Boolean(previewOverlay?.launch)}
              showAcled={showAcled}
              showWebcams={showWebcams}
              firmsDetections={displayedFirms}
              liveSatellites={liveSatellites}
              adsbContacts={mapAdsb}
              quakeContacts={displayedQuakes}
              aisContacts={displayedAis}
              launchContacts={mapLaunches}
              acledContacts={displayedAcled}
              webcamContacts={webcamContacts}
              firmsHighlightIds={firmsHighlightIds}
              selectedContact={selectedContact}
              onSelectContact={setSelectedContact}
              mapFocus={mapFocus}
              cursorReadout={cursorReadout}
              contactTrack={contactTrack}
              waybackTileUrl={waybackTileUrl}
              shadowOverlay={shadowOverlay}
              onPlaceClick={onPlaceClick}
              onViewport={onViewport}
              drawingWatchBox={drawingWatchBox}
              onWatchBoxDrawn={onWatchBoxDrawn}
              watchBoxes={[
                ...boxes
                  .filter((b) => b.enabled)
                  .map((b) => ({
                    id: b._id,
                    name: b.name,
                    south: b.south,
                    west: b.west,
                    north: b.north,
                    east: b.east,
                    alerting: alertingBoxIds.has(b._id),
                  })),
                ...(previewOverlay?.watchBox
                  ? [
                      {
                        id: previewOverlay.watchBox.id,
                        name: previewOverlay.watchBox.name,
                        south: previewOverlay.watchBox.south,
                        west: previewOverlay.watchBox.west,
                        north: previewOverlay.watchBox.north,
                        east: previewOverlay.watchBox.east,
                        alerting: true,
                      },
                    ]
                  : []),
              ]}
              firmsProvenance={
                firmsSnap?.provenance ??
                "NASA FIRMS VIIRS 24h"
              }
              satProvenance={
                satSnap?.provenance ??
                "CelesTrak GP/OMM · SGP4 at display time"
              }
              adsbProvenance={
                adsbSnap?.provenance ??
                "adsb.lol military ADS-B (ODbL) · public transponders"
              }
              quakeProvenance={
                quakeSnap?.provenance ??
                "USGS M2.5+ 24h"
              }
              aisProvenance={
                aisSnap?.provenance ??
                "Open Waters AIS"
              }
              launchProvenance={
                launchSnap?.provenance ??
                "Launch Library 2"
              }
              acledProvenance={
                acledSnap?.provenance ?? "ACLED Ukraine"
              }
            />
            )}
          </div>
        )}

        {events && rows.length === 0 && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-[1000] rounded border border-[var(--border)] bg-[var(--bg-panel)]/90 px-3 py-1.5 text-xs text-[var(--text-muted)]">
            No events match filters — basemap still active. Adjust filters or
            Refresh.
          </div>
        )}
      </div>
        <div
          className={`gsm-map-dock gsm-map-dock-right${
            watchDockOpen ? "" : " is-collapsed"
          }`}
        >
          <FeatureErrorBoundary name="Watch boxes">
          <WatchBoxPanel
            drawing={drawingWatchBox}
            boxes={boxes}
            alerts={panelAlerts}
            collapsed={!watchDockOpen}
            onToggleCollapsed={() => setWatchDockOpen((v) => !v)}
            storageNote={
              watchBoxQuery.unavailable
                ? "Saved on this browser until Convex watch-box functions are deployed."
                : undefined
            }
            onToggleDraw={() => {
              setMapSurface("map");
              setWatchDockOpen(true);
              setDrawingWatchBox((v) => !v);
            }}
            onToggleEnabled={(id, enabled) => {
              if (watchBoxQuery.unavailable || id.startsWith("local:")) {
                persistLocalBoxes(setLocalWatchBoxEnabled(localBoxes, id, enabled));
                return;
              }
              void setWatchEnabled({
                watchBoxId: id as Id<"watchBoxes">,
                enabled,
              }).catch(() => {
                persistLocalBoxes(setLocalWatchBoxEnabled(localBoxes, id, enabled));
              });
            }}
            onRemove={(id) => {
              if (watchBoxQuery.unavailable || id.startsWith("local:")) {
                persistLocalBoxes(removeLocalWatchBox(localBoxes, id));
                return;
              }
              void removeWatchBox({
                watchBoxId: id as Id<"watchBoxes">,
              }).catch(() => {
                persistLocalBoxes(removeLocalWatchBox(localBoxes, id));
              });
            }}
            onFocusAlert={(alert) => {
              requestMapFocus(alert.hit.latitude, alert.hit.longitude, 6);
            }}
            onDismissAlert={(id) => {
              setWatchAlerts((prev) => prev.filter((a) => a.id !== id));
            }}
          />
          </FeatureErrorBoundary>
        </div>
      </div>

      <FeatureErrorBoundary name="OSINT tools">
      <OsintToolsPanel />
      </FeatureErrorBoundary>

      {showList && (
        <AccessibleEventList events={rows} loading={events === undefined} compact />
      )}
      {storedTracksQuery.unavailable ? (
        <p className="px-2 py-1 text-[10px] font-mono text-[var(--text-muted)]">
          Stored tracks unavailable. Timeline is using live snapshots and timed
          events.
        </p>
      ) : null}
      <FeatureErrorBoundary name="Ops timeline">
      <OpsTimelineBar
        now={snapNow}
        playhead={playheadMinute}
        live={timelineLive}
        replaying={replaying}
        marks={timelineMarks}
        momentItems={momentItems}
        onScrub={(minute) => {
          setReplaying(false);
          setTimelineLive(false);
          const next = clampPlayhead(minute, Date.now());
          setPlayhead(next);
          jumpToMoment(next, attachCamerasToMinute(timelineItems, webcamContacts, next));
        }}
        onToggleLive={() => {
          setReplaying(false);
          setTimelineLive((v) => !v);
          if (!timelineLive) setPlayhead(minuteStart(Date.now()));
        }}
        onToggleReplay={() => {
          if (replaying) {
            setReplaying(false);
            return;
          }
          setTimelineLive(false);
          setPlayhead((prev) =>
            timelineLive ? minuteStart(Date.now()) - 60 * 60_000 : prev,
          );
          setReplaying(true);
        }}
        onSelectItem={(item) => {
          setTimelineLive(false);
          setPlayhead(minuteStart(item.at));
          requestMapFocus(item.latitude, item.longitude, 6);
          setAnalysisPlace({
            latitude: item.latitude,
            longitude: item.longitude,
            label: item.title,
          });
        }}
      />
      </FeatureErrorBoundary>
    </section>
  );
}

function AccessibleEventList({
  events,
  loading,
  compact,
}: {
  events: EventRow[];
  loading: boolean;
  compact?: boolean;
}) {
  const { selectedEventId, setSelectedEventId } = useDashboard();
  return (
    <div
      className={`${compact ? "border-t max-h-40" : "flex-1"} overflow-y-auto gsm-scroll border-[var(--border)] bg-[var(--bg-panel)]`}
    >
      <h3 className="sr-only">Mapped events list</h3>
      {loading && (
        <p className="p-3 text-sm text-[var(--text-muted)]">Loading events…</p>
      )}
      {!loading && events.length === 0 && (
        <p className="p-3 text-sm text-[var(--text-muted)]">No events to list.</p>
      )}
      <ul className="divide-y divide-[var(--border)]">
        {events.map((e) => (
          <li key={e._id}>
            <button
              type="button"
              onClick={() => setSelectedEventId(e._id)}
              className={`w-full text-left px-3 py-2 text-sm hover:bg-[var(--bg-hover)] ${
                selectedEventId === e._id ? "bg-[var(--accent-wash)]" : ""
              }`}
            >
              <span className="font-medium">{e.headline}</span>
              <span className="block text-xs text-[var(--text-muted)]">
                {e.region} · {SEVERITY_LABELS[e.severity as Severity]} ·{" "}
                {formatRelativeTime(e.occurredAt)} ·{" "}
                {CATEGORY_LABELS[e.category as Category]}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
