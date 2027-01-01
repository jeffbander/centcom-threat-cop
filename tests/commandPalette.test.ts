import { describe, expect, it } from "vitest";
import {
  OPS_SHORTCUTS,
  filterPaletteCommands,
  type PaletteCommand,
} from "../lib/commandPalette";
import { dossierFocusZoom, dossierKindLabel } from "../lib/dossier";

const commands: PaletteCommand[] = [
  {
    id: "mute",
    group: "Audio",
    label: "Mute",
    hint: OPS_SHORTCUTS.mute,
    keywords: ["audio", "silence"],
  },
  {
    id: "watch",
    group: "Watch",
    label: "Launch watch",
    hint: OPS_SHORTCUTS.launchWatch,
  },
  {
    id: "stand",
    group: "Watch",
    label: "Stand down",
    hint: OPS_SHORTCUTS.standDown,
  },
  {
    id: "layer-adsb",
    group: "Layers",
    label: "ADS-B MIL",
    keywords: ["tracks"],
  },
];

describe("command palette", () => {
  it("filters by label, group, shortcut, and keyword", () => {
    expect(filterPaletteCommands(commands, "mute").map((c) => c.id)).toEqual([
      "mute",
    ]);
    expect(
      filterPaletteCommands(commands, "launch watch").map((c) => c.id),
    ).toEqual(["watch"]);
    expect(filterPaletteCommands(commands, "s").map((c) => c.id)).toContain(
      "stand",
    );
    expect(filterPaletteCommands(commands, "tracks").map((c) => c.id)).toEqual([
      "layer-adsb",
    ]);
  });

  it("shows mute, launch watch, and stand down shortcuts", () => {
    expect(OPS_SHORTCUTS.mute).toBe("M");
    expect(OPS_SHORTCUTS.launchWatch).toBe("W");
    expect(OPS_SHORTCUTS.standDown).toBe("S");
    expect(OPS_SHORTCUTS.palette).toBe("Ctrl+K");
  });
});

describe("dossier labels", () => {
  it("names track, ship, fire, quake, launch, and camera", () => {
    expect(dossierKindLabel("adsb")).toBe("Track");
    expect(dossierKindLabel("ais")).toBe("Ship");
    expect(dossierKindLabel("firms")).toBe("Fire");
    expect(dossierKindLabel("quake")).toBe("Quake");
    expect(dossierKindLabel("launch")).toBe("Launch");
    expect(dossierKindLabel("webcam")).toBe("Camera");
    expect(dossierFocusZoom("webcam")).toBe(9);
  });
});
