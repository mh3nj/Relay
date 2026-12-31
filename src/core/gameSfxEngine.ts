/**
 * Pure synthesis for short "juice" chimes — correct/wrong/combo/high-score
 * cues used across Practice and Games. Distinct problem from
 * audioEngine.ts's Morse tone rendering: those tones are always
 * sequential (one dot/dash after another, silence between), so that
 * renderer just concatenates chunks. Chimes on web (gameSfx.ts)
 * schedule multiple oscillators that *overlap* in time (e.g. a
 * 3-note arpeggio with only 55ms between note starts but each note
 * lasting 130ms) directly on the WebAudio graph, which mixes them
 * for free. RN has no such graph — this module has to do that mixing
 * itself: render each note into the shared sample buffer at its
 * start offset, summing into whatever's already there, then clip.
 *
 * Kept pure and platform-independent (no expo-av) so it's unit-
 * testable here; gameSfx.ts is the thin native-playback wrapper.
 */

const SAMPLE_RATE = 44100;

export interface ToneSpec {
  freqHz: number;
  startOffsetSec: number;
  durationSec: number;
}

function sampleEnvelope(i: number, sampleCount: number, rampSamples: number): number {
  if (rampSamples <= 0) return 1;
  if (i < rampSamples) return i / rampSamples;
  if (i > sampleCount - rampSamples) return (sampleCount - i) / rampSamples;
  return 1;
}

/** Mixes a list of (possibly overlapping) tones into one Int16Array,
 * long enough to hold the latest tone's tail. Each tone gets its own
 * short fade in/out (same ~12ms ramp web's scheduleTone uses) so
 * overlapping notes don't click at their edges. Samples are summed
 * then clamped to the valid 16-bit range — audible clipping only if
 * many notes stack at full volume simultaneously, which none of this
 * app's chime presets do. */
export function mixTones(tones: ToneSpec[], volume: number): Int16Array {
  if (tones.length === 0) return new Int16Array(0);

  const totalSec = Math.max(...tones.map((t) => t.startOffsetSec + t.durationSec)) + 0.02;
  const totalSamples = Math.max(1, Math.round(totalSec * SAMPLE_RATE));
  const mix = new Float32Array(totalSamples);

  for (const tone of tones) {
    const startSample = Math.round(tone.startOffsetSec * SAMPLE_RATE);
    const sampleCount = Math.max(0, Math.round(tone.durationSec * SAMPLE_RATE));
    const rampSamples = Math.min(Math.floor(sampleCount / 4), Math.round(0.012 * SAMPLE_RATE));
    for (let i = 0; i < sampleCount; i++) {
      const globalIndex = startSample + i;
      if (globalIndex < 0 || globalIndex >= totalSamples) continue;
      const t = i / SAMPLE_RATE;
      const envelope = sampleEnvelope(i, sampleCount, rampSamples);
      mix[globalIndex] += Math.sin(2 * Math.PI * tone.freqHz * t) * volume * envelope;
    }
  }

  const out = new Int16Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, mix[i]));
    out[i] = Math.round(clamped * 32767);
  }
  return out;
}

/** Builds the tone list for a short ascending/descending chime, the
 * same shape as web's playChime: each frequency gets a 130ms note,
 * staggered 55ms apart, all sine waves unless overridden. */
export function chimeTones(freqs: number[], durationSec = 0.13, staggerSec = 0.055): ToneSpec[] {
  return freqs.map((freqHz, i) => ({
    freqHz,
    startOffsetSec: i * staggerSec,
    durationSec,
  }));
}

export const SFX_PRESETS = {
  /** Bright ascending two-note chime for a correct answer. */
  correct: () => chimeTones([880, 1318.51]),
  /** Short rising arpeggio whose pitch climbs with combo tier. */
  combo: (tier: number) => {
    const base = 660 + Math.min(tier, 8) * 44;
    return chimeTones([base, base * 1.25, base * 1.5]);
  },
  /** Full four-note fanfare for a new high score. */
  highScore: () => chimeTones([523.25, 659.25, 783.99, 1046.5]),
  /** Soft descending tone marking a run's end. */
  gameOver: () => chimeTones([440, 329.63]),
} as const;

/** Low descending two-note buzz for a wrong answer, distinct shape
 * from the chime presets above (no stagger, back-to-back notes). */
export function wrongTones(): ToneSpec[] {
  return [
    { freqHz: 220, startOffsetSec: 0, durationSec: 0.09 },
    { freqHz: 160, startOffsetSec: 0.09, durationSec: 0.14 },
  ];
}
