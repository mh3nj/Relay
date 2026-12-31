import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { DashboardStats } from "./progressTypes";
import { useLearnProgress } from "./useLearnProgress";
import { getCurrentStreak } from "./streak";
import { getSessionLog } from "./sessionLog";
import { overallMasteryPercent } from "./mastery";
import { CHAR_TO_MORSE } from "./morse";
import { getTotalXp, computeXpProgress } from "./xp";
import { getDailyChallenge } from "./dailyChallenge";
import { getPlayedGames } from "./highScores";
import { computeBadges } from "./badges";
import { buildWpmHistory, type WpmRange } from "./wpmHistory";

const RANGES: WpmRange[] = ["week", "month", "all"];

const EMPTY_XP = computeXpProgress(0);

const EMPTY_WPM_BY_RANGE: Record<WpmRange, { label: string; wpm: number }[]> = {
  week: [],
  month: [],
  all: [],
};

const EMPTY_STATS: DashboardStats = {
  streakDays: 0,
  currentLessonChar: "K",
  currentLessonCode: "-.-",
  overallMasteryPct: 0,
  dailyChallenge: { labelKey: "dashboard.dailyChallengeGoal", target: 5, done: 0, total: 5 },
  weakSymbols: [],
  badges: [],
  wpmHistoryByRange: EMPTY_WPM_BY_RANGE,
  xpProgress: EMPTY_XP,
};

export function useDashboardStats(): DashboardStats {
  const { t, i18n } = useTranslation();
  const { loaded, progress, currentChar, lessonIndex } = useLearnProgress();
  const [stats, setStats] = useState<DashboardStats>(EMPTY_STATS);

  useEffect(() => {
    if (!loaded) return;
    let cancelled = false;

    const dayLabels = [
      t("common.daySun"),
      t("common.dayMon"),
      t("common.dayTue"),
      t("common.dayWed"),
      t("common.dayThu"),
      t("common.dayFri"),
      t("common.daySat"),
    ];

    (async () => {
      const [streakDays, sessionLog, totalXp, challenge, playedGames] = await Promise.all([
        getCurrentStreak(),
        getSessionLog(),
        getTotalXp(),
        getDailyChallenge(),
        getPlayedGames(),
      ]);
      if (cancelled) return;

      const weakSymbols = Object.entries(progress.symbolStats)
        .filter(([, stat]) => stat.attempts >= 3)
        .map(([char, stat]) => ({
          char,
          code: CHAR_TO_MORSE[char] ?? "",
          accuracy: Math.round((stat.correct / stat.attempts) * 100),
        }))
        .filter((s) => s.accuracy < 80)
        .sort((a, b) => a.accuracy - b.accuracy)
        .slice(0, 3);

      const wpmHistoryByRange = Object.fromEntries(
        RANGES.map((range) => [range, buildWpmHistory(sessionLog, range, { dayLabels })])
      ) as Record<WpmRange, { label: string; wpm: number }[]>;

      const maxWpm = sessionLog.length > 0 ? Math.max(...sessionLog.map((e) => e.wpm)) : 0;
      const xpProgress = computeXpProgress(totalXp);

      setStats({
        streakDays,
        currentLessonChar: currentChar,
        currentLessonCode: CHAR_TO_MORSE[currentChar] ?? "",
        overallMasteryPct: overallMasteryPercent(progress.symbolStats, lessonIndex),
        dailyChallenge: {
          labelKey: "dashboard.dailyChallengeGoal",
          target: challenge.target,
          done: challenge.correctCount,
          total: challenge.target,
        },
        weakSymbols,
        badges: computeBadges({
          lessonIndex,
          symbolStats: progress.symbolStats,
          maxSessionWpm: maxWpm,
          streakDays,
          playedGames,
          level: xpProgress.level,
        }).slice(0, 6),
        wpmHistoryByRange,
        xpProgress,
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [loaded, progress, currentChar, lessonIndex, i18n.language, t]);

  return stats;
}
