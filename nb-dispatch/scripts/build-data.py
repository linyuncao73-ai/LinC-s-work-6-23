"""【旧图用的，2026-12-30 起别再跑：会盖掉 scripts/fsa/ 按邮编算的】
把 geojson 模板和邮编库转成网站用的数据。用法: build-data.py <geojson目录> <CA_full.txt>"""
import json, glob, sys, os
src, postal = sys.argv[1], sys.argv[2]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
def rings(g):
    ps = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
    return [[[round(x, 5), round(y, 5)] for x, y, *_ in p[0]] for p in ps]
routes, tmpl = {}, {}
for f in json.load(open(f'{src}/YOW-18.geojson'))['features']:
    routes.setdefault(str(f['properties']['route_id']), []).extend(rings(f['geometry']))
for fn in sorted(glob.glob(f'{src}/330*.geojson')):
    name = os.path.basename(fn)[:-8]; subs = {}
    for f in json.load(open(fn))['features']:
        p, g = f['properties'], f['geometry']
        if g['type'] == 'Point':
            kind, i = p['geom'].split('-')
            subs.setdefault(i, {'rings': []})[kind] = [round(g['coordinates'][1], 5), round(g['coordinates'][0], 5)]
        else:
            subs.setdefault(p['route_id'].split('-')[-1], {'rings': []})['rings'] += rings(g)
    tmpl[name] = [subs[k] for k in sorted(subs, key=int)]
    assert all({'start', 'end'} <= s.keys() and s['rings'] for s in tmpl[name]), name
json.dump({'routes': routes, 'templates': tmpl}, open(f'{out}/src/data/zones.json', 'w'), separators=(',', ':'))
pc = {}
for l in open(postal, encoding='utf8'):
    c = l.split('\t'); z = c[1].replace(' ', '')
    if z[0] in 'KJ' and len(z) == 6:
        la, ln = float(c[9]), float(c[10])
        if 44.3 < la < 46.2 and -77.4 < ln < -74.3:
            pc.setdefault(z[:3], []).append(f'{z[3:]}{round(la*1e4)-440000:05d}{round((ln+78)*1e4):05d}')
json.dump({k: ''.join(v) for k, v in sorted(pc.items())}, open(f'{out}/public/postal-yow.json', 'w'), separators=(',', ':'))
print(len(routes), len(tmpl), sum(map(len, pc.values())))
