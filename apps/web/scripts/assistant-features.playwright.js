async function assistantFeatures(page) {
  const origin = 'https://127.0.0.1:3302';
  const browser = page.context().browser();
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
  });
  const outsider = await browser.newContext({ ignoreHTTPSErrors: true });
  const hybridContext = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  let stage = 'initial';
  let debugPage;
  try {
    const p = await context.newPage();
    debugPage = p;
    p.on('pageerror', (error) => errors.push(error.message));
    await p.goto(origin);
    await p
      .getByRole('button', { name: 'Muat contoh perjalanan', exact: true })
      .click();
    await p
      .locator('button[data-journey-id]')
      .first()
      .waitFor({ timeout: 120000 });
    if (
      await p
        .getByRole('button', { name: 'Transum + ojol', exact: true })
        .count()
    )
      throw new Error('Mixed entry outside FASTEST');
    const fastestPlan = p.waitForResponse(
      (r) =>
        r.url().endsWith('/journeys/plan') && r.request().method() === 'POST',
    );
    await p.getByRole('button', { name: 'Tercepat', exact: true }).click();
    if (!(await fastestPlan).ok()) throw new Error('FASTEST search failed');
    const discoveryResponse = p.waitForResponse(
      (r) => r.url().endsWith('/journeys/mixed-options'),
      { timeout: 125000 },
    );
    await p
      .getByRole('button', { name: 'Transum + ojol', exact: true })
      .click();
    const discoveryResult = await discoveryResponse;
    if (!discoveryResult.ok())
      throw new Error('Mixed discovery HTTP ' + discoveryResult.status());
    const discovered = (await discoveryResult.json()).data;
    if (
      discovered.candidates.some(
        (c) =>
          !Object.hasOwn(c.pickup, 'otp_stop_id') ||
          Object.hasOwn(c.pickup, 'otpStopId'),
      )
    )
      throw new Error('Mixed endpoint violates wire contract');
    if (
      discovered.maximum_candidates !== 3 ||
      discovered.candidates.length > 3 ||
      discovered.evaluated_stop_count > 32
    )
      throw new Error('Unbounded discovery');
    if (
      !discovered.candidates.some(
        (c) =>
          c.road_duration_seconds > 0 &&
          c.graph_sha256 &&
          c.evidence_type === 'ESTIMATED',
      )
    )
      throw new Error('No real CAR model');
    const hybrids = p.locator('#planner-hybrid-options');
    const cardId = discovered.candidates.find(
      (c) => c.estimated_duration_seconds !== null,
    ).transit_prefix.journey_id;
    const hybrid = hybrids.locator(`[data-mixed-journey="${cardId}"]`);
    await hybrid.waitFor();
    await hybrid.getByText('Ubah estimasi ojol', { exact: true }).click();
    await hybrid.getByLabel('Jemput + perjalanan (menit)').fill('1');
    if (!Number(await hybrid.getAttribute('data-duration-seconds')))
      throw new Error('Manual total missing');
    await hybrid.getByLabel('Jemput + perjalanan (menit)').fill('999');
    await hybrid.getByText('Masukkan 1–240 menit.').waitFor();
    if (
      !(await hybrid
        .getByRole('button', { name: 'Mulai kombinasi', exact: true })
        .isDisabled())
    )
      throw new Error('Invalid estimate permits activation');
    await p.screenshot({
      path: '.release-evidence/mixed-fastest-20261201/private-hybrid-mobile.png',
    });
    await p
      .getByRole('button', { name: 'Transum + ojol', exact: true })
      .click();
    const fullPlan = p.waitForResponse(
      (r) =>
        r.url().endsWith('/journeys/plan') && r.request().method() === 'POST',
    );
    await p
      .getByRole('button', { name: 'Sedikit pindah', exact: true })
      .click();
    if (!(await fullPlan).ok()) throw new Error('Transit search failed');
    await p
      .locator('button[data-journey-id]')
      .filter({ hasText: 'TransJakarta 6H' })
      .click({ timeout: 120000 });
    await p
      .getByRole('button', { name: 'Mulai Perjalanan', exact: true })
      .click();
    const progress = p.waitForResponse(
      (r) =>
        /\/journeys\/[^/]+\/progress$/.test(r.url()) &&
        r.request().method() === 'PATCH',
    );
    await p
      .getByRole('button', { name: 'Lanjutkan Perjalanan', exact: true })
      .click();
    const original = (await (await progress).json()).data;
    await p
      .getByRole('button', { name: 'Saya Sudah Naik', exact: true })
      .waitFor();
    await p.getByRole('button', { name: 'Ada masalah', exact: true }).click();
    await p.locator('#report-target').selectOption({ label: '6H · Trayek' });
    await p
      .getByLabel('Keterangan', { exact: true })
      .fill('SIMULASI UJI alternatif pribadi ' + Date.now());
    const sent = p.waitForResponse(
      (r) =>
        r.url().endsWith('/passenger-reports') &&
        r.request().method() === 'POST',
    );
    const privateResponse = p.waitForResponse((r) =>
      /\/passenger-reports\/[^/]+\/alternatives$/.test(r.url()),
    );
    await p.getByRole('button', { name: 'Kirim laporan', exact: true }).click();
    const report = (await (await sent).json()).data;
    if (report.verification_status !== 'REPORTED_UNVERIFIED')
      throw new Error('Expected unverified report');
    const response = await privateResponse;
    if (!response.ok())
      throw new Error('Private route HTTP ' + response.status());
    const personal = (await response.json()).data;
    for (const endpoint of [personal.anchor, personal.destination])
      if (
        !Object.hasOwn(endpoint, 'otp_stop_id') ||
        Object.hasOwn(endpoint, 'otpStopId')
      )
        throw new Error(
          'Personal endpoint DTO violates canonical wire contract',
        );
    if (personal.status !== 'AVAILABLE' || !personal.alternatives.length)
      throw new Error('No personal transit alternative from real routing');
    if (
      personal.alternatives.some((j) =>
        j.segments.some((leg) => leg.route_short_name === '6H'),
      )
    )
      throw new Error('Reported route leaked into personal alternative');
    const persistedReport = await context.request.get(
      origin + '/api/passenger/passenger-reports/' + report.report_id,
    );
    if (
      !persistedReport.ok() ||
      (await persistedReport.json()).data.verification_status !==
        'REPORTED_UNVERIFIED'
    )
      throw new Error('Personal routing changed report verification');
    const alerts = await context.request.get(
      origin + '/api/passenger/journeys/' + original.journey_id + '/alerts',
    );
    if (!alerts.ok()) throw new Error('Alerts unavailable');
    if (
      (await alerts.json()).data.some(
        (alert) => alert.operational_state === 'UNAVAILABLE',
      )
    )
      throw new Error('Unverified report closed shared service');
    const privateUrl =
      origin +
      '/api/passenger/passenger-reports/' +
      report.report_id +
      '/alternatives';
    const outsiderPlan = await outsider.request.post(
      origin + '/api/passenger/journeys/plan',
      {
        headers: { origin },
        data: {
          origin: original.origin,
          destination: original.destination,
          departure_at: original.start_at,
          network_snapshot_id: original.network_snapshot_id,
          preference: 'FASTEST',
        },
      },
    );
    if (!outsiderPlan.ok())
      throw new Error('Could not establish independent passenger session');
    const denied = await outsider.request.post(privateUrl, {
      headers: { origin },
    });
    if (denied.status() !== 404)
      throw new Error('Other owner read personal routes');
    const region = p.getByRole('region', {
      name: 'Alternatif pribadi',
      exact: true,
    });
    await region
      .getByRole('button', { name: 'Mulai perjalanan lanjutan', exact: true })
      .first()
      .waitFor();
    await region.scrollIntoViewIfNeeded();
    await p.screenshot({
      path: '.release-evidence/assistant-personal-mobile.png',
    });
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.screenshot({
      path: '.release-evidence/assistant-personal-desktop.png',
    });
    // UI-only NO_TRANSIT fixture; no shared incident or fake router result is persisted.
    const pattern = '**/api/passenger/passenger-reports/*/alternatives';
    await p.route(pattern, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.data = { ...body.data, status: 'NO_TRANSIT', alternatives: [] };
      await route.fulfill({ response, json: body });
    });
    await region
      .getByRole('button', {
        name: 'Cari alternatif pribadi lagi',
        exact: true,
      })
      .click();
    await region
      .getByText(/Rute angkutan umum pengganti belum ditemukan/)
      .waitFor();
    for (const name of ['Gojek', 'Grab', 'Bluebird'])
      await region
        .getByRole('link', { name: new RegExp('Lanjutkan dengan ' + name) })
        .waitFor();
    if (
      await region
        .getByRole('button', { name: 'Mulai perjalanan lanjutan', exact: true })
        .count()
    )
      throw new Error('No-transit fixture offered a transit activation');
    await p.screenshot({
      path: '.release-evidence/assistant-no-transit-fixture.png',
    });
    await p.unroute(pattern);
    await region
      .getByRole('button', {
        name: 'Cari alternatif pribadi lagi',
        exact: true,
      })
      .click();
    const start = region
      .getByRole('button', { name: 'Mulai perjalanan lanjutan', exact: true })
      .first();
    await start.waitFor({ timeout: 120000 });
    const activation = p.waitForResponse(
      (r) => /\/activate$/.test(r.url()) && r.request().method() === 'POST',
    );
    await start.click();
    const continued = (await (await activation).json()).data;
    if (!continued?.journey_id || continued.journey_id === original.journey_id)
      throw new Error('Expected distinct continuation journey');
    const history = await context.request.get(
      origin + '/api/passenger/journeys/' + original.journey_id,
    );
    const previous = (await history.json()).data;
    if (
      JSON.stringify(previous.progress) !== JSON.stringify(original.progress) ||
      JSON.stringify(previous.segments) !== JSON.stringify(original.segments)
    )
      throw new Error('Original history mutated');
    await p.reload();
    await p.getByRole('heading', { name: 'Perjalanan aktif Anda' }).waitFor();
    for (const width of [320, 390, 768, 1280, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      if (
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      ) {
        await p.screenshot({
          path: '.release-evidence/assistant-overflow-' + width + '.png',
        });
        const overflow = await p.evaluate(() =>
          [...document.querySelectorAll('body *')]
            .filter(
              (el) =>
                el.getBoundingClientRect().right > innerWidth + 1 &&
                el.getBoundingClientRect().width > 0,
            )
            .slice(0, 18)
            .map((el) => ({
              tag: el.tagName,
              class: el.className,
              width: el.getBoundingClientRect().width,
              right: el.getBoundingClientRect().right,
            })),
        );
        throw new Error(
          'Overflow at ' + width + ' ' + JSON.stringify(overflow),
        );
      }
    }
    stage = 'second hybrid context';
    const h = await hybridContext.newPage();
    debugPage = h;
    await h.goto(origin);
    await h
      .getByRole('button', { name: 'Muat contoh perjalanan', exact: true })
      .click();
    await h
      .locator('button[data-journey-id]')
      .first()
      .waitFor({ timeout: 120000 });
    const hFastest = h.waitForResponse(
      (r) =>
        r.url().endsWith('/journeys/plan') && r.request().method() === 'POST',
    );
    await h.getByRole('button', { name: 'Tercepat', exact: true }).click();
    if (!(await hFastest).ok()) throw new Error('Hybrid FASTEST failed');
    await h
      .getByRole('button', { name: 'Transum + ojol', exact: true })
      .click();
    stage = 'second hybrid candidates';
    const prefixStart = h
      .getByRole('button', { name: 'Mulai kombinasi', exact: true })
      .first();
    await prefixStart.waitFor({ timeout: 120000 });
    const prefixActivated = h.waitForResponse(
      (response) =>
        response.url().endsWith('/activate') &&
        response.request().method() === 'POST',
    );
    await prefixStart.click();
    const prefixJourney = (await (await prefixActivated).json()).data;
    await h.reload();
    await h
      .getByRole('region', { name: 'Lanjutan kendaraan daring', exact: true })
      .waitFor();
    const prefixAction = h.getByRole('button', {
      name: /^(Lanjutkan Perjalanan|Saya Sudah Naik|Saya Sudah Turun|Selesaikan Perjalanan)$/,
    });
    let prefixCompleted = false;
    for (let i = 0; i < 30; i++) {
      const update = h.waitForResponse(
        (response) =>
          /\/journeys\/[^/]+\/(?:progress|(?:boarding|alighting)\/\d+)$/.test(
            response.url(),
          ) && ['PATCH', 'POST'].includes(response.request().method()),
      );
      await prefixAction.click();
      const response = await update;
      if (!response.ok())
        throw new Error('Hybrid progression HTTP ' + response.status());
      const state = (await response.json()).data;
      if (state.status === 'COMPLETED') {
        prefixCompleted = true;
        break;
      }
      await prefixAction.waitFor();
    }
    if (!prefixCompleted)
      throw new Error('Hybrid transit prefix did not complete');
    const handoff = h.getByRole('region', {
      name: 'Lanjutan kendaraan daring',
      exact: true,
    });
    await handoff
      .getByRole('link', { name: /Lanjutkan dengan Gojek/ })
      .waitFor();
    await handoff.locator('.handoff-copy-details > summary').click();
    await hybridContext.grantPermissions(['clipboard-read', 'clipboard-write']);
    await handoff
      .getByRole('button', { name: 'Salin perjalanan', exact: true })
      .click();
    const tripCopy = await h.evaluate(() => navigator.clipboard.readText());
    if (
      !tripCopy.includes('Titik jemput pilihan:') ||
      !tripCopy.includes('Tujuan Transum-In:')
    )
      throw new Error('Hybrid handoff lost pickup/destination');
    await h.screenshot({
      path: '.release-evidence/assistant-hybrid-handoff-mobile.png',
    });
    if (!prefixJourney.journey_id)
      throw new Error('Missing hybrid prefix identity');
    if (errors.length) throw new Error(errors.join('; '));
    return {
      automaticPrivateRecovery: 'PASS real OTP/API without admin',
      reportedRouteExcluded: 'PASS',
      unverifiedDoesNotCloseSharedService: 'PASS',
      otherOwnerDenied: denied.status(),
      hybridManualComparison: 'PASS',
      roadEstimate: 'PASS real OTP CAR, ESTIMATED',
      independentlyRoutedPrefixes: discovered.candidates.length,
      noTransitProviderUI: 'PASS fixture only',
      continuationAndOriginalHistory: 'PASS',
      refresh: 'PASS',
      hybridExecutionAndHandoff:
        'PASS real OTP prefix, manual external booking',
    };
  } catch (error) {
    return {
      status: 'FAIL',
      stage,
      message: String(error),
      ui: await debugPage
        ?.locator('body')
        .innerText()
        .catch(() => 'unavailable'),
    };
  } finally {
    await context.close();
    await outsider.close();
    await hybridContext.close();
  }
}
