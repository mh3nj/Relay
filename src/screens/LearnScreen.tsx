import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Play, Square, ChevronLeft, ChevronRight, Hand, Lightbulb, Sparkles } from "lucide-react";
import { CHAR_TO_MORSE, KOCH_ORDER, timingForWpm } from "@/core/morse";
import { classifyKeyPress, type KeyPressClassification } from "@/core/academyEngine";
import { getMnemonic } from "@/core/mnemonics";
import { useLearnProgress } from "@/core/useLearnProgress";
import { useMorsePlayer } from "@/core/useMorsePlayer";
import { useAudioDefaults } from "@/core/useAudioDefaults";
import { getAudioContext } from "@/core/audioPlayer";
import { playCorrectSfx, playWrongSfx } from "@/core/gameSfx";
import { getCharImageSrc } from "@/core/charImages";
import { useTheme } from "@/theme/ThemeContext";
import { LIGHT_THEMES } from "@/theme/palettes";
import { useShortcuts } from "@/core/ShortcutsContext";
import { isTypingTarget, matchesBinding } from "@/core/shortcuts";

type SlotStatus = "pending" | "correct";

export function LearnScreen() {
  const { t } = useTranslation();
  const { shortcuts } = useShortcuts();
  const {
    loaded,
    currentChar,
    lessonIndex,
    totalLessons,
    hasPrevious,
    hasNext,
    isLastLesson,
    readyToAdvance,
    currentCharStat,
    minAttemptsToAdvance,
    nextLesson,
    previousLesson,
    goToLesson,
    recordAttempt,
  } = useLearnProgress();

  const audioDefaults = useAudioDefaults();
  const { theme } = useTheme();
  const [sessionWpm, setSessionWpm] = useState(audioDefaults.wpm);
  const [lastPulse, setLastPulse] = useState<KeyPressClassification | null>(null);
  const [imgErrored, setImgErrored] = useState(false);

  useEffect(() => {
    setSessionWpm(audioDefaults.wpm);
  }, [audioDefaults.wpm]);

  useEffect(() => {
    setImgErrored(false);
  }, [currentChar, theme]);

  const { play, stop, isPlaying, activeSymbolIndex } = useMorsePlayer(sessionWpm, {
    frequency: audioDefaults.frequency,
    volume: audioDefaults.volume,
    farnsworthWpm: audioDefaults.farnsworthWpm ?? undefined,
  });

  const code = CHAR_TO_MORSE[currentChar] ?? "";
  const mnemonic = getMnemonic(currentChar);
  const target = code.split("");

  const [slotStatus, setSlotStatus] = useState<SlotStatus[]>(() => target.map(() => "pending"));
  const [errorFlash, setErrorFlash] = useState(false);
  const [isPressing, setIsPressing] = useState(false);

  const slotRef = useRef(slotStatus);
  slotRef.current = slotStatus;
  const pressStartRef = useRef(0);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sidetoneOscRef = useRef<OscillatorNode | null>(null);

  useEffect(() => {
    setSlotStatus(code.split("").map(() => "pending"));
    setErrorFlash(false);
  }, [code]);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      if (sidetoneOscRef.current) {
        try {
          sidetoneOscRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const timing = timingForWpm(sessionWpm, audioDefaults.farnsworthWpm ?? undefined);
  const threshold = (timing.ditMs + timing.dahMs) / 2;

  const startSidetone = useCallback(() => {
    const ctx = getAudioContext();
    if (!ctx || sidetoneOscRef.current) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(audioDefaults.frequency, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(Math.max(0.02, audioDefaults.volume), ctx.currentTime + 0.005);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    sidetoneOscRef.current = osc;
  }, [audioDefaults.frequency, audioDefaults.volume]);

  const stopSidetone = useCallback(() => {
    const osc = sidetoneOscRef.current;
    if (!osc) return;
    sidetoneOscRef.current = null;
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // ignore
    }
  }, []);

  const submitSymbol = useCallback(
    (symbol: "." | "-") => {
      if (errorFlash) return;
      const prev = slotRef.current;
      const filledCount = prev.filter((s) => s === "correct").length;
      const expected = target[filledCount];

      if (symbol === expected) {
        const next: SlotStatus[] = [...prev];
        next[filledCount] = "correct";
        setSlotStatus(next);
        if (filledCount + 1 === target.length) {
          playCorrectSfx();
          recordAttempt(currentChar, true);
          if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
          resetTimerRef.current = setTimeout(() => {
            setSlotStatus(target.map(() => "pending"));
          }, 800);
        }
      } else {
        setErrorFlash(true);
        playWrongSfx();
        recordAttempt(currentChar, false);
        if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
        resetTimerRef.current = setTimeout(() => {
          setErrorFlash(false);
          setSlotStatus(target.map(() => "pending"));
        }, 550);
      }
    },
    [currentChar, errorFlash, recordAttempt, target]
  );

  const handleKeyDownPress = useCallback(() => {
    if (isPressing) return;
    setIsPressing(true);
    pressStartRef.current = Date.now();
    startSidetone();
  }, [isPressing, startSidetone]);

  const handleKeyUpRelease = useCallback(() => {
    if (!isPressing) return;
    setIsPressing(false);
    stopSidetone();
    const duration = Math.max(15, Date.now() - pressStartRef.current);
    const pulse = classifyKeyPress(duration, sessionWpm);
    setLastPulse(pulse);
    submitSymbol(duration < threshold ? "." : "-");
  }, [isPressing, sessionWpm, stopSidetone, submitSymbol, threshold]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (isTypingTarget(e.target)) return;
      if (matchesBinding(e, shortcuts.transmit)) {
        e.preventDefault();
        handleKeyDownPress();
      } else if (matchesBinding(e, shortcuts.dot) || matchesBinding(e, shortcuts.dotAlt)) {
        e.preventDefault();
        submitSymbol(".");
      } else if (matchesBinding(e, shortcuts.dash) || matchesBinding(e, shortcuts.dashAlt)) {
        e.preventDefault();
        submitSymbol("-");
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (matchesBinding(e, shortcuts.transmit)) {
        e.preventDefault();
        handleKeyUpRelease();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [handleKeyDownPress, handleKeyUpRelease, shortcuts, submitSymbol]);

  if (!loaded) {
    return (
      <div className="py-20 text-center text-on-surface-variant">{t("learn.loadingProgress")}</div>
    );
  }

  const pct = Math.round(((lessonIndex + 1) / totalLessons) * 100);
  const correctCount = currentCharStat?.correct ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">{t("learn.title")}</h1>
        <p className="text-sm text-on-surface-variant">{t("learn.description")}</p>
      </div>

      {/* Progress Bar + Koch Jump Strip */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-4 space-y-3">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-on-surface-variant uppercase tracking-wider">{t("learn.progress")}</span>
          <span className="text-primary font-mono">
            {lessonIndex + 1} / {totalLessons} ({pct}%)
          </span>
        </div>
        <div className="h-2 rounded-full bg-surface-container-highest overflow-hidden">
          <div className="h-full bg-primary transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {KOCH_ORDER.map((ch, idx) => {
            const isCurrent = idx === lessonIndex;
            const unlocked = idx <= lessonIndex;
            return (
              <button
                key={ch}
                type="button"
                onClick={() => goToLesson(idx)}
                className={`w-7 h-7 rounded-md text-xs font-bold transition cursor-pointer ${
                  isCurrent
                    ? "bg-primary text-on-primary"
                    : unlocked
                      ? "bg-surface-container-high text-on-surface hover:border-primary border border-outline-variant/50"
                      : "bg-surface-container-low text-on-surface-variant/50 hover:text-on-surface-variant border border-outline-variant/20"
                }`}
                title={`${ch} (${CHAR_TO_MORSE[ch]})`}
              >
                {ch}
              </button>
            );
          })}
        </div>
      </section>

      {lessonIndex === 0 && (
        <div className="rounded-xl bg-surface-container border border-outline-variant/40 p-4 text-xs text-on-surface-variant leading-relaxed">
          {t("learn.masteryGate.kochExplainer")}
        </div>
      )}

      {/* Character Hero & Signal Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 flex flex-col items-center justify-center text-center gap-4">
          <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            {t("learn.character")}
          </span>
          {(() => {
            const imgSrc = getCharImageSrc(currentChar, LIGHT_THEMES.has(theme));
            if (imgSrc && !imgErrored) {
              return (
                <div className="flex items-center justify-center gap-5">
                  <img
                    src={imgSrc}
                    alt={currentChar}
                    onError={() => setImgErrored(true)}
                    className="h-32 w-auto object-contain rounded-xl"
                  />
                  <div className="text-6xl font-bold text-primary leading-none">{currentChar}</div>
                </div>
              );
            }
            return <div className="text-7xl font-bold text-primary leading-none">{currentChar}</div>;
          })()}
          <div className="flex items-center gap-2.5 py-2">
            {target.map((sym, i) => {
              const active = isPlaying && activeSymbolIndex === i;
              return sym === "." ? (
                <span
                  key={i}
                  className={`w-4 h-4 rounded-full transition-transform ${
                    active ? "bg-tertiary scale-125" : "bg-primary"
                  }`}
                />
              ) : (
                <span
                  key={i}
                  className={`w-11 h-4 rounded-full transition-transform ${
                    active ? "bg-tertiary scale-110" : "bg-primary"
                  }`}
                />
              );
            })}
          </div>
          <div className="font-mono text-lg text-on-surface-variant tracking-widest">{code}</div>
        </section>

        <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-on-surface">{t("learn.signalAnalysis")}</h2>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-on-surface-variant">
                <span className="font-mono tabular-nums">{sessionWpm} WPM</span>
                <input
                  type="range"
                  min={5}
                  max={35}
                  step={1}
                  value={sessionWpm}
                  onChange={(e) => setSessionWpm(Number(e.target.value))}
                  aria-label={t("settings.audioSettings.wpm")}
                  className="w-20 accent-primary cursor-pointer"
                />
              </label>
              <span className="text-xs font-mono text-on-surface-variant tabular-nums">
                {t("learn.unitTiming", { ms: Math.round(timing.ditMs), wpm: sessionWpm })}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-waveform-well border border-outline-variant/40 p-5 space-y-3">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase tracking-widest">
              <span>{t("learn.start")}</span>
              <span>{t("learn.signal")}</span>
              <span>{t("learn.end")}</span>
            </div>
            <div className="flex items-center justify-center gap-2 min-h-[56px] flex-wrap">
              {target.map((sym, i) => {
                const active = isPlaying && activeSymbolIndex === i;
                return (
                  <div
                    key={i}
                    className={`h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold transition-all ${
                      sym === "." ? "w-8" : "w-20"
                    } ${
                      active
                        ? "bg-amber-400 text-slate-950 scale-105 shadow-lg"
                        : "bg-sky-400/20 text-sky-200 border border-sky-400/40"
                    }`}
                  >
                    {sym === "." ? "•" : "−"}
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-slate-300 text-center">
              {target.length === 1
                ? t("learn.oneUnitDuration")
                : t("learn.unitsWithGap", { count: target.length })}
            </p>
          </div>

          <button
            type="button"
            onClick={() => (isPlaying ? stop() : play(code))}
            className={`w-full py-3 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer ${
              isPlaying
                ? "bg-error text-on-error"
                : "bg-primary text-on-primary hover:opacity-90"
            }`}
          >
            {isPlaying ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? t("learn.stopPlayback") : t("learn.playAudio")}</span>
          </button>
        </section>
      </div>

      {/* Transmission Practice */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-on-surface">{t("learn.transmissionPractice")}</h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant font-mono">
            {lastPulse && (
              <span className="text-primary tabular-nums">
                {lastPulse.symbol === "." ? "DIT" : "DAH"} · {lastPulse.durationMs}ms ({lastPulse.accuracyScore}%)
              </span>
            )}
            <span>
              {t("learn.spaceToKey")} · {t("learn.ctrlKeyHint")}
            </span>
          </div>
        </div>

        <button
          type="button"
          onPointerDown={handleKeyDownPress}
          onPointerUp={handleKeyUpRelease}
          onPointerLeave={() => {
            if (isPressing) handleKeyUpRelease();
          }}
          className={`w-full min-h-[140px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-3 p-5 transition select-none cursor-pointer ${
            errorFlash
              ? "border-error bg-error/10 animate-shake"
              : isPressing
                ? "border-primary bg-primary/10"
                : "border-outline-variant bg-surface hover:border-primary/60"
          }`}
        >
          <Hand className="w-8 h-8 text-outline" />
          <span className="text-sm text-on-surface-variant">{t("learn.tapToTransmit", { char: currentChar })}</span>

          <div className="flex items-center gap-2 mt-1">
            {target.map((sym, i) => (
              <span
                key={i}
                className={`h-3 rounded-full border transition-colors ${sym === "-" ? "w-10" : "w-4"} ${
                  errorFlash
                    ? "bg-error border-error"
                    : slotStatus[i] === "correct"
                      ? "bg-primary border-primary"
                      : "bg-surface-container-high border-outline-variant"
                }`}
              />
            ))}
          </div>
        </button>

        <div className="grid grid-cols-2 gap-4">
          <button
            type="button"
            disabled={errorFlash}
            onClick={() => submitSymbol(".")}
            className="h-14 rounded-xl border-2 border-dashed border-outline-variant bg-surface hover:border-primary flex items-center justify-center gap-2.5 font-semibold text-sm text-on-surface transition cursor-pointer"
          >
            <span className="w-3 h-3 rounded-full bg-primary" />
            <span>{t("learn.dot")}</span>
          </button>
          <button
            type="button"
            disabled={errorFlash}
            onClick={() => submitSymbol("-")}
            className="h-14 rounded-xl border-2 border-dashed border-outline-variant bg-surface hover:border-primary flex items-center justify-center gap-2.5 font-semibold text-sm text-on-surface transition cursor-pointer"
          >
            <span className="w-7 h-2 rounded-sm bg-primary" />
            <span>{t("learn.dash")}</span>
          </button>
        </div>
      </section>

      {/* Mnemonic */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-3">
        <div className="flex items-center gap-2 text-tertiary">
          <Lightbulb className="w-4 h-4" />
          <h2 className="text-sm font-bold uppercase tracking-wider">{t("learn.mnemonic")}</h2>
        </div>
        <p className="text-sm text-on-surface">
          {t(`mnemonics.${currentChar}.hint`, { defaultValue: mnemonic.hint })}
        </p>
        {mnemonic.examples.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
            <span className="font-semibold">{t("learn.examples")}:</span>
            {mnemonic.examples.map((ex) => (
              <span
                key={ex}
                className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface font-medium"
              >
                {ex}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Lesson Nav + Mastery Gate */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <button
          type="button"
          disabled={!hasPrevious}
          onClick={previousLesson}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-outline-variant text-sm font-semibold text-on-surface disabled:opacity-40 hover:bg-surface-container-high transition cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>{t("common.previous")}</span>
        </button>

        <div className="text-center text-xs text-on-surface-variant flex items-center justify-center gap-1.5">
          {readyToAdvance && <Sparkles className="w-4 h-4 text-primary" />}
          <span>
            {readyToAdvance
              ? t("learn.masteryGate.readyHint")
              : t("learn.masteryGate.progress", {
                  correct: correctCount,
                  needed: minAttemptsToAdvance,
                })}
          </span>
        </div>

        <button
          type="button"
          disabled={!hasNext || isLastLesson}
          onClick={nextLesson}
          className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold disabled:opacity-40 hover:opacity-90 transition cursor-pointer disabled:cursor-not-allowed"
        >
          <span>{t("learn.nextCharacter")}</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </section>
    </div>
  );
}
