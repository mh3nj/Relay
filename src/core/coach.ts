import { kvGet, kvSet } from "./db";
import { KOCH_ORDER, CHAR_TO_MORSE, textToMorse, timingForWpm } from "./morse";
import type { LearnProgress, SymbolStat } from "./types";
import { awardXp, XP_REWARDS } from "./xp";
import { markActiveToday } from "./streak";
import { recordDailyChallengeCorrect } from "./dailyChallenge";

/**
 * Daily Coach engine: adaptive warm-up, spaced review, head-copy
 * listening, radio call copy, sending timing feedback, weekly
 * missions, weekly report, shareable weekly challenge code and the
 * story campaign chapter map. Pure logic lives here so both web and
 * Flutter ports can be tested without UI or storage.
 */

const COACH_KEY = "coachState";

export type CoachTaskKind = "letter" | "word" | "callsign" | "report" | "send";
export type CoachPhase = "warmup" | "review" | "listen" | "radio" | "send";

export interface CoachTask {
  kind: CoachTaskKind;
  phase: CoachPhase;
  answer: string;
  char?: string;
  audio: string;
}

export interface CoachSrsEntry {
  reps: number;
  dueAt: number;
  lastAt: number;
}

export interface CoachPlan {
  date: string;
  tasks: CoachTask[];
  index: number;
  completed: boolean;
}

export interface CoachWeek {
  key: string;
  sessions: number;
  correct: number;
  total: number;
  claimed: string[];
}

export interface CoachState {
  schemaVersion: 1;
  srs: Record<string, CoachSrsEntry>;
  plan: CoachPlan | null;
  week: CoachWeek;
  challenge: { week: string; accuracy: number; correct: number } | null;
}

export const SRS_INTERVAL_DAYS = [1, 3, 7, 21];
const WRONG_RETRY_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function dateKeyOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** ISO-8601 week key, e.g. "2026-W01". */
export function weekKeyOf(d: Date): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function srsIntervalDays(reps: number): number {
  const i = Math.max(0, Math.min(SRS_INTERVAL_DAYS.length - 1, Math.floor(reps)));
  return SRS_INTERVAL_DAYS[i];
}

export function emptyCoachState(now = Date.now()): CoachState {
  return {
    schemaVersion: 1,
    srs: {},
    plan: null,
    week: { key: weekKeyOf(new Date(now)), sessions: 0, correct: 0, total: 0, claimed: [] },
    challenge: null,
  };
}

export function normalizeCoachState(raw: unknown, now = Date.now()): CoachState {
  const base = emptyCoachState(now);
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<CoachState>;
  const week = r.week && typeof r.week.key === "string" ? r.week : base.week;
  return {
    schemaVersion: 1,
    srs: r.srs && typeof r.srs === "object" ? r.srs : {},
    plan: r.plan && Array.isArray(r.plan.tasks) ? r.plan : null,
    week: {
      key: week.key,
      sessions: Number(week.sessions) || 0,
      correct: Number(week.correct) || 0,
      total: Number(week.total) || 0,
      claimed: Array.isArray(week.claimed) ? week.claimed.map(String) : [],
    },
    challenge: r.challenge && typeof r.challenge.week === "string" ? r.challenge : null,
  };
}

/** Reset the per-week counters when a new week starts. */
export function rollWeek(state: CoachState, now = Date.now()): CoachState {
  const key = weekKeyOf(new Date(now));
  if (state.week.key === key) return state;
  return { ...state, week: { key, sessions: 0, correct: 0, total: 0, claimed: [] } };
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function accuracyOf(stat: SymbolStat): number {
  return stat.attempts > 0 ? stat.correct / stat.attempts : 0;
}

/** Symbols reached so far and practiced before, whose spaced review is due now. */
export function dueChars(
  state: CoachState,
  stats: Record<string, SymbolStat>,
  lessonIndex: number,
  now = Date.now()
): string[] {
  const pool = KOCH_ORDER.slice(0, Math.max(lessonIndex + 1, 1));
  const rows: { char: string; dueAt: number }[] = [];
  for (const char of pool) {
    const stat = stats[char];
    if (!stat || stat.attempts === 0) continue;
    const entry = state.srs[char];
    if (entry) {
      if (entry.dueAt <= now) rows.push({ char, dueAt: entry.dueAt });
    } else if (stat.lastPracticedAt && now - stat.lastPracticedAt >= DAY_MS) {
      rows.push({ char, dueAt: stat.lastPracticedAt });
    }
  }
  return rows.sort((a, b) => a.dueAt - b.dueAt).map((r) => r.char);
}

/** Weakest reached symbols (lowest accuracy first), adaptive drill order. */
export function weakChars(
  stats: Record<string, SymbolStat>,
  lessonIndex: number,
  limit = 4
): string[] {
  const pool = KOCH_ORDER.slice(0, Math.max(lessonIndex + 1, 1));
  return pool
    .filter((c) => {
      const s = stats[c];
      return s && s.attempts > 0 && accuracyOf(s) < 0.9;
    })
    .sort((a, b) => accuracyOf(stats[a]) - accuracyOf(stats[b]) || stats[b].attempts - stats[a].attempts)
    .slice(0, limit);
}

export function confusionDrillChars(confusionPairs: Record<string, number>, limit = 4): string[] {
  const out: string[] = [];
  const pairs = Object.entries(confusionPairs).sort((a, b) => b[1] - a[1]);
  for (const [key] of pairs) {
    for (const c of key.split("|")) {
      if (c && !out.includes(c)) out.push(c);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

export const CALLSIGN_PREFIXES = ["K", "W", "N", "KA", "KD", "W1", "K2", "VE", "DL", "EA", "JA", "VK"];
export const MY_CALLSIGN = "W1AW";

export function generateCallsign(rng: () => number): string {
  const prefix = CALLSIGN_PREFIXES[Math.floor(rng() * CALLSIGN_PREFIXES.length)];
  const digit = Math.floor(rng() * 10);
  let suffix = "";
  const len = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < len; i++) {
    suffix += String.fromCharCode(65 + Math.floor(rng() * 26));
  }
  return `${prefix}${digit}${suffix}`;
}

/** Build the day's guided session: warm-up, review, listening, radio, sending. */
export function buildTasks(
  state: CoachState,
  progress: Pick<LearnProgress, "symbolStats" | "confusionPairs">,
  lessonIndex: number,
  now = Date.now()
): CoachTask[] {
  const stats = progress.symbolStats;
  const pool = KOCH_ORDER.slice(0, Math.max(lessonIndex + 1, 1));
  const rng = mulberry32(hashString(dateKeyOf(new Date(now)) + "|" + state.week.sessions));
  const due = dueChars(state, stats, lessonIndex, now);
  const weak = weakChars(stats, lessonIndex, 6);
  const confused = confusionDrillChars(progress.confusionPairs, 4);

  const pick = (candidates: string[], n: number, exclude: string[] = []): string[] => {
    const out: string[] = [];
    for (const c of candidates) {
      if (out.length >= n) break;
      if (c && !exclude.includes(c) && !out.includes(c)) out.push(c);
    }
    return out;
  };

  const warmupChars = pick(
    [...weak, ...confused, ...due, ...shuffled(pool, rng)],
    4
  );
  const reviewChars = (() => {
    const first = pick([...due, ...confused, ...weak, ...shuffled(pool, rng)], 4, warmupChars);
    return first.length > 0 ? first : pick(shuffled(pool, rng), 2);
  })();
  const reviewSafe = reviewChars.length > 0 ? reviewChars : [pool[0]];

  const tasks: CoachTask[] = [];
  for (const char of warmupChars) {
    tasks.push({ kind: "letter", phase: "warmup", answer: char, char, audio: CHAR_TO_MORSE[char] ?? "" });
  }
  for (const char of reviewSafe) {
    tasks.push({ kind: "letter", phase: "review", answer: char, char, audio: CHAR_TO_MORSE[char] ?? "" });
  }

  // Listening copy: short letter groups, no text shown until answered.
  const listenPool = pool.length >= 3 ? pool : [...pool, ...KOCH_ORDER.slice(0, 4)];
  for (let i = 0; i < 4; i++) {
    const len = 3 + (i % 2);
    let word = "";
    for (let j = 0; j < len; j++) {
      word += listenPool[Math.floor(rng() * listenPool.length)];
    }
    tasks.push({ kind: "word", phase: "listen", answer: word, audio: textToMorse(word) });
  }

  // Radio copy: one callsign from a CQ call, one signal report.
  const call = generateCallsign(rng);
  tasks.push({
    kind: "callsign",
    phase: "radio",
    answer: call,
    audio: textToMorse(`CQ CQ DE ${call} ${call} K`),
  });
  const other = generateCallsign(rng);
  const report = rng() < 0.5 ? "599" : "5NN";
  tasks.push({
    kind: "report",
    phase: "radio",
    answer: report,
    audio: textToMorse(`${MY_CALLSIGN} DE ${other} UR ${report} 73 K`),
  });

  // Sending: key the letter, with timing feedback from the hold time.
  const sendChars = pick([...weak, ...confused, ...shuffled(pool, rng)], 3);
  const sendSafe = sendChars.length > 0 ? sendChars : [pool[0]];
  for (const char of sendSafe) {
    tasks.push({
      kind: "send",
      phase: "send",
      answer: char,
      char,
      audio: CHAR_TO_MORSE[char] ?? "",
    });
  }
  return tasks;
}

/** Returns a state whose plan is today's plan (generated once per day, then reused). */
export function ensurePlan(
  state: CoachState,
  progress: Pick<LearnProgress, "symbolStats" | "confusionPairs">,
  lessonIndex: number,
  now = Date.now()
): CoachState {
  const rolled = rollWeek(state, now);
  const today = dateKeyOf(new Date(now));
  if (rolled.plan && rolled.plan.date === today && rolled.plan.tasks.length > 0) return rolled;
  return {
    ...rolled,
    plan: { date: today, tasks: buildTasks(rolled, progress, lessonIndex, now), index: 0, completed: false },
  };
}

/** Force a fresh plan for today (the "start another session" action). */
export function startNewPlan(
  state: CoachState,
  progress: Pick<LearnProgress, "symbolStats" | "confusionPairs">,
  lessonIndex: number,
  now = Date.now()
): CoachState {
  const rolled = rollWeek(state, now);
  return {
    ...rolled,
    plan: { date: dateKeyOf(new Date(now)), tasks: buildTasks(rolled, progress, lessonIndex, now), index: 0, completed: false },
  };
}

/** Record one graded task: spaced review for single symbols, weekly counters, plan position. */
export function gradeCoachTask(
  state: CoachState,
  task: CoachTask,
  correct: boolean,
  now = Date.now()
): CoachState {
  const rolled = rollWeek(state, now);
  const week: CoachWeek = {
    ...rolled.week,
    total: rolled.week.total + 1,
    correct: rolled.week.correct + (correct ? 1 : 0),
  };
  const srs = { ...rolled.srs };
  if ((task.kind === "letter" || task.kind === "send") && task.char) {
    if (correct) {
      const prev = srs[task.char];
      const reps = (prev?.reps ?? 0) + 1;
      srs[task.char] = {
        reps,
        dueAt: now + srsIntervalDays(reps - 1) * DAY_MS,
        lastAt: now,
      };
    } else {
      srs[task.char] = { reps: 0, dueAt: now + WRONG_RETRY_MS, lastAt: now };
    }
  }
  let plan = rolled.plan;
  if (plan) {
    const index = Math.min(plan.index + 1, plan.tasks.length);
    const completed = index >= plan.tasks.length;
    plan = {
      ...plan,
      index,
      completed,
    };
    if (completed) week.sessions = rolled.week.sessions + 1;
  }
  const accuracy = week.total > 0 ? Math.round((week.correct / week.total) * 100) : 0;
  return {
    ...rolled,
    srs,
    week,
    plan,
    challenge: week.total > 0 ? { week: week.key, accuracy, correct: week.correct } : rolled.challenge,
  };
}

/** Advance past a skipped task without counting it as an answer or touching spaced review. */
export function skipCoachTask(state: CoachState, now = Date.now()): CoachState {
  const rolled = rollWeek(state, now);
  if (!rolled.plan) return rolled;
  const index = Math.min(rolled.plan.index + 1, rolled.plan.tasks.length);
  const completed = index >= rolled.plan.tasks.length;
  return {
    ...rolled,
    plan: { ...rolled.plan, index, completed },
    week: completed ? { ...rolled.week, sessions: rolled.week.sessions + 1 } : rolled.week,
  };
}

export interface CoachMission {
  id: "days" | "sessions" | "correct";
  target: number;
  xp: number;
}

export const WEEKLY_MISSIONS: CoachMission[] = [
  { id: "days", target: 3, xp: 40 },
  { id: "sessions", target: 2, xp: 40 },
  { id: "correct", target: 15, xp: 40 },
];

export function missionProgress(state: CoachState, activeDays: string[], now = Date.now()): Record<CoachMission["id"], number> {
  const key = weekKeyOf(new Date(now));
  const daysThisWeek = activeDays.filter((d) => {
    const [y, m, day] = d.split("-").map(Number);
    return weekKeyOf(new Date(y, (m || 1) - 1, day || 1)) === key;
  }).length;
  return {
    days: daysThisWeek,
    sessions: state.week.sessions,
    correct: state.week.correct,
  };
}

/** Claim a completed mission's XP once per week. Returns the XP awarded (0 if not claimable). */
export function claimMission(state: CoachState, id: CoachMission["id"], activeDays: string[], now = Date.now()): { state: CoachState; xp: number } {
  const rolled = rollWeek(state, now);
  const mission = WEEKLY_MISSIONS.find((m) => m.id === id);
  if (!mission || rolled.week.claimed.includes(id)) return { state: rolled, xp: 0 };
  const progress = missionProgress(rolled, activeDays, now);
  if (progress[id] < mission.target) return { state: rolled, xp: 0 };
  return {
    state: { ...rolled, week: { ...rolled.week, claimed: [...rolled.week.claimed, id] } },
    xp: mission.xp,
  };
}

export interface CoachReport {
  weekKey: string;
  sessions: number;
  avgWpm: number;
  avgAccuracy: number;
  activeDays: number;
  weakest: string[];
  dueCount: number;
  accuracy: number;
  answers: number;
}

export function weeklyReport(
  state: CoachState,
  sessionLog: { date: string; wpm: number; accuracy: number }[],
  activeDays: string[],
  stats: Record<string, SymbolStat>,
  lessonIndex: number,
  now = Date.now()
): CoachReport {
  const key = weekKeyOf(new Date(now));
  const inWeek = sessionLog.filter((e) => weekKeyOf(new Date(e.date)) === key);
  const avgWpm = inWeek.length ? Math.round(inWeek.reduce((s, e) => s + e.wpm, 0) / inWeek.length) : 0;
  const avgAccuracy = inWeek.length
    ? Math.round(inWeek.reduce((s, e) => s + e.accuracy, 0) / inWeek.length)
    : 0;
  const days = missionProgress(state, activeDays, now).days;
  return {
    weekKey: key,
    sessions: inWeek.length,
    avgWpm,
    avgAccuracy,
    activeDays: days,
    weakest: weakChars(stats, lessonIndex, 3),
    dueCount: dueChars(state, stats, lessonIndex, now).length,
    accuracy: state.week.total > 0 ? Math.round((state.week.correct / state.week.total) * 100) : 0,
    answers: state.week.total,
  };
}

export interface ChallengeCode {
  week: string;
  accuracy: number;
  correct: number;
}

export function makeChallengeCode(state: CoachState, now = Date.now()): string | null {
  const rolled = rollWeek(state, now);
  if (rolled.week.total === 0) return null;
  const accuracy = Math.round((rolled.week.correct / rolled.week.total) * 100);
  return `RLY|${rolled.week.key}|${accuracy}|${rolled.week.correct}`;
}

export function parseChallengeCode(text: string): ChallengeCode | null {
  const parts = text.trim().split("|");
  if (parts.length !== 4 || parts[0] !== "RLY") return null;
  if (!/^\d{4}-W\d{2}$/.test(parts[1])) return null;
  const accuracy = Number(parts[2]);
  const correct = Number(parts[3]);
  if (!Number.isFinite(accuracy) || !Number.isFinite(correct)) return null;
  if (accuracy < 0 || accuracy > 100 || correct < 0 || !Number.isInteger(correct)) return null;
  return { week: parts[1], accuracy, correct };
}

export function compareChallenges(mine: ChallengeCode, friend: ChallengeCode): "win" | "lose" | "draw" {
  if (mine.accuracy !== friend.accuracy) return mine.accuracy > friend.accuracy ? "win" : "lose";
  if (mine.correct !== friend.correct) return mine.correct > friend.correct ? "win" : "lose";
  return "draw";
}

export interface KeyFeedback {
  ok: boolean;
  direction: "good" | "long" | "short";
  percentOff: number;
}

/** Compare a held dot/dash press against the PARIS element length. */
export function keyFeedback(holdMs: number, expectedMs: number): KeyFeedback {
  if (expectedMs <= 0 || holdMs <= 0) return { ok: false, direction: "short", percentOff: 100 };
  const ratio = holdMs / expectedMs;
  if (ratio > 1.55) return { ok: false, direction: "long", percentOff: Math.round((ratio - 1) * 100) };
  if (ratio < 0.6) return { ok: false, direction: "short", percentOff: Math.round((1 - ratio) * 100) };
  return { ok: true, direction: "good", percentOff: 0 };
}

export function elementTimingFor(wpm: number): { ditMs: number; dahMs: number } {
  const t = timingForWpm(wpm);
  return { ditMs: t.ditMs, dahMs: t.dahMs };
}

export function storyChapterForLesson(lessonIndex: number): number {
  if (lessonIndex <= 4) return 0;
  if (lessonIndex <= 11) return 1;
  if (lessonIndex <= 23) return 2;
  if (lessonIndex <= 32) return 3;
  return 4;
}

/* ------------------------------------------------------------------ */
/* Storage helpers                                                     */
/* ------------------------------------------------------------------ */

export async function loadCoachState(now = Date.now()): Promise<CoachState> {
  const raw = await kvGet<CoachState>(COACH_KEY);
  return normalizeCoachState(raw, now);
}

export async function saveCoachState(state: CoachState): Promise<void> {
  await kvSet(COACH_KEY, state);
}

/** For multi-character tasks (words, callsigns, reports): no symbol stat, but real activity, XP and challenge credit. */
export async function recordSequenceAnswer(correct: boolean): Promise<void> {
  await markActiveToday();
  await awardXp(correct ? XP_REWARDS.correctAnswer : XP_REWARDS.incorrectAnswer);
  if (correct) await recordDailyChallengeCorrect();
}
