import { useEffect, useState } from "react";
import { getAudioDefaults, DEFAULT_AUDIO_DEFAULTS } from "./settingsStore";
import type { AudioDefaults } from "./settingsStore";

/**
 * Ported from the web app's src/hooks/useAudioDefaults.ts. Returns the
 * person's saved audio defaults (Settings > Audio & Timing) — wpm,
 * Farnsworth spacing, tone frequency, and volume — starting from the
 * built-in defaults and updating once the real stored values load.
 *
 * Prefer this wherever playback happens, same reasoning as web: wpm
 * alone reaching real playback while frequency/volume/Farnsworth got
 * silently discarded was the single biggest bug the web track found
 * (Settings phase). Building this in from Learn's first phase here
 * rather than retrofitting it later.
 */
export function useAudioDefaults(): AudioDefaults {
  const [defaults, setDefaults] = useState<AudioDefaults>(DEFAULT_AUDIO_DEFAULTS);

  useEffect(() => {
    let cancelled = false;
    void getAudioDefaults().then((d) => {
      if (!cancelled) setDefaults(d);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return defaults;
}
