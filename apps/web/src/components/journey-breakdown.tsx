import { journeyDurationParts } from '../lib/journey-duration';
import type { Journey } from '../lib/passenger';

/** Scheduled durations from the journey response, not live waiting estimates. */
export function JourneyBreakdown({ journey }: { journey: Journey }) {
  const parts = journeyDurationParts(journey);
  if (!parts)
    return (
      <span className="journey-breakdown">Rincian waktu belum tersedia.</span>
    );
  return (
    <span className="journey-breakdown" aria-label="Rincian durasi terjadwal">
      {parts.map(({ kind, seconds, minutes }) => (
        <span key={kind} data-duration-kind={kind} data-seconds={seconds}>
          <span>
            {{ transit: 'Transit', walking: 'Jalan', waiting: 'Tunggu' }[kind]}
          </span>
          <strong
            title={`${seconds} detik; tampilan menit dibulatkan konsisten dengan total`}
          >
            {minutes} mnt
          </strong>
        </span>
      ))}
    </span>
  );
}
