async function checkAtlasOperator(page) {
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
    await tab.screenshot({ path: '.release-evidence/atlas-login.png' });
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
    tab.screenshot({
      path: '.release-evidence/atlas-operator-' + name + '.png',
    });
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
    const colors = await op
      .locator('.flood-nav nav a[aria-current="page"]')
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return { text: style.color, background: style.backgroundColor };
      });
    const luminance = (color) => {
      const components = color
        .match(/[0-9.]+/g)
        .slice(0, 3)
        .map((value) => {
          const channel = Number(value) / 255;
          return channel <= 0.04045
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4;
        });
      return (
        0.2126 * components[0] + 0.7152 * components[1] + 0.0722 * components[2]
      );
    };
    const values = [luminance(colors.text), luminance(colors.background)].sort(
      (a, b) => a - b,
    );
    if ((values[1] + 0.05) / (values[0] + 0.05) < 4.5)
      throw new Error('Operator selected navigation has insufficient contrast');
    if (await op.getByLabel('ID simulasi selesai (opsional)').isVisible()) {
      throw new Error('Advanced inputs are exposed on entry');
    }
    await capture(op, 'select-route');
    await selectRoute(op.getByLabel('Trayek TransJakarta'), '3E');
    if (
      await op
        .getByRole('region', { name: 'Hasil analisis', exact: true })
        .isVisible()
    ) {
      throw new Error('Analysis results shown before running the analysis');
    }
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
    if (await op.locator('.flood-form').isVisible())
      throw new Error('Setup remains exposed on the result step');
    if (
      await op
        .locator('#impact-result-heading')
        .evaluate((node) => document.activeElement !== node)
    ) {
      throw new Error('Focus was not moved to the analysis result');
    }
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
    await adminPage.getByLabel('Cari laporan', { exact: true }).waitFor();
    await adminPage.waitForFunction(() =>
      Array.from(document.querySelectorAll('.admin-counts strong')).every(
        (node) => node.textContent.trim() !== '–',
      ),
    );
    await adminPage.screenshot({
      path: '.release-evidence/atlas-admin-inbox.png',
    });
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
