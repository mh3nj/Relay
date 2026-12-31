import test from "node:test";
import assert from "node:assert/strict";
import {
  ACADEMY_STAGES,
  classifyKeyPress,
  computeRhythmConsistency,
  computeStageProgress,
  computeTimingBreakdown,
  estimateKeyedWpm,
  evaluateQsoReply,
} from "./academyEngine";

test("classifyKeyPress accurately separates dit vs dah at 20 WPM", () => {
  // At 20 WPM: dit = 60ms, dah = 180ms, threshold = 120ms
  const dit = classifyKeyPress(62, 20);
  assert.equal(dit.symbol, ".");
  assert.equal(dit.idealMs, 60);
  assert.equal(dit.feedback, "spotOn");
  assert.ok(dit.accuracyScore >= 95);

  const dah = classifyKeyPress(178, 20);
  assert.equal(dah.symbol, "-");
  assert.equal(dah.idealMs, 180);
  assert.equal(dah.feedback, "spotOn");
  assert.ok(dah.accuracyScore >= 95);
});

test("estimateKeyedWpm and computeRhythmConsistency reflect timing samples", () => {
  const samples = [
    classifyKeyPress(60, 20),
    classifyKeyPress(180, 20),
    classifyKeyPress(60, 20),
  ];
  assert.equal(estimateKeyedWpm(samples), 20);
  assert.equal(computeRhythmConsistency(samples), 100);
});

test("computeTimingBreakdown computes Farnsworth spacing cleanly", () => {
  const standard = computeTimingBreakdown(20, null);
  assert.equal(standard.ditMs, 60);
  assert.equal(standard.dahMs, 180);
  assert.equal(standard.interCharGapMs, 180);
  assert.equal(standard.wordGapMs, 420);

  const farnsworth = computeTimingBreakdown(20, 10);
  assert.equal(farnsworth.ditMs, 60);
  assert.equal(farnsworth.dahMs, 180);
  assert.ok(farnsworth.interCharGapMs > standard.interCharGapMs);
  assert.ok(farnsworth.wordGapMs > standard.wordGapMs);
});

test("computeStageProgress tracks mastered characters at >=80% with >=3 attempts", () => {
  const stage = ACADEMY_STAGES[0]; // E, T, I, M, A, N
  const res = computeStageProgress(stage, {
    E: { attempts: 4, correct: 4, lastPracticedAt: 1 },
    T: { attempts: 4, correct: 3, lastPracticedAt: 1 }, // 75% -> not mastered yet
    I: { attempts: 5, correct: 5, lastPracticedAt: 1 },
  });
  assert.equal(res.masteredCount, 2);
  assert.equal(res.totalCount, 6);
  assert.equal(res.nextRecommendedChar, "T");
});

test("evaluateQsoReply matches normalized callsign and prosigns", () => {
  const full = evaluateQsoReply("W1AW DE K7RLY K", "w1aw de k7rly k");
  assert.equal(full.exact, true);
  assert.equal(full.scorePct, 100);

  const partial = evaluateQsoReply("W1AW DE K7RLY K", "W1AW K");
  assert.equal(partial.exact, false);
  assert.equal(partial.scorePct, 50);
  assert.deepEqual(partial.missingTokens, ["DE", "K7RLY"]);
});
