/**
 * Synthesized COP warning tones via the Web Audio API.
 * No bundled audio files. Playback stays silent until a user gesture unlocks audio.
 */

export type AlertSound =
  | "launch"
  | "high"
  | "klaxon"
  | "system"
  | "sensor"
  | "status";

export type ToneVoice = {
  startMs: number;
  freq: number;
  durationMs: number;
  type: OscillatorType;
  gain: number;
  slideTo?: number;
};

export type ToneStep = ToneVoice;

export const ALERT_TONES: Record<AlertSound, ToneVoice[]> = {
  launch: [
    { startMs: 0, freq: 420, durationMs: 380, type: "sawtooth", gain: 0.2, slideTo: 940 },
    { startMs: 0, freq: 210, durationMs: 380, type: "square", gain: 0.08, slideTo: 360 },
    { startMs: 380, freq: 940, durationMs: 380, type: "sawtooth", gain: 0.22, slideTo: 420 },
    { startMs: 380, freq: 360, durationMs: 380, type: "square", gain: 0.08, slideTo: 210 },
    { startMs: 760, freq: 420, durationMs: 380, type: "sawtooth", gain: 0.22, slideTo: 980 },
    { startMs: 760, freq: 210, durationMs: 380, type: "square", gain: 0.09, slideTo: 380 },
    { startMs: 1140, freq: 980, durationMs: 420, type: "sawtooth", gain: 0.24, slideTo: 360 },
    { startMs: 1140, freq: 880, durationMs: 140, type: "square", gain: 0.14 },
    { startMs: 1300, freq: 660, durationMs: 140, type: "square", gain: 0.14 },
    { startMs: 1460, freq: 880, durationMs: 180, type: "square", gain: 0.16 },
  ],
  high: [
    { startMs: 0, freq: 880, durationMs: 140, type: "square", gain: 0.18 },
    { startMs: 0, freq: 440, durationMs: 140, type: "sawtooth", gain: 0.07 },
    { startMs: 150, freq: 660, durationMs: 140, type: "square", gain: 0.18 },
    { startMs: 150, freq: 330, durationMs: 140, type: "sawtooth", gain: 0.07 },
    { startMs: 300, freq: 880, durationMs: 140, type: "square", gain: 0.18 },
    { startMs: 300, freq: 440, durationMs: 140, type: "sawtooth", gain: 0.07 },
    { startMs: 450, freq: 660, durationMs: 200, type: "square", gain: 0.2 },
    { startMs: 450, freq: 330, durationMs: 200, type: "sawtooth", gain: 0.08 },
  ],
  klaxon: [
    { startMs: 0, freq: 740, durationMs: 160, type: "square", gain: 0.2 },
    { startMs: 0, freq: 370, durationMs: 160, type: "sawtooth", gain: 0.09 },
    { startMs: 170, freq: 520, durationMs: 160, type: "square", gain: 0.2 },
    { startMs: 170, freq: 260, durationMs: 160, type: "sawtooth", gain: 0.09 },
    { startMs: 340, freq: 740, durationMs: 160, type: "square", gain: 0.22 },
    { startMs: 340, freq: 370, durationMs: 160, type: "sawtooth", gain: 0.1 },
    { startMs: 510, freq: 520, durationMs: 220, type: "square", gain: 0.22 },
    { startMs: 510, freq: 260, durationMs: 220, type: "sawtooth", gain: 0.1 },
  ],
  system: [
    { startMs: 0, freq: 520, durationMs: 90, type: "sine", gain: 0.12 },
    { startMs: 0, freq: 780, durationMs: 90, type: "sine", gain: 0.05 },
    { startMs: 100, freq: 390, durationMs: 150, type: "sine", gain: 0.1 },
  ],
  sensor: [
    { startMs: 0, freq: 1240, durationMs: 70, type: "sine", gain: 0.12 },
    { startMs: 90, freq: 1680, durationMs: 90, type: "triangle", gain: 0.1, slideTo: 980 },
    { startMs: 200, freq: 880, durationMs: 120, type: "sine", gain: 0.08 },
  ],
  status: [
    { startMs: 0, freq: 340, durationMs: 120, type: "triangle", gain: 0.14 },
    { startMs: 0, freq: 510, durationMs: 120, type: "sine", gain: 0.07 },
    { startMs: 140, freq: 510, durationMs: 180, type: "triangle", gain: 0.12, slideTo: 280 },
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

function scheduleVoice(
  ctx: AudioContext,
  master: GainNode,
  voice: ToneVoice,
  origin: number,
): void {
  const t = origin + voice.startMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = voice.type;
  osc.frequency.setValueAtTime(voice.freq, t);
  if (voice.slideTo != null) {
    osc.frequency.linearRampToValueAtTime(
      voice.slideTo,
      t + voice.durationMs / 1000,
    );
  }
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(voice.gain, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + voice.durationMs / 1000);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + voice.durationMs / 1000 + 0.02);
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
    const voices = ALERT_TONES[sound];
    const origin = ctx.currentTime + 0.02;
    const master = ctx.createGain();
    master.gain.value = Math.max(0, Math.min(1, gate.volume));
    master.connect(ctx.destination);
    for (const voice of voices) {
      scheduleVoice(ctx, master, voice, origin);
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
