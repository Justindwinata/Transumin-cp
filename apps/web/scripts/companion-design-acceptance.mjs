import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { chromium } from 'playwright-core';

const web = path.resolve(import.meta.dirname, '..');
const output =
  process.env.NEXUS_DESIGN_EVIDENCE ??
  path.resolve(web, '../../.release-evidence/companion-design');
await mkdir(output, { recursive: true });
const require = createRequire(import.meta.url);
const temporary = path.join(
  web,
  'node_modules/.cache/nexus-design-acceptance.mjs',
);
await mkdir(path.dirname(temporary), { recursive: true });
const source = await readFile(
  path.join(web, 'src/components/recovery-decision.tsx'),
  'utf8',
);
const compiled = ts
  .transpileModule(source, {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2023,
      module: ts.ModuleKind.ESNext,
    },
  })
  .outputText.replaceAll(
    "'../lib/passenger'",
    JSON.stringify(pathToFileURL(path.join(web, 'src/lib/passenger.ts')).href),
  )
  .replaceAll(
    '"react/jsx-runtime"',
    JSON.stringify(pathToFileURL(require.resolve('react/jsx-runtime')).href),
  );
await writeFile(temporary, compiled);
const { RecoveryDecision } = await import(pathToFileURL(temporary).href);
// Deliberately synthetic UI fixture; no journey, incident, or metric is persisted.
const leg = {
  sequence: 0,
  mode: 'TRANSJAKARTA',
  route_short_name: 'SAMPLE',
  from: { name: 'Asal SAMPLE' },
  to: { name: 'Tujuan SAMPLE' },
};
const journey = {
  duration_seconds: 1200,
  transfer_count: 0,
  walking_distance_meters: 200,
  end_at: '2026-10-02T02:00:00Z',
  segments: [leg],
};
const recovery = {
  completed_segment_count: 1,
  recovery_anchor: { name: 'Titik SAMPLE' },
  recovery_at: '2026-10-02T01:40:00Z',
  completed_segments: [0],
  preserved_segments: [1],
  invalidated_segments: [2],
  rejoined_segments: [3],
  baseline_journey: journey,
  proposed_journey: { ...journey, duration_seconds: 1500 },
  reason: 'SIMULATED: tahap terdampak diganti.',
  rejoin_reason: 'SIMULATED: tersambung ke tahap yang masih valid.',
  network_snapshot_id: 'SAMPLE-SNAPSHOT',
  mobility_projection_version: 'SAMPLE-VERSION',
};
const css = await readFile(path.join(web, 'src/app/companion.css'), 'utf8');
const render = (value, original) =>
  '<!doctype html><html lang="id"><meta charset="utf-8"><title>SIMULATED recovery UI acceptance</title><style>*{box-sizing:border-box}body{margin:0;font-family:system-ui;color:#152b46;background:#f4f7fc}main{padding:24px;max-width:680px;margin:auto;background:white}' +
  css +
  '</style><main class="passenger-shell"><p>SIMULATED • UI fixture only</p>' +
  renderToStaticMarkup(
    React.createElement(RecoveryDecision, { recovery: value, original }),
  ) +
  '</main></html>';
const full = render(recovery, journey);
assert.match(full, /FULL REPLAN/);
assert.match(full, /Perbaikan NEXUS/);
assert.match(full, /20 menit/);
assert.match(full, /25 menit/);
assert.doesNotMatch(full, /lebih cepat|terbaik|lebih aman/i);
const missing = render(
  { ...recovery, baseline_journey: null, proposed_journey: null },
  null,
);
assert.match(missing, /Alternatif tidak tersedia/);
assert.match(missing, /Rincian rute awal tidak tersedia/);
const browser = await chromium.launch({
  executablePath:
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const results = [];
try {
  const page = await browser.newPage();
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.setContent(full);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await page.getByText('Lihat urutan tahap', { exact: true }).first().focus();
    await page.keyboard.press('Enter');
    assert.equal(
      await page
        .locator('.recovery-methods details')
        .first()
        .getAttribute('open'),
      '',
    );
    assert.equal(await page.locator(':focus-visible').count(), 1);
    await page.screenshot({
      path: path.join(output, `recovery-${width}.png`),
      fullPage: true,
    });
    results.push({
      width,
      overflow: false,
      keyboardExpansion: true,
      focusVisible: true,
    });
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(
    await page
      .locator('summary')
      .first()
      .evaluate((e) => getComputedStyle(e).transitionDuration),
    '0s',
  );
  await page.setContent(missing);
  assert.equal(await page.getByText(/Alternatif tidak tersedia/).count(), 2);
  await page.screenshot({
    path: path.join(output, 'recovery-missing.png'),
    fullPage: true,
  });
  await page.goto('http://localhost:3000');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: path.join(output, 'planner-390.png'),
    fullPage: true,
  });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await writeFile(
    path.join(output, 'acceptance.json'),
    JSON.stringify(
      {
        fixture: 'SIMULATED, presentation only',
        results,
        reducedMotion: true,
        missingComparators: true,
        plannerMobileOverflow: false,
        backendJourneyRecovery: 'NOT VERIFIED: local API not running',
      },
      null,
      2,
    ),
  );
  console.log(
    JSON.stringify({
      status: 'PASS: bounded presentation acceptance',
      results,
      reducedMotion: true,
      missingComparators: true,
    }),
  );
} finally {
  await browser.close();
  await rm(temporary, { force: true });
}
