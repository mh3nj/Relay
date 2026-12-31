import { timingForWpm } from "./morse";
import { renderMorseSequence, type PlayOptions } from "./audioEngine";

export interface PlaybackCallbacks {
  onSymbol?: (index: number) => void;
  onDone?: () => void;
}

let sharedCtx: AudioContext | null = null;
let activeNodes: AudioScheduledSourceNode[] = [];
let activeTimers: ReturnType<typeof setTimeout>[] = [];
let playToken = 0;

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume();
  }
  return sharedCtx;
}

export function stopMorse(): void {
  playToken += 1;
  for (const t of activeTimers) clearTimeout(t);
  activeTimers = [];
  for (const node of activeNodes) {
    try {
      node.stop();
      node.disconnect();
    } catch {
      // already stopped
    }
  }
  activeNodes = [];
}

export function playMorse(
  code: string,
  options: PlayOptions & { noiseLevel?: number } = {},
  callbacks: PlaybackCallbacks = {}
): () => void {
  stopMorse();
  const token = ++playToken;
  const trimmed = code.trim();
  if (!trimmed) {
    callbacks.onDone?.();
    return () => {};
  }

  const { wpm = 15, farnsworthWpm, frequency = 600, volume = 0.25, noiseLevel = 0 } = options;
  const timing = timingForWpm(wpm, farnsworthWpm);
  const ctx = getAudioContext();

  const events: { symbol: "." | "-"; index: number; startMs: number; durationMs: number }[] = [];
  let elapsedMs = 0;
  let symIndex = 0;

  for (const ch of trimmed) {
    if (ch === "." || ch === "-") {
      const durationMs = ch === "." ? timing.ditMs : timing.dahMs;
      events.push({ symbol: ch, index: symIndex++, startMs: elapsedMs, durationMs });
      elapsedMs += durationMs + timing.intraCharGapMs;
    } else if (ch === " ") {
      elapsedMs += Math.max(0, timing.interCharGapMs - timing.intraCharGapMs);
    } else if (ch === "/") {
      elapsedMs += Math.max(0, timing.wordGapMs - timing.intraCharGapMs);
    }
  }

  if (events.length === 0) {
    callbacks.onDone?.();
    return () => {};
  }

  if (ctx) {
    const startSec = ctx.currentTime + 0.015;
    const rampSec = 0.005;

    if (noiseLevel > 0) {
      const totalSec = Math.max(0.2, elapsedMs / 1000 + 0.15);
      const bufferSize = Math.floor(ctx.sampleRate * totalSec);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(frequency, startSec);
      filter.Q.setValueAtTime(2.5, startSec);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(Math.min(0.35, noiseLevel * 0.28), startSec);

      noiseSrc.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noiseSrc.start(startSec);
      noiseSrc.stop(startSec + totalSec);
      activeNodes.push(noiseSrc);
    }

    for (const ev of events) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(frequency, startSec + ev.startMs / 1000);

      const t0 = startSec + ev.startMs / 1000;
      const dur = ev.durationMs / 1000;
      const t1 = t0 + dur;
      const ramp = Math.min(rampSec, dur / 4);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(Math.max(0.001, volume), t0 + ramp);
      gain.gain.setValueAtTime(Math.max(0.001, volume), Math.max(t0 + ramp, t1 - ramp));
      gain.gain.linearRampToValueAtTime(0.0001, t1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.01);
      activeNodes.push(osc);
    }
  }

  for (const ev of events) {
    const timer = setTimeout(() => {
      if (playToken !== token) return;
      callbacks.onSymbol?.(ev.index);
    }, ev.startMs);
    activeTimers.push(timer);
  }

  const doneTimer = setTimeout(() => {
    if (playToken !== token) return;
    activeNodes = [];
    activeTimers = [];
    callbacks.onDone?.();
  }, elapsedMs + 20);
  activeTimers.push(doneTimer);

  return () => {
    if (playToken === token) stopMorse();
  };
}

export function createMorseWavBlob(code: string, options: PlayOptions = {}): Blob {
  const rendered = renderMorseSequence(code, options);
  const binStr = atob(rendered.base64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: "audio/wav" });
}
