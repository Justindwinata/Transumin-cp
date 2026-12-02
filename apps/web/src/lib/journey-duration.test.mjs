import assert from 'node:assert/strict';
import { test } from 'node:test';
import { journeyDurationParts } from './journey-duration.ts';
const journey = (transit, walking, total) => ({
  duration_seconds: total,
  segments: [
    { mode: 'TRANSJAKARTA', duration_seconds: transit },
    { mode: 'WALK', duration_seconds: walking },
  ],
});
test('minute rounding preserves total even when each part rounds to zero', () => {
  const parts = journeyDurationParts(journey(19, 19, 57));
  assert.equal(
    parts.reduce((n, p) => n + p.minutes, 0),
    1,
  );
  assert.deepEqual(
    parts.map((p) => p.seconds),
    [19, 19, 19],
  );
});
test('scheduled wait uses actual residual and display allocation is bounded', () => {
  for (let t = 0; t < 120; t += 7)
    for (let w = 0; w < 120; w += 11) {
      const total = t + w + 37,
        parts = journeyDurationParts(journey(t, w, total));
      assert.equal(parts[2].seconds, 37);
      assert.equal(
        parts.reduce((n, p) => n + p.minutes, 0),
        Math.round(total / 60),
      );
      assert.ok(parts.every((p) => Math.abs(p.minutes - p.seconds / 60) < 1));
    }
});
test('invalid or overlapping duration evidence is unavailable rather than fabricated zero wait', () => {
  for (const j of [
    journey(90, 90, 100),
    journey(NaN, 0, 100),
    journey(1, 1, Infinity),
    journey(-1, 0, 100),
  ])
    assert.equal(journeyDurationParts(j), null);
});
