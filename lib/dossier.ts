import type { SelectedContact } from "@/components/dashboard/DashboardContext";

export const DOSSIER_KIND_LABEL: Record<SelectedContact["kind"], string> = {
  adsb: "Track",
  ais: "Ship",
  firms: "Fire",
  quake: "Quake",
  launch: "Launch",
  webcam: "Camera",
  satellite: "Satellite",
  acled: "ACLED",
};

export function dossierKindLabel(kind: SelectedContact["kind"]): string {
  return DOSSIER_KIND_LABEL[kind];
}

export function dossierFocusZoom(kind: SelectedContact["kind"]): number {
  if (kind === "firms" || kind === "webcam") return 9;
  if (kind === "adsb" || kind === "ais" || kind === "launch") return 7;
  return 6;
}
