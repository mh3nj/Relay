import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Gamepad2,
  Gauge,
  Headphones,
  Grid2x2,
  Radio,
  Trophy,
  ChevronLeft,
  Star,
  Play,
  FileText,
  Delete,
  RotateCcw,
} from "lucide-react";
import { CHAR_TO_MORSE, KOCH_ORDER, DEFAULT_ALPHABET, textToMorse, morseToText, timingForWpm } from "@/core/morse";
import { pickWeightedChar } from "@/core/practiceEngine";
import { useLearnProgress } from "@/core/useLearnProgress";
import { useMorsePlayer } from "@/core/useMorsePlayer";
import { useAudioDefaults } from "@/core/useAudioDefaults";
import { useCombo } from "@/core/useCombo";
import { appendSessionLog, addPracticeSeconds } from "@/core/sessionLog";
import { getHighScore, getPlayedGames, markGamePlayed, maybeSetHighScore, type GameId } from "@/core/highScores";
import { awardXp, XP_REWARDS } from "@/core/xp";
import { playCorrectSfx, playWrongSfx, playComboSfx, playHighScoreSfx } from "@/core/gameSfx";
import { getAudioContext } from "@/core/audioPlayer";
import type { SymbolStat } from "@/core/types";
import { useShortcuts } from "@/core/ShortcutsContext";
import { isTypingTarget, matchesBinding } from "@/core/shortcuts";

function RingTimer({ progress, size = 96, danger = false }: { progress: number; size?: number; danger?: boolean }) {
  const r = (size - 10) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - Math.max(0, Math.min(1, progress)));
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-container-highest)" strokeWidth="5" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={danger ? "var(--error)" : "var(--primary)"}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
      />
    </svg>
  );
}

// ── 1. Morse Invaders ─────────────────────────────────────────────
function MorseInvaders({
  pool,
  stats,
  onAnswer,
  onExit,
}: {
  pool: string[];
  stats: Record<string, SymbolStat>;
  onAnswer: (char: string, correct: boolean) => void;
  onExit: () => void;
}) {
  const { t } = useTranslation();
  const { shortcuts } = useShortcuts();
  type Difficulty = "easy" | "medium" | "hard";
  const CFG: Record<Difficulty, { fall: number; spawn: number; minSpawn: number; lives: number }> = {
    easy: { fall: 0.22, spawn: 2900, minSpawn: 1200, lives: 5 },
    medium: { fall: 0.36, spawn: 2200, minSpawn: 900, lives: 3 },
    hard: { fall: 0.52, spawn: 1500, minSpawn: 600, lives: 2 },
  };

  const [phase, setPhase] = useState<"idle" | "playing" | "over">("idle");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [invaders, setInvaders] = useState<{ id: number; char: string; code: string; y: number; x: number }[]>([]);
  const [typed, setTyped] = useState("");
  const [lives, setLives] = useState(3);
  const [score, setScore] = useState(0);
  const [destroyed, setDestroyed] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [isNewHigh, setIsNewHigh] = useState(false);
  const [finalAccuracy, setFinalAccuracy] = useState(0);
  const [shaking, setShaking] = useState(false);

  const { combo, best: bestCombo, bump: bumpCombo, reset: resetCombo, resetAll: resetComboAll } = useCombo();
  const nextId = useRef(0);
  const cfgRef = useRef(CFG.medium);
  const fallSpeedRef = useRef(0.36);
  const spawnMsRef = useRef(2200);
  const startedAt = useRef(0);
  const destroyedRef = useRef(0);
  const livesRef = useRef(3);
  const scoreRef = useRef(0);
  const keystrokesRef = useRef({ correct: 0, total: 0 });
  const invadersRef = useRef(invaders);
  invadersRef.current = invaders;
  const typedRef = useRef(typed);
  typedRef.current = typed;
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const spawnRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void getHighScore("morseInvaders").then(setHighScore);
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
      if (spawnRef.current) clearTimeout(spawnRef.current);
    };
  }, []);

  const triggerShake = () => {
    setShaking(true);
    setTimeout(() => setShaking(false), 320);
  };

  const endGame = async () => {
    setPhase("over");
    if (tickRef.current) clearInterval(tickRef.current);
    if (spawnRef.current) clearTimeout(spawnRef.current);
    const elapsed = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
    const wpm = Math.round(destroyedRef.current / 5 / (elapsed / 60));
    const { correct, total } = keystrokesRef.current;
    const acc = total > 0 ? Math.round((correct / total) * 100) : 0;
    setFinalAccuracy(acc);
    const isHigh = await maybeSetHighScore("morseInvaders", scoreRef.current);
    setIsNewHigh(isHigh);
    if (isHigh) playHighScoreSfx();
    setHighScore((h) => Math.max(h, scoreRef.current));
    await appendSessionLog({ date: new Date().toISOString(), wpm, accuracy: acc, source: "morseInvaders" });
    await addPracticeSeconds(elapsed);
    if (acc >= 80 && destroyedRef.current >= 5) await awardXp(XP_REWARDS.strongSessionBonus);
  };

  const spawn = () => {
    const char = pickWeightedChar(pool, stats);
    const x = 10 + Math.random() * 78;
    setInvaders((prev) => [...prev, { id: nextId.current++, char, code: CHAR_TO_MORSE[char] ?? "", y: -4, x }]);
    spawnMsRef.current = Math.max(cfgRef.current.minSpawn, spawnMsRef.current - 30);
    spawnRef.current = setTimeout(spawn, spawnMsRef.current);
  };

  const start = (diff: Difficulty) => {
    const cfg = CFG[diff];
    cfgRef.current = cfg;
    setDifficulty(diff);
    void markGamePlayed("morseInvaders");
    setInvaders([]);
    setTyped("");
    setLives(cfg.lives);
    livesRef.current = cfg.lives;
    setScore(0);
    scoreRef.current = 0;
    setDestroyed(0);
    destroyedRef.current = 0;
    keystrokesRef.current = { correct: 0, total: 0 };
    setIsNewHigh(false);
    resetComboAll();
    fallSpeedRef.current = cfg.fall;
    spawnMsRef.current = cfg.spawn;
    startedAt.current = Date.now();
    setPhase("playing");

    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = setInterval(() => {
      setInvaders((prev) => {
        const survivors: typeof prev = [];
        let missed = 0;
        for (const inv of prev) {
          const ny = inv.y + fallSpeedRef.current;
          if (ny >= 94) missed++;
          else survivors.push({ ...inv, y: ny });
        }
        if (missed > 0) {
          resetCombo();
          triggerShake();
          playWrongSfx();
          livesRef.current -= missed;
          setLives(Math.max(0, livesRef.current));
          if (livesRef.current <= 0) {
            void endGame();
          }
        }
        return survivors;
      });
    }, 60);

    spawnRef.current = setTimeout(spawn, 500);
  };

  const handleSymbol = useCallback(
    (sym: "." | "-") => {
      if (phase !== "playing" || invadersRef.current.length === 0) return;
      const target = invadersRef.current[0];
      const attempt = typedRef.current + sym;
      keystrokesRef.current.total += 1;

      if (!target.code.startsWith(attempt)) {
        triggerShake();
        playWrongSfx();
        resetCombo();
        setTyped("");
        onAnswer(target.char, false);
        return;
      }

      keystrokesRef.current.correct += 1;
      if (attempt === target.code) {
        const nextCombo = combo + 1;
        bumpCombo();
        setInvaders((prev) => prev.filter((i) => i.id !== target.id));
        setTyped("");
        const pts = 10 + Math.min(20, combo * 2);
        scoreRef.current += pts;
        setScore(scoreRef.current);
        destroyedRef.current += 1;
        setDestroyed(destroyedRef.current);
        playCorrectSfx();
        if (nextCombo % 5 === 0) playComboSfx(Math.floor(nextCombo / 5));
        onAnswer(target.char, true);
        fallSpeedRef.current = Math.min(1.2, fallSpeedRef.current + 0.02);
      } else {
        setTyped(attempt);
      }
    },
    [bumpCombo, combo, onAnswer, phase, resetCombo]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase !== "playing") return;
      if (isTypingTarget(e.target)) return;
      if (matchesBinding(e, shortcuts.dot) || matchesBinding(e, shortcuts.dotAlt)) {
        e.preventDefault();
        handleSymbol(".");
      } else if (matchesBinding(e, shortcuts.dash) || matchesBinding(e, shortcuts.dashAlt)) {
        e.preventDefault();
        handleSymbol("-");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, handleSymbol, shortcuts]);

  if (phase === "idle") {
    return (
      <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 flex flex-col items-center gap-4 text-center">
        <Gamepad2 className="w-10 h-10 text-primary" />
        <h2 className="text-xl font-bold text-on-surface">{t("games.morseInvaders.title")}</h2>
        <p className="text-sm text-on-surface-variant max-w-md">{t("games.morseInvaders.instructions")}</p>
        {highScore > 0 && (
          <span className="text-xs font-semibold text-primary">
            {t("games.morseInvaders.bestScore", { score: highScore })}
          </span>
        )}
        <div className="w-full max-w-xs space-y-2">
          {(["easy", "medium", "hard"] as Difficulty[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => start(d)}
              className="w-full py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm hover:opacity-90 cursor-pointer"
            >
              {t(`games.morseInvaders.difficulty.${d}`)}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (phase === "over") {
    return (
      <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 flex flex-col items-center gap-5 text-center">
        <h2 className="text-xl font-bold text-on-surface">{t("practice.speed.sessionOver")}</h2>
        {isNewHigh && (
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-primary">
            <Trophy className="w-4 h-4" />
            <span>{t("games.newHighScore")}</span>
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
          <div>
            <div className="text-2xl font-bold text-primary">{score}</div>
            <div className="text-xs text-on-surface-variant">{t("games.score")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-on-surface">{destroyed}</div>
            <div className="text-xs text-on-surface-variant">{t("games.morseInvaders.destroyedLabel")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-on-surface">{finalAccuracy}%</div>
            <div className="text-xs text-on-surface-variant">{t("games.accuracy")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-tertiary">{bestCombo}×</div>
            <div className="text-xs text-on-surface-variant">{t("games.bestCombo")}</div>
          </div>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onExit}
            className="px-5 py-2.5 rounded-xl border border-outline-variant text-sm font-semibold text-on-surface cursor-pointer"
          >
            {t("common.back")}
          </button>
          <button
            type="button"
            onClick={() => start(difficulty)}
            className="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer"
          >
            {t("practice.speed.playAgain")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-4 ${shaking ? "animate-shake" : ""}`}>
      <div className="flex items-center justify-between">
        <div className="flex gap-1">
          {Array.from({ length: cfgRef.current.lives }).map((_, i) => (
            <Star
              key={i}
              className={`w-4 h-4 ${i < lives ? "text-tertiary fill-tertiary" : "text-outline-variant"}`}
            />
          ))}
        </div>
        {combo >= 2 && (
          <span className="px-2.5 py-0.5 rounded-full bg-tertiary/15 text-tertiary text-xs font-bold">
            {t("games.combo", { count: combo })}
          </span>
        )}
        <span className="text-sm text-on-surface-variant">
          {t("games.score")}: <strong className="text-primary">{score}</strong>
        </span>
      </div>

      <div className="relative w-full h-80 rounded-xl bg-waveform-well border border-outline-variant/40 overflow-hidden">
        {invaders.map((inv, idx) => (
          <div
            key={inv.id}
            style={{ top: `${inv.y}%`, left: `${inv.x}%` }}
            className="absolute -translate-x-1/2 flex flex-col items-center"
          >
            <span className={`text-2xl font-bold ${idx === 0 ? "text-sky-300" : "text-slate-300/75"}`}>
              {inv.char}
            </span>
            {idx === 0 && (
              <span className="font-mono text-xs tracking-widest text-sky-300">
                {typed}
                <span className="opacity-35">{inv.code.slice(typed.length)}</span>
              </span>
            )}
          </div>
        ))}
      </div>

      <div className="flex justify-center gap-4">
        <button
          type="button"
          onClick={() => handleSymbol(".")}
          className="w-24 h-14 rounded-2xl bg-surface-container-high border border-outline-variant text-xl font-bold text-on-surface hover:border-primary cursor-pointer"
        >
          •
        </button>
        <button
          type="button"
          onClick={() => handleSymbol("-")}
          className="w-28 h-14 rounded-2xl bg-surface-container-high border border-outline-variant text-xl font-bold text-on-surface hover:border-primary cursor-pointer"
        >
          −
        </button>
      </div>
      <p className="text-center text-xs text-on-surface-variant">{t("games.morseInvaders.hint")}</p>
    </div>
  );
}

// ── 2. Signal Rush ────────────────────────────────────────────────
function SignalRush({
  pool,
  stats,
  onAnswer,
  onExit,
}: {
  pool: string[];
  stats: Record<string, SymbolStat>;
  onAnswer: (char: string, correct: boolean, actualChar?: string) => void;
  onExit: () => void;
}) {
  const { t } = useTranslation();
  type Difficulty = "easy" | "medium" | "hard";
  const CFG: Record<
    Difficulty,
    { startWpm: number; maxWpm: number; startWindow: number; minWindow: number; lives: number; inc: number }
  > = {
    easy: { startWpm: 12, maxWpm: 28, startWindow: 5000, minWindow: 1800, lives: 5, inc: 0.3 },
    medium: { startWpm: 15, maxWpm: 32, startWindow: 4200, minWindow: 1400, lives: 3, inc: 0.5 },
    hard: { startWpm: 20, maxWpm: 36, startWindow: 3000, minWindow: 1000, lives: 2, inc: 0.8 },
  };

  const [phase, setPhase] = useState<"idle" | "playing" | "over">("idle");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [wpm, setWpm] = useState(15);
  const [lives, setLives] = useState(3);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [isNewHigh, setIsNewHigh] = useState(false);
  const [ringProgress, setRingProgress] = useState(1);
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<"idle" | "correct" | "incorrect">("idle");
  const [finalAccuracy, setFinalAccuracy] = useState(0);

  const audioDefaults = useAudioDefaults();
  const { play } = useMorsePlayer(wpm, { frequency: audioDefaults.frequency, volume: audioDefaults.volume });
  const { combo, best: bestCombo, bump: bumpCombo, reset: resetCombo, resetAll: resetComboAll } = useCombo();

  const cfgRef = useRef(CFG.medium);
  const currentRef = useRef("");
  const livesRef = useRef(3);
  const scoreRef = useRef(0);
  const wpmRef = useRef(15);
  const windowRef = useRef(4200);
  const startedAt = useRef(0);
  const roundStartRef = useRef(0);
  const attemptsRef = useRef({ correct: 0, total: 0 });
  const roundTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ringTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void getHighScore("signalRush").then(setHighScore);
    return () => {
      if (roundTimer.current) clearTimeout(roundTimer.current);
      if (ringTimer.current) clearInterval(ringTimer.current);
    };
  }, []);

  const stopTimers = () => {
    if (roundTimer.current) clearTimeout(roundTimer.current);
    if (ringTimer.current) clearInterval(ringTimer.current);
  };

  const endGame = async () => {
    stopTimers();
    setPhase("over");
    const elapsed = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
    const { correct, total } = attemptsRef.current;
    const acc = total > 0 ? Math.round((correct / total) * 100) : 0;
    setFinalAccuracy(acc);
    const isHigh = await maybeSetHighScore("signalRush", scoreRef.current);
    setIsNewHigh(isHigh);
    if (isHigh) playHighScoreSfx();
    setHighScore((h) => Math.max(h, scoreRef.current));
    await appendSessionLog({ date: new Date().toISOString(), wpm: wpmRef.current, accuracy: acc, source: "signalRush" });
    await addPracticeSeconds(elapsed);
    if (acc >= 80 && total >= 5) await awardXp(XP_REWARDS.strongSessionBonus);
  };

  const nextRound = (prevChar?: string) => {
    stopTimers();
    const char = pickWeightedChar(pool, stats, prevChar);
    currentRef.current = char;
    setInput("");
    setFeedback("idle");
    play(CHAR_TO_MORSE[char] ?? "");
    roundStartRef.current = Date.now();
    setRingProgress(1);
    setTimeout(() => inputRef.current?.focus(), 40);

    ringTimer.current = setInterval(() => {
      const rem = Math.max(0, 1 - (Date.now() - roundStartRef.current) / windowRef.current);
      setRingProgress(rem);
      if (rem <= 0 && ringTimer.current) clearInterval(ringTimer.current);
    }, 80);

    roundTimer.current = setTimeout(() => {
      attemptsRef.current.total += 1;
      onAnswer(char, false);
      setFeedback("incorrect");
      playWrongSfx();
      resetCombo();
      livesRef.current -= 1;
      setLives(Math.max(0, livesRef.current));
      if (livesRef.current <= 0) void endGame();
      else setTimeout(() => nextRound(char), 650);
    }, windowRef.current);
  };

  const start = (diff: Difficulty) => {
    const cfg = CFG[diff];
    cfgRef.current = cfg;
    setDifficulty(diff);
    void markGamePlayed("signalRush");
    livesRef.current = cfg.lives;
    setLives(cfg.lives);
    scoreRef.current = 0;
    setScore(0);
    wpmRef.current = cfg.startWpm;
    setWpm(cfg.startWpm);
    windowRef.current = cfg.startWindow;
    attemptsRef.current = { correct: 0, total: 0 };
    startedAt.current = Date.now();
    setIsNewHigh(false);
    resetComboAll();
    setPhase("playing");
    nextRound();
  };

  const submit = (val: string) => {
    const ch = val.trim().toUpperCase().slice(-1);
    if (!ch || phase !== "playing" || feedback !== "idle") return;
    stopTimers();
    const ok = ch === currentRef.current;
    attemptsRef.current.total += 1;
    if (ok) attemptsRef.current.correct += 1;
    onAnswer(currentRef.current, ok, ch);
    setInput(ch);
    setFeedback(ok ? "correct" : "incorrect");

    if (ok) {
      const nc = combo + 1;
      bumpCombo();
      scoreRef.current += Math.round(wpmRef.current / 2) + Math.min(10, combo);
      setScore(scoreRef.current);
      playCorrectSfx();
      if (nc % 5 === 0) playComboSfx(Math.floor(nc / 5));
      wpmRef.current = Math.min(cfgRef.current.maxWpm, wpmRef.current + cfgRef.current.inc);
      setWpm(wpmRef.current);
      windowRef.current = Math.max(cfgRef.current.minWindow, windowRef.current - 60);
      setTimeout(() => nextRound(currentRef.current), 280);
    } else {
      playWrongSfx();
      resetCombo();
      livesRef.current -= 1;
      setLives(Math.max(0, livesRef.current));
      if (livesRef.current <= 0) void endGame();
      else setTimeout(() => nextRound(currentRef.current), 650);
    }
  };

  if (phase === "idle") {
    return (
      <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 flex flex-col items-center gap-4 text-center">
        <Gauge className="w-10 h-10 text-primary" />
        <h2 className="text-xl font-bold text-on-surface">{t("games.signalRush.title")}</h2>
        <p className="text-sm text-on-surface-variant max-w-md">{t("games.signalRush.instructions")}</p>
        {highScore > 0 && (
          <span className="text-xs font-semibold text-primary">
            {t("games.signalRush.bestScore", { score: highScore })}
          </span>
        )}
        <div className="w-full max-w-xs space-y-2">
          {(["easy", "medium", "hard"] as Difficulty[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => start(d)}
              className="w-full py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm cursor-pointer"
            >
              {t(`games.signalRush.difficulty.${d}`)}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (phase === "over") {
    return (
      <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 flex flex-col items-center gap-5 text-center">
        <h2 className="text-xl font-bold text-on-surface">{t("practice.speed.sessionOver")}</h2>
        {isNewHigh && (
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-primary">
            <Trophy className="w-4 h-4" />
            <span>{t("games.newHighScore")}</span>
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
          <div>
            <div className="text-2xl font-bold text-primary">{score}</div>
            <div className="text-xs text-on-surface-variant">{t("games.score")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-on-surface">{Math.round(wpm)}</div>
            <div className="text-xs text-on-surface-variant">{t("games.topWpm")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-on-surface">{finalAccuracy}%</div>
            <div className="text-xs text-on-surface-variant">{t("games.accuracy")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-tertiary">{bestCombo}×</div>
            <div className="text-xs text-on-surface-variant">{t("games.bestCombo")}</div>
          </div>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onExit}
            className="px-5 py-2.5 rounded-xl border border-outline-variant text-sm font-semibold text-on-surface cursor-pointer"
          >
            {t("common.back")}
          </button>
          <button
            type="button"
            onClick={() => start(difficulty)}
            className="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer"
          >
            {t("practice.speed.playAgain")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 flex flex-col items-center gap-5">
      <div className="w-full flex items-center justify-between">
        <div className="flex gap-1">
          {Array.from({ length: cfgRef.current.lives }).map((_, i) => (
            <Star
              key={i}
              className={`w-4 h-4 ${i < lives ? "text-tertiary fill-tertiary" : "text-outline-variant"}`}
            />
          ))}
        </div>
        {combo >= 2 && (
          <span className="px-2.5 py-0.5 rounded-full bg-tertiary/15 text-tertiary text-xs font-bold">
            {t("games.combo", { count: combo })}
          </span>
        )}
        <span className="text-sm text-on-surface-variant">
          {t("games.score")}: <strong className="text-primary">{score}</strong>
        </span>
      </div>

      <div className="relative flex items-center justify-center">
        <RingTimer progress={ringProgress} size={124} danger={ringProgress < 0.25} />
        <input
          ref={inputRef}
          type="text"
          value={input}
          autoFocus
          onChange={(e) => submit(e.target.value)}
          className={`absolute w-20 h-20 text-center text-3xl font-bold uppercase rounded-2xl bg-surface border-2 outline-none ${
            feedback === "correct"
              ? "border-primary text-primary"
              : feedback === "incorrect"
                ? "border-error text-error"
                : "border-outline-variant text-on-surface"
          }`}
        />
      </div>

      <span className="text-xs font-medium text-on-surface-variant">
        {t("games.signalRush.speedLabel", { wpm: Math.round(wpm) })}
      </span>
    </div>
  );
}

// ── 3. Decode & Translate ─────────────────────────────────────────
const WORDS = {
  easy: "DOG CAT SUN RUN BIG HOT RED BOX FUN OLD NEW YES WIN TOP CUP HAT PEN MAP SIT JAM".split(" "),
  medium:
    "HELLO WORLD MORSE RADIO LIGHT WATER BRAIN DANCE FLAME HOUSE CLOCK GREEN MUSIC PEACE STORM CLOUD OCEAN TOWER BRIDGE RIVER".split(
      " "
    ),
  hard: "SOS MAYDAY HELP WATER DANGER ALERT RESCUE SIGNAL".split(" "),
};

function DecodeTranslate({ onExit }: { onExit: () => void }) {
  const { t } = useTranslation();
  type Difficulty = "easy" | "medium" | "hard";
  const [phase, setPhase] = useState<"idle" | "playing" | "over">("idle");
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [morseSeq, setMorseSeq] = useState("");
  const [input, setInput] = useState("");
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [isNewHigh, setIsNewHigh] = useState(false);
  const [timeLeft, setTimeLeft] = useState(8000);
  const [feedback, setFeedback] = useState<"idle" | "correct" | "incorrect">("idle");
  const [feedbackWord, setFeedbackWord] = useState("");
  const [finalAccuracy, setFinalAccuracy] = useState(0);

  const audioDefaults = useAudioDefaults();
  const { play, stop } = useMorsePlayer(audioDefaults.wpm, {
    frequency: audioDefaults.frequency,
    volume: audioDefaults.volume,
  });
  const { combo, best: bestCombo, bump: bumpCombo, reset: resetCombo, resetAll: resetComboAll } = useCombo();
  const wordRef = useRef("");
  const windowRef = useRef(8000);
  const scoreRef = useRef(0);
  const startedAt = useRef(0);
  const attemptsRef = useRef({ correct: 0, total: 0 });
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void getHighScore("decodeTranslate").then(setHighScore);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const endGame = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    stop();
    setPhase("over");
    const elapsed = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
    const { correct, total } = attemptsRef.current;
    const acc = total > 0 ? Math.round((correct / total) * 100) : 0;
    setFinalAccuracy(acc);
    const isHigh = await maybeSetHighScore("decodeTranslate", scoreRef.current);
    setIsNewHigh(isHigh);
    if (isHigh) playHighScoreSfx();
    setHighScore((h) => Math.max(h, scoreRef.current));
    await appendSessionLog({ date: new Date().toISOString(), wpm: audioDefaults.wpm, accuracy: acc, source: "decodeTranslate" });
    await addPracticeSeconds(elapsed);
  };

  const nextWord = (diff: Difficulty, prev?: string) => {
    if (timerRef.current) clearInterval(timerRef.current);
    const list = WORDS[diff];
    let w = list[Math.floor(Math.random() * list.length)];
    if (list.length > 1 && w === prev) {
      w = list[(list.indexOf(w) + 1) % list.length];
    }
    wordRef.current = w;
    const m = textToMorse(w);
    setMorseSeq(m);
    setInput("");
    setFeedback("idle");
    setFeedbackWord("");
    setTimeLeft(windowRef.current);
    setTimeout(() => {
      play(m);
      inputRef.current?.focus();
    }, 100);

    timerRef.current = setInterval(() => {
      setTimeLeft((p) => {
        if (p <= 100) {
          if (timerRef.current) clearInterval(timerRef.current);
          playWrongSfx();
          resetCombo();
          void endGame();
          return 0;
        }
        return p - 100;
      });
    }, 100);
  };

  const start = (diff: Difficulty) => {
    setDifficulty(diff);
    void markGamePlayed("decodeTranslate");
    scoreRef.current = 0;
    setScore(0);
    setRound(0);
    setIsNewHigh(false);
    resetComboAll();
    attemptsRef.current = { correct: 0, total: 0 };
    windowRef.current = 8000;
    startedAt.current = Date.now();
    setPhase("playing");
    nextWord(diff);
  };

  const submit = (val: string) => {
    if (phase !== "playing" || feedback !== "idle") return;
    const typed = val.trim().toUpperCase();
    if (typed.length < wordRef.current.length) return;
    if (timerRef.current) clearInterval(timerRef.current);
    const ok = typed === wordRef.current;
    attemptsRef.current.total += 1;
    setFeedback(ok ? "correct" : "incorrect");
    setFeedbackWord(wordRef.current);

    if (ok) {
      attemptsRef.current.correct += 1;
      bumpCombo();
      playCorrectSfx();
      scoreRef.current += 15 + Math.min(10, combo);
      setScore(scoreRef.current);
      setRound((r) => r + 1);
      windowRef.current = Math.max(3000, windowRef.current - 200);
      setTimeout(() => nextWord(difficulty, wordRef.current), 1000);
    } else {
      playWrongSfx();
      resetCombo();
      setTimeout(() => void endGame(), 900);
    }
  };

  if (phase === "idle") {
    return (
      <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 flex flex-col items-center gap-4 text-center">
        <Headphones className="w-10 h-10 text-primary" />
        <h2 className="text-xl font-bold text-on-surface">{t("games.decodeTranslate.title")}</h2>
        <p className="text-sm text-on-surface-variant max-w-md">{t("games.decodeTranslate.instructions")}</p>
        {highScore > 0 && (
          <span className="text-xs font-semibold text-primary">
            {t("games.decodeTranslate.bestScore", { score: highScore })}
          </span>
        )}
        <div className="w-full max-w-xs space-y-2">
          {(["easy", "medium", "hard"] as Difficulty[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => start(d)}
              className="w-full py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm cursor-pointer"
            >
              {t(`games.decodeTranslate.difficulty.${d}`)}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (phase === "over") {
    return (
      <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 flex flex-col items-center gap-5 text-center">
        <h2 className="text-xl font-bold text-on-surface">{t("practice.speed.sessionOver")}</h2>
        {isNewHigh && (
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-primary">
            <Trophy className="w-4 h-4" />
            <span>{t("games.newHighScore")}</span>
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
          <div>
            <div className="text-2xl font-bold text-primary">{score}</div>
            <div className="text-xs text-on-surface-variant">{t("games.score")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-on-surface">{round}</div>
            <div className="text-xs text-on-surface-variant">{t("games.morseInvaders.destroyedLabel")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-on-surface">{finalAccuracy}%</div>
            <div className="text-xs text-on-surface-variant">{t("games.accuracy")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-tertiary">{bestCombo}×</div>
            <div className="text-xs text-on-surface-variant">{t("games.bestCombo")}</div>
          </div>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onExit}
            className="px-5 py-2.5 rounded-xl border border-outline-variant text-sm font-semibold text-on-surface cursor-pointer"
          >
            {t("common.back")}
          </button>
          <button
            type="button"
            onClick={() => start(difficulty)}
            className="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer"
          >
            {t("practice.speed.playAgain")}
          </button>
        </div>
      </div>
    );
  }

  const prog = timeLeft / windowRef.current;

  return (
    <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 flex flex-col items-center gap-5">
      <div className="w-full flex items-center justify-between text-xs text-on-surface-variant">
        <span>{t("games.decodeTranslate.round", { n: round + 1 })}</span>
        <span>
          {t("games.score")}: <strong className="text-primary">{score}</strong>
        </span>
      </div>

      <RingTimer progress={prog} size={76} danger={prog < 0.25} />

      <button
        type="button"
        onClick={() => play(morseSeq)}
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-high cursor-pointer"
      >
        <Play className="w-3.5 h-3.5" />
        <span>{t("games.decodeTranslate.replay")}</span>
      </button>

      <input
        ref={inputRef}
        type="text"
        value={input}
        autoFocus
        onChange={(e) => {
          const val = e.target.value.toUpperCase();
          setInput(val);
          submit(val);
        }}
        placeholder={t("games.decodeTranslate.inputPlaceholder")}
        className="w-full max-w-xs h-14 text-center text-2xl font-bold uppercase rounded-xl bg-surface border-2 border-outline-variant text-on-surface focus:border-primary outline-none"
      />

      {feedback !== "idle" && (
        <p className={`text-sm font-semibold ${feedback === "correct" ? "text-primary" : "text-error"}`}>
          {feedback === "correct"
            ? t("games.decodeTranslate.correctWord", { word: feedbackWord })
            : t("games.decodeTranslate.incorrectWord", { word: feedbackWord })}
        </p>
      )}
    </div>
  );
}

// ── 4. Morse Match ────────────────────────────────────────────────
function MorseMatch({ pool, onExit }: { pool: string[]; onExit: () => void }) {
  const { t } = useTranslation();
  type Difficulty = "easy" | "hard";
  const PAIRS: Record<Difficulty, number> = { easy: 8, hard: 12 };

  const [phase, setPhase] = useState<"idle" | "playing" | "over">("idle");
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [tiles, setTiles] = useState<{ id: number; pairId: number; label: string; kind: "char" | "code"; matched: boolean }[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [isNewHigh, setIsNewHigh] = useState(false);

  const { best: bestCombo, bump: bumpCombo, reset: resetCombo, resetAll: resetComboAll } = useCombo();
  const startedAt = useRef(0);
  const lockRef = useRef(false);
  const matchedRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    void getHighScore("morseMatch").then(setHighScore);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const start = (diff: Difficulty) => {
    setDifficulty(diff);
    void markGamePlayed("morseMatch");
    const count = PAIRS[diff];
    const source = DEFAULT_ALPHABET.filter((s) => pool.includes(s.char));
    const chosen = [...(source.length >= count ? source : DEFAULT_ALPHABET)]
      .sort(() => Math.random() - 0.5)
      .slice(0, count);
    const built: typeof tiles = [];
    chosen.forEach((sym, i) => {
      built.push({ id: i * 2, pairId: i, label: sym.char, kind: "char", matched: false });
      built.push({ id: i * 2 + 1, pairId: i, label: sym.code, kind: "code", matched: false });
    });
    built.sort(() => Math.random() - 0.5);
    setTiles(built);
    setSelected([]);
    setMoves(0);
    setElapsed(0);
    matchedRef.current = 0;
    lockRef.current = false;
    setIsNewHigh(false);
    resetComboAll();
    startedAt.current = Date.now();
    setPhase("playing");
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setElapsed(Math.round((Date.now() - startedAt.current) / 1000));
    }, 1000);
  };

  const handleTap = (id: number) => {
    if (phase !== "playing" || lockRef.current) return;
    const tile = tiles.find((x) => x.id === id);
    if (!tile || tile.matched || selected.includes(id)) return;
    const nextSel = [...selected, id];
    setSelected(nextSel);

    if (nextSel.length === 2) {
      lockRef.current = true;
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const a = tiles.find((x) => x.id === nextSel[0])!;
      const b = tiles.find((x) => x.id === nextSel[1])!;
      if (a.pairId === b.pairId) {
        bumpCombo();
        playCorrectSfx();
        setTimeout(async () => {
          setTiles((prev) => prev.map((x) => (x.pairId === a.pairId ? { ...x, matched: true } : x)));
          setSelected([]);
          matchedRef.current += 1;
          lockRef.current = false;
          if (matchedRef.current === PAIRS[difficulty]) {
            if (timerRef.current) clearInterval(timerRef.current);
            const secs = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
            const score = Math.max(0, PAIRS[difficulty] * 100 - nextMoves * 5 - secs);
            const isHigh = await maybeSetHighScore("morseMatch", score);
            setIsNewHigh(isHigh);
            if (isHigh) playHighScoreSfx();
            setHighScore((h) => Math.max(h, score));
            await addPracticeSeconds(secs);
            setPhase("over");
          }
        }, 280);
      } else {
        playWrongSfx();
        resetCombo();
        setTimeout(() => {
          setSelected([]);
          lockRef.current = false;
        }, 650);
      }
    }
  };

  if (phase === "idle") {
    return (
      <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 flex flex-col items-center gap-4 text-center">
        <Grid2x2 className="w-10 h-10 text-primary" />
        <h2 className="text-xl font-bold text-on-surface">{t("games.morseMatch.title")}</h2>
        <p className="text-sm text-on-surface-variant max-w-md">{t("games.morseMatch.instructions")}</p>
        {highScore > 0 && (
          <span className="text-xs font-semibold text-primary">
            {t("games.morseMatch.bestScore", { score: highScore })}
          </span>
        )}
        <div className="w-full max-w-xs space-y-2">
          {(["easy", "hard"] as Difficulty[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => start(d)}
              className="w-full py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm cursor-pointer"
            >
              {t(`games.morseMatch.difficulty.${d}`)}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (phase === "over") {
    return (
      <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 flex flex-col items-center gap-5 text-center">
        <h2 className="text-xl font-bold text-on-surface">{t("games.morseMatch.youWon")}</h2>
        {isNewHigh && (
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-primary">
            <Trophy className="w-4 h-4" />
            <span>{t("games.newHighScore")}</span>
          </div>
        )}
        <div className="grid grid-cols-3 gap-6">
          <div>
            <div className="text-2xl font-bold text-on-surface">{moves}</div>
            <div className="text-xs text-on-surface-variant">{t("games.morseMatch.flips", { count: moves })}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-on-surface">{elapsed}s</div>
            <div className="text-xs text-on-surface-variant">{t("progress.practiceTime")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-tertiary">{bestCombo}×</div>
            <div className="text-xs text-on-surface-variant">{t("games.bestCombo")}</div>
          </div>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onExit}
            className="px-5 py-2.5 rounded-xl border border-outline-variant text-sm font-semibold text-on-surface cursor-pointer"
          >
            {t("common.back")}
          </button>
          <button
            type="button"
            onClick={() => start(difficulty)}
            className="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer"
          >
            {t("practice.speed.playAgain")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-4">
      <div className="flex items-center justify-between text-xs text-on-surface-variant">
        <span>{t("games.morseMatch.flips", { count: moves })}</span>
        <span>{elapsed}s</span>
      </div>
      <div className="grid grid-cols-4 gap-2.5 max-w-md mx-auto">
        {tiles.map((tile) => {
          const flipped = tile.matched || selected.includes(tile.id);
          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => handleTap(tile.id)}
              className={`aspect-square rounded-xl border flex items-center justify-center font-bold transition cursor-pointer ${
                tile.matched
                  ? "border-primary/40 bg-primary/10 opacity-60"
                  : flipped
                    ? "border-primary bg-primary/15"
                    : "border-outline-variant bg-surface-container-high hover:border-primary"
              }`}
            >
              <span className={flipped ? (tile.kind === "code" ? "font-mono text-sm text-primary" : "text-xl text-on-surface") : "text-on-surface-variant"}>
                {flipped ? tile.label : "?"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── 5. Emergency Relay ────────────────────────────────────────────
const SCENARIOS = [
  { brief: "A hiker is stranded on the ridge trail. Relay their position.", message: "SEND HELP RIDGE TRAIL" },
  { brief: "Coastal station reports a vessel taking on water.", message: "SHIP SINKING NEED RESCUE" },
  { brief: "Base camp lost radio contact with the north team.", message: "REQUEST STATUS NORTH TEAM" },
  { brief: "A storm is closing in on the harbor fast.", message: "STORM APPROACHING SEEK SHELTER" },
  { brief: "Medical supplies are running low at the clinic.", message: "NEED MEDICAL SUPPLIES NOW" },
  { brief: "Confirm the evacuation route is still clear.", message: "ROUTE CLEAR PROCEED SOUTH" },
];

function EmergencyRelay({ onExit }: { onExit: () => void }) {
  const { t } = useTranslation();
  const { shortcuts } = useShortcuts();
  const audioDefaults = useAudioDefaults();
  const { play } = useMorsePlayer(audioDefaults.wpm, {
    frequency: audioDefaults.frequency,
    volume: audioDefaults.volume,
  });
  const [phase, setPhase] = useState<"idle" | "playing" | "over">("idle");
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [input, setInput] = useState("");
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(0);
  const [timeLeftMs, setTimeLeftMs] = useState(45000);
  const [highScore, setHighScore] = useState(0);
  const [isNewHigh, setIsNewHigh] = useState(false);
  const [feedback, setFeedback] = useState<"idle" | "correct" | "incorrect">("idle");
  const [isPressing, setIsPressing] = useState(false);

  const { best: bestCombo, bump: bumpCombo, reset: resetCombo, resetAll: resetComboAll } = useCombo();
  const scoreRef = useRef(0);
  const startedAt = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pressStartRef = useRef(0);
  const sidetoneOscRef = useRef<OscillatorNode | null>(null);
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
    void getHighScore("emergencyRelay").then(setHighScore);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      stopSidetone();
    };
  }, [stopSidetone]);

  useEffect(() => {
    if (phase !== "playing") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (isTypingTarget(e.target)) return;
      if (matchesBinding(e, shortcuts.transmit)) {
        e.preventDefault();
        if (!isPressing) {
          setIsPressing(true);
          pressStartRef.current = Date.now();
          startSidetone();
        }
      } else if (matchesBinding(e, shortcuts.dot) || matchesBinding(e, shortcuts.dotAlt)) {
        e.preventDefault();
        setInput((prev) => prev + ".");
      } else if (matchesBinding(e, shortcuts.dash) || matchesBinding(e, shortcuts.dashAlt)) {
        e.preventDefault();
        setInput((prev) => prev + "-");
      } else if (matchesBinding(e, shortcuts.letterSpace)) {
        e.preventDefault();
        setInput((prev) => (prev.endsWith(" ") ? prev : `${prev} `));
      } else if (matchesBinding(e, shortcuts.wordSpace)) {
        e.preventDefault();
        setInput((prev) => (prev.endsWith(" / ") ? prev : `${prev.trimEnd()} / `));
      } else if (matchesBinding(e, shortcuts.backspace)) {
        e.preventDefault();
        setInput((prev) => prev.slice(0, -1));
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (matchesBinding(e, shortcuts.transmit) && isPressing) {
        e.preventDefault();
        setIsPressing(false);
        stopSidetone();
        const dur = Math.max(15, Date.now() - pressStartRef.current);
        setInput((prev) => prev + (dur < threshold ? "." : "-"));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [isPressing, phase, shortcuts, startSidetone, stopSidetone, threshold]);

  const endGame = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setPhase("over");
    const elapsed = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
    const isHigh = await maybeSetHighScore("emergencyRelay", scoreRef.current);
    setIsNewHigh(isHigh);
    if (isHigh) playHighScoreSfx();
    setHighScore((h) => Math.max(h, scoreRef.current));
    await addPracticeSeconds(elapsed);
  };

  const nextRound = (idx?: number) => {
    if (timerRef.current) clearInterval(timerRef.current);
    const nextIdx = idx ?? Math.floor(Math.random() * SCENARIOS.length);
    setScenarioIdx(nextIdx);
    setInput("");
    setFeedback("idle");
    setTimeLeftMs(45000);
    timerRef.current = setInterval(() => {
      setTimeLeftMs((prev) => {
        if (prev <= 200) {
          if (timerRef.current) clearInterval(timerRef.current);
          playWrongSfx();
          resetCombo();
          void endGame();
          return 0;
        }
        return prev - 200;
      });
    }, 200);
  };

  const start = () => {
    void markGamePlayed("emergencyRelay");
    scoreRef.current = 0;
    setScore(0);
    setRound(0);
    setIsNewHigh(false);
    resetComboAll();
    startedAt.current = Date.now();
    setPhase("playing");
    nextRound(0);
  };

  const submit = () => {
    if (phase !== "playing" || !input.trim()) return;
    if (timerRef.current) clearInterval(timerRef.current);
    const sc = SCENARIOS[scenarioIdx];
    const expected = textToMorse(sc.message);
    const typed = input.trim();
    const ok = typed.replace(/\s+/g, " ") === expected || morseToText(typed).trim() === sc.message;
    setFeedback(ok ? "correct" : "incorrect");
    if (ok) {
      bumpCombo();
      playCorrectSfx();
      scoreRef.current += 30 + Math.round((timeLeftMs / 45000) * 20);
      setScore(scoreRef.current);
      setRound((r) => r + 1);
      setTimeout(() => nextRound((scenarioIdx + 1) % SCENARIOS.length), 1000);
    } else {
      playWrongSfx();
      resetCombo();
      setTimeout(() => void endGame(), 1200);
    }
  };

  if (phase === "idle") {
    return (
      <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 flex flex-col items-center gap-4 text-center">
        <Radio className="w-10 h-10 text-primary" />
        <h2 className="text-xl font-bold text-on-surface">{t("games.emergencyRelay.title")}</h2>
        <p className="text-sm text-on-surface-variant max-w-md">{t("games.emergencyRelay.cardDescription")}</p>
        {highScore > 0 && (
          <span className="text-xs font-semibold text-primary">
            {t("games.emergencyRelay.bestScore", { score: highScore })}
          </span>
        )}
        <button
          type="button"
          onClick={start}
          className="px-6 py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm cursor-pointer"
        >
          {t("common.start")}
        </button>
      </div>
    );
  }

  if (phase === "over") {
    return (
      <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 flex flex-col items-center gap-5 text-center">
        <h2 className="text-xl font-bold text-on-surface">{t("practice.speed.sessionOver")}</h2>
        {isNewHigh && (
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-primary">
            <Trophy className="w-4 h-4" />
            <span>{t("games.newHighScore")}</span>
          </div>
        )}
        <div className="grid grid-cols-3 gap-6">
          <div>
            <div className="text-2xl font-bold text-primary">{score}</div>
            <div className="text-xs text-on-surface-variant">{t("games.score")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-on-surface">{round}</div>
            <div className="text-xs text-on-surface-variant">{t("games.morseInvaders.destroyedLabel")}</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-tertiary">{bestCombo}×</div>
            <div className="text-xs text-on-surface-variant">{t("games.bestCombo")}</div>
          </div>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onExit}
            className="px-5 py-2.5 rounded-xl border border-outline-variant text-sm font-semibold text-on-surface cursor-pointer"
          >
            {t("common.back")}
          </button>
          <button
            type="button"
            onClick={start}
            className="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer"
          >
            {t("practice.speed.playAgain")}
          </button>
        </div>
      </div>
    );
  }

  const sc = SCENARIOS[scenarioIdx];
  const frac = timeLeftMs / 45000;

  return (
    <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 space-y-4">
      <div className="flex items-center justify-between text-xs text-on-surface-variant">
        <span>{t("games.decodeTranslate.round", { n: round + 1 })}</span>
        <span>
          {t("games.score")}: <strong className="text-primary">{score}</strong>
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-surface-container-high overflow-hidden">
        <div className={`h-full ${frac < 0.25 ? "bg-error" : "bg-primary"}`} style={{ width: `${frac * 100}%` }} />
      </div>
      <div className="rounded-xl bg-waveform-well border border-outline-variant/40 p-4 flex items-start gap-3">
        <FileText className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="text-sm text-slate-100">{sc.brief}</p>
          <p className="text-xs font-mono text-sky-300 font-bold">{sc.message}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => play(textToMorse(sc.message))}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-high cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{t("games.decodeTranslate.replay")}</span>
        </button>
        <span className="text-xs text-on-surface-variant font-mono">
          {t("learn.spaceToKey")} · {t("learn.ctrlKeyHint")}
        </span>
      </div>
      <textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        rows={2}
        placeholder="... --- ..."
        dir="ltr"
        className="w-full rounded-xl bg-surface border-2 border-outline-variant p-3 font-mono text-sm text-primary outline-none focus:border-primary"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setInput((prev) => prev + ".")}
          className="px-4 py-2 rounded-xl border border-outline-variant bg-surface-container-high hover:border-primary font-bold text-sm text-on-surface cursor-pointer"
        >
          • {t("learn.dot")}
        </button>
        <button
          type="button"
          onClick={() => setInput((prev) => prev + "-")}
          className="px-4 py-2 rounded-xl border border-outline-variant bg-surface-container-high hover:border-primary font-bold text-sm text-on-surface cursor-pointer"
        >
          − {t("learn.dash")}
        </button>
        <button
          type="button"
          onClick={() => setInput((prev) => (prev.endsWith(" ") ? prev : `${prev} `))}
          className="px-3 py-2 rounded-xl border border-outline-variant bg-surface-container-low hover:border-primary text-xs font-semibold text-on-surface cursor-pointer"
        >
          {t("academy.keyer.letterGap")}
        </button>
        <button
          type="button"
          onClick={() => setInput((prev) => `${prev.trimEnd()} / `)}
          className="px-3 py-2 rounded-xl border border-outline-variant bg-surface-container-low hover:border-primary text-xs font-semibold text-on-surface cursor-pointer"
        >
          {t("academy.keyer.wordGap")}
        </button>
        <button
          type="button"
          disabled={!input}
          onClick={() => setInput((prev) => prev.slice(0, -1))}
          aria-label="Backspace"
          className="p-2 rounded-xl border border-outline-variant bg-surface-container-low hover:border-primary disabled:opacity-40 text-on-surface cursor-pointer"
        >
          <Delete className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={!input}
          onClick={() => setInput("")}
          aria-label={t("common.clear")}
          className="p-2 rounded-xl border border-outline-variant bg-surface-container-low hover:border-error disabled:opacity-40 text-on-surface-variant hover:text-error cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
      <div className="rounded-xl bg-surface-container-low border border-outline-variant/40 px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
        <span className="text-on-surface-variant">{t("games.emergencyRelay.decodedPreview")}:</span>
        <span className="font-mono font-bold text-on-surface truncate">
          {input.trim() ? morseToText(input) || "…" : "—"}
        </span>
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={submit}
          className="px-6 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer"
        >
          {t("academy.qso.transmitReply")}
        </button>
      </div>
      {feedback === "incorrect" && (
        <p className="text-xs font-mono text-error text-center">{textToMorse(sc.message)}</p>
      )}
    </div>
  );
}

// ── Games Hub Screen ──────────────────────────────────────────────
const GAME_LIST: { id: GameId; titleKey: string; descKey: string; icon: typeof Gamepad2 }[] = [
  { id: "morseInvaders", titleKey: "games.morseInvaders.title", descKey: "games.morseInvaders.cardDescription", icon: Gamepad2 },
  { id: "signalRush", titleKey: "games.signalRush.title", descKey: "games.signalRush.cardDescription", icon: Gauge },
  { id: "decodeTranslate", titleKey: "games.decodeTranslate.title", descKey: "games.decodeTranslate.cardDescription", icon: Headphones },
  { id: "morseMatch", titleKey: "games.morseMatch.title", descKey: "games.morseMatch.cardDescription", icon: Grid2x2 },
  { id: "emergencyRelay", titleKey: "games.emergencyRelay.title", descKey: "games.emergencyRelay.cardDescription", icon: Radio },
];

export function GamesScreen() {
  const { t } = useTranslation();
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [highScores, setHighScores] = useState<Record<GameId, number>>({
    morseInvaders: 0,
    signalRush: 0,
    decodeTranslate: 0,
    morseMatch: 0,
    emergencyRelay: 0,
  });
  const [playedGames, setPlayedGames] = useState<GameId[]>([]);
  const { loaded, progress, lessonIndex, recordAttempt } = useLearnProgress();

  const refreshScores = useCallback(async () => {
    const entries = await Promise.all(GAME_LIST.map(async (g) => [g.id, await getHighScore(g.id)] as const));
    setHighScores(Object.fromEntries(entries) as Record<GameId, number>);
    setPlayedGames(await getPlayedGames());
  }, []);

  useEffect(() => {
    if (activeGame === null) void refreshScores();
  }, [activeGame, refreshScores]);

  if (!loaded) {
    return <div className="py-20 text-center text-on-surface-variant">{t("learn.loadingProgress")}</div>;
  }

  const pool = KOCH_ORDER.slice(0, Math.max(lessonIndex + 1, 1));
  const exit = () => setActiveGame(null);

  if (activeGame !== null) {
    const meta = GAME_LIST.find((g) => g.id === activeGame)!;
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between border-b border-outline-variant/50 pb-3">
          <button
            type="button"
            onClick={exit}
            className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{t("common.back")}</span>
          </button>
          <h1 className="text-lg font-bold text-on-surface">{t(meta.titleKey)}</h1>
          <div className="w-16" />
        </div>

        {activeGame === "morseInvaders" && (
          <MorseInvaders pool={pool} stats={progress.symbolStats} onAnswer={recordAttempt} onExit={exit} />
        )}
        {activeGame === "signalRush" && (
          <SignalRush pool={pool} stats={progress.symbolStats} onAnswer={recordAttempt} onExit={exit} />
        )}
        {activeGame === "decodeTranslate" && <DecodeTranslate onExit={exit} />}
        {activeGame === "morseMatch" && <MorseMatch pool={pool} onExit={exit} />}
        {activeGame === "emergencyRelay" && <EmergencyRelay onExit={exit} />}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">{t("games.title")}</h1>
        <p className="text-sm text-on-surface-variant">{t("games.description")}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {GAME_LIST.map((g) => {
          const Icon = g.icon;
          const played = playedGames.includes(g.id);
          const best = highScores[g.id];
          return (
            <div
              key={g.id}
              className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 flex flex-col justify-between gap-4 hover:border-primary/60 transition"
            >
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
                  <Icon className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-on-surface">{t(g.titleKey)}</h2>
                  <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">{t(g.descKey)}</p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-outline-variant/40">
                <span className="text-xs text-on-surface-variant">
                  {played ? t("games.best", { score: best }) : t("games.notPlayedYet")}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveGame(g.id)}
                  className="px-4 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  {t("games.play")}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
