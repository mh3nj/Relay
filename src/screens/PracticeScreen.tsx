import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Play, Square, RotateCcw, Volume2, X, Delete } from "lucide-react";
import { CHAR_TO_MORSE, KOCH_ORDER, timingForWpm } from "@/core/morse";
import { pickWeightedChar } from "@/core/practiceEngine";
import { getMorseTree, isPrefix, walkTree, type MorseNode } from "@/core/morseTree";
import { layoutTree, treeLayoutHeight, treeLayoutWidth } from "@/core/treeLayout";
import { useLearnProgress } from "@/core/useLearnProgress";
import { useSessionStats } from "@/core/useSessionStats";
import { useMorsePlayer } from "@/core/useMorsePlayer";
import { useAudioDefaults } from "@/core/useAudioDefaults";
import { useNavigation } from "@/core/navigation";
import { getAudioContext } from "@/core/audioPlayer";
import { playCorrectSfx, playWrongSfx } from "@/core/gameSfx";
import { appendSessionLog, addPracticeSeconds } from "@/core/sessionLog";
import { awardXp, XP_REWARDS } from "@/core/xp";
import type { SymbolStat } from "@/core/types";
import { useShortcuts } from "@/core/ShortcutsContext";
import { isTypingTarget, matchesBinding } from "@/core/shortcuts";

type PracticeMode =
  | "tree"
  | "hear"
  | "read"
  | "translate"
  | "flashcards"
  | "speed"
  | "endless"
  | "memory";

interface DrillProps {
  pool: string[];
  stats: Record<string, SymbolStat>;
  onAnswer: (char: string, correct: boolean, actualChar?: string) => void;
}

function MorseTreeExplorer() {
  const { t } = useTranslation();
  const { shortcuts } = useShortcuts();
  const [active, setActive] = useState(false);
  const [path, setPath] = useState("");
  const [bounce, setBounce] = useState(false);
  const [stats, setStats] = useState({ correct: 0, incorrect: 0, streak: 0, bestStreak: 0 });
  const treeRef = useRef(getMorseTree());
  const bounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentNode = path ? walkTree(treeRef.current, path) : treeRef.current;
  const currentChar = currentNode?.char ?? null;

  const navigate = useCallback(
    (input: "." | "-") => {
      if (!active) return;
      const nextPath = path + input;
      const node = walkTree(treeRef.current, nextPath);
      if (node) {
        setPath(nextPath);
        setBounce(false);
        if (node.char) {
          playCorrectSfx();
          setStats((p) => ({
            correct: p.correct + 1,
            incorrect: p.incorrect,
            streak: p.streak + 1,
            bestStreak: Math.max(p.bestStreak, p.streak + 1),
          }));
        }
        return;
      }
      if (isPrefix(nextPath)) {
        setPath(nextPath);
        setBounce(false);
        return;
      }
      setBounce(true);
      playWrongSfx();
      setStats((p) => ({ ...p, incorrect: p.incorrect + 1, streak: 0 }));
      if (bounceTimerRef.current) clearTimeout(bounceTimerRef.current);
      bounceTimerRef.current = setTimeout(() => {
        setBounce(false);
        setPath("");
      }, 600);
    },
    [active, path]
  );

  const stepBack = useCallback(() => {
    if (!active || !path) return;
    setBounce(false);
    setPath((p) => p.slice(0, -1));
  }, [active, path]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!active) return;
      if (isTypingTarget(e.target)) return;
      if (matchesBinding(e, shortcuts.dot) || matchesBinding(e, shortcuts.dotAlt)) {
        e.preventDefault();
        navigate(".");
      } else if (matchesBinding(e, shortcuts.dash) || matchesBinding(e, shortcuts.dashAlt)) {
        e.preventDefault();
        navigate("-");
      } else if (matchesBinding(e, shortcuts.backspace)) {
        e.preventDefault();
        stepBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, navigate, shortcuts, stepBack]);

  useEffect(() => {
    return () => {
      if (bounceTimerRef.current) clearTimeout(bounceTimerRef.current);
    };
  }, []);

  const laid = useMemo(() => (active ? layoutTree(treeRef.current, 720, 400, 44) : []), [active]);
  const svgW = active ? Math.max(720, treeLayoutWidth(laid)) : 720;
  const svgH = active ? Math.min(400, treeLayoutHeight(laid)) : 200;

  const pathSet = new Set<string>([""]);
  {
    let acc = "";
    for (const sym of path) {
      acc += sym;
      pathSet.add(acc);
    }
  }
  const validCodes = useMemo(() => new Set(Object.values(CHAR_TO_MORSE)), []);
  const findLaid = (n: MorseNode | null) => laid.find((l) => l.node === n);

  const totalAttempts = stats.correct + stats.incorrect;
  const accuracy = totalAttempts > 0 ? Math.round((stats.correct / totalAttempts) * 100) : 0;

  return (
    <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-bold text-on-surface">{t("practice.modes.morseTree.title")}</h2>
        {active ? (
          <button
            type="button"
            onClick={() => {
              setActive(false);
              setPath("");
              setBounce(false);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-error text-on-error text-xs font-semibold cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
            <span>{t("common.stop")}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setActive(true);
              setPath("");
              setBounce(false);
              setStats({ correct: 0, incorrect: 0, streak: 0, bestStreak: 0 });
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{t("common.start")}</span>
          </button>
        )}
      </div>

      {active && (
        <div className="flex flex-wrap justify-center gap-4 text-xs text-on-surface-variant">
          <span>
            {t("practice.modes.morseTree.correct")}: <strong className="text-primary">{stats.correct}</strong>
          </span>
          <span>
            {t("practice.modes.morseTree.incorrect")}: <strong className="text-error">{stats.incorrect}</strong>
          </span>
          <span>
            {t("practice.modes.morseTree.accuracy")}:{" "}
            <strong className={accuracy >= 80 ? "text-primary" : "text-tertiary"}>{accuracy}%</strong>
          </span>
          <span>
            {t("practice.modes.morseTree.streak")}: <strong className="text-primary">{stats.streak}</strong>
          </span>
        </div>
      )}

      {!active ? (
        <div className="h-44 flex items-center justify-center rounded-xl bg-surface-container-low border border-outline-variant/40 text-sm text-on-surface-variant">
          {t("practice.modes.morseTree.idle")}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-waveform-well border border-outline-variant/40 p-2">
          <svg width={svgW} height={svgH} className="mx-auto block">
            {laid.map((ln) =>
              ([ln.node.dot, ln.node.dash] as (MorseNode | null)[]).map((child, idx) => {
                if (!child) return null;
                const cl = findLaid(child);
                if (!cl) return null;
                const onPathLine = pathSet.has(ln.node.path) && pathSet.has(child.path);
                return (
                  <line
                    key={`${ln.node.path}-${idx}`}
                    x1={ln.x}
                    y1={ln.y}
                    x2={cl.x}
                    y2={cl.y}
                    stroke={onPathLine ? "#38bdf8" : "#475569"}
                    strokeWidth={onPathLine ? 2.5 : 1.25}
                  />
                );
              })
            )}
            {laid.map((ln) => {
              const isOnPath = pathSet.has(ln.node.path);
              const isCurrent = ln.node.path === path;
              const radius = isCurrent ? 21 : 16;
              const fill = isCurrent
                ? "#38bdf8"
                : isOnPath
                  ? "#1e293b"
                  : ln.node.char
                    ? "#334155"
                    : "#0f172a";
              const label = isCurrent
                ? (ln.node.char ?? "?")
                : ln.node.char
                  ? ln.node.char
                  : validCodes.has(ln.node.path)
                    ? "?"
                    : "";
              return (
                <g
                  key={ln.node.path || "root"}
                  onClick={() => {
                    setBounce(false);
                    setPath(ln.node.path);
                  }}
                  className="cursor-pointer"
                >
                  <circle
                    cx={ln.x}
                    cy={ln.y}
                    r={radius}
                    fill={fill}
                    stroke={isCurrent ? "#bae6fd" : isOnPath ? "#38bdf8" : "#475569"}
                    strokeWidth={isCurrent ? 2.5 : 1.25}
                  />
                  {label && (
                    <text
                      x={ln.x}
                      y={ln.y + 4}
                      textAnchor="middle"
                      fontSize={isCurrent ? 13 : 10}
                      fontWeight="700"
                      fill={isCurrent ? "#0f172a" : "#f1f5f9"}
                    >
                      {label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {active && bounce && (
        <p className="text-center text-sm font-bold text-error">{t("practice.modes.morseTree.deadEnd")}</p>
      )}

      {active && (
        <div className="space-y-3 text-center">
          <div className="text-sm font-mono text-on-surface-variant">
            {t("practice.modes.morseTree.path")}:{" "}
            <strong className="text-on-surface">
              {path ? path.split("").map((s) => (s === "." ? "•" : "−")).join(" ") : "⏺"}
            </strong>
            {currentChar ? (
              <span className="text-primary font-bold">
                {t("practice.modes.morseTree.pathEquals", { char: currentChar })}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate(".")}
              className="w-24 h-12 rounded-xl border-2 border-dashed border-outline-variant bg-surface hover:border-primary flex items-center justify-center gap-2 font-bold text-on-surface cursor-pointer"
            >
              <span className="w-3 h-3 rounded-full bg-primary" />
              <span>•</span>
            </button>
            <button
              type="button"
              onClick={() => navigate("-")}
              className="w-24 h-12 rounded-xl border-2 border-dashed border-outline-variant bg-surface hover:border-primary flex items-center justify-center gap-2 font-bold text-on-surface cursor-pointer"
            >
              <span className="w-6 h-2 rounded-sm bg-primary" />
              <span>−</span>
            </button>
            <button
              type="button"
              disabled={!path}
              onClick={stepBack}
              title={t("practice.modes.morseTree.stepBack")}
              aria-label={t("practice.modes.morseTree.stepBack")}
              className="h-12 px-4 rounded-xl border border-outline-variant bg-surface-container-high hover:border-primary disabled:opacity-40 inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface cursor-pointer disabled:cursor-not-allowed"
            >
              <Delete className="w-4 h-4" />
              <span>{t("practice.modes.morseTree.stepBack")}</span>
            </button>
          </div>
          <p className="text-xs text-on-surface-variant">{t("practice.modes.morseTree.hint")}</p>
        </div>
      )}
    </div>
  );
}

function HearAndType({ pool, stats, onAnswer }: DrillProps) {
  const { t } = useTranslation();
  const audioDefaults = useAudioDefaults();
  const { play } = useMorsePlayer(audioDefaults.wpm, {
    frequency: audioDefaults.frequency,
    volume: audioDefaults.volume,
    farnsworthWpm: audioDefaults.farnsworthWpm ?? undefined,
  });
  const [target, setTarget] = useState(() => pickWeightedChar(pool, stats));
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; answer: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const playTarget = useCallback(
    (ch: string) => {
      play(CHAR_TO_MORSE[ch] ?? "");
    },
    [play]
  );

  useEffect(() => {
    const id = setTimeout(() => playTarget(target), 120);
    return () => clearTimeout(id);
  }, [target, playTarget]);

  const submit = (val: string) => {
    const ch = val.trim().toUpperCase().slice(-1);
    if (!ch || feedback) return;
    const ok = ch === target;
    if (ok) playCorrectSfx();
    else playWrongSfx();
    onAnswer(target, ok, ch);
    setFeedback({ ok, answer: target });
    setInput(ch);
    setTimeout(() => {
      const next = pickWeightedChar(pool, stats, target);
      setTarget(next);
      setInput("");
      setFeedback(null);
      inputRef.current?.focus();
    }, 850);
  };

  return (
    <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 flex flex-col items-center gap-5 text-center">
      <p className="text-sm text-on-surface-variant">{t("practice.hearAndType.instructions")}</p>

      <button
        type="button"
        onClick={() => playTarget(target)}
        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-primary text-on-primary font-semibold text-sm hover:opacity-90 transition cursor-pointer"
      >
        <Volume2 className="w-4 h-4" />
        <span>{t("practice.hearAndType.replay")}</span>
      </button>

      <input
        ref={inputRef}
        type="text"
        value={input}
        autoFocus
        onChange={(e) => submit(e.target.value)}
        placeholder={t("practice.hearAndType.inputPlaceholderShort")}
        className={`w-28 h-20 text-center text-3xl font-bold uppercase rounded-2xl bg-surface border-2 outline-none transition ${
          feedback
            ? feedback.ok
              ? "border-primary text-primary"
              : "border-error text-error"
            : "border-outline-variant text-on-surface focus:border-primary"
        }`}
      />

      {feedback && (
        <p className={`text-sm font-semibold ${feedback.ok ? "text-primary" : "text-error"}`}>
          {feedback.ok
            ? t("practice.hearAndType.correct")
            : t("practice.hearAndType.incorrect", { answer: feedback.answer })}
        </p>
      )}
    </div>
  );
}

function ReadAndType({ pool, stats, onAnswer }: DrillProps) {
  const { t } = useTranslation();
  const [target, setTarget] = useState(() => pickWeightedChar(pool, stats));
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; answer: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const code = CHAR_TO_MORSE[target] ?? "";

  const submit = (val: string) => {
    const ch = val.trim().toUpperCase().slice(-1);
    if (!ch || feedback) return;
    const ok = ch === target;
    if (ok) playCorrectSfx();
    else playWrongSfx();
    onAnswer(target, ok, ch);
    setFeedback({ ok, answer: target });
    setInput(ch);
    setTimeout(() => {
      setTarget(pickWeightedChar(pool, stats, target));
      setInput("");
      setFeedback(null);
      inputRef.current?.focus();
    }, 800);
  };

  return (
    <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 flex flex-col items-center gap-5 text-center">
      <p className="text-sm text-on-surface-variant">{t("practice.readAndType.instructions")}</p>

      <div className="px-8 py-5 rounded-2xl bg-waveform-well border border-outline-variant/40 font-mono text-4xl tracking-widest text-primary font-bold">
        {code}
      </div>

      <input
        ref={inputRef}
        type="text"
        value={input}
        autoFocus
        onChange={(e) => submit(e.target.value)}
        placeholder={t("practice.readAndType.inputPlaceholderShort")}
        className={`w-28 h-20 text-center text-3xl font-bold uppercase rounded-2xl bg-surface border-2 outline-none transition ${
          feedback
            ? feedback.ok
              ? "border-primary text-primary"
              : "border-error text-error"
            : "border-outline-variant text-on-surface focus:border-primary"
        }`}
      />

      {feedback && (
        <p className={`text-sm font-semibold ${feedback.ok ? "text-primary" : "text-error"}`}>
          {feedback.ok
            ? t("practice.hearAndType.correct")
            : t("practice.hearAndType.incorrect", { answer: feedback.answer })}
        </p>
      )}
    </div>
  );
}

function TranslateDrill({ pool, stats, onAnswer }: DrillProps) {
  const { t } = useTranslation();
  const { shortcuts } = useShortcuts();
  const audioDefaults = useAudioDefaults();
  const [target, setTarget] = useState(() => pickWeightedChar(pool, stats));
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState<"idle" | "correct" | "incorrect">("idle");
  const [isPressing, setIsPressing] = useState(false);
  const pressStartRef = useRef(0);
  const sidetoneOscRef = useRef<OscillatorNode | null>(null);

  const expected = CHAR_TO_MORSE[target] ?? "";
  const timing = timingForWpm(audioDefaults.wpm, audioDefaults.farnsworthWpm ?? undefined);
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

  useEffect(() => {
    return () => stopSidetone();
  }, [stopSidetone]);

  const pushSymbol = useCallback(
    (sym: "." | "-") => {
      if (status !== "idle") return;
      const next = typed + sym;
      if (!expected.startsWith(next)) {
        playWrongSfx();
        setStatus("incorrect");
        setTyped(next);
        onAnswer(target, false);
        setTimeout(() => {
          setTyped("");
          setStatus("idle");
        }, 650);
        return;
      }
      setTyped(next);
      if (next === expected) {
        playCorrectSfx();
        setStatus("correct");
        onAnswer(target, true);
        setTimeout(() => {
          setTarget(pickWeightedChar(pool, stats, target));
          setTyped("");
          setStatus("idle");
        }, 700);
      }
    },
    [expected, onAnswer, pool, stats, status, target, typed]
  );

  const handleSpaceDown = useCallback(() => {
    if (isPressing || status !== "idle") return;
    setIsPressing(true);
    pressStartRef.current = Date.now();
    startSidetone();
  }, [isPressing, startSidetone, status]);

  const handleSpaceUp = useCallback(() => {
    if (!isPressing) return;
    setIsPressing(false);
    stopSidetone();
    const dur = Math.max(15, Date.now() - pressStartRef.current);
    pushSymbol(dur < threshold ? "." : "-");
  }, [isPressing, pushSymbol, stopSidetone, threshold]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (isTypingTarget(e.target)) return;
      if (matchesBinding(e, shortcuts.transmit)) {
        e.preventDefault();
        handleSpaceDown();
      } else if (matchesBinding(e, shortcuts.dot) || matchesBinding(e, shortcuts.dotAlt)) {
        e.preventDefault();
        pushSymbol(".");
      } else if (matchesBinding(e, shortcuts.dash) || matchesBinding(e, shortcuts.dashAlt)) {
        e.preventDefault();
        pushSymbol("-");
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (matchesBinding(e, shortcuts.transmit)) {
        e.preventDefault();
        handleSpaceUp();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [handleSpaceDown, handleSpaceUp, pushSymbol, shortcuts]);

  return (
    <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 flex flex-col items-center gap-5 text-center">
      <p className="text-sm text-on-surface-variant">{t("practice.translateDrill.instructions")}</p>

      <div className="text-6xl font-bold text-primary">{target}</div>

      <div
        className={`min-w-[160px] h-12 px-5 rounded-xl border-2 flex items-center justify-center font-mono text-2xl tracking-widest ${
          status === "correct"
            ? "border-primary bg-primary/10 text-primary"
            : status === "incorrect"
              ? "border-error bg-error/10 text-error"
              : "border-outline-variant bg-surface text-on-surface"
        }`}
      >
        {typed || "…"}
      </div>

      <div className="flex gap-4">
        <button
          type="button"
          onClick={() => pushSymbol(".")}
          className="w-28 h-14 rounded-xl border-2 border-dashed border-outline-variant bg-surface hover:border-primary flex items-center justify-center gap-2 font-semibold text-on-surface cursor-pointer"
        >
          <span className="w-3 h-3 rounded-full bg-primary" />
          <span>{t("learn.dot")}</span>
        </button>
        <button
          type="button"
          onClick={() => pushSymbol("-")}
          className="w-28 h-14 rounded-xl border-2 border-dashed border-outline-variant bg-surface hover:border-primary flex items-center justify-center gap-2 font-semibold text-on-surface cursor-pointer"
        >
          <span className="w-7 h-2 rounded-sm bg-primary" />
          <span>{t("learn.dash")}</span>
        </button>
      </div>
      <p className="text-xs text-on-surface-variant">{t("practice.translateDrill.spaceToKey")}</p>
    </div>
  );
}

function Flashcards({ pool, stats, onAnswer }: DrillProps) {
  const { t } = useTranslation();
  const audioDefaults = useAudioDefaults();
  const { play } = useMorsePlayer(audioDefaults.wpm, {
    frequency: audioDefaults.frequency,
    volume: audioDefaults.volume,
  });
  const [target, setTarget] = useState(() => pickWeightedChar(pool, stats));
  const [flipped, setFlipped] = useState(false);

  const code = CHAR_TO_MORSE[target] ?? "";

  const rate = (knew: boolean) => {
    if (knew) playCorrectSfx();
    else playWrongSfx();
    onAnswer(target, knew);
    setFlipped(false);
    setTarget(pickWeightedChar(pool, stats, target));
  };

  return (
    <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 flex flex-col items-center gap-5 text-center">
      <p className="text-sm text-on-surface-variant">{t("practice.flashcards.instructions")}</p>

      <div
        onClick={() => {
          if (!flipped) play(code);
          setFlipped((f) => !f);
        }}
        className="w-full max-w-sm min-h-[180px] rounded-2xl bg-waveform-well border border-outline-variant/50 flex flex-col items-center justify-center gap-3 p-6 cursor-pointer hover:border-primary transition"
      >
        {!flipped ? (
          <>
            <div className="font-mono text-4xl font-bold text-sky-300 tracking-widest">{code}</div>
            <span className="text-xs text-slate-300">{t("practice.flashcards.showAnswer")}</span>
          </>
        ) : (
          <>
            <div className="text-5xl font-bold text-slate-100">{target}</div>
            <div className="font-mono text-xl text-sky-300 tracking-widest">{code}</div>
          </>
        )}
      </div>

      {!flipped ? (
        <button
          type="button"
          onClick={() => {
            play(code);
            setFlipped(true);
          }}
          className="px-6 py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm cursor-pointer"
        >
          {t("practice.flashcards.showAnswer")}
        </button>
      ) : (
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => rate(false)}
            className="px-5 py-2.5 rounded-xl border border-error text-error font-semibold text-sm hover:bg-error/10 cursor-pointer"
          >
            {t("practice.flashcards.didNotKnow")}
          </button>
          <button
            type="button"
            onClick={() => rate(true)}
            className="px-5 py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm hover:opacity-90 cursor-pointer"
          >
            {t("practice.flashcards.iKnewIt")}
          </button>
        </div>
      )}
    </div>
  );
}

const SPEED_DURATION_SEC = 60;

function SpeedMode({ pool, stats, onAnswer }: DrillProps) {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const [timeLeft, setTimeLeft] = useState(SPEED_DURATION_SEC);
  const [target, setTarget] = useState(() => pickWeightedChar(pool, stats));
  const [input, setInput] = useState("");
  const [correct, setCorrect] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [streak, setStreak] = useState(0);
  const correctRef = useRef(0);
  const attemptsRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (phase !== "running") return;
    const id = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          setPhase("done");
          const acc = attemptsRef.current > 0 ? Math.round((correctRef.current / attemptsRef.current) * 100) : 0;
          const wpm = Math.round(correctRef.current / 5 / (SPEED_DURATION_SEC / 60));
          void appendSessionLog({ date: new Date().toISOString(), wpm, accuracy: acc, source: "speed" });
          void addPracticeSeconds(SPEED_DURATION_SEC);
          if (acc >= 80 && correctRef.current >= 5) void awardXp(XP_REWARDS.strongSessionBonus);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  const start = () => {
    correctRef.current = 0;
    attemptsRef.current = 0;
    setCorrect(0);
    setAttempts(0);
    setStreak(0);
    setTimeLeft(SPEED_DURATION_SEC);
    setTarget(pickWeightedChar(pool, stats));
    setInput("");
    setPhase("running");
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const handleType = (val: string) => {
    const ch = val.trim().toUpperCase().slice(-1);
    if (!ch || phase !== "running") return;
    const ok = ch === target;
    attemptsRef.current += 1;
    setAttempts(attemptsRef.current);
    if (ok) {
      correctRef.current += 1;
      setCorrect(correctRef.current);
      setStreak((s) => s + 1);
      playCorrectSfx();
    } else {
      setStreak(0);
      playWrongSfx();
    }
    onAnswer(target, ok, ch);
    setTarget(pickWeightedChar(pool, stats, target));
    setInput("");
  };

  const accuracy = attempts > 0 ? Math.round((correct / attempts) * 100) : 0;
  const elapsedMin = Math.max(1 / 60, (SPEED_DURATION_SEC - timeLeft) / 60);
  const wpm = Math.round(correct / 5 / elapsedMin);

  if (phase === "idle") {
    return (
      <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 flex flex-col items-center gap-4 text-center">
        <p className="text-sm text-on-surface-variant max-w-md">{t("practice.speed.instructions")}</p>
        <button
          type="button"
          onClick={start}
          className="px-6 py-3 rounded-xl bg-primary text-on-primary font-semibold text-sm cursor-pointer"
        >
          {t("practice.speed.startSession")}
        </button>
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 flex flex-col items-center gap-5 text-center">
        <h3 className="text-xl font-bold text-on-surface">{t("practice.speed.sessionOver")}</h3>
        <div className="grid grid-cols-3 gap-6">
          <div>
            <div className="text-2xl font-bold text-primary">{wpm}</div>
            <div className="text-xs text-on-surface-variant">{t("practice.speed.wpm")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-on-surface">{accuracy}%</div>
            <div className="text-xs text-on-surface-variant">{t("practice.speed.accuracy")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-tertiary">{correct}</div>
            <div className="text-xs text-on-surface-variant">{t("practice.session.correct")}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={start}
          className="px-6 py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm cursor-pointer"
        >
          {t("practice.speed.playAgain")}
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 flex flex-col items-center gap-5 text-center">
      <div className="w-full flex justify-between text-xs font-semibold text-on-surface-variant">
        <span>
          {t("practice.speed.timeLeft")}: <strong className="text-tertiary">{timeLeft}s</strong>
        </span>
        <span>
          {t("practice.speed.wpm")}: <strong className="text-primary">{wpm}</strong>
        </span>
        <span>
          {t("practice.speed.streak")}: <strong className="text-on-surface">{streak}</strong>
        </span>
      </div>

      <div className="px-8 py-5 rounded-2xl bg-waveform-well border border-outline-variant/40 font-mono text-4xl tracking-widest text-primary font-bold">
        {CHAR_TO_MORSE[target]}
      </div>

      <input
        ref={inputRef}
        type="text"
        value={input}
        autoFocus
        onChange={(e) => handleType(e.target.value)}
        placeholder={t("practice.readAndType.inputPlaceholderShort")}
        className="w-28 h-20 text-center text-3xl font-bold uppercase rounded-2xl bg-surface border-2 border-outline-variant text-on-surface focus:border-primary outline-none"
      />
    </div>
  );
}

function EndlessMode({ pool, stats, onAnswer }: DrillProps) {
  const { t } = useTranslation();
  const [stopped, setStopped] = useState(false);
  const [count, setCount] = useState(0);
  const [correct, setCorrect] = useState(0);

  if (stopped) {
    const acc = count > 0 ? Math.round((correct / count) * 100) : 0;
    return (
      <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 flex flex-col items-center gap-4 text-center">
        <h3 className="text-lg font-bold text-on-surface">{t("practice.endless.summary")}</h3>
        <p className="text-sm text-on-surface-variant">
          {correct}/{count} ({acc}%)
        </p>
        <button
          type="button"
          onClick={() => {
            setStopped(false);
            setCount(0);
            setCorrect(0);
          }}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>{t("practice.speed.playAgain")}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-on-surface-variant px-1">
        <span>{t("practice.endless.instructions")}</span>
        <button
          type="button"
          onClick={() => setStopped(true)}
          className="px-3 py-1.5 rounded-lg border border-outline-variant text-on-surface hover:bg-surface-container-high font-semibold cursor-pointer"
        >
          {t("practice.endless.stop")}
        </button>
      </div>
      <HearAndType
        pool={pool}
        stats={stats}
        onAnswer={(c, ok, actual) => {
          setCount((n) => n + 1);
          if (ok) setCorrect((n) => n + 1);
          onAnswer(c, ok, actual);
        }}
      />
    </div>
  );
}

function MemoryMode({ pool, stats, onAnswer }: DrillProps) {
  const { t } = useTranslation();
  const audioDefaults = useAudioDefaults();
  const { play } = useMorsePlayer(audioDefaults.wpm, {
    frequency: audioDefaults.frequency,
    volume: audioDefaults.volume,
  });
  const [phase, setPhase] = useState<"idle" | "watch" | "recall" | "failed">("idle");
  const [sequence, setSequence] = useState<string[]>([]);
  const [shownIndex, setShownIndex] = useState(-1);
  const [input, setInput] = useState("");
  const [bestLength, setBestLength] = useState(0);

  const playSequence = useCallback(
    (seq: string[]) => {
      setPhase("watch");
      setInput("");
      seq.forEach((ch, idx) => {
        setTimeout(() => {
          setShownIndex(idx);
          play(CHAR_TO_MORSE[ch] ?? "");
        }, idx * 950);
      });
      setTimeout(() => {
        setShownIndex(-1);
        setPhase("recall");
      }, seq.length * 950 + 250);
    },
    [play]
  );

  const startRound = () => {
    const first = [pickWeightedChar(pool, stats), pickWeightedChar(pool, stats)];
    setSequence(first);
    playSequence(first);
  };

  const handleRecallChange = (val: string) => {
    const clean = val.toUpperCase().replace(/\s+/g, "");
    setInput(clean);
    if (clean.length < sequence.length) return;
    const expected = sequence.join("");
    if (clean === expected) {
      playCorrectSfx();
      sequence.forEach((c) => onAnswer(c, true));
      setBestLength((b) => Math.max(b, sequence.length));
      const next = [...sequence, pickWeightedChar(pool, stats)];
      setSequence(next);
      setTimeout(() => playSequence(next), 500);
    } else {
      playWrongSfx();
      sequence.forEach((c, idx) => onAnswer(c, clean[idx] === c, clean[idx]));
      setPhase("failed");
    }
  };

  return (
    <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 flex flex-col items-center gap-5 text-center">
      <p className="text-sm text-on-surface-variant">{t("practice.memory.instructions")}</p>

      <div className="flex gap-4 text-xs font-semibold text-on-surface-variant">
        <span>{t("practice.memory.sequenceLength", { length: sequence.length })}</span>
        <span>{t("practice.memory.bestLength", { length: bestLength })}</span>
      </div>

      {phase === "idle" && (
        <button
          type="button"
          onClick={startRound}
          className="px-6 py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm cursor-pointer"
        >
          {t("practice.memory.startRound")}
        </button>
      )}

      {phase === "watch" && (
        <div className="space-y-3">
          <div className="text-xs font-semibold uppercase text-tertiary">{t("practice.memory.watchPrompt")}</div>
          <div className="w-28 h-28 mx-auto rounded-2xl bg-waveform-well border border-primary flex flex-col items-center justify-center">
            <span className="text-4xl font-bold text-sky-300">
              {shownIndex >= 0 ? sequence[shownIndex] : "…"}
            </span>
            <span className="font-mono text-sm text-slate-300 mt-1">
              {shownIndex >= 0 ? CHAR_TO_MORSE[sequence[shownIndex]] : ""}
            </span>
          </div>
        </div>
      )}

      {phase === "recall" && (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-primary">{t("practice.memory.yourTurn")}</p>
          <input
            type="text"
            value={input}
            autoFocus
            onChange={(e) => handleRecallChange(e.target.value)}
            maxLength={sequence.length}
            className="w-56 h-14 text-center text-2xl font-bold uppercase tracking-widest rounded-xl bg-surface border-2 border-outline-variant text-on-surface focus:border-primary outline-none"
          />
        </div>
      )}

      {phase === "failed" && (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-error">
            {t("practice.memory.roundFailed", { length: bestLength })}
          </p>
          <p className="text-xs font-mono text-on-surface-variant">
            {sequence.join(" ")}
          </p>
          <button
            type="button"
            onClick={startRound}
            className="px-5 py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm cursor-pointer"
          >
            {t("practice.speed.playAgain")}
          </button>
        </div>
      )}
    </div>
  );
}

export function PracticeScreen() {
  const { t } = useTranslation();
  const { loaded, progress, lessonIndex, recordAttempt } = useLearnProgress();
  const { stats, accuracy, record } = useSessionStats();
  const { practiceFocusChars, practiceInitialMode, clearPracticeFocus } = useNavigation();
  const [mode, setMode] = useState<PracticeMode>(
    (practiceInitialMode as PracticeMode) || "hear"
  );

  const learnedPool = useMemo(() => KOCH_ORDER.slice(0, Math.max(lessonIndex + 1, 1)), [lessonIndex]);
  const validFocusChars = useMemo(() => {
    if (!practiceFocusChars || practiceFocusChars.length === 0) return null;
    const valid = practiceFocusChars.filter((c) => learnedPool.includes(c));
    return valid.length > 0 ? valid : null;
  }, [practiceFocusChars, learnedPool]);

  const pool = validFocusChars ?? learnedPool;

  if (!loaded) {
    return <div className="py-20 text-center text-on-surface-variant">{t("learn.loadingProgress")}</div>;
  }

  const handleAnswer = (char: string, correct: boolean, actualChar?: string) => {
    record(correct);
    recordAttempt(char, correct, actualChar);
  };

  const modeTabs: { id: PracticeMode; label: string }[] = [
    { id: "tree", label: t("practice.modes.morseTree.title") },
    { id: "hear", label: t("practice.modes.hearAndType") },
    { id: "read", label: t("practice.modes.readAndType") },
    { id: "translate", label: t("practice.modes.translateDrill") },
    { id: "flashcards", label: t("practice.modes.flashcards") },
    { id: "speed", label: t("practice.modes.speed") },
    { id: "endless", label: t("practice.modes.endless") },
    { id: "memory", label: t("practice.modes.memory") },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">{t("practice.title")}</h1>
        <p className="text-sm text-on-surface-variant">{t("practice.description")}</p>
      </div>

      {validFocusChars && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-primary/10 border border-primary/30 text-sm">
          <span className="font-semibold text-primary">
            {t("practice.focusedFilter.label", { chars: validFocusChars.join(", ") })}
          </span>
          <button
            type="button"
            onClick={clearPracticeFocus}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>{t("practice.focusedFilter.clear")}</span>
          </button>
        </div>
      )}

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2">
        {modeTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMode(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              mode === tab.id
                ? "bg-primary text-on-primary"
                : "bg-surface-container border border-outline-variant/60 text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Session Stats Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-surface-container border border-outline-variant/50 px-4 py-2.5 text-center">
          <div className="text-lg font-bold text-primary">{stats.correct}</div>
          <div className="text-[11px] text-on-surface-variant">{t("practice.session.correct")}</div>
        </div>
        <div className="rounded-xl bg-surface-container border border-outline-variant/50 px-4 py-2.5 text-center">
          <div className="text-lg font-bold text-on-surface">{stats.attempts}</div>
          <div className="text-[11px] text-on-surface-variant">{t("practice.session.attempts")}</div>
        </div>
        <div className="rounded-xl bg-surface-container border border-outline-variant/50 px-4 py-2.5 text-center">
          <div className="text-lg font-bold text-tertiary">{accuracy}%</div>
          <div className="text-[11px] text-on-surface-variant">{t("practice.speed.accuracy")}</div>
        </div>
        <div className="rounded-xl bg-surface-container border border-outline-variant/50 px-4 py-2.5 text-center">
          <div className="text-lg font-bold text-on-surface">{stats.bestStreak}</div>
          <div className="text-[11px] text-on-surface-variant">{t("practice.session.bestStreak")}</div>
        </div>
      </div>

      {mode === "tree" && <MorseTreeExplorer />}
      {mode === "hear" && <HearAndType pool={pool} stats={progress.symbolStats} onAnswer={handleAnswer} />}
      {mode === "read" && <ReadAndType pool={pool} stats={progress.symbolStats} onAnswer={handleAnswer} />}
      {mode === "translate" && (
        <TranslateDrill pool={pool} stats={progress.symbolStats} onAnswer={handleAnswer} />
      )}
      {mode === "flashcards" && (
        <Flashcards pool={pool} stats={progress.symbolStats} onAnswer={handleAnswer} />
      )}
      {mode === "speed" && <SpeedMode pool={pool} stats={progress.symbolStats} onAnswer={handleAnswer} />}
      {mode === "endless" && (
        <EndlessMode pool={pool} stats={progress.symbolStats} onAnswer={handleAnswer} />
      )}
      {mode === "memory" && (
        <MemoryMode pool={pool} stats={progress.symbolStats} onAnswer={handleAnswer} />
      )}
    </div>
  );
}
