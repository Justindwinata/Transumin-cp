import { sql, type Kysely } from 'kysely';
export async function up(db: Kysely<unknown>) {
  await sql`create table report.monitor_scan (
    id uuid primary key, started_at timestamptz not null default now(), finished_at timestamptz,
    trigger_kind text not null check(trigger_kind in ('MANUAL','SCHEDULED')),
    source_results jsonb not null default '[]', actor_user_id uuid references auth.user_account(id)
  )`.execute(db);
  await sql`create table report.monitor_finding (
    id uuid primary key, fingerprint text not null unique, source_key text not null,
    source_event_id text not null, source_url text not null, title text not null,
    incident_type text not null, location_name text not null,
    geom geometry(Point,4326) not null, observed_at timestamptz not null,
    received_at timestamptz not null default now(), expires_at timestamptz not null,
    evidence_hash text not null, evidence jsonb not null,
    status text not null default 'NEW' check(status in ('NEW','SUBMITTED','PUBLISHED','REJECTED','DISMISSED','REVOKED')),
    analyst_user_id uuid references auth.user_account(id), admin_user_id uuid references auth.user_account(id),
    analyst_note text, public_message text, published_until timestamptz,
    revision integer not null default 1 check(revision>0),
    constraint monitor_time_check check(expires_at>observed_at),
    constraint monitor_point_check check(ST_X(geom) between 105.95 and 107.5 and ST_Y(geom) between -6.95 and -5.8),
    constraint monitor_publish_check check(status<>'PUBLISHED' or (admin_user_id is not null and analyst_user_id is not null and admin_user_id<>analyst_user_id and published_until is not null and published_until<=expires_at and public_message is not null))
  )`.execute(db);
  await sql`create index monitor_finding_geom_idx on report.monitor_finding using gist(geom)`.execute(
    db,
  );
  await sql`create index monitor_finding_queue_idx on report.monitor_finding(status,received_at desc)`.execute(
    db,
  );
  await sql`create table report.monitor_review (
    id uuid primary key, finding_id uuid not null references report.monitor_finding(id),
    actor_user_id uuid not null references auth.user_account(id), action text not null,
    reason text not null, created_at timestamptz not null default now(), revision integer not null,
    unique(finding_id,revision)
  )`.execute(db);
}
export async function down(db: Kysely<unknown>) {
  const { rows } = await sql<{
    count: string;
  }>`select count(*)::text count from report.monitor_finding`.execute(db);
  if (rows[0]?.count !== '0')
    throw new Error('MONITORING_DOWNGRADE_REQUIRES_FORWARD_RECOVERY');
  await sql`drop table report.monitor_review`.execute(db);
  await sql`drop table report.monitor_finding`.execute(db);
  await sql`drop table report.monitor_scan`.execute(db);
}
