import { createHash } from 'node:crypto';
export type FindingInput = {
  sourceKey: string;
  eventId: string;
  sourceUrl: string;
  title: string;
  kind: string;
  location: string;
  longitude: number;
  latitude: number;
  observedAt: string;
  expiresAt: string;
  evidence: Record<string, unknown>;
};
export const checksum = (v: unknown) =>
  createHash('sha256').update(JSON.stringify(v)).digest('hex');
export const inRegion = (lon: number, lat: number) =>
  Number.isFinite(lon) &&
  Number.isFinite(lat) &&
  lon >= 105.95 &&
  lon <= 107.5 &&
  lat >= -6.95 &&
  lat <= -5.8;
const text = (v: unknown, fallback: string) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, 1000) : fallback;
const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
export function parsePeta(payload: unknown, now: Date): FindingInput[] {
  const p = record(payload),
    result = record(p.result);
  if (
    p.statusCode !== 200 ||
    result.type !== 'FeatureCollection' ||
    !Array.isArray(result.features)
  )
    throw new Error('SOURCE_SCHEMA_INVALID');
  const output: FindingInput[] = [];
  for (const raw of result.features.slice(0, 2000)) {
    const f = record(raw),
      g = record(f.geometry),
      a = record(f.properties),
      c = g.coordinates;
    if (
      g.type !== 'Point' ||
      !Array.isArray(c) ||
      !inRegion(Number(c[0]), Number(c[1])) ||
      typeof c[0] !== 'number' ||
      typeof c[1] !== 'number'
    )
      continue;
    const time = Date.parse(String(a.created_at)),
      id = String(a.pkey ?? '');
    if (
      !id ||
      !Number.isFinite(time) ||
      time > now.getTime() ||
      now.getTime() - time >= 3600_000
    )
      continue;
    const kind = text(a.disaster_type, 'other');
    output.push({
      sourceKey: 'PETABENCANA',
      eventId: id,
      sourceUrl: 'https://petabencana.id/',
      title: text(
        a.title,
        kind === 'flood' ? 'Laporan banjir' : 'Laporan bencana',
      ),
      kind: kind.toUpperCase(),
      location: text(a.text, 'Lokasi pada peta'),
      longitude: c[0],
      latitude: c[1],
      observedAt: new Date(time).toISOString(),
      expiresAt: new Date(time + 3600_000).toISOString(),
      evidence: {
        source_status: a.status ?? null,
        description: text(a.text, ''),
        disaster_type: kind,
        endpoint:
          'https://api.petabencana.id/reports?geoformat=geojson&timeperiod=3600',
        classification: 'CROWDSOURCED_OBSERVATION',
      },
    });
  }
  return output;
}
/** Public read-only data used by the official Jakarta flood map. Naive source
 * wall times are interpreted as Asia/Jakarta, matching the map's local selector.
 * water_input_time is onset, NOT last observation. Never use the UI's dummy fallback. */
export function parseJakarta(payload: unknown, now: Date): FindingInput[] {
  const p = record(payload);
  // Observed public API empty response: { status: 200, data: null }.
  // It confirms a successful read, not that every road is safe.
  if (p.status === 200 && p.data === null) return [];
  if (p.status !== 200 || !Array.isArray(p.data) || p.data.length > 2000)
    throw new Error('SOURCE_SCHEMA_INVALID');
  const output: FindingInput[] = [];
  for (const raw of p.data) {
    const a = record(raw),
      c = record(a.centroid),
      coords = c.coordinates;
    if (
      c.type !== 'Point' ||
      !Array.isArray(coords) ||
      typeof coords[0] !== 'number' ||
      typeof coords[1] !== 'number' ||
      !inRegion(coords[0], coords[1]) ||
      !['district', 'village', 'rt', 'rw'].every(
        (k) => typeof a[k] === 'string' && String(a[k]).trim(),
      ) ||
      /dummy|contoh|sample|simulasi/i.test(JSON.stringify(a))
    )
      continue;
    const updates = Array.isArray(a.water_updates) ? a.water_updates : [];
    const valid = updates
      .map(record)
      .flatMap((u) => {
        if (
          typeof u.time !== 'string' ||
          !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(u.time) ||
          typeof u.level !== 'number' ||
          !Number.isFinite(u.level) ||
          u.level < 0 ||
          u.level > 2000
        )
          return [];
        const time = Date.parse(u.time.replace(' ', 'T') + '+07:00');
        // Reject rollover dates (e.g. February 30), not merely unparsable values.
        if (
          !Number.isFinite(time) ||
          new Date(time + 7 * 3600000).toISOString().slice(0, 19) !==
            u.time.replace(' ', 'T')
        )
          return [];
        return [{ time, level: u.level, rawTime: u.time }];
      })
      .sort((x, y) => y.time - x.time);
    const latest = valid[0];
    // A newer dry observation must suppress an older flooded observation.
    if (
      !latest ||
      latest.level <= 0 ||
      latest.time > now.getTime() ||
      now.getTime() - latest.time >= 3600000
    )
      continue;
    const location = `${a.village}, ${a.district} · RT ${a.rt}/RW ${a.rw}`;
    output.push({
      sourceKey: 'PANTAU_BANJIR_JAKARTA',
      eventId: [a.district, a.village, a.rw, a.rt].join(':'),
      sourceUrl: 'https://pantaubanjir.jakarta.go.id/peta-informasi-banjir',
      title: `Genangan ${latest.level} cm`,
      kind: 'FLOOD',
      location,
      longitude: coords[0],
      latitude: coords[1],
      observedAt: new Date(latest.time).toISOString(),
      expiresAt: new Date(latest.time + 3600000).toISOString(),
      evidence: {
        classification: 'GOVERNMENT_PUBLIC_WEB_OBSERVATION',
        water_level_cm: latest.level,
        source_local_time: latest.rawTime,
        source_timezone: 'Asia/Jakarta',
        time_interpretation: 'LOCAL_WALL_TIME_AS_DISPLAYED_BY_OFFICIAL_MAP',
        water_input_time: a.water_input_time ?? null,
        endpoint: 'https://sisteminformasibanjir.jakarta.go.id/api/jaki/banjir',
        source_record_hash: checksum(raw),
        source_record: a,
        note: 'Observasi wilayah RT; bukan bukti layanan ditutup.',
      },
    });
  }
  return output;
}
export function parseWaze(payload: unknown, now: Date): FindingInput[] {
  const p = record(payload);
  if (!Array.isArray(p.alerts) && !Array.isArray(p.jams))
    throw new Error('SOURCE_SCHEMA_INVALID');
  const result: FindingInput[] = [];
  for (const [bucket, items] of [
    ['alerts', p.alerts],
    ['jams', p.jams],
  ] as const) {
    if (!Array.isArray(items)) continue;
    for (const raw of items.slice(0, 2000)) {
      const a = record(raw),
        loc = record(a.location ?? (Array.isArray(a.line) ? a.line[0] : null));
      const lon = loc.x,
        lat = loc.y,
        time = Number(a.pubMillis),
        id = String(a.uuid ?? a.id ?? '');
      if (
        typeof lon !== 'number' ||
        typeof lat !== 'number' ||
        !inRegion(lon, lat) ||
        !id ||
        !Number.isFinite(time) ||
        time > now.getTime() ||
        now.getTime() - time >= 3600_000
      )
        continue;
      result.push({
        sourceKey: 'WAZE',
        eventId: bucket + ':' + id,
        sourceUrl: 'https://www.waze.com/live-map/',
        title:
          bucket === 'jams'
            ? 'Kemacetan dilaporkan'
            : text(a.type, 'Gangguan jalan'),
        kind: bucket === 'jams' ? 'CONGESTION' : text(a.type, 'OTHER'),
        location:
          [text(a.street, ''), text(a.city, '')].filter(Boolean).join(', ') ||
          'Lokasi pada peta',
        longitude: lon,
        latitude: lat,
        observedAt: new Date(time).toISOString(),
        expiresAt: new Date(
          Math.min(now.getTime() + 15 * 60_000, time + 3600_000),
        ).toISOString(),
        evidence: {
          classification: 'PARTNER_FEED_OBSERVATION',
          source_reported_at: new Date(time).toISOString(),
          delay_seconds:
            typeof a.delay === 'number' && a.delay >= 0 ? a.delay : null,
          speed_kmh: typeof a.speedKMH === 'number' ? a.speedKMH : null,
          subtype: text(a.subtype, ''),
          note: 'Waktu laporan sumber, bukan waktu mulai kemacetan. Penyebab tidak disimpulkan dari kecepatan.',
        },
      });
    }
  }
  return result;
}

/**
 * BNPB's public CKAN endpoint is a dataset catalog. It is useful for source
 * discovery and provenance, but it is not an incident stream. Keep this parser
 * intentionally non-operational: catalog rows never become active findings.
 */
export function parseBnpbCatalog(payload: unknown): {
  count: number;
  datasets: Array<{
    id: string;
    name: string;
    title: string;
    modified: string | null;
    url: string;
  }>;
} {
  const p = record(payload);
  const result = record(p.result);
  if (p.success !== true || !Array.isArray(result.results))
    throw new Error('SOURCE_SCHEMA_INVALID');
  const datasets = result.results.slice(0, 50).flatMap((raw) => {
    const a = record(raw);
    const id = text(a.id, '');
    const name = text(a.name, '');
    const title = text(a.title, name || 'BNPB dataset');
    if (!id || !name) return [];
    return [
      {
        id,
        name,
        title,
        modified:
          typeof a.metadata_modified === 'string' ? a.metadata_modified : null,
        url: `https://data.bnpb.go.id/dataset/${id}`,
      },
    ];
  });
  return { count: Number(result.count) || datasets.length, datasets };
}
export async function fetchBounded(
  url: string,
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  const response = await fetcher(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'TRANSUM-IN-NEXUS/1.0 academic operational monitoring',
    },
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error('SOURCE_HTTP_' + response.status);
  if (!response.body) throw new Error('SOURCE_EMPTY_BODY');
  const reader = response.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2_000_000) throw new Error('SOURCE_RESPONSE_TOO_LARGE');
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export function wazeUrl(): string | null {
  const raw = process.env.WAZE_PARTNER_FEED_URL;
  if (!raw || process.env.WAZE_PARTNER_USAGE_APPROVED !== 'true') return null;
  const u = new URL(raw);
  if (
    u.protocol !== 'https:' ||
    u.hostname !== 'www.waze.com' ||
    !/^\/(?:row-)?partnerhub-api\/partners\//.test(u.pathname) ||
    u.username ||
    u.password
  )
    throw new Error('WAZE_CONFIGURATION_INVALID');
  return raw;
}
