import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Flame,
  Trophy,
  Target,
  Brain,
  GraduationCap,
  Zap,
  Gauge,
  Ear,
  Gamepad2,
  Star,
  Award,
  Lock,
  ArrowRight,
  CheckCircle2,
  Compass,
  Sparkles,
} from "lucide-react";
import { useDashboardStats } from "@/core/useDashboardStats";
import { useNavigation } from "@/core/navigation";
import type { WpmRange } from "@/core/wpmHistory";

function BadgeIcon({ name, className }: { name: string; className?: string }) {
  switch (name) {
    case "brain":
      return <Brain className={className} />;
    case "learn":
      return <GraduationCap className={className} />;
    case "trophy":
      return <Trophy className={className} />;
    case "speed":
      return <Zap className={className} />;
    case "gauge":
      return <Gauge className={className} />;
    case "ear":
      return <Ear className={className} />;
    case "target":
      return <Target className={className} />;
    case "flame":
      return <Flame className={className} />;
    case "games":
      return <Gamepad2 className={className} />;
    case "star":
      return <Star className={className} />;
    case "medal":
      return <Award className={className} />;
    default:
      return <Trophy className={className} />;
  }
}

export function DashboardScreen() {
  const { t } = useTranslation();
  const stats = useDashboardStats();
  const { navigate } = useNavigation();
  const [range, setRange] = useState<WpmRange>("week");

  const hour = new Date().getHours();
  const greeting =
    hour < 12
      ? t("dashboard.greetingMorning")
      : hour < 18
        ? t("dashboard.greetingAfternoon")
        : t("dashboard.greetingEvening");

  const challengePct =
    stats.dailyChallenge.total > 0
      ? Math.min(100, Math.round((stats.dailyChallenge.done / stats.dailyChallenge.total) * 100))
      : 0;
  const challengeDone = stats.dailyChallenge.done >= stats.dailyChallenge.total;

  const wpmPoints = stats.wpmHistoryByRange[range] ?? [];
  const maxWpm = Math.max(10, ...wpmPoints.map((p) => p.wpm));
  const hasWpmData = wpmPoints.some((p) => p.wpm > 0);

  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - stats.overallMasteryPct / 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-on-surface">{t("dashboard.title")}</h1>
          <p className="text-sm text-on-surface-variant">{t("dashboard.description")}</p>
        </div>
      </div>

      {/* Welcome Hero */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5 text-tertiary font-semibold tabular-nums">
              <Flame className="w-3.5 h-3.5" />
              {t("dashboard.streakDays", { count: stats.streakDays })}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-primary tabular-nums">
              {t("progress.level", { level: stats.xpProgress.level })}
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl font-bold text-on-surface">{greeting}</h2>
          <p className="text-sm text-on-surface-variant max-w-xl">
            {t("dashboard.continuePrompt", { char: stats.currentLessonChar })}
          </p>

          {/* XP bar */}
          <div className="max-w-sm space-y-1">
            <div className="flex justify-between text-xs text-on-surface-variant tabular-nums">
              <span>{t("progress.level", { level: stats.xpProgress.level })}</span>
              <span>
                {t("progress.xpProgress", {
                  current: stats.xpProgress.xpIntoLevel,
                  total: stats.xpProgress.xpForNextLevel,
                })}
              </span>
            </div>
            <div className="h-2 rounded-full bg-surface-container-highest overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${stats.xpProgress.percentToNextLevel}%` }}
              />
            </div>
          </div>

          <div className="pt-1 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate("learn")}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm hover:opacity-90 transition cursor-pointer whitespace-nowrap"
            >
              <span>{t("dashboard.continueLesson", { char: stats.currentLessonChar })}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate("academy")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-outline-variant text-on-surface font-medium text-sm hover:bg-surface-container-high transition cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-primary" />
              <span>{t("nav.academy")}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate("practice")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-outline-variant text-on-surface font-medium text-sm hover:bg-surface-container-high transition cursor-pointer whitespace-nowrap"
            >
              {t("nav.practice")}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-center bg-waveform-well border border-outline-variant/40 rounded-2xl px-8 py-6 min-w-[160px]">
          <div className="text-center">
            <div className="text-5xl font-bold text-sky-300 leading-none">{stats.currentLessonChar}</div>
            <div className="mt-2 font-mono text-lg tracking-widest text-slate-100">
              {stats.currentLessonCode}
            </div>
          </div>
        </div>
      </section>

      {/* Daily Coach */}
      <section className="rounded-2xl bg-surface-container border border-primary/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            <h3 className="text-base font-bold text-on-surface">{t("coach.title")}</h3>
          </div>
          <p className="text-sm text-on-surface-variant">{t("coach.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={() => navigate("coach")}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm hover:opacity-90 transition cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{t("coach.open")}</span>
          <ArrowRight className="w-4 h-4 rtl:rotate-180" />
        </button>
      </section>

      {/* Daily Challenge */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2 flex-1">
          <div className="flex items-center gap-2">
            {challengeDone ? (
              <CheckCircle2 className="w-5 h-5 text-primary" />
            ) : (
              <Target className="w-5 h-5 text-tertiary" />
            )}
            <h3 className="text-base font-bold text-on-surface">{t("dashboard.dailyChallenge")}</h3>
            <span className="text-xs font-mono text-on-surface-variant ms-auto sm:ms-2">
              {stats.dailyChallenge.done}/{stats.dailyChallenge.total}
            </span>
          </div>
          <p className="text-sm text-on-surface-variant">
            {challengeDone
              ? t("dashboard.challengeComplete")
              : t("dashboard.dailyChallengeGoal", { target: stats.dailyChallenge.target })}
          </p>
          <div className="h-2 rounded-full bg-surface-container-highest overflow-hidden max-w-md">
            <div
              className="h-full bg-tertiary transition-all duration-300"
              style={{ width: `${challengePct}%` }}
            />
          </div>
        </div>

        <div className="flex gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate("practice")}
            className="px-4 py-2 rounded-xl bg-primary/15 text-primary font-semibold text-sm hover:bg-primary/25 transition cursor-pointer"
          >
            {t("dashboard.startChallenge")}
          </button>
          <button
            type="button"
            onClick={() => navigate("games")}
            className="px-4 py-2 rounded-xl border border-outline-variant text-on-surface text-sm font-medium hover:bg-surface-container-high transition cursor-pointer"
          >
            {t("dashboard.playAGame")}
          </button>
        </div>
      </section>

      {/* Mastery & Weak Symbols */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 flex items-center gap-5">
          <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="var(--surface-container-highest)"
                strokeWidth="8"
              />
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="var(--primary)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="absolute text-lg font-bold text-on-surface">{stats.overallMasteryPct}%</span>
          </div>
          <div>
            <h3 className="text-base font-bold text-on-surface">{t("dashboard.overallMastery")}</h3>
            <p className="text-xs text-on-surface-variant mt-1">
              {t("progress.masteryLabel", { percent: stats.overallMasteryPct })}
            </p>
            <button
              type="button"
              onClick={() => navigate("progress")}
              className="mt-3 text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              {t("nav.progress")} →
            </button>
          </div>
        </section>

        <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-on-surface">{t("dashboard.needsReview")}</h3>
            {stats.weakSymbols.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  navigate("practice", { focusChars: stats.weakSymbols.map((s) => s.char) })
                }
                className="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                {t("common.reviewWeakSymbols")}
              </button>
            )}
          </div>

          {stats.weakSymbols.length === 0 ? (
            <p className="text-sm text-on-surface-variant">{t("progress.dueForReviewEmpty")}</p>
          ) : (
            <div className="grid grid-cols-3 gap-2.5">
              {stats.weakSymbols.map((sym) => (
                <button
                  key={sym.char}
                  type="button"
                  onClick={() => navigate("practice", { focusChars: [sym.char] })}
                  className="rounded-xl bg-surface-container-high border border-outline-variant/50 p-2.5 text-center hover:border-primary transition cursor-pointer"
                >
                  <div className="text-lg font-bold text-on-surface">{sym.char}</div>
                  <div className="text-xs font-mono text-primary">{sym.code}</div>
                  <div className="text-[11px] text-error mt-0.5">{sym.accuracy}%</div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Badges */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-on-surface">{t("dashboard.recentBadges")}</h3>
          <button
            type="button"
            onClick={() => navigate("progress")}
            className="text-xs font-semibold text-primary hover:underline cursor-pointer"
          >
            {t("progress.badgesTitle")} →
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {stats.badges.map((badge) => (
            <div
              key={badge.id}
              className={`rounded-xl border p-3 flex flex-col items-center text-center gap-1.5 ${
                badge.earned
                  ? "bg-primary/10 border-primary/40 text-on-surface"
                  : "bg-surface-container-low border-outline-variant/40 text-on-surface-variant opacity-60"
              }`}
            >
              <div className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center">
                {badge.earned ? (
                  <BadgeIcon name={badge.icon} className="w-4 h-4 text-primary" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-outline" />
                )}
              </div>
              <span className="text-xs font-medium leading-tight">{t(badge.labelKey)}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Speed Progression (WPM) */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-on-surface">{t("dashboard.speedProgression")}</h3>
          <div className="inline-flex rounded-lg bg-surface-container-high p-0.5 border border-outline-variant/50">
            {(
              [
                ["week", "common.rangeWeek"],
                ["month", "common.rangeMonth"],
                ["all", "common.rangeAll"],
              ] as const
            ).map(([r, key]) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                  range === r
                    ? "bg-primary text-on-primary"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {t(key)}
              </button>
            ))}
          </div>
        </div>

        {!hasWpmData ? (
          <div className="h-36 flex items-center justify-center rounded-xl bg-surface-container-low border border-outline-variant/40 text-sm text-on-surface-variant">
            {t("dashboard.noSpeedDataYet")}
          </div>
        ) : (
          <div className="h-44 flex items-end gap-2 pt-4 px-2 rounded-xl bg-surface-container-low border border-outline-variant/40 pb-2">
            {wpmPoints.map((pt, idx) => {
              const heightPct = Math.max(4, Math.round((pt.wpm / maxWpm) * 100));
              return (
                <div key={`${pt.label}-${idx}`} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <span className="text-[10px] font-mono text-on-surface-variant">
                    {pt.wpm > 0 ? pt.wpm : ""}
                  </span>
                  <div
                    className="w-full max-w-[32px] rounded-t-md bg-primary/80 transition-all"
                    style={{ height: `${pt.wpm > 0 ? heightPct : 4}%`, opacity: pt.wpm > 0 ? 1 : 0.25 }}
                    title={`${pt.label}: ${pt.wpm} WPM`}
                  />
                  <span className="text-[10px] text-on-surface-variant truncate max-w-full">{pt.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
