async function hybridDiscoveryUI(page) {
  const c = await page
    .context()
    .browser()
    .newContext({
      ignoreHTTPSErrors: true,
      permissions: ['clipboard-read', 'clipboard-write'],
      viewport: { width: 1440, height: 960 },
    });
  const p = await c.newPage();
  let releaseActivation = () => {};
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const expect = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const style = (name) => p.getByRole('button', { name, exact: true });
  const mixed = () => style('Transum + ojol');
  async function change(name) {
    const response = p.waitForResponse(
      (r) =>
        r.url().endsWith('/journeys/plan') && r.request().method() === 'POST',
      { timeout: 120000 },
    );
    await style(name).click();
    expect((await response).ok(), 'Preference search failed: ' + name);
    await p
      .locator('button[data-journey-id]')
      .first()
      .waitFor({ timeout: 120000 });
  }
  try {
    await p.goto('https://127.0.0.1:3302');
    await style('Muat contoh perjalanan').click();
    await p
      .locator('button[data-journey-id]')
      .first()
      .waitFor({ timeout: 120000 });
    for (const name of ['Seimbang', 'Sedikit jalan', 'Sedikit pindah']) {
      await change(name);
      expect((await mixed().count()) === 0, 'Mixed option leaked into ' + name);
      expect(
        (await p.locator('#planner-hybrid-options').count()) === 0,
        'Hidden mixed content mounted outside FASTEST',
      );
    }
    await change('Tercepat');
    const ready = p.waitForResponse(
      (r) => r.url().endsWith('/journeys/mixed-options'),
      { timeout: 125000 },
    );
    await mixed().focus();
    await p.keyboard.press('Enter');
    const response = await ready;
    expect(response.ok(), 'Mixed discovery HTTP ' + response.status());
    const data = (await response.json()).data;
    expect(
      response.request().postDataJSON().preference === 'FASTEST',
      'Mixed search is not FASTEST',
    );
    const panel = p.locator('#planner-hybrid-options');
    await panel.locator('.hybrid-option').first().waitFor({ timeout: 120000 });
    expect(
      data.candidates.length > 0,
      'No real candidates for historical acceptance fixture',
    );
    expect(
      data.evaluated_stop_count <= 32 && data.evaluated_stop_count > 0,
      'Work bound missing',
    );
    const computed = data.candidates.filter(
      (x) => x.estimated_duration_seconds !== null,
    );
    expect(computed.length > 0, 'Real CAR model unavailable');
    for (let i = 0; i < computed.length; i++) {
      const row = computed[i];
      const seconds =
        (Date.parse(row.transit_prefix.end_at) -
          Date.parse(data.departure_at)) /
          1000 +
        row.transfer_buffer_seconds +
        row.pickup_wait_assumption_seconds +
        row.road_duration_seconds;
      expect(
        seconds === row.estimated_duration_seconds,
        'API total omits a component',
      );
      expect(
        Date.parse(data.departure_at) + seconds * 1000 ===
          Date.parse(row.estimated_arrival_at),
        'Arrival/total mismatch',
      );
      expect(
        row.graph_sha256 && row.evidence_type === 'ESTIMATED',
        'Missing road evidence',
      );
      if (i)
        expect(
          computed[i - 1].estimated_duration_seconds <=
            row.estimated_duration_seconds,
          'Backend does not rank fastest total',
        );
      const card = panel.locator(
        `[data-mixed-journey="${row.transit_prefix.journey_id}"]`,
      );
      expect(
        Number(await card.getAttribute('data-duration-seconds')) === seconds,
        'UI total differs from API',
      );
      expect(
        await card.locator('.hybrid-total').isVisible(),
        'Duration hidden',
      );
    }
    expect(
      (await mixed().getAttribute('aria-expanded')) === 'true',
      'Disclosure not expanded',
    );
    expect(
      !(await p.locator('.plan-start-action').isVisible()),
      'Unrelated transit activation leaked into mixed panel',
    );
    expect(
      !(await panel
        .locator('.hybrid-calculation')
        .first()
        .getAttribute('open')),
      'Diagnostics expanded by default',
    );
    expect(
      await style('Seimbang').isVisible(),
      'Preferences hidden in mixed mode',
    );
    await p
      .locator('.map-loading')
      .waitFor({ state: 'hidden', timeout: 60000 });
    await p.screenshot({
      path: '.release-evidence/mixed-fastest-20261201/desktop.png',
    });
    const manualCard = panel.locator('.hybrid-option').last();
    const manualId = await manualCard.getAttribute('data-mixed-journey');
    await manualCard.getByText('Ubah estimasi ojol', { exact: true }).click();
    const input = panel
      .locator(`[data-mixed-journey="${manualId}"]`)
      .getByLabel('Jemput + perjalanan (menit)');
    await input.fill('1');
    let totals = await panel
      .locator('[data-duration-seconds]')
      .evaluateAll((nodes) =>
        nodes.map((n) => Number(n.dataset.durationSeconds)),
      );
    expect(
      totals.every((n, i) => !i || totals[i - 1] <= n),
      'Manual estimate did not rerank total durations',
    );
    await input.fill('0');
    const invalidCard = panel.locator(`[data-mixed-journey="${manualId}"]`);
    expect(
      await invalidCard
        .getByRole('button', { name: 'Mulai kombinasi', exact: true })
        .isDisabled(),
      'Invalid estimate permits start',
    );
    await input.fill('');
    for (const width of [320, 390, 768, 1280, 1440]) {
      await p.setViewportSize({ width, height: 960 });
      await p.waitForTimeout(350);
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        'Overflow at ' + width,
      );
      if (width === 390)
        await p.screenshot({
          path: '.release-evidence/mixed-fastest-20261201/mobile.png',
        });
    }
    // Use a real independently routed prefix and preserve the final destination.
    const initialChoice = panel
      .locator('.hybrid-option')
      .filter({
        has: p.getByRole('button', { name: 'Mulai kombinasi', exact: true }),
      })
      .first();
    const chosenId = await initialChoice.getAttribute('data-mixed-journey');
    const chosen = panel.locator(`[data-mixed-journey="${chosenId}"]`);
    const option = data.candidates.find(
      (x) => x.transit_prefix.journey_id === chosenId,
    );
    let activationHeld;
    const heldActivation = new Promise((resolve) => {
      activationHeld = resolve;
    });
    const activationGate = new Promise((resolve) => {
      releaseActivation = resolve;
    });
    await p.route(
      '**/api/passenger/journeys/*/activate',
      async (route) => {
        activationHeld();
        await activationGate;
        await route.continue();
      },
      { times: 1 },
    );
    const activated = p.waitForResponse(
      (r) => r.url().endsWith('/activate') && r.request().method() === 'POST',
      { timeout: 120000 },
    );
    await chosen
      .getByRole('button', { name: 'Mulai kombinasi', exact: true })
      .click();
    await heldActivation;
    expect(
      await chosen
        .getByRole('button', { name: 'Memulai…', exact: true })
        .isDisabled(),
      'Pending activation allows another start',
    );
    releaseActivation();
    const activation = await activated;
    expect(activation.ok(), 'Prefix activation failed');
    let active = (await activation.json()).data;
    await p.reload();
    await p
      .getByRole('heading', { name: 'Perjalanan aktif Anda', exact: true })
      .waitFor();
    const handoff = p.getByRole('region', {
      name: 'Lanjutan kendaraan daring',
      exact: true,
    });
    await handoff.waitFor();
    let complete = false;
    for (let i = 0; i < 40; i++) {
      const next = p.getByRole('button', {
        name: /^(Lanjutkan Perjalanan|Saya Sudah Naik|Saya Sudah Turun|Selesaikan Perjalanan)$/,
      });
      const update = p.waitForResponse(
        (r) =>
          /\/journeys\/[^/]+\/(?:progress|(?:boarding|alighting)\/\d+)$/.test(
            r.url(),
          ) && ['PATCH', 'POST'].includes(r.request().method()),
        { timeout: 30000 },
      );
      await next.click();
      const changed = await update;
      expect(changed.ok(), 'Prefix progress HTTP ' + changed.status());
      active = (await changed.json()).data;
      if (active.status === 'COMPLETED') {
        complete = true;
        break;
      }
    }
    expect(complete, 'Prefix did not complete');
    await handoff
      .getByRole('link', { name: /Lanjutkan dengan Gojek/ })
      .waitFor();
    await handoff.locator('.handoff-copy-details > summary').click();
    await handoff
      .getByRole('button', { name: 'Salin perjalanan', exact: true })
      .click();
    const copied = await p.evaluate(() => navigator.clipboard.readText());
    expect(
      copied.includes(option.pickup.name) &&
        copied.includes('Tujuan Transum-In:'),
      'Handoff lost stop/final destination',
    );
    expect(
      !copied.endsWith(option.pickup.name),
      'Pickup was mistaken for final destination',
    );
    await p.screenshot({
      path: '.release-evidence/mixed-fastest-20261201/handoff.png',
    });
    await style('Rencanakan').click();
    if (!(await style('Muat contoh perjalanan').isVisible()))
      await style('Ubah pencarian').click();
    await style('Muat contoh perjalanan').click();
    await p
      .locator('button[data-journey-id]')
      .first()
      .waitFor({ timeout: 120000 });
    await change('Tercepat');
    const pendingMixed = p.waitForRequest(
      (r) => r.url().endsWith('/journeys/mixed-options'),
      { timeout: 30000 },
    );
    await mixed().click();
    await pendingMixed;
    await change('Seimbang');
    expect(
      (await mixed().count()) === 0,
      'Mixed state leaked after preference change',
    );
    expect(
      (await p.locator('.hybrid-option').count()) === 0,
      'Stale mixed results remain',
    );
    expect(errors.length === 0, errors.join('; '));
    return {
      status: 'PASS',
      fastestOnly: true,
      candidates: data.candidates.length,
      evaluated: data.evaluated_stop_count,
      available: data.available_stop_count,
      completeSearch: data.search_complete,
      exactDurations: true,
      manualReranking: true,
      invalidEstimateBlocked: true,
      activationBusyState: true,
      widths: [320, 390, 768, 1280, 1440],
      prefixCompleted: active.progress.completed_segment_count,
      refreshAndHandoff: true,
      clipboard: true,
      staleMixedRemoved: true,
      pageErrors: errors,
    };
  } finally {
    releaseActivation();
    await c.close();
  }
}
