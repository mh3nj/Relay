import test from "node:test";
import assert from "node:assert/strict";
import { lowestAccuracyChars, overallMasteryPercent } from "./mastery";
import { computeSignalMetrics, textToMorse } from "./morse";

test("lowestAccuracyChars prioritizes weakest symbols with recorded misses", () => {
  const result = lowestAccuracyChars({
    K: { attempts: 10, correct: 10, lastPracticedAt: 1000 },
    M: { attempts: 5, correct: 2, lastPracticedAt: 1000 },
    U: { attempts: 4, correct: 3, lastPracticedAt: 1000 },
    R: { attempts: 8, correct: 2, lastPracticedAt: 1000 },
  });

  assert.equal(result.length, 3);
  assert.deepEqual(result[0], { char: "R", attempts: 8, misses: 6, accuracy: 25 });
  assert.deepEqual(result[1], { char: "M", attempts: 5, misses: 3, accuracy: 40 });
  assert.deepEqual(result[2], { char: "U", attempts: 4, misses: 1, accuracy: 75 });
});

test("overallMasteryPercent weights assessed symbols against KOCH_ORDER length", () => {
  const pct = overallMasteryPercent({ K: { attempts: 5, correct: 5, lastPracticedAt: 1000 } }, 0);
  assert.equal(pct, 2); // 1 / 62 ~= 1.6% -> 2%
});

test("computeSignalMetrics accurately counts dits, dahs, characters, and duration", () => {
  const sos = textToMorse("SOS"); // "... --- ..."
  const metrics = computeSignalMetrics(sos, 20);
  assert.equal(metrics.dits, 6);
  assert.equal(metrics.dahs, 3);
  assert.equal(metrics.characters, 3);
  assert.ok(metrics.estimatedSeconds > 0.5 && metrics.estimatedSeconds < 3);

  const empty = computeSignalMetrics("   ", 20);
  assert.deepEqual(empty, { dits: 0, dahs: 0, characters: 0, estimatedSeconds: 0 });
});
