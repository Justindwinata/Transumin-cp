import type { PoolClient } from 'pg';

export async function insertTransJakartaStopReferences(
  client: PoolClient,
  transitVersion: string,
  provenance: string,
): Promise<void> {
  await client.query(
    `insert into meta.source_entity_reference (id, source_key, operator_key, source_dataset_version_id, external_reference, reference_type, canonical_entity_id, provenance_ref)
     select md5('ref:' || mobility_entity_id::text)::uuid, 'transjakarta-official-gtfs-static', 'TRANSJAKARTA', dataset_version_id, external_id, 'OFFICIAL_ID', mobility_entity_id, $2
     from (select mobility_entity_id,dataset_version_id,external_id from transit.station where dataset_version_id=$1::uuid union all select mobility_entity_id,dataset_version_id,external_id from transit.stop where dataset_version_id=$1::uuid) entities
     on conflict do nothing`,
    [transitVersion, provenance],
  );
}

export async function insertTransJakartaRouteReferences(
  client: PoolClient,
  transitVersion: string,
  provenance: string,
): Promise<void> {
  await client.query(
    `insert into meta.source_entity_reference (id, source_key, operator_key, source_dataset_version_id, external_reference, reference_type, canonical_entity_id, provenance_ref)
     select md5('route-id:' || r.mobility_entity_id::text)::uuid, 'transjakarta-official-gtfs-static', o.code, r.dataset_version_id, r.external_id, 'OFFICIAL_ID', r.mobility_entity_id, $2
     from transit.route r join transit.operator o on o.id=r.operator_id and o.dataset_version_id=r.dataset_version_id
     where r.dataset_version_id=$1::uuid
     union all
     select md5('route-code:' || r.mobility_entity_id::text)::uuid, 'transjakarta-official-gtfs-static', o.code, r.dataset_version_id, r.short_name, 'ROUTE_CODE', r.mobility_entity_id, $2
     from transit.route r join transit.operator o on o.id=r.operator_id and o.dataset_version_id=r.dataset_version_id
     where r.dataset_version_id=$1::uuid and nullif(btrim(r.short_name), '') is not null
     on conflict do nothing`,
    [transitVersion, provenance],
  );
}
