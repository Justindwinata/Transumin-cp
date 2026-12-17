async function checkRefinedUi(page) {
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
      path: '.release-evidence/compact-routes-' + name + '.png',
    });
  try {
    const p = await desktop.newPage();
    const errors = [];
    p.on('pageerror', (error) => errors.push(error.message));
    await p.goto(origin);
    if (await p.locator('.optional-copilot, .ranking-note').count())
      throw new Error('Removed explanation UI still rendered');
    await p.getByRole('heading', { name: 'Rencanakan perjalanan' }).waitFor();
    const loaded = await p.evaluate(async () => {
      await document.fonts.ready;
      return document.fonts.check('700 20px "Plus Jakarta Sans"');
    });
    if (!loaded) throw new Error('Local font is unavailable');
    const layout = await p.locator('.passenger-layout').boundingBox();
    const map = await p
      .getByRole('region', { name: 'Peta perjalanan', exact: true })
      .boundingBox();
    if (!layout || !map || map.width < 1200 || map.height < 900) {
      throw new Error('Expected a full desktop map canvas');
    }
    await capture(p, 'planner-desktop');
    const generatedResponse = p.waitForResponse(
      (response) =>
        response.url().endsWith('/journeys/plan') &&
        response.request().method() === 'POST',
    );
    await p
      .getByRole('button', { name: 'Muat contoh perjalanan', exact: true })
      .click();
    const choices = p
      .getByRole('region', { name: 'Pilihan perjalanan' })
      .locator('button[data-journey-id]');
    await choices.first().waitFor({ timeout: 90000 });
    const generated = (await (await generatedResponse).json()).data;
    const firstId = await choices.first().getAttribute('data-journey-id');
    const actual = generated.find((journey) => journey.journey_id === firstId);
    const breakdown = await choices
      .first()
      .locator('[data-duration-kind]')
      .evaluateAll((nodes) =>
        Object.fromEntries(
          nodes.map((node) => [
            node.dataset.durationKind,
            Number(node.dataset.seconds),
          ]),
        ),
      );
    if (!actual) throw new Error('Missing API journey');
    const walking = actual.segments
      .filter((leg) => leg.mode === 'WALK')
      .reduce((sum, leg) => sum + leg.duration_seconds, 0);
    const transit = actual.segments
      .filter((leg) => leg.mode !== 'WALK')
      .reduce((sum, leg) => sum + leg.duration_seconds, 0);
    if (
      breakdown.walking !== walking ||
      breakdown.transit !== transit ||
      breakdown.waiting !==
        Math.max(0, actual.duration_seconds - walking - transit)
    )
      throw new Error('Duration breakdown differs from API');
    const displayedMinutes = await choices
      .first()
      .locator('[data-duration-kind] strong')
      .allTextContents();
    if (
      displayedMinutes.reduce(
        (sum, value) => sum + Number.parseInt(value, 10),
        0,
      ) !== Math.round(actual.duration_seconds / 60)
    )
      throw new Error(
        'Rounded duration parts do not add up to displayed journey total',
      );
    if (await choices.first().locator('.journey-timebar').count())
      throw new Error('Obsolete timebar still rendered');
    const cardSize = await choices.first().boundingBox();
    if (!cardSize || cardSize.height > 210)
      throw new Error('Route card remains oversized: ' + cardSize?.height);
    const header = await p.locator('.route-deck-header').boundingBox();
    const start = await p
      .getByRole('button', { name: 'Mulai Perjalanan', exact: true })
      .boundingBox();
    if (
      !header ||
      !start ||
      start.y < header.y ||
      start.y + start.height > header.y + header.height + 1
    )
      throw new Error('Start action is detached from the route header');
    await p
      .getByRole('button', { name: 'Ringkas pilihan rute', exact: true })
      .click();
    if (await choices.first().isVisible())
      throw new Error('Route deck did not collapse');
    if (
      !(await p
        .locator('.results-preferences')
        .getByRole('button', { name: 'Tercepat', exact: true })
        .isVisible())
    )
      throw new Error('Preference controls disappeared with collapsed cards');
    await p
      .getByRole('button', { name: 'Mulai Perjalanan', exact: true })
      .waitFor();
    await p
      .getByRole('button', { name: 'Tampilkan pilihan rute', exact: true })
      .click();
    await choices.first().waitFor();
    for (const [label, value] of [
      ['Tercepat', 'FASTEST'],
      ['Sedikit pindah', 'FEWEST_TRANSFERS'],
      ['Sedikit jalan', 'LEAST_WALKING'],
      ['Seimbang', 'BALANCED'],
    ]) {
      const planned = p.waitForResponse(
        (response) =>
          response.url().endsWith('/journeys/plan') &&
          response.request().method() === 'POST' &&
          response.request().postDataJSON()?.preference === value,
      );
      await p
        .locator('.results-preferences')
        .getByRole('button', { name: label, exact: true })
        .click();
      const result = await planned;
      if (!result.ok()) throw new Error('Replanning failed for ' + value);
      await choices.first().waitFor({ timeout: 90000 });
      const latest = (await result.json()).data.map((item) => item.journey_id);
      const shown = await choices.evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.journeyId),
      );
      if (JSON.stringify(latest) !== JSON.stringify(shown))
        throw new Error('Results differ from latest preference response');
      const selected = p.locator(
        '.results-preferences .route-preferences button[aria-pressed="true"]',
      );
      const pill = await p
        .locator('.results-preferences .preference-motion-track')
        .evaluate((node) => {
          const active = node.querySelector('button[aria-pressed="true"]');
          return {
            x: parseFloat(node.style.getPropertyValue('--pill-x')),
            y: parseFloat(node.style.getPropertyValue('--pill-y')),
            w: parseFloat(node.style.getPropertyValue('--pill-w')),
            ax: active.offsetLeft,
            ay: active.offsetTop,
            aw: active.offsetWidth,
          };
        });
      if (pill.x !== pill.ax || pill.y !== pill.ay || pill.w !== pill.aw)
        throw new Error('Animated indicator does not follow selection');
      if ((await selected.textContent())?.trim() !== label) {
        throw new Error('Preference state mismatch');
      }
      if (await p.locator('#journey-search-form').isVisible()) {
        throw new Error('Search did not collapse after results');
      }
    }
    const cards = await choices.evaluateAll((elements) =>
      elements.map((element) => {
        const box = element.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width };
      }),
    );
    if (cards.length > 1 && Math.abs(cards[0].y - cards[1].y) > 2) {
      throw new Error('Route cards are not presented side by side');
    }
    await choices.first().click();
    await p.locator('.alternatives').evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    const deckBounds = await p.locator('.alternatives').boundingBox();
    const titleBounds = await p
      .getByRole('heading', { name: 'Pilihan perjalanan', exact: true })
      .boundingBox();
    if (
      !deckBounds ||
      !titleBounds ||
      titleBounds.y < deckBounds.y ||
      titleBounds.y + titleBounds.height > deckBounds.y + deckBounds.height
    ) {
      throw new Error(
        'Route header is clipped while the comparison deck scrolls',
      );
    }
    await p.locator('.alternatives').evaluate((node) => {
      node.scrollTop = 0;
    });
    const attribution = await p
      .locator('.map-workspace figcaption')
      .boundingBox();
    const comparison = await p.locator('.alternatives').boundingBox();
    if (
      !attribution ||
      !comparison ||
      attribution.y + attribution.height > comparison.y
    ) {
      throw new Error('Map attribution is obscured by the comparison deck');
    }
    await p.waitForFunction(() => {
      const start = document
        .querySelector('.map-workspace .map-marker.origin')
        ?.getBoundingClientRect();
      const end = document
        .querySelector('.map-workspace .map-marker.destination')
        ?.getBoundingClientRect();
      return start && end && Math.abs(start.y - end.y) > 120;
    });
    const fullDeck = await p.locator('.alternatives').boundingBox();
    const fullCards = await choices.evaluateAll((nodes) =>
      nodes.map((node) => {
        const b = node.getBoundingClientRect();
        return { height: b.height, bottom: b.bottom };
      }),
    );
    if (
      fullCards.some((card) => card.bottom > fullDeck.y + fullDeck.height - 6)
    )
      throw new Error('Route card clipped by comparison deck');
    await capture(p, 'routes-desktop');
    await p
      .getByRole('button', { name: 'Mulai Perjalanan', exact: true })
      .click();
    await p.locator('.journey-detail .navigation-hud').waitFor();
    await p.getByRole('button', { name: 'Jeda panduan', exact: true }).click();
    await p
      .getByRole('button', { name: 'Lanjutkan panduan', exact: true })
      .click();
    await p
      .getByRole('progressbar', { name: 'Kemajuan perjalanan', exact: true })
      .waitFor();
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
      .getByRole('button', { name: 'Pengaturan perjalanan', exact: true })
      .waitFor();
    await phone
      .getByRole('button', { name: 'Pengaturan perjalanan', exact: true })
      .click();
    await phone
      .getByRole('button', { name: 'Seimbang', exact: true })
      .waitFor();
    await phone
      .getByRole('button', { name: 'Pengaturan perjalanan', exact: true })
      .click();
    if (
      await phone
        .getByRole('button', { name: 'Seimbang', exact: true })
        .isVisible()
    )
      throw new Error('Mobile settings remain expanded');
    const form = await phone.locator('.planner-panel').boundingBox();
    if (!form || form.height >= 750)
      throw new Error('Initial mobile form remains too tall');
    const reduced = await phone
      .locator('.planner-toggle')
      .evaluate((node) => getComputedStyle(node).animationName);
    const reducedIndicator = await phone
      .locator('.preference-motion-track')
      .first()
      .evaluate(
        (node) => getComputedStyle(node, '::before').transitionDuration,
      );
    if (reducedIndicator.split(',').some((value) => parseFloat(value) !== 0))
      throw new Error('Reduced motion indicator still animates');
    if (reduced !== 'none')
      throw new Error('Reduced-motion context has an active panel animation');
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
    await phone.locator('.pin-selection-prompt').waitFor();
    await phone
      .getByRole('button', { name: 'Buka pencarian', exact: true })
      .click();
    await phone
      .getByRole('button', { name: 'Tempat', exact: true })
      .first()
      .click();
    await phone
      .getByRole('button', { name: 'Muat contoh perjalanan', exact: true })
      .click();
    await phone
      .getByRole('region', { name: 'Pilihan perjalanan' })
      .locator('button[data-journey-id]')
      .first()
      .waitFor({ timeout: 90000 });
    const mobilePlan = phone.waitForResponse(
      (response) =>
        response.url().endsWith('/journeys/plan') &&
        response.request().postDataJSON()?.preference === 'FASTEST',
    );
    await phone
      .locator('.results-preferences')
      .getByRole('button', { name: 'Tercepat', exact: true })
      .focus();
    await phone.keyboard.press('Enter');
    if (!(await mobilePlan).ok())
      throw new Error('Mobile direct preference failed');
    await phone
      .locator('button[data-journey-id]')
      .first()
      .waitFor({ timeout: 90000 });
    await phone.locator('.results-preferences').scrollIntoViewIfNeeded();
    await capture(phone, 'routes-mobile');
    for (const width of [320, 390, 768, 1280, 1440]) {
      await phone.setViewportSize({ width, height: 844 });
      if (
        await phone.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      )
        throw new Error('Results overflow at ' + width);
    }
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone
      .getByRole('button', { name: 'Mulai Perjalanan', exact: true })
      .click();
    await phone.locator('.journey-detail .navigation-hud').waitFor();
    await capture(phone, 'active-mobile');
    await phone.reload();
    await phone
      .getByRole('button', { name: 'Perjalanan Aktif', exact: true })
      .click();
    await phone.locator('.journey-detail .navigation-hud').waitFor();
    await p.getByRole('button', { name: 'Rencanakan', exact: true }).click();
    await p
      .getByRole('button', { name: 'Ubah pencarian', exact: true })
      .click();
    await p
      .getByRole('combobox', { name: 'Dari', exact: true })
      .fill('Pejaten');
    if (await choices.count())
      throw new Error('Old results survive edited origin');
    if (errors.length) throw new Error(errors.join('\n'));
    return {
      fontAndLayout: 'PASS',
      fourPreferenceButtonsAndFreshResults: 'PASS',
      selectionActivationPauseResumeMap: 'PASS',
      mobileSearchKeyboardAndReducedMotion: 'PASS',
      mobilePinSelectionAndActivation: 'PASS',
      durationBreakdownMatchesApi: 'PASS',
      directPreferenceChanges: 'PASS',
      connectedStartAndCollapsibleDeck: 'PASS',
      compactSettingsAndNativeProgress: 'PASS',
      initialMobilePanelHeight: Math.round(form.height),
    };
  } finally {
    await desktop.close();
    await mobile.close();
  }
}
