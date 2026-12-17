"""Build the local POI index from the pinned Geofabrik Java archive using pyosmium."""
import hashlib
import json
import math
import re
import unicodedata
from pathlib import Path

import osmium

ROOT = Path(__file__).resolve().parents[2]
SOURCE = 'data/manifests/PHASE-2A-SPATIAL-SNAPSHOT.json'
ENVELOPE = {'west': 105.95, 'south': -6.95, 'east': 107.50, 'north': -5.80}
INDEX = '.local/geocoder/jabodetabek-places.json'


def inside(lon, lat):
    return ENVELOPE['west'] <= lon <= ENVELOPE['east'] and ENVELOPE['south'] <= lat <= ENVELOPE['north']


def classify(tags):
    if (tags.get('access') in {'private', 'no'} or tags.get('disused') == 'yes'
            or tags.get('abandoned') == 'yes' or 'public_transport' in tags
            or 'railway' in tags or tags.get('highway') == 'bus_stop'
            or tags.get('amenity') in {'bus_station', 'ferry_terminal'}):
        return None
    address = tags.get('addr:full')
    if not address and tags.get('addr:street') and tags.get('addr:housenumber'):
        address = f"{tags['addr:street']} {tags['addr:housenumber']}"
    name = tags.get('name') or tags.get('brand')
    if address:
        return 'ADDRESS', ' · '.join(dict.fromkeys(filter(None, [name, address, tags.get('addr:city')])))
    if name and any(tags.get(k) for k in ('amenity', 'shop', 'office', 'tourism', 'leisure', 'historic', 'craft')):
        return 'POI', name
    return None


def collect(source):
    entries = []
    processor = (osmium.FileProcessor(source).with_locations()
                 .with_filter(osmium.filter.KeyFilter("name", "brand", "addr:full", "addr:housenumber")))
    for obj in processor:
        if obj.is_relation():
            continue
        place = classify(obj.tags)
        if not place:
            continue
        kind, name = place
        name = re.sub(r'\s+', ' ', name).strip()
        if not name or len(name) > 500 or any(unicodedata.category(c) in ('Cc', 'Cf') for c in name):
            continue
        if obj.is_node():
            points = [obj.location]
        elif obj.is_closed():
            points = [node.location for node in obj.nodes]
        else:
            continue
        if not points or not all(p.valid() for p in points):
            continue
        lon, lat = points[0].lon, points[0].lat
        if not inside(lon, lat):
            continue
        if len(points) > 1:
            center_x = sum(p.lon for p in points[:-1]) / (len(points) - 1)
            center_y = sum(p.lat for p in points[:-1]) / (len(points) - 1)
            # Prefer an actual mapped boundary vertex near the center rather than an off-polygon centroid.
            point = min(points, key=lambda p: math.hypot(p.lon - center_x, p.lat - center_y))
            lon, lat = point.lon, point.lat
            if not inside(lon, lat):
                continue
        entries.append({'externalId': f'osm:{obj.type_str()}{obj.id}', 'name': name,
                        'kind': kind, 'latitude': lat, 'longitude': lon})
    return sorted(entries, key=lambda p: p['externalId'])


def main():
    source = json.loads((ROOT / SOURCE).read_text())
    archive = ROOT / source['source_archive']['path']
    with archive.open('rb') as handle:
        source_hash = hashlib.file_digest(handle, 'sha256').hexdigest()
    if source_hash != source['source_archive']['sha256']:
        raise ValueError('Source archive checksum mismatch')
    entries = collect(archive)
    if not 1_000 <= len(entries) <= 200_000:
        raise ValueError(f'Unexpected index count: {len(entries)}')
    data = (json.dumps({'version': 1, 'datasetVersionId': source['dataset_version_id'],
                        'entries': entries}, ensure_ascii=False, separators=(',', ':')) + '\n').encode()
    output = ROOT / INDEX
    output.parent.mkdir(parents=True, exist_ok=True)
    stage = output.with_suffix('.tmp')
    stage.write_bytes(data)
    stage.replace(output)
    manifest = {'version': 1, 'source_manifest': SOURCE, 'source_archive_sha256': source_hash,
                'dataset_version_id': source['dataset_version_id'], 'source': source['source'],
                'envelope': ENVELOPE, 'index_path': INDEX, 'index_sha256': hashlib.sha256(data).hexdigest(),
                'counts': {kind: sum(p['kind'] == kind for p in entries) for kind in ('ADDRESS', 'POI')},
                'coverage': 'Named nodes and closed ways in the Jabodetabek operational rectangle. ODbL snapshot; results depend on OSM coverage.'}
    (ROOT / 'data/manifests/JABODETABEK-PLACE-INDEX.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    print(manifest['counts'])


if __name__ == '__main__':
    main()
