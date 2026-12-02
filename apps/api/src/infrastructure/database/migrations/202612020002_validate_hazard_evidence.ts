import { sql, type Kysely } from 'kysely';

// Completes validation deferred when the historical evidence contract was added.
// PostgreSQL refuses validation if legacy rows violate it; no data is rewritten.
export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`alter table disruption.event validate constraint disruption_event_hazard_evidence_check`.execute(
    database,
  );
}

export async function down(): Promise<void> {
  // Validation has no data/schema-shape rollback. Keep the existing CHECK valid.
}
