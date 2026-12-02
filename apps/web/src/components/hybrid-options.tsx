'use client';

import { useEffect, useState } from 'react';
import { ArrowRightIcon, BusIcon, CarIcon } from '@phosphor-icons/react';
import {
  labelledDestination,
  type HandoffDestination,
} from '../lib/external-handoff';
import type { Journey } from '../lib/passenger';
import type { DeviceLocation } from '../lib/use-device-location';
import {
  formatClock,
  formatDuration,
  passengerRouteName,
  modeName,
} from '../lib/passenger';
import { passengerApi } from '../lib/passenger-api';
import { mixedTiming } from '../lib/hybrid-options';
import { ExternalHandoff } from './external-handoff';

type Discovery = Awaited<ReturnType<typeof passengerApi.mixedOptions>>;

export function HybridOptions({
  journeys,
  device,
  reportId,
  onStartPrefix,
  destinationPlace,
  panelId,
  open,
  onOpenChange,
  departureAt,
  starting = false,
}: {
  panelId?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  journeys: readonly Journey[];
  device: DeviceLocation;
  reportId?: string;
  destinationPlace?: HandoffDestination | null;
  departureAt?: string;
  starting?: boolean;
  onStartPrefix?: (
    prefix: Journey,
    pickup: Journey['segments'][number]['to'],
    destination: Journey['segments'][number]['to'],
  ) => void;
}) {
  const [localOpen, setLocalOpen] = useState(false);
  const [result, setResult] = useState<Discovery | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [estimates, setEstimates] = useState<Record<string, string>>({});
  const visible = open ?? localOpen;
  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setFailed(false);
    setEstimates({});
    setLoading(false);
    const first = journeys[0];
    if (!visible || !first) return () => controller.abort();
    setLoading(true);
    void passengerApi
      .mixedOptions(
        {
          origin: first.origin,
          destination: first.destination,
          departure_at:
            departureAt ??
            new Date(
              Math.min(...journeys.map((j) => Date.parse(j.start_at))),
            ).toISOString(),
          network_snapshot_id: first.network_snapshot_id,
          preference: 'FASTEST',
          ...(reportId ? { report_id: reportId } : {}),
        },
        controller.signal,
      )
      .then((data) => {
        if (!controller.signal.aborted) setResult(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [visible, journeys, reportId, departureAt, retry]);
  if (!journeys.some((j) => j.segments.some((leg) => leg.mode !== 'WALK')))
    return null;
  const options = (result?.candidates ?? [])
    .map((option) => {
      const key = option.transit_prefix.journey_id;
      const raw = estimates[key] ?? '';
      const timing = mixedTiming({
        departureAt: result?.departure_at ?? '',
        prefixArrivalAt: option.transit_prefix.end_at,
        roadSeconds: option.road_duration_seconds,
        transferSeconds: option.transfer_buffer_seconds ?? 300,
        pickupWaitSeconds: option.pickup_wait_assumption_seconds ?? 300,
        ...(raw.trim() ? { manualMinutes: Number(raw) } : {}),
      });
      return { ...option, key, raw, timing };
    })
    .sort(
      (a, b) =>
        (a.timing?.durationSeconds ?? Infinity) -
          (b.timing?.durationSeconds ?? Infinity) || a.key.localeCompare(b.key),
    );
  return (
    <details
      className="hybrid-options hybrid-fastest"
      id={panelId}
      open={visible}
      data-header-controlled={open !== undefined}
      onToggle={(event) => {
        if (event.currentTarget.open !== visible) {
          setLocalOpen(event.currentTarget.open);
          onOpenChange?.(event.currentTarget.open);
        }
      }}
    >
      <summary>Transum + ojol</summary>
      <div className="hybrid-panel-heading">
        <h3>
          <BusIcon size={20} aria-hidden="true" /> Transum{' '}
          <ArrowRightIcon size={17} aria-hidden="true" />{' '}
          <CarIcon size={20} aria-hidden="true" /> Ojol
        </h3>
        <span className="hybrid-model-label">Perkiraan · cek ETA penyedia</span>
      </div>
      {loading && (
        <p role="status" aria-busy="true">
          Menghitung kombinasi tercepat…
        </p>
      )}
      {failed && (
        <div role="alert">
          <p>Kombinasi belum dapat dihitung.</p>
          <button
            type="button"
            className="secondary-button"
            onClick={() => setRetry((n) => n + 1)}
          >
            Coba lagi
          </button>
        </div>
      )}
      {result && !options.length && (
        <p role="status">Belum ada kombinasi yang lebih cepat.</p>
      )}
      <div className="hybrid-option-grid">
        {options.map((option, index) => {
          const originalDestination = journeys[0]?.segments.at(-1)?.to ?? {
            ...journeys[0]!.destination,
            name: 'Tujuan',
            otp_stop_id: null,
          };
          const destination = {
            ...originalDestination,
            ...labelledDestination(originalDestination, destinationPlace),
          };
          const saving = option.timing
            ? (Date.parse(result!.baseline_arrival_at) -
                Date.parse(option.timing.arrivalAt)) /
              1000
            : null;
          const invalid = !!option.raw.trim() && !option.timing;
          return (
            <article
              key={option.key}
              className="hybrid-option"
              aria-label={`Kombinasi via ${option.pickup.name}`}
              data-mixed-journey={option.key}
              data-duration-seconds={option.timing?.durationSeconds ?? ''}
            >
              <div className="hybrid-card-top">
                <span className="hybrid-rank">
                  {index === 0 && option.timing
                    ? 'Tercepat dihitung'
                    : `Pilihan ${index + 1}`}
                </span>
                <strong className="hybrid-total">
                  {option.timing
                    ? formatDuration(option.timing.durationSeconds)
                    : 'Belum tersedia'}
                </strong>
              </div>
              <div className="hybrid-arrival">
                <span>
                  {option.timing
                    ? `Tiba ${formatClock(option.timing.arrivalAt)} WIB`
                    : 'Estimasi belum tersedia'}
                </span>
                <strong>
                  {saving === null
                    ? ''
                    : saving > 0
                      ? `Hemat ${saving < 60 ? '<1' : Math.floor(saving / 60)} menit`
                      : saving === 0
                        ? 'Setara transit penuh'
                        : 'Transit penuh lebih cepat'}
                </strong>
              </div>
              <ol
                className="hybrid-journey-steps"
                aria-label="Urutan kombinasi"
              >
                <li>
                  <BusIcon size={22} aria-hidden="true" />
                  <div>
                    <span>
                      {option.transit_prefix.segments
                        .filter((leg) => leg.mode !== 'WALK')
                        .map((leg) =>
                          [
                            modeName(leg.mode).replace(' Commuter Line', ''),
                            passengerRouteName(leg),
                          ]
                            .filter(Boolean)
                            .join(' '),
                        )
                        .join(' → ')}
                    </span>
                    <strong>Turun di {option.pickup.name}</strong>
                  </div>
                </li>
                <li>
                  <CarIcon size={22} aria-hidden="true" />
                  <div>
                    <span>Lanjut dengan ojol</span>
                    <strong>{destination.name}</strong>
                  </div>
                </li>
              </ol>
              <details className="hybrid-manual-estimate">
                <summary>Ubah estimasi ojol</summary>
                <label>
                  Jemput + perjalanan (menit)
                  <input
                    type="number"
                    min="1"
                    max="240"
                    step="any"
                    value={option.raw}
                    onChange={(event) =>
                      setEstimates((current) => ({
                        ...current,
                        [option.key]: event.target.value,
                      }))
                    }
                  />
                </label>
                {invalid && <p role="alert">Masukkan 1–240 menit.</p>}
              </details>
              {onStartPrefix && (
                <button
                  className="primary-button full"
                  type="button"
                  disabled={!option.timing || starting}
                  aria-busy={starting}
                  onClick={() =>
                    onStartPrefix(
                      option.transit_prefix,
                      option.pickup,
                      destination,
                    )
                  }
                >
                  {starting ? 'Memulai…' : 'Mulai kombinasi'}{' '}
                  <ArrowRightIcon size={18} aria-hidden="true" />
                </button>
              )}
              <details className="hybrid-calculation">
                <summary>Detail estimasi</summary>
                <dl>
                  <div>
                    <dt>Pindah</dt>
                    <dd>
                      {(option.transfer_buffer_seconds ?? 300) / 60} menit
                    </dd>
                  </div>
                  <div>
                    <dt>Asumsi jemput model</dt>
                    <dd>
                      {(option.pickup_wait_assumption_seconds ?? 300) / 60}{' '}
                      menit
                    </dd>
                  </div>
                  <div>
                    <dt>Jalan model CAR</dt>
                    <dd>
                      {option.road_duration_seconds == null
                        ? 'Tidak tersedia'
                        : formatDuration(option.road_duration_seconds)}
                    </dd>
                  </div>
                  <div>
                    <dt>Cakupan</dt>
                    <dd>
                      {result?.evaluated_stop_count ?? '—'} /{' '}
                      {result?.available_stop_count ?? '—'} titik
                      {result?.search_complete ? '' : ' · sebagian'}
                    </dd>
                  </div>
                  <div>
                    <dt>Sumber waktu</dt>
                    <dd>
                      {option.raw.trim()
                        ? 'Input Anda + jadwal transit'
                        : 'Jadwal transit + model CAR'}
                    </dd>
                  </div>
                </dl>
                <p>
                  Periksa ETA dan akses jemput di penyedia. Hasil terbatas pada
                  titik yang diuji.
                </p>
                <ExternalHandoff
                  destination={destination}
                  pickupOverride={option.pickup}
                  device={device}
                />
              </details>
            </article>
          );
        })}
      </div>
      {result && (!result.search_complete || !options.length) && (
        <button
          className="text-button"
          type="button"
          onClick={() => setRetry((n) => n + 1)}
        >
          Hitung ulang
        </button>
      )}
    </details>
  );
}
