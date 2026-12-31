import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  LEADERBOARD_MAX_NAME,
  LEADERBOARD_MAX_PER_WEEK,
  LEADERBOARD_MAX_WEEKS,
  emptyLeaderboardDoc,
  entriesForWeek,
  makeLeaderboardEntry,
  mergeLeaderboardEntry,
  myLeaderboardRank,
  normalizeLeaderboardDoc,
  rankLeaderboardEntries,
  sanitizeLeaderName,
  type LeaderboardEntry,
} from "./leaderboard.ts";
import { pullLeaderboard, pushLeaderboardEntry, type LeaderboardFetch } from "./leaderboardClient.ts";

function entry(id: string, name: string, accuracy: number, correct: number, at = 1000): LeaderboardEntry {
  return { id, name, accuracy, correct, at };
}

function fakeFetch(handler: (url: string, init?: RequestInit) => { status: number; body?: unknown }): {
  calls: { url: string; init?: RequestInit }[];
  fetchImpl: LeaderboardFetch;
} {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchImpl: LeaderboardFetch = async (url, init) => {
    calls.push({ url, init });
    const res = handler(url, init);
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      json: async () => res.body,
    };
  };
  return { calls, fetchImpl };
}

describe("weekly leaderboard", () => {
  it("ranks by accuracy, then correct answers, then earlier score", () => {
    const ranked = rankLeaderboardEntries([
      entry("a", "Ana", 80, 20, 500),
      entry("b", "Bo", 90, 5, 900),
      entry("c", "Cy", 90, 9, 700),
      entry("d", "Di", 90, 9, 300),
      entry("e", "Ed", 80, 25, 100),
    ]);
    assert.deepEqual(
      ranked.map((e) => e.id),
      ["d", "c", "b", "e", "a"]
    );
  });

  it("sanitizes names: strips bidi and control characters, collapses spaces, cuts to 16 characters", () => {
    assert.equal(sanitizeLeaderName("  \u202eAlice\u0000   Smith  "), "Alice Smith");
    assert.equal(sanitizeLeaderName(""), "Anonymous");
    assert.equal(sanitizeLeaderName("   ", "Fallback"), "Fallback");
    const long = sanitizeLeaderName("abcdefghijklmnopqrstuvwxyz");
    assert.equal(long, "abcdefghijklmnop");
    assert.equal(Array.from(long).length, LEADERBOARD_MAX_NAME);
    assert.equal(sanitizeLeaderName("\u202e\u0000", "\u2066\u2069"), "Anonymous");
    assert.equal(sanitizeLeaderName(42, "Anon"), "Anon");
  });

  it("normalizes bad remote data: drops bad weeks and entries, clamps numbers, dedupes ids, caps lists", () => {
    const list: unknown[] = [
      { id: "good1", name: "Ann", accuracy: 140, correct: 7.9, at: 50 },
      { id: "good2", name: "Ben", accuracy: -5, correct: -3, at: 40 },
      { id: "bad id", name: "X", accuracy: 50, correct: 1, at: 1 },
      { id: "good3", name: "Cat", accuracy: "nan", correct: 1, at: 1 },
      { id: "good4", name: "\u202eEve", accuracy: 75, correct: 4, at: 10 },
      { id: "good4", name: "Eve", accuracy: 80, correct: 5, at: 20 },
      { id: "short", name: "Too short id is fine", accuracy: 10, correct: 1, at: 10 },
      "not an object",
      null,
    ];
    for (let i = 0; i < 70; i++) list.push({ id: `fill${i}`, name: `P${i}`, accuracy: 50, correct: 1, at: 100 + i });
    const doc = normalizeLeaderboardDoc({
      v: 99,
      weeks: {
        "2026-W02": list,
        "not-a-week": [{ id: "good9", name: "Z", accuracy: 1, correct: 1, at: 1 }],
        "2026-W01": "wrong type",
      },
    });
    assert.equal(doc.v, 1);
    assert.deepEqual(Object.keys(doc.weeks), ["2026-W02"]);
    const week = entriesForWeek(doc, "2026-W02");
    assert.equal(week.length, LEADERBOARD_MAX_PER_WEEK);
    assert.ok(week.some((e) => e.id === "good1" && e.accuracy === 100 && e.correct === 7));
    const clamped = entriesForWeek(
      normalizeLeaderboardDoc({ weeks: { "2026-W02": [{ id: "good2", name: "Ben", accuracy: -5, correct: -3, at: 40 }] } }),
      "2026-W02"
    );
    assert.equal(clamped.length, 1);
    assert.equal(clamped[0].accuracy, 0);
    assert.equal(clamped[0].correct, 0);
    assert.ok(week.some((e) => e.id === "good4" && e.name === "Eve" && e.accuracy === 80));
    assert.ok(!week.some((e) => e.id === "bad id" || e.id === "good3"));
    // Ranked order holds after normalization.
    for (let i = 1; i < week.length; i++) {
      const a = week[i - 1];
      const b = week[i];
      assert.ok(a.accuracy > b.accuracy || (a.accuracy === b.accuracy && (a.correct > b.correct || (a.correct === b.correct && a.at <= b.at))));
    }
  });

  it("returns an empty board for junk input", () => {
    assert.deepEqual(normalizeLeaderboardDoc(null), emptyLeaderboardDoc());
    assert.deepEqual(normalizeLeaderboardDoc("x"), emptyLeaderboardDoc());
    assert.deepEqual(normalizeLeaderboardDoc({ weeks: [] }), emptyLeaderboardDoc());
    assert.deepEqual(entriesForWeek(emptyLeaderboardDoc(), "2026-W02"), []);
  });

  it("merges: same id replaces, others stay ranked, list is capped, old weeks are pruned", () => {
    const weeks: Record<string, LeaderboardEntry[]> = {};
    for (let w = 1; w <= LEADERBOARD_MAX_WEEKS + 2; w++) {
      weeks[`2026-W${String(w).padStart(2, "0")}`] = [entry(`u${w}`, "Old", 50, 1)];
    }
    let doc = normalizeLeaderboardDoc({ v: 1, weeks });
    assert.equal(Object.keys(doc.weeks).length, LEADERBOARD_MAX_WEEKS);
    assert.ok(!("2026-W01" in doc.weeks));

    const week = "2026-W12";
    doc = mergeLeaderboardEntry(doc, week, entry("me0001", "Me", 70, 10, 100));
    doc = mergeLeaderboardEntry(doc, week, entry("you001", "You", 90, 4, 100));
    doc = mergeLeaderboardEntry(doc, week, entry("me0001", "Me", 95, 19, 200));
    const list = entriesForWeek(doc, week);
    assert.deepEqual(list.map((e) => e.id), ["me0001", "you001"]);
    assert.equal(list[0].accuracy, 95);
    assert.equal(list[0].correct, 19);
    // Entry for the same id is replaced, not duplicated.
    assert.equal(list.filter((e) => e.id === "me0001").length, 1);
    // Invalid id or week does not touch the board.
    const before = JSON.stringify(doc);
    assert.equal(JSON.stringify(mergeLeaderboardEntry(doc, "bad", entry("x1", "X", 1, 1))), before);
    assert.equal(JSON.stringify(mergeLeaderboardEntry(doc, week, entry("no", "X", 1, 1))), before);
    // Cap at 50 per week.
    for (let i = 0; i < 60; i++) doc = mergeLeaderboardEntry(doc, week, entry(`player${i}`, `P${i}`, 40, i + 1, 300 + i));
    assert.equal(entriesForWeek(doc, week).length, LEADERBOARD_MAX_PER_WEEK);
    assert.ok(entriesForWeek(doc, week).some((e) => e.id === "me0001"));
  });

  it("builds entries with clamped values and reports my rank", () => {
    const e = makeLeaderboardEntry("abc123", "", 83.6, -2, 5000, "Anon");
    assert.equal(e.name, "Anon");
    assert.equal(e.accuracy, 84);
    assert.equal(e.correct, 0);
    assert.equal(e.at, 5000);
    const list = rankLeaderboardEntries([entry("x1", "A", 90, 2), e, entry("y2", "B", 50, 2)]);
    assert.equal(myLeaderboardRank(list, "abc123"), 2);
    assert.equal(myLeaderboardRank(list, "missing"), null);
  });

  it("pulls the shared board and treats 404 as empty", async () => {
    const doc = {
      v: 1,
      weeks: { "2026-W53": [{ id: "player1", name: "Ada", accuracy: 88, correct: 7, at: 10 }] },
    };
    const ok = fakeFetch(() => ({ status: 200, body: doc }));
    const pulled = await pullLeaderboard({ fetchImpl: ok.fetchImpl, url: "https://board.test/bin" });
    assert.equal(ok.calls[0].url, "https://board.test/bin");
    assert.equal(ok.calls[0].init?.method, "GET");
    assert.equal(ok.calls[0].init?.cache, "no-store");
    assert.deepEqual(entriesForWeek(pulled, "2026-W53").map((e) => e.name), ["Ada"]);

    const missing = fakeFetch(() => ({ status: 404 }));
    assert.deepEqual(await pullLeaderboard({ fetchImpl: missing.fetchImpl, url: "https://board.test/bin" }), emptyLeaderboardDoc());

    const broken = fakeFetch(() => ({ status: 500 }));
    await assert.rejects(() => pullLeaderboard({ fetchImpl: broken.fetchImpl, url: "https://board.test/bin" }), /read failed/);
  });

  it("publishes: reads first, merges the new score, then PUTs with the bin key", async () => {
    let stored: unknown = {
      v: 1,
      weeks: { "2026-W53": [{ id: "other1", name: "Bo", accuracy: 95, correct: 20, at: 5 }] },
    };
    const fake = fakeFetch((_url, init) => {
      if (init?.method === "PUT") {
        stored = JSON.parse(String(init.body));
        return { status: 200, body: { updated: true } };
      }
      return { status: 200, body: stored };
    });
    const merged = await pushLeaderboardEntry("2026-W53", makeLeaderboardEntry("mine1", "Ada", 70, 7, 1000), {
      fetchImpl: fake.fetchImpl,
      url: "https://board.test/bin",
      key: "secret-key",
    });
    assert.equal(fake.calls.length, 2);
    assert.equal(fake.calls[0].init?.method, "GET");
    const put = fake.calls[1];
    assert.equal(put.init?.method, "PUT");
    const headers = put.init?.headers as Record<string, string>;
    assert.equal(headers["X-Bin-Key"], "secret-key");
    assert.equal(headers["Content-Type"], "application/json");
    const list = entriesForWeek(merged, "2026-W53");
    assert.deepEqual(list.map((e) => e.id), ["other1", "mine1"]);
    assert.deepEqual(entriesForWeek(normalizeLeaderboardDoc(stored), "2026-W53").map((e) => e.id), ["other1", "mine1"]);

    const denied = fakeFetch((_url, init) =>
      init?.method === "PUT" ? { status: 403 } : { status: 200, body: emptyLeaderboardDoc() }
    );
    await assert.rejects(
      () => pushLeaderboardEntry("2026-W53", makeLeaderboardEntry("mine1", "Ada", 70, 7, 1000), { fetchImpl: denied.fetchImpl, url: "https://board.test/bin" }),
      /write failed/
    );
  });
});
