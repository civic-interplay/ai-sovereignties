"""Build the open background map: small vector tiles saved in public/basemap/.

The data is OpenStreetMap, packaged by Protomaps. This keeps only what the map
draws (coast, water, roads, borders, place names) and only the detail it needs:
the world far out, Australia closer in, and full detail around each site.

    python3 scripts/basemap/build-tiles.py 20261227 path/to/go-pmtiles

Needs: pip install pmtiles shapely, and the go-pmtiles tool
(go install github.com/protomaps/go-pmtiles@latest). Dates are listed at
https://maps.protomaps.com/builds/. Data licence: ODbL. Credit OpenStreetMap.
"""
import gzip, json, shutil, subprocess, sys, tempfile, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from pmtiles.reader import MmapSource, all_tiles
from shapely.geometry import box, mapping
from shapely.ops import unary_union

BUILD, TOOL = sys.argv[1], str(Path(sys.argv[2]).resolve())
SOURCE = f'https://build.protomaps.com/{BUILD}.pmtiles'
SITES = 'https://datacentres.civicinterplay.io/api/sites'
OUT = Path(__file__).resolve().parents[2] / 'public' / 'basemap'
AUSTRALIA = '112,-44,154.5,-9.5'
WORLD_MAX, AU_MAX, SITE_MAX, SITE_PAD = 4, 9, 13, 0.05   # zooms, and degrees around a site
GROUND = [[150.911, -27.093], [150.7745, -33.846]]       # centres of the two ground layer places

KEEP_LAYERS = {'earth', 'water', 'roads', 'boundaries', 'places'}
KEEP_KEYS = {'kind', 'kind_detail', 'name', 'name:en', 'min_zoom', 'population_rank'}


# --- A minimal Mapbox Vector Tile rewrite: drop layers and attributes, leave shapes alone.
def varint(b, i):
    n = s = 0
    while True:
        c = b[i]; i += 1
        n |= (c & 127) << s; s += 7
        if c < 128:
            return n, i


def enc(n):
    out = bytearray()
    while n > 127:
        out.append(n & 127 | 128); n >>= 7
    out.append(n)
    return bytes(out)


def fields(b):
    i = 0
    while i < len(b):
        start = i
        tag, i = varint(b, i)
        wire = tag & 7
        if wire == 0:
            val, i = varint(b, i)
        elif wire == 2:
            size, i = varint(b, i); val = b[i:i + size]; i += size
        else:
            size = {1: 8, 5: 4}[wire]; val = b[i:i + size]; i += size
        yield tag >> 3, val, b[start:i]


def chunk(num, payload):
    return enc(num << 3 | 2) + enc(len(payload)) + payload


def slim_layer(b):
    parts = list(fields(b))
    name = next(v for n, v, _ in parts if n == 1).decode()
    if name not in KEEP_LAYERS:
        return b''
    keys = [v.decode() for n, v, _ in parts if n == 3]
    values = [v for n, v, _ in parts if n == 4]
    new_keys, new_values, feats = {}, {}, []
    for n, v, _ in parts:
        if n != 2:
            continue
        body = b''
        for fn, fv, raw in fields(v):
            if fn == 2:
                tags, i = [], 0
                while i < len(fv):
                    k, i = varint(fv, i); val, i = varint(fv, i)
                    if keys[k] in KEEP_KEYS:
                        tags += [new_keys.setdefault(keys[k], len(new_keys)), new_values.setdefault(values[val], len(new_values))]
                if tags:
                    body += chunk(2, b''.join(map(enc, tags)))
            elif fn != 1:   # feature ids are not used
                body += raw
        feats.append(chunk(2, body))
    head = b''.join(raw for n, _, raw in parts if n in (1, 5, 15))
    return head + b''.join(feats) + b''.join(chunk(3, k.encode()) for k in new_keys) + b''.join(chunk(4, v) for v in new_values)


def slim(tile):
    out = b''
    for n, v, _ in fields(tile):
        if n == 3 and (layer := slim_layer(v)):
            out += chunk(3, layer)
    return out


def main():
    req = urllib.request.Request(SITES, headers={'User-Agent': 'civic-interplay-map-build'})
    sites = json.load(urllib.request.urlopen(req, timeout=30))['features']
    points = [f['geometry']['coordinates'] for f in sites if (f['geometry'] or {}).get('type') == 'Point'] + GROUND
    near = unary_union([box(x - SITE_PAD, y - SITE_PAD, x + SITE_PAD, y + SITE_PAD) for x, y in points])
    with tempfile.TemporaryDirectory() as tmp:
        region = Path(tmp, 'near.geojson')
        region.write_text(json.dumps({'type': 'Feature', 'properties': {}, 'geometry': mapping(near)}))
        jobs = {
            'world': [f'--maxzoom={WORLD_MAX}'],
            'australia': [f'--maxzoom={AU_MAX}', f'--bbox={AUSTRALIA}'],
            'sites': [f'--maxzoom={SITE_MAX}', f'--region={region}'],
        }

        def fetch(job):
            path = Path(tmp, f'{job}.pmtiles')
            subprocess.run([TOOL, 'extract', SOURCE, str(path), *jobs[job]], check=True, capture_output=True)
            return path
        with ThreadPoolExecutor(3) as ex:
            files = list(ex.map(fetch, jobs))

        tiles = {}
        for path in files:
            with open(path, 'rb') as f:
                for zxy, data in all_tiles(MmapSource(f)):
                    if zxy not in tiles:
                        tiles[zxy] = slim(gzip.decompress(data))
    if (OUT / 'tiles').exists():
        shutil.rmtree(OUT / 'tiles')
    index = {}
    for (z, x, y), data in sorted(tiles.items()):
        if not data:
            continue
        p = OUT / 'tiles' / str(z) / str(x) / f'{y}.mvt'
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        index.setdefault(str(z), {}).setdefault(str(x), []).append(y)
    # The map reads this list so it never asks for a tile that is not here.
    (OUT / 'index.json').write_text(json.dumps({'build': BUILD, 'maxzoom': SITE_MAX, 'tiles': index}, separators=(',', ':')) + '\n')
    count = sum(len(ys) for xs in index.values() for ys in xs.values())
    size = sum(map(len, tiles.values()))
    zipped = sum(len(gzip.compress(t)) for t in tiles.values())
    print(f'{count} tiles, {size / 1e6:.1f} MB, about {zipped / 1e6:.1f} MB compressed')


main()
