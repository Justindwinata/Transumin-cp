import type { Journey } from './passenger';

/** Largest-remainder rounding keeps the displayed parts equal to the rounded total.
 * Raw seconds are retained for audit; inconsistent input is never silently clamped. */
export function journeyDurationParts(journey: Journey) {
  const walking = journey.segments
    .filter((l) => l.mode === 'WALK')
    .reduce((n, l) => n + l.duration_seconds, 0);
  const transit = journey.segments
    .filter((l) => l.mode !== 'WALK')
    .reduce((n, l) => n + l.duration_seconds, 0);
  const waiting = journey.duration_seconds - walking - transit;
  const seconds = [transit, walking, waiting];
  if (
    !seconds.every((n) => Number.isFinite(n) && n >= 0) ||
    !Number.isFinite(journey.duration_seconds)
  )
    return null;
  const minutes = seconds.map((n) => Math.floor(n / 60));
  const remainder =
    Math.round(journey.duration_seconds / 60) -
    minutes.reduce((a, b) => a + b, 0);
  const order = seconds
    .map((n, i) => ({ i, fraction: n / 60 - minutes[i]! }))
    .sort((a, b) => b.fraction - a.fraction || a.i - b.i);
  for (let i = 0; i < remainder; i++) minutes[order[i]!.i]!++;
  return (['transit', 'walking', 'waiting'] as const).map((kind, i) => ({
    kind,
    seconds: seconds[i]!,
    minutes: minutes[i]!,
  }));
}
