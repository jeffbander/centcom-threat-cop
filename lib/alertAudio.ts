/**
 * Synthesized COP warning tones via the Web Audio API.
 * No bundled audio files. Playback stays silent until a user gesture unlocks audio.
 */

export type AlertSound = "launch" | "high" | "system";

export type ToneStep = {
  freq: number;
  durationMs: number;
  type: OscillatorType;
  gain: number;
  slideTo?: number;
};

export const ALERT_TONES: Record<AlertSound, ToneStep[]> = {
  launch: [
    { freq: 620, durationMs: 180, type: "sawtooth", gain: 0.22, slideTo: 980 },
    { freq: 980, durationMs: 180, type: "sawtooth", gain: 0.22, slideTo: 620 },
    { freq: 620, durationMs: 180, type: "sawtooth", gain: 0.22, slideTo: 980 },
    { freq: 980, durationMs: 220, type: "sawtooth", gain: 0.24, slideTo: 540 },
    { freq: 740, durationMs: 280, type: "square", gain: 0.16 },
  ],
  high: [
    { freq: 880, durationMs: 140, type: "square", gain: 0.18 },
    { freq: 660, durationMs: 140, type: "square", gain: 0.18 },
    { freq: 880, durationMs: 140, type: "square", gain: 0.18 },
    { freq: 660, durationMs: 180, type: "square", gain: 0.18 },
  ],
  system: [
    { freq: 520, durationMs: 90, type: "sine", gain: 0.12 },
    { freq: 390, durationMs: 140, type: "sine", gain: 0.1 },
  ],
};

export type AlertAudioGate = {
  unlocked: boolean;
  muted: boolean;
  volume: number;
};

export function canPlayAlert(gate: AlertAudioGate): boolean {
  return gate.unlocked && !gate.muted && gate.volume > 0;
}

type AudioContextCtor = typeof AudioContext;

function audioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & { webkitAudioContext?: AudioContextCtor };
  return window.AudioContext ?? w.webkitAudioContext ?? null;
}

export class AlertAudioEngine {
  private ctx: AudioContext | null = null;
  private unlocked = false;

  isUnlocked(): boolean {
    return this.unlocked && this.ctx?.state === "running";
  }

  async unlock(): Promise<boolean> {
    const Ctor = audioContextCtor();
    if (!Ctor) return false;
    if (!this.ctx) this.ctx = new Ctor();
    if (this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    this.unlocked = this.ctx.state === "running";
    return this.unlocked;
  }

  play(sound: AlertSound, gate: AlertAudioGate): boolean {
    if (!canPlayAlert({ ...gate, unlocked: gate.unlocked && this.isUnlocked() })) {
      return false;
    }
    const ctx = this.ctx;
    if (!ctx) return false;
    const steps = ALERT_TONES[sound];
    let t = ctx.currentTime + 0.02;
    const master = ctx.createGain();
    master.gain.value = Math.max(0, Math.min(1, gate.volume));
    master.connect(ctx.destination);
    for (const step of steps) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = step.type;
      osc.frequency.setValueAtTime(step.freq, t);
      if (step.slideTo != null) {
        osc.frequency.linearRampToValueAtTime(
          step.slideTo,
          t + step.durationMs / 1000,
        );
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(step.gain, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        t + step.durationMs / 1000,
      );
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + step.durationMs / 1000 + 0.02);
      t += step.durationMs / 1000;
    }
    return true;
  }

  dispose(): void {
    const ctx = this.ctx;
    this.ctx = null;
    this.unlocked = false;
    if (ctx) void ctx.close().catch(() => undefined);
  }
}
