
/* =========================================================================
   汉字之路 · APLICACIÓN (js/app.js)
   -------------------------------------------------------------------------
   Solo lógica: el contenido vive en data/*.js (ver esquema en data/schema.js).
   Funciona igual en navegador (PWA) y dentro de Android (Capacitor):
   - Audio: plugin nativo TextToSpeech si existe; si no, Web Speech API.
   - Exportar: plugin Filesystem + Share si existe; si no, descarga normal.
   - Trazos: data/strokes.js se carga bajo demanda en el modo Escritura.
   ========================================================================= */
(function () {
'use strict';

/* ---------- Utilidades básicas ---------- */
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC[c]);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sample = (a, n) => shuffle(a).slice(0, n);
const DAY = 86400000;
const todayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const isHan = ch => /[\u3400-\u9fff\uf900-\ufaff]/.test(ch);
const hanChars = s => Array.from(String(s || '')).filter(isHan);
const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // sin acentos
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600); }

const POS = { n: 'sustantivo', v: 'verbo', adj: 'adjetivo', adv: 'adverbio', conj: 'conjunción', prep: 'preposición', cl: 'clasificador', pron: 'pronombre', num: 'numeral', part: 'partícula', expr: 'expresión' };
const TR = { t: 'transitivo', i: 'intransitivo', 't/i': 'transitivo e intransitivo' };
const LVL = { 2: 'HSK2', 3: 'HSK3', 4: 'HSK4', 5: 'HSK5+' };
const GTEMAS = { aspecto: 'Aspecto verbal', complementos: 'Complementos', comparacion: 'Comparación', estructuras: 'Estructuras', conectores: 'Conectores', modales: 'Verbos modales', adverbios: 'Adverbios', particulas: 'Partículas', negacion: 'Negación', preguntas: 'Preguntas', cantidad: 'Números y cantidad', tiempo: 'Expresiones de tiempo', preposiciones: 'Preposiciones', enfasis: 'Énfasis', formal: 'Registro formal (书面语)', fonetica: 'Fonética y tonos', discurso: 'Discurso y expresiones' };

/* =========================================================================
   PINYIN: segmentación, tonos y comparación de respuestas
   ========================================================================= */
const PV = 'aeiouüvāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ';
const SYL_RE = new RegExp('(?:zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?[' + PV + ']+(?:ng|n|r)?(?![' + PV + '])', 'gi');
const TONE_MARK = { '\u0304': 1, '\u0301': 2, '\u030C': 3, '\u0300': 4 };

function toneOf(syl) {
  for (const ch of syl.normalize('NFD')) if (TONE_MARK[ch]) return TONE_MARK[ch];
  return 5;
}
function baseOf(syl) {
  return syl.normalize('NFD').replace(/[\u0300\u0301\u0304\u030C]/g, '').normalize('NFC').toLowerCase().replace(/ü/g, 'v').replace(/u:/g, 'v');
}
/** Divide un texto pinyin en sílabas: [{s, tone, base}] (ignora espacios y signos). */
function syllables(p) {
  const out = [];
  String(p || '').split(/[\s'’\-·,，.。!?！？:：“”"]+/).forEach(chunk => {
    if (!chunk) return;
    let last = 0, m;
    SYL_RE.lastIndex = 0;
    while ((m = SYL_RE.exec(chunk))) {
      if (m.index > last && out.length) out[out.length - 1].s += chunk.slice(last, m.index); // restos (p. ej. erhua)
      out.push({ s: m[0], tone: toneOf(m[0]), base: baseOf(m[0]) });
      last = m.index + m[0].length;
    }
    if (last < chunk.length && out.length) out[out.length - 1].s += chunk.slice(last);
  });
  return out;
}
/** Pinyin coloreado por tono. */
function pyHTML(p) {
  const parts = String(p || '').split(/(\s+)/);
  return parts.map(part => {
    if (/^\s+$/.test(part) || !part) return part;
    let html = '', last = 0, m;
    SYL_RE.lastIndex = 0;
    while ((m = SYL_RE.exec(part))) {
      html += esc(part.slice(last, m.index));
      html += '<span class="tone' + toneOf(m[0]) + '">' + esc(m[0]) + '</span>';
      last = m.index + m[0].length;
    }
    return html + esc(part.slice(last));
  }).join('');
}
const plainPy = p => syllables(p).map(x => x.base).join('');

/** Normaliza lo que escribe el usuario: admite marcas (xiǎng) o números (xiang3), v/ü/u:. */
function normUserPinyin(input) {
  let s = String(input || '').trim().toLowerCase().replace(/u:/g, 'v').replace(/ü/g, 'v');
  if (/[\u0300-\u036f]|[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(s.normalize('NFC'))) {
    // Convertir marcas a números
    s = syllables(s).map(x => x.base + (x.tone < 5 ? x.tone : '')).join('');
  }
  return s.replace(/[\s'’\-]/g, '').replace(/[05]/g, '');
}
/** ¿Coincide la respuesta con el pinyin esperado? strict = exigir tonos. 一/不 admiten cualquier tono (sandhi). */
function pinyinMatches(input, expected, strict) {
  const u = normUserPinyin(input);
  const syl = syllables(expected);
  if (!strict) return u.replace(/[1-4]/g, '') === syl.map(x => x.base).join('');
  const pattern = syl.map(x => {
    if (x.base === 'yi' || x.base === 'bu') return x.base + '[1-4]?';
    return x.base + (x.tone < 5 ? x.tone : '');
  }).join('');
  return new RegExp('^' + pattern + '$').test(u);
}

/* =========================================================================
   ESTADO PERSISTENTE (localStorage)
   ========================================================================= */
const KEY = 'hanzi-ruta-v1';
const DEFAULT_STATE = () => ({
  srs: {},          // id → {ef, n, iv, due, lapses, ok, ko, last, q}
  log: {},          // 'AAAA-MM-DD' → {rev, ok, ko, nw}
  settings: { theme: null, newPerDay: 10, toneStrict: true, rate: 0.85, fcDir: 'zh' },
  lotes: []         // lotes JSON importados desde Ajustes
});
let S = DEFAULT_STATE();
try {
  const raw = localStorage.getItem(KEY);
  if (raw) { const parsed = JSON.parse(raw); S = Object.assign(DEFAULT_STATE(), parsed); S.settings = Object.assign(DEFAULT_STATE().settings, parsed.settings || {}); }
} catch (e) { /* almacenamiento no disponible: se trabaja en memoria */ }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* sin persistencia */ } }
function logDay() { const k = todayKey(); return S.log[k] || (S.log[k] = { rev: 0, ok: 0, ko: 0, nw: 0 }); }

/* =========================================================================
   BASE DE DATOS: fusión de datos + lotes
   ========================================================================= */
const DB = { temas: [], temaById: {}, vocab: [], byId: new Map(), chars: {}, strokes: {}, grammar: [], gById: new Map() };

function wordId(w) { return w.s + '|' + plainPy(w.p); }

/** Fusiona un lote {temas, vocab, chars, strokes, grammar}. Devuelve un informe. */
function mergeLote(l, origen) {
  const rep = { temas: 0, vocab: 0, actualizadas: 0, chars: 0, grammar: 0, errores: [] };
  if (!l || typeof l !== 'object') { rep.errores.push('Lote vacío o no es un objeto'); return rep; }
  (l.temas || []).forEach(t => {
    if (!t || !t.id || !t.nombre) { rep.errores.push('Tema sin id/nombre'); return; }
    const prev = DB.temaById[t.id];
    if (prev) { Object.assign(prev, t, { subtemas: mergeSubs(prev.subtemas, t.subtemas) }); }
    else { const nt = Object.assign({ icono: '📘', zh: '', desc: '', subtemas: [] }, t); DB.temas.push(nt); DB.temaById[t.id] = nt; }
    rep.temas++;
  });
  (l.vocab || []).forEach((w, i) => {
    if (!w || !w.s || !w.p || !w.es) { rep.errores.push('Palabra #' + i + ' sin s/p/es' + (origen ? ' (' + origen + ')' : '')); return; }
    const nw = Object.assign({ pos: ['n'], tags: [], lvl: 3, tema: 'otros', sub: '' }, w);
    if (!Array.isArray(nw.pos)) nw.pos = [nw.pos];
    if (!Array.isArray(nw.tags)) nw.tags = String(nw.tags).split(/[,\s]+/).filter(Boolean);
    nw.lvl = Math.min(5, Math.max(2, parseInt(nw.lvl, 10) || 3));
    nw.id = wordId(nw);
    nw._py = plainPy(nw.p);
    nw._pyT = fold(nw.p).replace(/\s+/g, '') ; // sin tonos ni espacios (para buscar)
    nw._pyM = String(nw.p).toLowerCase().replace(/\s+/g, ''); // con tonos
    nw._es = fold(nw.es);
    if (!DB.temaById[nw.tema]) { const t = { id: nw.tema, nombre: nw.tema, zh: '', icono: '📘', desc: '', subtemas: [] }; DB.temas.push(t); DB.temaById[t.id] = t; }
    if (DB.byId.has(nw.id)) { const idx = DB.vocab.indexOf(DB.byId.get(nw.id)); DB.vocab[idx] = nw; rep.actualizadas++; }
    else { DB.vocab.push(nw); rep.vocab++; }
    DB.byId.set(nw.id, nw);
  });
  Object.entries(l.chars || {}).forEach(([c, v]) => { if (Array.isArray(v)) { DB.chars[c] = v; rep.chars++; } });
  Object.assign(DB.strokes, l.strokes || {});
  (l.grammar || []).forEach(g => {
    if (!g || !g.id || !g.n) { rep.errores.push('Punto gramatical sin id/n'); return; }
    const ng = Object.assign({ lvl: 3, tema: 'estructuras', exp: '', f: '', ex: [], err: [], cmp: '' }, g);
    ng._s = fold([ng.n, ng.exp, ng.f, (ng.ex || []).map(e => e.join(' ')).join(' ')].join(' '));
    if (DB.gById.has(ng.id)) DB.grammar[DB.grammar.indexOf(DB.gById.get(ng.id))] = ng; else DB.grammar.push(ng);
    DB.gById.set(ng.id, ng); rep.grammar++;
  });
  return rep;
}
function mergeSubs(a = [], b = []) { const out = a.slice(); b.forEach(s => { if (!out.find(x => x.id === s.id)) out.push(s); }); return out; }

function buildDB() {
  mergeLote({ temas: TEMAS, vocab: VOCAB, chars: CHARS, strokes: STROKES, grammar: GRAMMAR }, 'datos base');
  LOTES.forEach((l, i) => mergeLote(l, 'LOTES[' + i + ']'));
  S.lotes.forEach((l, i) => mergeLote(l.data, 'importado ' + (l.nombre || i)));
}
buildDB();

/** Validación de contenido (úsala tras añadir un lote): ZH.validar() */
function validar() {
  const r = { palabras: DB.vocab.length, gramatica: DB.grammar.length, problemas: [], caracteresSinDescomponer: [] };
  const missing = new Set();
  DB.vocab.forEach(w => {
    const n = hanChars(w.s).length - (/r$/.test(w.p) && /儿$/.test(w.s) ? 1 : 0), ns = syllables(w.p).length;
    if (n && ns !== n) r.problemas.push(w.s + ': ' + ns + ' sílabas de pinyin para ' + n + ' caracteres');
    if (!w.ex || w.ex.length < 3) r.problemas.push(w.s + ': falta frase de ejemplo completa');
    else if (!w.ex[0].includes(w.s)) r.problemas.push(w.s + ': el ejemplo no contiene la palabra literal (no saldrá en «completar frase»)');
    if (!LVL[w.lvl]) r.problemas.push(w.s + ': nivel no válido');
    if (w.pos.includes('v') && !w.v) r.problemas.push(w.s + ': verbo sin ficha «v»');
    hanChars(w.s).forEach(c => { if (!DB.chars[c]) missing.add(c); });
  });
  DB.grammar.forEach(g => { if (!g.ex || g.ex.length < 2) r.problemas.push('Gramática ' + g.id + ': menos de 2 ejemplos'); });
  r.caracteresSinDescomponer = Array.from(missing);
  return r;
}

/* =========================================================================
   REPETICIÓN ESPACIADA (SM-2 simplificado)
   q: 0 = otra vez · 3 = difícil · 4 = bien · 5 = fácil
   ========================================================================= */
function card(id) { return S.srs[id]; }
function newCard() { return { ef: 2.5, n: 0, iv: 0, due: Date.now(), lapses: 0, ok: 0, ko: 0, last: 0, q: -1 }; }

function schedule(c, q) {
  const x = Object.assign({}, c);
  if (q < 3) {
    x.n = 0; x.iv = 0; x.lapses++; x.due = Date.now() + 10 * 60000; // vuelve en 10 minutos
  } else {
    if (x.n === 0) x.iv = q === 5 ? 4 : (q === 3 ? 1 : 1);
    else if (x.n === 1) x.iv = q === 3 ? 3 : (q === 5 ? 8 : 6);
    else x.iv = Math.max(x.iv + 1, Math.round(x.iv * (q === 3 ? 1.2 : q === 5 ? x.ef * 1.3 : x.ef)));
    x.n++;
    x.due = Date.now() + x.iv * DAY;
  }
  x.ef = Math.max(1.3, x.ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  x.q = q; x.last = Date.now();
  return x;
}
function previewIv(id, q) {
  const x = schedule(card(id) || newCard(), q);
  if (q < 3) return '10 min';
  return x.iv < 30 ? x.iv + ' d' : x.iv < 365 ? Math.round(x.iv / 30) + ' m' : (x.iv / 365).toFixed(1) + ' a';
}
function grade(id, q) {
  const isNew = !card(id);
  const x = schedule(card(id) || newCard(), q);
  if (q < 3) x.ko++; else x.ok++;
  S.srs[id] = x;
  const L = logDay(); L.rev++; if (q < 3) L.ko++; else L.ok++; if (isNew) L.nw++;
  save();
}
/** Registra una respuesta de test (no reprograma salvo fallo: entonces entra en el repaso). */
function quizResult(id, ok) {
  const L = logDay(); if (ok) L.ok++; else L.ko++;
  let c = card(id);
  if (!ok) { c = c || newCard(); c.ko++; c.n = 0; c.iv = 0; c.due = Date.now(); c.q = 0; c.last = Date.now(); S.srs[id] = c; }
  else if (c) { c.ok++; }
  save();
}
function status(id) {
  const c = card(id);
  if (!c) return 'none';
  if (c.q === 0 || (c.ko >= 2 && c.ko >= c.ok)) return 'weak';
  if (c.n >= 2 && c.iv >= 3) return 'learned';
  return 'learning';
}
const isMastered = id => { const c = card(id); return c && c.iv >= 21; };

/** Cola de repaso diario: vencidas + débiles + próximas a olvidar (hoy) + nuevas. */
function dailyQueue() {
  const now = Date.now(), endOfDay = new Date(); endOfDay.setHours(23, 59, 59, 999);
  const seen = DB.vocab.filter(w => card(w.id));
  const due = seen.filter(w => card(w.id).due <= endOfDay.getTime())
    .sort((a, b) => (status(b.id) === 'weak') - (status(a.id) === 'weak') || card(a.id).due - card(b.id).due);
  const left = Math.max(0, S.settings.newPerDay - (logDay().nw || 0));
  const fresh = DB.vocab.filter(w => !card(w.id)).sort((a, b) => a.lvl - b.lvl).slice(0, left);
  return { due: due.map(w => w.id), fresh: fresh.map(w => w.id), overdue: due.filter(w => card(w.id).due <= now).length };
}
function streak() {
  const active = k => { const l = S.log[k]; return l && (l.rev + l.ok + l.ko) > 0; };
  let d = new Date(), n = 0;
  if (!active(todayKey(d))) d = new Date(Date.now() - DAY);
  while (active(todayKey(d))) { n++; d = new Date(d.getTime() - DAY); }
  return n;
}
function bestStreak() {
  const keys = Object.keys(S.log).filter(k => { const l = S.log[k]; return l.rev + l.ok + l.ko > 0; }).sort();
  let best = 0, cur = 0, prev = null;
  keys.forEach(k => { const t = new Date(k + 'T12:00:00').getTime(); cur = prev && Math.round((t - prev) / DAY) === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = t; });
  return best;
}

/* =========================================================================
   AUDIO (Web Speech API)
   ========================================================================= */
let zhVoice = null, warnedVoice = false;
function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  zhVoice = vs.find(v => /zh[-_]CN/i.test(v.lang)) || vs.find(v => /^zh/i.test(v.lang) && !/HK|TW/i.test(v.lang)) || vs.find(v => /^zh/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
/** Plugin nativo de Capacitor (si la app corre como APK). */
const nativeTTS = () => (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TextToSpeech) || null;
function speak(text) {
  const tts = nativeTTS();
  if (tts) {
    tts.stop().catch(() => {}).then(() => tts.speak({ text, lang: 'zh-CN', rate: S.settings.rate || 0.85, pitch: 1, volume: 1, category: 'playback' }))
      .catch(() => { if (!warnedVoice) { toast('Instala una voz china en Ajustes de Android › Texto a voz.'); warnedVoice = true; } });
    return;
  }
  if (!('speechSynthesis' in window)) { if (!warnedVoice) { toast('Tu navegador no admite síntesis de voz.'); warnedVoice = true; } return; }
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN'; u.rate = S.settings.rate || 0.85;
    if (zhVoice) u.voice = zhVoice;
    else if (!warnedVoice) { toast('No se encontró voz china instalada; se intentará con la predeterminada.'); warnedVoice = true; }
    speechSynthesis.speak(u);
  } catch (e) { /* ignorar */ }
}

/* =========================================================================
   FRAGMENTOS DE INTERFAZ
   ========================================================================= */
const lvlChip = l => '<span class="chip l' + l + '">' + LVL[l] + '</span>';
const sayBtn = (t, title) => '<button class="audio" data-say="' + esc(t) + '" title="' + esc(title || 'Escuchar') + '" aria-label="Escuchar">🔊</button>';
const posText = w => w.pos.map(p => POS[p] || p).join(' / ');

function wordCard(w) {
  return '<div class="w" data-word="' + esc(w.id) + '"><span class="dot ' + status(w.id) + '"></span>' +
    '<div class="h">' + esc(w.s) + '</div><div class="m"><div class="p">' + pyHTML(w.p) + '</div>' +
    '<div class="e">' + esc(w.es) + '</div></div></div>';
}
/* Las listas largas se pintan por páginas para que el móvil vaya fluido. */
const PAGE = 120;
let MORE = null; // {list, n} de la última lista paginada
function wordGrid(list) {
  if (!list.length) return '<div class="empty">No hay palabras con estos filtros.</div>';
  MORE = { list, n: Math.min(PAGE, list.length) };
  return '<div class="wlist" id="wgrid">' + list.slice(0, MORE.n).map(wordCard).join('') + '</div>' + moreBtn();
}
function moreBtn() { return MORE && MORE.n < MORE.list.length ? '<div class="row" style="justify-content:center;margin:12px 0" id="moreBox"><button class="btn" data-more>Mostrar más (' + (MORE.list.length - MORE.n) + ' restantes)</button></div>' : ''; }
function showMore() {
  if (!MORE) return; const g = $('#wgrid'), box = $('#moreBox'); if (!g) return;
  const next = MORE.list.slice(MORE.n, MORE.n + PAGE); MORE.n += next.length;
  g.insertAdjacentHTML('beforeend', next.map(wordCard).join(''));
  if (box) box.outerHTML = moreBtn();
}

function decompHTML(w) {
  const chars = Array.from(new Set(hanChars(w.s)));
  return chars.map(c => {
    const d = DB.chars[c];
    const tc = w.t ? Array.from(w.t)[Array.from(w.s).indexOf(c)] : '';
    return '<div class="decomp"><span class="c">' + esc(c) + '</span>' + (tc && tc !== c ? '<span class="trad" title="tradicional">' + esc(tc) + '</span> ' : '') +
      (d ? '<b>' + esc(d[0]) + '</b> · <span class="muted small">' + esc(d[2]) + ' trazos</span><div>' + esc(d[1]) + '</div>'
         : '<span class="muted">Descomposición pendiente (añádela en CHARS).</span>') +
      ' <a href="#/escritura/' + encodeURIComponent(c) + '" class="small" data-close>✍️ practicar</a></div>';
  }).join('');
}
function verbHTML(v) {
  if (!v) return '';
  return '<h3 style="margin-top:14px">Ficha verbal</h3><dl class="kv">' +
    '<dt>Tipo</dt><dd>' + esc(TR[v.tr] || v.tr || '—') + (v.sep ? ' · <span class="chip">separable (离合词)</span>' : '') + '</dd>' +
    (v.comp ? '<dt>Complementos</dt><dd class="hzs">' + esc(v.comp) + '</dd>' : '') +
    (v.pat && v.pat.length ? '<dt>Patrones</dt><dd class="hzs">' + v.pat.map(esc).join('<br>') + '</dd>' : '') + '</dl>';
}
function exampleHTML(ex) {
  if (!ex) return '';
  return '<div class="example"><div class="zh">' + esc(ex[0]) + ' ' + sayBtn(ex[0]) + '</div><div>' + esc(ex[1]) + '</div><div class="muted">' + esc(ex[2]) + '</div></div>';
}

/* ---------- Modal de detalle de palabra ---------- */
function openWord(id) {
  const w = DB.byId.get(id); if (!w) return;
  const t = DB.temaById[w.tema], c = card(id);
  const sub = t && (t.subtemas || []).find(s => s.id === w.sub);
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = '<div class="modal" role="dialog" aria-modal="true">' +
    '<button class="icon-btn x" data-close aria-label="Cerrar">✕</button>' +
    '<div class="row" style="align-items:flex-end;gap:14px"><div class="big-hz">' + esc(w.s) + '</div>' +
    (w.t ? '<div class="trad" title="Tradicional">' + esc(w.t) + '<div class="small muted" style="font-family:var(--ui)">tradicional</div></div>' : '') + '</div>' +
    '<div class="row" style="font-size:20px;margin:4px 0">' + pyHTML(w.p) + sayBtn(w.s) + '</div>' +
    '<div style="font-size:17px;margin-bottom:8px">' + esc(w.es) + '</div>' +
    '<div class="row">' + lvlChip(w.lvl) + '<span class="chip">' + esc(posText(w)) + '</span>' +
    (t ? '<span class="chip">' + esc(t.icono + ' ' + t.nombre + (sub ? ' › ' + sub.nombre : '')) + '</span>' : '') +
    w.tags.map(g => '<span class="chip click" data-tag="' + esc(g) + '">#' + esc(g) + '</span>').join('') + '</div>' +
    (w.nota ? '<p class="small" style="margin:12px 0 0">💡 ' + esc(w.nota) + '</p>' : '') +
    '<h3 style="margin-top:14px">Descomposición</h3>' + decompHTML(w) +
    '<h3 style="margin-top:14px">Ejemplo</h3>' + exampleHTML(w.ex) + verbHTML(w.v) +
    '<p class="small muted" style="margin-top:14px">' + (c ? 'Repasos: ' + (c.ok + c.ko) + ' · aciertos ' + c.ok + ' · fallos ' + c.ko + ' · próximo repaso: ' + new Date(c.due).toLocaleDateString('es-ES') : 'Aún no la has estudiado.') + '</p>' +
    '<div class="row"><button class="btn sm" data-learn="' + esc(id) + '">' + (c ? '↺ Repasar ahora' : '＋ Añadir a mi repaso') + '</button></div>' +
    '</div>';
  document.body.appendChild(bg);
  bg.addEventListener('click', e => {
    if (e.target === bg || e.target.closest('[data-close]')) { bg.remove(); return; }
    const tg = e.target.closest('[data-tag]'); if (tg) { bg.remove(); goSearch('#' + tg.dataset.tag); return; }
    const lb = e.target.closest('[data-learn]');
    if (lb) { const x = card(id) || newCard(); x.due = Date.now(); S.srs[id] = x; save(); toast('Añadida al repaso de hoy'); bg.remove(); }
  });
}

/* =========================================================================
   NAVEGACIÓN / ENRUTADOR (hash)
   ========================================================================= */
const view = $('#view');
let cleanup = null; // función de limpieza de la vista actual
function go(h) { location.hash = h; }
function goSearch(q) { $('#q').value = q; go('#/buscar/' + encodeURIComponent(q)); }

function renderSide(active) {
  const count = id => DB.vocab.filter(w => w.tema === id).length;
  const dq = dailyQueue();
  const item = (r, ic, txt, n) => '<a href="#/' + r + '" class="' + (active === r ? 'on' : '') + '"><span class="ic">' + ic + '</span>' + esc(txt) + (n != null ? '<span class="n">' + n + '</span>' : '') + '</a>';
  $('#side').innerHTML = '<h4>Estudio</h4>' + item('inicio', '⌂', 'Inicio') + item('repaso', '☀', 'Repaso diario', dq.due.length + dq.fresh.length) +
    item('tarjetas', '❐', 'Tarjetas') + item('quiz', '✓', 'Test') + item('escritura', '✍', 'Escritura') +
    '<h4>Contenido</h4>' + item('temas', '▦', 'Todos los temas', DB.vocab.length) + item('verbos', '⚙', 'Verbos', DB.vocab.filter(w => w.pos.includes('v')).length) +
    item('gramatica', '文', 'Gramática', DB.grammar.length) +
    '<h4>Temas</h4>' + DB.temas.map(t => item('tema/' + t.id, t.icono, t.nombre, count(t.id))).join('') +
    '<h4>Tú</h4>' + item('progreso', '📈', 'Progreso') + item('ajustes', '⚙', 'Ajustes') + item('ayuda', '?', 'Ayuda y plan');
  $$('#bnav a').forEach(a => a.classList.toggle('on', a.dataset.r === active.split('/')[0]));
}

function router() {
  $$('.modal-bg').forEach(m => m.remove()); // cerrar fichas abiertas al navegar
  if (cleanup) { try { cleanup(); } catch (e) { /* */ } cleanup = null; }
  closeMenu();
  let h = location.hash.replace(/^#\/?/, '');
  try { h = decodeURIComponent(h); } catch (e) { /* hash mal formado */ }
  h = h || 'inicio';
  const [r, ...rest] = h.split('/');
  const arg = rest.join('/');
  const routes = { inicio: vInicio, temas: vTemas, tema: vTema, verbos: vVerbos, gramatica: vGramatica, tarjetas: vTarjetas, repaso: vRepaso, quiz: vQuiz, escritura: vEscritura, progreso: vProgreso, ajustes: vAjustes, ayuda: vAyuda, buscar: vBuscar };
  const fn = routes[r] || vInicio;
  renderSide(r === 'tema' ? 'tema/' + arg : (routes[r] ? r : 'inicio'));
  fn(arg);
  $('#main').scrollTop = 0;
}

/* =========================================================================
   VISTAS
   ========================================================================= */

/* ---------- Inicio ---------- */
function vInicio() {
  const dq = dailyQueue(), seen = DB.vocab.filter(w => card(w.id));
  const learned = DB.vocab.filter(w => status(w.id) === 'learned').length;
  const tot = Object.values(S.log).reduce((a, l) => ({ ok: a.ok + l.ok, ko: a.ko + l.ko }), { ok: 0, ko: 0 });
  const acc = tot.ok + tot.ko ? Math.round(tot.ok * 100 / (tot.ok + tot.ko)) + '%' : '—';
  const wod = DB.vocab[(Math.floor(Date.now() / DAY)) % DB.vocab.length];
  view.innerHTML = '<h1>你好！欢迎回来</h1><p class="sub">Tu ruta de HSK2 a nivel intermedio-avanzado, por temas.</p>' +
    '<div class="card" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;border-color:var(--accent)">' +
    '<div style="flex:1;min-width:220px"><h2 style="margin:0">☀ Repaso de hoy</h2><p class="muted" style="margin:4px 0 0">' +
    dq.due.length + ' para repasar (' + dq.overdue + ' vencidas) · ' + dq.fresh.length + ' nuevas</p></div>' +
    '<button class="btn pri" data-go="#/repaso"' + (dq.due.length + dq.fresh.length ? '' : ' disabled') + '>Empezar repaso</button></div>' +
    '<div class="grid g4" style="margin-top:14px">' +
    stat(streak() + ' 🔥', 'días de racha') + stat(learned, 'palabras aprendidas') + stat(seen.length + '/' + DB.vocab.length, 'palabras vistas') + stat(acc, 'precisión global') + '</div>' +
    '<h2>Palabra del día</h2><div class="card row" style="gap:18px"><div class="big-hz" style="cursor:pointer" data-word="' + esc(wod.id) + '">' + esc(wod.s) + '</div><div style="flex:1;min-width:200px"><div style="font-size:18px">' + pyHTML(wod.p) + sayBtn(wod.s) + '</div><div>' + esc(wod.es) + '</div><div class="small muted hzs" style="margin-top:6px">' + esc(wod.ex ? wod.ex[0] : '') + '</div></div></div>' +
    '<h2>Accesos rápidos</h2><div class="grid g3">' +
    quick('#/tarjetas', '❐', 'Tarjetas', 'Repetición espaciada por tema o nivel') + quick('#/quiz', '✓', 'Test', 'Elección múltiple, pinyin, audio, frases') +
    quick('#/escritura', '✍', 'Escritura', 'Practica trazos en el lienzo') + quick('#/gramatica', '文', 'Gramática', DB.grammar.length + ' puntos con ejemplos') + '</div>' +
    '<h2>Temas</h2>' + temaCards();
}
const stat = (b, s) => '<div class="card stat"><b>' + b + '</b><span>' + esc(s) + '</span></div>';
const quick = (h, ic, t, d) => '<div class="card topic" data-go="' + h + '"><div class="ic">' + ic + '</div><h3>' + esc(t) + '</h3><div class="small muted">' + esc(d) + '</div></div>';

function temaCards() {
  return '<div class="grid g3">' + DB.temas.map(t => {
    const ws = DB.vocab.filter(w => w.tema === t.id), l = ws.filter(w => status(w.id) === 'learned').length;
    const pct = ws.length ? Math.round(l * 100 / ws.length) : 0;
    return '<div class="card topic" data-go="#/tema/' + esc(t.id) + '"><span class="zh">' + esc(t.zh) + '</span><div class="ic">' + t.icono + '</div><h3>' + esc(t.nombre) + '</h3>' +
      '<div class="small muted" style="min-height:2.6em">' + esc(t.desc) + '</div><div class="row small muted" style="justify-content:space-between;margin:6px 0 4px"><span>' + ws.length + ' palabras</span><span>' + pct + '%</span></div><div class="bar"><i style="width:' + pct + '%"></i></div></div>';
  }).join('') + '</div>';
}

/* ---------- Temas ---------- */
function vTemas() { view.innerHTML = '<h1>Temas</h1><p class="sub">' + DB.vocab.length + ' palabras en ' + DB.temas.length + ' temas. Pulsa un tema para ver sus subtemas.</p>' + temaCards(); }

function vTema(id) {
  const t = DB.temaById[id]; if (!t) return vTemas();
  const all = DB.vocab.filter(w => w.tema === id);
  const f = { sub: '', lvl: 0, st: '' };
  view.innerHTML = '<h1>' + t.icono + ' ' + esc(t.nombre) + ' <span class="hz muted">' + esc(t.zh) + '</span></h1><p class="sub">' + esc(t.desc) + '</p>' +
    '<div class="row" style="margin-bottom:10px"><button class="btn pri sm" data-go="#/tarjetas/tema:' + esc(id) + '">❐ Estudiar con tarjetas</button><button class="btn sm" data-go="#/quiz/tema:' + esc(id) + '">✓ Test del tema</button></div>' +
    '<div class="row" id="fsub" style="margin:8px 0"></div><div class="row" id="flvl" style="margin:8px 0"></div><div id="wl"></div>';
  const subs = [{ id: '', nombre: 'Todos' }].concat(t.subtemas || []);
  function draw() {
    $('#fsub').innerHTML = subs.map(s => '<span class="chip click ' + (f.sub === s.id ? 'on' : '') + '" data-sub="' + esc(s.id) + '">' + esc(s.nombre) + ' (' + (s.id ? all.filter(w => w.sub === s.id).length : all.length) + ')</span>').join('');
    $('#flvl').innerHTML = [0, 2, 3, 4, 5].map(l => '<span class="chip click ' + (f.lvl === l ? 'on' : '') + '" data-lvl="' + l + '">' + (l ? LVL[l] : 'Todos los niveles') + '</span>').join('') +
      ['', 'none', 'weak', 'learned'].map(s => '<span class="chip click ' + (f.st === s ? 'on' : '') + '" data-st="' + s + '">' + ({ '': 'Cualquier estado', none: 'Nuevas', weak: 'Débiles', learned: 'Aprendidas' })[s] + '</span>').join('');
    const list = all.filter(w => (!f.sub || w.sub === f.sub) && (!f.lvl || w.lvl === f.lvl) && (!f.st || status(w.id) === f.st));
    $('#wl').innerHTML = wordGrid(list);
  }
  view.onclick = e => {
    const c = e.target.closest('[data-sub],[data-lvl],[data-st]'); if (!c) return;
    if (c.dataset.sub != null) f.sub = c.dataset.sub; if (c.dataset.lvl != null) f.lvl = +c.dataset.lvl; if (c.dataset.st != null) f.st = c.dataset.st; draw();
  };
  cleanup = () => { view.onclick = null; };
  draw();
}

/* ---------- Verbos ---------- */
function vVerbos() {
  const verbs = DB.vocab.filter(w => w.pos.includes('v'));
  const f = { tr: '', sep: '', lvl: 0, tema: '' };
  view.innerHTML = '<h1>Verbos</h1><p class="sub">Transitividad, verbos separables (离合词), complementos frecuentes y patrones.</p>' +
    '<div class="row" style="margin-bottom:12px">' +
    '<select id="vtr"><option value="">Transitividad: todas</option><option value="t">Transitivos</option><option value="i">Intransitivos</option><option value="t/i">Ambos</option></select>' +
    '<select id="vsep"><option value="">Separables y no separables</option><option value="1">Solo separables (离合词)</option><option value="0">No separables</option></select>' +
    '<select id="vlvl"><option value="0">Todos los niveles</option>' + [2, 3, 4, 5].map(l => '<option value="' + l + '">' + LVL[l] + '</option>').join('') + '</select>' +
    '<select id="vtema"><option value="">Todos los temas</option>' + DB.temas.map(t => '<option value="' + esc(t.id) + '">' + esc(t.nombre) + '</option>').join('') + '</select><span class="muted small" id="vc"></span></div><div id="vl" class="grid g2"></div>';
  function draw() {
    const list = verbs.filter(w => { const v = w.v || {}; return (!f.tr || v.tr === f.tr) && (!f.sep || (!!v.sep) === (f.sep === '1')) && (!f.lvl || w.lvl === f.lvl) && (!f.tema || w.tema === f.tema); });
    let shown = Math.min(PAGE, list.length);
    const vcard = w => { const v = w.v || {}; return '<div class="card" data-word="' + esc(w.id) + '" style="cursor:pointer">' +
      '<div class="row"><span class="hz" style="font-size:30px">' + esc(w.s) + '</span><span>' + pyHTML(w.p) + '</span><span class="muted">' + esc(w.es) + '</span></div>' +
      '<div class="row" style="margin:6px 0">' + lvlChip(w.lvl) + '<span class="chip">' + esc(TR[v.tr] || '—') + '</span>' + (v.sep ? '<span class="chip">separable</span>' : '') + '</div>' +
      (v.comp ? '<div class="small hzs"><b>Compl.:</b> ' + esc(v.comp) + '</div>' : '') +
      (v.pat ? '<div class="small hzs"><b>Patrones:</b> ' + v.pat.map(esc).join(' · ') + '</div>' : '') + '</div>'; };
    const btn = () => shown < list.length ? '<div class="row" style="justify-content:center;grid-column:1/-1" id="vmore"><button class="btn" data-vmore>Mostrar más (' + (list.length - shown) + ')</button></div>' : '';
    $('#vc').textContent = list.length + ' verbos';
    $('#vl').innerHTML = list.length ? list.slice(0, shown).map(vcard).join('') + btn() : '<div class="empty">Sin resultados.</div>';
    window._vmore = () => { const nx = list.slice(shown, shown + PAGE); shown += nx.length; $('#vmore').outerHTML = nx.map(vcard).join('') + btn(); };
  }
  ['vtr', 'vsep', 'vlvl', 'vtema'].forEach(idn => $('#' + idn).addEventListener('change', e => { const k = { vtr: 'tr', vsep: 'sep', vlvl: 'lvl', vtema: 'tema' }[idn]; f[k] = k === 'lvl' ? +e.target.value : e.target.value; draw(); }));
  draw();
}

/* ---------- Gramática ---------- */
function vGramatica() {
  const f = { lvl: 0, tema: '', q: '' };
  const temas = Array.from(new Set(DB.grammar.map(g => g.tema)));
  view.innerHTML = '<h1>Gramática</h1><p class="sub">' + DB.grammar.length + ' puntos. Filtra por nivel y tema; pulsa un punto para desplegarlo.</p>' +
    '<div class="row" style="margin-bottom:8px" id="glvl"></div><div class="row" style="margin-bottom:14px"><select id="gtema"><option value="">Todos los temas</option>' +
    temas.map(t => '<option value="' + esc(t) + '">' + esc(GTEMAS[t] || t) + '</option>').join('') + '</select><input type="text" id="gq" placeholder="Filtrar: 把, comparación, resultado…" style="flex:1;min-width:180px"></div><div id="gl"></div>';
  function draw() {
    $('#glvl').innerHTML = [0, 2, 3, 4, 5].map(l => '<span class="chip click ' + (f.lvl === l ? 'on' : '') + '" data-gl="' + l + '">' + (l ? LVL[l] : 'Todos') + '</span>').join('');
    const q = fold(f.q);
    const list = DB.grammar.filter(g => (!f.lvl || g.lvl === f.lvl) && (!f.tema || g.tema === f.tema) && (!q || g._s.includes(q)));
    $('#gl').innerHTML = list.length ? list.map(grammarHTML).join('') : '<div class="empty">Sin resultados.</div>';
  }
  $('#glvl').addEventListener('click', e => { const c = e.target.closest('[data-gl]'); if (c) { f.lvl = +c.dataset.gl; draw(); } });
  $('#gtema').addEventListener('change', e => { f.tema = e.target.value; draw(); });
  $('#gq').addEventListener('input', e => { f.q = e.target.value; draw(); });
  draw();
}
function grammarHTML(g, open) {
  return '<details class="card gp"' + (open ? ' open' : '') + '><summary><h3>' + esc(g.n) + '</h3>' + lvlChip(g.lvl) + '<span class="chip">' + esc(GTEMAS[g.tema] || g.tema) + '</span></summary>' +
    '<p>' + esc(g.exp) + '</p>' + (g.f ? '<div class="formula">' + esc(g.f) + '</div>' : '') +
    (g.ex || []).map(exampleHTML).join('<div style="height:6px"></div>') +
    (g.err && g.err.length ? '<h3 style="margin-top:12px">⚠ Errores típicos de hispanohablantes</h3>' + g.err.map(x => '<div class="err hzs">' + esc(x) + '</div>').join('') : '') +
    (g.cmp ? '<h3 style="margin-top:12px">⇄ Comparación</h3><div class="cmp hzs">' + esc(g.cmp) + '</div>' : '') + '</details>';
}

/* ---------- Buscador global ---------- */
function searchWords(qRaw) {
  const q = qRaw.trim(); if (!q) return [];
  if (q[0] === '#') { const t = fold(q.slice(1)); return DB.vocab.filter(w => w.tags.some(g => fold(g).includes(t)) || w.tema === t); }
  const qf = fold(q).replace(/\s+/g, ''), qm = q.toLowerCase().replace(/\s+/g, ''), qn = normUserPinyin(q).replace(/\d/g, '');
  const hasTone = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(qm);
  const res = [];
  DB.vocab.forEach(w => {
    let score = 0;
    if (hanChars(q).length) { if (w.s === q || w.t === q) score = 100; else if (w.s.includes(q) || (w.t && w.t.includes(q))) score = 60; }
    else {
      if (hasTone) { if (w._pyM === qm) score = 95; else if (w._pyM.startsWith(qm)) score = 70; else if (w._pyM.includes(qm)) score = 40; }
      else if (qn && /^[a-z]+$/.test(qn)) { if (w._py === qn) score = 90; else if (w._py.startsWith(qn)) score = 55; }
      const es = w._es;
      if (new RegExp('(^|[^a-z])' + qf.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(es)) score = Math.max(score, es.startsWith(qf) ? 85 : 65);
      else if (es.includes(qf) && qf.length > 2) score = Math.max(score, 35);
      if (w.tags.some(g => fold(g) === qf)) score = Math.max(score, 50);
    }
    if (score) res.push([score, w]);
  });
  return res.sort((a, b) => b[0] - a[0] || a[1].lvl - b[1].lvl).map(x => x[1]);
}
function vBuscar(q) {
  q = q || $('#q').value || '';
  const ws = searchWords(q), qf = fold(q.replace(/^#/, ''));
  const gs = qf ? DB.grammar.filter(g => g._s.includes(qf) || (hanChars(q).length && (g.f + g.n).includes(q))) : [];
  view.innerHTML = '<h1>Búsqueda: «' + esc(q) + '»</h1><p class="sub">' + ws.length + ' palabras · ' + gs.length + ' puntos de gramática. Consejo: usa <kbd>#etiqueta</kbd> para filtrar por etiqueta.</p>' +
    wordGrid(ws) + (gs.length ? '<h2>Gramática</h2>' + gs.map(g => grammarHTML(g)).join('') : '');
}

/* ---------- Tarjetas (flashcards SRS) ---------- */
let FC = null; // sesión activa
function deckFrom(spec) {
  const [kind, val] = String(spec || '').split(':');
  let list = DB.vocab;
  if (kind === 'tema') list = list.filter(w => w.tema === val);
  else if (kind === 'nivel') list = list.filter(w => w.lvl === +val);
  else if (kind === 'verbos') list = list.filter(w => w.pos.includes('v'));
  else if (kind === 'debiles') list = list.filter(w => status(w.id) === 'weak');
  else if (kind === 'grupo') list = list.filter(w => w.tags.includes(val));
  return list;
}
function vTarjetas(spec) {
  if (spec) return startFC(orderDeck(deckFrom(spec)).map(w => w.id), 'Tarjetas · ' + specName(spec));
  view.innerHTML = '<h1>Tarjetas</h1><p class="sub">Repetición espaciada (SM-2). Las palabras que marques «otra vez» vuelven en esta misma sesión y en 10 minutos.</p>' +
    '<div class="card"><div class="row"><label>Mazo <select id="fspec"><option value="repaso">☀ Repaso diario</option><option value="todas">Todas las palabras</option><option value="debiles">Solo débiles</option><option value="verbos">Solo verbos</option>' +
    [2, 3, 4, 5].map(l => '<option value="nivel:' + l + '">Nivel ' + LVL[l] + '</option>').join('') +
    DB.temas.map(t => '<option value="tema:' + esc(t.id) + '">Tema: ' + esc(t.nombre) + '</option>').join('') + '</select></label>' +
    '<label>Dirección <select id="fdir"><option value="zh">汉字 → español</option><option value="es">español → 汉字</option><option value="py">pinyin → 汉字 + español</option></select></label>' +
    '<label>Máx. <input type="number" id="fmax" value="30" min="5" max="500" style="width:80px"></label>' +
    '<button class="btn pri" id="fgo">Empezar</button></div><p class="small muted" style="margin-bottom:0">Atajos: <kbd>Espacio</kbd> girar · <kbd>1</kbd> otra vez · <kbd>2</kbd> difícil · <kbd>3</kbd> bien · <kbd>4</kbd> fácil · <kbd>P</kbd> pronunciar</p></div>';
  $('#fdir').value = S.settings.fcDir;
  $('#fgo').onclick = () => {
    S.settings.fcDir = $('#fdir').value; save();
    const sp = $('#fspec').value, max = Math.max(5, +$('#fmax').value || 30);
    if (sp === 'repaso') return go('#/repaso');
    const ids = orderDeck(deckFrom(sp === 'todas' ? '' : sp)).slice(0, max).map(w => w.id);
    startFC(ids, 'Tarjetas · ' + specName(sp));
  };
}
function specName(sp) { const [k, v] = sp.split(':'); return k === 'tema' ? (DB.temaById[v] || {}).nombre : k === 'nivel' ? LVL[v] : k === 'verbos' ? 'Verbos' : k === 'debiles' ? 'Débiles' : 'Todas'; }
/** Ordena: vencidas primero, luego nuevas, luego el resto por fecha de repaso. */
function orderDeck(list) {
  const now = Date.now();
  const rank = w => { const c = card(w.id); if (!c) return 1; if (c.due <= now) return 0; return 2; };
  return shuffle(list).sort((a, b) => rank(a) - rank(b) || ((card(a.id) || {}).due || 0) - ((card(b.id) || {}).due || 0));
}
function vRepaso() {
  const dq = dailyQueue();
  const ids = dq.due.concat(dq.fresh);
  if (!ids.length) { view.innerHTML = '<h1>Repaso diario</h1><div class="card empty">🎉 ¡Todo al día! No hay repasos pendientes. Puedes estudiar un tema nuevo o hacer un test.<br><br><button class="btn pri" data-go="#/temas">Ver temas</button></div>'; return; }
  startFC(ids, 'Repaso diario · ' + dq.due.length + ' repasos + ' + dq.fresh.length + ' nuevas');
}
function startFC(ids, title) {
  if (!ids.length) { view.innerHTML = '<h1>Tarjetas</h1><div class="card empty">Este mazo está vacío.</div>'; return; }
  FC = { ids: ids.slice(), i: 0, flipped: false, title, done: 0, again: 0, dir: S.settings.fcDir };
  cleanup = () => { FC = null; };
  drawFC();
}
function drawFC() {
  if (!FC) return;
  if (FC.i >= FC.ids.length) {
    view.innerHTML = '<div class="fc-wrap"><h1>¡Sesión completada!</h1><div class="card"><p>Has repasado <b>' + FC.done + '</b> tarjetas (' + FC.again + ' marcadas «otra vez»).</p><div class="row"><button class="btn pri" data-go="#/inicio">Volver al inicio</button><button class="btn" data-go="#/quiz">Hacer un test</button></div></div></div>';
    FC = null; renderSide('tarjetas'); return;
  }
  const w = DB.byId.get(FC.ids[FC.i]);
  const front = FC.dir === 'es' ? '<div style="font-size:26px">' + esc(w.es) + '</div><div class="muted small">' + esc(posText(w)) + '</div>'
    : FC.dir === 'py' ? '<div style="font-size:34px">' + pyHTML(w.p) + '</div>'
    : '<div class="big-hz">' + esc(w.s) + '</div>';
  const back = '<div class="back">' + (FC.dir !== 'zh' ? '<div class="big-hz">' + esc(w.s) + '</div>' : '') +
    (w.t ? '<div class="trad">' + esc(w.t) + '</div>' : '') +
    '<div style="font-size:22px">' + pyHTML(w.p) + sayBtn(w.s) + '</div><div style="font-size:18px">' + esc(w.es) + '</div>' +
    '<div class="row" style="justify-content:center;margin:8px 0">' + lvlChip(w.lvl) + '<span class="chip">' + esc(posText(w)) + '</span></div>' +
    '<div style="text-align:left">' + exampleHTML(w.ex) + '</div></div>';
  const st = card(w.id);
  view.innerHTML = '<div class="fc-wrap"><div class="progress-top"><span>' + esc(FC.title) + '</span><span>' + (FC.i + 1) + ' / ' + FC.ids.length + (st ? '' : ' · <b style="color:var(--accent)">nueva</b>') + '</span></div>' +
    '<div class="bar" style="margin-bottom:12px"><i style="width:' + Math.round(FC.i * 100 / FC.ids.length) + '%"></i></div>' +
    '<div class="card fc" id="fcCard">' + front + (FC.flipped ? back : '<p class="muted small" style="margin-top:22px">Toca para ver la respuesta</p>') + '</div>' +
    (FC.flipped ? '<div class="grades">' + [[0, 'Otra vez', 'again'], [3, 'Difícil', 'hard'], [4, 'Bien', 'good'], [5, 'Fácil', 'easy']].map(g =>
      '<button class="btn g-' + g[2] + '" data-g="' + g[0] + '">' + g[1] + '<small>' + previewIv(w.id, g[0]) + '</small></button>').join('') + '</div>'
      : '<div class="row" style="justify-content:center;margin-top:14px"><button class="btn pri" id="flip">Mostrar respuesta</button><button class="btn" data-say="' + esc(w.s) + '">🔊</button></div>') +
    '<p class="center small" style="text-align:center"><a href="#" id="fcInfo">Ver ficha completa</a></p></div>';
  $('#fcCard').onclick = e => { if (!e.target.closest('[data-say]') && !FC.flipped) flipFC(); };
  if ($('#flip')) $('#flip').onclick = flipFC;
  $$('[data-g]').forEach(b => b.onclick = () => gradeFC(+b.dataset.g));
  $('#fcInfo').onclick = e => { e.preventDefault(); openWord(w.id); };
}
function flipFC() { FC.flipped = true; drawFC(); const w = DB.byId.get(FC.ids[FC.i]); if (FC.dir !== 'zh') speak(w.s); }
function gradeFC(q) {
  const id = FC.ids[FC.i];
  grade(id, q); FC.done++;
  if (q === 0) { FC.again++; FC.ids.splice(Math.min(FC.ids.length, FC.i + 4), 0, id); } // reaparece pronto
  FC.i++; FC.flipped = false; drawFC();
}
document.addEventListener('keydown', e => {
  if (!FC || /INPUT|TEXTAREA|SELECT/.test((e.target.tagName || ''))) return;
  if (e.code === 'Space') { e.preventDefault(); if (!FC.flipped) flipFC(); }
  else if (FC.flipped && ['1', '2', '3', '4'].includes(e.key)) gradeFC([0, 3, 4, 5][+e.key - 1]);
  else if (e.key === 'p' || e.key === 'P') { const w = DB.byId.get(FC.ids[FC.i]); if (w) speak(w.s); }
});

/* ---------- Test / Quiz ---------- */
let QZ = null;
const QTYPES = { mix: 'Mixto', mces: 'Carácter → significado', mczh: 'Significado → carácter', pinyin: 'Escribir el pinyin', audio: 'Audio → carácter', cloze: 'Completar la frase' };
function vQuiz(spec) {
  view.innerHTML = '<h1>Test</h1><p class="sub">Los fallos se añaden automáticamente a tu repaso diario.</p><div class="card"><div class="row">' +
    '<label>Contenido <select id="qspec"><option value="">Todas las palabras</option><option value="vistas">Solo palabras ya estudiadas</option><option value="debiles">Débiles</option><option value="verbos">Verbos</option>' +
    [2, 3, 4, 5].map(l => '<option value="nivel:' + l + '">' + LVL[l] + '</option>').join('') +
    DB.temas.map(t => '<option value="tema:' + esc(t.id) + '">Tema: ' + esc(t.nombre) + '</option>').join('') + '</select></label>' +
    '<label>Tipo <select id="qtype">' + Object.entries(QTYPES).map(([k, v]) => '<option value="' + k + '">' + v + '</option>').join('') + '</select></label>' +
    '<label>Preguntas <input type="number" id="qn" value="15" min="5" max="100" style="width:80px"></label>' +
    '<button class="btn pri" id="qgo">Empezar test</button></div>' +
    '<p class="small muted" style="margin-bottom:0">Pinyin: escribe con números (<kbd>xiang3</kbd>) o con tildes (<kbd>xiǎng</kbd>). ' + (S.settings.toneStrict ? 'Se exigen los tonos (cámbialo en Ajustes).' : 'Los tonos no se tienen en cuenta.') + '</p></div>';
  if (spec) $('#qspec').value = spec;
  $('#qgo').onclick = () => {
    const sp = $('#qspec').value;
    let pool = sp === 'vistas' ? DB.vocab.filter(w => card(w.id)) : deckFrom(sp);
    if (pool.length < 4) { toast('Pocas palabras en esa selección: se usará todo el vocabulario.'); pool = DB.vocab; }
    startQuiz(pool, $('#qtype').value, Math.max(5, +$('#qn').value || 15));
  };
}
function distractors(w, n, key, pool) {
  const pref = shuffle(DB.vocab.filter(x => x !== w && x.tema === w.tema && x.pos[0] === w.pos[0]))
    .concat(shuffle(DB.vocab.filter(x => x !== w && x.pos[0] === w.pos[0])), shuffle(pool), shuffle(DB.vocab));
  const out = [], seen = new Set([key(w)]);
  for (const x of pref) { if (out.length >= n) break; const k = key(x); if (!seen.has(k) && x !== w) { seen.add(k); out.push(x); } }
  return out;
}
function makeQuestion(w, type, pool) {
  if (type === 'mix') {
    const opts = ['mces', 'mczh', 'pinyin', 'audio'].concat(w.ex && w.ex[0].includes(w.s) ? ['cloze', 'cloze'] : []);
    type = opts[Math.floor(Math.random() * opts.length)];
  }
  if (type === 'cloze' && !(w.ex && w.ex[0].includes(w.s))) type = 'mces';
  const q = { w, type };
  if (type === 'mces') q.opts = shuffle([w].concat(distractors(w, 3, x => x.es, pool)));
  if (type === 'mczh' || type === 'audio' || type === 'cloze') q.opts = shuffle([w].concat(distractors(w, 3, x => x.s, pool)));
  return q;
}
function startQuiz(pool, type, n) {
  const words = orderDeckForQuiz(pool).slice(0, n);
  QZ = { qs: words.map(w => makeQuestion(w, type, pool)), i: 0, ok: 0, wrong: [], answered: false };
  cleanup = () => { QZ = null; };
  drawQ();
}
function orderDeckForQuiz(pool) { return shuffle(pool).sort((a, b) => (status(b.id) === 'weak') - (status(a.id) === 'weak')); }
function drawQ() {
  if (!QZ) return;
  if (QZ.i >= QZ.qs.length) {
    const pct = Math.round(QZ.ok * 100 / QZ.qs.length);
    view.innerHTML = '<div class="fc-wrap"><h1>Resultado: ' + QZ.ok + ' / ' + QZ.qs.length + ' (' + pct + '%)</h1><div class="card">' +
      (QZ.wrong.length ? '<h3>Para repasar (ya están en tu repaso diario)</h3>' + wordGrid(QZ.wrong) : '<p>🎉 ¡Perfecto!</p>') +
      '<div class="row" style="margin-top:14px"><button class="btn pri" data-go="#/quiz">Otro test</button><button class="btn" data-go="#/repaso">Ir al repaso</button></div></div></div>';
    QZ = null; renderSide('quiz'); return;
  }
  const q = QZ.qs[QZ.i], w = q.w;
  let body = '';
  if (q.type === 'mces') body = '<div class="big-hz" style="text-align:center">' + esc(w.s) + '</div><p class="muted" style="text-align:center">¿Qué significa?</p>' +
    '<div class="opts">' + q.opts.map((o, k) => '<button class="opt" data-k="' + k + '">' + esc(o.es) + '</button>').join('') + '</div>';
  else if (q.type === 'mczh') body = '<div style="font-size:22px;text-align:center">' + esc(w.es) + '</div><p class="muted" style="text-align:center">Elige los caracteres</p>' +
    '<div class="opts" style="grid-template-columns:1fr 1fr">' + q.opts.map((o, k) => '<button class="opt hzopt" data-k="' + k + '">' + esc(o.s) + '</button>').join('') + '</div>';
  else if (q.type === 'audio') body = '<div style="text-align:center"><button class="btn pri" id="replay" style="font-size:20px">🔊 Escuchar</button></div><p class="muted" style="text-align:center">¿Qué palabra has oído?</p>' +
    '<div class="opts" style="grid-template-columns:1fr 1fr">' + q.opts.map((o, k) => '<button class="opt hzopt" data-k="' + k + '">' + esc(o.s) + '</button>').join('') + '</div>';
  else if (q.type === 'cloze') body = '<div class="example"><div class="zh" style="font-size:22px">' + esc(w.ex[0]).replace(esc(w.s), '<b style="color:var(--accent)">＿＿</b>') + '</div><div class="muted">' + esc(w.ex[2]) + '</div></div>' +
    '<p class="muted" style="text-align:center">Completa la frase</p><div class="opts" style="grid-template-columns:1fr 1fr">' + q.opts.map((o, k) => '<button class="opt hzopt" data-k="' + k + '">' + esc(o.s) + '</button>').join('') + '</div>';
  else if (q.type === 'pinyin') body = '<div class="big-hz" style="text-align:center">' + esc(w.s) + '</div><p class="muted" style="text-align:center">' + esc(w.es) + ' — escribe el pinyin</p>' +
    '<input class="qinput" id="pyIn" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="p. ej. xiang3 / xiǎng"><div class="row" style="justify-content:center;margin-top:10px"><button class="btn pri" id="pyOk">Comprobar</button><button class="btn" id="pySkip">No lo sé</button></div>';
  view.innerHTML = '<div class="fc-wrap"><div class="progress-top"><span>' + QTYPES[q.type] + '</span><span>' + (QZ.i + 1) + ' / ' + QZ.qs.length + ' · ✓ ' + QZ.ok + '</span></div>' +
    '<div class="bar" style="margin-bottom:12px"><i style="width:' + Math.round(QZ.i * 100 / QZ.qs.length) + '%"></i></div><div class="card">' + body + '<div id="qfb"></div></div></div>';
  QZ.answered = false;
  if (q.type === 'audio') { speak(w.s); $('#replay').onclick = () => speak(w.s); }
  $$('.opt').forEach(b => b.onclick = () => answerMC(+b.dataset.k));
  if (q.type === 'pinyin') {
    const inp = $('#pyIn'); inp.focus();
    const check = () => answerPY(inp.value);
    $('#pyOk').onclick = check; $('#pySkip').onclick = () => answerPY(null);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (QZ && QZ.answered) nextQ(); else check(); } });
  }
}
function feedback(ok, w) {
  QZ.answered = true;
  if (ok) QZ.ok++; else QZ.wrong.push(w);
  quizResult(w.id, ok);
  $('#qfb').innerHTML = '<div class="fb ' + (ok ? 'ok' : 'ko') + '"><b>' + (ok ? '✓ ¡Correcto!' : '✗ Respuesta: ') + '</b> <span class="hz" style="font-size:20px">' + esc(w.s) + '</span> ' + pyHTML(w.p) + ' ' + sayBtn(w.s) + ' — ' + esc(w.es) +
    (w.ex ? '<div class="small hzs" style="margin-top:4px">' + esc(w.ex[0]) + ' <span class="muted">' + esc(w.ex[2]) + '</span></div>' : '') +
    '</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn pri" id="qnext">Siguiente →</button></div>';
  $('#qnext').onclick = nextQ; $('#qnext').focus();
  speak(w.s);
}
function nextQ() { if (!QZ) return; QZ.i++; drawQ(); }
function answerMC(k) {
  if (QZ.answered) return;
  const q = QZ.qs[QZ.i], ok = q.opts[k] === q.w;
  $$('.opt').forEach((b, i) => { b.disabled = true; if (q.opts[i] === q.w) b.classList.add('ok'); else if (i === k) b.classList.add('ko'); });
  feedback(ok, q.w);
}
function answerPY(val) {
  if (QZ.answered) return;
  const q = QZ.qs[QZ.i];
  const ok = val != null && pinyinMatches(val, q.w.p, S.settings.toneStrict);
  $('#pyIn').disabled = true; $('#pyOk').disabled = true; $('#pySkip').disabled = true;
  feedback(ok, q.w);
}

/* ---------- Escritura (lienzo + orden de trazos) ---------- */
const STROKE_RULES = [
  ['先横后竖', 'Primero horizontal, luego vertical: 十'], ['先撇后捺', 'Primero la diagonal izquierda, luego la derecha: 人, 八'],
  ['从上到下', 'De arriba abajo: 三, 京'], ['从左到右', 'De izquierda a derecha: 你, 明'], ['先外后内', 'Primero el exterior, luego el interior: 月, 同'],
  ['先里头后封口', 'Rellena el interior antes de cerrar la caja: 回, 国, 日'], ['先中间后两边', 'Primero el centro, luego los lados (si son simétricos): 小, 水'],
  ['点在右上最后写', 'El punto arriba a la derecha va al final: 我, 书, 犬'], ['辶 / 廴 最后写', 'Los radicales 辶 y 廴 que rodean por abajo se escriben al final: 这, 建']
];
function vEscritura(arg) {
  const allChars = Array.from(new Set(DB.vocab.flatMap(w => hanChars(w.s))));
  let ch = arg && isHan(arg[0]) ? Array.from(arg)[0] : allChars[Math.floor(Math.random() * allChars.length)];
  view.innerHTML = '<h1>Escritura</h1><p class="sub">Dibuja con el dedo o el ratón sobre la cuadrícula 米字格. Activa la plantilla para calcar.</p>' +
    '<div class="row" style="margin-bottom:12px"><input type="text" id="wch" maxlength="12" placeholder="Escribe un carácter o palabra" style="width:220px" class="hz"><button class="btn sm" id="wgo">Practicar</button><button class="btn sm" id="wrand">🎲 Aleatorio</button><span id="wword" class="row"></span></div>' +
    '<div class="write-layout"><div><div class="canvas-box" id="cbox"><canvas id="cgrid"></canvas><div class="ghost" id="ghost"></div><canvas id="cdraw"></canvas></div>' +
    '<div class="row" style="margin-top:10px"><button class="btn sm" id="wghost">👁 Plantilla</button><button class="btn sm" id="wundo">↶ Deshacer</button><button class="btn sm" id="wclear">🗑 Borrar</button><button class="btn sm" id="wsay">🔊</button><span class="muted small" id="wcount"></span></div></div>' +
    '<div><div class="card hwcard"><div class="row" style="align-items:flex-start;gap:16px"><div id="hw" class="hwbox"></div><div style="flex:1;min-width:150px">' +
    '<h3 style="margin-top:0">Orden de trazos animado</h3><div class="row"><button class="btn sm pri" id="hwanim">▶ Animar</button><button class="btn sm" id="hwquiz">✍️ Escribir con corrección</button><button class="btn sm" id="hwstep">⏭ Trazo a trazo</button></div>' +
    '<p class="small muted" id="hwmsg">Cargando datos de trazos…</p></div></div><div id="hwseq" class="strokeseq"></div></div><div id="winfo"></div></div></div>';
  const box = $('#cbox'), gc = $('#cgrid'), dc = $('#cdraw'), ghost = $('#ghost');
  let strokes = [], cur = null, showGhost = true, seq = [ch];
  const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  function size() {
    const r = box.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    [gc, dc].forEach(c => { c.width = Math.max(1, Math.round(r.width * d)); c.height = Math.max(1, Math.round(r.height * d)); });
    drawGrid(); redraw();
  }
  function drawGrid() {
    const g = gc.getContext('2d'), W = gc.width;
    g.clearRect(0, 0, W, W); g.strokeStyle = css('--accent'); g.globalAlpha = .35; g.lineWidth = Math.max(1, W / 300); g.setLineDash([W / 60, W / 60]);
    g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, W); g.moveTo(0, W / 2); g.lineTo(W, W / 2); g.moveTo(0, 0); g.lineTo(W, W); g.moveTo(W, 0); g.lineTo(0, W); g.stroke();
    g.setLineDash([]); g.globalAlpha = 1;
  }
  function redraw() {
    const g = dc.getContext('2d'), W = dc.width;
    g.clearRect(0, 0, W, W); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = css('--ink'); g.lineWidth = W * 0.032;
    strokes.concat(cur ? [cur] : []).forEach(s => { if (!s.length) return; g.beginPath(); g.moveTo(s[0][0] * W, s[0][1] * W); s.forEach(p => g.lineTo(p[0] * W, p[1] * W)); if (s.length === 1) g.lineTo(s[0][0] * W + .5, s[0][1] * W); g.stroke(); });
    $('#wcount').textContent = strokes.length + ' trazo(s)' + (DB.chars[ch] ? ' / ' + DB.chars[ch][2] : '');
  }
  const pt = e => { const r = dc.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  dc.addEventListener('pointerdown', e => { e.preventDefault(); dc.setPointerCapture(e.pointerId); cur = [pt(e)]; redraw(); });
  dc.addEventListener('pointermove', e => { if (!cur) return; cur.push(pt(e)); redraw(); });
  const end = () => { if (cur) { strokes.push(cur); cur = null; redraw(); } };
  dc.addEventListener('pointerup', end); dc.addEventListener('pointercancel', end);
  let writer = null, stepN = 0;
  const hwMsg = t => { const m = $('#hwmsg'); if (m) m.textContent = t; };
  /* Esquema estático: una miniatura por trazo (los anteriores en gris, el nuevo en rojo). */
  function strokeSeq(c) {
    const d = window.STROKE_DATA && STROKE_DATA[c]; if (!d) return '';
    const g = (i) => d.strokes.map((p, k) => k <= i ? '<path d="' + p + '" fill="' + (k === i ? 'var(--accent)' : 'var(--ink)') + '"' + (k < i ? ' opacity=".55"' : '') + '/>' : '').join('');
    return '<div class="small muted" style="margin:6px 0">' + d.strokes.length + ' trazos · secuencia:</div><div class="seqgrid">' + d.strokes.map((_, i) =>
      '<figure><svg viewBox="0 0 1024 1024"><g transform="scale(1,-1) translate(0,-900)">' + g(i) + '</g></svg><figcaption>' + (i + 1) + '</figcaption></figure>').join('') + '</div>';
  }
  function mountWriter(c) {
    const box = $('#hw'); if (!box) return;
    box.innerHTML = ''; writer = null; stepN = 0;
    if (!(window.HanziWriter && window.STROKE_DATA && STROKE_DATA[c])) { hwMsg(window.STROKE_DATA ? 'No hay datos de trazos para este carácter.' : 'Cargando datos de trazos…'); $('#hwseq').innerHTML = ''; return; }
    const sz = Math.min(220, Math.max(150, box.parentElement.clientWidth * 0.45 | 0));
    writer = HanziWriter.create(box, c, { width: sz, height: sz, padding: 8, showOutline: true, strokeAnimationSpeed: 1.2, delayBetweenStrokes: 220,
      strokeColor: css('--ink') || '#222', radicalColor: css('--accent') || '#c33', outlineColor: css('--line') || '#ddd', drawingColor: css('--jade') || '#287',
      charDataLoader: (x, done) => done(STROKE_DATA[x]) });
    hwMsg('Pulsa ▶ para ver el orden. En «Escribir con corrección» dibuja cada trazo: la app te avisa si el orden o la dirección no son correctos.');
    $('#hwseq').innerHTML = strokeSeq(c);
  }
  function loadStrokes() {
    if (window.STROKE_DATA) return Promise.resolve();
    if (loadStrokes.p) return loadStrokes.p;
    return (loadStrokes.p = new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = 'data/strokes.js'; sc.onload = ok; sc.onerror = ko; document.head.appendChild(sc); }));
  }
  $('#hwanim').onclick = () => { if (writer) { writer.cancelQuiz(); writer.showCharacter(); writer.animateCharacter(); } };
  $('#hwstep').onclick = () => {
    if (!writer) return; writer.cancelQuiz();
    const n = (STROKE_DATA[ch] || { strokes: [] }).strokes.length;
    if (stepN === 0) writer.hideCharacter();
    if (stepN >= n) { stepN = 0; writer.hideCharacter(); hwMsg('Vuelve a empezar.'); return; }
    writer.animateStroke(stepN); stepN++; hwMsg('Trazo ' + stepN + ' de ' + n);
  };
  $('#hwquiz').onclick = () => {
    if (!writer) return; stepN = 0; hwMsg('Dibuja el carácter trazo a trazo dentro del recuadro.');
    writer.quiz({ showHintAfterMisses: 2, onMistake: s => hwMsg('Trazo ' + (s.strokeNum + 1) + ': inténtalo de nuevo (errores: ' + s.totalMistakes + ')'),
      onComplete: s => { hwMsg('¡Hecho! Errores totales: ' + s.totalMistakes + (s.totalMistakes === 0 ? ' 🎉' : '')); } });
  };
  function setChar(c, word) {
    ch = c; strokes = []; mountWriter(c); ghost.textContent = c; ghost.style.display = showGhost ? '' : 'none';
    const words = DB.vocab.filter(w => w.s.includes(c)).slice(0, 8);
    const d = DB.chars[c];
    $('#winfo').innerHTML = '<div class="card"><div class="row"><span class="big-hz">' + esc(c) + '</span><div>' +
      (d ? '<div><b>' + esc(d[0]) + '</b></div><div class="muted">' + esc(d[2]) + ' trazos</div>' : '<div class="muted">Sin descomposición registrada</div>') + '</div></div>' +
      (d ? '<p>' + esc(d[1]) + '</p>' : '') +
      (words.length ? '<h3 style="margin-top:12px">Aparece en</h3><div class="row">' + words.map(w => '<span class="chip click" data-word="' + esc(w.id) + '"><span class="hz">' + esc(w.s) + '</span>&nbsp;' + esc(w.p) + '</span>').join('') + '</div>' : '') +
      '<details style="margin-top:12px"><summary><b>Reglas generales del orden de trazos</b></summary><table class="t">' + STROKE_RULES.map(r => '<tr><td class="hz">' + r[0] + '</td><td>' + esc(r[1]) + '</td></tr>').join('') + '</table>' +
      '<p class="small muted">Trazos básicos: 横 horizontal · 竖 vertical · 撇 diagonal a la izquierda · 捺 diagonal a la derecha · 点 punto · 提 ascendente · 折 quiebro · 钩 gancho.</p></details></div>';
    if (word) $('#wword').innerHTML = Array.from(word).filter(isHan).map(x => '<span class="chip click ' + (x === c ? 'on' : '') + '" data-wc="' + esc(x) + '"><span class="hz">' + esc(x) + '</span></span>').join('');
    redraw();
  }
  $('#wgo').onclick = () => { const v = $('#wch').value.trim(); const hs = hanChars(v); if (!hs.length) { toast('Escribe al menos un carácter chino'); return; } seq = hs; setChar(hs[0], v); };
  $('#wch').addEventListener('keydown', e => { if (e.key === 'Enter') $('#wgo').click(); });
  $('#wrand').onclick = () => { $('#wword').innerHTML = ''; setChar(allChars[Math.floor(Math.random() * allChars.length)]); };
  $('#wword').addEventListener('click', e => { const c = e.target.closest('[data-wc]'); if (c) setChar(c.dataset.wc, seq.join('')); });
  $('#wghost').onclick = () => { showGhost = !showGhost; ghost.style.display = showGhost ? '' : 'none'; };
  $('#wundo').onclick = () => { strokes.pop(); redraw(); };
  $('#wclear').onclick = () => { strokes = []; redraw(); };
  $('#wsay').onclick = () => speak(ch);
  let ro = null;
  if ('ResizeObserver' in window) { ro = new ResizeObserver(size); ro.observe(box); } else { window.addEventListener('resize', size); }
  cleanup = () => { if (ro) ro.disconnect(); else window.removeEventListener('resize', size); };
  loadStrokes().then(() => mountWriter(ch)).catch(() => hwMsg('No se pudieron cargar los datos de trazos.'));
  const fromArg = arg ? hanChars(arg) : [];
  if (fromArg.length > 1) { seq = fromArg; setChar(fromArg[0], fromArg.join('')); } else setChar(ch);
  size();
}

/* ---------- Progreso ---------- */
function vProgreso() {
  const seen = DB.vocab.filter(w => card(w.id));
  const learned = DB.vocab.filter(w => status(w.id) === 'learned');
  const mastered = DB.vocab.filter(w => isMastered(w.id));
  const weak = DB.vocab.filter(w => status(w.id) === 'weak');
  const tot = Object.values(S.log).reduce((a, l) => ({ ok: a.ok + l.ok, ko: a.ko + l.ko, rev: a.rev + l.rev }), { ok: 0, ko: 0, rev: 0 });
  const acc = tot.ok + tot.ko ? Math.round(tot.ok * 100 / (tot.ok + tot.ko)) + '%' : '—';
  const days = []; for (let i = 29; i >= 0; i--) { const k = todayKey(new Date(Date.now() - i * DAY)); const l = S.log[k]; days.push([k, l ? l.rev + l.ok + l.ko : 0]); }
  const mx = Math.max(1, ...days.map(d => d[1]));
  const barRow = (label, list) => { const l = list.filter(w => status(w.id) === 'learned').length, pct = list.length ? Math.round(l * 100 / list.length) : 0; return '<tr><td>' + label + '</td><td style="width:55%"><div class="bar"><i style="width:' + pct + '%"></i></div></td><td class="small muted">' + l + '/' + list.length + '</td></tr>'; };
  view.innerHTML = '<h1>Progreso</h1><p class="sub">Guardado automáticamente en este dispositivo.</p><div class="grid g4">' +
    stat(streak() + ' 🔥', 'racha actual') + stat(bestStreak(), 'mejor racha') + stat(seen.length, 'palabras vistas') + stat(learned.length, 'aprendidas (≥3 días)') +
    stat(mastered.length, 'dominadas (≥21 días)') + stat(weak.length, 'débiles') + stat(acc, 'precisión') + stat(tot.rev, 'repasos con tarjetas') + '</div>' +
    '<h2>Actividad (últimos 30 días)</h2><div class="card"><div class="heat">' + days.map(d => '<i title="' + d[0] + ': ' + d[1] + '" style="' + (d[1] ? 'background:var(--jade);opacity:' + (0.25 + 0.75 * d[1] / mx).toFixed(2) : '') + '"></i>').join('') + '</div></div>' +
    '<h2>Por nivel</h2><div class="card"><table class="t">' + [2, 3, 4, 5].map(l => barRow(LVL[l], DB.vocab.filter(w => w.lvl === l))).join('') + '</table></div>' +
    '<h2>Por tema</h2><div class="card"><table class="t">' + DB.temas.map(t => barRow(t.icono + ' ' + esc(t.nombre), DB.vocab.filter(w => w.tema === t.id))).join('') + '</table></div>' +
    (weak.length ? '<h2>Palabras débiles</h2>' + wordGrid(weak) : '') +
    '<h2>Copia de seguridad</h2><div class="card row"><button class="btn" id="pexp">⬇ Exportar progreso (JSON)</button><button class="btn" id="pcopy">⧉ Copiar como texto</button><label class="btn">⬆ Importar progreso<input type="file" id="pimp" accept=".json,application/json" hidden></label><button class="btn" id="preset" style="color:var(--accent)">Borrar todo el progreso</button></div>';
  $('#pexp').onclick = () => exportProgress();
  $('#pcopy').onclick = () => {
    const txt = JSON.stringify({ srs: S.srs, log: S.log, settings: S.settings });
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Copiado al portapapeles')).catch(() => { prompt('Copia este texto:', txt); });
  };
  $('#pimp').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => { const d = JSON.parse(t); if (!d.srs) throw new Error('formato'); S.srs = d.srs; S.log = d.log || {}; Object.assign(S.settings, d.settings || {}); save(); toast('Progreso importado'); router(); })
      .catch(() => toast('Archivo no válido'));
  };
  $('#preset').onclick = () => { if (confirm('¿Seguro? Se borrará todo tu progreso (los lotes importados se conservan).')) { S.srs = {}; S.log = {}; save(); router(); } };
}

/** Exporta el progreso: en Android lo guarda en Documentos y abre «Compartir»; en web, descarga. */
function exportProgress() {
  const name = 'hanzi-progreso-' + todayKey() + '.json';
  const txt = JSON.stringify({ app: 'hanzi-ruta', version: 2, fecha: new Date().toISOString(), srs: S.srs, log: S.log, settings: S.settings }, null, 1);
  const P = window.Capacitor && window.Capacitor.Plugins;
  if (P && P.Filesystem) {
    P.Filesystem.writeFile({ path: name, data: txt, directory: 'DOCUMENTS', encoding: 'utf8' })
      .then(r => { toast('Guardado en Documentos/' + name); if (P.Share) return P.Share.share({ title: 'Progreso 汉字之路', url: r.uri }); })
      .catch(() => P.Filesystem.writeFile({ path: name, data: txt, directory: 'CACHE', encoding: 'utf8' }).then(r => P.Share && P.Share.share({ title: 'Progreso', url: r.uri })).catch(() => toast('No se pudo exportar; usa «Copiar como texto».')));
    return;
  }
  const blob = new Blob([txt], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- Ajustes ---------- */
function vAjustes() {
  view.innerHTML = '<h1>Ajustes</h1><div class="card"><table class="t">' +
    '<tr><td>Tema visual</td><td><select id="sth"><option value="light">Claro</option><option value="dark">Oscuro</option></select></td></tr>' +
    '<tr><td>Palabras nuevas por día</td><td><input type="number" id="snew" min="0" max="100" style="width:90px"></td></tr>' +
    '<tr><td>Exigir tonos al escribir pinyin</td><td><input type="checkbox" id="stone"></td></tr>' +
    '<tr><td>Velocidad de la voz</td><td><input type="range" id="srate" min="0.5" max="1.3" step="0.05"> <button class="btn sm" id="stest">🔊 Probar</button> <span class="small muted" id="svoice"></span></td></tr></table></div>' +
    '<h2>Importar lote de contenido (JSON)</h2><div class="card"><p class="small muted" style="margin-top:0">Mismo formato que <code>LOTES.push({...})</code> pero en JSON válido (comillas dobles en las claves). Se guarda en este navegador y se fusiona al cargar.</p>' +
    '<input type="text" id="lname" placeholder="Nombre del lote (p. ej. Casa y vida diaria)" style="width:100%;margin-bottom:8px"><textarea id="ljson" rows="8" style="width:100%;font-family:monospace;font-size:13px" placeholder=\'{"temas":[...],"vocab":[...],"chars":{...},"grammar":[...]}\'></textarea>' +
    '<div class="row" style="margin-top:8px"><button class="btn pri" id="limp">Importar lote</button><label class="btn">Desde archivo…<input type="file" id="lfile" accept=".json" hidden></label><button class="btn" id="lval">Validar datos</button></div><div id="lrep"></div>' +
    '<h3 style="margin-top:14px">Lotes importados</h3><div id="llist"></div></div>';
  const st = S.settings;
  $('#sth').value = document.documentElement.dataset.theme; $('#snew').value = st.newPerDay; $('#stone').checked = st.toneStrict; $('#srate').value = st.rate;
  $('#svoice').textContent = zhVoice ? 'Voz: ' + zhVoice.name : 'Sin voz china detectada';
  $('#sth').onchange = e => setTheme(e.target.value);
  $('#snew').onchange = e => { st.newPerDay = Math.max(0, +e.target.value || 0); save(); renderSide('ajustes'); };
  $('#stone').onchange = e => { st.toneStrict = e.target.checked; save(); };
  $('#srate').oninput = e => { st.rate = +e.target.value; save(); };
  $('#stest').onclick = () => speak('你好，欢迎学习汉语。');
  function listLotes() {
    $('#llist').innerHTML = S.lotes.length ? '<table class="t">' + S.lotes.map((l, i) => '<tr><td>' + esc(l.nombre || 'Lote ' + (i + 1)) + '</td><td class="small muted">' + (l.data.vocab || []).length + ' palabras · ' + (l.data.grammar || []).length + ' gramática</td><td><button class="btn sm" data-del="' + i + '">Eliminar</button></td></tr>').join('') + '</table>' : '<p class="muted small">Ninguno.</p>';
  }
  function importText(txt, name) {
    let data;
    try { data = JSON.parse(txt); } catch (e) { $('#lrep').innerHTML = '<div class="err">JSON no válido: ' + esc(e.message) + '</div>'; return; }
    const rep = mergeLote(data, name);
    if (rep.vocab + rep.actualizadas + rep.grammar + rep.temas + rep.chars === 0) { $('#lrep').innerHTML = '<div class="err">No se importó nada. ' + esc(rep.errores.join(' · ')) + '</div>'; return; }
    S.lotes.push({ nombre: name || ('Lote ' + (S.lotes.length + 1)), fecha: todayKey(), data }); save();
    $('#lrep').innerHTML = '<div class="cmp">Importado: ' + rep.vocab + ' palabras nuevas, ' + rep.actualizadas + ' actualizadas, ' + rep.grammar + ' puntos de gramática, ' + rep.temas + ' temas, ' + rep.chars + ' caracteres.' + (rep.errores.length ? '<br>Avisos: ' + esc(rep.errores.join(' · ')) : '') + '</div>';
    listLotes(); renderSide('ajustes');
  }
  $('#limp').onclick = () => importText($('#ljson').value, $('#lname').value.trim());
  $('#lfile').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(t => importText(t, f.name.replace(/\.json$/i, ''))); };
  $('#lval').onclick = () => {
    const r = validar();
    $('#lrep').innerHTML = '<div class="cmp"><b>' + r.palabras + ' palabras · ' + r.gramatica + ' puntos de gramática.</b><br>' + (r.problemas.length ? r.problemas.slice(0, 60).map(esc).join('<br>') + (r.problemas.length > 60 ? '<br>…' : '') : 'Sin problemas de estructura.') +
      (r.caracteresSinDescomponer.length ? '<br><br>Caracteres sin descomposición en CHARS (' + r.caracteresSinDescomponer.length + '): <span class="hz">' + esc(r.caracteresSinDescomponer.join(' ')) + '</span>' : '') + '</div>';
  };
  $('#llist').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (b && confirm('¿Eliminar este lote? (Se aplicará al recargar la página)')) { S.lotes.splice(+b.dataset.del, 1); save(); location.reload(); } });
  listLotes();
}

/* ---------- Ayuda ---------- */
function vAyuda() {
  const total = DB.vocab.length;
  view.innerHTML = '<div class="help"><h1>Ayuda y plan de estudio</h1>' +
    '<div class="card"><h3>Cómo estudiar con la app</h3><ol>' +
    '<li><b>Repaso diario</b> (☀): cada día junta las tarjetas vencidas, las que fallaste y las que vencen hoy, más un número de palabras nuevas (configurable en Ajustes).</li>' +
    '<li><b>Tarjetas</b>: gira con <kbd>Espacio</kbd> y puntúa. «Otra vez» la repite en la misma sesión; «Difícil/Bien/Fácil» la programan para dentro de los días indicados en cada botón (SM-2).</li>' +
    '<li><b>Test</b>: cinco tipos de pregunta. Las fallidas pasan automáticamente al repaso diario.</li>' +
    '<li><b>Escritura</b>: elige un carácter, calca con la plantilla y luego escríbelo sin ella. Consulta la descomposición y el orden de trazos.</li>' +
    '<li><b>Gramática</b>: filtra por nivel y tema; cada punto incluye fórmula, ejemplos con audio, errores típicos y comparaciones.</li>' +
    '<li><b>Buscador</b>: acepta caracteres (想), pinyin con o sin tonos (xiang, xiǎng), español (pensar) o etiquetas (#salud).</li>' +
    '<li><b>Colores</b>: el pinyin se colorea por tono (<span class="tone1">1.º</span> <span class="tone2">2.º</span> <span class="tone3">3.º</span> <span class="tone4">4.º</span> <span class="tone5">neutro</span>). El punto de cada palabra indica su estado: gris nueva, <span style="color:var(--gold)">ámbar</span> aprendiendo, <span style="color:var(--jade)">verde</span> aprendida, <span style="color:var(--accent)">rojo</span> débil.</li>' +
    '<li><b>Ritmo recomendado</b>: 10–15 palabras nuevas al día + el repaso completo + un test corto + un punto de gramática ≈ 25 minutos.</li></ol></div>' +
    '<h2>Temas y subtemas (' + total.toLocaleString('es-ES') + ' palabras)</h2><div class="card"><table class="t"><tr><th>Tema</th><th>Palabras</th><th>Subtemas</th></tr>' +
    DB.temas.map(t => { const ws = DB.vocab.filter(w => w.tema === t.id); return '<tr><td><b>' + t.icono + ' ' + esc(t.nombre) + '</b></td><td>' + ws.length + '</td><td class="small">' + (t.subtemas || []).map(sb => esc(sb.nombre) + ' (' + ws.filter(w => w.sub === sb.id).length + ')').join(' · ') + '</td></tr>'; }).join('') + '</table></div>' +
    '<h2>Ampliar el contenido</h2><div class="card"><ol><li>Edita <code>www/data/vocab.js</code>, <code>chars.js</code> o <code>grammar.js</code> (el esquema está en <code>data/schema.js</code>), o añade un bloque <code>LOTES.push({...})</code> al final de <code>schema.js</code>.</li>' +
    '<li>Sin tocar archivos: <b>Ajustes → Importar lote JSON</b> (se guarda en el dispositivo).</li>' +
    '<li>Pulsa <b>Validar datos</b> (o <code>ZH.validar()</code> en la consola) para detectar pinyin desalineado, ejemplos sin la palabra o caracteres sin descomponer.</li>' +
    '<li>El progreso no se pierde: cada palabra se identifica por caracteres + pinyin sin tonos.</li></ol></div></div>';
}

/* =========================================================================
   ARRANQUE Y EVENTOS GLOBALES
   ========================================================================= */
function setTheme(t) {
  document.documentElement.dataset.theme = t; S.settings.theme = t; save(); $('#themeBtn').textContent = t === 'dark' ? '☀' : '☾';
  // En Android (APK) colorea la franja de la barra de estado / cámara igual que la cabecera.
  if (window.AndroidUI && window.AndroidUI.setBarColor) { try { window.AndroidUI.setBarColor(t === 'dark' ? '#221f19' : '#fffdf8', t === 'dark'); } catch (e) { /* */ } }
}
setTheme(S.settings.theme || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('#themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
$('#brand').onclick = () => go('#/inicio');
function closeMenu() { $('#side').classList.remove('open'); $('#scrim').classList.remove('open'); }
$('#menuBtn').onclick = () => { $('#side').classList.toggle('open'); $('#scrim').classList.toggle('open'); };
$('#scrim').onclick = closeMenu;

let qTimer = null;
$('#q').addEventListener('input', e => {
  clearTimeout(qTimer);
  const v = e.target.value;
  qTimer = setTimeout(() => {
    if (!v.trim()) return;
    history.replaceState(null, '', '#/buscar/' + encodeURIComponent(v.trim()));
    router();
  }, 250);
});
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(qTimer); const v = e.target.value.trim(); if (v) go('#/buscar/' + encodeURIComponent(v)); } });

// Delegación de clics: palabras, audio, navegación
document.addEventListener('click', e => {
  const say = e.target.closest('[data-say]'); if (say) { e.stopPropagation(); speak(say.dataset.say); return; }
  if (e.target.closest('[data-more]')) { showMore(); return; }
  if (e.target.closest('[data-vmore]')) { if (window._vmore) window._vmore(); return; }
  if (e.target.closest('.modal-bg')) return; // el modal gestiona sus propios clics
  const wd = e.target.closest('[data-word]'); if (wd) { openWord(wd.dataset.word); return; }
  const g = e.target.closest('[data-go]'); if (g && !g.disabled) { go(g.dataset.go); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { const m = $('.modal-bg'); if (m) m.remove(); } });
window.addEventListener('hashchange', router);

/* API pública para ampliar y depurar desde la consola */
window.ZH = {
  datos: DB,
  validar,
  agregarLote(l, nombre) { const r = mergeLote(l, nombre); router(); return r; },
  pinyinMatches, syllables
};

router();

/* PWA: caché offline cuando se sirve por http(s) fuera de Capacitor */
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* sin caché offline */ });
}
})();
