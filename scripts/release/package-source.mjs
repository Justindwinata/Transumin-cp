#!/usr/bin/env node
// Source handoff only. Never packages local credentials, datasets, binaries, or DB dumps.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  lstatSync,
  copyFileSync,
  readFileSync,
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = resolve(
  process.argv[2] ?? join(root, '.release-evidence', 'vps-source'),
);
const rootFiles = new Set([
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.base.json',
  'eslint.config.mjs',
  'prettier.config.mjs',
  '.npmrc',
  '.env.example',
  '.node-version',
  '.gitignore',
  '.dockerignore',
  'AGENTS.md',
  'README.md',
  'docker-compose.yml',
]);
export function allowed(name) {
  // Coursework and presentation files are local artifacts, not deployable source.
  if (name.startsWith('docs/academic/')) return false;
  // Match the public GitHub handoff: source attribution stays, third-party
  // provider artwork without distribution approval stays on the local machine.
  if (/^apps\/web\/public\/providers\/.*\.(?:png|svg|jpe?g|webp)$/i.test(name))
    return false;
  if (
    name
      .split('/')
      .some(
        (part) =>
          part === 'node_modules' ||
          part === '.git' ||
          part.startsWith('.next') ||
          part === 'dist' ||
          part === 'runtime' ||
          part.startsWith('.deployment-rehearsal') ||
          part === '.release-evidence',
      )
  )
    return false;
  if (
    name !== '.env.example' &&
    /(?:^|\/)\.env(?:\.|$)|\.(?:dump|pem|key|pbf|obj|zip|tar|gz|log)$/.test(
      name,
    )
  )
    return false;
  return (
    rootFiles.has(name) ||
    /^data\/(?:manifests|registry|licenses)\/.*\.(?:json|md)$/.test(name) ||
    name === 'data/README.md' ||
    name === 'data/fixtures/petabencana/recorded-flood-area-minimized.json' ||
    /^\.github\/workflows\/[^/]+\.ya?ml$/.test(name) ||
    /^(?:apps\/(?:api|web)\/(?:src\/|scripts\/|public\/|[^/]+\.(?:json|mjs|ts))|packages\/shared-types\/(?:src\/|[^/]+\.(?:json|mjs|ts))|database\/|infra\/|scripts\/|docs\/)/.test(
      name,
    )
  );
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const paths = [
    ...new Set(
      execFileSync(
        'git',
        ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
        { cwd: root },
      )
        .toString()
        .split('\0')
        .filter(Boolean),
    ),
  ]
    .filter(allowed)
    .filter((name) => {
      const stat = lstatSync(join(root, name));
      if (stat.isSymbolicLink()) throw new Error('Symlink refused: ' + name);
      return stat.isFile();
    })
    .sort();
  mkdirSync(output, { recursive: true });
  const manifest = {
    kind: 'SOURCE_ONLY_NOT_DEPLOYABLE_WITHOUT_APPROVED_DATA_AND_SECRETS',
    created_at: new Date().toISOString(),
    git_head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root })
      .toString()
      .trim(),
    working_tree:
      'Includes current uncommitted changes; individual hashes define source content.',
    files: paths.map((path) => ({
      path,
      sha256: createHash('sha256')
        .update(readFileSync(join(root, path)))
        .digest('hex'),
    })),
    excluded: [
      '.env and secrets',
      'raw/processed data and graph',
      'database dumps',
      'node_modules and platform binaries',
      'build/cache output',
      'private release evidence',
      'academic drafts, references, and presentations',
      'third-party provider artwork without distribution approval',
    ],
    requires: [
      'Approved graph and data artifacts matching bundled manifests, checksums and licenses',
      'Authorized database backup/ingestion and least-privilege grants',
      'Target-only secrets and real admin/operator accounts',
      'Linux build with locked dependencies',
      'VPS domain/TLS, monitoring and staging acceptance',
    ],
  };
  const staging = mkdtempSync(join(tmpdir(), 'tnx-package-'));
  try {
    for (const name of paths) {
      const target = join(staging, name);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(root, name), target);
    }
    writeFileSync(
      join(staging, 'files'),
      Buffer.from([...paths, 'SOURCE-MANIFEST.json'].join('\0') + '\0'),
    );
    writeFileSync(
      join(staging, 'SOURCE-MANIFEST.json'),
      JSON.stringify(manifest, null, 2) + '\n',
    );
    const archive = join(output, 'transum-in-source.tar.gz');
    execFileSync(
      'tar',
      [
        '--no-xattrs',
        '--no-acls',
        '-czf',
        archive,
        '-C',
        staging,
        '--null',
        '-T',
        join(staging, 'files'),
      ],
      { env: { ...process.env, COPYFILE_DISABLE: '1' } },
    );
    writeFileSync(
      join(output, 'SOURCE-MANIFEST.json'),
      JSON.stringify(manifest, null, 2) + '\n',
    );
    const sha256 = createHash('sha256')
      .update(readFileSync(archive))
      .digest('hex');
    writeFileSync(
      join(output, 'SHA256SUMS'),
      sha256 + '  transum-in-source.tar.gz\n',
    );
    console.log(
      JSON.stringify({
        status: 'SOURCE_PACKAGE_CREATED',
        archive,
        files: paths.length,
        sha256,
        public_deployment: 'NO_GO_UNTIL_TARGET_AND_DATA_GATES_PASS',
      }),
    );
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
