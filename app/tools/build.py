# -*- coding: utf-8 -*-
"""
Genera los ficheros de datos de la app (www/data/*.js) a partir de:
  - src/sel.json            selección de 4000 palabras (complete-hsk-vocabulary)
  - src/batches/out*.txt    anotaciones en español (traducción, tema, ejemplo, ficha verbal)
  - src/mmah.txt            makemeahanzi (descomposición IDS, etimología)
  - src/batches/gloss_*.txt glosas en español de componentes
  - src/batches/hint_*.txt  explicaciones ideográficas en español
  - src/gram/g*.txt + old_grammar.json   puntos gramaticales
  - hanzi-writer-data       trazos (orden y forma) de cada carácter
"""
import json, glob, re, os, sys
from pypinyin import pinyin, Style
import jieba, jieba.posseg as pseg
jieba.setLogLevel(60)

import pathlib
HERE = pathlib.Path(__file__).parent
SRC = str(HERE / 'fuentes')  # mmah.txt: descárgalo de github.com/skishore/makemeahanzi (dictionary.txt) como fuentes/mmah.txt
OUT = sys.argv[1] if len(sys.argv) > 1 else str(HERE.parent / 'www' / 'data')
HWD = str(HERE.parent / 'node_modules' / 'hanzi-writer-data')  # npm install hanzi-writer-data
os.makedirs(OUT, exist_ok=True)

def load_kv(files):
    d = {}
    for f in files:
        for l in open(f, encoding='utf8'):
            l = l.rstrip('\n')
            if l.strip():
                k, _, v = l.partition(' ')
                d[k] = v.strip()
    return d

# ---------------------------------------------------------------- pinyin de frases
V = 'aeoāáǎàēéěèōóǒò'
NUMCH = set('零一二三四五六七八九十百千万亿两几第')
def tone_of(s):
    for ch, t in (('āēīōūǖ', 1), ('áéíóúǘ', 2), ('ǎěǐǒǔǚ', 3), ('àèìòùǜ', 4)):
        if any(c in s for c in ch): return t
    return 5

def sent_pinyin(text):
    """Pinyin con tonos para una frase: palabras unidas, nombres propios en mayúscula,
    sandhi de 不 y 一 (como en los manuales), puntuación china → occidental."""
    toks = []  # (texto, pinyin|None, es_propio)
    for w, flag in pseg.cut(text):
        if re.match(r'^[㐀-鿿]+$', w):
            sy = [x[0] for x in pinyin(w, style=Style.TONE, heteronym=False)]
            toks.append([w, sy, flag in ('nr', 'ns', 'nt', 'nz') and len(w) > 1])
        else:
            toks.append([w, None, False])
    # sandhi 不 / 一 sobre la secuencia plana de caracteres
    flat = []
    for ti, t in enumerate(toks):
        if t[1]:
            for ci, ch in enumerate(t[0]): flat.append((ti, ci, ch))
    for k, (ti, ci, ch) in enumerate(flat):
        nxt = toks[flat[k+1][0]][1][flat[k+1][1]] if k + 1 < len(flat) else None
        prev = flat[k-1][2] if k > 0 else ''
        if ch == '不' and nxt and tone_of(nxt) == 4:
            toks[ti][1][ci] = 'bú'
        elif ch == '一' and nxt and prev not in NUMCH and flat[k+1][2] not in NUMCH and flat[k+1][2] not in '月号日年楼层等' :
            toks[ti][1][ci] = 'yí' if tone_of(nxt) == 4 else ('yì' if tone_of(nxt) in (1, 2, 3) else 'yī')
    out = ''
    PUN = {'，': ', ', '。': '. ', '？': '? ', '！': '! ', '、': ', ', '：': ': ', '；': '; ', '“': '"', '”': '"', '（': ' (', '）': ') ', '…': '…', '——': ' — ', '《': '«', '》': '»'}
    for w, sy, prop in toks:
        if sy:
            s = sy[0]
            for x in sy[1:]:
                s += ("'" if x[:1] in V else '') + x
            if prop: s = s[:1].upper() + s[1:]
            out += (' ' if out and not out.endswith((' ', '"', '(', '«')) else '') + s
        else:
            for ch in w:
                out += PUN.get(ch, ch)
    out = re.sub(r'\s+', ' ', out).strip()
    out = re.sub(r'\s+([,.?!:;)»])', r'\1', out)
    return out[:1].upper() + out[1:] if out else out

# ---------------------------------------------------------------- temas
TOP = json.load(open(f'{SRC}/topics.json', encoding='utf8'))
TOPN = {t[0]: t for t in TOP}
SUBN = {(t[0], s[0]): s[1] for t in TOP for s in t[5]}

# ---------------------------------------------------------------- vocabulario
sel = json.load(open(f'{SRC}/sel.json', encoding='utf8'))
ann = {}
for f in sorted(glob.glob(f'{SRC}/batches/out*.txt')):
    for l in open(f, encoding='utf8'):
        p = l.rstrip('\n').split('|')
        if len(p) >= 5: ann[int(p[0])] = p

POSMAP = {'n': 'n', 'nr': 'n', 'ns': 'n', 'nz': 'n', 'nt': 'n', 's': 'n', 'f': 'n', 't': 'n', 'tg': 'n',
          'v': 'v', 'vn': 'v', 'a': 'adj', 'an': 'adj', 'ad': 'adj', 'b': 'adj', 'z': 'adj',
          'd': 'adv', 'c': 'conj', 'cc': 'conj', 'p': 'prep', 'q': 'cl', 'qt': 'cl', 'qv': 'cl',
          'r': 'pron', 'm': 'num', 'mq': 'num', 'Mg': 'num', 'u': 'part', 'y': 'part', 'e': 'part',
          'o': 'part', 'k': 'part', 'l': 'expr', 'i': 'expr'}
POSNAME = {'n': 'sustantivo', 'v': 'verbo', 'adj': 'adjetivo', 'adv': 'adverbio', 'conj': 'conjunción', 'prep': 'preposición',
           'cl': 'clasificador', 'pron': 'pronombre', 'num': 'numeral', 'part': 'partícula', 'expr': 'expresión'}
LV = {1: 2, 2: 2, 3: 3, 4: 4, 5: 5, 6: 5}
TR = {'t': 't', 'i': 'i', 'ti': 't/i', 'it': 't/i'}

VFIX = {int(a.split()[0]): a.split()[1] for a in open(HERE / 'vfix.txt').read().strip().split(';')}
vocab = []; stats = {'v_sin_ficha': 0}
for o in sel:
    a = ann[o['i']]
    es, tsub, exz, exe = a[1], a[2], a[3], a[4]
    tema, sub = tsub.split('.')
    extra = {x[:2]: x[2:] for x in a[5:]}
    pos = []
    for c in o['pos']:
        m = POSMAP.get(c)
        if m and m not in pos: pos.append(m)
    if not pos: pos = ['expr' if len(o['s']) == 4 else 'part']
    if 'v:' in extra and 'v' not in pos: pos.insert(0, 'v')
    if tema == 'exp' and 'expr' not in pos: pos.insert(0, 'expr')
    w = {'s': o['s'], 'p': extra.get('p:', o['p']), 'pos': pos, 'es': es, 'lvl': LV[o['old']], 'tema': tema, 'sub': sub}
    if o['t'] != o['s']: w['t'] = o['t']
    w['ex'] = [exz, sent_pinyin(exz), exe]
    if 'n:' in extra: w['nota'] = extra['n:']
    tags = [TOPN[tema][1].split(' ')[0].lower(), SUBN[(tema, sub)].split(' ')[0].lower(), 'hsk' + str(o['old'])]
    tags += [POSNAME[p] for p in pos]
    if o.get('cl'): w['cl'] = o['cl'][:3]
    if 'v:' in extra:
        tr, comp, pat = (extra['v:'].split(';', 2) + ['', ''])[:3]
        sep = 's' in tr
        tr = TR.get(tr.replace('s', ''), tr.replace('s', '') or 't')
        v = {'tr': tr}
        if sep: v['sep'] = True; tags.append('separable')
        if comp: v['comp'] = comp.replace(',', '、')
        if pat: v['pat'] = [x.strip() for x in pat.split(';') if x.strip()]
        w['v'] = v
        tags.append({'t': 'transitivo', 'i': 'intransitivo', 't/i': 'transitivo'}[tr] if tr in ('t', 'i', 't/i') else 'verbo')
    elif 'v' in pos and o['i'] in VFIX:
        tr = VFIX[o['i']]; v = {'tr': tr.replace('s', '') if tr != 't/i' else 't/i', 'pat': ['S + ' + o['s'] + (' + O' if 't' in tr else '')]}
        if 's' in tr: v['sep'] = True; tags.append('separable')
        w['v'] = v; tags.append('transitivo' if 't' in tr else 'intransitivo')
    elif 'v' in pos:
        pos.remove('v')
        if not pos: pos.append('n')
        w['pos'] = pos
        stats['v_sin_ficha'] += 1
    if len(o['s']) == 4 and tema == 'exp': tags.append('chengyu')
    w['tags'] = list(dict.fromkeys(t for t in tags if t and (t != 'verbo' or 'v' in w['pos'])))
    vocab.append(w)

# ---------------------------------------------------------------- caracteres
M = {}
for l in open(f'{SRC}/mmah.txt', encoding='utf8'):
    j = json.loads(l); M[j['character']] = j
GL = load_kv([f'{SRC}/batches/gloss_a.txt', f'{SRC}/batches/gloss_b.txt'])
HI = load_kv([f'{SRC}/batches/hint_a.txt', f'{SRC}/batches/hint_b.txt'])
single = {}
for w in vocab:
    if len(w['s']) == 1 and w['s'] not in single: single[w['s']] = re.split(r'[;(]', w['es'])[0].strip()
def gloss(c):
    return GL.get(c) or single.get(c) or ''
IDS = {'⿰': 'izquierda + derecha', '⿱': 'arriba + abajo', '⿲': 'izquierda + centro + derecha', '⿳': 'arriba + centro + abajo',
       '⿴': 'rodeado por completo', '⿵': 'rodeado por arriba', '⿶': 'rodeado por abajo', '⿷': 'rodeado por la izquierda',
       '⿸': 'rodeado arriba-izquierda', '⿹': 'rodeado arriba-derecha', '⿺': 'rodeado abajo-izquierda', '⿻': 'superpuestos'}
def comps(c):
    m = M.get(c)
    return [x for x in (m['decomposition'] if m else '') if x not in IDS and x != '？']
def lab(x):
    g = gloss(x)
    return f'{x} «{g}»' if g else x
def plain(p):
    import unicodedata
    return ''.join(ch for ch in unicodedata.normalize('NFD', p) if unicodedata.category(ch) != 'Mn')

chars_needed = sorted({c for w in vocab for c in w['s'] if '㐀' <= c <= '鿿'})
strokes_data = {}; CH = {}; nostroke = []
for c in chars_needed:
    fp = f'{HWD}/{c}.json'
    nst = 0
    if os.path.exists(fp):
        d = json.load(open(fp, encoding='utf8'))
        strokes_data[c] = {'strokes': d['strokes'], 'medians': d['medians']}
        nst = len(d['strokes'])
    else:
        nostroke.append(c)
    m = M.get(c, {}); et = m.get('etymology') or {}
    cs = comps(c); dec = m.get('decomposition', '')
    estructura = IDS.get(dec[:1], '')
    mean = gloss(c)
    parts = []
    if et.get('type') == 'pictophonetic':
        sem, ph = et.get('semantic'), et.get('phonetic')
        txt = 'Compuesto fonético-semántico'
        if sem: txt += f': {lab(sem)} aporta el significado'
        if ph:
            ppy = (M.get(ph, {}).get('pinyin') or [''])[0]
            cpy = (m.get('pinyin') or [''])[0]
            same = ppy and plain(ppy) == plain(cpy)
            txt += f' y {ph}' + (f' ({ppy})' if ppy else '') + ' aporta el sonido' + (' (suena casi igual)' if same else ' (pronunciación antigua parecida)' if ppy else '')
        parts.append(txt + '.')
        if sem and et.get('hint'):
            pass
    elif et.get('type') in ('ideographic', 'pictographic'):
        h = HI.get(c)
        kind = 'Pictograma' if et['type'] == 'pictographic' else 'Ideograma compuesto'
        parts.append(f'{kind}: {h}' if h else kind + '.')
    elif cs:
        parts.append('Carácter formado por ' + ' + '.join(lab(x) for x in cs) + (f' ({estructura})' if estructura else '') + '.')
    rad = m.get('radical')
    if rad and rad != c:
        parts.append(f'Radical: {lab(rad)}.')
    if not parts:
        parts.append('Carácter básico (no se descompone en elementos más simples).')
    head = ' + '.join(lab(x) for x in cs) if len(cs) > 1 else (lab(cs[0]) if cs and cs[0] != c else 'carácter simple')
    expl = (f'{c} = «{mean}». ' if mean else '') + ' '.join(parts)
    CH[c] = [head, expl, nst]

# ---------------------------------------------------------------- gramática
def norm_tema(t):
    return {'comparación': 'comparacion', 'partículas': 'particulas', 'negación': 'negacion', 'énfasis': 'enfasis', 'fonética': 'fonetica'}.get(t, t)
grammar = []
for g in json.load(open(f'{SRC}/old_grammar.json', encoding='utf8')):
    g['tema'] = norm_tema(g['tema']); grammar.append(g)
seen = {g['id'] for g in grammar}
for f in sorted(glob.glob(f'{SRC}/gram/g*.txt')):
    cur = None
    for l in open(f, encoding='utf8'):
        l = l.rstrip('\n')
        if l.startswith('@'):
            i, n, lv, tm = l[1:].split('|')
            cur = {'id': i, 'n': n, 'lvl': min(5, int(lv)), 'tema': norm_tema(tm), 'exp': '', 'f': '', 'ex': [], 'err': [], 'cmp': ''}
            if i in seen: cur['id'] = i + '-b'
            seen.add(cur['id']); grammar.append(cur)
        elif cur and l[:2] in ('E:', 'F:', 'X:', 'R:', 'C:'):
            k, v = l[:1], l[2:].strip()
            if k == 'E': cur['exp'] = v
            elif k == 'F': cur['f'] = v
            elif k == 'R': cur['err'].append(v)
            elif k == 'C': cur['cmp'] = v
            elif k == 'X':
                if ' = ' in v: zh, es = v.split(' = ', 1)
                elif '|' in v: zh, es = v.split('|', 1)
                else: zh, es = v, ''
                zh = zh.strip()
                py = '' if (cur['tema'] == 'fonetica' or '(' in zh) else sent_pinyin(zh)
                cur['ex'].append([zh, py, es.strip()])

# ---------------------------------------------------------------- escritura de ficheros
def js(name, header, var, obj, compact=False):
    with open(f'{OUT}/{name}', 'w', encoding='utf8') as fh:
        fh.write(header + '\n')
        if isinstance(obj, list) and not compact:
            fh.write(f'const {var} = [\n')
            fh.write(',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in obj))
            fh.write('\n];\n')
        elif isinstance(obj, dict) and not compact:
            fh.write(f'const {var} = {{\n')
            fh.write(',\n'.join(json.dumps(k, ensure_ascii=False) + ':' + json.dumps(v, ensure_ascii=False, separators=(',', ':')) for k, v in obj.items()))
            fh.write('\n};\n')
        else:
            fh.write(f'window.{var} = ' + json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + ';\n')

temas_js = [{'id': t[0], 'nombre': t[1], 'zh': t[2], 'icono': t[3], 'desc': t[4], 'subtemas': [{'id': s[0], 'nombre': s[1]} for s in t[5]]} for t in TOP]
js('vocab.js', '/* VOCAB · 4000 palabras HSK2 → HSK5+ (esquema documentado en data/schema.js). Generado por build/build.py; se puede editar a mano. */', 'VOCAB', vocab)
js('chars.js', '/* CHARS · descomposición ideográfica: "字": [componentes, explicación, nº de trazos]. Ver data/schema.js */', 'CHARS', CH)
js('grammar.js', '/* GRAMMAR · puntos gramaticales (esquema en data/schema.js) */', 'GRAMMAR', grammar)
js('strokes.js', '/* STROKE_DATA · trazos de hanzi-writer-data (Make Me a Hanzi, licencia Arphic PL). Se carga bajo demanda en el modo Escritura. */', 'STROKE_DATA', strokes_data, compact=True)

from collections import Counter
print('vocab', len(vocab), 'chars', len(CH), 'grammar', len(grammar), 'sin trazos', nostroke, stats)
print('niveles', Counter(w['lvl'] for w in vocab), 'temas gram', Counter(g['tema'] for g in grammar))
print('ej', vocab[23]['ex'], CH['想'], CH['休'], CH['好'], sep='\n')
