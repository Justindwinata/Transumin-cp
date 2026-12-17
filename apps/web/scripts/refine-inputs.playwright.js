async function checkInvalidCoordinateInputs(page) {
  const origin = 'https://127.0.0.1:3302';
  const context = await page
    .context()
    .browser()
    .newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 720 },
    });
  try {
    const p = await context.newPage();
    let planningRequests = 0;
    p.on('request', (request) => {
      if (
        request.url().endsWith('/journeys/plan') &&
        request.method() === 'POST'
      )
        planningRequests += 1;
    });
    await p.goto(origin);
    await p.waitForFunction(
      () =>
        !document.querySelector('.search-actions .primary-button')?.disabled,
    );
    await p
      .getByRole('button', { name: 'Koordinat', exact: true })
      .first()
      .click();
    await p
      .getByRole('button', { name: 'Koordinat', exact: true })
      .last()
      .click();
    await p.getByLabel('Lintang titik awal', { exact: true }).fill('-6.18');
    await p.getByLabel('Bujur titik awal', { exact: true }).fill('106.83');
    await p.getByLabel('Lintang tujuan', { exact: true }).fill('-6.25');
    await p.getByLabel('Bujur tujuan', { exact: true }).fill('106.84');
    for (const [label, value, replacement] of [
      ['Lintang titik awal', 'NaN', '-6.18'],
      ['Lintang titik awal', '', '-6.18'],
      ['Lintang titik awal', '91', '-6.18'],
      ['Lintang titik awal', '-91', '-6.18'],
      ['Bujur titik awal', '181', '106.83'],
      ['Bujur titik awal', '-181', '106.83'],
    ]) {
      await p.getByLabel(label, { exact: true }).fill(value);
      await p
        .getByRole('button', { name: 'Cari perjalanan', exact: true })
        .click();
      await p
        .getByRole('alert')
        .filter({ hasText: 'Masukkan lintang dan bujur yang valid' })
        .waitFor();
      await p.getByLabel(label, { exact: true }).fill(replacement);
    }
    if (planningRequests !== 0)
      throw new Error('Invalid coordinates reached the planner API');
    await p.screenshot({
      path: '.release-evidence/refine-invalid-coordinates.png',
    });
    return {
      coordinateEntryAndValidation: 'PASS',
      invalidCasesRejectedBeforeApi: 6,
    };
  } finally {
    await context.close();
  }
}
