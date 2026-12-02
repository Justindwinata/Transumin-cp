import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  fetchBounded,
  inRegion,
  parsePeta,
  parseJakarta,
  parseBnpbCatalog,
  parseWaze,
  wazeUrl,
} from './monitoring-source.js';
const now = new Date('2026-12-01T13:00:00Z');
const point = (
  time = '2026-12-01T12:55:00Z',
  coordinates: unknown = [106.82, -6.2],
) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates },
  properties: {
    pkey: 'SIMULASI-UJI-1',
    created_at: time,
    title: 'SIMULASI UJI banjir',
    disaster_type: 'flood',
    text: 'SIMULASI UJI Gambir',
  },
});
const peta = (features: unknown[]) => ({
  statusCode: 200,
  result: { type: 'FeatureCollection', features },
});
test('SIMULASI UJI: Peta fresh actual points only; empty is not safe roads', () => {
  const r = parsePeta(
    peta([
      point(),
      point('2026-12-01T11:00:00Z'),
      point(undefined, [110, -6.2]),
      point(undefined, ['106.82', -6.2]),
    ]),
    now,
  );
  assert.equal(r.length, 1);
  assert.equal(r[0]?.kind, 'FLOOD');
  assert.equal(r[0]?.evidence.classification, 'CROWDSOURCED_OBSERVATION');
  assert.equal(parsePeta(peta([]), now).length, 0);
  assert.throws(() => parsePeta({}, now));
  assert.equal(inRegion(NaN, -6.2), false);
});
test('SIMULASI UJI: Waze incident and congestion remain source reported; no invented start or cause', () => {
  const r = parseWaze(
    {
      jams: [
        {
          uuid: 1,
          pubMillis: now.getTime() - 60000,
          line: [{ x: 106.82, y: -6.2 }],
          delay: 120,
          street: 'SIMULASI UJI',
        },
      ],
    },
    now,
  );
  assert.equal(r.length, 1);
  assert.equal(r[0]?.kind, 'CONGESTION');
  assert.equal(r[0]?.evidence.delay_seconds, 120);
  assert.equal(r[0]?.evidence.started_at, undefined);
  assert.throws(() => parseWaze({}, now));
});
test('source bounded HTTP rejects error, redirects, invalid JSON and large payload', async () => {
  await assert.rejects(() =>
    fetchBounded(
      'https://example.test',
      async () => new Response('', { status: 503 }),
    ),
  );
  await assert.rejects(() =>
    fetchBounded(
      'https://example.test',
      async () => new Response('x'.repeat(2_000_001)),
    ),
  );
  await assert.rejects(() =>
    fetchBounded('https://example.test', async () => new Response('invalid')),
  );
  assert.deepEqual(
    await fetchBounded('https://example.test', async (_url, init) => {
      assert.equal(init?.redirect, 'error');
      return Response.json({ ok: true });
    }),
    { ok: true },
  );
});

test('BNPB CKAN catalog is provenance-only and never an operational finding', () => {
  const catalog = parseBnpbCatalog({
    success: true,
    result: {
      count: 1,
      results: [
        {
          id: 'dataset-uji',
          name: 'banjir_uji',
          title: 'Banjir dataset uji',
          metadata_modified: '2026-12-01T00:00:00Z',
        },
      ],
    },
  });
  assert.equal(catalog.count, 1);
  assert.equal(
    catalog.datasets[0]?.url,
    'https://data.bnpb.go.id/dataset/dataset-uji',
  );
  assert.throws(() =>
    parseBnpbCatalog({ success: true, result: { results: {} } }),
  );
});
test('Waze credentials never accept caller host or HTTP', () => {
  const approved = process.env.WAZE_PARTNER_USAGE_APPROVED;
  process.env.WAZE_PARTNER_USAGE_APPROVED = 'true';
  const old = process.env.WAZE_PARTNER_FEED_URL;
  try {
    delete process.env.WAZE_PARTNER_FEED_URL;
    assert.equal(wazeUrl(), null);
    for (const u of [
      'http://www.waze.com/partnerhub-api/partners/x',
      'https://evil.test/x',
      'https://www.waze.com/live-map',
    ]) {
      process.env.WAZE_PARTNER_FEED_URL = u;
      assert.throws(wazeUrl);
    }
  } finally {
    if (approved === undefined) delete process.env.WAZE_PARTNER_USAGE_APPROVED;
    else process.env.WAZE_PARTNER_USAGE_APPROVED = approved;
    if (old === undefined) delete process.env.WAZE_PARTNER_FEED_URL;
    else process.env.WAZE_PARTNER_FEED_URL = old;
  }
});

test('SIMULASI UJI Jakarta: latest water update, WIB, dry, stale, future, invalid and dummy fail closed', () => {
  const record = {
    district: 'WILAYAH_UJI',
    village: 'KELURAHAN_UJI',
    rt: '001',
    rw: '001',
    centroid: { type: 'Point', coordinates: [106.8, -6.3] },
    water_level: 30,
    water_input_time: '2026-01-01 00:00:00',
    water_updates: [{ time: '2026-12-01 19:55:00', level: 80 }],
  };
  const payload = (a: unknown[]) => ({ status: 200, data: a });
  assert.deepEqual(parseJakarta({ status: 200, data: null }, now), []);
  assert.throws(() => parseJakarta({ status: 500, data: null }, now));
  const out = parseJakarta(payload([record]), now);
  assert.equal(out.length, 1);
  assert.equal(out[0]?.observedAt, '2026-12-01T12:55:00.000Z');
  assert.equal(out[0]?.evidence.water_level_cm, 80);
  for (const bad of [
    {
      ...record,
      water_updates: [
        ...record.water_updates,
        { time: '2026-12-01 19:59:00', level: 0 },
      ],
    },
    { ...record, water_updates: [{ time: '2026-12-01 18:00:00', level: 80 }] },
    { ...record, water_updates: [{ time: '2026-12-01 21:00:00', level: 80 }] },
    { ...record, water_updates: [{ time: '2026-02-30 19:55:00', level: 80 }] },
    { ...record, water_updates: [] },
    { ...record, village: 'Dummy 1' },
    { ...record, centroid: { type: 'Point', coordinates: ['106.8', -6.3] } },
  ])
    assert.equal(parseJakarta(payload([bad]), now).length, 0);
  assert.throws(() => parseJakarta({ status: 200, data: {} }, now));
});
