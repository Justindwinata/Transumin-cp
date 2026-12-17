#!/usr/bin/env node
// Read-only verification against retained manifests; never rewrites expected hashes.
import { readFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const json = async (name) =>
  JSON.parse(await readFile(resolve(root, name), 'utf8'));
const spatial = await json('data/manifests/PHASE-2A-SPATIAL-SNAPSHOT.json');
const runtime = await json('data/manifests/PHASE-4B-A-OTP-RUNTIME.json');
const places = await json('data/manifests/LOCAL-PLACE-INDEX.json');
const jabodetabek = await json('data/manifests/JABODETABEK-PLACE-INDEX.json');
const files = [
  spatial.source_archive,
  spatial.raw,
  { path: spatial.processing.opl_path, sha256: spatial.processing.opl_sha256 },
  {
    path: 'data/processed/routing/phase4b-a/input/graph.obj',
    sha256: runtime.graph.sha256,
  },
  { path: places.index_path, sha256: places.index_sha256 },
  { path: jabodetabek.index_path, sha256: jabodetabek.index_sha256 },
];
let failed = false;
for (const file of files) {
  try {
    if (!/^([a-f0-9]{64})$/.test(file.sha256))
      throw new Error('Invalid expected digest');
    const absolute = resolve(root, file.path);
    if (!absolute.startsWith(root)) throw new Error('Path escapes root');
    if (
      process.platform === 'darwin' &&
      execFileSync('stat', ['-f', '%Sf', absolute], {
        encoding: 'utf8',
      }).includes('dataless')
    ) {
      failed = true;
      console.log(
        JSON.stringify({
          path: file.path,
          status: 'BLOCKED',
          check: 'ICLOUD_PLACEHOLDER_REQUIRES_MATERIALIZATION',
        }),
      );
      continue;
    }
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(absolute)) hash.update(chunk);
    const matches = hash.digest('hex') === file.sha256;
    console.log(
      JSON.stringify({
        path: file.path,
        status: matches ? 'PASS' : 'FAIL',
        check: 'SHA256_RETAINED_MANIFEST',
      }),
    );
    if (!matches) failed = true;
  } catch {
    failed = true;
    console.error(
      JSON.stringify({
        path: file.path,
        status: 'FAIL',
        check: 'MISSING_OR_UNREADABLE_OR_INVALID',
      }),
    );
  }
}
if (failed) process.exitCode = 1;
