import type { Journey } from '../lib/passenger';
import { formatDuration, modeName, passengerRouteName } from '../lib/passenger';

export function JourneyTimebar({ journey }: { journey: Journey }) {
  const start = Date.parse(journey.start_at);
  const duration = Date.parse(journey.end_at) - start;
  if (!Number.isFinite(start) || !Number.isFinite(duration) || duration <= 0)
    return null;

  return (
    <span
      className="journey-timebar"
      role="img"
      aria-label={journey.segments
        .map(
          (leg) =>
            `${modeName(leg.mode)} ${passengerRouteName(leg) ?? ''}, ${formatDuration(leg.duration_seconds)}`,
        )
        .join('. ')}
    >
      {journey.segments.map((leg) => (
        <span
          key={leg.sequence}
          className="journey-timebar-leg"
          data-mode={leg.mode}
          data-sequence={leg.sequence}
          aria-hidden="true"
          title={`${modeName(leg.mode)} ${passengerRouteName(leg) ?? ''} · ${formatDuration(leg.duration_seconds)}`}
          style={{
            left: `${(100 * (Date.parse(leg.start_at) - start)) / duration}%`,
            width: `${(100 * (Date.parse(leg.end_at) - Date.parse(leg.start_at))) / duration}%`,
          }}
        />
      ))}
    </span>
  );
}
