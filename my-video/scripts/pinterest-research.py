"""Pinterest reference research → research/pinterest/<category>/ + manifest.json + README.md

Images are kept as private visual references (moodboard). They are NOT used inside the video:
every frame of the documentary is rendered by three.js. The image files are git-ignored;
manifest.json keeps the source pin URL so each reference can be found again.

Usage: python3 -I scripts/pinterest-research.py
"""
import json, os, sys, time, urllib.parse, urllib.request, ssl

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'research', 'pinterest')
CATS = {
    '01-kara-delik': ['black hole cinematic render', 'event horizon accretion disk art'],
    '02-supernova-yildiz': ['supernova explosion space art', 'red supergiant star art'],
    '03-astronot': ['astronaut floating in space cinematic', 'astronaut black hole art'],
    '04-uzay-gemisi': ['spaceship concept art ring station', 'interstellar spacecraft concept art'],
    '05-belgesel-tipografi': ['netflix documentary title card', 'documentary lower third typography'],
    '06-renk-isik': ['cinematic space color grading teal orange', 'dark space minimal poster'],
}
PER_QUERY = 7
ctx = ssl.create_default_context(cafile=os.environ.get('SSL_CERT_FILE') or '/root/.ccr/ca-bundle.crt')
UA = {'User-Agent': 'Mozilla/5.0 (research-moodboard)', 'Accept': 'application/json', 'X-Pinterest-PWS-Handler': 'www/search/[scope].js'}

def search(q):
    data = json.dumps({'options': {'query': q, 'scope': 'pins', 'page_size': 25}, 'context': {}})
    url = 'https://www.pinterest.com/resource/BaseSearchResource/get/?' + urllib.parse.urlencode({'source_url': f'/search/pins/?q={q}', 'data': data})
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), context=ctx, timeout=30) as r:
        d = json.load(r)
    res = d['resource_response']['data']
    res = res.get('results', []) if isinstance(res, dict) else res
    out = []
    for p in res:
        imgs = p.get('images') or {}
        img = (imgs.get('736x') or imgs.get('orig') or {}).get('url')
        if not img or p.get('type') != 'pin':
            continue
        out.append({
            'id': p.get('id'),
            'pin_url': f"https://www.pinterest.com/pin/{p.get('id')}/",
            'title': (p.get('grid_title') or p.get('title') or '').strip(),
            'description': (p.get('description') or '').strip()[:200],
            'pinner': (p.get('pinner') or {}).get('username'),
            'source_domain': p.get('domain'),
            'dominant_color': p.get('dominant_color'),
            'image': img,
        })
    return out

manifest = {'created': time.strftime('%Y-%m-%d'), 'purpose': 'Olay Ufku belgeseli için görsel referans (moodboard) — videoda kullanılmaz', 'categories': {}}
for cat, queries in CATS.items():
    d = os.path.join(ROOT, cat)
    os.makedirs(d, exist_ok=True)
    items, seen = [], set()
    for q in queries:
        try:
            found = search(q)
        except Exception as e:
            print('search failed', q, e, file=sys.stderr)
            continue
        n = 0
        for p in found:
            if p['id'] in seen or n >= PER_QUERY:
                continue
            fn = f"{len(items) + 1:02d}_{p['id']}.jpg"
            try:
                with urllib.request.urlopen(urllib.request.Request(p['image'], headers={'User-Agent': UA['User-Agent']}), context=ctx, timeout=30) as r:
                    open(os.path.join(d, fn), 'wb').write(r.read())
            except Exception as e:
                print('download failed', p['image'], e, file=sys.stderr)
                continue
            p['file'] = f'{cat}/{fn}'
            p['query'] = q
            items.append(p)
            seen.add(p['id'])
            n += 1
        time.sleep(1)
    manifest['categories'][cat] = items
    print(cat, len(items))

json.dump(manifest, open(os.path.join(ROOT, 'manifest.json'), 'w'), ensure_ascii=False, indent=2)
