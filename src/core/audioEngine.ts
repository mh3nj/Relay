import { timingForWpm } from "./morse";

/**
 * Morse tone synthesis for RN. Unlike the web version (audioEngine.ts
 * on web schedules WebAudio oscillators directly on the audio graph —
 * no synthesis needed, the browser does it), React Native has no
 * oscillator API: expo-av only plays existing audio (files/buffers).
 * So this renders ONE 16-bit PCM WAV buffer for the entire requested
 * dot/dash sequence — tones at the right frequency/duration, real
 * silence for the gaps — meant to be played as a single sound by
 * audioPlayer.ts.
 *
 * Deliberately split from audioPlayer.ts: everything in this file is
 * pure computation (sample generation, WAV byte layout, symbol-event
 * timing) with no expo-av/native dependency, so it can be unit-tested
 * for real. audioPlayer.ts (untestable here — needs a real device) is
 * a thin, mechanical wrapper that just plays what this file renders
 * and fires callbacks on a timer schedule.
 *
 * Symbol-event callback timing is timer-scheduled the same way the
 * web version's onSymbol/onDone already are (see audioEngine.ts's web
 * source — it uses setTimeout against computed offsets too, since
 * WebAudio doesn't give sample-accurate JS callbacks either). So this
 * isn't a precision downgrade for the UI-callback side, only for the
 * tone-generation mechanism itself.
 */

export interface PlayOptions {
  wpm?: number;
  farnsworthWpm?: number;
  frequency?: number;
  volume?: number;
}

export interface SymbolEvent {
  symbol: "." | "-";
  index: number;
  fireAtMs: number;
}

export interface RenderedSequence {
  /** Base64-encoded WAV file bytes (no data: URI prefix — the player
   * decides how to hand this to expo-av, e.g. writing it to a temp
   * file). */
  base64: string;
  totalSamples: number;
  sampleRate: number;
  symbolEvents: SymbolEvent[];
  totalMs: number;
}

const SAMPLE_RATE = 44100;
const FADE_SEC = 0.005; // 5ms fade in/out, avoids audible clicks at tone edges

/** Renders `durationMs` of a sine tone at `frequencyHz`, with a short
 * fade in/out, as signed 16-bit PCM samples. */
export function renderTone(frequencyHz: number, durationMs: number, volume: number): Int16Array {
  const sampleCount = Math.max(0, Math.round((durationMs / 1000) * SAMPLE_RATE));
  const samples = new Int16Array(sampleCount);
  const rampSamples = Math.min(Math.floor(sampleCount / 4), Math.round(FADE_SEC * SAMPLE_RATE));
  for (let i = 0; i < sampleCount; i++) {
    const t = i / SAMPLE_RATE;
    let envelope = 1;
    if (rampSamples > 0) {
      if (i < rampSamples) envelope = i / rampSamples;
      else if (i > sampleCount - rampSamples) envelope = (sampleCount - i) / rampSamples;
    }
    const raw = Math.sin(2 * Math.PI * frequencyHz * t) * volume * envelope;
    samples[i] = Math.max(-32768, Math.min(32767, Math.round(raw * 32767)));
  }
  return samples;
}

/** Renders `durationMs` of silence as PCM samples. */
export function renderSilence(durationMs: number): Int16Array {
  const sampleCount = Math.max(0, Math.round((durationMs / 1000) * SAMPLE_RATE));
  return new Int16Array(sampleCount);
}

function concatSamples(chunks: Int16Array[]): Int16Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Int16Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/** Wraps raw 16-bit mono PCM samples in a standard 44-byte WAV header. */
export function encodeWav(samples: Int16Array, sampleRate: number): ArrayBuffer {
  const bytesPerSample = 2;
  const blockAlign = bytesPerSample; // mono
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  function writeString(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  }

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // audio format = PCM
  view.setUint16(22, 1, true); // channels = mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(offset, samples[i], true);
    offset += 2;
  }

  return buffer;
}

const BASE64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/**
 * Manual base64 encoder — deliberately not using the global `btoa`.
 * `btoa` happens to work under Jest (Node has provided it as a global
 * since v16), which would make a `btoa`-based version of this function
 * pass every test here while still being broken at runtime: Hermes
 * (React Native's JS engine) does not guarantee `btoa` exists, and
 * pulling it in would mean silently depending on a polyfill nothing
 * in this project sets up. This version has no environment-specific
 * global dependency, so what's tested here is what actually ships.
 */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let result = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : undefined;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : undefined;

    result += BASE64_CHARS[b0 >> 2];
    result += BASE64_CHARS[((b0 & 0x03) << 4) | (b1 === undefined ? 0 : b1 >> 4)];
    result += b1 === undefined ? "=" : BASE64_CHARS[((b1 & 0x0f) << 2) | (b2 === undefined ? 0 : b2 >> 6)];
    result += b2 === undefined ? "=" : BASE64_CHARS[b2 & 0x3f];
  }
  return result;
}

/** Builds the WAV audio (as base64) and the symbol-timing schedule for
 * a dot/dash sequence. Spaces separate letters, "/" separates words —
 * both become extra silence, mirroring the web version's parsing. */
export function renderMorseSequence(code: string, options: PlayOptions = {}): RenderedSequence {
  const { wpm = 15, farnsworthWpm, frequency = 600, volume = 0.25 } = options;
  const timing = timingForWpm(wpm, farnsworthWpm);

  const chunks: Int16Array[] = [];
  const symbolEvents: SymbolEvent[] = [];
  let elapsedMs = 0;
  let symbolIndex = 0;

  const tokens = code.trim().split("");
  for (const token of tokens) {
    if (token === "." || token === "-") {
      const durationMs = token === "." ? timing.ditMs : timing.dahMs;
      chunks.push(renderTone(frequency, durationMs, volume));
      symbolEvents.push({ symbol: token, index: symbolIndex++, fireAtMs: elapsedMs });
      elapsedMs += durationMs;
      chunks.push(renderSilence(timing.intraCharGapMs));
      elapsedMs += timing.intraCharGapMs;
    } else if (token === " ") {
      const extra = timing.interCharGapMs - timing.intraCharGapMs;
      chunks.push(renderSilence(extra));
      elapsedMs += extra;
    } else if (token === "/") {
      const extra = timing.wordGapMs - timing.intraCharGapMs;
      chunks.push(renderSilence(extra));
      elapsedMs += extra;
    }
  }

  const samples = concatSamples(chunks);
  const wav = encodeWav(samples, SAMPLE_RATE);

  return {
    base64: arrayBufferToBase64(wav),
    totalSamples: samples.length,
    sampleRate: SAMPLE_RATE,
    symbolEvents,
    totalMs: elapsedMs,
  };
}
