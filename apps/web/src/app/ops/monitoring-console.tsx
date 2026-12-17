'use client';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  ArrowRightIcon,
  ArrowsClockwiseIcon,
  CheckCircleIcon,
  MapPinIcon,
  ShieldCheckIcon,
} from '@phosphor-icons/react';
import { opsApi } from '../../lib/ops-api';
import { RoleAwareNavigation } from './auth-ui';
import type { OperatorPrincipal } from '../../lib/ops';
import './monitoring.css';
import AdminReports from './admin/passenger-reports';
type Finding = {
  id: string;
  source_key: string;
  source_url: string;
  title: string;
  incident_type: string;
  location_name: string;
  longitude: number;
  latitude: number;
  observed_at: string;
  received_at: string;
  expires_at: string;
  status: string;
  revision: number;
  expired: boolean;
  analyst_note: string | null;
  public_message: string | null;
  published_until: string | null;
  restriction?: {
    status: string;
    target_name: string;
    entity_id: string;
    incident_id: string;
    evidence_reference: string;
    observed_at: string;
    reason: string;
    valid_for_minutes: number;
  } | null;
  nearby_stops: { name: string }[];
  evidence: Record<string, unknown>;
};
type Dashboard = {
  findings: Finding[];
  last_scan: {
    started_at: string;
    finished_at: string | null;
    source_results: {
      key: string;
      status: string;
      received?: number;
      message?: string;
    }[];
  } | null;
  automatic: boolean;
  interval_seconds: number;
  coverage: string;
};
const labels: Record<string, string> = {
  NEW: 'Perlu diperiksa',
  SUBMITTED: 'Menunggu admin',
  PUBLISHED: 'Diterbitkan',
  REJECTED: 'Ditolak admin',
  DISMISSED: 'Dikesampingkan',
  REVOKED: 'Dicabut',
  FLOOD: 'Banjir',
  CONGESTION: 'Kemacetan',
  ACCIDENT: 'Kecelakaan',
  CONNECTED: 'Terhubung',
  CONNECTED_CATALOG_ONLY: 'Katalog terhubung',
  UNAVAILABLE: 'Tidak terhubung',
  ACCESS_REQUIRED: 'Akses belum tersedia',
  CONFIGURATION_INVALID: 'Konfigurasi perlu diperiksa',
  PETABENCANA: 'PetaBencana',
  PANTAU_BANJIR_JAKARTA: 'Pantau Banjir Jakarta',
  WAZE: 'Waze',
  GOOGLE_MAPS: 'Google Maps',
  OFFICIAL_NEWS: 'Berita resmi',
  BNPB_CKAN: 'BNPB',
  GOOGLE_MAPS_ROUTES: 'Google Routes',
  CNN_INDONESIA_UNOFFICIAL: 'CNN Indonesia',
  TRANSIT_OPERATOR_STATUS: 'Status operator transit',
};
const label = (s: string) => labels[s] ?? s;
const time = (s: string) =>
  new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(s)) + ' WIB';
async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch('/api/v1/monitoring' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const p = await r.json();
  if (!r.ok)
    throw new Error(
      p.message ?? p.error?.message ?? 'Permintaan belum berhasil. Coba lagi.',
    );
  return p.data as T;
}
function FindingMap({
  rows,
  selected,
  onSelect,
}: {
  rows: Finding[];
  selected: Finding | null;
  onSelect: (r: Finding) => void;
}) {
  const node = useRef<HTMLDivElement>(null),
    map = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!node.current) return;
    try {
      const m = new MapLibreMap({
        container: node.current,
        center: [106.83, -6.3],
        zoom: 9,
        locale: {
          'NavigationControl.ZoomIn': 'Perbesar peta',
          'NavigationControl.ZoomOut': 'Perkecil peta',
          'AttributionControl.ToggleAttribution': 'Sumber peta',
        },
        style: {
          version: 8,
          sources: {
            osm: {
              type: 'raster',
              tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
              tileSize: 256,
              attribution: '© OpenStreetMap contributors',
            },
          },
          layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
        },
      });
      map.current = m;
      m.addControl(new NavigationControl({ showCompass: false }));
      m.on('load', () => setReady(true));
      m.on('error', () => setFailed(true));
      return () => {
        m.remove();
        map.current = null;
      };
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    if (!ready || !map.current) return;
    const markers = rows
      .filter(
        (r) =>
          !r.expired && ['NEW', 'SUBMITTED', 'PUBLISHED'].includes(r.status),
      )
      .map((r) => {
        const b = document.createElement('button');
        b.className = 'monitor-pin';
        b.type = 'button';
        b.textContent =
          r.incident_type === 'FLOOD'
            ? '≋'
            : r.incident_type === 'CONGESTION'
              ? '↔'
              : '!';
        b.setAttribute('aria-label', r.title + ' — ' + r.location_name);
        b.onclick = () => onSelect(r);
        return new Marker({ element: b })
          .setLngLat([r.longitude, r.latitude])
          .addTo(map.current!);
      });
    return () => markers.forEach((m) => m.remove());
  }, [ready, rows, onSelect]);
  useEffect(() => {
    if (selected)
      map.current?.easeTo({
        center: [selected.longitude, selected.latitude],
        zoom: 13,
        duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 0
          : 500,
      });
  }, [selected]);
  return (
    <div className="monitor-map-wrap">
      <div
        ref={node}
        className="monitor-map"
        role="region"
        aria-label="Peta temuan gangguan Jabodetabek"
      />
      {failed && (
        <p className="monitor-map-error" role="status">
          Peta belum tersedia. Gunakan daftar temuan.
        </p>
      )}
      <div className="monitor-legend">
        ≋ Banjir <span>↔ Macet</span>
        <span>! Gangguan</span>
      </div>
    </div>
  );
}
export function MonitoringConsole({ admin = false }: { admin?: boolean }) {
  const [principal, setPrincipal] = useState<OperatorPrincipal | null>(null),
    [data, setData] = useState<Dashboard | null>(null),
    [selected, setSelected] = useState<Finding | null>(null),
    [filter, setFilter] = useState('PENDING'),
    [menu, setMenu] = useState('analyst'),
    [reason, setReason] = useState(''),
    [minutes, setMinutes] = useState(5),
    [targetQuery, setTargetQuery] = useState(''),
    [targets, setTargets] = useState<
      { id: string; name: string; mode: string }[]
    >([]),
    [targetId, setTargetId] = useState(''),
    [evidenceRef, setEvidenceRef] = useState(''),
    [observed, setObserved] = useState(''),
    [confirmed, setConfirmed] = useState(false),
    [clock, setClock] = useState(Date.now()),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [failure, setFailure] = useState('');
  useEffect(() => {
    if (
      admin &&
      new URLSearchParams(window.location.search).get('menu') === 'passengers'
    )
      setMenu('passengers');
  }, [admin]);
  const select = useCallback((r: Finding) => {
    setSelected(r);
    setReason(r.restriction?.reason ?? r.analyst_note ?? '');
    setTargetQuery(r.restriction?.target_name ?? '');
    setTargetId(r.restriction?.entity_id ?? '');
    setEvidenceRef(r.restriction?.evidence_reference ?? '');
    setObserved(
      r.restriction
        ? new Date(Date.parse(r.restriction.observed_at) + 7 * 3600000)
            .toISOString()
            .slice(0, 16)
        : '',
    );
    setMinutes(r.restriction?.valid_for_minutes ?? 5);
    setConfirmed(false);
    setTargets([]);
    setMessage('');
  }, []);
  const refresh = useCallback(async () => {
    const d = await api<Dashboard>('');
    setData(d);
    setSelected((old) => {
      if (!old) return null;
      const current = d.findings.find((r) => r.id === old.id);
      // A decision changed elsewhere must require a fresh selection, never
      // silently convert a pending approval into a revoke action.
      return current?.revision === old.revision ? current : null;
    });
  }, []);
  useEffect(() => {
    let live = true;
    void opsApi
      .me()
      .then(async (p) => {
        if (!p.roles.includes(admin ? 'ADMIN' : 'RESEARCHER_OPERATOR'))
          throw new Error(
            admin ? 'Akses admin diperlukan.' : 'Akses Analyst diperlukan.',
          );
        if (live) {
          setPrincipal(p);
          await refresh();
        }
      })
      .catch((e) => {
        if (live) setFailure(String(e.message));
      });
    const timer = setInterval(() => {
      if (live)
        void refresh().catch(() =>
          setFailure('Pembaruan terputus. Coba muat ulang.'),
        );
    }, 15000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [admin, refresh]);
  useEffect(() => {
    const t = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!admin || targetQuery.trim().length < 2 || targetId) {
      setTargets([]);
      return;
    }
    const c = new AbortController();
    const t = setTimeout(() => {
      void fetch(
        '/api/v1/monitoring/targets?q=' + encodeURIComponent(targetQuery),
        { signal: c.signal, cache: 'no-store' },
      )
        .then(async (r) => {
          if (!r.ok) throw new Error();
          const p = await r.json();
          setTargets(p.data);
        })
        .catch(() => {
          if (!c.signal.aborted)
            setFailure('Pencarian layanan belum tersedia.');
        });
    }, 250);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [admin, targetQuery, targetId]);
  const cooldown = Math.max(
    0,
    Math.ceil(
      ((data?.last_scan ? Date.parse(data.last_scan.started_at) : 0) +
        30000 -
        clock) /
        1000,
    ),
  );
  async function scan() {
    if (busy) return;
    setBusy(true);
    setFailure('');
    setMessage('Memeriksa sumber…');
    try {
      await api('/scan', {});
      await refresh();
      setMessage('Analisis selesai. Periksa temuan dan status sumber.');
    } catch (e) {
      const error = (e as Error).message;
      if (/Analisis sedang berjalan|Tunggu 30 detik/.test(error)) {
        setMessage('Pemindaian masih berlangsung. Hasil diperbarui otomatis.');
        await refresh().catch(() =>
          setFailure('Pembaruan terputus. Muat ulang temuan.'),
        );
      } else {
        setFailure(error);
        setMessage('');
      }
    } finally {
      setBusy(false);
    }
  }
  async function review(action: string) {
    if (!selected || busy) return;
    setBusy(true);
    setFailure('');
    try {
      await api('/' + selected.id + '/' + action, {
        revision: selected.revision,
        reason,
        valid_for_minutes: minutes,
        ...(action === 'restrict'
          ? {
              entity_id: targetId,
              evidence_reference: evidenceRef,
              observed_at:
                selected.restriction?.observed_at ??
                new Date(observed + '+07:00').toISOString(),
              confirmed,
            }
          : {}),
      });
      await refresh();
      setMessage(
        action === 'publish'
          ? 'Informasi diterbitkan ke penumpang.'
          : action === 'submit'
            ? 'Temuan diteruskan ke admin.'
            : 'Keputusan tersimpan.',
      );
      setSelected(null);
      setReason('');
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!principal)
    return (
      <main className="ops-auth-state">
        <p role={failure ? 'alert' : 'status'}>
          {failure || 'Memeriksa sesi…'}
        </p>
        {failure && <a href="/ops/login">Masuk</a>}
      </main>
    );
  const all = data?.findings ?? [],
    pending = all.filter(
      (r) => !r.expired && r.status === (admin ? 'SUBMITTED' : 'NEW'),
    );
  const visible =
    filter === 'PENDING'
      ? pending
      : filter === 'PUBLISHED'
        ? all.filter((r) => r.status === 'PUBLISHED' && !r.expired)
        : all;
  return (
    <main className={'monitor-console' + (admin ? ' monitor-admin' : '')}>
      <header className="monitor-header">
        <a
          className="monitor-brand"
          href={admin ? '/ops/admin' : '/ops/network'}
        >
          <Image
            src="/nexus-mark.png"
            alt=""
            width={41}
            height={41}
            unoptimized
          />
          <span>
            transum-in <span className="monitor-brand-caption">NEXUS</span>
          </span>
        </a>
        <div>
          <h1>{admin ? 'Pusat verifikasi' : 'Pantau gangguan'}</h1>
          <p>
            {admin
              ? 'Periksa bukti. Terbitkan informasi.'
              : 'Jabodetabek · Analyst'}
          </p>
        </div>
        <nav aria-label="Navigasi operator">
          <a href="/">Aplikasi penumpang</a>
        </nav>
        <RoleAwareNavigation principal={principal} />
      </header>
      {admin && (
        <nav className="monitor-admin-menu" aria-label="Menu laporan admin">
          <button
            aria-pressed={menu === 'analyst'}
            onClick={() => {
              setMenu('analyst');
              history.replaceState(null, '', '/ops/admin');
            }}
          >
            Laporan Analyst
          </button>
          <button
            aria-pressed={menu === 'passengers'}
            onClick={() => {
              setMenu('passengers');
              history.replaceState(null, '', '/ops/admin?menu=passengers');
            }}
          >
            Laporan penumpang
          </button>
        </nav>
      )}
      {admin && menu === 'passengers' ? (
        <AdminReports />
      ) : (
        <>
          <div className="monitor-toolbar">
            <div>
              <span
                className={'monitor-dot ' + (data?.automatic ? 'on' : '')}
              />
              {data?.automatic
                ? 'Pemindaian berkala aktif'
                : 'Pemindaian manual'}
              {data?.last_scan && (
                <span className="monitor-last">
                  Terakhir {time(data.last_scan.started_at)}
                </span>
              )}
            </div>
            {!admin ? (
              <button
                className="monitor-primary"
                onClick={() => void scan()}
                disabled={busy || cooldown > 0}
              >
                <ArrowsClockwiseIcon size={20} />
                {busy
                  ? 'Menganalisis…'
                  : cooldown > 0
                    ? `Analisis lagi (${cooldown} dtk)`
                    : 'Jalankan analisis'}
              </button>
            ) : (
              <button
                onClick={() =>
                  void refresh().catch((e) => setFailure(e.message))
                }
              >
                Muat ulang
              </button>
            )}
          </div>
          {failure && (
            <div className="monitor-notice" role="alert">
              {failure}
              <button
                onClick={() =>
                  void refresh()
                    .then(() => setFailure(''))
                    .catch((e) => setFailure(e.message))
                }
              >
                Coba lagi
              </button>
            </div>
          )}
          {message && (
            <p role="status" className="monitor-status">
              {message}
            </p>
          )}
          <div className="monitor-body">
            {!admin && (
              <FindingMap rows={all} selected={selected} onSelect={select} />
            )}
            <aside className="monitor-inbox" aria-label="Antrean temuan">
              <div className="monitor-inbox-heading">
                <h2>{admin ? 'Pemeriksaan admin' : 'Temuan sumber'}</h2>
                <a href="/lalu-lintas">Lalu lintas dan cuaca</a>
                <span>{pending.length} menunggu</span>
              </div>
              <div
                className="monitor-tabs"
                role="group"
                aria-label="Filter temuan"
              >
                {[
                  ['PENDING', 'Perlu diperiksa'],
                  ['PUBLISHED', 'Diterbitkan'],
                  ['ALL', 'Riwayat'],
                ].map(([value, name]) => (
                  <button
                    key={value}
                    aria-pressed={filter === value}
                    onClick={() => {
                      setFilter(value!);
                      setSelected(null);
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
              {selected ? (
                <section className="monitor-detail" aria-label="Detail temuan">
                  <button
                    className="monitor-back"
                    onClick={() => setSelected(null)}
                  >
                    ← Daftar temuan
                  </button>
                  <span className="monitor-badge">
                    {selected.expired ? 'Kedaluwarsa' : label(selected.status)}
                  </span>
                  <h2>{selected.title}</h2>
                  <p>
                    <MapPinIcon size={18} />
                    {selected.location_name}
                  </p>
                  <dl>
                    <div>
                      <dt>Sumber</dt>
                      <dd>
                        <a
                          href={selected.source_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {label(selected.source_key)} ↗
                        </a>
                      </dd>
                    </div>
                    <div>
                      <dt>Dilaporkan sumber</dt>
                      <dd>{time(selected.observed_at)}</dd>
                    </div>
                    <div>
                      <dt>Bukti berlaku sampai</dt>
                      <dd>{time(selected.expires_at)}</dd>
                    </div>
                  </dl>
                  {selected.restriction && (
                    <p className="monitor-badge">
                      Layanan: {selected.restriction.target_name} ·{' '}
                      {selected.restriction.status === 'CLAIMED'
                        ? 'Keputusan perlu dilanjutkan'
                        : selected.restriction.status === 'APPLIED'
                          ? 'Pembatasan tercatat'
                          : 'Pembatasan dicabut'}
                    </p>
                  )}
                  {admin && selected.restriction?.status === 'CLAIMED' && (
                    <div className="monitor-notice" role="status">
                      Keputusan belum selesai. Lanjutkan dengan bukti tersimpan
                      atau batalkan.
                      <button
                        type="button"
                        disabled={busy || reason.trim().length < 3}
                        onClick={() => void review('release')}
                      >
                        Batalkan keputusan tertunda
                      </button>
                    </div>
                  )}
                  <h3>Halte sekitar</h3>
                  <p>
                    {selected.nearby_stops.map((s) => s.name).join(' · ') ||
                      'Belum ada halte terpetakan dalam 250 m.'}
                  </p>
                  <p className="monitor-context">
                    Kedekatan lokasi bukan konfirmasi layanan ditutup.
                  </p>
                  {selected.analyst_note && (
                    <blockquote>{selected.analyst_note}</blockquote>
                  )}
                  {(!selected.expired ||
                    (admin && selected.status === 'PUBLISHED')) &&
                    ((!admin && selected.status === 'NEW') ||
                      (admin &&
                        ['SUBMITTED', 'PUBLISHED'].includes(
                          selected.status,
                        ))) && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void review(
                            admin
                              ? selected.status === 'PUBLISHED'
                                ? selected.restriction
                                  ? 'release'
                                  : 'revoke'
                                : 'restrict'
                              : 'submit',
                          );
                        }}
                      >
                        <label htmlFor="monitor-note">
                          {admin
                            ? 'Pesan untuk penumpang'
                            : 'Hasil pemeriksaan'}
                        </label>
                        <textarea
                          id="monitor-note"
                          required
                          minLength={3}
                          maxLength={1000}
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          placeholder={
                            admin
                              ? 'Gangguan dan lokasi yang sudah diperiksa'
                              : 'Ringkasan bukti yang Anda periksa'
                          }
                        />
                        {admin && selected.status === 'SUBMITTED' && (
                          <div className="monitor-restriction-fields">
                            <label>
                              Layanan terdampak
                              <input
                                type="search"
                                value={targetQuery}
                                required
                                placeholder="Cari kode atau nama trayek"
                                onChange={(e) => {
                                  setTargetQuery(e.target.value);
                                  setTargetId('');
                                }}
                                readOnly={!!selected.restriction}
                              />
                            </label>
                            {targets.length > 0 && (
                              <ul className="monitor-target-results">
                                {targets.map((t) => (
                                  <li key={t.id}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTargetId(t.id);
                                        setTargetQuery(t.name);
                                        setTargets([]);
                                      }}
                                    >
                                      {t.name} ·{' '}
                                      {t.mode === 'MIKROTRANS'
                                        ? 'Mikrotrans'
                                        : 'TransJakarta'}
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            )}
                            {targetQuery.length >= 2 &&
                              !targetId &&
                              targets.length === 0 && (
                                <p role="status">
                                  Pilih hasil layanan yang terpetakan.
                                </p>
                              )}
                            <label>
                              Bukti dampak layanan
                              <input
                                value={evidenceRef}
                                onChange={(e) => setEvidenceRef(e.target.value)}
                                required
                                minLength={3}
                                maxLength={1000}
                                placeholder="Referensi pemeriksaan layanan"
                                readOnly={!!selected.restriction}
                              />
                            </label>
                            <label>
                              Waktu bukti layanan (WIB)
                              <input
                                type="datetime-local"
                                required
                                value={observed}
                                onChange={(e) => setObserved(e.target.value)}
                                readOnly={!!selected.restriction}
                              />
                            </label>
                            <label>
                              Berlaku (menit)
                              <input
                                type="number"
                                min={5}
                                max={60}
                                required
                                value={minutes}
                                onChange={(e) =>
                                  setMinutes(Number(e.target.value))
                                }
                              />
                            </label>
                            <label className="monitor-confirm">
                              <input
                                type="checkbox"
                                required
                                checked={confirmed}
                                onChange={(e) => setConfirmed(e.target.checked)}
                              />
                              Saya memeriksa bahwa layanan ini tidak dapat
                              dilalui.
                            </label>
                          </div>
                        )}
                        <button
                          className="monitor-primary"
                          disabled={
                            busy ||
                            (admin &&
                              selected.status === 'SUBMITTED' &&
                              (!targetId || !confirmed))
                          }
                        >
                          <ShieldCheckIcon size={20} />
                          {busy
                            ? 'Menyimpan…'
                            : admin
                              ? selected.status === 'PUBLISHED'
                                ? selected.restriction
                                  ? 'Cabut pembatasan'
                                  : 'Cabut informasi'
                                : 'Batasi layanan & beri tahu penumpang'
                              : 'Lanjutkan ke admin'}
                          <ArrowRightIcon size={18} />
                        </button>
                        {selected.status !== 'PUBLISHED' && (
                          <button
                            type="button"
                            disabled={busy || reason.trim().length < 3}
                            onClick={() =>
                              void review(admin ? 'reject' : 'dismiss')
                            }
                          >
                            {admin ? 'Tolak temuan' : 'Kesampingkan'}
                          </button>
                        )}
                      </form>
                    )}
                  <details>
                    <summary>Detail bukti</summary>
                    <p>
                      Waktu laporan bukan kepastian waktu mulai kejadian.{' '}
                      {selected.public_message}
                    </p>
                    <pre>{JSON.stringify(selected.evidence, null, 2)}</pre>
                  </details>
                </section>
              ) : (
                <div className="monitor-list">
                  {visible.map((r) => (
                    <button
                      key={r.id}
                      className="monitor-finding"
                      onClick={() => select(r)}
                    >
                      <span className="monitor-finding-icon">
                        {r.incident_type === 'FLOOD'
                          ? '≋'
                          : r.incident_type === 'CONGESTION'
                            ? '↔'
                            : '!'}
                      </span>
                      <span>
                        <strong>{r.title}</strong>
                        <span>{r.location_name}</span>
                        <span>
                          {label(r.source_key)} · {time(r.observed_at)}
                        </span>
                        <span className="monitor-badge">
                          {r.expired ? 'Kedaluwarsa' : label(r.status)}
                        </span>
                      </span>
                      <ArrowRightIcon size={18} />
                    </button>
                  ))}
                  {!visible.length && (
                    <div className="monitor-empty">
                      <CheckCircleIcon size={36} />
                      <h3>
                        {data
                          ? 'Tidak ada temuan pada antrean ini'
                          : 'Memuat temuan…'}
                      </h3>
                      <p>
                        {data
                          ? 'Periksa status sumber; hasil kosong bukan jaminan semua jalan aman.'
                          : ''}
                      </p>
                    </div>
                  )}
                </div>
              )}
              <details className="monitor-sources" open={!data?.last_scan}>
                <summary>Status sumber & pembaruan</summary>
                {data?.last_scan?.source_results
                  .filter((s) =>
                    ['CONNECTED', 'CONNECTED_CATALOG_ONLY'].includes(s.status),
                  )
                  .map((s) => (
                    <div key={s.key}>
                      <strong>{label(s.key)}</strong>
                      <span>
                        {label(s.status)}
                        {s.received !== undefined
                          ? ' · ' + s.received + ' temuan segar'
                          : ''}
                        {s.message && (
                          <span className="monitor-source-note">
                            {s.message}
                          </span>
                        )}
                      </span>
                    </div>
                  ))}
                {data?.last_scan &&
                  !data.last_scan.source_results.some((s) =>
                    ['CONNECTED', 'CONNECTED_CATALOG_ONLY'].includes(s.status),
                  ) && (
                    <p>Tidak ada sumber terhubung pada pemindaian terakhir.</p>
                  )}
                {!data?.last_scan && (
                  <p>
                    Belum ada pemindaian. Jalankan analisis untuk memeriksa
                    koneksi sumber.
                  </p>
                )}
                <p>
                  {data?.coverage}{' '}
                  {data?.automatic
                    ? 'Pemeriksaan setiap ' + data.interval_seconds + ' detik.'
                    : ''}
                </p>
              </details>
            </aside>
          </div>
        </>
      )}
    </main>
  );
}
