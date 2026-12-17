async function finishingOperator(page) {
  const origin = 'https://127.0.0.1:3302';
  const browser = page.context().browser();
  const operator = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1280, height: 900 },
  });
  const guest = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
  });
  const results = {};
  const stamp = Date.now();
  try {
    const p = await operator.newPage();
    await p.goto(origin + '/ops/login');
    await p.getByLabel('Email').fill('researcher.sample@local.test');
    await p
      .getByLabel('Kata sandi', { exact: true })
      .fill('SAMPLE-Researcher-123');
    await p.getByRole('button', { name: 'Masuk', exact: true }).click();
    await p.waitForURL('**/ops/network');
    const result = await operator.request.get(origin + '/api/passenger/config');
    const { data: config } = await result.json();
    const snapshot = config.network_snapshot_id;
    await p.goto(origin + '/ops/scenarios');
    if (!result.ok() || !snapshot)
      throw new Error('Default snapshot configuration unavailable');
    await p.getByLabel('Trayek', { exact: true }).waitFor();
    const guestPage = await guest.newPage();
    await guestPage.goto(origin);
    await guestPage
      .getByRole('heading', { name: /Rencanakan perjalanan/i })
      .waitFor();
    await guestPage.screenshot({
      path: '.release-evidence/redesign-planner-mobile.png',
    });
    await p.getByRole('link', { name: 'Simulasi dampak' }).click();
    const title = 'SIMULASI UJI 3E ' + stamp;
    await p.getByLabel('Nama skenario').fill(title);
    const route = p.getByLabel('Trayek', { exact: true });
    const option = route.locator('option').filter({ hasText: /^3E\s/ }).first();
    await option.waitFor({ state: 'attached' });
    await route.selectOption({
      index: await option.evaluate((node) => node.index),
    });
    const segment = p.getByLabel('Ruas terdampak').locator('option').filter({
      hasText: 'Simpang Jln. Malibu Raya → Sekolah Pah Tsung · Arah 2',
    });
    await segment.waitFor({ state: 'attached' });
    await p
      .getByLabel('Ruas terdampak')
      .selectOption(await segment.getAttribute('value'));
    await p
      .getByLabel('Alasan', { exact: true })
      .fill('SIMULASI UJI, tidak mewakili penutupan nyata');
    const create = p.waitForResponse(
      (response) =>
        response.url().endsWith('/api/v1/scenarios') &&
        response.request().method() === 'POST',
    );
    await p.getByRole('button', { name: 'Simpan skenario' }).click();
    const created = await create;
    if (!created.ok())
      throw new Error(
        'Scenario HTTP ' + created.status() + ' ' + (await created.text()),
      );
    const { data: scenario } = await created.json();
    await p.getByRole('link', { name: title }).click();
    await p
      .getByLabel('ID snapshot jaringan', { exact: true })
      .waitFor({ state: 'attached' });
    const bad = await operator.request.post(
      origin + '/api/v1/scenarios/' + scenario.scenario_id + '/runs',
      {
        headers: { origin, 'idempotency-key': 'uat-wrong-snapshot-' + stamp },
        data: {
          network_snapshot_id: '00000000-0000-4000-8000-000000000001',
          configuration: {},
        },
      },
    );
    if (bad.status() !== 422)
      throw new Error('Invalid snapshot returned ' + bad.status());
    const runIds = [];
    for (let i = 0; i < 2; i++) {
      const run = p.waitForResponse(
        (response) =>
          /\/scenarios\/[^/]+\/runs$/.test(response.url()) &&
          response.request().method() === 'POST',
      );
      await p.getByRole('button', { name: 'Jalankan simulasi' }).click();
      const response = await run;
      if (response.request().postDataJSON().network_snapshot_id !== snapshot)
        throw new Error('Run did not use the configured snapshot');
      if (!response.ok())
        throw new Error(
          'Run HTTP ' + response.status() + ' ' + (await response.text()),
        );
      const { data } = await response.json();
      if (data.status !== 'COMPLETED')
        throw new Error('Run status ' + data.status);
      runIds.push(data.simulation_run_id);
    }
    if (new Set(runIds).size !== 2)
      throw new Error('Expected two independent runs');
    await p.getByRole('link', { name: 'Hasil simulasi', exact: true }).click();
    const row = p.getByRole('article').filter({ hasText: title });
    await row.first().getByRole('checkbox').check();
    await row.nth(1).getByRole('checkbox').check();
    await p.getByRole('button', { name: 'Bandingkan dua simulasi' }).click();
    await p
      .getByRole('heading', { name: 'Perbandingan hasil simulasi' })
      .waitFor();
    await p.screenshot({
      path: '.release-evidence/redesign-simulation-comparison.png',
    });
    await row.first().getByRole('link', { name: 'Buka hasil' }).click();
    await p.waitForURL('**/ops/experiments?run=*');
    const impact = await operator.request.get(
      origin + '/api/v1/simulation-runs/' + runIds[0] + '/impact',
    );
    if (!impact.ok()) throw new Error('Impact HTTP ' + impact.status());
    results.scenario = 'PASS';
    results.wrongSnapshot = 'PASS';
    results.twoRunsAndComparison = 'PASS';
    return results;
  } finally {
    await operator.close();
    await guest.close();
  }
}
