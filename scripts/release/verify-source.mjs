#!/usr/bin/env node
// Inspect archive content without extracting it into the filesystem.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { allowed } from './package-source.mjs';
const archive = resolve(
  process.argv[2] ?? '.release-evidence/vps-source/transum-in-source.tar.gz',
);
const tarVersion = execFileSync('tar', ['--version'], { encoding: 'utf8' });
const gnuTar = /GNU tar/.test(tarVersion);
if (!gnuTar && !/bsdtar/.test(tarVersion))
  throw new Error('Archive verification requires GNU tar or bsdtar');
const read = (name) =>
  execFileSync(
    'tar',
    [
      '-xOzf',
      archive,
      ...(gnuTar ? ['--no-wildcards'] : []),
      '--',
      gnuTar ? name : name.replace(/[?*\[]/g, (character) => `[${character}]`),
    ],
    {
      maxBuffer: 64 * 1024 * 1024,
    },
  );
const manifest = JSON.parse(read('SOURCE-MANIFEST.json').toString());
if (
  manifest.kind !==
    'SOURCE_ONLY_NOT_DEPLOYABLE_WITHOUT_APPROVED_DATA_AND_SECRETS' ||
  !Array.isArray(manifest.files)
)
  throw new Error('Invalid manifest');
const names = execFileSync('tar', ['-tzf', archive], {
  encoding: 'utf8',
  maxBuffer: 4 * 1024 * 1024,
})
  .trim()
  .split('\n');
const expected = [
  ...manifest.files.map((f) => f.path),
  'SOURCE-MANIFEST.json',
].sort();
if (JSON.stringify(names.sort()) !== JSON.stringify(expected))
  throw new Error('Unexpected archive entries');
for (const file of manifest.files) {
  if (
    !allowed(file.path) ||
    file.path.split('/').includes('..') ||
    !/^[a-f0-9]{64}$/.test(file.sha256)
  )
    throw new Error('Unsafe manifest entry');
  if (
    createHash('sha256').update(read(file.path)).digest('hex') !== file.sha256
  )
    throw new Error('Content digest mismatch: ' + file.path);
}
console.log(
  JSON.stringify({
    status: 'SOURCE_ARCHIVE_VERIFIED',
    files: manifest.files.length,
    secret_and_runtime_exclusions: 'PASS',
    scope: 'Source hashes and allowlist; not data/license/production readiness',
  }),
);
