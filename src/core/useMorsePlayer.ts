import { useCallback, useEffect, useRef, useState } from "react";
import { playMorse, stopMorse } from "./audioPlayer";
import type { PlayOptions } from "./audioEngine";

export function useMorsePlayer(wpm = 15, defaults?: Omit<PlayOptions, "wpm">) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeSymbolIndex, setActiveSymbolIndex] = useState<number>(-1);
  const stopHandleRef = useRef<(() => void) | null>(null);

  const stop = useCallback(() => {
    stopHandleRef.current?.();
    stopHandleRef.current = null;
    stopMorse();
    setIsPlaying(false);
    setActiveSymbolIndex(-1);
  }, []);

  const play = useCallback(
    (code: string, overrideOptions?: PlayOptions) => {
      stop();
      if (!code.trim()) return;
      setIsPlaying(true);
      setActiveSymbolIndex(-1);
      stopHandleRef.current = playMorse(
        code,
        {
          wpm,
          ...defaults,
          ...overrideOptions,
        },
        {
          onSymbol: (index) => setActiveSymbolIndex(index),
          onDone: () => {
            setIsPlaying(false);
            setActiveSymbolIndex(-1);
          },
        }
      );
    },
    [wpm, defaults, stop]
  );

  useEffect(() => stop, [stop]);

  return { play, stop, isPlaying, activeSymbolIndex };
}
