import { SFX_PRESETS, wrongTones, type ToneSpec } from "./gameSfxEngine";
import { getAudioContext } from "./audioPlayer";

function playTones(tones: ToneSpec[], volume = 0.16): void {
  const ctx = getAudioContext();
  if (!ctx || tones.length === 0) return;
  const baseTime = ctx.currentTime + 0.005;

  for (const tone of tones) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const t0 = baseTime + tone.startOffsetSec;
    const t1 = t0 + tone.durationSec;
    const ramp = Math.min(0.012, tone.durationSec / 4);

    osc.frequency.setValueAtTime(tone.freqHz, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + ramp);
    gain.gain.setValueAtTime(volume, Math.max(t0 + ramp, t1 - ramp));
    gain.gain.linearRampToValueAtTime(0.0001, t1);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t1 + 0.01);
  }
}

export function playCorrectSfx(): void {
  playTones(SFX_PRESETS.correct(), 0.14);
}

export function playWrongSfx(): void {
  playTones(wrongTones(), 0.15);
}

export function playComboSfx(tier = 1): void {
  playTones(SFX_PRESETS.combo(tier), 0.14);
}

export function playHighScoreSfx(): void {
  playTones(SFX_PRESETS.highScore(), 0.16);
}

export function playGameOverSfx(): void {
  playTones(SFX_PRESETS.gameOver(), 0.14);
}
