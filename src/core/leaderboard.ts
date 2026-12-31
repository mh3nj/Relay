/**
 * Weekly leaderboard shared by the web app and the Flutter app.
 *
 * The board is one small public JSON document stored on jsonstorage.com:
 *   { "v": 1, "weeks": { "2026-W53": [ { id, name, accuracy, correct, at } ] } }
 *
 * Everything here is pure so it can be tested without the network and so the
 * Flutter port (lib/core/leaderboard.dart) can mirror it exactly.
 */

export interface LeaderboardEntry {
  id: string;
  name: string;
  accuracy: number;
  correct: number;
  at: number;
}

export interface LeaderboardDoc {
  v: 1;
  weeks: Record<string, LeaderboardEntry[]>;
}

export const LEADERBOARD_MAX_PER_WEEK = 50;
export const LEADERBOARD_MAX_WEEKS = 10;
export const LEADERBOARD_MAX_NAME = 16;
export const LEADERBOARD_MAX_CORRECT = 100000;

const WEEK_KEY_RE = /^\d{4}-W\d{2}$/;
export const LEADERBOARD_ID_RE = /^[A-Za-z0-9_-]{4,40}$/;

export function emptyLeaderboardDoc(): LeaderboardDoc {
  return { v: 1, weeks: {} };
}

/** Remove control characters and bidi overrides, collapse spaces, cut to 16 characters. */
function cleanName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sliceChars(text: string, max: number): string {
  return Array.from(text).slice(0, max).join("");
}

export function sanitizeLeaderName(raw: unknown, fallback = "Anonymous"): string {
  const text = typeof raw === "string" ? sliceChars(cleanName(raw), LEADERBOARD_MAX_NAME).trim() : "";
  if (text) return text;
  const safeFallback = sliceChars(cleanName(fallback), LEADERBOARD_MAX_NAME).trim();
  return safeFallback || "Anonymous";
}

function compareEntries(a: LeaderboardEntry, b: LeaderboardEntry): number {
  if (a.accuracy !== b.accuracy) return b.accuracy - a.accuracy;
  if (a.correct !== b.correct) return b.correct - a.correct;
  if (a.at !== b.at) return a.at - b.at;
  if (a.name !== b.name) return a.name < b.name ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

/** Highest accuracy first, then more correct answers, then the earlier score. */
export function rankLeaderboardEntries(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort(compareEntries);
}

function toEntry(raw: unknown): LeaderboardEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === "string" ? r.id.trim() : "";
  if (!LEADERBOARD_ID_RE.test(id)) return null;
  const accuracy = Number(r.accuracy);
  const correct = Number(r.correct);
  const at = Number(r.at);
  if (!Number.isFinite(accuracy) || !Number.isFinite(correct) || !Number.isFinite(at)) return null;
  return {
    id,
    name: sanitizeLeaderName(r.name, "Anonymous"),
    accuracy: Math.max(0, Math.min(100, Math.round(accuracy))),
    correct: Math.max(0, Math.min(LEADERBOARD_MAX_CORRECT, Math.floor(correct))),
    at: Math.max(0, Math.floor(at)),
  };
}

function pruneWeeks(weeks: Record<string, LeaderboardEntry[]>, maxWeeks: number): Record<string, LeaderboardEntry[]> {
  const out: Record<string, LeaderboardEntry[]> = {};
  const keys = Object.keys(weeks)
    .filter((k) => WEEK_KEY_RE.test(k))
    .sort()
    .reverse()
    .slice(0, maxWeeks);
  for (const key of keys) out[key] = weeks[key];
  return out;
}

/** Accept only well-formed weeks and entries. Bad data from the shared bin is dropped, not trusted. */
export function normalizeLeaderboardDoc(raw: unknown): LeaderboardDoc {
  if (!raw || typeof raw !== "object") return emptyLeaderboardDoc();
  const weeksRaw = (raw as Record<string, unknown>).weeks;
  if (!weeksRaw || typeof weeksRaw !== "object") return emptyLeaderboardDoc();
  const weeks: Record<string, LeaderboardEntry[]> = {};
  for (const [key, list] of Object.entries(weeksRaw as Record<string, unknown>)) {
    if (!WEEK_KEY_RE.test(key) || !Array.isArray(list)) continue;
    const byId = new Map<string, LeaderboardEntry>();
    for (const item of list) {
      const entry = toEntry(item);
      if (!entry) continue;
      const existing = byId.get(entry.id);
      if (!existing || compareEntries(entry, existing) < 0) byId.set(entry.id, entry);
    }
    weeks[key] = rankLeaderboardEntries([...byId.values()]).slice(0, LEADERBOARD_MAX_PER_WEEK);
  }
  return { v: 1, weeks: pruneWeeks(weeks, LEADERBOARD_MAX_WEEKS) };
}

/** Put one player's score on a week. The same id replaces its old score; the list stays ranked and capped. */
export function mergeLeaderboardEntry(doc: LeaderboardDoc, week: string, entry: LeaderboardEntry): LeaderboardDoc {
  const base = normalizeLeaderboardDoc(doc);
  if (!WEEK_KEY_RE.test(week)) return base;
  const clean = toEntry(entry);
  if (!clean) return base;
  const list = base.weeks[week] ?? [];
  const merged = rankLeaderboardEntries([...list.filter((e) => e.id !== clean.id), clean]).slice(0, LEADERBOARD_MAX_PER_WEEK);
  return { v: 1, weeks: pruneWeeks({ ...base.weeks, [week]: merged }, LEADERBOARD_MAX_WEEKS) };
}

export function entriesForWeek(doc: LeaderboardDoc, week: string): LeaderboardEntry[] {
  return doc.weeks[week] ?? [];
}

/** 1-based position of a player in a ranked list, or null when absent. */
export function myLeaderboardRank(entries: LeaderboardEntry[], id: string): number | null {
  const index = entries.findIndex((e) => e.id === id);
  return index >= 0 ? index + 1 : null;
}

export function makeLeaderboardEntry(
  id: string,
  name: string,
  accuracy: number,
  correct: number,
  now = Date.now(),
  fallbackName = "Anonymous"
): LeaderboardEntry {
  return {
    id,
    name: sanitizeLeaderName(name, fallbackName),
    accuracy: Math.max(0, Math.min(100, Math.round(Number.isFinite(accuracy) ? accuracy : 0))),
    correct: Math.max(0, Math.min(LEADERBOARD_MAX_CORRECT, Math.floor(Number.isFinite(correct) ? correct : 0))),
    at: Math.max(0, Math.floor(Number.isFinite(now) ? now : 0)),
  };
}
