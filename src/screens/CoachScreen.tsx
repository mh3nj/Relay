import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Play,
  CheckCircle2,
  XCircle,
  Copy,
  Trophy,
  Target,
  BookOpen,
  Radio,
  Keyboard,
  Volume2,
} from "lucide-react";
import { useNavigation } from "@/core/navigation";
import { useLearnProgress } from "@/core/useLearnProgress";
import { useAudioDefaults } from "@/core/useAudioDefaults";
import { playMorse, stopMorse } from "@/core/audioPlayer";
import { getActiveDays } from "@/core/streak";
import { getSessionLog, type SessionLogEntry } from "@/core/sessionLog";
import { awardXp } from "@/core/xp";
import {
  WEEKLY_MISSIONS,
  claimMission,
  compareChallenges,
  elementTimingFor,
  ensurePlan,
  gradeCoachTask,
  keyFeedback,
  loadCoachState,
  makeChallengeCode,
  missionProgress,
  skipCoachTask,
  parseChallengeCode,
  recordSequenceAnswer,
  saveCoachState,
  startNewPlan,
  storyChapterForLesson,
  weekKeyOf,
  weeklyReport,
  type CoachReport,
  type CoachState,
  type CoachTask,
  type KeyFeedback,
} from "@/core/coach";
import {
  entriesForWeek,
  makeLeaderboardEntry,
  sanitizeLeaderName,
  type LeaderboardEntry,
} from "@/core/leaderboard";
import {
  loadLeaderboardProfile,
  pullLeaderboard,
  pushLeaderboardEntry,
  saveLeaderboardProfile,
  type LeaderboardProfile,
} from "@/core/leaderboardClient";

const PHASES: { id: CoachTask["phase"]; titleKey: string; descKey: string; icon: typeof Target }[] = [
  { id: "warmup", titleKey: "coach.stepWarmup", descKey: "coach.stepWarmupDesc", icon: Target },
  { id: "review", titleKey: "coach.stepReview", descKey: "coach.stepReviewDesc", icon: Trophy },
  { id: "listen", titleKey: "coach.stepListen", descKey: "coach.stepListenDesc", icon: Play },
  { id: "radio", titleKey: "coach.stepRadio", descKey: "coach.stepRadioDesc", icon: Radio },
  { id: "send", titleKey: "coach.stepSend", descKey: "coach.stepSendDesc", icon: Keyboard },
];

interface PressRecord {
  sym: "." | "-";
  holdMs: number;
  expectedMs: number;
  fb: KeyFeedback;
}

const promptKeys: Record<CoachTask["kind"], string> = {
  letter: "coach.promptLetter",
  word: "coach.promptWord",
  callsign: "coach.promptCallsign",
  report: "coach.promptReport",
  send: "coach.promptSend",
};

function normalize(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function CoachScreen() {
  const { t } = useTranslation();
  const { navigate } = useNavigation();
  const { loaded, progress, lessonIndex, currentChar, recordAttempt } = useLearnProgress();
  const audio = useAudioDefaults();

  const [coach, setCoach] = useState<CoachState | null>(null);
  const [sessionLog, setSessionLog] = useState<SessionLogEntry[]>([]);
  const [activeDays, setActiveDays] = useState<string[]>([]);
  const [running, setRunning] = useState(false);

  const [input, setInput] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [feedback, setFeedback] = useState<{ correct: boolean } | null>(null);
  const [gradedTask, setGradedTask] = useState<CoachTask | null>(null);
  const [presses, setPresses] = useState<PressRecord[]>([]);
  const pressStartRef = useRef<number>(0);
  const [copied, setCopied] = useState(false);
  const [friendCode, setFriendCode] = useState("");
  const [compareResult, setCompareResult] = useState<"win" | "lose" | "draw" | "invalid" | null>(null);
  const [profile, setProfile] = useState<LeaderboardProfile | null>(null);
  const [leaderName, setLeaderName] = useState("");
  const [leaderEntries, setLeaderEntries] = useState<LeaderboardEntry[]>([]);
  const [leaderBusy, setLeaderBusy] = useState<"load" | "publish" | null>(null);
  const [leaderError, setLeaderError] = useState(false);
  const [leaderNotice, setLeaderNotice] = useState<"published" | "noScore" | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const applyState = useCallback((next: CoachState) => {
    setCoach(next);
    void saveCoachState(next);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    let cancelled = false;
    (async () => {
      const [stored, log, days] = await Promise.all([loadCoachState(), getSessionLog(), getActiveDays()]);
      if (cancelled) return;
      setSessionLog(log);
      setActiveDays(days);
      setCoach(ensurePlan(stored, progress, lessonIndex));
    })();
    return () => {
      cancelled = true;
    };
    // Plan is created once when the screen loads; it must not be rebuilt while the learner is in the middle of it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  useEffect(() => () => stopMorse(), []);

  // Shared weekly leaderboard: load this device's identity, then the board for this week.
  useEffect(() => {
    if (!loaded) return;
    let cancelled = false;
    (async () => {
      try {
        const p = await loadLeaderboardProfile();
        if (cancelled) return;
        setProfile(p);
        setLeaderName((prev) => prev || p.name);
        const doc = await pullLeaderboard();
        if (cancelled) return;
        setLeaderEntries(entriesForWeek(doc, weekKeyOf(new Date())));
        setLeaderError(false);
      } catch {
        if (!cancelled) setLeaderError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loaded]);

  const plan = coach?.plan ?? null;
  // While feedback is visible, keep showing the graded task until the learner presses Next.
  const task = feedback && gradedTask ? gradedTask : plan && !plan.completed ? plan.tasks[plan.index] : null;

  const report: CoachReport | null = useMemo(() => {
    if (!coach) return null;
    return weeklyReport(coach, sessionLog, activeDays, progress.symbolStats, lessonIndex);
  }, [coach, sessionLog, activeDays, progress.symbolStats, lessonIndex]);

  const playTask = useCallback(
    (target: CoachTask) => {
      playMorse(target.audio, {
        wpm: audio.wpm,
        farnsworthWpm: audio.farnsworthWpm ?? undefined,
        frequency: audio.frequency,
        volume: audio.volume,
      });
    },
    [audio]
  );

  // Auto-play the audio when a listening task appears.
  useEffect(() => {
    if (!running || !task || task.kind === "send") return;
    const timer = window.setTimeout(() => playTask(task), 250);
    return () => window.clearTimeout(timer);
  }, [running, task, playTask]);

  const resetRunner = () => {
    setInput("");
    setRevealed(false);
    setFeedback(null);
    setGradedTask(null);
    setPresses([]);
    stopMorse();
  };

  const submitTask = async (correct: boolean, actual?: string) => {
    if (!coach || !task || feedback) return;
    const next = gradeCoachTask(coach, task, correct);
    applyState(next);
    if ((task.kind === "letter" || task.kind === "send") && task.char) {
      recordAttempt(task.char, correct, actual);
    } else {
      void recordSequenceAnswer(correct);
    }
    setGradedTask(task);
    setFeedback({ correct });
  };

  const skipTask = () => {
    if (!coach || !task) return;
    const next = skipCoachTask(coach);
    applyState(next);
    resetRunner();
    if (next.plan?.completed) setRunning(false);
  };

  const handleNext = () => {
    resetRunner();
    if (coach?.plan?.completed) setRunning(false);
  };

  const handleCheck = () => {
    if (!task) return;
    if (task.kind === "send") {
      const pressed = presses.map((p) => p.sym).join("");
      void submitTask(pressed === task.audio, pressed);
      return;
    }
    const typed = normalize(input);
    if (!typed) return;
    void submitTask(typed === normalize(task.answer), typed);
  };

  const handlePressDown = () => {
    pressStartRef.current = performance.now();
  };

  const handlePressUp = (sym: "." | "-") => {
    if (!task || task.kind !== "send" || feedback) return;
    const holdMs = Math.max(1, Math.round(performance.now() - pressStartRef.current));
    const timing = elementTimingFor(audio.wpm);
    const expectedMs = sym === "." ? timing.ditMs : timing.dahMs;
    const fb = keyFeedback(holdMs, expectedMs);
    const nextPresses = [...presses, { sym, holdMs, expectedMs, fb }];
    setPresses(nextPresses);
    const pressed = nextPresses.map((p) => p.sym).join("");
    if (!task.audio.startsWith(pressed)) {
      // A wrong element can never become correct, so grade it as incorrect right away.
      void submitTask(false, pressed);
      return;
    }
    if (pressed.length === task.audio.length) {
      void submitTask(pressed === task.audio, pressed);
    }
  };

  const handleStartAnother = () => {
    if (!coach) return;
    applyState(startNewPlan(coach, progress, lessonIndex));
    resetRunner();
    setRunning(false);
  };

  const handleClaim = async (id: (typeof WEEKLY_MISSIONS)[number]["id"]) => {
    if (!coach) return;
    const result = claimMission(coach, id, activeDays);
    if (result.xp <= 0) return;
    applyState(result.state);
    await awardXp(result.xp);
  };

  const code = coach ? makeChallengeCode(coach) : null;
  const mine = code ? parseChallengeCode(code) : null;
  const missionProg = coach ? missionProgress(coach, activeDays) : { days: 0, sessions: 0, correct: 0 };

  const handleCompare = () => {
    if (!mine) return;
    const parsed = parseChallengeCode(friendCode);
    if (!parsed || parsed.week !== mine.week) {
      setCompareResult("invalid");
      return;
    }
    setCompareResult(compareChallenges(mine, parsed));
  };

  const refreshLeaderboard = async () => {
    setLeaderBusy("load");
    setLeaderError(false);
    try {
      const doc = await pullLeaderboard();
      setLeaderEntries(entriesForWeek(doc, weekKeyOf(new Date())));
    } catch {
      setLeaderError(true);
    } finally {
      setLeaderBusy(null);
    }
  };

  const publishScore = async () => {
    if (!coach || leaderBusy) return;
    if (coach.week.total === 0) {
      setLeaderNotice("noScore");
      return;
    }
    setLeaderBusy("publish");
    setLeaderError(false);
    setLeaderNotice(null);
    try {
      const base = profile ?? (await loadLeaderboardProfile());
      const name = sanitizeLeaderName(leaderName, t("coach.leaderAnon"));
      const nextProfile: LeaderboardProfile = { id: base.id, name };
      await saveLeaderboardProfile(nextProfile);
      setProfile(nextProfile);
      const accuracy = Math.round((coach.week.correct / coach.week.total) * 100);
      const week = weekKeyOf(new Date());
      const entry = makeLeaderboardEntry(base.id, name, accuracy, coach.week.correct, Date.now(), t("coach.leaderAnon"));
      const doc = await pushLeaderboardEntry(week, entry);
      setLeaderEntries(entriesForWeek(doc, week));
      setLeaderNotice("published");
    } catch {
      setLeaderError(true);
    } finally {
      setLeaderBusy(null);
    }
  };

  const phaseCounts = (phase: CoachTask["phase"]) => {
    if (!plan) return { done: 0, total: 0 };
    const list = plan.tasks;
    let done = 0;
    let total = 0;
    list.forEach((item, idx) => {
      if (item.phase !== phase) return;
      total += 1;
      if (idx < plan.index) done += 1;
    });
    return { done, total };
  };

  const storyChapter = storyChapterForLesson(lessonIndex);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface">{t("coach.title")}</h1>
          <p className="text-sm text-on-surface-variant">{t("coach.subtitle")}</p>
          <p className="text-xs text-on-surface-variant mt-1 inline-flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5" />
            {t("coach.speedLabel", { wpm: audio.wpm, gap: audio.farnsworthWpm ?? audio.wpm })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate("dashboard")}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-outline-variant text-on-surface text-sm hover:bg-surface-container-high cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          {t("coach.close")}
        </button>
      </div>

      {!coach || !plan ? (
        <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-8 text-center text-sm text-on-surface-variant">
          {t("common.loading")}
        </div>
      ) : running && task ? (
        <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>
              {t("coach.task", {
                n: feedback && gradedTask ? plan.index : plan.index + 1,
                total: plan.tasks.length,
              })}
            </span>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                resetRunner();
              }}
              className="hover:underline cursor-pointer"
            >
              {t("coach.close")}
            </button>
          </div>
          <div className="h-2 rounded-full bg-surface-container-highest overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${Math.round((plan.index / plan.tasks.length) * 100)}%` }}
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-primary/15 text-primary text-xs font-semibold">
              {t(PHASES.find((p) => p.id === task.phase)?.titleKey ?? "coach.stepWarmup")}
            </span>
            {task.kind !== "send" && (
              <span className="text-xs text-on-surface-variant">{t("coach.listenOnly")}</span>
            )}
          </div>

          <h2 className="text-lg font-bold text-on-surface">{t(promptKeys[task.kind])}</h2>

          {task.kind === "send" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-center gap-6 rounded-xl bg-waveform-well border border-outline-variant/40 py-5">
                <span className="text-5xl font-bold text-sky-300">{task.answer}</span>
                <span className="font-mono text-2xl tracking-widest text-slate-100">{task.audio}</span>
              </div>
              <p className="text-xs text-on-surface-variant">{t("coach.tapToSend")}</p>
              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  aria-label={t("games.morseInvaders.dot")}
                  disabled={!!feedback}
                  onPointerDown={handlePressDown}
                  onPointerUp={() => handlePressUp(".")}
                  className="w-24 h-16 rounded-2xl bg-surface-container-high border border-outline-variant text-2xl font-bold text-on-surface hover:border-primary disabled:opacity-50 cursor-pointer select-none"
                >
                  •
                </button>
                <button
                  type="button"
                  aria-label={t("games.morseInvaders.dash")}
                  disabled={!!feedback}
                  onPointerDown={handlePressDown}
                  onPointerUp={() => handlePressUp("-")}
                  className="w-28 h-16 rounded-2xl bg-surface-container-high border border-outline-variant text-2xl font-bold text-on-surface hover:border-primary disabled:opacity-50 cursor-pointer select-none"
                >
                  –
                </button>
              </div>
              {presses.length > 0 && (
                <div className="flex flex-wrap gap-2 justify-center">
                  {presses.map((p, i) => (
                    <span
                      key={i}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                        p.fb.ok
                          ? "bg-primary/15 text-primary"
                          : "bg-error-container/50 text-error"
                      }`}
                    >
                      {p.sym === "." ? "•" : "–"}{" "}
                      {p.fb.direction === "good"
                        ? t("coach.keyGood")
                        : p.fb.direction === "long"
                          ? t("coach.keyLong", { percent: p.fb.percentOff })
                          : t("coach.keyShort", { percent: p.fb.percentOff })}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => playTask(task)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary/15 text-primary text-sm font-semibold hover:bg-primary/25 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  {t("coach.play")}
                </button>
                {revealed && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-container-high text-on-surface font-mono text-sm tracking-wider">
                    {task.answer}
                  </span>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCheck();
                  }}
                  disabled={!!feedback}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={t("coach.answerPlaceholder")}
                  className="flex-1 rounded-xl bg-surface-container-lowest border border-outline-variant/60 px-3.5 py-2.5 text-sm font-mono uppercase tracking-widest text-on-surface focus:outline-none focus:border-primary disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={handleCheck}
                  disabled={!!feedback || !input.trim()}
                  className="px-4 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {t("coach.check")}
                </button>
              </div>
            </div>
          )}

          {feedback && (
            <div
              className={`rounded-xl px-4 py-3 text-sm flex items-start gap-2.5 ${
                feedback.correct
                  ? "bg-primary/15 text-primary border border-primary/40"
                  : "bg-error-container/40 text-error border border-error/40"
              }`}
            >
              {feedback.correct ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
              )}
              <span>
                {feedback.correct ? t("coach.correct") : t("coach.incorrect", { answer: task.answer })}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {feedback ? (
              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-2 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-90 cursor-pointer"
              >
                {plan.index >= plan.tasks.length ? t("coach.finish") : t("coach.next")}
              </button>
            ) : (
              <>
                {task.kind !== "send" && !revealed && (
                  <button
                    type="button"
                    onClick={() => setRevealed(true)}
                    className="px-3 py-2 rounded-xl border border-outline-variant text-on-surface text-sm hover:bg-surface-container-high cursor-pointer"
                  >
                    {t("coach.showAnswer")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={skipTask}
                  className="px-3 py-2 rounded-xl border border-outline-variant text-on-surface-variant text-sm hover:bg-surface-container-high cursor-pointer"
                >
                  {t("coach.skip")}
                </button>
              </>
            )}
          </div>
        </section>
      ) : (
        <>
          {/* Today's plan */}
          <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-on-surface">{t("coach.planTitle")}</h2>
              {plan.completed && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <CheckCircle2 className="w-4 h-4" />
                  {t("coach.doneToday")}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PHASES.map((phase) => {
                const Icon = phase.icon;
                const { done, total } = phaseCounts(phase.id);
                const complete = total > 0 && done >= total;
                return (
                  <div
                    key={phase.id}
                    className={`rounded-xl border p-3 flex items-start gap-3 ${
                      complete
                        ? "bg-primary/10 border-primary/40"
                        : "bg-surface-container-low border-outline-variant/50"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center shrink-0">
                      {complete ? (
                        <CheckCircle2 className="w-4 h-4 text-primary" />
                      ) : (
                        <Icon className="w-4 h-4 text-primary" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-on-surface">{t(phase.titleKey)}</span>
                        <span className="text-xs font-mono text-on-surface-variant">
                          {done}/{total}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface-variant mt-0.5">{t(phase.descKey)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            {plan.completed ? (
              <div className="space-y-2">
                <p className="text-sm text-primary font-medium">{t("coach.sessionDone")}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleStartAnother}
                    className="px-4 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-90 cursor-pointer"
                  >
                    {t("coach.startAnother")}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("dashboard")}
                    className="px-4 py-2.5 rounded-xl border border-outline-variant text-on-surface text-sm hover:bg-surface-container-high cursor-pointer"
                  >
                    {t("coach.close")}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setRunning(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-90 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                {plan.index > 0 ? t("coach.continue") : t("coach.start")}
              </button>
            )}
          </section>

          {/* Weekly report */}
          {report && (
            <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-4">
              <h2 className="text-base font-bold text-on-surface">{t("coach.reportTitle")}</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { label: t("coach.reportSessions"), value: `${report.sessions}` },
                  { label: t("coach.reportAvgWpm"), value: report.avgWpm > 0 ? `${report.avgWpm} WPM` : "—" },
                  { label: t("coach.reportAccuracy"), value: report.avgAccuracy > 0 ? `${report.avgAccuracy}%` : "—" },
                  { label: t("coach.reportActiveDays"), value: `${report.activeDays}/7` },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl bg-surface-container-low border border-outline-variant/50 p-3"
                  >
                    <div className="text-xs text-on-surface-variant">{item.label}</div>
                    <div className="text-lg font-bold text-on-surface tabular-nums">{item.value}</div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-on-surface-variant">
                <span>
                  {t("coach.reportWeakest")}:{" "}
                  <strong className="text-on-surface font-semibold">
                    {report.weakest.length > 0 ? report.weakest.join(" · ") : "—"}
                  </strong>
                </span>
                <span>
                  {t("coach.reportDue")}:{" "}
                  <strong className="text-on-surface font-semibold">{report.dueCount}</strong>
                </span>
              </div>
              <p className="text-sm text-primary font-medium">
                {report.dueCount > 0
                  ? t("coach.goalReview", { count: report.dueCount })
                  : report.answers === 0
                    ? t("coach.goalPractice")
                    : t("coach.goalKeep")}
              </p>
            </section>
          )}

          {/* Weekly missions */}
          <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-3">
            <h2 className="text-base font-bold text-on-surface">{t("coach.missionsTitle")}</h2>
            {WEEKLY_MISSIONS.map((mission) => {
              const value = missionProg[mission.id];
              const pct = Math.min(100, Math.round((value / mission.target) * 100));
              const claimed = coach.week.claimed.includes(mission.id);
              const complete = value >= mission.target;
              const labelKey =
                mission.id === "days"
                  ? "coach.missionDays"
                  : mission.id === "sessions"
                    ? "coach.missionSessions"
                    : "coach.missionCorrect";
              return (
                <div key={mission.id} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-on-surface">{t(labelKey, { n: mission.target })}</span>
                    {claimed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t("coach.claimed")}
                      </span>
                    ) : complete ? (
                      <button
                        type="button"
                        onClick={() => void handleClaim(mission.id)}
                        className="px-3 py-1 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:opacity-90 cursor-pointer"
                      >
                        {t("coach.claim", { xp: mission.xp })}
                      </button>
                    ) : (
                      <span className="text-xs font-mono text-on-surface-variant">
                        {Math.min(value, mission.target)}/{mission.target}
                      </span>
                    )}
                  </div>
                  <div className="h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
                    <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </section>

          {/* Weekly challenge */}
          <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-3">
            <h2 className="text-base font-bold text-on-surface">{t("coach.challengeTitle")}</h2>
            <p className="text-sm text-on-surface-variant">{t("coach.challengeDesc")}</p>
            {code ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-on-surface-variant">{t("coach.challengeCode")}:</span>
                <code className="px-3 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant/60 font-mono text-sm text-on-surface">
                  {code}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(code);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-outline-variant text-on-surface text-xs font-semibold hover:bg-surface-container-high cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copied ? t("coach.challengeCopied") : t("coach.challengeCopy")}
                </button>
              </div>
            ) : (
              <p className="text-xs text-on-surface-variant">{t("coach.challengeNeedData")}</p>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={friendCode}
                onChange={(e) => setFriendCode(e.target.value)}
                placeholder={t("coach.challengeInput")}
                className="flex-1 rounded-xl bg-surface-container-lowest border border-outline-variant/60 px-3 py-2 text-sm font-mono text-on-surface focus:outline-none focus:border-primary"
              />
              <button
                type="button"
                onClick={handleCompare}
                disabled={!mine || !friendCode.trim()}
                className="px-4 py-2 rounded-xl border border-outline-variant text-on-surface text-sm font-medium hover:bg-surface-container-high disabled:opacity-50 cursor-pointer"
              >
                {t("coach.compare")}
              </button>
            </div>
            {compareResult && (
              <p
                className={`text-sm font-medium ${
                  compareResult === "win" || compareResult === "draw" ? "text-primary" : "text-error"
                }`}
              >
                {compareResult === "win"
                  ? t("coach.challengeWin")
                  : compareResult === "lose"
                    ? t("coach.challengeLose")
                    : compareResult === "draw"
                      ? t("coach.challengeDraw")
                      : t("coach.challengeInvalid")}
              </p>
            )}

            {/* Shared online leaderboard */}
            <div className="rounded-xl bg-surface-container-lowest border border-outline-variant/50 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                  <Trophy className="w-4 h-4 text-primary" />
                  {t("coach.leaderTitle")}
                </div>
                <button
                  type="button"
                  onClick={() => void refreshLeaderboard()}
                  disabled={leaderBusy !== null}
                  className="px-3 py-1 rounded-lg border border-outline-variant text-on-surface text-xs font-medium hover:bg-surface-container-high disabled:opacity-50 cursor-pointer"
                >
                  {t("coach.leaderRefresh")}
                </button>
              </div>
              <p className="text-xs text-on-surface-variant">{t("coach.leaderDesc")}</p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={leaderName}
                  onChange={(e) => setLeaderName(e.target.value)}
                  maxLength={16}
                  placeholder={t("coach.leaderName")}
                  aria-label={t("coach.leaderName")}
                  className="flex-1 rounded-xl bg-surface-container border border-outline-variant/60 px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => void publishScore()}
                  disabled={leaderBusy !== null}
                  className="px-4 py-2 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {leaderBusy === "publish" ? t("coach.leaderPublishing") : t("coach.leaderPublish")}
                </button>
              </div>
              {leaderNotice === "published" && (
                <p className="text-xs font-medium text-primary">{t("coach.leaderPublished")}</p>
              )}
              {leaderNotice === "noScore" && (
                <p className="text-xs text-on-surface-variant">{t("coach.leaderNoScore")}</p>
              )}
              {leaderError && <p className="text-xs text-error">{t("coach.leaderError")}</p>}
              {leaderEntries.length === 0 ? (
                leaderError ? null : <p className="text-xs text-on-surface-variant">{t("coach.leaderEmpty")}</p>
              ) : (
                <ol className="space-y-1">
                  {leaderEntries.map((entry, index) => (
                    <li
                      key={entry.id}
                      className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${
                        entry.id === profile?.id ? "bg-primary/15" : "bg-surface-container-lowest"
                      }`}
                    >
                      <span className="w-6 shrink-0 text-xs font-mono text-on-surface-variant tabular-nums">
                        {index + 1}.
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium text-on-surface">{entry.name}</span>
                      {entry.id === profile?.id && (
                        <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-primary/20 text-primary">
                          {t("coach.leaderYou")}
                        </span>
                      )}
                      <span className="shrink-0 text-xs font-mono text-on-surface-variant tabular-nums">
                        {t("coach.leaderScore", { accuracy: entry.accuracy, correct: entry.correct })}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>

          {/* Story campaign */}
          <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-primary" />
              <h2 className="text-base font-bold text-on-surface">{t("coach.storyTitle")}</h2>
            </div>
            <p className="text-sm text-on-surface-variant">{t("coach.storyDesc")}</p>
            <div className="space-y-2">
              {[0, 1, 2, 3, 4].map((chapter) => {
                const current = chapter === storyChapter;
                const reached = chapter <= storyChapter;
                return (
                  <div
                    key={chapter}
                    className={`rounded-xl border p-3 ${
                      current
                        ? "border-primary bg-primary/10"
                        : reached
                          ? "border-outline-variant/50 bg-surface-container-low"
                          : "border-outline-variant/30 bg-surface-container-low opacity-60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-on-surface">
                        {t(`coach.story${chapter}Title`)}
                      </span>
                      {current && (
                        <span className="text-[11px] font-semibold text-primary shrink-0">
                          {t("coach.storyCurrent")}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      {t(`coach.story${chapter}Desc`)}
                    </p>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => navigate("learn")}
              className="px-4 py-2.5 rounded-xl bg-primary/15 text-primary text-sm font-semibold hover:bg-primary/25 cursor-pointer"
            >
              {t("coach.storyGoLesson", { char: currentChar })}
            </button>
          </section>
        </>
      )}
    </div>
  );
}
