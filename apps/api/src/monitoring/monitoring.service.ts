import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { sql, type Kysely } from 'kysely';
import { DATABASE } from '../infrastructure/database/database.constants.js';
import {
  checksum,
  fetchBounded,
  parsePeta,
  parseJakarta,
  parseBnpbCatalog,
  parseWaze,
  wazeUrl,
  type FindingInput,
} from './monitoring-source.js';
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
type Finding = {
  id: string;
  status: string;
  revision: number;
  analyst_user_id: string | null;
  observed_at: Date;
  expires_at: Date;
};
const note = (v: unknown) =>
  typeof v === 'string' &&
  v.trim().length >= 3 &&
  v.trim().length <= 1000 &&
  ![...v].some(
    (c) => c.charCodeAt(0) < 32 && ![9, 10, 13].includes(c.charCodeAt(0)),
  )
    ? v.trim()
    : null;
@Injectable()
export class MonitoringService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private timer: ReturnType<typeof setInterval> | undefined;
  private initial: ReturnType<typeof setTimeout> | undefined;
  constructor(@Inject(DATABASE) private readonly db: Kysely<unknown>) {}
  onApplicationBootstrap() {
    if (
      process.env.ADMIN_FIELD_REVIEW_ENABLED !== 'true' ||
      process.env.MONITOR_AUTOSCAN_ENABLED !== 'true'
    )
      return;
    this.initial = setTimeout(() => {
      void this.scan(null, 'SCHEDULED').catch(() => {});
    }, 10000);
    this.initial.unref();
    this.timer = setInterval(() => {
      void this.scan(null, 'SCHEDULED').catch(() => {});
    }, this.interval() * 1000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
    clearTimeout(this.initial);
  }
  interval() {
    const n = Number(process.env.MONITOR_SCAN_INTERVAL_SECONDS ?? 120);
    return Number.isFinite(n)
      ? Math.max(60, Math.min(900, Math.floor(n)))
      : 120;
  }
  async scan(actor: string | null, trigger: 'MANUAL' | 'SCHEDULED' = 'MANUAL') {
    if (process.env.ADMIN_FIELD_REVIEW_ENABLED !== 'true')
      throw new ServiceUnavailableException('MONITOR_RUNTIME_NOT_CONFIGURED');
    return this.db.transaction().execute(async (tx) => {
      const lock = await sql<{
        locked: boolean;
      }>`select pg_try_advisory_xact_lock(721404,1201) locked`.execute(tx);
      if (!lock.rows[0]?.locked)
        throw new ConflictException('Analisis sedang berjalan.');
      const last = await sql<{
        recent: boolean;
      }>`select exists(select 1 from report.monitor_scan where started_at>now()-interval '30 seconds') recent`.execute(
        tx,
      );
      if (last.rows[0]?.recent)
        throw new ConflictException(
          'Tunggu 30 detik sebelum analisis berikutnya.',
        );
      const id = randomUUID();
      await sql`insert into report.monitor_scan(id,trigger_kind,actor_user_id)values(${id}::uuid,${trigger},${actor}::uuid)`.execute(
        tx,
      );
      const health: Record<string, unknown>[] = [];
      let inserted = 0;
      const collect = async (
        key: string,
        url: string,
        parse: (v: unknown, n: Date) => FindingInput[],
      ) => {
        try {
          const payload = await fetchBounded(url);
          const rows = parse(payload, new Date());
          const sourceRecords =
            key === 'PANTAU_BANJIR_JAKARTA'
              ? ((payload as { data: unknown[] | null }).data?.length ?? 0)
              : null;
          let count = 0;
          for (const row of rows) {
            const fingerprint = checksum([
              row.sourceKey,
              row.eventId,
              row.observedAt,
              checksum(row.evidence),
            ]);
            const saved =
              await sql`insert into report.monitor_finding(id,fingerprint,source_key,source_event_id,source_url,title,incident_type,location_name,geom,observed_at,expires_at,evidence_hash,evidence)
       values(${randomUUID()}::uuid,${fingerprint},${row.sourceKey},${row.eventId},${row.sourceUrl},${row.title},${row.kind},${row.location},ST_SetSRID(ST_MakePoint(${row.longitude},${row.latitude}),4326),${row.observedAt}::timestamptz,${row.expiresAt}::timestamptz,${checksum(row.evidence)},${JSON.stringify(row.evidence)}::jsonb)on conflict(fingerprint)do nothing`.execute(
                tx,
              );
            count += Number(saved.numAffectedRows ?? 0);
          }
          inserted += count;
          health.push({
            key,
            status: 'CONNECTED',
            received_at: new Date().toISOString(),
            received: rows.length,
            inserted: count,
            ...(sourceRecords === null
              ? {}
              : {
                  source_records: sourceRecords,
                  message:
                    sourceRecords > 0 && rows.length === 0
                      ? 'Catatan sumber tersedia, tetapi tidak ada observasi genangan yang lolos batas kesegaran 1 jam. Periksa pembaruan pada sumber.'
                      : 'Observasi wilayah RT; dampak layanan perlu diperiksa.',
                }),
          });
        } catch {
          health.push({
            key,
            status: 'UNAVAILABLE',
            received_at: new Date().toISOString(),
            message:
              'Sumber tidak dapat diperiksa; kondisi jalan tidak disimpulkan aman.',
          });
        }
      };
      await collect(
        'PETABENCANA',
        'https://api.petabencana.id/reports?geoformat=geojson&timeperiod=3600',
        parsePeta,
      );
      await collect(
        'PANTAU_BANJIR_JAKARTA',
        'https://sisteminformasibanjir.jakarta.go.id/api/jaki/banjir',
        parseJakarta,
      );
      let waze: string | null = null;
      try {
        waze = wazeUrl();
      } catch {
        health.push({ key: 'WAZE', status: 'CONFIGURATION_INVALID' });
      }
      if (waze) await collect('WAZE', waze, parseWaze);
      else if (!health.some((x) => x.key === 'WAZE'))
        health.push({
          key: 'WAZE',
          status: 'ACCESS_REQUIRED',
          message: 'Feed partner belum dihubungkan.',
        });
      // BNPB's CKAN API is an official, public catalog. It is not a live
      // incident feed, so retain only provenance/availability in scan health;
      // never promote catalog metadata to an operational finding.
      try {
        const catalog = parseBnpbCatalog(
          await fetchBounded(
            'https://data.bnpb.go.id/api/3/action/package_search?q=banjir&rows=50',
          ),
        );
        health.push({
          key: 'BNPB_CKAN',
          status: 'CONNECTED_CATALOG_ONLY',
          received_at: new Date().toISOString(),
          dataset_count: catalog.count,
          dataset_sample: catalog.datasets.slice(0, 10).map((x) => ({
            id: x.id,
            name: x.name,
            title: x.title,
            modified: x.modified,
            url: x.url,
          })),
          message:
            'Katalog BNPB terhubung. Dataset katalog tidak dipakai sebagai gangguan aktif tanpa feed kejadian dan verifikasi operator.',
        });
      } catch {
        health.push({
          key: 'BNPB_CKAN',
          status: 'UNAVAILABLE',
          message:
            'Katalog BNPB tidak dapat diperiksa; kondisi wilayah tidak disimpulkan aman.',
        });
      }
      health.push(
        {
          key: 'GOOGLE_MAPS',
          status: 'ACCESS_REQUIRED',
          message:
            'API lalu lintas belum dihubungkan; bukan feed penyebab insiden.',
        },
        {
          key: 'GOOGLE_MAPS_ROUTES',
          status: process.env.GOOGLE_MAPS_API_KEY
            ? 'CONFIGURED_NOT_SCANNED'
            : 'ACCESS_REQUIRED',
          message:
            'Routes API memerlukan API key dan billing; layanan ini menghitung rute, bukan sumber resmi kecelakaan/penutupan.',
        },
        {
          key: 'CNN_INDONESIA_UNOFFICIAL',
          status: 'SECONDARY_UNVERIFIED',
          message:
            'API CNN Indonesia yang diberikan bersifat tidak resmi; tidak dipakai untuk menerbitkan gangguan otomatis.',
        },
        {
          key: 'OFFICIAL_NEWS',
          status: 'ACCESS_REQUIRED',
          message: 'Feed berita dengan izin otomatisasi belum terdaftar.',
        },
        {
          key: 'TRANSIT_OPERATOR_STATUS',
          status: 'ACCESS_REQUIRED',
          message:
            'Status gangguan real-time TransJakarta, KAI Commuter, MRT Jakarta, LRT Jakarta/Jabodebek, dan Mikrotrans memerlukan feed operator resmi atau perjanjian akses; GTFS statis hanya jadwal/rute.',
        },
      );
      await sql`update report.monitor_scan set finished_at=clock_timestamp(),source_results=${JSON.stringify(health)}::jsonb where id=${id}::uuid`.execute(
        tx,
      );
      return { id, inserted, sources: health };
    });
  }
  async dashboard(admin: boolean) {
    const rows =
      await sql`select f.id,f.source_key,f.source_url,f.title,f.incident_type,f.location_name,ST_X(f.geom) longitude,ST_Y(f.geom) latitude,f.observed_at,f.received_at,f.expires_at,f.status,f.revision,f.analyst_note,f.public_message,f.published_until,f.evidence,
   (select jsonb_build_object('status',r.status,'target_name',r.target_name,'entity_id',r.entity_id,'incident_id',r.incident_id,'evidence_reference',r.supporting_reference,'observed_at',r.evidence->>'observedAt','reason',r.evidence->>'reason','valid_for_minutes',extract(epoch from ((r.evidence->>'expiresAt')::timestamptz-(r.evidence->>'effectiveFrom')::timestamptz))/60) from report.monitor_restriction r where r.finding_id=f.id) restriction,
   (f.expires_at<=now() or(f.published_until is not null and f.published_until<=now())) expired,
   (select coalesce(jsonb_agg(x),'[]'::jsonb)from(select distinct s.name from transit.stop s where ST_DWithin(s.geom::geography,f.geom::geography,250)order by s.name limit 8)x) nearby_stops
   from report.monitor_finding f where (${admin} or f.status<>'REJECTED') order by f.received_at desc,f.id limit 200`.execute(
        this.db,
      );
    const scans =
      await sql`select id,started_at,finished_at,trigger_kind,source_results from report.monitor_scan order by started_at desc limit 1`.execute(
        this.db,
      );
    return {
      findings: rows.rows,
      last_scan: scans.rows[0] ?? null,
      automatic: process.env.MONITOR_AUTOSCAN_ENABLED === 'true',
      interval_seconds: this.interval(),
      coverage:
        'Koridor Jabodetabek: 105.95–107.50 BT, 5.80–6.95 LS; cakupan temuan bergantung sumber.',
      limit: 200,
    };
  }
  async review(
    id: string,
    actor: string,
    action: string,
    body: { revision?: unknown; reason?: unknown; valid_for_minutes?: unknown },
    admin: boolean,
  ) {
    if (!body || typeof body !== 'object')
      throw new BadRequestException('Isian pemeriksaan wajib diisi.');
    const reason = note(body.reason);
    if (!UUID.test(id) || !reason || !Number.isInteger(body.revision))
      throw new BadRequestException('Alasan dan versi temuan wajib diisi.');
    const allowed = admin
      ? ['PUBLISH', 'REJECT', 'REVOKE']
      : ['SUBMIT', 'DISMISS'];
    if (!allowed.includes(action))
      throw new BadRequestException('Tindakan tidak tersedia untuk peran ini.');
    return this.db.transaction().execute(async (tx) => {
      const f = (
        await sql<Finding>`select * from report.monitor_finding where id=${id}::uuid for update`.execute(
          tx,
        )
      ).rows[0];
      if (!f) throw new NotFoundException('Temuan tidak ditemukan.');
      const claim =
        await sql`select finding_id from report.monitor_restriction where finding_id=${id}::uuid`.execute(
          tx,
        );
      if (claim.rows.length)
        throw new ConflictException(
          'Gunakan tindakan pembatasan layanan untuk keputusan ini.',
        );
      if (f.revision !== body.revision)
        throw new ConflictException('Temuan sudah berubah. Muat ulang.');
      if (
        ['SUBMIT', 'PUBLISH'].includes(action) &&
        (f.expires_at.getTime() <= Date.now() ||
          f.observed_at.getTime() > Date.now())
      )
        throw new ConflictException(
          'Bukti kedaluwarsa. Jalankan analisis lagi.',
        );
      const valid = Number(body.valid_for_minutes);
      if (
        (action === 'SUBMIT' && f.status !== 'NEW') ||
        (action === 'DISMISS' && f.status !== 'NEW') ||
        (['PUBLISH', 'REJECT'].includes(action) && f.status !== 'SUBMITTED') ||
        (action === 'REVOKE' && f.status !== 'PUBLISHED')
      )
        throw new ConflictException('Status temuan tidak sesuai.');
      if (
        action === 'PUBLISH' &&
        (actor === f.analyst_user_id ||
          typeof body.valid_for_minutes !== 'number' ||
          !Number.isInteger(valid) ||
          valid < 5 ||
          valid > 60 ||
          Date.now() + valid * 60000 > f.expires_at.getTime())
      )
        throw new BadRequestException(
          'Pemeriksa harus berbeda; masa tayang 5–60 menit dan tidak melewati expiry sumber.',
        );
      const status = (
        {
          SUBMIT: 'SUBMITTED',
          DISMISS: 'DISMISSED',
          PUBLISH: 'PUBLISHED',
          REJECT: 'REJECTED',
          REVOKE: 'REVOKED',
        } as Record<string, string>
      )[action]!;
      await sql`update report.monitor_finding set status=${status},revision=revision+1,
    analyst_user_id=case when ${!admin} then ${actor}::uuid else analyst_user_id end,
    analyst_note=case when ${!admin} then ${reason} else analyst_note end,
    admin_user_id=case when ${admin} then ${actor}::uuid else admin_user_id end,
    public_message=case when ${action === 'PUBLISH'} then ${reason} else public_message end,
    published_until=case when ${action === 'PUBLISH'} then now()+(${Number.isFinite(valid) ? valid : 0}*interval '1 minute') else published_until end
    where id=${id}::uuid`.execute(tx);
      await sql`insert into report.monitor_review(id,finding_id,actor_user_id,action,reason,revision)values(${randomUUID()}::uuid,${id}::uuid,${actor}::uuid,${action},${reason},${f.revision + 1})`.execute(
        tx,
      );
      return { id, status, revision: f.revision + 1 };
    });
  }
  async bulletins() {
    return (
      await sql`select id,title,incident_type,location_name,public_message,source_key,source_url,observed_at,published_until,(select target_name from report.monitor_restriction r where r.finding_id=report.monitor_finding.id and r.status='APPLIED') target_name,ST_X(geom) longitude,ST_Y(geom) latitude from report.monitor_finding where status='PUBLISHED' and observed_at<=now() and expires_at>now() and published_until>now() order by observed_at desc limit 100`.execute(
        this.db,
      )
    ).rows;
  }
}
