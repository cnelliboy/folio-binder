"""Map pokemontcg.io card ids -> TCGdex card ids (backup price source).
usage: python3 -I build_tcgdex_map.py <tcgdex repo> <tree listing> <cards.json> <out json>"""
import json, sys, os, re, glob, collections

repo, tree_file, db_file, out = sys.argv[1:5]
db = json.load(open(db_file, encoding='utf-8'))

def norm(s):
    s = s.lower().replace('&', 'and').replace('é', 'e').replace("'", '').replace('’', '')
    s = re.sub(r'[^a-z0-9]+', ' ', s).strip()
    return s

# series ids (data/<Serie>.ts) for TCGdex image URLs: assets.tcgdex.net/en/<serie>/<set>/<localId>/low.webp
serie_ids = {}
for f in glob.glob(os.path.join(repo, 'data', '*.ts')):
    m = re.search(r'\bid:\s*"([^"]+)"', open(f, encoding='utf-8').read())
    if m: serie_ids[os.path.basename(f)[:-3]] = m.group(1)

tsets = []
for f in glob.glob(os.path.join(repo, 'data', '*', '*.ts')):
    t = open(f, encoding='utf-8').read()
    m_id = re.search(r'\bid:\s*"([^"]+)"', t)
    m_en = re.search(r'name:\s*\{[^}]*?\ben:\s*"([^"]+)"', t, re.S)
    m_rd = re.search(r'releaseDate:\s*"([^"]+)"', t)
    m_ab = re.search(r'abbreviations:\s*\{[^}]*?official:\s*"([^"]+)"', t, re.S)
    if not (m_id and m_en): continue
    serie_dir = os.path.basename(os.path.dirname(f))
    set_dir = os.path.basename(f)[:-3]
    tsets.append(dict(id=m_id.group(1), name=m_en.group(1), date=(m_rd.group(1) if m_rd else ''),
                      abbr=(m_ab.group(1) if m_ab else ''), path=f'data/{serie_dir}/{set_dir}/',
                      serie=serie_ids.get(serie_dir, '')))

local_ids = collections.defaultdict(list)
for line in open(tree_file, encoding='utf-8'):
    line = line.rstrip('\n')
    if line.endswith('.ts') and line.count('/') == 3:
        d, fn = line.rsplit('/', 1)
        local_ids[d + '/'].append(fn[:-3])

# Known naming differences between the two catalogs
ALIASES = {'base': 'base set', 'hs undaunted': 'undaunted', 'hs triumphant': 'triumphant', 'hs unleashed': 'unleashed', 'scarlet and violet black star promos': 'svp black star promos',
           'sword and shield black star promos': 'swsh black star promos', 'sun and moon black star promos': 'sm black star promos',
           'xy black star promos': 'xy black star promos', 'black and white black star promos': 'bw black star promos',
           'hgss black star promos': 'hgss black star promos', 'dp black star promos': 'dp black star promos',
           'nintendo black star promos': 'nintendo black star promos', 'pop series 1': 'pop series 1',
           'mega evolution black star promos': 'mep black star promos',
           '30th celebration classic collection': '30th classic collection',
           'scarlet and violet energies': 'scarlet and violet energy', 'mega evolution energies': 'mega evolution energy'}
by_name = collections.defaultdict(list)
for t in tsets: by_name[norm(t['name'])].append(t)

def nk(n):  # normalize a card number for comparison
    n = n.lower()
    return re.sub(r'(?<![0-9])0+(?=[0-9])', '', n)

mapping, unmatched, stats, misses = {}, [], collections.Counter(), collections.Counter()
for s in db['sets']:
    sid, name, series, printed, total, date, code = s[:7]
    key = norm(name)
    cands = by_name.get(ALIASES.get(key, key), []) or by_name.get(key, [])
    if not cands:
        cands = [t for t in tsets if t['date'] == date and t['abbr'] and t['abbr'] == code]
    if len(cands) > 1:
        cands.sort(key=lambda t: abs((int(t['date'][:4] or 0) if t['date'] else 0) - int(date[:4])))
    if not cands:
        unmatched.append((sid, name, date)); continue
    t = cands[0]
    lids = local_ids.get(t['path'], [])
    lmap = {}
    for l in lids: lmap.setdefault(nk(l), l)
    cards = [c for c in db['cards'] if db['sets'][c[0]][0] == sid]
    exc, hit, pad = {}, 0, None
    for c in cards:
        number = c[1]
        lid = lmap.get(nk(number))
        if lid is None: stats['card-miss'] += 1; misses[sid] += 1; continue
        hit += 1
        if lid != number:
            # detect a consistent zero-pad rule, e.g. 1 -> 001
            m = re.match(r'^(0*)(\d+)$', lid)
            if m and number.isdigit() and lid == number.zfill(len(lid)):
                pad = max(pad or 0, len(lid)) if len(lid) > len(number) else pad
                if lid != number.zfill(pad or 0): exc[number] = lid
            else:
                exc[number] = lid
    # verify the pad rule reproduces every hit
    final_exc = {}
    for c in cards:
        number = c[1]; lid = lmap.get(nk(number))
        if lid is None: continue
        guess = number.zfill(pad) if (pad and number.isdigit()) else number
        if guess != lid: final_exc[number] = lid
    stats['card-hit'] += hit
    entry = [t['id'], pad or 0, final_exc or 0, t['serie']]
    mapping[sid] = entry
print(dict(stats), 'sets mapped', len(mapping), 'unmatched', len(unmatched))
for u in unmatched: print('  unmatched', u)
print('misses by set', misses.most_common(15))
json.dump(mapping, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('bytes', os.path.getsize(out))
