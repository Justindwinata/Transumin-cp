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
  ])
    assert.equal(allowed(path), false, path);
  for (const path of [
    '.env.example',
    'pnpm-lock.yaml',
    'apps/web/src/app/page.tsx',
    'apps/api/src/main.ts',
    'apps/web/public/providers/gojek.svg',
    'infra/deployment/Caddyfile',
    'database/operations/passenger-runtime-grants.sql',
  ])
    assert.equal(allowed(path), true, path);
});

test('actual source archive verifies bracketed Next routes and contains no unlisted entries', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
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
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});
