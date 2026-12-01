"""Build folio's card database from the open pokemon-tcg-data repo.
usage: python3 -I build_db.py <pokemon-tcg-data dir> <out dir>"""
import json, sys, os, glob, collections

src, out = sys.argv[1], sys.argv[2]
sets = json.load(open(os.path.join(src, 'sets', 'en.json'), encoding='utf-8'))
sets.sort(key=lambda s: (s['releaseDate'], s['id']))
set_index = {s['id']: i for i, s in enumerate(sets)}

TYPES = ['Grass','Fire','Water','Lightning','Psychic','Fighting','Darkness','Metal','Fairy','Dragon','Colorless']
SUPER = ['Pokémon','Trainer','Energy']
rar_c, art_c, sub_c = collections.Counter(), collections.Counter(), collections.Counter()
raw = {}
for f in glob.glob(os.path.join(src, 'cards', 'en', '*.json')):
    sid = os.path.basename(f)[:-5]
    cards = json.load(open(f, encoding='utf-8'))
    raw[sid] = cards
    for c in cards:
        rar_c[c.get('rarity') or ''] += 1
        art_c[c.get('artist') or ''] += 1
        for s in c.get('subtypes') or []: sub_c[s] += 1

def norm_rarity(r):
    fix = {'Rare Holo ex': 'Rare Holo EX', 'Holo Rare V': 'Rare Holo V', 'Holo Rare VMAX': 'Rare Holo VMAX',
           'Holo Rare VSTAR': 'Rare Holo VSTAR', 'MEGA_ATTACK_RARE': 'Mega Attack Rare', 'LEVEL-UP': 'Level-Up'}
    return fix.get(r, r)

rarities = sorted({norm_rarity(r) for r in rar_c})
artists = sorted(art_c, key=lambda a: a.lower())
subtypes = sorted({s if s != 'LEVEL-UP' else 'Level-Up' for s in sub_c})
r_i = {r: i for i, r in enumerate(rarities)}
a_i = {a: i for i, a in enumerate(artists)}
s_i = {s: i for i, s in enumerate(subtypes)}

def num_key(n):
    import re
    m = re.match(r'^([A-Za-z]*)(\d+)(.*)$', n)
    return (m.group(1), int(m.group(2)), m.group(3)) if m else (n, 0, '')

out_sets, out_cards, details_bytes = [], [], 0
for s in sets:
    sid = s['id']
    img = s.get('images', {})
    scry = 'scrydex' in (img.get('logo') or '')
    out_sets.append([sid, s['name'], s['series'], s.get('printedTotal') or 0, s.get('total') or 0,
                     s['releaseDate'].replace('/', '-'), s.get('ptcgoCode') or '', 1 if scry else 0])
    cards = raw.get(sid, [])
    cards.sort(key=lambda c: num_key(c['number']))
    det = {}
    for c in cards:
        key = c['id'][len(sid) + 1:] if c['id'].startswith(sid + '-') else c['id']
        number = c['number']
        small = c['images']['small']
        img_override = 0
        if 'images.pokemontcg.io' in small:
            stem = small.rsplit('/', 1)[1][:-4]
            if stem != number: img_override = stem
        elif 'scrydex' in small:
            if small != f'https://images.scrydex.com/pokemon/{c["id"]}/small': img_override = small
        tmask = 0
        for t in c.get('types') or []:
            if t in TYPES: tmask |= 1 << TYPES.index(t)
        subs = [s_i[x if x != 'LEVEL-UP' else 'Level-Up'] for x in (c.get('subtypes') or [])]
        hp = int(c['hp']) if (c.get('hp') or '').isdigit() else 0
        dex = (c.get('nationalPokedexNumbers') or [0])[0]
        row = [set_index[sid], number, c['name'], SUPER.index(c['supertype']) if c['supertype'] in SUPER else 0,
               subs, tmask, hp, r_i[norm_rarity(c.get('rarity') or '')], a_i[c.get('artist') or ''], dex]
        extra = {}
        if key != number: extra['k'] = key
        if img_override: extra['i'] = img_override
        if extra: row.append(extra)
        out_cards.append(row)
        # ---- details (lazy-loaded per set) ----
        d = {}
        if c.get('evolvesFrom'): d['ef'] = c['evolvesFrom']
        if c.get('level'): d['lv'] = c['level']
        if c.get('abilities'): d['ab'] = [[a.get('name',''), a.get('text',''), a.get('type','')] for a in c['abilities']]
        if c.get('attacks'): d['at'] = [[a.get('name',''), [TYPES.index(x) if x in TYPES else -1 for x in (a.get('cost') or [])],
                          a.get('damage',''), a.get('text','')] for a in c['attacks']]
        if c.get('weaknesses'): d['wk'] = [[w['type'], w['value']] for w in c['weaknesses']]
        if c.get('resistances'): d['rs'] = [[w['type'], w['value']] for w in c['resistances']]
        if c.get('convertedRetreatCost'): d['rt'] = c['convertedRetreatCost']
        if c.get('rules'): d['ru'] = c['rules']
        if c.get('flavorText'): d['fl'] = c['flavorText']
        if c.get('regulationMark'): d['rm'] = c['regulationMark']
        if c.get('ancientTrait'): d['tr'] = [c['ancientTrait'].get('name',''), c['ancientTrait'].get('text','')]
        lg = c.get('legalities') or {}
        L = ''.join(k[0].upper() for k in ('standard','expanded','unlimited') if lg.get(k) == 'Legal')
        if L: d['lg'] = L
        if d: det[key] = d
    if det:
        p = os.path.join(out, 'details', sid + '.json')
        with open(p, 'w', encoding='utf-8') as fh:
            json.dump(det, fh, ensure_ascii=False, separators=(',', ':'))
        details_bytes += os.path.getsize(p)

db = {'version': 1, 'source': 'PokemonTCG/pokemon-tcg-data', 'updated': sets[-1]['releaseDate'].replace('/', '-'),
      'types': TYPES, 'supertypes': SUPER, 'rarities': rarities, 'artists': artists, 'subtypes': subtypes,
      'sets': out_sets, 'cards': out_cards}
p = os.path.join(out, 'cards.json')
with open(p, 'w', encoding='utf-8') as fh:
    json.dump(db, fh, ensure_ascii=False, separators=(',', ':'))
print('sets', len(out_sets), 'cards', len(out_cards), 'index bytes', os.path.getsize(p), 'details bytes', details_bytes)
