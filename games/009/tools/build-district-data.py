#!/usr/bin/env python3
"""Rebuild the shipped district JavaScript from the bundled CSDI excerpt.

Optional authoring tool, Python standard library only. The game does not run this
script, make network requests, or require a build step. Run from any directory:
    python tools/build-district-data.py
"""

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BOUNDS = [[834500, 821090], [834915, 821530]]
ORIGIN = [834770.6875, 821211.3125]
METRES_PER_UNIT = 4
GROUND_DATUM = 4


def round_point(point):
    # Remove REST floating point representation noise; not a survey accuracy claim.
    return [round(point[0], 5), round(point[1], 5)]


def clip_segment(start, end):
    """Liang-Barsky clip against the explicitly authored display rectangle."""
    x0, y0 = start
    dx, dy = end[0] - x0, end[1] - y0
    lo, hi = 0.0, 1.0
    for p, q in ((-dx, x0 - BOUNDS[0][0]),
                 (dx, BOUNDS[1][0] - x0),
                 (-dy, y0 - BOUNDS[0][1]),
                 (dy, BOUNDS[1][1] - y0)):
        if abs(p) < 1e-12:
            if q < 0:
                return None
        elif p < 0:
            lo = max(lo, q / p)
        else:
            hi = min(hi, q / p)
        if lo > hi:
            return None
    return [[x0 + lo * dx, y0 + lo * dy],
            [x0 + hi * dx, y0 + hi * dy]]


def clip_path(path):
    parts = []
    current = []
    for start, end in zip(path, path[1:]):
        clipped = clip_segment(start, end)
        if clipped is None:
            if len(current) > 1:
                parts.append(current)
            current = []
            continue
        a, b = map(round_point, clipped)
        if a == b:
            continue
        if current and current[-1] == a:
            current.append(b)
        else:
            if len(current) > 1:
                parts.append(current)
            current = [a, b]
    if len(current) > 1:
        parts.append(current)
    return [part for part in parts if sum(math.dist(a, b) for a, b in
            zip(part, part[1:])) >= 8]


def build(native):
    landmarks = json.loads((ROOT / 'data' / 'ssp-landmarks.json').read_text(encoding='utf-8'))

    def address_lon_lat(key):
        info = landmarks[key]['SuggestedAddress'][0]['Address']['PremisesAddress']['GeospatialInformation']
        return [float(info['Longitude']), float(info['Latitude'])]

    # These source sections are part-time pedestrian streets, as listed by TD.
    # This field describes the sourced precinct, not the current traffic status.
    pedestrian_ids = {
        1810264457, 1810264538, 1810264619,  # Apliu: Yen Chow to Nam Cheong
        1810264431, 1810264522,              # Fuk Wa: Kweilin to Nam Cheong
        1810264573, 1810264430,              # The two separate Pei Ho sections
        1810264515,                          # Kweilin: Apliu to Yu Chau
    }
    roads = []
    for feature in native['roads']:
        attr = feature['attributes']
        source_id = attr['STREETCENTRELINEID']
        pieces = [part for path in feature['geometry']['paths']
                  for part in clip_path(path)]
        for i, points in enumerate(pieces):
            name = attr['ENGLISHSTREETNAME'] or ''
            width = 26 if name == 'CHEUNG SHA WAN ROAD' else (
                16 if name in {'YEN CHOW STREET', 'NAM CHEONG STREET'} else 10)
            original = [round_point(point) for path in feature['geometry']['paths']
                        for point in path]
            roads.append({
                'id': source_id if len(pieces) == 1 else f'{source_id}:{i + 1}',
                'sourceId': source_id,
                'objectId': attr['OBJECTID'],
                'name': name,
                'zh': attr['CHINESESTREETNAME'] or '',
                'points': points,
                'widthMetres': width,
                'widthSource': 'authored street hierarchy estimate; not surveyed',
                'pedestrian': source_id in pedestrian_ids,
                'pedestrianType': 'part-time precinct' if source_id in pedestrian_ids else None,
                'clipped': points != original,
                'sourceLengthMetres': attr['Shape__Length'],
                'lastUpdated': attr['LASTUPDATEDATE'],
            })
    buildings = []
    for feature in native['buildings']:
        attr = feature['attributes']
        base = attr['BaseHeight']
        top = attr['TopHeight']
        known = isinstance(base, (int, float)) and isinstance(top, (int, float)) and top > base
        if not known:
            # Both selected missing-height parts are temporary structures.
            # Keep their sourced footprint, explicitly flag the authored 3 m shell.
            base, top = GROUND_DATUM, GROUND_DATUM + 3
        buildings.append({
            'id': attr['BuildingID'],
            'objectId': attr['OBJECTID'],
            'csuId': attr['BuildingCSUID'],
            'name': attr['BuildingNameEN'] or '',
            'zh': attr['BuildingNameTC'] or '',
            'rings': [[round_point(point) for point in ring]
                      for ring in feature['geometry']['rings']],
            'baseHeight': base,
            'topHeight': top,
            'heightSource': 'CSDI approximate HKPD levels' if known else 'authored 3 m temporary-structure fallback',
            'heightFallback': not known,
            'blockType': attr['BuildingBlockType'],
            'storeys': attr['Storeys'],
            'sourceAreaSquareMetres': attr['Shape__Area'],
            'lastUpdated': attr['DateStamp'],
        })
    data = {
        'id': 'sham-shui-po-csdi-2026-11',
        'name': 'Sham Shui Po — Apliu Street and Fuk Wa Street',
        'zh': '深水埗・鴨寮街與福華街',
        'origin': ORIGIN,
        'metresPerUnit': METRES_PER_UNIT,
        'groundDatum': GROUND_DATUM,
        'crs': 'EPSG:2326',
        'heightDatum': 'Hong Kong Principal Datum',
        'bounds': BOUNDS,
        'roads': roads,
        'buildings': buildings,
        'landmarks': [
            {
                'id': 'pei-ho-market',
                'name': 'Pei Ho Street Market',
                'zh': '北河街街市',
                'xy': [834646, 821134],
                'lonLat': address_lon_lat('alsMarket'),
                'kind': 'market',
                'source': 'https://www.als.gov.hk/lookup?q=Pei%20Ho%20Street%20Municipal%20Services%20Building&n=5',
                'sourceGeoAddress': '3464621134T20050430',
                'address': '333 Ki Lung Street',
                'pointMeaning': 'official building address reference point; not an entrance',
            },
            {
                'id': 'golden-computers',
                'name': 'Golden Computer Centre and Arcade area',
                'zh': '黃金／高登商場',
                'xy': [834741, 821443],
                'lonLat': address_lon_lat('alsGolden'),
                'kind': 'electronics',
                'source': 'https://www.als.gov.hk/lookup?q=Golden%20Computer%20Centre&n=5',
                'sourceGeoAddress': '3474121443P20060311',
                'pointMeaning': 'official GOLDEN CENTER podium address reference; combined area label, not a specific shop or entrance',
            },
            {
                'id': 'apliu-flea-market',
                'name': 'Apliu Street flea market section',
                'zh': '鴨寮街排檔',
                'xy': [834726.4375, 821248.3125],
                'kind': 'street-market',
                'source': 'https://fpf.ccidahk.gov.hk/en/location/detail.php?id=485',
                'pointMeaning': 'derived midpoint of CSDI street segment 1810264538; a street label, not a surveyed stall',
                'sourceRoadId': 1810264538,
            },
        ],
        'sources': native['sources'],
        'metadata': {
            'retrieved': '2026-11-26',
            'sourceQueryBboxWGS84': [114.1596, 22.3289, 114.1636, 22.3328],
            'coordinateOrder': 'Easting, Northing in metres',
            'sceneTransform': 'x=(E-origin[0])/metresPerUnit; z=-(N-origin[1])/metresPerUnit; y=(HKPD-groundDatum)/metresPerUnit',
            'north': 'negative scene Z',
            'heightScale': 'same uniform scale as horizontal coordinates',
            'displayExtentMetres': [415, 440],
            'roadSelection': 'source centreline paths intersecting bounds; display paths clipped to rectangle; fragments under 8 m omitted',
            'buildingSelection': 'active complete footprints wholly inside bounds, source footprint area >=20 square metres; no footprint clipping or convex hulls',
            'heightFallbackCount': sum(b['heightFallback'] for b in buildings),
            'sourceRoundingMetres': 0.00001,
            'sourceAccuracy': 'source scale 1:1000; decimal precision is not positional accuracy',
            'authored': ['road widths', 'flat display ground at HKPD 4 m', 'fallback heights explicitly marked per building', 'colours, facade details and all game apparatus are original artwork'],
            'networkGap': 'No Pei Ho centreline joins Apliu to Fuk Wa in this source excerpt. It is not filled with an invented link.',
            'attribution': 'Geographic data: Hong Kong SAR Government, Lands Department and CSDI Portal. Their intellectual property rights are acknowledged. Address reference points: HKSAR Government Address Lookup Service. Original game artwork and mechanics are separate.',
        },
    }
    assert len({road['id'] for road in roads}) == len(roads)
    assert len({building['id'] for building in buildings}) == len(buildings)
    assert all(len(building['rings']) == 1 for building in buildings)
    assert all(building['topHeight'] > building['baseHeight'] for building in buildings)
    return data


def main():
    native = json.loads((ROOT / 'data' / 'ssp-native.json').read_text(encoding='utf-8'))
    data = build(native)
    compact = json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    header = (
        '// Generated from the bundled government source excerpt. No runtime network requests.\n'
        '// Rebuild optionally with tools/build-district-data.py; see docs/GEODATA-SOURCES.md.\n'
        '(function (root, factory) {\n'
        "  if (typeof module === 'object' && module.exports) module.exports = factory();\n"
        '  else root.FoundryDistrictData = factory();\n'
        "})(typeof globalThis !== 'undefined' ? globalThis : this, function () {\n"
        "  'use strict';\n"
    )
    # One feature per physical line keeps generated source inspectable.
    compact = compact.replace('},{"id":', '},\n{"id":')
    (ROOT / 'js' / 'district-data.js').write_text(header + '  return ' + compact + ';\n});\n', encoding='utf-8')
    print(f"Generated {len(data['roads'])} road segments and {len(data['buildings'])} building parts.")


if __name__ == '__main__':
    main()
