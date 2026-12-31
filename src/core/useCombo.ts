import { useCallback, useRef, useState } from "react";

/**
 * Ported verbatim from the web app's src/features/games/hooks/useCombo.ts
 * — pure React hooks logic, no platform-specific code. Tracks a
 * consecutive-correct-answer streak plus the best streak reached this
 * run. Shared across Practice's timed modes and the mini-games so combo
 * scoring/feedback stays consistent instead of each screen reinventing
 * it slightly differently.
 */
export function useCombo() {
  const [combo, setCombo] = useState(0);
  const [best, setBest] = useState(0);
  const bestRef = useRef(0);

  const bump = useCallback(() => {
    setCombo((c) => {
      const next = c + 1;
      if (next > bestRef.current) {
        bestRef.current = next;
        setBest(next);
      }
      return next;
    });
  }, []);

  const reset = useCallback(() => setCombo(0), []);

  const resetAll = useCallback(() => {
    setCombo(0);
    setBest(0);
    bestRef.current = 0;
  }, []);

  return { combo, best, bump, reset, resetAll };
}
