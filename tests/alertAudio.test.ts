import { describe, expect, it } from "vitest";
import { ALERT_TONES, canPlayAlert } from "../lib/alertAudio";

describe("alert audio", () => {
  it("defines distinct launch, klaxon, high, sensor, status, and system recipes", () => {
    expect(ALERT_TONES.launch.length).toBeGreaterThan(ALERT_TONES.system.length);
    expect(ALERT_TONES.high[0]?.freq).not.toBe(ALERT_TONES.system[0]?.freq);
    expect(ALERT_TONES.launch[0]?.type).toBe("sawtooth");
    expect(ALERT_TONES.system[0]?.type).toBe("sine");
    expect(ALERT_TONES.sensor[0]?.freq).not.toBe(ALERT_TONES.status[0]?.freq);
    expect(ALERT_TONES.klaxon[0]?.freq).not.toBe(ALERT_TONES.high[0]?.freq);
  });

  it("layers simultaneous voices on the siren and klaxon", () => {
    const launchStarts = ALERT_TONES.launch.filter((voice) => voice.startMs === 0);
    const klaxonStarts = ALERT_TONES.klaxon.filter((voice) => voice.startMs === 0);
    expect(launchStarts.length).toBeGreaterThanOrEqual(2);
    expect(klaxonStarts.length).toBeGreaterThanOrEqual(2);
    expect(new Set(launchStarts.map((voice) => voice.type)).size).toBeGreaterThan(
      1,
    );
  });

  it("blocks playback until unlocked, and when muted or silent", () => {
    expect(
      canPlayAlert({ unlocked: false, muted: false, volume: 0.6 }),
    ).toBe(false);
    expect(
      canPlayAlert({ unlocked: true, muted: true, volume: 0.6 }),
    ).toBe(false);
    expect(
      canPlayAlert({ unlocked: true, muted: false, volume: 0 }),
    ).toBe(false);
    expect(
      canPlayAlert({ unlocked: true, muted: false, volume: 0.6 }),
    ).toBe(true);
  });
});
