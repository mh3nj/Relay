import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, Flame, Clock, Award, Lock, ArrowRight } from "lucide-react";
import { KOCH_ORDER, CHAR_TO_MORSE } from "@/core/morse";
import { useLearnProgress } from "@/core/useLearnProgress";
import {
  overallMasteryPercent,
  topConfusionPairs,
  dueForReviewChars,
  lowestAccuracyChars,
  tierFor,
  accuracyFor,
} from "@/core/mastery";
import { getSessionLog, getTotalPracticeSeconds, type SessionLogEntry } from "@/core/sessionLog";
import { getCurrentStreak, getActiveDays } from "@/core/streak";
import { getTotalXp, computeXpProgress } from "@/core/xp";
import { getPlayedGames, type GameId } from "@/core/highScores";
import { computeBadges } from "@/core/badges";
import { useNavigation } from "@/core/navigation";

export function ProgressScreen() {
  const { t } = useTranslation();
  const { navigate } = useNavigation();
  const { loaded, progress, lessonIndex } = useLearnProgress();
  const [sessionLog, setSessionLog] = useState<SessionLogEntry[]>([]);
  const [streakDays, setStreakDays] = useState(0);
  const [practiceSeconds, setPracticeSeconds] = useState(0);
  const [totalXp, setTotalXp] = useState(0);
  const [playedGames, setPlayedGames] = useState<GameId[]>([]);
  const [activeDays, setActiveDays] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  const loadAll = useCallback(async () => {
    const [log, streak, secs, xp, played, days] = await Promise.all([
      getSessionLog(),
      getCurrentStreak(),
      getTotalPracticeSeconds(),
      getTotalXp(),
      getPlayedGames(),
      getActiveDays(),
    ]);
    setSessionLog(log);
    setStreakDays(streak);
    setPracticeSeconds(secs);
    setTotalXp(xp);
    setPlayedGames(played);
    setActiveDays(days);
    setReady(true);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (!loaded || !ready) {
    return <div className="py-20 text-center text-on-surface-variant">{t("learn.loadingProgress")}</div>;
  }

  const masteryPct = overallMasteryPercent(progress.symbolStats, lessonIndex);
  const dueChars = dueForReviewChars(progress.symbolStats, lessonIndex);
  const confusionPairs = topConfusionPairs(progress.confusionPairs, 5);
  const mistakes = lowestAccuracyChars(progress.symbolStats, 8);
  const maxSessionWpm = sessionLog.reduce((m, e) => Math.max(m, e.wpm), 0);
  const xpProgress = computeXpProgress(totalXp);
  const badges = computeBadges({
    lessonIndex,
    symbolStats: progress.symbolStats,
    maxSessionWpm,
    streakDays,
    playedGames,
    level: xpProgress.level,
  });

  const practiceMins = Math.round(practiceSeconds / 60);

  // Build 84-day (12-week) heatmap calendar
  const activeSet = new Set(activeDays);
  const calendarDays = Array.from({ length: 84 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (83 - idx));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return { key, active: activeSet.has(key) };
  });

  const exportReport = () => {
    const report = {
      exportedAt: new Date().toISOString(),
      masteryPercent: masteryPct,
      streakDays,
      practiceSeconds,
      xp: xpProgress,
      lessonIndex,
      symbolStats: progress.symbolStats,
      confusionPairs: progress.confusionPairs,
      sessionLog,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `relay-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface">{t("progress.title")}</h1>
          <p className="text-sm text-on-surface-variant">{t("progress.description")}</p>
        </div>
        <button
          type="button"
          onClick={exportReport}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-high cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t("progress.exportReport")}</span>
        </button>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-primary/15 text-primary flex items-center justify-center font-bold">
            {masteryPct}%
          </div>
          <div>
            <div className="text-xs text-on-surface-variant">{t("progress.mastery")}</div>
            <div className="text-lg font-bold text-on-surface">{t("progress.masteryLabel", { percent: masteryPct })}</div>
          </div>
        </div>
        <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-secondary/15 text-secondary flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-on-surface-variant">{t("progress.practiceTime")}</div>
            <div className="text-lg font-bold text-on-surface">{t("common.minutes", { count: practiceMins })}</div>
          </div>
        </div>
        <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-tertiary/15 text-tertiary flex items-center justify-center">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-on-surface-variant">{t("progress.currentStreak")}</div>
            <div className="text-lg font-bold text-on-surface">{t("dashboard.streakDays", { count: streakDays })}</div>
          </div>
        </div>
      </div>

      {/* XP Level */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-2">
        <div className="flex items-center justify-between text-sm font-bold text-on-surface">
          <span>{t("progress.level", { level: xpProgress.level })}</span>
          <span className="font-mono text-xs text-primary">
            {t("progress.xpProgress", { current: xpProgress.xpIntoLevel, total: xpProgress.xpForNextLevel })}
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-surface-container-highest overflow-hidden">
          <div className="h-full bg-primary" style={{ width: `${xpProgress.percentToNextLevel}%` }} />
        </div>
      </section>

      {/* Due for Review & Confusing Pairs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-on-surface">{t("progress.dueForReview")}</h2>
            {dueChars.length > 0 && (
              <button
                type="button"
                onClick={() => navigate("practice", { focusChars: dueChars })}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                <span>{t("progress.reviewNow")}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {dueChars.length === 0 ? (
            <p className="text-sm text-on-surface-variant">{t("progress.dueForReviewEmpty")}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {dueChars.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => navigate("practice", { focusChars: [ch] })}
                  className="px-3 py-1.5 rounded-xl bg-surface-container-high border border-outline-variant/60 text-sm font-bold text-on-surface hover:border-primary cursor-pointer"
                >
                  {ch} <span className="font-mono text-xs text-primary">{CHAR_TO_MORSE[ch]}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-on-surface">{t("progress.confusingPairs")}</h2>
            {confusionPairs.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  navigate("practice", {
                    focusChars: Array.from(new Set(confusionPairs.flatMap((p) => [p.a, p.b]))),
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                <span>{t("progress.focusedPractice")}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {confusionPairs.length === 0 ? (
            <p className="text-sm text-on-surface-variant">{t("progress.noMixups")}</p>
          ) : (
            <div className="space-y-2">
              {confusionPairs.map((p) => (
                <div
                  key={`${p.a}-${p.b}`}
                  className="flex items-center justify-between rounded-xl bg-surface-container-high px-3.5 py-2 text-xs"
                >
                  <span className="font-bold text-on-surface">
                    {p.a} {t("progress.vs")} {p.b}
                  </span>
                  <span className="text-error font-semibold">
                    {t("progress.mixupCount", { count: p.count })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Mistake Notebook */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-on-surface">{t("progress.mistakeNotebook")}</h2>
          {mistakes.length > 0 && (
            <button
              type="button"
              onClick={() => navigate("practice", { focusChars: mistakes.map((m) => m.char) })}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              <span>{t("progress.focusedPractice")}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {mistakes.length === 0 ? (
          <p className="text-sm text-on-surface-variant">{t("progress.noMistakes")}</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {mistakes.map((m) => (
              <button
                key={m.char}
                type="button"
                onClick={() => navigate("practice", { focusChars: [m.char] })}
                className="rounded-xl bg-surface-container-low border border-outline-variant/50 hover:border-primary p-3 text-start transition cursor-pointer space-y-1"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-lg font-bold text-on-surface">{m.char}</span>
                  <span className="font-mono text-xs text-primary" dir="ltr">
                    {CHAR_TO_MORSE[m.char] ?? ""}
                  </span>
                </div>
                <div className="text-[11px] font-medium text-error">
                  {t("progress.missedCount", { misses: m.misses, percent: m.accuracy })}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Performance Trends */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-3">
        <h2 className="text-base font-bold text-on-surface">{t("progress.performanceTrends")}</h2>
        {sessionLog.length === 0 ? (
          <p className="text-sm text-on-surface-variant">{t("progress.trendEmptyState")}</p>
        ) : (
          <div className="flex items-end gap-2 h-36 pt-4 px-2 rounded-xl bg-surface-container-low border border-outline-variant/40 pb-2 overflow-x-auto">
            {sessionLog.slice(-16).map((entry, idx) => {
              const h = Math.max(8, Math.min(100, entry.wpm * 3));
              return (
                <div key={idx} className="min-w-[28px] flex-1 flex flex-col items-center justify-end h-full gap-1">
                  <span className="text-[10px] font-mono text-primary">{entry.wpm}</span>
                  <div className="w-full max-w-[24px] rounded-t bg-primary/80" style={{ height: `${h}%` }} />
                  <span className="text-[10px] text-on-surface-variant">{entry.accuracy}%</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Character Mastery Grid */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-on-surface">{t("progress.characterMastery")}</h2>
          <div className="flex gap-3 text-[11px] text-on-surface-variant">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-primary" /> {t("progress.mastered")}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-tertiary" /> {t("progress.learning")}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-outline-variant" /> {t("progress.notPracticedYet")}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-11 gap-2">
          {KOCH_ORDER.map((ch) => {
            const stat = progress.symbolStats[ch];
            const tier = tierFor(stat);
            const acc = Math.round(accuracyFor(stat) * 100);
            const cls =
              tier === "mastered"
                ? "bg-primary/20 border-primary text-primary"
                : tier === "confident"
                  ? "bg-primary/10 border-primary/50 text-on-surface"
                  : tier === "learning"
                    ? "bg-tertiary/15 border-tertiary/60 text-tertiary"
                    : "bg-surface-container-low border-outline-variant/40 text-on-surface-variant/60";
            return (
              <button
                key={ch}
                type="button"
                onClick={() => navigate("practice", { focusChars: [ch] })}
                title={
                  stat && stat.attempts > 0
                    ? t("progress.accuracyLabel", { percent: acc, attempts: stat.attempts })
                    : t("progress.notPracticedYet")
                }
                className={`rounded-xl border p-2 text-center hover:border-primary transition cursor-pointer ${cls}`}
              >
                <div className="text-sm font-bold">{ch}</div>
                <div className="text-[10px] font-mono opacity-80">{stat?.attempts ? `${acc}%` : "—"}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Badges & Activity Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-3">
          <h2 className="text-base font-bold text-on-surface">{t("progress.badgesTitle")}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {badges.map((b) => (
              <div
                key={b.id}
                className={`rounded-xl border p-3 flex items-center gap-2.5 ${
                  b.earned
                    ? "bg-primary/10 border-primary/40 text-on-surface"
                    : "bg-surface-container-low border-outline-variant/40 text-on-surface-variant opacity-55"
                }`}
              >
                {b.earned ? (
                  <Award className="w-4 h-4 text-primary shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-outline shrink-0" />
                )}
                <span className="text-xs font-medium leading-tight">{t(b.labelKey)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-on-surface">{t("progress.activityHeatmap")}</h2>
            <span className="text-xs text-on-surface-variant">
              {t("progress.activeDaysThisMonth", {
                count: calendarDays.slice(-30).filter((d) => d.active).length,
              })}
            </span>
          </div>
          <div className="grid grid-cols-12 gap-1.5">
            {calendarDays.map((day) => (
              <div
                key={day.key}
                title={day.key}
                className={`aspect-square rounded-sm ${
                  day.active ? "bg-primary" : "bg-surface-container-highest"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center justify-end gap-1.5 text-[10px] text-on-surface-variant">
            <span>{t("common.less")}</span>
            <span className="w-2.5 h-2.5 rounded-sm bg-surface-container-highest" />
            <span className="w-2.5 h-2.5 rounded-sm bg-primary" />
            <span>{t("common.more")}</span>
          </div>
        </section>
      </div>
    </div>
  );
}
