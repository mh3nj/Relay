import { MORSE_TO_CHAR } from "./morse";
import { getAudioContext } from "./audioPlayer";

export interface AudioDecodeResult {
  morse: string;
  text: string;
  confidence: number;
  unrecognized: string[];
}

export async function decodeMorseAudioFile(
  file: File,
  decodeMap: Record<string, string> = MORSE_TO_CHAR
): Promise<AudioDecodeResult> {
  const ctx = getAudioContext();
  if (!ctx) {
    throw new Error("WebAudio unavailable");
  }
  const arrayBuffer = await file.arrayBuffer();
  const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
  const channel = audioBuffer.getChannelData(0);
  const sampleRate = audioBuffer.sampleRate;

  // Frame size = 10ms
  const frameSamples = Math.max(1, Math.floor(sampleRate * 0.01));
  const frameCount = Math.floor(channel.length / frameSamples);
  const energies: number[] = [];
  let maxEnergy = 0;

  for (let i = 0; i < frameCount; i++) {
    let sumSq = 0;
    const start = i * frameSamples;
    for (let j = 0; j < frameSamples; j++) {
      const s = channel[start + j];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / frameSamples);
    energies.push(rms);
    if (rms > maxEnergy) maxEnergy = rms;
  }

  if (maxEnergy < 0.005) {
    return { morse: "", text: "", confidence: 0, unrecognized: [] };
  }

  const threshold = maxEnergy * 0.25;
  const runs: { active: boolean; frames: number }[] = [];
  let currentActive = energies[0] >= threshold;
  let count = 0;

  for (const e of energies) {
    const active = e >= threshold;
    if (active === currentActive) {
      count++;
    } else {
      if (count >= 2) {
        runs.push({ active: currentActive, frames: count });
      }
      currentActive = active;
      count = 1;
    }
  }
  if (count >= 2) runs.push({ active: currentActive, frames: count });

  const toneRuns = runs.filter((r) => r.active).map((r) => r.frames);
  if (toneRuns.length === 0) {
    return { morse: "", text: "", confidence: 0, unrecognized: [] };
  }

  const minTone = Math.min(...toneRuns);
  const maxTone = Math.max(...toneRuns);
  const ditDahCutoff = maxTone > minTone * 1.8 ? (minTone + maxTone) / 2 : minTone * 2;
  const estDit = toneRuns.filter((t) => t <= ditDahCutoff).reduce((a, b) => a + b, 0) /
    Math.max(1, toneRuns.filter((t) => t <= ditDahCutoff).length);

  const tokens: string[] = [];
  let currentChar = "";

  for (let i = 0; i < runs.length; i++) {
    const run = runs[i];
    if (run.active) {
      currentChar += run.frames <= ditDahCutoff ? "." : "-";
    } else {
      // Ignore leading/trailing silence
      if (i === 0 || i === runs.length - 1) continue;
      if (run.frames >= estDit * 5) {
        if (currentChar) {
          tokens.push(currentChar);
          currentChar = "";
        }
        tokens.push("/");
      } else if (run.frames >= estDit * 2.1) {
        if (currentChar) {
          tokens.push(currentChar);
          currentChar = "";
        }
      }
    }
  }
  if (currentChar) tokens.push(currentChar);

  const morse = tokens.join(" ");
  const unrecognized: string[] = [];
  let recognizedCount = 0;
  let totalSymbols = 0;

  const decodedWords: string[] = [];
  let wordBuf = "";

  for (const tok of tokens) {
    if (tok === "/") {
      if (wordBuf) {
        decodedWords.push(wordBuf);
        wordBuf = "";
      }
    } else {
      totalSymbols++;
      const ch = decodeMap[tok];
      if (ch) {
        recognizedCount++;
        wordBuf += ch;
      } else {
        unrecognized.push(tok);
        wordBuf += "?";
      }
    }
  }
  if (wordBuf) decodedWords.push(wordBuf);

  const text = decodedWords.join(" ");
  const confidence = totalSymbols > 0 ? Math.round((recognizedCount / totalSymbols) * 100) : 0;

  return { morse, text, confidence, unrecognized };
}
