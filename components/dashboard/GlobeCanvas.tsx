"use client";

import { memo, useEffect, useMemo, useRef, type PointerEvent } from "react";
import type { AdsbContact } from "@/convex/lib/adsb";
import type { AisContact } from "@/convex/lib/ais";
import type { MapPublicCam } from "@/lib/publicCameras";
import {
  clampLat,
  hitTestMarkers,
  poseFacing,
  projectLatLon,
  unprojectScreen,
  wrapLon,
  type GlobePose,
} from "@/lib/globe";
import type { SelectedContact } from "./DashboardContext";

type GlobeMarker = {
  id: string;
  latitude: number;
  longitude: number;
  color: string;
  contact: SelectedContact;
};

function GlobeCanvas({
  adsbContacts,
  aisContacts,
  webcamContacts,
  showAdsb,
  showAis,
  showWebcams,
  selectedContact,
  onSelectContact,
  onPlaceClick,
  adsbProvenance,
  aisProvenance,
  focus,
}: {
  adsbContacts: AdsbContact[];
  aisContacts: AisContact[];
  webcamContacts: MapPublicCam[];
  showAdsb: boolean;
  showAis: boolean;
  showWebcams: boolean;
  selectedContact: SelectedContact | null;
  onSelectContact: (c: SelectedContact) => void;
  onPlaceClick: (latitude: number, longitude: number) => void;
  adsbProvenance: string;
  aisProvenance: string;
  focus: { latitude: number; longitude: number; nonce: number } | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const poseRef = useRef<GlobePose>(poseFacing(28, 40));
  const dragRef = useRef<{ x: number; y: number; pose: GlobePose } | null>(
    null,
  );
  const textureRef = useRef<ImageData | null>(null);
  const sphereRef = useRef<ImageData | null>(null);
  const lastPoseKey = useRef("");
  const markersRef = useRef<GlobeMarker[]>([]);
  const selectedIdRef = useRef<string | null>(null);

  const markers = useMemo(() => {
    const next: GlobeMarker[] = [];
    if (showAdsb) {
      for (const ac of adsbContacts) {
        next.push({
          id: ac.id,
          latitude: ac.latitude,
          longitude: ac.longitude,
          color: ac.military ? "#fbbf24" : "#38bdf8",
          contact: {
            kind: "adsb",
            id: ac.id,
            latitude: ac.latitude,
            longitude: ac.longitude,
            title: ac.callsign,
            subtitle: `${ac.military ? "MIL" : "CIV"} · ${ac.typeCode || "type?"} · ADS-B`,
            details: [
              { label: "ICAO", value: ac.hex.toUpperCase() },
              { label: "Reg", value: ac.registration || "—" },
            ],
            provenance: adsbProvenance,
          },
        });
      }
    }
    if (showAis) {
      for (const v of aisContacts) {
        next.push({
          id: v.id,
          latitude: v.latitude,
          longitude: v.longitude,
          color:
            v.shipTypeLabel === "military"
              ? "#fbbf24"
              : v.shipTypeLabel === "tanker"
                ? "#fb923c"
                : "#22d3ee",
          contact: {
            kind: "ais",
            id: v.id,
            latitude: v.latitude,
            longitude: v.longitude,
            title: v.name,
            subtitle: `${v.shipTypeLabel.toUpperCase()} · MMSI ${v.mmsi} · AIS`,
            details: [{ label: "MMSI", value: v.mmsi }],
            provenance: aisProvenance,
          },
        });
      }
    }
    if (showWebcams) {
      for (const cam of webcamContacts) {
        next.push({
          id: cam.id,
          latitude: cam.latitude,
          longitude: cam.longitude,
          color: "#67e8f9",
          contact: {
            kind: "webcam",
            id: cam.id,
            latitude: cam.latitude,
            longitude: cam.longitude,
            title: cam.name,
            subtitle: `${cam.operator} · public camera`,
            details: [{ label: "Operator", value: cam.operator }],
            provenance: cam.note,
          },
        });
      }
    }
    return next;
  }, [
    adsbContacts,
    adsbProvenance,
    aisContacts,
    aisProvenance,
    showAdsb,
    showAis,
    showWebcams,
    webcamContacts,
  ]);

  useEffect(() => {
    markersRef.current = markers;
  }, [markers]);
  useEffect(() => {
    selectedIdRef.current = selectedContact?.id ?? null;
  }, [selectedContact?.id]);

  useEffect(() => {
    const img = new Image();
    img.src = "/globe-earth.jpg";
    img.onload = () => {
      const off = document.createElement("canvas");
      off.width = img.width;
      off.height = img.height;
      const ictx = off.getContext("2d");
      if (!ictx) return;
      ictx.drawImage(img, 0, 0);
      textureRef.current = ictx.getImageData(0, 0, img.width, img.height);
      lastPoseKey.current = "";
    };
  }, []);

  const focusRef = useRef(focus);
  const focusNonce = focus?.nonce;
  useEffect(() => {
    focusRef.current = focus;
  }, [focus]);
  useEffect(() => {
    const next = focusRef.current;
    if (!next) return;
    poseRef.current = poseFacing(next.latitude, next.longitude);
    lastPoseKey.current = "";
  }, [focusNonce]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let tick = 0;

    const draw = () => {
      const parent = canvas.parentElement;
      const w = parent?.clientWidth ?? 640;
      const h = parent?.clientHeight ?? 480;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        sphereRef.current = ctx.createImageData(w, h);
        lastPoseKey.current = "";
      }
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.max(80, Math.min(w, h) * 0.42);
      if (!dragRef.current) {
        tick += 1;
        if (tick % 3 === 0) {
          poseRef.current = {
            lat0: poseRef.current.lat0,
            lon0: wrapLon(poseRef.current.lon0 + 0.05),
          };
        }
      }
      const pose = poseRef.current;
      const poseKey = `${w}x${h}|${pose.lat0.toFixed(2)}|${pose.lon0.toFixed(2)}|${textureRef.current ? 1 : 0}`;
      if (poseKey !== lastPoseKey.current) {
        paintSphere(ctx, sphereRef, textureRef.current, pose, cx, cy, radius);
        lastPoseKey.current = poseKey;
      } else if (sphereRef.current) {
        ctx.putImageData(sphereRef.current, 0, 0);
      }

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(232,238,246,0.35)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      for (const m of markersRef.current) {
        const p = projectLatLon(m.latitude, m.longitude, pose, cx, cy, radius);
        if (!p.visible) continue;
        const selected = selectedIdRef.current === m.id;
        ctx.beginPath();
        ctx.arc(p.x, p.y, selected ? 5 : 3, 0, Math.PI * 2);
        ctx.fillStyle = selected ? "#e8eef6" : m.color;
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const pointerPos = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  return (
    <canvas
      ref={canvasRef}
      className="gsm-globe-canvas h-full w-full cursor-grab active:cursor-grabbing"
      aria-label="Live globe with aircraft, ships, and public cameras"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const p = pointerPos(e);
        dragRef.current = { x: p.x, y: p.y, pose: { ...poseRef.current } };
      }}
      onPointerMove={(e) => {
        const drag = dragRef.current;
        if (!drag) return;
        const p = pointerPos(e);
        poseRef.current = {
          lon0: wrapLon(drag.pose.lon0 - (p.x - drag.x) * 0.25),
          lat0: clampLat(drag.pose.lat0 + (p.y - drag.y) * 0.25),
        };
      }}
      onPointerUp={(e) => {
        const drag = dragRef.current;
        dragRef.current = null;
        if (!drag) return;
        const p = pointerPos(e);
        if (Math.hypot(p.x - drag.x, p.y - drag.y) > 4) return;
        const canvas = e.currentTarget;
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;
        const radius = Math.max(
          80,
          Math.min(canvas.width, canvas.height) * 0.42,
        );
        const hit = hitTestMarkers(
          markersRef.current,
          p.x,
          p.y,
          poseRef.current,
          cx,
          cy,
          radius,
        );
        if (hit) {
          onSelectContact(hit.contact);
          return;
        }
        const geo = unprojectScreen(
          p.x,
          p.y,
          poseRef.current,
          cx,
          cy,
          radius,
        );
        if (geo) onPlaceClick(geo.latitude, geo.longitude);
      }}
    />
  );
}

function paintSphere(
  ctx: CanvasRenderingContext2D,
  sphereRef: { current: ImageData | null },
  texture: ImageData | null,
  pose: GlobePose,
  cx: number,
  cy: number,
  radius: number,
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const image = sphereRef.current ?? ctx.createImageData(w, h);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 5;
    data[i + 1] = 8;
    data[i + 2] = 13;
    data[i + 3] = 255;
  }
  const r2 = radius * radius;
  for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(h - 1, cy + radius); y++) {
    for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(w - 1, cx + radius); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > r2) continue;
      const geo = unprojectScreen(x, y, pose, cx, cy, radius);
      const idx = (y * w + x) * 4;
      if (!geo || !texture) {
        data[idx] = 18;
        data[idx + 1] = 48;
        data[idx + 2] = 68;
        continue;
      }
      const u = Math.max(
        0,
        Math.min(
          texture.width - 1,
          Math.round(((geo.longitude + 180) / 360) * (texture.width - 1)),
        ),
      );
      const v = Math.max(
        0,
        Math.min(
          texture.height - 1,
          Math.round(((90 - geo.latitude) / 180) * (texture.height - 1)),
        ),
      );
      const t = (v * texture.width + u) * 4;
      data[idx] = texture.data[t];
      data[idx + 1] = texture.data[t + 1];
      data[idx + 2] = texture.data[t + 2];
    }
  }
  sphereRef.current = image;
  ctx.putImageData(image, 0, 0);
}

export default memo(GlobeCanvas);
