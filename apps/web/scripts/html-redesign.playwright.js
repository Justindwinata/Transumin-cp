async function checkRedesign(page) {
  const browser = page.context().browser();
  const origin = 'https://127.0.0.1:3302';
  const desktop = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 900 },
  });
  const mobile = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
  });
  const operator = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 900 },
  });
  const screenshot = (p, name) =>
    p.screenshot({ path: '.release-evidence/html-redesign-' + name + '.png' });
  try {
    const p = await desktop.newPage();
    await p.goto(origin);
    await p.getByText('Mau ke mana?', { exact: true }).waitFor();
    const fonts = await p.evaluate(async () => {
      const loaded = await document.fonts.load('700 20px "Plus Jakarta Sans"');
      return (
        loaded.length > 0 && loaded.every((font) => font.status === 'loaded')
      );
    });
    if (!fonts) throw new Error('Reference font did not load');
    const layout = await p.locator('.passenger-main').evaluate((element) => ({
      children: element.querySelectorAll('.planner-panel, .alternatives')
        .length,
      width: element.getBoundingClientRect().width,
    }));
    if (layout.children !== 2 || layout.width !== 440)
      throw new Error(
        'Expected single 440px planner panel containing inputs and results',
      );
    await p.getByRole('button', { name: /Muat contoh perjalanan/ }).click();
    const choices = p
      .getByRole('region', { name: 'Pilihan perjalanan' })
      .getByRole('button');
    await choices.first().waitFor({ timeout: 90000 });
    await p.locator('.passenger-main').evaluate((element) => {
      element.scrollTop = 0;
    });
    await screenshot(p, 'planner-desktop');
    await choices.first().scrollIntoViewIfNeeded();
    await screenshot(p, 'planner-results');
    await p
      .getByRole('button', { name: 'Mulai Perjalanan', exact: true })
      .click();
    await p.locator('.journey-detail .navigation-hud').waitFor();
    if (await p.locator('.map-workspace .navigation-hud').count())
      throw new Error('Active journey duplicates its navigation controls');
    await p.getByRole('button', { name: 'Jeda panduan' }).click();
    await p.getByRole('button', { name: 'Lanjutkan panduan' }).click();
    await screenshot(p, 'journey-desktop');
    await p.getByRole('button', { name: 'Peta', exact: true }).click();
    await p.locator('.map-workspace .navigation-hud').waitFor();

    const phone = await mobile.newPage();
    await phone.goto(origin);
    const cta = await phone
      .getByRole('button', { name: 'Cari perjalanan', exact: true })
      .boundingBox();
    if (
      !cta ||
      cta.x < 0 ||
      cta.x + cta.width > 390 ||
      cta.y + cta.height > 844
    )
      throw new Error('Search button is outside the mobile viewport');
    await phone.keyboard.press('Tab');
    if (!(await phone.locator(':focus-visible').count()))
      throw new Error('Keyboard focus is not visible');
    await screenshot(phone, 'planner-mobile');

    const op = await operator.newPage();
    await op.goto(origin + '/ops/login');
    await op.getByLabel('Email').fill('researcher.sample@local.test');
    await op
      .getByLabel('Kata sandi', { exact: true })
      .fill('SAMPLE-Researcher-123');
    await op.getByRole('button', { name: 'Masuk', exact: true }).click();
    await op.waitForURL('**/ops/network');
    await op.getByRole('link', { name: 'Analisis banjir' }).click();
    const select = op.getByLabel('Trayek TransJakarta');
    const option = select
      .locator('option')
      .filter({ hasText: /^3E ·/ })
      .first();
    await option.waitFor({ state: 'attached' });
    await select.selectOption(await option.getAttribute('value'));
    await op
      .getByRole('checkbox', {
        name: 'Simpang Jln. Malibu Raya → Sekolah Pah Tsung · Arah 2',
      })
      .check();
    await op.getByRole('button', { name: 'Jalankan analisis' }).click();
    await op.getByText('Perlu verifikasi operator', { exact: true }).waitFor();
    const columns = await op
      .locator('.flood-grid')
      .evaluate(
        (element) =>
          getComputedStyle(element).gridTemplateColumns.split(' ').length,
      );
    if (columns !== 2) throw new Error('Flood layout is not two columns');
    await op.evaluate(() => window.scrollTo(0, 0));
    await screenshot(op, 'flood-desktop');
    return {
      desktopPlanner: 'PASS',
      activeAndMapView: 'PASS',
      mobileSearchAndFocus: 'PASS',
      floodFormAndResults: 'PASS',
    };
  } finally {
    await desktop.close();
    await mobile.close();
    await operator.close();
  }
}
