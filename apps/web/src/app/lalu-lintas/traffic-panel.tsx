'use client';

import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';

type Point = { latitude: number; longitude: number };
type Estimate = {
  duration_seconds: number;
  static_duration_seconds: number;
  distance_meters: number;
  checked_at: string;
};
const refreshMs = 125_000;

function PlacePicker({
  label,
  onSelect,
}: {
  label: string;
  onSelect: (point: Point) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [searched, setSearched] = useState('');
  const [status, setStatus] = useState('');
  useEffect(() => {
    const root = container.current;
    if (!root || !searched) return;
    const results = document.createElement('gmp-place-search');
    results.setAttribute('selectable', '');
    const request = document.createElement('gmp-place-text-search-request');
    request.setAttribute('location-restriction', '-6.95,105.95|-5.8,107.5');
    request.setAttribute('max-result-count', '5');
    request.setAttribute('text-query', searched);
    results.append(document.createElement('gmp-place-all-content'), request);
    const select = (event: Event) => {
      const location = (
        event as Event & {
          place?: { location?: { lat: () => number; lng: () => number } };
        }
      ).place?.location;
      const latitude = location?.lat();
      const longitude = location?.lng();
      if (
        latitude === undefined ||
        longitude === undefined ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -6.95 ||
        latitude > -5.8 ||
        longitude < 105.95 ||
        longitude > 107.5
      ) {
        setStatus('Pilih hasil yang memiliki titik dalam cakupan Jabodetabek.');
        return;
      }
      onSelect({ latitude, longitude });
      setStatus(`${label} dipilih.`);
    };
    results.addEventListener('gmp-select', select);
    results.addEventListener('gmp-error', () =>
      setStatus('Pencarian Google Maps belum tersedia.'),
    );
    root.replaceChildren(results);
    return () => results.remove();
  }, [searched, onSelect, label]);
  return (
    <section>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setStatus('');
          setSearched(query.trim());
        }}
      >
        <label>
          {label} dari Google Maps{' '}
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            minLength={2}
            maxLength={100}
            required
          />
        </label>{' '}
        <button type="submit">Cari tempat</button>
      </form>
      <div ref={container} />
      {status && <p role="status">{status}</p>}
    </section>
  );
}

export function TrafficPanel({ browserKey }: { browserKey: string }) {
  const [placesReady, setPlacesReady] = useState(false);
  const [placesError, setPlacesError] = useState(false);
  const [origin, setOrigin] = useState<Point | null>(null);
  const [destination, setDestination] = useState<Point | null>(null);
  const [watch, setWatch] = useState(false);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!origin || !destination || !watch) return;
    const controller = new AbortController();
    const refresh = async () => {
      if (document.hidden || controller.signal.aborted) return;
      setEstimate(null);
      setMessage('Memeriksa lalu lintas…');
      try {
        const response = await fetch('/api/v1/traffic/estimate', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ origin, destination }),
          signal: controller.signal,
          cache: 'no-store',
        });
        if (controller.signal.aborted) return;
        if (!response.ok) {
          setMessage(
            response.status === 401
              ? 'Masuk dengan akun aplikasi untuk memeriksa lalu lintas.'
              : response.status === 429
                ? 'Terlalu banyak permintaan. Tunggu sebelum mencoba lagi.'
                : 'Perkiraan Google Routes sedang tidak tersedia.',
          );
          setWatch(false);
          return;
        }
        const { data } = (await response.json()) as { data: Estimate };
        if (controller.signal.aborted) return;
        setEstimate(data);
        setMessage('');
      } catch {
        if (!controller.signal.aborted) {
          setMessage('Perkiraan lalu lintas gagal dimuat.');
          setWatch(false);
        }
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), refreshMs);
    const hide = () => {
      if (document.hidden) setEstimate(null);
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      clearInterval(timer);
      controller.abort();
      document.removeEventListener('visibilitychange', hide);
    };
  }, [origin, destination, watch]);
  return (
    <section aria-label="Perkiraan lalu lintas dari Google Maps">
      {browserKey && (
        <Script
          src={`https://maps.googleapis.com/maps/api/js?v=weekly&libraries=places&language=id&region=ID&key=${encodeURIComponent(browserKey)}`}
          onReady={() => {
            const loader = (
              window as Window & {
                google?: {
                  maps?: { importLibrary?: (name: string) => Promise<unknown> };
                };
              }
            ).google?.maps;
            if (!loader?.importLibrary) {
              setPlacesError(true);
              return;
            }
            void loader.importLibrary('places').then(
              () => setPlacesReady(true),
              () => setPlacesError(true),
            );
          }}
          onError={() => setPlacesError(true)}
        />
      )}
      {placesReady && (
        <fieldset disabled={watch}>
          <legend>Pilih titik perjalanan</legend>
          <PlacePicker label="Titik awal" onSelect={setOrigin} />
          <PlacePicker label="Tujuan" onSelect={setDestination} />
        </fieldset>
      )}
      {!browserKey || placesError ? (
        <p role="status">
          Google Places belum tersedia di instalasi ini. Pencarian tempat
          OpenStreetMap tersedia di perencana perjalanan.
        </p>
      ) : (
        !placesReady && <p role="status">Memuat Google Maps…</p>
      )}
      {placesReady && (
        <p>
          <button
            type="button"
            disabled={!watch && (!origin || !destination)}
            onClick={() => {
              if (watch) {
                setEstimate(null);
                setMessage('');
              }
              setWatch(!watch);
            }}
          >
            {watch ? 'Hentikan pembaruan' : 'Mulai periksa lalu lintas'}
          </button>
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {estimate && (
        <div role="status">
          <strong>Google Maps</strong>
          <p>
            Sekitar {Math.max(1, Math.round(estimate.duration_seconds / 60))}{' '}
            menit dengan lalu lintas ·{' '}
            {(estimate.distance_meters / 1000).toLocaleString('id-ID', {
              maximumFractionDigits: 1,
            })}{' '}
            km
          </p>
          <p>
            Estimasi pembanding tanpa memperhitungkan lalu lintas{' '}
            {Math.max(1, Math.round(estimate.static_duration_seconds / 60))}{' '}
            menit.
          </p>
          <p>
            Diperbarui{' '}
            {new Date(estimate.checked_at).toLocaleTimeString('id-ID', {
              timeZone: 'Asia/Jakarta',
            })}{' '}
            WIB
          </p>
        </div>
      )}
    </section>
  );
}
