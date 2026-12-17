import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowed } from './package-source.mjs';
test('release excludes credentials, runtime, protected data, binaries and platform dependencies', () => {
  for (const path of [
    '.env',
    'apps/web/.env.production',
    'apps/web/.next/server/app.js',
    'apps/api/dist/main.js',
    'apps/api/.deployment-rehearsal.ab/main.js',
    'apps/web/node_modules/a.js',
    'data/raw/a.json',
    'data/processed/a.json',
    'graph.obj',
    '.release-evidence/example.dump',
    'infra/secret.pem',
    'docs/academic/proposal/output/proposal.pdf',
    'docs/academic/presentation/output/slides.pptx',
    'apps/web/public/providers/gojek.svg',
    'apps/web/public/providers/grab.png',
  ])
    assert.equal(allowed(path), false, path);
  for (const path of [
    '.env.example',
    'pnpm-lock.yaml',
    'apps/web/src/app/page.tsx',
    'apps/api/src/main.ts',
    'apps/web/public/providers/sources.json',
    'data/manifests/PHASE-4B-A-ROUTER-INPUT.json',
    'data/registry/source-record.schema.json',
    'data/licenses/README.md',
    'data/fixtures/petabencana/recorded-flood-area-minimized.json',
    '.node-version',
    '.dockerignore',
    '.github/workflows/ci.yml',
    'infra/deployment/Caddyfile',
    'docs/delivery/CURRENT-PASSENGER-SCHEDULE.md',
    'database/operations/passenger-runtime-grants.sql',
  ])
    assert.equal(allowed(path), true, path);
});

test('actual source archive verifies bracketed Next routes and contains no unlisted entries', async () => {
  const { mkdtempSync, rmSync, mkdirSync, symlinkSync } =
    await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { execFileSync } = await import('node:child_process');
  const output = mkdtempSync(join(tmpdir(), 'tnx-source-test-'));
  try {
    const pack = JSON.parse(
      execFileSync(
        process.execPath,
        [new URL('./package-source.mjs', import.meta.url).pathname, output],
        { encoding: 'utf8', timeout: 120000 },
      ),
    );
    assert.equal(pack.status, 'SOURCE_PACKAGE_CREATED');
    const verified = JSON.parse(
      execFileSync(
        process.execPath,
        [
          new URL('./verify-source.mjs', import.meta.url).pathname,
          pack.archive,
        ],
        { encoding: 'utf8', timeout: 120000 },
      ),
    );
    assert.equal(verified.status, 'SOURCE_ARCHIVE_VERIFIED');
    assert.equal(verified.files, pack.files);
    // Exercise the delivered scripts/metadata, using the installed dependency
    // tree only. This is not a claim of a fresh Linux dependency install/build.
    const unpacked = join(output, 'unpacked');
    mkdirSync(unpacked);
    execFileSync('tar', ['-xzf', pack.archive, '-C', unpacked]);
    symlinkSync(
      new URL('../../node_modules', import.meta.url).pathname,
      join(unpacked, 'node_modules'),
      'dir',
    );
    execFileSync(
      process.execPath,
      ['scripts/data/validate-data-contracts.mjs', '--metadata-only'],
      {
        cwd: unpacked,
        encoding: 'utf8',
        timeout: 120000,
      },
    );
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test('legacy committed-only export refuses dirty source before reading credentials or archiving', async () => {
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { execFileSync, spawnSync } = await import('node:child_process');
  const fixture = mkdtempSync(join(tmpdir(), 'tnx-legacy-release-test-'));
  try {
    execFileSync('git', ['init', '--quiet'], { cwd: fixture });
    writeFileSync(join(fixture, 'README.md'), 'SAMPLE uncommitted source');
    const result = spawnSync(
      process.execPath,
      [new URL('./build-source-release.mjs', import.meta.url).pathname],
      {
        cwd: fixture,
        encoding: 'utf8',
        timeout: 10000,
      },
    );
    assert.notEqual(result.status, 0);
    assert.match(
      result.stderr,
      /Use pnpm release:source to include current working-tree changes/,
    );
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
