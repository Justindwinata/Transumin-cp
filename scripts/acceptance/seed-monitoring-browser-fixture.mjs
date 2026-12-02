// SIMULASI UJI only: refuses any DB except the ownership-marked browser scratch.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const log = process.argv[2];
const id = process.argv[3] ?? 'f0420e71-3c3c-4bbb-8c7a-483610c4ab13';
if (
  !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    id,
  )
)
  throw new Error('Fixture UUID required');
if (!log) throw new Error('Owned browser runtime log required');
const entries = readFileSync(log, 'utf8')
  .split('\n')
  .flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
if (!entries.some((x) => x.status === 'LOCAL_PASSENGER_READY'))
  throw new Error('Runtime has not completed readiness/restore verification');
const item = entries.find((x) => x.container && x.marker);
if (
  !item ||
  !/^tnx_cp2:[0-9a-f-]{36}$/.test(item.marker) ||
  item.container !== 'tnx-passenger-' + item.marker.slice(8)
)
  throw new Error('Unexpected scratch identity');
const db = item.marker.replace('tnx_cp2:', 'tnx_cp2_').replaceAll('-', '');
const query = (sql) =>
  execFileSync(
    'docker',
    [
      'exec',
      '-u',
      'postgres',
      item.container,
      'psql',
      '-X',
      '-At',
      '-v',
      'ON_ERROR_STOP=1',
      '-d',
      db,
      '-c',
      sql,
    ],
    { encoding: 'utf8', timeout: 10000 },
  );
const marker = query(
  "select shobj_description(oid,'pg_database') from pg_database where datname=current_database()",
).trim();
if (marker !== item.marker)
  throw new Error('Database ownership marker mismatch');
query(`insert into report.monitor_finding(id,fingerprint,source_key,source_event_id,source_url,title,incident_type,location_name,geom,observed_at,expires_at,evidence_hash,evidence)
values('${id}','SIMULASI-UJI-${id}','SIMULASI_UJI','SIMULASI-UJI-${id}','https://example.test','SIMULASI UJI pemeriksaan berjenjang #${id.slice(0, 8)}','FLOOD','SIMULASI UJI — Gambir',ST_SetSRID(ST_MakePoint(106.83,-6.176),4326),now()-interval '1 minute',now()+interval '59 minutes',repeat('a',64),'{"label":"SIMULASI UJI, bukan kejadian nyata","source":"browser acceptance fixture"}')`);
console.log(
  JSON.stringify({
    status: 'SIMULASI_UJI_SEEDED',
    scope: 'owned scratch only',
    id,
  }),
);
