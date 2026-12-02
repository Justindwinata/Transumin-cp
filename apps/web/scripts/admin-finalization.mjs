import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chromium, request as playwrightRequest } from 'playwright-core';
const runtime = process.argv[2],
  dir = '.release-evidence/admin-sources-20261202',
  base = 'https://127.0.0.1:3302';
assert.ok(runtime);
assert.ok(readFileSync(runtime, 'utf8').includes('LOCAL_PASSENGER_READY'));
mkdirSync(dir, { recursive: true });
const id = randomUUID();
execFileSync(process.execPath, [
  'scripts/acceptance/seed-monitoring-browser-fixture.mjs',
  runtime,
  id,
]);
const browser = await chromium.launch({
  headless: true,
  executablePath:
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
});
const contexts = [],
  errors = [];
let restricted = false,
  stage = 'init';
const ctx = async (width = 1440) => {
  const c = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width, height: 960 },
    extraHTTPHeaders: { origin: base },
  });
  contexts.push(c);
  return c;
};
const analyst = await ctx(),
  admin = await ctx(),
  rider = await ctx(390),
  anon = await ctx();
const request = async (c, method, path, body) => {
  const r = await (c.request ?? c)[method](
    base + path,
    body === undefined ? {} : { data: body, timeout: 120000 },
  );
  const p = await r.json();
  assert.ok(r.ok(), `${method} ${path} ${r.status()} ${JSON.stringify(p)}`);
  return p.data;
};
const post = (c, p, b) => request(c, 'post', p, b),
  get = (c, p) => request(c, 'get', p);
const finding = async () =>
  (await get(admin, '/api/v1/monitoring')).findings.find((f) => f.id === id);
try {
  for (const [c, email, password] of [
    [analyst, 'researcher.sample@local.test', 'SAMPLE-Researcher-123'],
    [admin, 'admin.sample@local.test', 'SAMPLE-Admin-123456'],
  ])
    await post(c, '/api/v1/auth/login', { email, password });
  for (const f of (await get(admin, '/api/v1/monitoring')).findings) {
    if (
      f.source_key === 'SIMULASI_UJI' &&
      f.status === 'PUBLISHED' &&
      f.restriction
    )
      await post(admin, `/api/v1/monitoring/${f.id}/release`, {
        revision: f.revision,
        reason: 'SIMULASI UJI recovery of failed test cleanup',
      });
  }
  assert.equal(
    (await anon.request.get(base + '/api/v1/monitoring')).status(),
    401,
  );
  assert.equal(
    (
      await analyst.request.get(base + '/api/v1/monitoring/targets?q=6H')
    ).status(),
    403,
  );
  assert.equal(
    (
      await analyst.request.post(base + `/api/v1/monitoring/${id}/restrict`, {
        data: {},
      })
    ).status(),
    403,
  );
  const a = await analyst.newPage(),
    d = await admin.newPage(),
    p = await rider.newPage();
  for (const page of [a, d, p])
    page.on('pageerror', (e) => errors.push(e.message));
  stage = 'real sources';
  await a.goto(base + '/ops/network');
  await a
    .getByRole('heading', { name: 'Pantau gangguan', exact: true })
    .waitFor();
  const current = await get(analyst, '/api/v1/monitoring');
  const wait = Math.max(
    0,
    Date.parse(current.last_scan?.started_at ?? 0) + 31000 - Date.now(),
  );
  if (wait) await a.waitForTimeout(wait);
  let scanned;
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await analyst.request.post(
      base + '/api/v1/monitoring/scan',
      { data: {} },
    );
    if (response.ok()) {
      scanned = (await response.json()).data;
      break;
    }
    assert.equal(response.status(), 409, await response.text());
    await a.waitForTimeout(31000);
  }
  assert.ok(scanned, 'No completed source scan after concurrency retries');
  // Retain actual upstream health even when the strict availability gate fails.
  writeFileSync(
    dir + '/actual-source-scan.json',
    JSON.stringify(scanned, null, 2),
  );
  assert.ok(
    scanned.sources.some(
      (s) => s.key === 'PANTAU_BANJIR_JAKARTA' && s.status === 'CONNECTED',
    ),
    'Official public source connection',
  );
  assert.ok(
    scanned.sources.some(
      (s) => s.key === 'PETABENCANA' && s.status === 'CONNECTED',
    ),
  );
  writeFileSync(
    dir + '/actual-source-scan.json',
    JSON.stringify(scanned, null, 2),
  );
  await a.reload();
  await a
    .getByRole('heading', { name: 'Pantau gangguan', exact: true })
    .waitFor();
  const zoom = a.getByRole('button', { name: 'Perbesar peta', exact: true });
  assert.ok(await zoom.isVisible());
  await zoom.click();
  stage = 'plan baseline';
  const config = await get(rider, '/api/passenger/config');
  const input = {
    origin: { latitude: -6.174612, longitude: 106.8304 },
    destination: { latitude: -6.278404, longitude: 106.82972 },
    departure_at: '2026-10-02T08:00:00+07:00',
    network_snapshot_id: config.network_snapshot_id,
    preference: 'FEWEST_TRANSFERS',
  };
  const plans = await post(rider, '/api/passenger/journeys/plan', input);
  const selected = plans.find((r) =>
    r.segments.some((l) => l.route_short_name === '6H'),
  );
  assert.ok(selected);
  const activated = await rider.request.post(
    base + `/api/passenger/journeys/${selected.journey_id}/activate`,
    {
      data: { selected_journey: selected, activated_at: selected.start_at },
      headers: { 'idempotency-key': randomUUID() },
    },
  );
  assert.ok(activated.ok());
  const journey = (await activated.json()).data;
  stage = 'analyst review';
  const title = 'SIMULASI UJI pemeriksaan berjenjang #' + id.slice(0, 8);
  await a.getByRole('button').filter({ hasText: title }).click();
  await a
    .getByLabel('Hasil pemeriksaan', { exact: true })
    .fill('SIMULASI UJI: bukti dan lokasi diperiksa Analyst.');
  await a.screenshot({ path: dir + '/analyst-desktop.png' });
  const sent = a.waitForResponse((r) => r.url().endsWith('/' + id + '/submit'));
  await a
    .getByRole('button', { name: 'Lanjutkan ke admin', exact: true })
    .click();
  assert.ok((await sent).ok());
  assert.ok(
    !(await get(rider, '/api/passenger/monitoring-bulletins')).some(
      (f) => f.id === id,
    ),
  );
  await p.goto(base);
  stage = 'admin unified';
  await d.goto(base + '/ops/admin');
  await d
    .getByRole('heading', { name: 'Pusat verifikasi', exact: true })
    .waitFor();
  assert.equal(await d.locator('.maplibregl-map').count(), 0);
  const menu = d.getByRole('navigation', { name: 'Menu laporan admin' });
  assert.equal(await menu.getByRole('button').count(), 2);
  await menu
    .getByRole('button', { name: 'Laporan penumpang', exact: true })
    .click();
  await d.getByText('Cari laporan', { exact: true }).waitFor();
  assert.equal(await d.locator('.maplibregl-map').count(), 0);
  await menu
    .getByRole('button', { name: 'Laporan Analyst', exact: true })
    .click();
  await d.getByRole('button').filter({ hasText: title }).click();
  await d
    .getByLabel('Pesan untuk penumpang', { exact: true })
    .fill(
      'SIMULASI UJI: pembatasan sementara untuk pengujian, bukan gangguan nyata.',
    );
  await d.getByLabel('Layanan terdampak', { exact: true }).fill('6H');
  const targetButton = d
    .locator('.monitor-target-results button')
    .filter({ hasText: '6H' })
    .first();
  await targetButton.waitFor();
  await targetButton.click();
  await d
    .getByLabel('Bukti dampak layanan', { exact: true })
    .fill('PRIVATE-SIMULASI-UJI bukti layanan terhenti');
  await d
    .getByLabel('Waktu bukti layanan (WIB)', { exact: true })
    .fill(new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 16));
  await d.getByLabel('Berlaku (menit)', { exact: true }).fill('5');
  await d.getByRole('checkbox').check();
  await d.screenshot({ path: dir + '/admin-restriction.png' });
  const approval = d.waitForResponse((r) =>
    r.url().endsWith('/' + id + '/restrict'),
  );
  await d
    .getByRole('button', {
      name: 'Batasi layanan & beri tahu penumpang',
      exact: true,
    })
    .click();
  const approved = await approval;
  assert.equal(approved.status(), 201, await approved.text());
  restricted = true;
  const body = approved.request().postDataJSON();
  const replay = await post(admin, `/api/v1/monitoring/${id}/restrict`, body);
  assert.equal(replay.replay, true);
  assert.equal(
    (
      await admin.request.post(base + `/api/v1/monitoring/${id}/restrict`, {
        data: body,
        headers: { origin: 'https://evil.invalid' },
      })
    ).status(),
    403,
  );
  const notices = await get(rider, '/api/passenger/monitoring-bulletins');
  const notice = notices.find((f) => f.id === id);
  assert.ok(notice?.target_name?.includes('6H'));
  assert.ok(!JSON.stringify(notice).includes('PRIVATE-SIMULASI'));
  stage = 'routing and notification';
  const after = await post(rider, '/api/passenger/journeys/plan', input);
  assert.ok(
    after.length > 0 &&
      after.every((r) => r.segments.every((l) => l.route_short_name !== '6H')),
    'Route restriction did not affect actual OTP results',
  );
  const alerts = await get(
    rider,
    `/api/passenger/journeys/${journey.journey_id}/alerts`,
  );
  assert.ok(
    alerts.some(
      (x) =>
        x.alert_type === 'BLOCKING' &&
        x.resolved_at === null &&
        x.evidence_type === 'OBSERVED' &&
        x.source_id === id &&
        Date.parse(x.expires_at) > Date.now(),
    ),
    'No affected active journey alert',
  );
  await p.getByText(/Layanan terganggu · 6H/).waitFor({ timeout: 30000 });
  await p.screenshot({ path: dir + '/passenger-notification.png' });
  stage = 'responsive';
  for (const width of [390, 768, 1440])
    for (const page of [a, d]) {
      await page.setViewportSize({ width, height: 960 });
      await page.waitForTimeout(200);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        `overflow ${width}`,
      );
    }
  await d.setViewportSize({ width: 390, height: 844 });
  await d.waitForTimeout(300);
  await d.screenshot({ path: dir + '/admin-mobile.png' });
  stage = 'release';
  await d.getByRole('button', { name: 'Diterbitkan', exact: true }).click();
  await d.getByRole('button').filter({ hasText: title }).click();
  await d
    .getByLabel('Pesan untuk penumpang', { exact: true })
    .fill('SIMULASI UJI selesai; pembatasan dicabut.');
  const release = d.waitForResponse((r) =>
    r.url().endsWith('/' + id + '/release'),
  );
  await d
    .getByRole('button', { name: 'Cabut pembatasan', exact: true })
    .click();
  assert.equal((await release).status(), 201);
  restricted = false;
  const restored = await post(rider, '/api/passenger/journeys/plan', input);
  assert.ok(
    restored.some((r) => r.segments.some((l) => l.route_short_name === '6H')),
    'Route not restored',
  );
  await p
    .getByText(/Layanan terganggu · 6H/)
    .waitFor({ state: 'hidden', timeout: 30000 });
  stage = 'passenger report in unified admin';
  const binding = selected.segments
    .find((l) => l.route_short_name === '6H')
    .entity_bindings.find((b) => b.entity_type === 'ROUTE');
  const reported = await rider.request.post(
    base + '/api/passenger/passenger-reports',
    {
      headers: { 'idempotency-key': randomUUID() },
      data: {
        active_journey_id: journey.journey_id,
        category: 'SERVICE',
        observed_at: new Date().toISOString(),
        mobility_entity_id: binding.mobility_entity_id,
        entity_type: 'ROUTE',
        description: 'SIMULASI UJI unified passenger report review',
      },
    },
  );
  assert.equal(reported.status(), 201);
  const report = (await reported.json()).data;
  await d
    .getByRole('navigation', { name: 'Menu laporan admin' })
    .getByRole('button', { name: 'Laporan penumpang', exact: true })
    .click();
  await d.getByRole('button', { name: new RegExp(report.report_id) }).click();
  await d
    .getByLabel('Alasan publik (hindari data pribadi)', { exact: true })
    .fill('SIMULASI UJI passenger service restriction');
  await d
    .getByLabel('Referensi bukti lapangan', { exact: true })
    .fill('PRIVATE SIMULASI UJI passenger evidence');
  await d
    .getByLabel('Waktu observasi (WIB)', { exact: true })
    .fill(new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 16));
  await d.getByLabel('Masa berlaku (menit)', { exact: true }).fill('5');
  const pr = d.waitForResponse((r) =>
    r.url().endsWith('/' + report.report_id + '/restrict'),
  );
  await d
    .getByRole('button', { name: 'Tetapkan pembatasan sementara', exact: true })
    .click();
  assert.equal((await pr).status(), 201);
  assert.ok(
    (await post(rider, '/api/passenger/journeys/plan', input)).every((r) =>
      r.segments.every((l) => l.route_short_name !== '6H'),
    ),
  );
  await d.getByRole('button', { name: new RegExp(report.report_id) }).click();
  await d
    .getByLabel('Alasan publik (hindari data pribadi)', { exact: true })
    .fill('SIMULASI UJI passenger restriction cleanup');
  const pc = d.waitForResponse((r) =>
    r.url().endsWith('/' + report.report_id + '/close'),
  );
  await d
    .getByRole('button', { name: 'Cabut pembatasan', exact: true })
    .click();
  assert.equal((await pc).status(), 201);
  assert.ok(
    (await post(rider, '/api/passenger/journeys/plan', input)).some((r) =>
      r.segments.some((l) => l.route_short_name === '6H'),
    ),
  );
  for (const width of [390, 768, 1440]) {
    await d.setViewportSize({ width, height: 960 });
    await d.waitForTimeout(200);
    assert.ok(
      await d.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      `passenger report tab overflow ${width}`,
    );
  }
  await d.setViewportSize({ width: 390, height: 844 });
  await d.waitForTimeout(200);
  await d.screenshot({ path: dir + '/admin-passenger-reports-mobile.png' });
  stage = 'aliases';
  for (const path of [
    '/admin',
    '/admin/reports',
    '/admin/resports',
    '/ops/admin/reports',
    '/ops/admin/resports',
  ]) {
    await d.goto(base + path);
    await d
      .getByRole('heading', { name: 'Pusat verifikasi', exact: true })
      .waitFor();
    assert.ok(d.url().includes('/ops/admin'));
    assert.equal(await d.locator('.maplibregl-map').count(), 0);
  }
  stage = 'offline bulletin expiry';
  const offlinePage = await rider.newPage();
  let first = true;
  await offlinePage.route(
    '**/api/passenger/monitoring-bulletins',
    async (route) => {
      if (!first) return route.abort();
      first = false;
      await route.fulfill({
        json: {
          data: [
            {
              id: 'SIMULASI-UJI-OFFLINE',
              title: 'SIMULASI UJI expiry offline',
              public_message: 'SIMULASI UJI browser-only outage fixture',
              location_name: 'SIMULASI UJI',
              source_key: 'SIMULASI_UJI',
              source_url: 'https://example.test',
              observed_at: new Date().toISOString(),
              published_until: new Date(Date.now() + 3000).toISOString(),
            },
          ],
        },
      });
    },
  );
  await offlinePage.goto(base);
  await offlinePage
    .locator('.public-bulletins > div')
    .getByText('SIMULASI UJI expiry offline', { exact: true })
    .waitFor();
  await offlinePage
    .locator('.public-bulletins > div')
    .getByText('SIMULASI UJI expiry offline', { exact: true })
    .waitFor({ state: 'hidden', timeout: 25000 });
  await offlinePage
    .getByText('Informasi jalan belum dapat diperbarui', { exact: true })
    .waitFor();
  await offlinePage.close();
  if (process.argv.includes('--expiry')) {
    stage = 'natural expiry';
    const expiryId = randomUUID();
    execFileSync(process.execPath, [
      'scripts/acceptance/seed-monitoring-browser-fixture.mjs',
      runtime,
      expiryId,
    ]);
    await post(analyst, `/api/v1/monitoring/${expiryId}/submit`, {
      revision: 1,
      reason: 'SIMULASI UJI natural expiry',
    });
    const target = (await get(admin, '/api/v1/monitoring/targets?q=6H')).find(
      (t) => t.name.startsWith('6H'),
    );
    await post(admin, `/api/v1/monitoring/${expiryId}/restrict`, {
      revision: 2,
      reason: 'SIMULASI UJI natural expiry',
      entity_id: target.id,
      evidence_reference: 'SIMULASI UJI expiry evidence',
      observed_at: new Date().toISOString(),
      valid_for_minutes: 5,
      confirmed: true,
    });
    const row = (await get(admin, '/api/v1/monitoring')).findings.find(
      (f) => f.id === expiryId,
    );
    const stopAt = Date.parse(row.published_until) + 2000;
    const rc = await playwrightRequest.newContext({
      ignoreHTTPSErrors: true,
      extraHTTPHeaders: { origin: base },
      storageState: await rider.storageState(),
    });
    const ac = await playwrightRequest.newContext({
      ignoreHTTPSErrors: true,
      extraHTTPHeaders: { origin: base },
      storageState: await admin.storageState(),
    });
    await browser.close();
    try {
      assert.ok(
        (await post(rc, '/api/passenger/journeys/plan', input)).every((r) =>
          r.segments.every((l) => l.route_short_name !== '6H'),
        ),
      );
      console.log(
        JSON.stringify({
          stage,
          started_at: new Date().toISOString(),
          expires_at: row.published_until,
          clock: 'real wall time, no fast-forward',
        }),
      );
      while (Date.now() < stopAt)
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(10000, stopAt - Date.now())),
        );
      assert.ok(
        !(await get(rc, '/api/passenger/monitoring-bulletins')).some(
          (f) => f.id === expiryId,
        ),
      );
      assert.ok(
        (await post(rc, '/api/passenger/journeys/plan', input)).some((r) =>
          r.segments.some((l) => l.route_short_name === '6H'),
        ),
      );
      await post(ac, `/api/v1/monitoring/${expiryId}/release`, {
        revision: 3,
        reason: 'SIMULASI UJI expiry cleanup',
      });
      console.log(
        JSON.stringify({
          naturalExpiry: 'PASS',
          finished_at: new Date().toISOString(),
          routeRestored: true,
          bulletinHidden: true,
        }),
      );
    } finally {
      await rc.dispose();
      await ac.dispose();
    }
  }
  assert.deepEqual(errors, []);
  const summary = {
    status: 'PASS',
    sourceScan: scanned.sources,
    analystAdminPassenger: true,
    canonicalRestriction: true,
    activeJourneyAlert: true,
    otpExcludesRestricted6H: true,
    revokeRestores6H: true,
    unapprovedHidden: true,
    privateEvidenceHidden: true,
    idempotent: true,
    adminMenus: 2,
    adminMap: false,
    aliases: true,
    widths: [390, 768, 1440],
    errors,
    evidence:
      'SIMULASI UJI restrictions in owned scratch; actual source scan and historical OTP schedules are separate',
  };
  writeFileSync(
    dir + '/browser-acceptance.json',
    JSON.stringify(summary, null, 2),
  );
  console.log(JSON.stringify(summary));
} catch (error) {
  console.error(
    JSON.stringify({
      status: 'FAIL',
      stage,
      message: error.message,
      stack: error.stack,
    }),
  );
  process.exitCode = 1;
} finally {
  if (restricted) {
    const f = await finding();
    if (f)
      await post(admin, `/api/v1/monitoring/${id}/release`, {
        revision: f.revision,
        reason: 'SIMULASI UJI cleanup',
      });
  }
  await browser.close();
}
