async function checkDisruptionWorkbench(page) {
  const origin = 'https://127.0.0.1:3302';
  const browser = page.context().browser();
  const operator = await browser.newContext({
    ignoreHTTPSErrors: true,
    permissions: ['clipboard-read', 'clipboard-write'],
    viewport: { width: 1440, height: 900 },
  });
  const admin = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
  });
  const passenger = await browser.newContext({ ignoreHTTPSErrors: true });
  const login = async (tab, email, password) => {
    await tab.goto(origin + '/ops/login');
    await tab.getByLabel('Email').fill(email);
    await tab.getByLabel('Kata sandi', { exact: true }).fill(password);
    await tab
      .getByRole('button', { name: 'Tampilkan kata sandi', exact: true })
      .click();
    if (
      (await tab
        .getByLabel('Kata sandi', { exact: true })
        .getAttribute('type')) !== 'text'
    ) {
      throw new Error('Password visibility toggle failed');
    }
    await tab
      .getByRole('button', { name: 'Sembunyikan kata sandi', exact: true })
      .click();
    await tab.screenshot({ path: '.release-evidence/playful-login.png' });
    await tab.getByRole('button', { name: 'Masuk', exact: true }).click();
  };
  const selectRoute = async (select, code) => {
    const option = select
      .locator('option')
      .filter({
        hasText: new RegExp('^' + code + '(?:\\s|$)'),
      })
      .first();
    await option.waitFor({ state: 'attached' });
    await select.selectOption(await option.getAttribute('value'));
  };
  const capture = (tab, name) =>
    tab.screenshot({ path: '.release-evidence/disruption-' + name + '.png' });
  try {
    const guest = await passenger.newPage();
    await guest.goto(origin + '/ops/network');
    await guest.getByRole('link', { name: 'Masuk', exact: true }).waitFor();
    if (!(await guest.getByLabel('Trayek TransJakarta').isDisabled())) {
      throw new Error('Unauthenticated catalog is interactive');
    }

    const op = await operator.newPage();
    await login(op, 'researcher.sample@local.test', 'SAMPLE-Researcher-123');
    await op.waitForURL('**/ops/network');
    await op.getByRole('heading', { name: 'Analisis gangguan' }).waitFor();
    if (await op.getByLabel('ID simulasi selesai (opsional)').isVisible()) {
      throw new Error('Advanced inputs are exposed on entry');
    }
    await selectRoute(op.getByLabel('Trayek TransJakarta'), '3E');
    const search = op.getByRole('searchbox', { name: 'Cari halte atau arah' });
    await search.fill('nama halte fiktif 123');
    await op.getByText('Tidak ada ruas yang cocok.').waitFor();
    await search.fill('Malibu Raya');
    await op
      .getByRole('checkbox', {
        name: 'Simpang Jln. Malibu Raya → Sekolah Pah Tsung · Arah 2',
      })
      .check();
    await search.fill('arah 1');
    const wrongDirection = op
      .getByRole('checkbox', { name: /Arah 1$/ })
      .first();
    if (!(await wrongDirection.isDisabled()))
      throw new Error('Mixed directions accepted');
    await search.clear();
    await op.getByRole('button', { name: 'Jalankan analisis' }).click();
    await op.getByText('Perlu verifikasi operator', { exact: true }).waitFor();
    await op.getByRole('heading', { name: 'Tindak lanjut' }).waitFor();
    if (await op.getByRole('link', { name: 'Buka verifikasi admin' }).count()) {
      throw new Error('Admin action is exposed to the operator');
    }
    await op.getByRole('button', { name: 'Salin draf petugas' }).click();
    await op.getByText('Draf disalin.').waitFor();
    const clipboard = await op.evaluate(() => navigator.clipboard.readText());
    if (
      !clipboard.includes('perlu konfirmasi lapangan') ||
      !clipboard.includes('Sekolah Pah Tsung')
    ) {
      throw new Error('Missing context in operator brief');
    }
    await op.evaluate(() => window.scrollTo(0, 0));
    await capture(op, 'impact-3e');

    const adminPage = await admin.newPage();
    await login(adminPage, 'admin.sample@local.test', 'SAMPLE-Admin-123456');
    await adminPage.waitForURL('**/ops/admin/reports');
    await adminPage.screenshot({ path: '.release-evidence/playful-admin.png' });
    await adminPage.goto(origin + '/operator-recovery');
    await adminPage.getByRole('heading', { name: 'Analisis banjir' }).waitFor();
    await selectRoute(adminPage.getByLabel('Trayek TransJakarta'), '6H');
    await adminPage
      .getByRole('searchbox', { name: 'Cari halte atau arah' })
      .fill('Sbr. St. Gambir');
    await adminPage
      .getByRole('checkbox', {
        name: /Sbr\. St\. Gambir → Galeri Nasional/,
      })
      .check();
    await adminPage.getByRole('button', { name: 'Jalankan analisis' }).click();
    await adminPage.getByText('Data belum cukup', { exact: true }).waitFor();
    if (
      await adminPage.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      )
    ) {
      throw new Error('Mobile layout has horizontal overflow');
    }
    await adminPage
      .getByRole('heading', { name: 'Tindak lanjut' })
      .scrollIntoViewIfNeeded();
    await capture(adminPage, 'mobile-6h');
    await adminPage
      .getByRole('link', { name: 'Buka verifikasi admin' })
      .click();
    await adminPage
      .getByRole('heading', { name: 'Verifikasi laporan penumpang' })
      .waitFor();

    await op
      .getByRole('link', { name: 'Simulasi dampak', exact: true })
      .click();
    await op.getByRole('heading', { name: 'Simulasi dampak' }).waitFor();
    await selectRoute(op.getByLabel('Trayek', { exact: true }), '3E');
    const segment = op.getByLabel('Ruas terdampak', { exact: true });
    const selected = segment.locator('option').filter({
      hasText: 'Simpang Jln. Malibu Raya → Sekolah Pah Tsung · Arah 2',
    });
    await selected.waitFor({ state: 'attached' });
    await segment.selectOption(await selected.getAttribute('value'));
    const testName = 'SIMULASI UJI Gangguan 3E ' + Date.now();
    await op.getByLabel('Nama skenario').fill(testName);
    await op
      .getByLabel('Alasan', { exact: true })
      .fill('SIMULASI UJI pemilihan ruas dan simulasi dampak');
    await op.getByRole('button', { name: 'Simpan skenario' }).click();
    await op.getByRole('link', { name: 'Lanjut ke simulasi' }).click();
    await op.getByRole('button', { name: 'Jalankan simulasi' }).click();
    await op.getByRole('link', { name: 'Buka hasil simulasi' }).click();
    await op
      .getByRole('checkbox', { name: new RegExp(testName + '.*COMPLETED') })
      .waitFor({ timeout: 30000 });
    await capture(op, 'scenario-result');
    return 'PASS: guest access, 3E direction and brief, 6H mobile and admin handoff, scenario creation and completed run';
  } finally {
    await operator.close();
    await admin.close();
    await passenger.close();
  }
}
