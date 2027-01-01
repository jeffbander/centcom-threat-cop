export type LayerToggleKey =
  | "forces"
  | "satellites"
  | "firms"
  | "adsb"
  | "quakes"
  | "ais"
  | "launches"
  | "acled"
  | "newsWire"
  | "aois"
  | "rangeRings"
  | "milHud"
  | "xOsint"
  | "osintInfra"
  | "webcams";

export type LayerGroup = {
  id: string;
  label: string;
  keys: LayerToggleKey[];
};

/** COP layer chips, grouped so the control row stays scannable. */
export const LAYER_GROUPS: LayerGroup[] = [
  {
    id: "tracks",
    label: "Tracks",
    keys: ["adsb", "ais", "satellites"],
  },
  {
    id: "sensors",
    label: "Sensors",
    keys: ["firms", "quakes", "launches", "acled"],
  },
  {
    id: "context",
    label: "Context",
    keys: ["webcams", "aois", "osintInfra", "xOsint", "newsWire"],
  },
  {
    id: "display",
    label: "Display",
    keys: ["milHud"],
  },
];

export const LAYER_LABELS: Record<LayerToggleKey, string> = {
  forces: "Forces",
  satellites: "SGP4 sats",
  firms: "FIRMS fires",
  adsb: "ADS-B MIL",
  quakes: "USGS quakes",
  ais: "AIS vessels",
  launches: "Launches",
  acled: "ACLED",
  newsWire: "OSINT wire",
  aois: "Theater AOIs",
  rangeRings: "Range rings",
  milHud: "Military HUD",
  xOsint: "X accounts",
  osintInfra: "OSINT infra",
  webcams: "Public cams",
};

export function groupedLayerKeys(): LayerToggleKey[] {
  return LAYER_GROUPS.flatMap((group) => group.keys);
}
