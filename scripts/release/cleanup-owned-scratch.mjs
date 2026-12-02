// Archives stopped, labelled passenger-test databases before reclaiming storage.
// Never selects product containers, running containers, or unlabelled volumes.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  statSync,
  statfsSync,
  existsSync,
} from 'node:fs';
import { resolve, join } from 'node:path';

const output = resolve('.release-evidence/retired-scratch-20261202');
mkdirSync(output, { recursive: true, mode: 0o700 });
const docker = (...args) =>
  execFileSync('docker', args, { maxBuffer: 8 * 1024 * 1024 });
const ids = docker('ps', '-aq').toString().trim().split('\n').filter(Boolean);
const containers = ids.length ? JSON.parse(docker('inspect', ...ids)) : [];
const manifest = join(output, 'manifest.json');
const actions = existsSync(manifest)
  ? JSON.parse(readFileSync(manifest, 'utf8'))
  : [];
for (const c of containers) {
  const marker = c.Config.Labels?.['tnx.passenger'];
  const name = c.Name.replace(/^\//, '');
  if (
    !/^[a-f0-9-]{36}$/.test(marker ?? '') ||
    name !== `tnx-passenger-${marker}` ||
    c.State.Running
  )
    continue;
  // Preserve the most recent operator acceptance database for manual review.
  if (name === 'tnx-passenger-09760249-0390-4cc1-8aa7-51a7eefb5bbf') continue;
  const mounts = c.Mounts.filter((m) => m.Type === 'volume');
  if (
    mounts.length !== 1 ||
    mounts[0].Name !== name ||
    mounts[0].Destination !== '/var/lib/postgresql/data'
  )
    continue;
  const archive = `${name}.tar.gz`;
  const space = statfsSync(output);
  if (space.bavail * space.bsize < 1024 ** 3) {
    console.log(
      JSON.stringify({ status: 'STOPPED_STORAGE_RESERVE', preserved: name }),
    );
    break;
  }
  docker(
    'run',
    '--rm',
    '--network',
    'none',
    '--user',
    '0',
    '--entrypoint',
    'sh',
    '--mount',
    `type=volume,src=${name},dst=/snapshot,readonly`,
    '--mount',
    `type=bind,src=${output},dst=/backup`,
    'transum-in-nexus/postgis:17.11-3.6',
    '-c',
    `tar -czf /backup/${archive} -C /snapshot .`,
  );
  const path = join(output, archive);
  const entries = execFileSync('tar', ['-tzf', path], {
    maxBuffer: 16 * 1024 * 1024,
  }).toString();
  if (!entries.includes('PG_VERSION'))
    throw new Error('Archive lacks PostgreSQL version');
  const hash = createHash('sha256').update(readFileSync(path)).digest('hex');
  const row = {
    name,
    archive,
    sha256: hash,
    bytes: statSync(path).size,
    state: 'ARCHIVED',
  };
  actions.push(row);
  writeFileSync(
    join(output, 'manifest.json'),
    JSON.stringify(actions, null, 2),
    { mode: 0o600 },
  );
  // Recheck identity/state after backup, then remove only this exact target.
  const live = JSON.parse(docker('inspect', c.Id))[0];
  if (live.State.Running || live.Config.Labels?.['tnx.passenger'] !== marker)
    throw new Error('Target changed');
  docker('rm', c.Id);
  docker('volume', 'rm', name);
  row.state = 'ARCHIVED_AND_REMOVED';
  writeFileSync(
    join(output, 'manifest.json'),
    JSON.stringify(actions, null, 2),
    { mode: 0o600 },
  );
  console.log(JSON.stringify(row));
}
