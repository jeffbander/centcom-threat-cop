import { describe, expect, it } from "vitest";
import { ALERT_TONES, canPlayAlert } from "../lib/alertAudio";

describe("alert audio", () => {
  it("defines distinct launch, high, and system tone recipes", () => {
    expect(ALERT_TONES.launch.length).toBeGreaterThan(ALERT_TONES.system.length);
    expect(ALERT_TONES.high[0]?.freq).not.toBe(ALERT_TONES.system[0]?.freq);
    expect(ALERT_TONES.launch[0]?.type).toBe("sawtooth");
    expect(ALERT_TONES.system[0]?.type).toBe("sine");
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
