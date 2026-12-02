import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { sql, type Kysely } from 'kysely';
import { createDatabase } from '../infrastructure/database/database.client.js';
import { assertInvocationScratchDatabase } from '../infrastructure/database/scratch.guard.js';
import { migrateToLatest } from '../infrastructure/database/database.migrator.js';
import {
  INCIDENT_LIFECYCLE_PORT,
  type IncidentLifecyclePort,
} from '../operational-data/application/incident-lifecycle.port.js';
import { JourneyImpactService } from '../journey/application/journey-impact.service.js';
import { MonitoringRestrictionsService } from './monitoring-restrictions.service.js';
import { MonitoringService } from './monitoring.service.js';
import * as restrictionMigration from '../infrastructure/database/migrations/202612020001_monitor_restrictions.js';
import * as monitoringMigration from '../infrastructure/database/migrations/202612010001_operator_monitoring.js';
import { AuthService } from '../auth/auth.service.js';
import { NestFactory } from '@nestjs/core';
import type { AddressInfo } from 'node:net';
import { configureApplication } from '../application.js';
import { MonitoringModule } from './monitoring.module.js';
describe('SIMULASI UJI monitoring PostgreSQL/PostGIS workflow', () => {
  const db = createDatabase();
  const service = new MonitoringService(db as Kysely<unknown>);
  let analyst: string, admin: string;
  const insert = async (age = 5, expiry = 55) => {
    const id = randomUUID();
    await sql`insert into report.monitor_finding(id,fingerprint,source_key,source_event_id,source_url,title,incident_type,location_name,geom,observed_at,expires_at,evidence_hash,evidence)values(${id}::uuid,${id},'SIMULASI_UJI',${id},'https://example.test','SIMULASI UJI','FLOOD','SIMULASI UJI',ST_SetSRID(ST_MakePoint(106.82,-6.2),4326),now()-(${age}*interval '1 minute'),now()+(${expiry}*interval '1 minute'),${'a'.repeat(64)},'{"label":"SIMULASI UJI"}')`.execute(
      db,
    );
    return id;
  };
  before(async () => {
    await assertInvocationScratchDatabase(db);
    await migrateToLatest(db);
    await restrictionMigration.down(db as Kysely<unknown>);
    await monitoringMigration.down(db as Kysely<unknown>);
    await monitoringMigration.up(db as Kysely<unknown>);
    await restrictionMigration.up(db as Kysely<unknown>);
    const auth = new AuthService(db as Kysely<unknown>);
    analyst = (
      await auth.provision(
        'analyst-' + randomUUID() + '@sample.test',
        'SAMPLE-Analyst-123',
        ['RESEARCHER_OPERATOR'],
      )
    ).id;
    admin = (
      await auth.provision(
        'admin-' + randomUUID() + '@sample.test',
        'SAMPLE-Admin-123',
        ['ADMIN'],
      )
    ).id;
  });
  after(async () => {
    service.onModuleDestroy();
    await db.destroy();
  });
  it('hazard evidence CHECK is validated after the forward migration', async () => {
    const result = await sql<{
      convalidated: boolean;
    }>`select convalidated from pg_constraint where conrelid='disruption.event'::regclass and conname='disruption_event_hazard_evidence_check'`.execute(
      db,
    );
    assert.equal(result.rows[0]?.convalidated, true);
  });
  it('new/submitted never public; independent admin publishes, expiry/revoke hides', async () => {
    const id = await insert();
    assert.equal((await service.bulletins()).length, 0);
    await service.review(
      id,
      analyst,
      'SUBMIT',
      { revision: 1, reason: 'SIMULASI UJI diperiksa' },
      false,
    );
    assert.equal((await service.bulletins()).length, 0);
    await assert.rejects(() =>
      service.review(
        id,
        analyst,
        'PUBLISH',
        { revision: 2, reason: 'SIMULASI UJI', valid_for_minutes: 5 },
        true,
      ),
    );
    await service.review(
      id,
      admin,
      'PUBLISH',
      { revision: 2, reason: 'SIMULASI UJI informasi', valid_for_minutes: 5 },
      true,
    );
    assert.equal((await service.bulletins()).length, 1);
    await assert.rejects(() =>
      service.review(
        id,
        admin,
        'REVOKE',
        { revision: 2, reason: 'SIMULASI UJI' },
        true,
      ),
    );
    await sql`update report.monitor_finding set published_until=now()-interval '1 second' where id=${id}::uuid`.execute(
      db,
    );
    assert.equal((await service.bulletins()).length, 0);
    await service.review(
      id,
      admin,
      'REVOKE',
      { revision: 3, reason: 'SIMULASI UJI dicabut' },
      true,
    );
    assert.equal((await service.bulletins()).length, 0);
    const journal =
      await sql`select * from report.monitor_review where finding_id=${id}::uuid`.execute(
        db,
      );
    assert.equal(journal.rows.length, 3);
  });
  it('rejects expired evidence, wrong transitions, invalid duration and role actions', async () => {
    const stale = await insert(70, -10);
    await assert.rejects(() =>
      service.review(
        stale,
        analyst,
        'SUBMIT',
        { revision: 1, reason: 'SIMULASI UJI' },
        false,
      ),
    );
    const id = await insert();
    await assert.rejects(() =>
      service.review(
        id,
        admin,
        'PUBLISH',
        { revision: 1, reason: 'SIMULASI UJI', valid_for_minutes: 5 },
        true,
      ),
    );
    await assert.rejects(() =>
      service.review(
        id,
        analyst,
        'PUBLISH',
        { revision: 1, reason: 'SIMULASI UJI', valid_for_minutes: 5 },
        false,
      ),
    );
    await service.review(
      id,
      analyst,
      'SUBMIT',
      { revision: 1, reason: 'SIMULASI UJI' },
      false,
    );
    for (const minutes of [4, 61, NaN, '5'])
      await assert.rejects(() =>
        service.review(
          id,
          admin,
          'PUBLISH',
          { revision: 2, reason: 'SIMULASI UJI', valid_for_minutes: minutes },
          true,
        ),
      );
    await service.review(
      id,
      admin,
      'REJECT',
      { revision: 2, reason: 'SIMULASI UJI bukti tidak cukup' },
      true,
    );
  });
  it('PostGIS nearby list is bounded and never declares closure', async () => {
    await assert.rejects(
      () => monitoringMigration.down(db as Kysely<unknown>),
      /FORWARD_RECOVERY/,
    );
    const d = await service.dashboard(true);
    assert.ok(d.findings.length >= 1);
    assert.ok(
      d.findings.every((r) =>
        Array.isArray((r as { nearby_stops: unknown }).nearby_stops),
      ),
    );
  });
  it('SIMULASI UJI: reviewed route restriction reaches canonical incident/state; retry does not extend and release restores', async () => {
    const source = randomUUID(),
      version = randomUUID(),
      route = randomUUID(),
      entity = randomUUID(),
      operator = randomUUID(),
      snapshot = randomUUID();
    await sql`insert into meta.dataset_source(id,source_key,name,provider,source_type,verification_status) values(${source}::uuid,${'monitor-test-' + source},'SIMULASI UJI','Test','SYNTHETIC_TEST','VERIFIED')`.execute(
      db,
    );
    await sql`insert into meta.dataset_version(id,source_id,version_label,checksum_sha256,retrieved_at,raw_path_ref,manifest_path,validation_status)values(${version}::uuid,${source}::uuid,'SIMULASI UJI',${'c'.repeat(64)},now(),'fixture:SIMULATED','fixture:SIMULATED','VALID')`.execute(
      db,
    );
    await sql`insert into twin.mobility_entity(id,entity_type,creation_dataset_version_id)values(${entity}::uuid,'ROUTE',${version}::uuid)`.execute(
      db,
    );
    await sql`insert into transit.operator(id,dataset_version_id,external_id,code,name,mode_group) values(${operator}::uuid,${version}::uuid,'SIMULASI_UJI','SIMULASI_UJI','SIMULASI UJI','BUS')`.execute(
      db,
    );
    await sql`insert into transit.route(id,mobility_entity_id,dataset_version_id,operator_id,external_id,short_name,long_name,mode)values(${route}::uuid,${entity}::uuid,${version}::uuid,${operator}::uuid,'SIMULASI_UJI','TEST','SIMULASI UJI layanan','BUS')`.execute(
      db,
    );
    await sql`insert into twin.network_snapshot(id,transit_dataset_version_id,spatial_dataset_version_id,processing_version,state_cutoff_at,manifest_ref,content_hash,status,finalized_at)values(${snapshot}::uuid,${version}::uuid,${version}::uuid,'SIMULASI_UJI',now(),'fixture:SIMULATED',${'d'.repeat(64)},'FINALIZED',now())`.execute(
      db,
    );
    const app = await NestFactory.create(MonitoringModule, { logger: false });
    await app.init();
    try {
      const restrictions = app.get(MonitoringRestrictionsService);
      assert.equal((await restrictions.targets('TEST'))[0]?.id, entity);
      assert.equal((await restrictions.targets('')).length, 0);
      const id = await insert();
      const body = {
        revision: 2,
        reason: 'SIMULASI UJI layanan terhenti',
        entity_id: entity,
        evidence_reference: 'SIMULASI UJI pemeriksaan layanan',
        observed_at: new Date().toISOString(),
        valid_for_minutes: 5,
        confirmed: true,
      };
      await assert.rejects(() => restrictions.restrict(id, admin, body));
      await service.review(
        id,
        analyst,
        'SUBMIT',
        { revision: 1, reason: 'SIMULASI UJI diperiksa' },
        false,
      );
      await assert.rejects(() => restrictions.restrict(id, analyst, body));
      await assert.rejects(() =>
        restrictions.restrict(id, admin, { ...body, confirmed: false }),
      );
      await assert.rejects(() =>
        restrictions.restrict(id, admin, { ...body, entity_id: randomUUID() }),
      );
      await assert.rejects(() =>
        restrictions.restrict(id, admin, {
          ...body,
          observed_at: new Date(Date.now() - 31 * 60000).toISOString(),
        }),
      );
      await assert.rejects(() =>
        restrictions.restrict(id, admin, { ...body, valid_for_minutes: 61 }),
      );
      const result = await restrictions.restrict(id, admin, body);
      const incident = (
        await sql<{
          lifecycle_status: string;
          expires_at: Date;
        }>`select lifecycle_status,expires_at from disruption.operational_incident where id=${result.incident_id}::uuid`.execute(
          db,
        )
      ).rows[0]!;
      assert.equal(incident.lifecycle_status, 'VERIFIED_ACTIVE');
      assert.equal(
        (
          await sql<{
            state: string;
          }>`select operational_state state from twin.mobility_state where mobility_entity_id=${entity}::uuid`.execute(
            db,
          )
        ).rows[0]?.state,
        'UNAVAILABLE',
      );
      assert.ok(
        (await service.bulletins()).some(
          (r) => (r as { id: string }).id === id,
        ),
      );
      assert.equal((await restrictions.restrict(id, admin, body)).replay, true);
      assert.equal(
        (
          await sql<{
            expires_at: Date;
          }>`select expires_at from disruption.operational_incident where id=${result.incident_id}::uuid`.execute(
            db,
          )
        ).rows[0]?.expires_at.getTime(),
        incident.expires_at.getTime(),
      );
      await assert.rejects(() =>
        restrictions.restrict(id, admin, {
          ...body,
          reason: 'SIMULASI UJI bukti berubah',
        }),
      );
      await assert.rejects(() =>
        service.review(
          id,
          admin,
          'REVOKE',
          { revision: 3, reason: 'SIMULASI UJI' },
          true,
        ),
      );
      await assert.rejects(() =>
        restrictions.release(id, admin, {
          revision: 2,
          reason: 'SIMULASI UJI',
        }),
      );
      await restrictions.release(id, admin, {
        revision: 3,
        reason: 'SIMULASI UJI dipulihkan',
      });
      assert.equal(
        (
          await sql<{
            s: string;
          }>`select lifecycle_status s from disruption.operational_incident where id=${result.incident_id}::uuid`.execute(
            db,
          )
        ).rows[0]?.s,
        'RETRACTED',
      );
      assert.ok(
        !(await service.bulletins()).some(
          (r) => (r as { id: string }).id === id,
        ),
      );
      assert.equal(
        (
          await restrictions.release(id, admin, {
            revision: 3,
            reason: 'SIMULASI UJI dipulihkan',
          })
        ).replay,
        true,
      );
      const pendingId = await insert();
      await service.review(
        pendingId,
        analyst,
        'SUBMIT',
        { revision: 1, reason: 'SIMULASI UJI pending' },
        false,
      );
      const lifecycle = app.get<IncidentLifecyclePort>(INCIDENT_LIFECYCLE_PORT);
      const failing = new MonitoringRestrictionsService(
        db as Kysely<unknown>,
        {
          ingest: async () => {
            throw new Error('SIMULASI UJI injected outage after durable claim');
          },
          get: lifecycle.get.bind(lifecycle),
          transition: lifecycle.transition.bind(lifecycle),
        },
        app.get(JourneyImpactService),
      );
      await assert.rejects(
        () => failing.restrict(pendingId, admin, body),
        /injected outage/,
      );
      assert.equal(
        (
          await sql<{
            status: string;
          }>`select status from report.monitor_restriction where finding_id=${pendingId}::uuid`.execute(
            db,
          )
        ).rows[0]?.status,
        'CLAIMED',
      );
      await assert.rejects(() =>
        service.review(
          pendingId,
          admin,
          'REJECT',
          { revision: 2, reason: 'SIMULASI UJI bypass' },
          true,
        ),
      );
      await restrictions.release(pendingId, admin, {
        revision: 2,
        reason: 'SIMULASI UJI cancelled pending claim',
      });
      await assert.rejects(() => restrictions.restrict(pendingId, admin, body));
      await assert.rejects(() =>
        restrictions.restrict(pendingId, admin, null as never),
      );
      await assert.rejects(() =>
        restrictions.release(pendingId, admin, null as never),
      );
      const retryId = await insert();
      await service.review(
        retryId,
        analyst,
        'SUBMIT',
        { revision: 1, reason: 'SIMULASI UJI retry' },
        false,
      );
      await assert.rejects(
        () => failing.restrict(retryId, admin, body),
        /injected outage/,
      );
      const claimed = (
        await sql<{
          evidence: { expiresAt: string };
        }>`select evidence from report.monitor_restriction where finding_id=${retryId}::uuid`.execute(
          db,
        )
      ).rows[0]!;
      await restrictions.restrict(retryId, admin, body);
      assert.equal(
        (
          await sql<{
            evidence: { expiresAt: string };
          }>`select evidence from report.monitor_restriction where finding_id=${retryId}::uuid`.execute(
            db,
          )
        ).rows[0]?.evidence.expiresAt,
        claimed.evidence.expiresAt,
      );
      await restrictions.release(retryId, admin, {
        revision: 3,
        reason: 'SIMULASI UJI retry cleanup',
      });
      await assert.rejects(
        () => restrictionMigration.down(db as Kysely<unknown>),
        /FORWARD_RECOVERY/,
      );
    } finally {
      await app.close();
    }
  });
  it('HTTP roles deny anonymous/passenger, reserve scan for Analyst, and fail closed outside review runtime', async () => {
    process.env.ADMIN_FIELD_REVIEW_ENABLED = 'true';
    process.env.MONITOR_AUTOSCAN_ENABLED = 'false';
    const app = await NestFactory.create(MonitoringModule, { logger: false });
    configureApplication(app);
    await app.listen(0, '127.0.0.1');
    const base =
      'http://127.0.0.1:' +
      String((app.getHttpServer().address() as AddressInfo).port) +
      '/api/v1';
    const auth = app.get(AuthService);
    const token = async (
      role: 'ADMIN' | 'RESEARCHER_OPERATOR' | 'PASSENGER',
    ) => {
      const email = role.toLowerCase() + '-' + randomUUID() + '@sample.test';
      await auth.provision(email, 'SAMPLE-Monitor-123', [role]);
      return (await auth.login(email, 'SAMPLE-Monitor-123', '127.0.0.1')).token;
    };
    try {
      const a = await token('RESEARCHER_OPERATOR'),
        d = await token('ADMIN'),
        p = await token('PASSENGER');
      assert.equal((await fetch(base + '/monitoring')).status, 401);
      assert.equal(
        (
          await fetch(base + '/monitoring', {
            headers: { authorization: 'Bearer ' + p },
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await fetch(base + '/monitoring', {
            headers: { authorization: 'Bearer ' + a },
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await fetch(base + '/monitoring/scan', {
            method: 'POST',
            headers: {
              authorization: 'Bearer ' + d,
              'content-type': 'application/json',
            },
            body: '{}',
          })
        ).status,
        403,
      );
      const id = await insert();
      assert.equal(
        (
          await fetch(base + '/monitoring/' + id + '/publish', {
            method: 'POST',
            headers: {
              authorization: 'Bearer ' + a,
              'content-type': 'application/json',
            },
            body: JSON.stringify({
              revision: 1,
              reason: 'SIMULASI UJI',
              valid_for_minutes: 5,
            }),
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await fetch(base + '/monitoring/' + id + '/submit', {
            method: 'POST',
            headers: {
              authorization: 'Bearer ' + d,
              'content-type': 'application/json',
            },
            body: JSON.stringify({ revision: 1, reason: 'SIMULASI UJI' }),
          })
        ).status,
        400,
      );
      process.env.ADMIN_FIELD_REVIEW_ENABLED = 'false';
      assert.equal((await fetch(base + '/monitoring-bulletins')).status, 503);
      assert.equal(
        (
          await fetch(base + '/monitoring', {
            headers: { authorization: 'Bearer ' + a },
          })
        ).status,
        503,
      );
    } finally {
      await app.close();
      delete process.env.ADMIN_FIELD_REVIEW_ENABLED;
      delete process.env.MONITOR_AUTOSCAN_ENABLED;
    }
  });
});
