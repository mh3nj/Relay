import { kvGet, kvSet } from "./db";
import {
  LEADERBOARD_ID_RE,
  emptyLeaderboardDoc,
  mergeLeaderboardEntry,
  normalizeLeaderboardDoc,
  type LeaderboardDoc,
  type LeaderboardEntry,
} from "./leaderboard";

/**
 * Network and profile helpers for the shared weekly leaderboard.
 *
 * The board is a free public JSON bin on jsonstorage.com (no server of our
 * own, no signup). Anyone can read it. Writing needs the bin key, which ships
 * with the app, so scores are trust-based: the board is public and a modified
 * client could write any score. The UI shows which score is yours, and the
 * document is re-validated on every read.
 *
 * To use another bin, set VITE_LEADERBOARD_BIN_ID and VITE_LEADERBOARD_BIN_KEY
 * at build time (web) or LEADERBOARD_BIN_ID / LEADERBOARD_BIN_KEY with
 * --dart-define (Flutter).
 */

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

export const LEADERBOARD_BIN_ID = (env.VITE_LEADERBOARD_BIN_ID ?? "").trim() || "NHQiSZ_eNmgPOI";
export const LEADERBOARD_BIN_KEY = (env.VITE_LEADERBOARD_BIN_KEY ?? "").trim() || "S2NCZl9OE0VXHfElvQIB95hQ2Lgh6lbD";

export function leaderboardUrl(binId = LEADERBOARD_BIN_ID): string {
  return `https://jsonstorage.com/${encodeURIComponent(binId)}`;
}

export interface LeaderboardHttpResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export type LeaderboardFetch = (url: string, init?: RequestInit) => Promise<LeaderboardHttpResponse>;

export interface LeaderboardClientOptions {
  fetchImpl?: LeaderboardFetch;
  url?: string;
  key?: string;
}

export async function pullLeaderboard(options: LeaderboardClientOptions = {}): Promise<LeaderboardDoc> {
  const doFetch = options.fetchImpl ?? (fetch as unknown as LeaderboardFetch);
  const res = await doFetch(options.url ?? leaderboardUrl(), {
    method: "GET",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  // A missing bin means the board is empty for now; the first publish try will report if writing fails.
  if (res.status === 404) return emptyLeaderboardDoc();
  if (!res.ok) throw new Error(`Leaderboard read failed: ${res.status}`);
  return normalizeLeaderboardDoc(await res.json());
}

/** Read the shared board, add or replace this player's score for the week, write it back. */
export async function pushLeaderboardEntry(
  week: string,
  entry: LeaderboardEntry,
  options: LeaderboardClientOptions = {}
): Promise<LeaderboardDoc> {
  const doFetch = options.fetchImpl ?? (fetch as unknown as LeaderboardFetch);
  const url = options.url ?? leaderboardUrl();
  const doc = await pullLeaderboard({ ...options, fetchImpl: doFetch, url });
  const merged = mergeLeaderboardEntry(doc, week, entry);
  const res = await doFetch(url, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "X-Bin-Key": options.key ?? LEADERBOARD_BIN_KEY,
    },
    body: JSON.stringify(merged),
  });
  if (!res.ok) throw new Error(`Leaderboard write failed: ${res.status}`);
  return merged;
}

export interface LeaderboardProfile {
  id: string;
  name: string;
}

const PROFILE_KEY = "leaderboardProfile";

export function newLeaderboardId(): string {
  const bytes = new Uint8Array(10);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function loadLeaderboardProfile(): Promise<LeaderboardProfile> {
  const raw = await kvGet<Partial<LeaderboardProfile>>(PROFILE_KEY);
  const id = typeof raw?.id === "string" && LEADERBOARD_ID_RE.test(raw.id) ? raw.id : newLeaderboardId();
  const name = typeof raw?.name === "string" ? raw.name : "";
  const profile = { id, name };
  if (!raw || raw.id !== id) await kvSet(PROFILE_KEY, profile);
  return profile;
}

export async function saveLeaderboardProfile(profile: LeaderboardProfile): Promise<void> {
  await kvSet(PROFILE_KEY, { id: profile.id, name: profile.name });
}
