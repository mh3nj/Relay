import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Compass,
  Radio,
  Activity,
  Sliders,
  Play,
  Square,
  RotateCcw,
  CheckCircle2,
  Eye,
  Lightbulb,
  ArrowRight,
  Volume2,
} from "lucide-react";
import {
  ACADEMY_STAGES,
  QSO_SCENARIOS,
  classifyKeyPress,
  codeForWord,
  computeRhythmConsistency,
  computeStageProgress,
  computeTimingBreakdown,
  estimateKeyedWpm,
  evaluateQsoReply,
  type KeyPressClassification,
} from "@/core/academyEngine";
import { CHAR_TO_MORSE, KOCH_ORDER, morseToText, textToMorse } from "@/core/morse";
import { useLearnProgress } from "@/core/useLearnProgress";
import { useAudioDefaults } from "@/core/useAudioDefaults";
import { useMorsePlayer } from "@/core/useMorsePlayer";
import { getAudioContext, playMorse, stopMorse } from "@/core/audioPlayer";
import { playCorrectSfx, playWrongSfx } from "@/core/gameSfx";
import { useNavigation } from "@/core/navigation";
import { useShortcuts } from "@/core/ShortcutsContext";
import { isTypingTarget, matchesBinding } from "@/core/shortcuts";

type AcademyTab = "curriculum" | "keyer" | "qso" | "timing";

export function AcademyScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<AcademyTab>("curriculum");

  const tabs: { id: AcademyTab; label: string; icon: typeof Compass }[] = [
    { id: "curriculum", label: t("academy.tabs.curriculum"), icon: Compass },
    { id: "keyer", label: t("academy.tabs.keyer"), icon: Activity },
    { id: "qso", label: t("academy.tabs.qso"), icon: Radio },
    { id: "timing", label: t("academy.tabs.timing"), icon: Sliders },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
            {t("academy.title")}
          </h1>
          <p className="text-sm text-on-surface-variant max-w-xl">
            {t("academy.description")}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={t("academy.title")}
          className="grid grid-cols-2 sm:inline-flex sm:flex-nowrap shrink-0 gap-1.5 p-1 rounded-xl bg-surface-container border border-outline-variant/50 w-full sm:w-auto"
        >
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] ${
                  active
                    ? "bg-primary text-on-primary"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {tab === "curriculum" && <CurriculumStagePanel />}
      {tab === "keyer" && <KeyerStudioPanel />}
      {tab === "qso" && <QsoSimulatorPanel />}
      {tab === "timing" && <TimingLabPanel />}
    </div>
  );
}

function CurriculumStagePanel() {
  const { t } = useTranslation();
  const { progress, goToLesson } = useLearnProgress();
  const { symbolStats } = progress;
  const { navigate } = useNavigation();

  const totalMastered = useMemo(() => {
    return Object.values(symbolStats).filter(
      (s) => s.attempts >= 3 && s.correct / s.attempts >= 0.8
    ).length;
  }, [symbolStats]);

  return (
    <div className="space-y-5">
      <div className="bg-surface-container rounded-2xl border border-outline-variant/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-on-surface">
            {t("academy.curriculumOverviewTitle")}
          </h2>
          <p className="text-xs text-on-surface-variant">
            {t("academy.curriculumOverviewSummary", {
              mastered: totalMastered,
              total: KOCH_ORDER.length,
            })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate("practice")}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:opacity-90 transition cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <span>{t("academy.launchFocusedDrill")}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {ACADEMY_STAGES.map((stage) => {
          const summary = computeStageProgress(stage, symbolStats);
          const complete = summary.percent === 100;
          return (
            <section
              key={stage.id}
              className="bg-surface-container rounded-2xl border border-outline-variant/50 p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                    <span className="font-mono font-semibold text-primary tabular-nums">
                      0{stage.stageNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {stage.targetWpm} {t("progress.wpmLabel")}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {summary.masteredCount}/{summary.totalCount}
                    </span>
                    {complete && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-primary font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t("academy.stageMastered")}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-on-surface">{t(stage.titleKey)}</h3>
                  <p className="text-xs text-on-surface-variant">{t(stage.descriptionKey)}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      navigate("practice", {
                        focusChars: stage.characters,
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-primary/15 text-primary text-xs font-semibold hover:bg-primary/25 transition cursor-pointer whitespace-nowrap min-h-[40px]"
                  >
                    {t("academy.drillStage")}
                  </button>
                </div>
              </div>

              <div className="h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-300"
                  style={{ width: `${summary.percent}%` }}
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {stage.characters.map((ch) => {
                  const stat = symbolStats[ch];
                  const attempts = stat?.attempts ?? 0;
                  const acc = attempts > 0 && stat ? Math.round((stat.correct / attempts) * 100) : null;
                  const isMastered = attempts >= 3 && acc !== null && acc >= 80;
                  const kochIdx = KOCH_ORDER.indexOf(ch);
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => {
                        if (kochIdx >= 0) {
                          goToLesson(kochIdx);
                          navigate("learn");
                        } else {
                          navigate("practice", { focusChars: [ch] });
                        }
                      }}
                      title={`${ch} (${CHAR_TO_MORSE[ch] ?? ""})`}
                      className={`min-w-[56px] px-3 py-2 rounded-xl border text-center transition cursor-pointer ${
                        isMastered
                          ? "bg-primary/15 border-primary/50 text-on-surface"
                          : "bg-surface-container-low border-outline-variant/50 text-on-surface hover:border-primary/60"
                      }`}
                    >
                      <div className="text-sm font-bold leading-tight">{ch}</div>
                      <div className="font-mono text-[11px] text-primary leading-tight mt-0.5" dir="ltr">
                        {CHAR_TO_MORSE[ch] ?? ""}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function KeyerStudioPanel() {
  const { t } = useTranslation();
  const { shortcuts } = useShortcuts();
  const audioDefaults = useAudioDefaults();
  const [targetWpm, setTargetWpm] = useState(audioDefaults.wpm);
  const [keyerMode, setKeyerMode] = useState<"straight" | "paddle">("straight");
  const [isPressing, setIsPressing] = useState(false);
  const [morseStream, setMorseStream] = useState("");
  const [samples, setSamples] = useState<KeyPressClassification[]>([]);
  const [lastPulse, setLastPulse] = useState<KeyPressClassification | null>(null);

  const pressStartRef = useRef(0);
  const gapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sidetoneOscRef = useRef<OscillatorNode | null>(null);

  useEffect(() => {
    setTargetWpm(audioDefaults.wpm);
  }, [audioDefaults.wpm]);

  const timing = useMemo(() => computeTimingBreakdown(targetWpm), [targetWpm]);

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

  const startSidetone = useCallback(() => {
    const ctx = getAudioContext();
    if (!ctx || sidetoneOscRef.current) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(audioDefaults.frequency, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(Math.max(0.03, audioDefaults.volume), ctx.currentTime + 0.005);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    sidetoneOscRef.current = osc;
  }, [audioDefaults.frequency, audioDefaults.volume]);

  useEffect(() => {
    return () => {
      if (gapTimerRef.current) clearTimeout(gapTimerRef.current);
      if (wordTimerRef.current) clearTimeout(wordTimerRef.current);
      stopSidetone();
    };
  }, [stopSidetone]);

  const scheduleAutoSpacing = useCallback(() => {
    if (gapTimerRef.current) clearTimeout(gapTimerRef.current);
    if (wordTimerRef.current) clearTimeout(wordTimerRef.current);

    gapTimerRef.current = setTimeout(() => {
      setMorseStream((prev) => (prev && !prev.endsWith(" ") && !prev.endsWith("/") ? `${prev} ` : prev));
    }, Math.max(260, timing.interCharGapMs * 1.45));

    wordTimerRef.current = setTimeout(() => {
      setMorseStream((prev) => {
        const trimmed = prev.trimEnd();
        if (!trimmed || trimmed.endsWith("/")) return prev;
        return `${trimmed} / `;
      });
    }, Math.max(700, timing.wordGapMs * 1.65));
  }, [timing.interCharGapMs, timing.wordGapMs]);

  const recordSymbol = useCallback(
    (classification: KeyPressClassification) => {
      setLastPulse(classification);
      setSamples((prev) => [...prev.slice(-29), classification]);
      setMorseStream((prev) => `${prev}${classification.symbol}`);
      scheduleAutoSpacing();
    },
    [scheduleAutoSpacing]
  );

  const handleStraightDown = useCallback(() => {
    if (isPressing) return;
    if (gapTimerRef.current) clearTimeout(gapTimerRef.current);
    if (wordTimerRef.current) clearTimeout(wordTimerRef.current);
    setIsPressing(true);
    pressStartRef.current = Date.now();
    startSidetone();
  }, [isPressing, startSidetone]);

  const handleStraightUp = useCallback(() => {
    if (!isPressing) return;
    setIsPressing(false);
    stopSidetone();
    const duration = Math.max(15, Date.now() - pressStartRef.current);
    recordSymbol(classifyKeyPress(duration, targetWpm));
  }, [isPressing, recordSymbol, stopSidetone, targetWpm]);

  const sendPaddle = useCallback(
    (sym: "." | "-") => {
      if (gapTimerRef.current) clearTimeout(gapTimerRef.current);
      if (wordTimerRef.current) clearTimeout(wordTimerRef.current);
      const dur = sym === "." ? timing.ditMs : timing.dahMs;
      playMorse(sym, {
        wpm: targetWpm,
        frequency: audioDefaults.frequency,
        volume: audioDefaults.volume,
      });
      recordSymbol({
        symbol: sym,
        durationMs: dur,
        idealMs: dur,
        accuracyScore: 100,
        feedback: "spotOn",
      });
    },
    [audioDefaults.frequency, audioDefaults.volume, recordSymbol, targetWpm, timing.dahMs, timing.ditMs]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (isTypingTarget(e.target)) return;
      if (matchesBinding(e, shortcuts.transmit)) {
        e.preventDefault();
        handleStraightDown();
      } else if (matchesBinding(e, shortcuts.dot) || matchesBinding(e, shortcuts.dotAlt)) {
        e.preventDefault();
        sendPaddle(".");
      } else if (matchesBinding(e, shortcuts.dash) || matchesBinding(e, shortcuts.dashAlt)) {
        e.preventDefault();
        sendPaddle("-");
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (matchesBinding(e, shortcuts.transmit)) {
        e.preventDefault();
        handleStraightUp();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [handleStraightDown, handleStraightUp, sendPaddle, shortcuts]);

  const decodedText = useMemo(() => morseToText(morseStream), [morseStream]);
  const liveWpm = useMemo(() => estimateKeyedWpm(samples), [samples]);
  const rhythmPct = useMemo(() => computeRhythmConsistency(samples), [samples]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
      {/* Left 2 cols: Keyer Stage & Oscilloscope */}
      <section className="lg:col-span-2 bg-surface-container rounded-2xl border border-outline-variant/50 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-lg font-bold text-on-surface">{t("academy.keyer.title")}</h2>
            <p className="text-xs text-on-surface-variant">{t("academy.keyer.subtitle")}</p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-container-low border border-outline-variant/40">
            <button
              type="button"
              onClick={() => setKeyerMode("straight")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                keyerMode === "straight" ? "bg-primary text-on-primary" : "text-on-surface-variant"
              }`}
            >
              {t("academy.keyer.straightKey")}
            </button>
            <button
              type="button"
              onClick={() => setKeyerMode("paddle")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                keyerMode === "paddle" ? "bg-primary text-on-primary" : "text-on-surface-variant"
              }`}
            >
              {t("academy.keyer.iambicPaddle")}
            </button>
          </div>
        </div>

        {/* Live Timing Oscilloscope Strip */}
        <div className="rounded-xl bg-waveform-well border border-outline-variant/40 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="font-mono">{t("academy.keyer.pulseTrace")}</span>
            <span className="font-mono tabular-nums text-sky-300">
              {lastPulse
                ? `${lastPulse.symbol === "." ? "DIT" : "DAH"} · ${lastPulse.durationMs}ms (${lastPulse.accuracyScore}%)`
                : `1u = ${timing.ditMs}ms · 3u = ${timing.dahMs}ms`}
            </span>
          </div>

          <div className="h-20 flex items-center gap-1.5 overflow-x-auto px-2 rounded-lg bg-black/25">
            {samples.length === 0 ? (
              <span className="text-xs text-slate-300 mx-auto">
                {t("academy.keyer.emptyTrace")}
              </span>
            ) : (
              samples.slice(-18).map((s, idx) => {
                const widthPx = s.symbol === "." ? 18 : 48;
                const barColor =
                  s.accuracyScore >= 80
                    ? "bg-sky-400"
                    : s.accuracyScore >= 55
                      ? "bg-amber-400"
                      : "bg-rose-400";
                return (
                  <div
                    key={idx}
                    className="flex flex-col items-center gap-1 shrink-0"
                    title={`${s.durationMs}ms / ${s.idealMs}ms`}
                  >
                    <div
                      className={`h-6 rounded-md transition-all ${barColor}`}
                      style={{ width: widthPx }}
                    />
                    <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                      {s.durationMs}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Keying Surface */}
        {keyerMode === "straight" ? (
          <button
            type="button"
            onPointerDown={handleStraightDown}
            onPointerUp={handleStraightUp}
            onPointerLeave={() => {
              if (isPressing) handleStraightUp();
            }}
            className={`w-full min-h-[160px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-2 p-6 select-none transition cursor-pointer ${
              isPressing
                ? "border-primary bg-primary/15 scale-[0.99]"
                : "border-outline-variant bg-surface-container-low hover:border-primary/60"
            }`}
          >
            <span className="text-base font-bold text-on-surface">
              {isPressing ? t("academy.keyer.keyingActive") : t("academy.keyer.holdToKey")}
            </span>
            <span className="text-xs text-on-surface-variant font-mono">
              {t("academy.keyer.straightHint")}
            </span>
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => sendPaddle(".")}
              className="min-h-[140px] rounded-2xl border-2 border-outline-variant bg-surface-container-low hover:border-primary active:bg-primary/15 flex flex-col items-center justify-center gap-3 p-4 cursor-pointer transition"
            >
              <span className="w-5 h-5 rounded-full bg-primary" />
              <span className="text-sm font-bold text-on-surface">{t("learn.dot")} (.)</span>
            </button>
            <button
              type="button"
              onClick={() => sendPaddle("-")}
              className="min-h-[140px] rounded-2xl border-2 border-outline-variant bg-surface-container-low hover:border-primary active:bg-primary/15 flex flex-col items-center justify-center gap-3 p-4 cursor-pointer transition"
            >
              <span className="w-12 h-3 rounded-sm bg-primary" />
              <span className="text-sm font-bold text-on-surface">{t("learn.dash")} (-)</span>
            </button>
          </div>
        )}

        {/* Live Decoded Buffer */}
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-on-surface-variant">
              {t("academy.keyer.liveDecode")}
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setMorseStream((s) => (s.endsWith(" ") ? s : `${s} `))}
                className="px-2.5 py-1 rounded-lg bg-surface-container-high text-xs font-medium text-on-surface cursor-pointer"
              >
                {t("academy.keyer.letterGap")}
              </button>
              <button
                type="button"
                onClick={() => setMorseStream((s) => `${s.trimEnd()} / `)}
                className="px-2.5 py-1 rounded-lg bg-surface-container-high text-xs font-medium text-on-surface cursor-pointer"
              >
                {t("academy.keyer.wordGap")}
              </button>
              <button
                type="button"
                disabled={!morseStream.trim()}
                onClick={() =>
                  playMorse(morseStream, {
                    wpm: targetWpm,
                    frequency: audioDefaults.frequency,
                    volume: audioDefaults.volume,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/15 text-primary text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                <Volume2 className="w-3 h-3" />
                {t("common.play")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMorseStream("");
                  setSamples([]);
                  setLastPulse(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-container-high text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                {t("common.clear")}
              </button>
            </div>
          </div>

          <div className="font-mono text-sm text-primary min-h-[24px] break-all" dir="ltr">
            {morseStream || "···"}
          </div>
          <div className="text-xl font-bold text-on-surface min-h-[32px] tracking-wide">
            {decodedText || "—"}
          </div>
        </div>
      </section>

      {/* Right Col: Telemetry & Speed Control */}
      <aside className="bg-surface-container rounded-2xl border border-outline-variant/50 p-5 space-y-5">
        <h3 className="text-base font-bold text-on-surface">{t("academy.keyer.metricsTitle")}</h3>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-surface-container-low border border-outline-variant/40 p-3.5">
            <div className="text-xs text-on-surface-variant">{t("academy.keyer.actualSpeed")}</div>
            <div className="text-2xl font-bold text-primary tabular-nums mt-1">
              {liveWpm ?? "—"} <span className="text-xs font-normal">WPM</span>
            </div>
          </div>
          <div className="rounded-xl bg-surface-container-low border border-outline-variant/40 p-3.5">
            <div className="text-xs text-on-surface-variant">{t("academy.keyer.rhythmScore")}</div>
            <div className="text-2xl font-bold text-tertiary tabular-nums mt-1">
              {samples.length > 0 ? `${rhythmPct}%` : "—"}
            </div>
          </div>
        </div>

        <label className="block space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-on-surface">{t("academy.keyer.targetSpeed")}</span>
            <span className="font-mono font-bold text-primary tabular-nums">{targetWpm} WPM</span>
          </div>
          <input
            type="range"
            min={5}
            max={35}
            step={1}
            value={targetWpm}
            onChange={(e) => setTargetWpm(Number(e.target.value))}
            className="w-full accent-primary cursor-pointer"
          />
        </label>

        <div className="pt-3 border-t border-outline-variant/40 space-y-2 text-xs text-on-surface-variant">
          <div className="flex justify-between tabular-nums">
            <span>{t("learn.dot")} (1u)</span>
            <span className="font-mono text-on-surface">{timing.ditMs} ms</span>
          </div>
          <div className="flex justify-between tabular-nums">
            <span>{t("learn.dash")} (3u)</span>
            <span className="font-mono text-on-surface">{timing.dahMs} ms</span>
          </div>
          <div className="flex justify-between tabular-nums">
            <span>{t("academy.timing.letterGap")} (3u)</span>
            <span className="font-mono text-on-surface">{timing.interCharGapMs} ms</span>
          </div>
        </div>
      </aside>
    </div>
  );
}

function QsoSimulatorPanel() {
  const { t } = useTranslation();
  const audioDefaults = useAudioDefaults();
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [qrmNoise, setQrmNoise] = useState(0.15);
  const [stationWpm, setStationWpm] = useState(Math.min(20, Math.max(12, audioDefaults.wpm)));
  const [showIncoming, setShowIncoming] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [replyInput, setReplyInput] = useState("");
  const [isRxPlaying, setIsRxPlaying] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof evaluateQsoReply> | null>(null);

  const scenario = QSO_SCENARIOS[scenarioIdx];
  const incomingCode = useMemo(() => textToMorse(scenario.incomingText), [scenario.incomingText]);

  useEffect(() => {
    setShowIncoming(false);
    setShowHint(false);
    setReplyInput("");
    setResult(null);
    stopMorse();
    setIsRxPlaying(false);
  }, [scenarioIdx]);

  useEffect(() => {
    return () => stopMorse();
  }, []);

  const playIncoming = () => {
    if (isRxPlaying) {
      stopMorse();
      setIsRxPlaying(false);
      return;
    }
    setIsRxPlaying(true);
    playMorse(
      incomingCode,
      {
        wpm: stationWpm,
        frequency: audioDefaults.frequency,
        volume: audioDefaults.volume,
        noiseLevel: qrmNoise,
      },
      {
        onDone: () => setIsRxPlaying(false),
      }
    );
  };

  const handleSubmitReply = () => {
    if (!replyInput.trim()) return;
    const evalRes = evaluateQsoReply(scenario.expectedReply, replyInput);
    setResult(evalRes);
    if (evalRes.exact) {
      playCorrectSfx();
      const replyMorse = textToMorse(replyInput);
      playMorse(replyMorse, {
        wpm: stationWpm,
        frequency: audioDefaults.frequency + 120,
        volume: audioDefaults.volume,
      });
    } else {
      playWrongSfx();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
      <div className="lg:col-span-2 bg-surface-container rounded-2xl border border-outline-variant/50 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs text-primary font-mono font-semibold">
              DE {scenario.callsign}
            </div>
            <h2 className="text-lg font-bold text-on-surface">{t(scenario.titleKey)}</h2>
            <p className="text-xs text-on-surface-variant">{t(scenario.contextKey)}</p>
          </div>

          <button
            type="button"
            onClick={playIncoming}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer min-h-[40px] ${
              isRxPlaying
                ? "bg-error text-on-error"
                : "bg-primary text-on-primary hover:opacity-90"
            }`}
          >
            {isRxPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isRxPlaying ? t("common.stop") : t("academy.qso.listenTransmission")}</span>
          </button>
        </div>

        {/* Receiver Display */}
        <div className="rounded-xl bg-waveform-well border border-outline-variant/40 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono text-slate-300">
              {t("academy.qso.rxSignal")} · {stationWpm} WPM
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowIncoming((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 text-xs text-slate-100 hover:bg-white/20 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                {showIncoming ? t("academy.qso.hideRx") : t("academy.qso.revealRx")}
              </button>
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 text-xs text-amber-300 hover:bg-white/20 cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                {t("academy.qso.hint")}
              </button>
            </div>
          </div>

          {showIncoming ? (
            <div className="space-y-1">
              <div className="font-mono text-sm text-sky-300 font-semibold" dir="ltr">
                {scenario.incomingText}
              </div>
              <div className="font-mono text-xs text-slate-300 break-all" dir="ltr">
                {incomingCode}
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-300 py-2">
              {t("academy.qso.audioHiddenNotice")}
            </div>
          )}

          {showHint && (
            <div className="text-xs text-amber-300 pt-2 border-t border-white/15">
              {scenario.hintText}
            </div>
          )}
        </div>

        {/* Transmit Reply Form */}
        <div className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-on-surface">
              {t("academy.qso.yourReplyLabel")}
            </span>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={replyInput}
                onChange={(e) => setReplyInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSubmitReply();
                }}
                placeholder={scenario.expectedReply}
                className="flex-1 px-4 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/60 font-mono text-sm text-on-surface uppercase focus:outline-none focus:border-primary"
              />
              <button
                type="button"
                onClick={handleSubmitReply}
                className="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:opacity-90 transition cursor-pointer whitespace-nowrap min-h-[42px]"
              >
                {t("academy.qso.transmitReply")}
              </button>
            </div>
          </label>

          {result && (
            <div
              className={`rounded-xl p-4 border text-xs space-y-1 ${
                result.exact
                  ? "bg-primary/15 border-primary/40 text-on-surface"
                  : "bg-error-container/30 border-error/40 text-on-surface"
              }`}
            >
              <div className="font-bold flex items-center justify-between">
                <span>
                  {result.exact
                    ? t("academy.qso.contactConfirmed")
                    : t("academy.qso.partialCopy", { score: result.scorePct })}
                </span>
                <span className="font-mono tabular-nums">{result.scorePct}%</span>
              </div>
              {!result.exact && (
                <div className="text-on-surface-variant">
                  {t("academy.qso.expectedFormat")}:{" "}
                  <span className="font-mono text-on-surface">{scenario.expectedReply}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Col: Scenarios & Radio Band Controls */}
      <aside className="bg-surface-container rounded-2xl border border-outline-variant/50 p-5 space-y-5">
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-on-surface">{t("academy.qso.bandControls")}</h3>
          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs text-on-surface-variant">
              <span>{t("academy.qso.stationSpeed")}</span>
              <span className="font-mono text-primary tabular-nums">{stationWpm} WPM</span>
            </div>
            <input
              type="range"
              min={10}
              max={30}
              step={1}
              value={stationWpm}
              onChange={(e) => setStationWpm(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs text-on-surface-variant">
              <span>{t("academy.qso.qrmStatic")}</span>
              <span className="font-mono text-tertiary tabular-nums">
                {Math.round(qrmNoise * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.8}
              step={0.05}
              value={qrmNoise}
              onChange={(e) => setQrmNoise(Number(e.target.value))}
              className="w-full accent-tertiary cursor-pointer"
            />
          </label>
        </div>

        <div className="pt-3 border-t border-outline-variant/40 space-y-2">
          <h3 className="text-sm font-bold text-on-surface">{t("academy.qso.scenarioList")}</h3>
          <div className="space-y-1.5">
            {QSO_SCENARIOS.map((sc, idx) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setScenarioIdx(idx)}
                className={`w-full text-start px-3 py-2.5 rounded-xl border text-xs transition cursor-pointer flex items-center justify-between gap-2 ${
                  idx === scenarioIdx
                    ? "bg-primary/15 border-primary text-on-surface font-semibold"
                    : "bg-surface-container-low border-outline-variant/40 text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <span className="truncate">{t(sc.titleKey)}</span>
                <span className="font-mono text-[11px] text-primary shrink-0">{sc.callsign}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

function TimingLabPanel() {
  const { t } = useTranslation();
  const audioDefaults = useAudioDefaults();
  const [wpm, setWpm] = useState(18);
  const [farnsworth, setFarnsworth] = useState<number | null>(12);
  const [sampleText, setSampleText] = useState("CQ RELAY");

  const breakdown = useMemo(() => computeTimingBreakdown(wpm, farnsworth), [wpm, farnsworth]);
  const morseCode = useMemo(() => textToMorse(sampleText || "CQ"), [sampleText]);

  const { play, stop, isPlaying, activeSymbolIndex } = useMorsePlayer(wpm, {
    farnsworthWpm: farnsworth ?? undefined,
    frequency: audioDefaults.frequency,
    volume: audioDefaults.volume,
  });

  const flatSymbols = useMemo(
    () => morseCode.split("").filter((ch: string) => ch === "." || ch === "-"),
    [morseCode]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
      <section className="lg:col-span-2 bg-surface-container rounded-2xl border border-outline-variant/50 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-on-surface">{t("academy.timing.title")}</h2>
            <p className="text-xs text-on-surface-variant">{t("academy.timing.subtitle")}</p>
          </div>
          <button
            type="button"
            onClick={() => (isPlaying ? stop() : play(morseCode))}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer min-h-[40px] ${
              isPlaying ? "bg-error text-on-error" : "bg-primary text-on-primary"
            }`}
          >
            {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? t("common.stop") : t("common.play")}</span>
          </button>
        </div>

        {/* PARIS Proportional Timing Blocks */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: t("learn.dot"), units: "1u", ms: breakdown.ditMs },
            { label: t("learn.dash"), units: "3u", ms: breakdown.dahMs },
            { label: t("academy.timing.elementGap"), units: "1u", ms: breakdown.intraCharGapMs },
            { label: t("academy.timing.letterGap"), units: "3u+", ms: breakdown.interCharGapMs },
            { label: t("academy.timing.wordGap"), units: "7u+", ms: breakdown.wordGapMs },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl bg-surface-container-low border border-outline-variant/40 p-3.5 space-y-1"
            >
              <div className="text-[11px] text-on-surface-variant truncate">{item.label}</div>
              <div className="text-xl font-bold text-primary font-mono tabular-nums">
                {item.ms}ms
              </div>
              <div className="text-[11px] font-mono text-outline">{item.units}</div>
            </div>
          ))}
        </div>

        {/* Live Signal Strip */}
        <div className="rounded-xl bg-waveform-well border border-outline-variant/40 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <input
              type="text"
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value.slice(0, 24))}
              aria-label={t("academy.timing.samplePhrase")}
              className="bg-white/10 border border-white/20 rounded-lg px-3 py-1.5 text-sm font-mono text-slate-100 uppercase w-48 focus:outline-none focus:border-sky-400"
            />
            <span className="font-mono text-xs text-sky-300 tabular-nums">
              {codeForWord(sampleText.split(" ")[0] ?? "")}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 py-2" dir="ltr">
            {flatSymbols.map((sym: string, i: number) => {
              const active = isPlaying && activeSymbolIndex === i;
              return (
                <span
                  key={i}
                  className={`h-4 rounded-full transition-all ${sym === "-" ? "w-9" : "w-4"} ${
                    active ? "bg-amber-300 scale-125" : "bg-sky-400/80"
                  }`}
                />
              );
            })}
          </div>
        </div>
      </section>

      <aside className="bg-surface-container rounded-2xl border border-outline-variant/50 p-5 space-y-5">
        <h3 className="text-sm font-bold text-on-surface">{t("academy.timing.parameters")}</h3>
        <label className="block space-y-2">
          <div className="flex justify-between text-xs font-medium">
            <span>{t("settings.audioSettings.wpm")}</span>
            <span className="font-mono font-bold text-primary tabular-nums">{wpm} WPM</span>
          </div>
          <input
            type="range"
            min={5}
            max={40}
            step={1}
            value={wpm}
            onChange={(e) => {
              const next = Number(e.target.value);
              setWpm(next);
              if (farnsworth !== null && farnsworth > next) setFarnsworth(next);
            }}
            className="w-full accent-primary cursor-pointer"
          />
        </label>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span>{t("settings.audioSettings.farnsworth")}</span>
            <button
              type="button"
              onClick={() => setFarnsworth((f) => (f === null ? Math.min(12, wpm) : null))}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                farnsworth !== null
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container-high text-on-surface-variant"
              }`}
            >
              {farnsworth !== null ? `${farnsworth} WPM` : t("common.off")}
            </button>
          </div>
          {farnsworth !== null && (
            <input
              type="range"
              min={5}
              max={wpm}
              step={1}
              value={farnsworth}
              onChange={(e) => setFarnsworth(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          )}
        </div>

        <p className="text-xs text-on-surface-variant leading-relaxed">
          {t("settings.audioSettings.farnsworthHelp")}
        </p>
      </aside>
    </div>
  );
}
