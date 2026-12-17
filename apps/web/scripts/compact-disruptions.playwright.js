async function compactDisruptions(page) {
  const origin = 'https://127.0.0.1:3302';
  const browser = page.context().browser();
  const passenger = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
  });
  const admin = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1280, height: 900 },
  });
  let reportId;
  let restricted = false;
  const headers = { origin };
  const reportTitle = 'SIMULASI UJI 6H ' + Date.now();
  try {
    const p = await passenger.newPage();
    const pageErrors = [];
    p.on('pageerror', (error) => pageErrors.push(error.message));
    const a = await admin.newPage();
    await p.goto(origin);
    if (await p.locator('.optional-copilot, .ranking-note').count())
      throw new Error('Removed explanation UI still rendered');
    await p.getByRole('button', { name: /Muat contoh perjalanan/ }).click();
    await p
      .getByRole('region', { name: 'Pilihan perjalanan' })
      .getByRole('button')
      .filter({ hasText: 'TransJakarta 6H' })
      .click({ timeout: 120000 });
    await p
      .getByRole('button', { name: 'Mulai Perjalanan', exact: true })
      .click();
    const firstProgress = p.waitForResponse(
      (r) =>
        /\/journeys\/[^/]+\/progress$/.test(r.url()) &&
        r.request().method() === 'PATCH',
    );
    await p
      .getByRole('button', { name: 'Lanjutkan Perjalanan', exact: true })
      .click();
    const recorded = await firstProgress;
    if (!recorded.ok()) throw new Error('Progress HTTP ' + recorded.status());
    const initial = (await recorded.json()).data;
    await p
      .getByRole('button', { name: 'Saya Sudah Naik', exact: true })
      .waitFor();
    await p.getByRole('button', { name: 'Jeda panduan' }).click();
    await p.getByRole('button', { name: 'Lanjutkan panduan' }).click();
    await p.screenshot({
      path: '.release-evidence/atlas-journey-mobile.png',
    });
    await p.getByRole('button', { name: 'Ada masalah', exact: true }).click();
    await p.locator('#report-target').selectOption({ label: '6H · Trayek' });
    await p.getByLabel('Keterangan', { exact: true }).fill(reportTitle);
    const sent = p.waitForResponse(
      (r) =>
        r.url().endsWith('/passenger-reports') &&
        r.request().method() === 'POST',
    );
    await p.getByRole('button', { name: 'Kirim laporan' }).click();
    const report = (await (await sent).json()).data;
    reportId = report.report_id;
    if (report.verification_status !== 'REPORTED_UNVERIFIED')
      throw new Error('Laporan harus menunggu verifikasi.');
    await p
      .getByText(/Laporan (terkirim|tersimpan)\./)
      .first()
      .waitFor();
    if ((await p.locator('.report-composer').getAttribute('open')) !== null)
      throw new Error('Composer must close after successful submit');
    await p.screenshot({ path: '.release-evidence/compact-report-mobile.png' });
    await p.locator('.report-composer > summary').focus();
    await p.keyboard.press('Enter');
    if (!(await p.locator('#report-target').isVisible()))
      throw new Error('Keyboard must reopen report form');
    await p.keyboard.press('Enter');
    if (await p.locator('#report-target').isVisible())
      throw new Error('Keyboard must collapse report form');
    await p.getByRole('button', { name: 'Gangguan', exact: true }).click();
    const unverifiedAlerts = await passenger.request.get(
      origin + '/api/passenger/journeys/' + initial.journey_id + '/alerts',
    );
    if (!unverifiedAlerts.ok())
      throw new Error('Could not verify unverified-report impact');
    if (unverifiedAlerts.ok()) {
      const payload = await unverifiedAlerts.json();
      if (
        Array.isArray(payload.data) &&
        payload.data.some((item) => item.operational_state === 'UNAVAILABLE')
      )
        throw new Error('Unverified report restricted the journey');
    }
    await a.goto(origin + '/ops/login');
    await a.getByLabel('Email').fill('admin.sample@local.test');
    await a
      .getByLabel('Kata sandi', { exact: true })
      .fill('SAMPLE-Admin-123456');
    await a.getByRole('button', { name: 'Masuk', exact: true }).click();
    await a.waitForURL('**/ops/admin/reports');
    await a.getByText(reportTitle, { exact: true }).waitFor();
    await a.screenshot({
      path: '.release-evidence/atlas-admin-reports.png',
    });
    const restrictUrl =
      origin + '/api/v1/admin/passenger-reports/' + reportId + '/restrict';
    const searchReports = a.getByLabel('Cari laporan', { exact: true });
    await searchReports.fill(reportTitle);
    const inboxRow = a
      .locator('.admin-report-list > li')
      .filter({ hasText: reportTitle });
    await inboxRow.getByRole('button').click();
    await a
      .getByRole('region', { name: 'Pemeriksaan laporan terpilih' })
      .waitFor();
    await a.screenshot({ path: '.release-evidence/atlas-admin-review.png' });
    await a
      .getByRole('button', { name: 'Tutup pemeriksaan', exact: true })
      .click();
    await searchReports.fill('SIMULASI UJI tidak ada hasil 999999999999');
    await a.getByText('Tidak ada laporan pada filter ini.').waitFor();
    await searchReports.clear();

    const evidence = {
      operational_state: 'UNAVAILABLE',
      incident_type: 'SERVICE_SUSPENSION',
      evidence_reference: 'SIMULASI UJI Playwright',
      observed_at: new Date().toISOString(),
      valid_for_minutes: 5,
      reason: 'SIMULASI UJI, bukan gangguan nyata',
    };
    for (const invalid of [
      { valid_for_minutes: 4 },
      { valid_for_minutes: 61 },
      { observed_at: new Date(Date.now() - 31 * 60_000).toISOString() },
    ]) {
      const denied = await admin.request.post(restrictUrl, {
        headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
        data: { ...evidence, ...invalid },
      });
      if (denied.status() !== 400 && denied.status() !== 422)
        throw new Error(
          'Expected proof or duration rejection, got ' + denied.status(),
        );
    }
    const restrict = await admin.request.post(restrictUrl, {
      headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
      data: evidence,
    });
    if (!restrict.ok())
      throw new Error('Restriction HTTP ' + restrict.status());
    restricted = true;
    await p.reload();
    await p.getByRole('button', { name: 'Gangguan', exact: true }).click();
    await p.getByText(/Berlaku sampai .* WIB/).waitFor();
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.locator('.journey-detail').evaluate((el) => (el.scrollTop = 0));
    await p.screenshot({ path: '.release-evidence/compact-alert-desktop.png' });
    const proposalUrl = '**/api/passenger/recoveries';
    await p.route(proposalUrl, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      if (!response.ok() || !body.data)
        throw new Error('Recovery fixture seed failed');
      body.data = {
        ...body.data,
        status: 'NO_PATH',
        proposed_journey: null,
        baseline_journey: null,
        rejoin_status: 'NO_PATH',
      };
      await route.fulfill({ response, json: body });
    });
    await p
      .getByRole('button', { name: 'Cari rute pengganti', exact: true })
      .click();
    await p
      .getByText(
        'Rute pengganti belum ditemukan. Coba lagi atau pilih kendaraan lain.',
        { exact: true },
      )
      .waitFor({ timeout: 120000 });
    if (
      await p
        .getByRole('button', {
          name: 'Gunakan rute pengganti ini',
          exact: true,
        })
        .isVisible()
    )
      throw new Error('No-path fixture must not offer acceptance');
    if (await p.getByText('FULL REPLAN', { exact: true }).isVisible())
      throw new Error('Research comparison leaked into default view');
    await p
      .locator('[aria-labelledby="recovery-heading"]')
      .scrollIntoViewIfNeeded();
    await p.screenshot({
      path: '.release-evidence/compact-no-path-desktop.png',
    });
    await p.locator('.handoff-options > summary').click();
    await p.locator('.handoff-copy-details > summary').click();
    await passenger.grantPermissions(['clipboard-read', 'clipboard-write']);
    await p.getByRole('button', { name: 'Salin tujuan', exact: true }).click();
    const copied = await p.evaluate(() => navigator.clipboard.readText());
    if (!copied.includes('Tujuan Transum-In:'))
      throw new Error('Destination copy failed');
    for (const link of await p
      .locator('.external-handoff-link:visible')
      .all()) {
      const box = await link.boundingBox();
      if (!box || box.height > 48 || box.width > 96)
        throw new Error('Provider button oversized');
    }
    await p.screenshot({
      path: '.release-evidence/compact-handoff-desktop.png',
    });
    await p.setViewportSize({ width: 390, height: 844 });
    await p
      .locator('[aria-labelledby="recovery-heading"]')
      .scrollIntoViewIfNeeded();
    await p.screenshot({
      path: '.release-evidence/compact-no-path-mobile.png',
    });
    for (const width of [320, 390, 768, 1280, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      if (
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      )
        throw new Error('Horizontal overflow at ' + width);
    }
    await p.unroute(proposalUrl);
    await p.setViewportSize({ width: 390, height: 844 });
    await p
      .getByRole('button', { name: 'Cari alternatif terbaru', exact: true })
      .click();
    const accept = p.getByRole('button', {
      name: 'Gunakan rute pengganti ini',
      exact: true,
    });
    await accept.waitFor({ timeout: 120000 });
    await p
      .locator('[aria-labelledby="recovery-heading"]')
      .scrollIntoViewIfNeeded();
    await p.screenshot({
      path: '.release-evidence/compact-recovery-mobile.png',
    });
    await accept.click();
    await p
      .getByText(/Rute pengganti diterima/)
      .last()
      .waitFor();
    await p.reload();
    await p.getByRole('heading', { name: 'Perjalanan aktif Anda' }).waitFor();
    const afterResponse = await passenger.request.get(
      origin + '/api/passenger/journeys/' + initial.journey_id,
    );
    if (!afterResponse.ok())
      throw new Error('Reload could not read accepted journey');
    const after = (await afterResponse.json()).data;
    if (
      after.progress.completed_segment_count !== 1 ||
      JSON.stringify(after.segments[0]) !== JSON.stringify(initial.segments[0])
    )
      throw new Error('Accepted journey did not preserve completed segment');
    const routeNames = after.segments.map(
      (leg) => leg.route_short_name ?? leg.mode,
    );
    const action = p.getByRole('button', {
      name: /^(Lanjutkan Perjalanan|Saya Sudah Naik|Saya Sudah Turun|Selesaikan Perjalanan)$/,
    });
    for (let i = 0; i < 20; i++) {
      const changed = p.waitForResponse(
        (r) =>
          /\/journeys\/[^/]+\/(?:progress|(?:boarding|alighting)\/\d+)$/.test(
            r.url(),
          ) && ['POST', 'PATCH'].includes(r.request().method()),
      );
      await action.click();
      const response = await changed;
      if (!response.ok())
        throw new Error('Completion HTTP ' + response.status());
      const { data } = await response.json();
      if (data.status === 'COMPLETED') {
        await p.reload();
        await p
          .getByText('Selesaikan Perjalanan — perjalanan ini sudah selesai.', {
            exact: true,
          })
          .waitFor();
        await p.screenshot({
          path: '.release-evidence/atlas-recovery-completed.png',
        });
        if (pageErrors.length)
          throw new Error('Browser errors: ' + pageErrors.join('; '));
        return {
          compactReport: 'PASS',
          noPathUIFixture: 'PASS (SIMULASI UJI response override)',
          providerSizingAndCopy: 'PASS',
          overflowWidths: [320, 390, 768, 1280, 1440],
          passengerReport: 'PASS',
          adminList: 'PASS',
          recovery: 'PASS',
          completed: data.progress.completed_segment_count,
          total: data.segments.length,
          routeNames,
        };
      }
      await action.waitFor();
    }
    throw new Error('Replacement journey did not complete');
  } finally {
    try {
      if (restricted && reportId) {
        const closed = await admin.request.post(
          origin + '/api/v1/admin/passenger-reports/' + reportId + '/close',
          {
            headers: { ...headers, 'idempotency-key': crypto.randomUUID() },
            data: { decision: 'RESOLVED', reason: 'SIMULASI UJI selesai.' },
          },
        );
        if (!closed.ok()) throw new Error('Cleanup HTTP ' + closed.status());
        const reports = await admin.request.get(
          origin + '/api/v1/admin/passenger-reports',
        );
        const { data } = await reports.json();
        const row = data?.find((item) => item.report_id === reportId);
        if (!row || row.restriction_active)
          throw new Error('Restriction still active after cleanup');
      }
    } finally {
      await passenger.close();
      await admin.close();
    }
  }
}
