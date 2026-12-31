import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildTasks,
  claimMission,
  compareChallenges,
  dateKeyOf,
  dueChars,
  emptyCoachState,
  ensurePlan,
  gradeCoachTask,
  keyFeedback,
  makeChallengeCode,
  missionProgress,
  normalizeCoachState,
  parseChallengeCode,
  srsIntervalDays,
  startNewPlan,
  storyChapterForLesson,
  weakChars,
  weekKeyOf,
  weeklyReport,
  WEEKLY_MISSIONS,
} from "./coach.ts";

const NOW = new Date(2026, 0, 7, 12, 0, 0).getTime(); // Wednesday

function progressWith(stats: Record<string, { attempts: number; correct: number; lastPracticedAt?: number }>) {
  return { symbolStats: stats, confusionPairs: { "K|R": 3, "E|I": 1 } };
}

describe("coach engine", () => {
  it("week key is ISO week", () => {
    assert.equal(weekKeyOf(new Date(2026, 0, 7)), "2026-W02");
    assert.equal(dateKeyOf(new Date(2026, 0, 7)), "2026-01-07");
  });

  it("spaced review intervals grow 1, 3, 7, 21 days", () => {
    assert.deepEqual([0, 1, 2, 3, 9].map(srsIntervalDays), [1, 3, 7, 21, 21]);
    let state = emptyCoachState(NOW);
    const task = { kind: "letter" as const, phase: "warmup" as const, answer: "K", char: "K", audio: "-.-" };
    state = gradeCoachTask(state, task, true, NOW);
    assert.equal(state.srs.K.reps, 1);
    assert.equal(state.srs.K.dueAt, NOW + 1 * 24 * 60 * 60 * 1000);
    state = gradeCoachTask(state, task, false, NOW + 5000);
    assert.equal(state.srs.K.reps, 0);
    assert.equal(state.srs.K.dueAt, NOW + 5000 + 10 * 60 * 1000);
  });

  it("dueChars finds practiced symbols whose review time passed", () => {
    const state = ensurePlan(emptyCoachState(NOW), progressWith({ K: { attempts: 5, correct: 5, lastPracticedAt: NOW - 3 * 86400000 } }), 4, NOW);
    const due = dueChars({ ...state, srs: { K: { reps: 1, dueAt: NOW - 1000, lastAt: NOW - 86400000 } } }, progressWith({ K: { attempts: 5, correct: 5 } }).symbolStats, 4, NOW);
    assert.deepEqual(due, ["K"]);
  });

  it("weakChars sorts lowest accuracy first and only reached letters", () => {
    const progress = progressWith({
      K: { attempts: 10, correct: 9 },
      M: { attempts: 10, correct: 5 },
      U: { attempts: 4, correct: 1 },
      Z: { attempts: 1, correct: 0 },
    });
    assert.deepEqual(weakChars(progress.symbolStats, 4), ["U", "M"]);
  });

  it("builds a deterministic daily plan with all five phases", () => {
    const state = ensurePlan(emptyCoachState(NOW), progressWith({ K: { attempts: 5, correct: 3 }, M: { attempts: 5, correct: 5 } }), 4, NOW);
    const tasks = state.plan!.tasks;
    const phases = new Set(tasks.map((t) => t.phase));
    for (const p of ["warmup", "review", "listen", "radio", "send"]) assert.ok(phases.has(p as never), `missing phase ${p}`);
    assert.ok(tasks.filter((t) => t.kind === "word").length === 4);
    assert.equal(tasks.filter((t) => t.kind === "callsign").length, 1);
    assert.equal(tasks.filter((t) => t.kind === "report").length, 1);
    const callsign = tasks.find((t) => t.kind === "callsign")!;
    assert.match(callsign.answer, /^[A-Z0-9]{3,7}$/);
    assert.ok(callsign.audio.length > 10);
    // Same day and same data gives the same plan again.
    const again = ensurePlan(state, progressWith({ K: { attempts: 5, correct: 3 } }), 4, NOW);
    assert.deepEqual(again.plan!.tasks, tasks);
    // First task is the weak letter K.
    assert.equal(tasks[0].char, "K");
  });

  it("plan advances, completes, counts the session and updates the weekly challenge", () => {
    let state = ensurePlan(emptyCoachState(NOW), progressWith({ K: { attempts: 5, correct: 3 } }), 4, NOW);
    const total = state.plan!.tasks.length;
    for (const task of state.plan!.tasks) {
      state = gradeCoachTask(state, task, true, NOW);
    }
    assert.equal(state.plan!.index, total);
    assert.equal(state.plan!.completed, true);
    assert.equal(state.week.sessions, 1);
    assert.equal(state.week.total, total);
    assert.equal(state.week.correct, total);
    assert.equal(state.challenge?.accuracy, 100);
    // A new session regenerates the plan.
    const next = startNewPlan(state, progressWith({ K: { attempts: 5, correct: 3 } }), 4, NOW);
    assert.equal(next.plan!.completed, false);
    assert.equal(next.plan!.index, 0);
    assert.ok(next.plan!.tasks.length > 0);
  });

  it("weekly missions progress and claim once", () => {
    let state = ensurePlan(emptyCoachState(NOW), progressWith({ K: { attempts: 5, correct: 3 } }), 4, NOW);
    while (!state.plan!.completed) {
      state = gradeCoachTask(state, state.plan!.tasks[state.plan!.index], true, NOW);
    }
    state = startNewPlan(state, progressWith({ K: { attempts: 5, correct: 3 } }), 4, NOW);
    while (!state.plan!.completed) {
      state = gradeCoachTask(state, state.plan!.tasks[state.plan!.index], true, NOW);
    }
    const activeDays = ["2026-01-05", "2026-01-06", "2026-01-07"];
    const prog = missionProgress(state, activeDays, NOW);
    assert.equal(prog.days, 3);
    assert.equal(prog.sessions, 2);
    assert.equal(prog.correct, state.week.total);
    assert.ok(prog.correct >= 15);
    for (const m of WEEKLY_MISSIONS) {
      const first = claimMission(state, m.id, activeDays, NOW);
      assert.equal(first.xp, m.xp);
      state = first.state;
      const second = claimMission(state, m.id, activeDays, NOW);
      assert.equal(second.xp, 0);
    }
  });

  it("missions reset on a new week", () => {
    let state = emptyCoachState(NOW);
    state.week.sessions = 2;
    state.week.claimed = ["days"];
    const nextWeek = NOW + 7 * 86400000;
    const fresh = ensurePlan(state, progressWith({}), 4, nextWeek);
    assert.equal(fresh.week.key, weekKeyOf(new Date(nextWeek)));
    assert.equal(fresh.week.sessions, 0);
    assert.deepEqual(fresh.week.claimed, []);
  });

  it("weekly report uses only this week's records", () => {
    const state = ensurePlan(emptyCoachState(NOW), progressWith({}), 4, NOW);
    const log = [
      { date: new Date(2026, 0, 6, 10).toISOString(), wpm: 20, accuracy: 90 },
      { date: new Date(2026, 0, 7, 10).toISOString(), wpm: 30, accuracy: 70 },
      { date: new Date(2025, 11, 30, 10).toISOString(), wpm: 10, accuracy: 50 },
    ];
    const report = weeklyReport(state, log, ["2026-01-06", "2026-01-07", "2025-12-30"], progressWith({ K: { attempts: 5, correct: 3 } }).symbolStats, 4, NOW);
    assert.equal(report.sessions, 2);
    assert.equal(report.avgWpm, 25);
    assert.equal(report.avgAccuracy, 80);
    assert.equal(report.activeDays, 2);
    assert.equal(report.weakest[0], "K");
  });

  it("challenge code round trips and compares accuracy then answers", () => {
    let state = ensurePlan(emptyCoachState(NOW), progressWith({}), 4, NOW);
    assert.equal(makeChallengeCode(state, NOW), null);
    state = gradeCoachTask(state, state.plan!.tasks[0], true, NOW);
    const code = makeChallengeCode(state, NOW)!;
    assert.equal(code, `RLY|${weekKeyOf(new Date(NOW))}|100|1`);
    const parsed = parseChallengeCode(code)!;
    assert.equal(parsed.accuracy, 100);
    assert.equal(parseChallengeCode("nope"), null);
    assert.equal(parseChallengeCode("RLY|bad|1|1"), null);
    assert.equal(compareChallenges(parsed, { ...parsed, accuracy: 90 }), "win");
    assert.equal(compareChallenges(parsed, { ...parsed, accuracy: 100, correct: 5 }), "lose");
    assert.equal(compareChallenges(parsed, { ...parsed }), "draw");
  });

  it("key timing feedback reports long, short and good presses", () => {
    assert.deepEqual(keyFeedback(62, 60), { ok: true, direction: "good", percentOff: 0 });
    assert.deepEqual(keyFeedback(130, 60), { ok: false, direction: "long", percentOff: 117 });
    assert.deepEqual(keyFeedback(20, 60), { ok: false, direction: "short", percentOff: 67 });
  });

  it("story chapters map to lesson progress", () => {
    assert.equal(storyChapterForLesson(0), 0);
    assert.equal(storyChapterForLesson(8), 1);
    assert.equal(storyChapterForLesson(20), 2);
    assert.equal(storyChapterForLesson(40), 4);
  });

  it("normalizeCoachState fills missing fields from old records", () => {
    const state = normalizeCoachState({ srs: { K: { reps: 1, dueAt: 1, lastAt: 1 } } }, NOW);
    assert.equal(state.week.key, weekKeyOf(new Date(NOW)));
    assert.equal(state.plan, null);
    assert.equal(state.challenge, null);
    assert.deepEqual(buildTasks(state, progressWith({}), 0, NOW).slice(0, 1)[0].kind, "letter");
  });
});
