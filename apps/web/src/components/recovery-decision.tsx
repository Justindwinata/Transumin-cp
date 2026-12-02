import type { Journey, Recovery } from '../lib/passenger';
import {
  formatClock,
  formatDistance,
  formatDuration,
  modeName,
  passengerRouteName,
  transferLabel,
} from '../lib/passenger';

/** Read-only comparison: routing, evidence and acceptance remain server-owned. */
export function RecoveryDecision({
  recovery,
  original,
}: Readonly<{ recovery: Recovery; original: Journey | null }>) {
  const methods = [
    { label: 'FULL REPLAN', journey: recovery.baseline_journey },
    { label: 'Perbaikan NEXUS', journey: recovery.proposed_journey },
  ];

  return (
    <section
      className="recovery-decision"
      aria-label="Bandingkan cara pemulihan"
    >
      <header>
        <span className="recovery-decision-kicker">STATE-AWARE RECOVERY</span>
        <h3>Perbaiki bagian yang perlu berubah.</h3>
        <p>
          {recovery.completed_segment_count} tahap sudah selesai. Titik
          pemulihan: <strong>{recovery.recovery_anchor.name}</strong>, pukul{' '}
          {formatClock(recovery.recovery_at)} WIB.
        </p>
      </header>
      <div className="recovery-structure" aria-label="Struktur rute awal">
        <span>
          Selesai <strong>{recovery.completed_segments.length}</strong>
        </span>
        <span>
          Dipertahankan <strong>{recovery.preserved_segments.length}</strong>
        </span>
        <span>
          Perlu diganti <strong>{recovery.invalidated_segments.length}</strong>
        </span>
        <span>
          Disambung kembali <strong>{recovery.rejoined_segments.length}</strong>
        </span>
      </div>
      <details className="recovery-original">
        <summary>Rute awal · konteks sebelum pemulihan</summary>
        {original ? (
          <p>
            {original.segments
              .map(
                (leg) =>
                  `${modeName(leg.mode)}${passengerRouteName(leg) ? ` ${passengerRouteName(leg)}` : ''}`,
              )
              .join(' → ')}
          </p>
        ) : (
          <p>
            Rincian rute awal tidak tersedia pada sesi ini. Buka rincian
            perubahan yang masih tersedia di bawah.
          </p>
        )}
      </details>
      <p className="fine-print">
        Kedua alternatif dihitung dari titik pemulihan yang sama. Durasi di
        bawah mengikuti cakupan itinerary API masing-masing; bukan selisih waktu
        otomatis.
      </p>
      <div className="recovery-methods">
        {methods.map(({ label, journey }) => (
          <article
            key={label}
            className={label === 'Perbaikan NEXUS' ? 'nexus-method' : ''}
          >
            <h4>{label}</h4>
            {journey ? (
              <>
                <strong className="recovery-method-duration">
                  {formatDuration(journey.duration_seconds)}
                </strong>
                <p>
                  {transferLabel(journey.transfer_count)} · jalan{' '}
                  {formatDistance(journey.walking_distance_meters)}
                </p>
                <p>Tiba {formatClock(journey.end_at)} WIB</p>
                <details>
                  <summary>Lihat urutan tahap</summary>
                  <ol>
                    {journey.segments.map((leg) => (
                      <li key={leg.sequence}>
                        <strong>
                          {modeName(leg.mode)} {passengerRouteName(leg)}
                        </strong>
                        <span>
                          {leg.from.name} → {leg.to.name}
                        </span>
                      </li>
                    ))}
                  </ol>
                </details>
              </>
            ) : (
              <p>
                Alternatif tidak tersedia pada hasil ini. Rute awal tidak
                berubah tanpa penerimaan Anda.
              </p>
            )}
          </article>
        ))}
      </div>
      <details className="recovery-reason">
        <summary>Alasan perubahan dari layanan pemulihan</summary>
        <p>{recovery.reason}</p>
        <p>{recovery.rejoin_reason}</p>
        <p>
          Snapshot: {recovery.network_snapshot_id} · Proyeksi:{' '}
          {recovery.mobility_projection_version}
        </p>
      </details>
    </section>
  );
}
