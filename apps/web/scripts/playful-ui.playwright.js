async function checkPlayfulUi(page) {
  const browser = page.context().browser();
  const origin = 'https://127.0.0.1:3302';
  const desktop = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 960 },
  });
  const mobile = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  const capture = (tab, name) =>
    tab.screenshot({
      path: '.release-evidence/playful-' + name + '.png',
    });
  try {
    const p = await desktop.newPage();
    const errors = [];
    p.on('pageerror', (error) => errors.push(error.message));
    await p.goto(origin);
    await p.getByRole('heading', { name: 'Rencanakan perjalanan' }).waitFor();
    const loaded = await p.evaluate(async () => {
      await document.fonts.ready;
      return document.fonts.check('700 20px "Plus Jakarta Sans"');
    });
    if (!loaded) throw new Error('Local font is unavailable');
    const preferenceBox = await p.locator('.route-preferences').boundingBox();
    if (!preferenceBox || preferenceBox.width < 350) {
      throw new Error('Preference controls do not use the panel width');
    }
    await capture(p, 'planner-desktop');
    await p
      .getByRole('button', { name: 'Muat contoh perjalanan', exact: true })
      .click();
    const choices = p
      .getByRole('region', { name: 'Pilihan perjalanan' })
      .getByRole('button');
    await choices.first().waitFor({ timeout: 90000 });
    for (const label of [
      'Tercepat',
      'Sedikit pindah',
      'Sedikit jalan',
      'Seimbang',
    ]) {
      const button = p.getByRole('button', { name: label, exact: true });
      await button.click();
      if ((await button.getAttribute('aria-pressed')) !== 'true') {
        throw new Error('Preference selection not reflected: ' + label);
      }
      if (await choices.count())
        throw new Error('Stale routes remain after preference change');
      await p
        .getByRole('button', { name: 'Cari perjalanan', exact: true })
        .click();
      await choices.first().waitFor({ timeout: 90000 });
    }
    await choices.first().click();
    await capture(p, 'routes-desktop');
    await p
      .getByRole('button', { name: 'Mulai Perjalanan', exact: true })
      .click();
    await p.locator('.journey-detail .navigation-hud').waitFor();
    await p.getByRole('button', { name: 'Jeda panduan', exact: true }).click();
    await p
      .getByRole('button', { name: 'Lanjutkan panduan', exact: true })
      .click();
    await capture(p, 'active-desktop');
    await p.getByRole('button', { name: 'Peta', exact: true }).click();
    await p.locator('.map-workspace .navigation-hud').waitFor();
    if (
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    ) {
      throw new Error('Desktop overflows horizontally');
    }

    const phone = await mobile.newPage();
    await phone.goto(origin);
    await phone
      .getByRole('button', { name: 'Seimbang', exact: true })
      .waitFor();
    const cta = await phone
      .getByRole('button', { name: 'Cari perjalanan', exact: true })
      .boundingBox();
    if (
      !cta ||
      cta.x < 0 ||
      cta.x + cta.width > 390 ||
      cta.y + cta.height > 768
    ) {
      throw new Error(
        'Search action is obscured by mobile navigation: ' +
          JSON.stringify(cta),
      );
    }
    await phone.keyboard.press('Tab');
    if (!(await phone.locator(':focus-visible').count()))
      throw new Error('Missing visible keyboard focus');
    if (
      await phone.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      )
    ) {
      throw new Error('Mobile overflows horizontally');
    }
    await capture(phone, 'planner-mobile');
    for (const width of [320, 768, 1280]) {
      await phone.setViewportSize({ width, height: 844 });
      if (
        await phone.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      ) {
        throw new Error('Horizontal overflow at viewport width ' + width);
      }
    }
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone
      .getByRole('button', { name: 'Titik peta', exact: true })
      .first()
      .click();
    await phone.getByText(/Ketuk peta untuk memilih titik awal/).waitFor();
    await phone
      .getByRole('button', { name: 'Tempat', exact: true })
      .first()
      .click();
    await phone
      .getByRole('button', { name: 'Muat contoh perjalanan', exact: true })
      .click();
    await phone
      .getByRole('region', { name: 'Pilihan perjalanan' })
      .getByRole('button')
      .first()
      .waitFor({ timeout: 90000 });
    await phone
      .getByRole('button', { name: 'Mulai Perjalanan', exact: true })
      .click();
    await phone.locator('.journey-detail .navigation-hud').waitFor();
    await capture(phone, 'active-mobile');
    if (errors.length) throw new Error(errors.join('\n'));
    return {
      fontAndLayout: 'PASS',
      fourPreferenceButtonsAndFreshResults: 'PASS',
      selectionActivationPauseResumeMap: 'PASS',
      mobileSearchKeyboardAndReducedMotion: 'PASS',
      mobilePinSelectionAndActivation: 'PASS',
    };
  } finally {
    await desktop.close();
    await mobile.close();
  }
}
