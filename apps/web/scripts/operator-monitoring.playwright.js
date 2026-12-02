async function operatorMonitoring(page) {
  const base = 'https://127.0.0.1:3302',
    id = 'f0420e71-3c3c-4bbb-8c7a-483610c4ab13';
  const browser = page.context().browser();
  const analyst = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 960 },
    extraHTTPHeaders: { origin: base },
  });
  const admin = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 960 },
    extraHTTPHeaders: { origin: base },
  });
  const passenger = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
    extraHTTPHeaders: { origin: base },
  });
  const anon = await browser.newContext({ ignoreHTTPSErrors: true });
  const errors = [];
  let published = false;
  const check = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  const login = async (c, email, password) => {
    const r = await c.request.post(base + '/api/v1/auth/login', {
      data: { email, password },
    });
    check(r.ok(), 'Login ' + r.status());
  };
  const publicRows = async () => {
    const r = await passenger.request.get(
      base + '/api/passenger/monitoring-bulletins',
    );
    check(r.ok(), 'Bulletins ' + r.status());
    return (await r.json()).data;
  };
  let stage = 'login';
  try {
    await login(
      analyst,
      'researcher.sample@local.test',
      'SAMPLE-Researcher-123',
    );
    await login(admin, 'admin.sample@local.test', 'SAMPLE-Admin-123456');
    check(
      (await anon.request.get(base + '/api/v1/monitoring')).status() === 401,
      'Anonymous monitoring access',
    );
    check(
      (
        await admin.request.post(base + '/api/v1/monitoring/scan', { data: {} })
      ).status() === 403,
      'Admin is allowed analyst scan',
    );
    check(
      !(await publicRows()).some((r) => r.id === id),
      'Unreviewed finding is public',
    );
    const a = await analyst.newPage(),
      d = await admin.newPage(),
      p = await passenger.newPage();
    for (const x of [a, d, p]) x.on('pageerror', (e) => errors.push(e.message));
    await a.goto(base + '/ops/network');
    await a
      .getByRole('heading', { name: 'Pantau gangguan', exact: true })
      .waitFor();
    check(
      (await a.getByText('Simulasi dampak', { exact: true }).count()) === 0,
      'Research clutter in console',
    );
    const zoom = a.getByRole('button', { name: 'Perbesar peta', exact: true });
    check(await zoom.isVisible(), 'Zoom control is not labeled');
    check(
      await zoom
        .locator('.maplibregl-ctrl-icon')
        .evaluate(
          (el) =>
            getComputedStyle(el).backgroundImage !== 'none' &&
            el.getBoundingClientRect().width >= 24,
        ),
      'Zoom icon is hidden',
    );
    await zoom.click();
    check(
      await a.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight + 1,
      ),
      'Desktop workspace exceeds viewport',
    );
    stage = 'real scan';
    let scanStatus = 0,
      scanData;
    for (let i = 0; i < 3; i++) {
      const response = a.waitForResponse(
        (r) => r.url().endsWith('/monitoring/scan'),
        { timeout: 30000 },
      );
      await a
        .getByRole('button', { name: 'Jalankan analisis', exact: true })
        .waitFor({ timeout: 45000 });
      await a
        .getByRole('button', { name: 'Jalankan analisis', exact: true })
        .focus();
      await a.keyboard.press('Enter');
      const r = await response;
      scanStatus = r.status();
      if (r.ok()) {
        scanData = (await r.json()).data;
        break;
      }
      check(scanStatus === 409, 'Scan failed ' + scanStatus);
      await a.waitForTimeout(31000);
    }
    check(scanData, 'No completed scan');
    const scanned = await analyst.request.get(base + '/api/v1/monitoring');
    const latest = (await scanned.json()).data.last_scan;
    check(
      latest.id === scanData.id,
      'Scan response and persisted result differ',
    );
    // DB microsecond timestamps and application millisecond timestamps are
    // separate clock samples; allow 10 ms precision/skew, not a stale transaction time.
    check(
      Date.parse(latest.finished_at) + 10 >=
        Date.parse(
          scanData.sources.find((s) => s.key === 'PETABENCANA').received_at,
        ),
      'Scan finish precedes source receipt',
    );
    check(
      scanData.sources.some(
        (s) => s.key === 'PETABENCANA' && s.status === 'CONNECTED',
      ),
      'PetaBencana unavailable in actual scan',
    );
    check(
      scanData.sources.some(
        (s) => s.key === 'WAZE' && s.status === 'ACCESS_REQUIRED',
      ),
      'Waze misrepresented as connected',
    );
    await a
      .getByRole('button')
      .filter({ hasText: 'SIMULASI UJI pemeriksaan berjenjang' })
      .click();
    await a
      .getByLabel('Hasil pemeriksaan', { exact: true })
      .fill('SIMULASI UJI: analyst memeriksa bukti dan lokasi.');
    await a.screenshot({
      path: '.release-evidence/operator-monitoring-20261201/analyst-desktop.png',
    });
    const submitted = a.waitForResponse((r) =>
      r.url().endsWith('/' + id + '/submit'),
    );
    await a
      .getByRole('button', { name: 'Lanjutkan ke admin', exact: true })
      .click();
    check((await submitted).ok(), 'Submit failed');
    check(
      !(await publicRows()).some((r) => r.id === id),
      'Submitted finding bypasses admin',
    );
    const firstBulletins = p.waitForResponse((r) =>
      r.url().endsWith('/monitoring-bulletins'),
    );
    await p.goto(base);
    check(
      (await firstBulletins).ok(),
      'Initial passenger bulletin fetch failed',
    );
    check(
      (await p
        .getByText('1 informasi jalan dari admin', { exact: true })
        .count()) === 0,
      'Unapproved notification shown',
    );
    stage = 'admin publish';
    await d.goto(base + '/ops/admin');
    await d
      .getByRole('button')
      .filter({ hasText: 'SIMULASI UJI pemeriksaan berjenjang' })
      .click();
    await d
      .getByLabel('Pesan untuk penumpang', { exact: true })
      .fill(
        'SIMULASI UJI: Informasi jalan diperiksa dua petugas, bukan kejadian nyata.',
      );
    await d.getByLabel('Layanan terdampak', { exact: true }).fill('6H');
    await d
      .locator('.monitor-target-results button')
      .filter({ hasText: '6H' })
      .first()
      .click();
    await d
      .getByLabel('Bukti dampak layanan', { exact: true })
      .fill('SIMULASI UJI bukti layanan terhenti');
    await d
      .getByLabel('Waktu bukti layanan (WIB)', { exact: true })
      .fill(new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 16));
    await d.getByLabel('Berlaku (menit)', { exact: true }).fill('5');
    await d.getByRole('checkbox').check();
    await d.screenshot({
      path: '.release-evidence/operator-monitoring-20261201/admin-desktop.png',
    });
    const approval = d.waitForResponse((r) =>
      r.url().endsWith('/' + id + '/restrict'),
    );
    await d
      .getByRole('button', {
        name: 'Batasi layanan & beri tahu penumpang',
        exact: true,
      })
      .click();
    check((await approval).ok(), 'Admin publish failed');
    published = true;
    const publicRow = (await publicRows()).find((r) => r.id === id);
    check(
      publicRow && publicRow.public_message.includes('SIMULASI UJI'),
      'Published bulletin missing',
    );
    check(
      !Object.hasOwn(publicRow, 'evidence') &&
        !Object.hasOwn(publicRow, 'analyst_user_id'),
      'Private fields leaked',
    );
    await p
      .getByText('1 informasi jalan dari admin', { exact: true })
      .waitFor({ timeout: 30000 });
    await p.getByText('1 informasi jalan dari admin', { exact: true }).click();
    await p.screenshot({
      path: '.release-evidence/operator-monitoring-20261201/passenger-bulletin.png',
    });
    stage = 'responsive';
    for (const width of [390, 768, 1440]) {
      await a.setViewportSize({ width, height: 900 });
      check(
        await a.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        'Overflow ' + width,
      );
    }
    await a.setViewportSize({ width: 390, height: 844 });
    await a.screenshot({
      path: '.release-evidence/operator-monitoring-20261201/analyst-mobile.png',
    });
    stage = 'revoke';
    await d.getByRole('button', { name: 'Diterbitkan', exact: true }).click();
    await d
      .getByRole('button')
      .filter({ hasText: 'SIMULASI UJI pemeriksaan berjenjang' })
      .click();
    await d
      .getByLabel('Pesan untuk penumpang', { exact: true })
      .fill('SIMULASI UJI selesai, informasi dicabut.');
    const revoke = d.waitForResponse((r) =>
      r.url().endsWith('/' + id + '/release'),
    );
    await d
      .getByRole('button', { name: 'Cabut pembatasan', exact: true })
      .click();
    check((await revoke).ok(), 'Revoke failed');
    published = false;
    check(
      !(await publicRows()).some((r) => r.id === id),
      'Revoked remains public',
    );
    await p
      .getByText('1 informasi jalan dari admin', { exact: true })
      .waitFor({ state: 'hidden', timeout: 30000 });
    check(
      (await p
        .getByText('1 informasi jalan dari admin', { exact: true })
        .count()) === 0,
      'Revoked UI remains',
    );
    check(errors.length === 0, errors.join('; '));
    return {
      status: 'PASS',
      sourceScan: 'real PetaBencana',
      sourceResults: scanData.sources,
      rolesSeparated: true,
      anonymousDenied: true,
      analystToAdmin: true,
      unapprovedHidden: true,
      publishedToPassenger: true,
      automaticPassengerUpdates: true,
      revokedWithoutRefresh: true,
      revoked: true,
      widths: [390, 768, 1440],
      keyboard: true,
      pageErrors: errors,
      evidence:
        'SIMULASI UJI workflow fixture in owned scratch; actual source scan is separate',
    };
  } catch (error) {
    return { status: 'FAIL', stage, message: String(error) };
  } finally {
    if (published) {
      const r = await admin.request.get(base + '/api/v1/monitoring');
      if (r.ok()) {
        const row = (await r.json()).data.findings.find((f) => f.id === id);
        if (row)
          await admin.request.post(
            base + '/api/v1/monitoring/' + id + '/release',
            {
              data: { revision: row.revision, reason: 'SIMULASI UJI cleanup' },
            },
          );
      }
    }
    await analyst.close();
    await admin.close();
    await passenger.close();
    await anon.close();
  }
}
