import { sql, type Kysely } from 'kysely';
export async function up(db: Kysely<unknown>) {
  await sql`create table report.monitor_restriction (
    finding_id uuid primary key references report.monitor_finding(id),
    incident_id uuid not null unique,
    entity_id uuid not null references twin.mobility_entity(id),
    target_name text not null, actor_user_id uuid not null references auth.user_account(id),
    evidence jsonb not null, request_hash text not null, supporting_reference text not null,
    status text not null check(status in ('CLAIMED','APPLIED','RELEASED')),
    created_at timestamptz not null default now(),
    constraint monitor_restriction_evidence_check check(
      evidence->>'sourceClass'='ADMIN_FIELD_REVIEW' and evidence->>'evidenceType'='OBSERVED'
      and evidence->>'incidentType'='SERVICE_SUSPENSION' and evidence->>'operationalState'='UNAVAILABLE'
      and evidence->>'incidentId'=incident_id::text and evidence->'affectedEntityIds'=jsonb_build_array(entity_id::text)
      and (evidence->>'effectiveFrom')::timestamptz=(evidence->>'receivedAt')::timestamptz
      and (evidence->>'observedAt')::timestamptz <= (evidence->>'receivedAt')::timestamptz
      and (evidence->>'observedAt')::timestamptz >= (evidence->>'receivedAt')::timestamptz-interval '30 minutes'
      and (evidence->>'expiresAt')::timestamptz between (evidence->>'receivedAt')::timestamptz+interval '5 minutes' and (evidence->>'receivedAt')::timestamptz+interval '60 minutes'
    )
  )`.execute(db);
}
export async function down(db: Kysely<unknown>) {
  const r = await sql<{
    n: string;
  }>`select count(*)::text n from report.monitor_restriction`.execute(db);
  if (r.rows[0]?.n !== '0')
    throw new Error('MONITOR_RESTRICTIONS_REQUIRE_FORWARD_RECOVERY');
  await sql`drop table report.monitor_restriction`.execute(db);
}
