import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadBmkgNowcast } from './bmkg-nowcast.js';
import { readGoogleTraffic } from './google-traffic.js';

const origin = { latitude: -6.2, longitude: 106.82 };
const destination = { latitude: -6.27, longitude: 106.84 };

test('Google Routes uses the authenticated traffic-aware calculation and ephemeral display fields', async () => {
  const fetcher: typeof fetch = async (url, init) => {
    assert.equal(
      url,
      'https://routes.googleapis.com/directions/v2:computeRoutes',
    );
    const headers = new Headers(init?.headers);
    assert.equal(headers.get('cache-control'), 'no-store');
    assert.equal(headers.get('x-goog-api-key'), 'SAMPLE');
    assert.equal(
      headers.get('x-goog-fieldmask'),
      'routes.duration,routes.staticDuration,routes.distanceMeters',
    );
    const payload = JSON.parse(String(init?.body));
    assert.equal(payload.routingPreference, 'TRAFFIC_AWARE_OPTIMAL');
    assert.deepEqual(payload.origin.location.latLng, origin);
    return Response.json({
      routes: [
        { duration: '840.2s', staticDuration: '510s', distanceMeters: 4200 },
      ],
    });
  };
  const result = await readGoogleTraffic(
    'SAMPLE',
    origin,
    destination,
    fetcher,
  );
  assert.equal(result.evidence_type, 'TRAFFIC_AWARE_ESTIMATE');
  assert.equal(result.duration_seconds, 840);
  assert.equal(result.static_duration_seconds, 510);
  await assert.rejects(() =>
    readGoogleTraffic(
      'SAMPLE',
      origin,
      destination,
      async () => new Response('', { status: 403 }),
    ),
  );
  await assert.rejects(() =>
    readGoogleTraffic('SAMPLE', origin, destination, async () =>
      Response.json({ routes: [] }),
    ),
  );
});

const now = Date.parse('2026-12-17T02:00:00Z');
const detail =
  'https://www.bmkg.go.id/alerts/nowcast/id/CJB20261217001_alert.xml';
const rss = (
  date: string,
) => `<rss><channel><lastBuildDate>${date}</lastBuildDate>
<item><title>Hujan di Jawa Barat</title><link>${detail}</link></item>
<item><title>Hujan di Jakarta</title><link>https://example.test/alerts/nowcast/id/CJB20261217001_alert.xml</link></item>
</channel></rss>`;
const cap = (expires: string, status: string) =>
  `<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><status>${status}</status><msgType>Alert</msgType><scope>Public</scope><info><headline>Hujan di Jawa Barat</headline><effective>2026-12-17T02:00:00Z</effective><expires>${expires}</expires></info></alert>`;

test('BMKG returns current public CAP warnings and omits expired or simulated warnings', async () => {
  const fetcher =
    (expires: string, status = 'Actual'): typeof fetch =>
    async (url) => {
      assert.ok(
        String(url).startsWith('https://www.bmkg.go.id/alerts/nowcast/id/'),
      );
      assert.ok(url === detail || String(url).endsWith('/rss.xml'));
      return new Response(
        url === detail
          ? cap(expires, status)
          : rss(new Date(now).toUTCString()),
      );
    };
  const active = await loadBmkgNowcast(fetcher('2026-12-17T04:00:00Z'), now);
  assert.deepEqual(
    active.alerts.map((alert) => alert.url),
    [detail],
  );
  assert.deepEqual(
    (await loadBmkgNowcast(fetcher('2026-12-17T01:59:00Z'), now)).alerts,
    [],
  );
  assert.deepEqual(
    (await loadBmkgNowcast(fetcher('2026-12-17T04:00:00Z', 'Test'), now))
      .alerts,
    [],
  );
  await assert.rejects(
    () =>
      loadBmkgNowcast(
        async () => new Response(rss('Thu, 17 Dec 2026 01:00:00 GMT')),
        now,
      ),
    /freshness/,
  );
  await assert.rejects(
    () =>
      loadBmkgNowcast(async () => new Response('<!DOCTYPE rss><rss/>'), now),
    /DTD/,
  );
});
