'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import {
  BusIcon,
  MapPinIcon,
  ChartBarIcon,
  CheckCircleIcon,
  WarningCircleIcon,
  WavesIcon,
} from '@phosphor-icons/react';
import { opsApi } from '../../lib/ops-api';
import { passengerApi } from '../../lib/passenger-api';
import type { OperatorPrincipal } from '../../lib/ops';
import { RoleAwareNavigation } from './auth-ui';

type Catalog = Awaited<ReturnType<typeof opsApi.operatorCatalog>>;

type Analysis = {
  analysis_id: string;
  upstream_service: string[];
  downstream_service: string[];
  cut_point_candidate: string | null;
  restart_point_candidate: string | null;
  unresolved_gap: Record<string, unknown>;
  estimated_vehicle_requirement: number | null;
  validation_status:
    'VALIDATED' | 'REQUIRES_OPERATOR_VALIDATION' | 'INSUFFICIENT_EVIDENCE';
  provenance: {
    evidence_type: string;
    reference_ids: string[];
    limitations: string[];
  };
};
type Form = {
  route_id: string;
  network_snapshot_id: string;
  blocked_transit_segment_ids: string;
  simulation_run_id: string;
  target_headway_seconds: string;
  turnaround_buffer_seconds: string;
  bridge_mode: string;
  bridge_vehicle_count: string;
  bridge_cycle_seconds: string;
};
const emptyForm: Form = {
  route_id: '',
  network_snapshot_id: '',
  blocked_transit_segment_ids: '',
  simulation_run_id: '',
  target_headway_seconds: '300',
  turnaround_buffer_seconds: '0',
  bridge_mode: '',
  bridge_vehicle_count: '',
  bridge_cycle_seconds: '',
};
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function DisruptionWorkbench({ flood = false }: { flood?: boolean }) {
  const [principal, setPrincipal] = useState<OperatorPrincipal | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [stage, setStage] = useState<'route' | 'segments' | 'result'>('route');
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<Catalog['routes']>([]);
  const [routeDetails, setRouteDetails] = useState<Catalog | null>(null);
  const [catalogStatus, setCatalogStatus] = useState('Memuat trayek…');
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [routeError, setRouteError] = useState('');
  const [segmentSearch, setSegmentSearch] = useState('');
  const [copyStatus, setCopyStatus] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void opsApi
      .me(controller.signal)
      .then((user) => {
        if (!controller.signal.aborted) setPrincipal(user);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void passengerApi
      .config()
      .then(async ({ network_snapshot_id }) => {
        const result = await opsApi.operatorCatalog(
          network_snapshot_id,
          undefined,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setForm((current) => ({ ...current, network_snapshot_id }));
        setCatalog(result.routes);
        setCatalogStatus(
          result.routes.length === 0
            ? 'Snapshot ini belum memuat ruas trayek.'
            : result.truncated
              ? 'Menampilkan 500 trayek pertama.'
              : '',
        );
      })
      .catch((cause: { status?: number }) => {
        if (!controller.signal.aborted)
          setCatalogStatus(
            cause.status === 401 || cause.status === 403
              ? 'Masuk dengan akun peneliti atau admin untuk memuat trayek.'
              : 'Daftar trayek gagal dimuat.',
          );
      });
    return () => controller.abort();
  }, [catalogRetry]);

  const { network_snapshot_id: networkSnapshotId, route_id: selectedRoute } =
    form;
  const selectedSegments = form.blocked_transit_segment_ids
    .split(',')
    .filter(Boolean);
  const selectedDirection = routeDetails?.segments.find(
    (item) => item.id === selectedSegments[0],
  )?.direction;
  const segmentById = new Map(
    routeDetails?.segments.map((segment) => [segment.id, segment]),
  );
  const route = catalog.find((item) => item.id === selectedRoute);
  const search = segmentSearch.trim().toLocaleLowerCase('id-ID');
  const visibleSegments = routeDetails?.segments.filter(
    (segment) =>
      selectedSegments.includes(segment.id) ||
      `${segment.from} ${segment.to} arah ${segment.direction + 1}`
        .toLocaleLowerCase('id-ID')
        .includes(search),
  );
  const describeService = (ids: string[]) => {
    const start = segmentById.get(ids[0] ?? '')?.from;
    const end = segmentById.get(ids.at(-1) ?? '')?.to;
    return start && end ? `${start} → ${end} · ${ids.length} ruas` : null;
  };
  useEffect(() => {
    if (!networkSnapshotId || !selectedRoute) return;
    const controller = new AbortController();
    void opsApi
      .operatorCatalog(networkSnapshotId, selectedRoute, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setRouteDetails(result);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setRouteError('Ruas trayek gagal dimuat. Pilih ulang trayek.');
      });
    return () => controller.abort();
  }, [networkSnapshotId, selectedRoute]);
  const change = (field: keyof Form, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setAnalysis(null);
    setCopyStatus('');
    setError(null);
    setKey(null);
  };
  const run = async () => {
    setAnalysis(null);
    setCopyStatus('');
    setError(null);
    const blocked = form.blocked_transit_segment_ids
      .split(/[\s,]+/)
      .filter(Boolean);
    if (!UUID.test(form.route_id) || !UUID.test(form.network_snapshot_id))
      return setError('Pilih trayek dari snapshot yang tersedia.');
    if (
      blocked.length < 1 ||
      blocked.length > 100 ||
      blocked.some((id) => !UUID.test(id)) ||
      new Set(blocked.map((id) => id.toLowerCase())).size !== blocked.length
    )
      return setError('Pilih 1–100 ruas yang terdampak.');
    const headway = Number(form.target_headway_seconds);
    const buffer = Number(form.turnaround_buffer_seconds);
    if (
      !Number.isInteger(headway) ||
      headway < 1 ||
      headway > 7200 ||
      !Number.isInteger(buffer) ||
      buffer < 0 ||
      buffer > 7200
    )
      return setError(
        'Isi jeda 1–7200 detik dan tambahan waktu putar balik 0–7200 detik.',
      );
    if (form.simulation_run_id && !UUID.test(form.simulation_run_id))
      return setError('Periksa format ID simulasi.');
    const hasBridge = Boolean(
      form.bridge_mode ||
      form.bridge_vehicle_count ||
      form.bridge_cycle_seconds,
    );
    const vehicleCount = Number(form.bridge_vehicle_count);
    const cycle = Number(form.bridge_cycle_seconds);
    if (
      hasBridge &&
      (!/^[A-Z_]{2,40}$/.test(form.bridge_mode) ||
        !Number.isInteger(vehicleCount) ||
        vehicleCount < 0 ||
        vehicleCount > 1000 ||
        !Number.isInteger(cycle) ||
        cycle < 1 ||
        cycle > 86400)
    )
      return setError(
        'Isi moda dengan huruf kapital, jumlah 0–1000 kendaraan, dan siklus 1–86400 detik.',
      );
    const body = {
      route_id: form.route_id,
      network_snapshot_id: form.network_snapshot_id,
      blocked_transit_segment_ids: blocked,
      ...(form.simulation_run_id
        ? { simulation_run_id: form.simulation_run_id }
        : {}),
      target_headway_seconds: headway,
      turnaround_buffer_seconds: buffer,
      ...(hasBridge
        ? {
            temporary_bridge_resource: {
              mode: form.bridge_mode,
              vehicle_count: vehicleCount,
              cycle_time_seconds: cycle,
            },
          }
        : {}),
    };
    const requestKey = key ?? `fr007-${crypto.randomUUID()}`;
    setKey(requestKey);
    setLoading(true);
    try {
      const response = await fetch('/api/v1/operator-recovery/analyses', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'Idempotency-Key': requestKey,
        },
        body: JSON.stringify(body),
      });
      const result = (await response.json()) as {
        data?: Analysis;
        error?: { message: string };
      };
      if (!response.ok || !result.data)
        throw new Error(
          result.error?.message ?? `Analisis gagal (${response.status}).`,
        );
      setAnalysis(result.data);
      setStage('result');
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Analisis belum tersedia. Coba lagi.',
      );
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (stage === 'result')
      document.getElementById('impact-result-heading')?.focus();
  }, [stage]);

  const validationLabel =
    analysis &&
    {
      VALIDATED: 'Tervalidasi dalam analisis',
      REQUIRES_OPERATOR_VALIDATION: 'Perlu verifikasi operator',
      INSUFFICIENT_EVIDENCE: 'Data belum cukup',
    }[analysis.validation_status];
  const affected = selectedSegments.flatMap((id) => {
    const segment = segmentById.get(id);
    return segment ? [`${segment.from} → ${segment.to}`] : [];
  });
  const before = analysis && describeService(analysis.upstream_service);
  const after = analysis && describeService(analysis.downstream_service);
  const nextAction =
    before && after
      ? 'Periksa akses di kedua batas ruas dan kelayakan putar balik sebelum menetapkan pola layanan.'
      : 'Konfirmasi ruas yang terdampak dan kumpulkan data untuk menentukan pola layanan.';
  const copyBrief = async () => {
    try {
      await navigator.clipboard.writeText(
        [
          'Draf kajian gangguan · perlu konfirmasi lapangan',
          `Trayek ${route?.code ?? ''} · arah ${(selectedDirection ?? 0) + 1}`,
          `Ruas yang dikaji: ${affected.join('; ')}`,
          `Hasil: ${validationLabel}`,
          ...(before && after ? [`Opsi kajian: ${before} | ${after}`] : []),
          nextAction,
        ].join('\n'),
      );
      setCopyStatus('Draf disalin.');
    } catch {
      setCopyStatus('Draf gagal disalin. Coba lagi.');
    }
  };
  return (
    <main className="flood-workspace" data-analysis-stage={stage}>
      <header className="flood-nav">
        <a className="passenger-brand" href="/">
          <span className="brand-symbol" aria-hidden="true">
            <Image
              src="/nexus-mark.png"
              alt=""
              width={38}
              height={38}
              unoptimized
            />
          </span>
          <span className="nexus-wordmark">
            transum-in<span>NEXUS</span>
          </span>
        </a>
        <nav aria-label="Navigasi analisis">
          <a href="/ops/network" aria-current={!flood ? 'page' : undefined}>
            Gangguan
          </a>
          <a
            href="/operator-recovery"
            aria-current={flood ? 'page' : undefined}
          >
            Analisis banjir
          </a>
          <a href="/ops/scenarios">Simulasi dampak</a>
          <a href="/ops/network?mode=riset">Peta jaringan</a>
        </nav>
        {principal && <RoleAwareNavigation principal={principal} />}
      </header>
      <nav className="operator-journey" aria-label="Tahapan analisis">
        <button
          type="button"
          aria-current={stage === 'route' ? 'step' : undefined}
          onClick={() => setStage('route')}
        >
          <BusIcon size={22} aria-hidden="true" />
          Pilih trayek
        </button>
        <button
          type="button"
          disabled={!selectedRoute}
          aria-current={stage === 'segments' ? 'step' : undefined}
          onClick={() => setStage('segments')}
        >
          <MapPinIcon size={22} aria-hidden="true" />
          Tandai ruas
        </button>
        <button
          type="button"
          disabled={!analysis}
          aria-current={stage === 'result' ? 'step' : undefined}
          onClick={() => setStage('result')}
        >
          <ChartBarIcon size={22} aria-hidden="true" />
          Lihat dampak
        </button>
      </nav>
      <div className="flood-grid">
        <section className="flood-panel" aria-labelledby="flood-heading">
          <span className="intro-icon" aria-hidden="true">
            {flood ? <WavesIcon size={28} /> : <MapPinIcon size={28} />}
          </span>
          <h1 id="flood-heading">
            {flood ? 'Analisis banjir' : 'Analisis gangguan'}
          </h1>
          <p>
            {stage === 'route'
              ? 'Layanan mana yang ingin Anda periksa?'
              : `Trayek ${route?.code ?? ''} · pilih ruas dalam satu arah.`}
          </p>
          {stage === 'segments' && (
            <button
              className="text-button"
              type="button"
              onClick={() => setStage('route')}
            >
              Ganti trayek
            </button>
          )}
          {catalogStatus && (
            <p role="status">
              {catalogStatus}{' '}
              {catalogStatus.startsWith('Masuk') && (
                <a href="/ops/login">Masuk</a>
              )}
              {catalogStatus === 'Daftar trayek gagal dimuat.' && (
                <button
                  type="button"
                  onClick={() => {
                    setCatalogStatus('Memuat trayek…');
                    setCatalogRetry((value) => value + 1);
                  }}
                >
                  Coba lagi
                </button>
              )}
            </p>
          )}
          <form
            aria-busy={loading}
            onSubmit={(event) => {
              event.preventDefault();
              if (!loading) void run();
            }}
            className="flood-form"
          >
            <fieldset disabled={loading} className="operator-analysis-fields">
              <label className="operator-trayek">
                Trayek TransJakarta
                <select
                  required
                  value={selectedRoute}
                  disabled={loading || !catalog.length}
                  onChange={(event) => {
                    const routeId = event.target.value;
                    setStage(routeId ? 'segments' : 'route');
                    setRouteDetails(null);
                    setSegmentSearch('');
                    setCopyStatus('');
                    setRouteError('');
                    setForm((current) => ({
                      ...current,
                      route_id: routeId,
                      blocked_transit_segment_ids: '',
                    }));
                    setAnalysis(null);
                    setError(null);
                    setKey(null);
                  }}
                >
                  <option value="">Pilih trayek</option>
                  {catalog.map((route) => (
                    <option key={route.id} value={route.id}>
                      {route.code}
                      {route.name ? ` · ${route.name}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              {selectedRoute && (
                <fieldset className="operator-segments" disabled={loading}>
                  <legend>Ruas terdampak · pilih dalam satu arah</legend>
                  {routeError && <p role="alert">{routeError}</p>}
                  {!routeDetails && !routeError && (
                    <p role="status">Memuat ruas…</p>
                  )}
                  {routeDetails?.segments.length === 0 && (
                    <p>Ruas trayek belum tersedia.</p>
                  )}
                  {routeDetails?.truncated && (
                    <p>Daftar ruas mencapai batas tampilan.</p>
                  )}
                  {!!routeDetails?.segments.length && (
                    <label className="disruption-search">
                      Cari halte atau arah
                      <input
                        type="search"
                        value={segmentSearch}
                        placeholder="Contoh: Gambir"
                        onChange={(event) =>
                          setSegmentSearch(event.target.value)
                        }
                      />
                    </label>
                  )}
                  <p role="status">{selectedSegments.length} ruas dipilih</p>
                  {visibleSegments?.length === 0 && search && (
                    <p>Tidak ada ruas yang cocok.</p>
                  )}
                  {visibleSegments?.map((segment) => {
                    const checked = selectedSegments.includes(segment.id);
                    return (
                      <label key={segment.id}>
                        <input
                          type="checkbox"
                          aria-label={`${segment.from} → ${segment.to} · Arah ${segment.direction + 1}`}
                          checked={checked}
                          disabled={
                            !checked &&
                            ((selectedDirection !== undefined &&
                              segment.direction !== selectedDirection) ||
                              selectedSegments.length >= 100)
                          }
                          onChange={(event) =>
                            change(
                              'blocked_transit_segment_ids',
                              (event.target.checked
                                ? [...selectedSegments, segment.id]
                                : selectedSegments.filter(
                                    (id) => id !== segment.id,
                                  )
                              ).join(','),
                            )
                          }
                        />
                        <span className="segment-label">
                          <strong>{segment.from}</strong>
                          <span>→ {segment.to}</span>
                          <small>Arah {segment.direction + 1}</small>
                        </span>
                      </label>
                    );
                  })}
                </fieldset>
              )}
              <div className="flood-submit">
                <button
                  type="submit"
                  disabled={loading || !form.blocked_transit_segment_ids}
                  className="flood-primary"
                >
                  {loading ? 'Menganalisis…' : 'Jalankan analisis'}
                </button>
                {error && (
                  <p role="alert" style={{ color: '#8a2020', width: '100%' }}>
                    {error}
                  </p>
                )}
                {loading && (
                  <p role="status">Memeriksa jaringan dan ruas terdampak…</p>
                )}
              </div>
              <details className="disruption-advanced">
                <summary>Pengaturan simulasi</summary>
                <div className="disruption-options">
                  <Field
                    label="ID simulasi selesai (opsional)"
                    value={form.simulation_run_id}
                    onChange={(v) => change('simulation_run_id', v)}
                  />
                  <Field
                    label="Jeda antarkendaraan (detik)"
                    value={form.target_headway_seconds}
                    onChange={(v) => change('target_headway_seconds', v)}
                    inputMode="numeric"
                  />
                  <Field
                    label="Waktu tambahan putar balik (detik)"
                    value={form.turnaround_buffer_seconds}
                    onChange={(v) => change('turnaround_buffer_seconds', v)}
                    inputMode="numeric"
                  />
                  <Field
                    label="Moda penghubung (opsional)"
                    value={form.bridge_mode}
                    onChange={(v) => change('bridge_mode', v)}
                    helper="Gunakan kode huruf kapital. Kosongkan ketiga isian jika tanpa penghubung."
                  />
                  <Field
                    label="Jumlah kendaraan penghubung"
                    value={form.bridge_vehicle_count}
                    onChange={(v) => change('bridge_vehicle_count', v)}
                    inputMode="numeric"
                  />
                  <Field
                    label="Waktu satu siklus penghubung (detik)"
                    value={form.bridge_cycle_seconds}
                    onChange={(v) => change('bridge_cycle_seconds', v)}
                    inputMode="numeric"
                  />
                </div>
              </details>
            </fieldset>
          </form>
        </section>
        <section
          className="flood-panel flood-results"
          aria-label="Hasil analisis"
        >
          <button
            className="text-button"
            type="button"
            onClick={() => setStage('segments')}
          >
            ← Ubah ruas terdampak
          </button>
          <h2 tabIndex={-1} id="impact-result-heading">
            Hasil
            {analysis && selectedRoute
              ? ` · trayek ${catalog.find((route) => route.id === selectedRoute)?.code ?? ''}`
              : ' analisis'}
          </h2>
          {!analysis ? (
            <p className="flood-empty" role="status">
              {loading
                ? 'Analisis sedang berjalan…'
                : 'Pilih trayek dan ruas terdampak, lalu jalankan analisis untuk melihat hasil.'}
            </p>
          ) : (
            <>
              <div
                className="disruption-result-status"
                data-validation={analysis.validation_status}
                role="status"
              >
                <strong>
                  {analysis.validation_status === 'VALIDATED' ? (
                    <CheckCircleIcon size={22} aria-hidden="true" />
                  ) : (
                    <WarningCircleIcon size={22} aria-hidden="true" />
                  )}
                  {validationLabel}
                </strong>
                <p>{nextAction}</p>
              </div>
              <p>
                Perkiraan kebutuhan kendaraan{' '}
                <strong>
                  {analysis.estimated_vehicle_requirement ??
                    'belum dapat dihitung'}
                </strong>
              </p>
              <div className="flood-metrics">
                <Result label="Layanan sebelum gangguan" value={before} />
                <Result label="Layanan setelah gangguan" value={after} />
                <Result
                  label="Calon titik pemisahan"
                  value={
                    segmentById.get(analysis.upstream_service.at(-1) ?? '')
                      ?.to ?? null
                  }
                />
                <Result
                  label="Calon titik mulai kembali"
                  value={
                    segmentById.get(analysis.downstream_service[0] ?? '')
                      ?.from ?? null
                  }
                />
              </div>
              <h2>Ruas terdampak</h2>
              <ul>
                {(Array.isArray(
                  analysis.unresolved_gap.blocked_transit_segment_ids,
                )
                  ? analysis.unresolved_gap.blocked_transit_segment_ids
                  : selectedSegments
                ).map((id: string) => {
                  const segment = segmentById.get(id);
                  return (
                    <li key={id}>
                      {segment
                        ? `${segment.from} → ${segment.to}`
                        : 'Ruas dari simulasi (lihat detail)'}
                    </li>
                  );
                })}
              </ul>
              <p>
                Panjang celah{' '}
                {typeof analysis.unresolved_gap.length_meters === 'number'
                  ? `${Math.round(analysis.unresolved_gap.length_meters).toLocaleString('id-ID')} m`
                  : 'belum dapat dihitung'}
              </p>
              {analysis.estimated_vehicle_requirement === null && (
                <p>
                  {analysis.validation_status === 'INSUFFICIENT_EVIDENCE'
                    ? 'Bukti jaringan belum cukup untuk menetapkan dua bagian layanan.'
                    : 'Bukti waktu tempuh atau kesesuaian arah balik belum cukup untuk menghitung armada.'}
                </p>
              )}
              <section
                className="disruption-actions"
                aria-labelledby="disruption-actions-heading"
              >
                <h2 id="disruption-actions-heading">Tindak lanjut</h2>
                <p>
                  Bagikan draf ke petugas untuk pengecekan lapangan. Peringatan
                  penumpang terbit setelah admin menetapkan pembatasan dari
                  laporan yang diperiksa.
                </p>
                <div>
                  <button type="button" onClick={() => void copyBrief()}>
                    Salin draf petugas
                  </button>
                  {principal?.roles.includes('ADMIN') && (
                    <a href="/ops/admin/reports">Buka verifikasi admin</a>
                  )}
                </div>
                <p role="status">{copyStatus}</p>
              </section>
              <details>
                <summary>Bukti dan detail teknis</summary>
                <pre
                  style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                >
                  {JSON.stringify(analysis.unresolved_gap, null, 2)}
                </pre>
                <h2>Sumber dan keterbatasan</h2>
                <p>{analysis.provenance.evidence_type}</p>
                <p>{analysis.provenance.reference_ids.join(', ')}</p>
                <ul>
                  {analysis.provenance.limitations.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </details>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
function Field({
  label,
  value,
  onChange,
  helper,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  helper?: string;
  inputMode?: 'numeric';
}) {
  const id = label.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-');
  return (
    <label htmlFor={id} style={{ display: 'grid', gap: 6, fontWeight: 600 }}>
      {label}
      <input
        id={id}
        value={value}
        inputMode={inputMode}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={helper ? `${id}-help` : undefined}
        style={{
          minWidth: 0,
          minHeight: 42,
          padding: '8px 10px',
          border: '1px solid #68716a',
          borderRadius: 4,
          background: 'Canvas',
          color: 'CanvasText',
        }}
      />
      {helper && (
        <small id={`${id}-help`} style={{ fontWeight: 400 }}>
          {helper}
        </small>
      )}
    </label>
  );
}
function Result({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <h2>{label}</h2>
      <p>{value ?? 'Belum ditentukan'}</p>
    </div>
  );
}
