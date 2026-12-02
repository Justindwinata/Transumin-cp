import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { sql, type Kysely } from 'kysely';
import { DATABASE } from '../infrastructure/database/database.constants.js';
import {
  INCIDENT_LIFECYCLE_PORT,
  type IncidentLifecyclePort,
} from '../operational-data/application/incident-lifecycle.port.js';
import type { IncidentEvidenceInput } from '../operational-data/domain/hazard-incident.js';
import { JourneyImpactService } from '../journey/application/journey-impact.service.js';
import { stableUuid } from '../spatial/domain/spatial-identity.js';
import { checksum } from './monitoring-source.js';
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const text = (v: unknown): v is string =>
  typeof v === 'string' &&
  v.trim().length >= 3 &&
  v.length <= 1000 &&
  ![...v].some(
    (c) => c.charCodeAt(0) < 32 && ![9, 10, 13].includes(c.charCodeAt(0)),
  );
export type RestrictionBody = {
  revision?: unknown;
  reason?: unknown;
  entity_id?: unknown;
  evidence_reference?: unknown;
  observed_at?: unknown;
  valid_for_minutes?: unknown;
  confirmed?: unknown;
};
type Claim = {
  finding_id: string;
  incident_id: string;
  entity_id: string;
  target_name: string;
  actor_user_id: string;
  evidence: IncidentEvidenceInput;
  request_hash: string;
  status: string;
};
@Injectable()
export class MonitoringRestrictionsService {
  constructor(
    @Inject(DATABASE) private readonly db: Kysely<unknown>,
    @Inject(INCIDENT_LIFECYCLE_PORT)
    private readonly lifecycle: IncidentLifecyclePort,
    @Inject(JourneyImpactService)
    private readonly impacts: JourneyImpactService,
  ) {}
  async targets(query: string) {
    if (
      typeof query !== 'string' ||
      query.trim().length < 2 ||
      query.length > 80
    )
      return [];
    // Only canonical routes in the current finalized transit snapshot. No guessed IDs.
    return (
      await sql<{
        id: string;
        name: string;
        mode: 'TRANSJAKARTA' | 'MIKROTRANS';
      }>`select r.mobility_entity_id id,
      concat_ws(' · ',r.short_name,r.long_name) name,
      case when r.description='Mikrotrans' then 'MIKROTRANS' else 'TRANSJAKARTA' end mode
      from transit.route r join twin.mobility_entity e on e.id=r.mobility_entity_id
      where r.active and e.retired_at is null and r.dataset_version_id=(select transit_dataset_version_id from twin.network_snapshot where status='FINALIZED' order by created_at desc,id limit 1)
      and position(lower(${query.trim()}) in lower(concat_ws(' ',r.short_name,r.long_name)))>0
      order by r.short_name,r.id limit 30`.execute(this.db)
    ).rows;
  }
  async restrict(id: string, actor: string, b: RestrictionBody) {
    if (
      !b ||
      typeof b !== 'object' ||
      Array.isArray(b) ||
      !UUID.test(id) ||
      !UUID.test(actor) ||
      typeof b.entity_id !== 'string' ||
      !UUID.test(b.entity_id) ||
      !text(b.reason) ||
      !text(b.evidence_reference) ||
      typeof b.observed_at !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(b.observed_at) ||
      !Number.isFinite(Date.parse(b.observed_at)) ||
      typeof b.valid_for_minutes !== 'number' ||
      !Number.isInteger(b.valid_for_minutes) ||
      b.valid_for_minutes < 5 ||
      b.valid_for_minutes > 60 ||
      b.confirmed !== true ||
      !Number.isInteger(b.revision)
    )
      throw new BadRequestException(
        'Pilih layanan, bukti dampak layanan, waktu observasi, durasi 5–60 menit dan konfirmasi pemeriksaan.',
      );
    const hash = checksum([
      actor,
      b.entity_id,
      b.reason,
      b.evidence_reference,
      b.observed_at,
      b.valid_for_minutes,
    ]);
    const claim = await this.db.transaction().execute(async (tx) => {
      const f = (
        await sql<{
          revision: number;
          status: string;
          analyst_user_id: string | null;
          expires_at: Date;
        }>`select revision,status,analyst_user_id,expires_at from report.monitor_finding where id=${id}::uuid for update`.execute(
          tx,
        )
      ).rows[0];
      if (!f) throw new NotFoundException('Temuan tidak ditemukan.');
      const previous = (
        await sql<Claim>`select * from report.monitor_restriction where finding_id=${id}::uuid`.execute(
          tx,
        )
      ).rows[0];
      if (previous) {
        if (previous.request_hash !== hash || previous.status === 'RELEASED')
          throw new ConflictException(
            'Keputusan sudah tercatat dengan bukti berbeda atau sudah diakhiri.',
          );
        return previous;
      }
      if (
        f.revision !== b.revision ||
        f.status !== 'SUBMITTED' ||
        f.analyst_user_id === actor
      )
        throw new ConflictException(
          'Perlu pemeriksaan Analyst dan Admin yang berbeda; muat ulang temuan.',
        );
      const now = new Date(),
        observed = Date.parse(b.observed_at as string),
        duration = b.valid_for_minutes as number;
      if (
        observed > now.getTime() ||
        now.getTime() - observed > 30 * 60000 ||
        f.expires_at.getTime() < now.getTime() + duration * 60000
      )
        throw new BadRequestException(
          'Bukti harus dari 30 menit terakhir; durasi tidak boleh melewati kesegaran temuan.',
        );
      // Search is literal, so use a bounded canonical lookup independent of UI search.
      const row = (
        await sql<{
          id: string;
          name: string;
          mode: 'TRANSJAKARTA' | 'MIKROTRANS';
        }>`select r.mobility_entity_id id,concat_ws(' · ',r.short_name,r.long_name) name,
        case when r.description='Mikrotrans' then 'MIKROTRANS' else 'TRANSJAKARTA' end mode from transit.route r join twin.mobility_entity e on e.id=r.mobility_entity_id
        where r.mobility_entity_id=${b.entity_id}::uuid and r.active and e.retired_at is null and r.dataset_version_id=(select transit_dataset_version_id from twin.network_snapshot where status='FINALIZED' order by created_at desc,id limit 1)`.execute(
          tx,
        )
      ).rows[0];
      if (!row)
        throw new BadRequestException(
          'Layanan tidak tersedia dalam jaringan aktif.',
        );
      const evidence: IncidentEvidenceInput = {
        incidentId: stableUuid('monitor-restriction', id),
        incidentType: 'SERVICE_SUSPENSION',
        affectedEntityIds: [row.id],
        affectedModes: [row.mode],
        operationalState: 'UNAVAILABLE',
        sourceClass: 'ADMIN_FIELD_REVIEW',
        sourceId: id,
        sourceAuthority: 'ADMIN_FIELD_REVIEW',
        sourceChannel: 'ADMIN_REVIEW',
        evidenceType: 'OBSERVED',
        sourceClassification: 'UNKNOWN',
        observedAt: new Date(observed).toISOString(),
        effectiveFrom: now.toISOString(),
        expiresAt: new Date(now.getTime() + duration * 60000).toISOString(),
        receivedAt: now.toISOString(),
        reason: b.reason as string,
        provenanceRef: `admin-field-review:admin:${actor}:monitor:${id}`,
        rawReference: `monitor:${id}`,
        supportingHazardEventId: null,
      };
      await sql`insert into report.monitor_restriction(finding_id,incident_id,entity_id,target_name,actor_user_id,evidence,request_hash,supporting_reference,status)values(${id}::uuid,${evidence.incidentId}::uuid,${row.id}::uuid,${row.name},${actor}::uuid,${JSON.stringify(evidence)}::jsonb,${hash},${b.evidence_reference as string},'CLAIMED')`.execute(
        tx,
      );
      return {
        finding_id: id,
        incident_id: evidence.incidentId,
        entity_id: row.id,
        target_name: row.name,
        actor_user_id: actor,
        evidence,
        request_hash: hash,
        status: 'CLAIMED',
      };
    });
    if (claim.status === 'APPLIED')
      return {
        id,
        incident_id: claim.incident_id,
        status: 'PUBLISHED',
        replay: true,
      };
    // Durable evidence claim survives network/process failures. Retry ingests the exact same evidence.
    await this.lifecycle.ingest(claim.evidence, 'VERIFIED', new Date());
    await this.impacts.whenIdle();
    await this.db.transaction().execute(async (tx) => {
      const locked = (
        await sql<{
          status: string;
          revision: number;
        }>`select status,revision from report.monitor_finding where id=${id}::uuid for update`.execute(
          tx,
        )
      ).rows[0]!;
      const state = (
        await sql<{
          status: string;
        }>`select status from report.monitor_restriction where finding_id=${id}::uuid`.execute(
          tx,
        )
      ).rows[0];
      if (state?.status === 'RELEASED')
        throw new ConflictException('Pembatasan sudah dicabut.');
      if (locked.status === 'PUBLISHED') return;
      await sql`update report.monitor_finding set status='PUBLISHED',admin_user_id=${actor}::uuid,public_message=${claim.target_name + ' · ' + claim.evidence.reason},published_until=${claim.evidence.expiresAt}::timestamptz,revision=revision+1 where id=${id}::uuid`.execute(
        tx,
      );
      await sql`update report.monitor_restriction set status='APPLIED' where finding_id=${id}::uuid`.execute(
        tx,
      );
      await sql`insert into report.monitor_review(id,finding_id,actor_user_id,action,reason,revision)values(${randomUUID()}::uuid,${id}::uuid,${actor}::uuid,'RESTRICT',${claim.evidence.reason},${locked.revision + 1})`.execute(
        tx,
      );
    });
    return {
      id,
      incident_id: claim.incident_id,
      status: 'PUBLISHED',
      replay: false,
    };
  }
  async release(id: string, actor: string, b: RestrictionBody) {
    if (
      !b ||
      typeof b !== 'object' ||
      Array.isArray(b) ||
      !UUID.test(id) ||
      !UUID.test(actor) ||
      !text(b.reason) ||
      !Number.isInteger(b.revision)
    )
      throw new BadRequestException('Alasan dan versi diperlukan.');
    // Serialize release/retry across processes, including lifecycle writes on another connection.
    return this.db.transaction().execute(async (tx) => {
      const f = (
        await sql<{
          revision: number;
          status: string;
        }>`select revision,status from report.monitor_finding where id=${id}::uuid for update`.execute(
          tx,
        )
      ).rows[0];
      const c = (
        await sql<Claim>`select * from report.monitor_restriction where finding_id=${id}::uuid`.execute(
          tx,
        )
      ).rows[0];
      if (!f || !c) throw new NotFoundException('Pembatasan tidak ditemukan.');
      if (c.status === 'RELEASED')
        return { id, status: 'REVOKED', replay: true };
      if (
        f.revision !== b.revision ||
        !['CLAIMED', 'APPLIED'].includes(c.status)
      )
        throw new ConflictException('Muat ulang keputusan.');
      const projection = await this.lifecycle.get(c.incident_id);
      if (projection?.lifecycleStatus === 'VERIFIED_ACTIVE')
        await this.lifecycle.transition({
          incidentId: c.incident_id,
          toStatus: 'RETRACTED',
          changedAt: new Date().toISOString(),
          reason: b.reason as string,
          provenanceRef: `admin-field-review:admin:${actor}:monitor:${id}`,
        });
      await this.impacts.whenIdle();
      await sql`update report.monitor_restriction set status='RELEASED' where finding_id=${id}::uuid`.execute(
        tx,
      );
      await sql`update report.monitor_finding set status='REVOKED',revision=revision+1 where id=${id}::uuid`.execute(
        tx,
      );
      await sql`insert into report.monitor_review(id,finding_id,actor_user_id,action,reason,revision)values(${randomUUID()}::uuid,${id}::uuid,${actor}::uuid,'RELEASE',${b.reason as string},${f.revision + 1})`.execute(
        tx,
      );
      return { id, status: 'REVOKED', replay: false };
    });
  }
}
