/* War, region and species pages. Uses window.Atlas (app.js); texts come from lore.js, loaded only when needed. */
(() => {
'use strict';
const A = window.Atlas, G = window.GALAXY; if (!A) return;
const { esc, block, tag, yearName } = A, $ = s => document.querySelector(s);
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'");
const byTitle = new Map(G.ents.map(e => [e.t, e]));

/* ---------- data ---------- */
let wars, species, loading = null;
const key = (c, n) => c + plain(n);
function load() {
  return loading ||= new Promise((done, fail) => {
    const s = document.createElement('script'); s.src = 'lore.js'; s.onerror = () => { loading = null; s.remove(); fail(new Error('lore.js did not load')); };
    s.onload = () => {
      const index = list => { const m = new Map(); for (const x of list) for (const k of [x.n, x.t.replace(/\/Legends$/, '')]) { const q = key(x.c, k); if (!m.has(q) || m.get(q).v < x.v) m.set(q, x); } return m; };
      wars = index(LORE.wars); species = index(LORE.species); done();
    };
    document.head.append(s);
  });
}
// Names in wiki lists are often plural or carry a note: "Twi'leks (enslaved)" is the Twi'lek article.
function find(map, name, c) {
  const n = name.replace(/\s*\([^)]*\)/g, '').trim(), tries = [n, n.replace(/s$/i, ''), n.replace(/ies$/i, 'y'), n.replace(/^the /i, '')];
  for (const k of [c, c === 'C' ? 'L' : 'C']) for (const t of tries) { const x = map.get(key(k, t)); if (x) return x; }
}
async function withLore(open, fallback) {
  try { if (!wars) await load(); } catch (e) { console.warn(e.message); return fallback?.(); }
  open();
}

/* ---------- shared pieces ---------- */
const place = t => { const i = A.pointOf(t), e = byTitle.get(t); return i >= 0 ? `<button class="ref" data-point="${i}">${esc(e?.n || t)}</button>` : esc(t.replace(/\/Legends$/, '')); };
const places = (list, max = 60) => list.slice(0, max).map(place).join(', ') + (list.length > max ? `, and ${list.length - max} more` : '');
const prose = d => (d || []).map(p => `<p>${esc(p)}</p>`).join('');
const rows = (f, list) => { const r = list.filter(([, k]) => f?.[k]).map(([n, k]) => `<dt>${n}</dt><dd>${esc(f[k])}</dd>`).join(''); return r && `<dl>${r}</dl>`; };
const article = (t, h = 'Full history') => `<h3>${h}</h3><div id="archive"><button data-archive="${esc(t)}">Open the full article</button></div>${A.source(t)}`;
const twin = (map, x, kind) => { const o = map.get(key(x.c === 'C' ? 'L' : 'C', x.n)); if (!o || o.c === x.c) return `<p>${tag(x.c)}</p>`; const b = c => `<button data-${kind}="${esc(x.n)}" data-cont="${c}" aria-pressed="${x.c === c}"><i class="mk ${c.toLowerCase()}"></i>${c === 'C' ? 'Canon' : 'Legends'}</button>`; return `<div class="tabs">${b('C')}${b('L')}</div>`; };
const span = y => y ? y[0] === y[1] ? yearName(y[0]) : `${yearName(y[0])} to ${yearName(y[1])}` : 'Dates unknown';

/* ---------- wars ---------- */
function showWar(w) {
  const list = w.b.map(t => G.battles[A.battleOf(t)]).filter(Boolean), at = list.filter(b => b.at);
  const sides = [1, 2, 3, 4].map(i => [w.f?.['side' + i], w.f?.['commanders' + i]]).filter(s => s[0]);
  let who = sides.map((s, i) => `<h4>Side ${i + 1}</h4><p>${esc(s[0])}</p>${s[1] ? `<p class="note">Led by ${esc(s[1])}</p>` : ''}`).join('');
  if (!who) { // no article: battles list their sides in any order, so name the powers without pairing them off
    const n = new Map(); for (const b of list) for (const x of new Set(`${b.s1 || ''}; ${b.s2 || ''}`.split('; ').filter(Boolean))) n.set(x, (n.get(x) || 0) + 1);
    who = [...n].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([x, k]) => `<div class="row"><span>${k} battle${k > 1 ? 's' : ''}</span><span>${esc(x)}</span></div>`).join('');
  }
  A.openPanel(`<h2>${esc(w.n)}</h2><div class="sub">War, ${span(w.y)}</div>${twin(wars, w, 'war')}
    ${prose(w.d) || '<p>This atlas has no article for this conflict, so this page is built from its battles.</p>'}${A.picture(w.img, w.n)}
    ${at.length ? `<p><button data-warmap="${esc(w.t)}">Show its battlefields</button></p>` : ''}
    ${block('Who fought', who)}
    ${block('How it ended', w.f?.result ? `<p>${esc(w.f.result)}</p>` : '')}
    ${block(`Battles in order (${list.length})`, list.map(b => `<div class="row"><span>${b.y ? yearName(b.y[0]) : 'Undated'}</span><span><button class="ref" data-battle="${A.battleOf(b.t)}">${esc(b.n)}</button>${b.r ? `<br><span class="note">${esc(b.r.split('; ')[0])}</span>` : ''}</span></div>`).join(''))}
    ${article(w.t)}`, 'war');
}
function warOnMap(t) {
  const w = LORE.wars.find(x => x.t === t); if (!w) return; const at = w.b.map(q => G.battles[A.battleOf(q)]).filter(b => b?.at);
  if (w.y) { A.showTerr(w.c); const first = at.find(b => b.y); A.setYear(first ? first.y[0] : w.y[0]); } A.fit(at.map(b => [b.x, b.z]));
}

/* ---------- species ---------- */
function showSpecies(s) {
  A.openPanel(`<h2>${esc(s.n)}</h2><div class="sub">Species</div>${twin(species, s, 'species')}${prose(s.d) || '<p>The wiki has no summary for this species yet.</p>'}${A.picture(s.img, s.n)}
    ${block('At a glance', rows(s.f, [['Homeworld', 'origin'], ['Homeworld', 'planet'], ['Homeworld', 'homeworld'], ['Kind', 'designation'], ['Class', 'class'], ['Class', 'classification'], ['Type', 'type'], ['Origins', 'origins'], ['Subspecies', 'subspecies'], ['Groups', 'races'], ['Lives in', 'habitat'], ['Height', 'height'], ['Length', 'length'], ['Mass', 'mass'], ['Skin', 'skincolor'], ['Hair', 'haircolor'], ['Feathers', 'feathercolor'], ['Eyes', 'eyecolor'], ['Known for', 'distinctions'], ['Lifespan', 'lifespan'], ['Diet', 'diet'], ['Languages', 'language'], ['Societies', 'societies']]))}
    ${block('Native to', s.h ? `<p>${places(s.h)}</p>` : '')}${block('Also found on', s.a ? `<p>${places(s.a)}</p>` : '')}
    ${article(s.t, 'Full history and culture')}`, 'species');
}

/* ---------- regions ---------- */
const PLAIN = [
  'The crowded heart of the galaxy. Stars and black holes sit so close together that only a few safe hyperspace paths exist.',
  'The oldest, richest and most powerful worlds, wrapped around the Deep Core. Coruscant, the usual capital, is here.',
  'Some of the first places settled from the Core. Built up and wealthy, but always in its shadow.',
  'The next ring out: long settled, well connected and often fought over.',
  'Opened up for raw materials by powerful companies. Many of its worlds were mined hard and left to recover.',
  'Fewer people, fewer resources and more room for pirates, though trade routes keep parts of it thriving.',
  'The widest ring and the last before the frontier. Law is thin here, which suits smugglers, rebels and crime lords.',
  'The edge of the mapped galaxy: partly explored, with few settled worlds.',
  'Space that most charts leave blank, because broken hyperspace paths make it dangerous to cross.'
];
function showRegion(i, c) {
  const has = q => LORE.regions.find(r => r.i === i && r.c === q); c = has(c) ? c : c === 'C' ? 'L' : 'C'; const r = has(c), name = G.regions[i], y = A.state.y;
  const list = G.ents.filter(e => e.r === i && e.c === c).sort((a, b) => b.v - a.v), mapped = list.filter(e => e.x != null), sectors = [...new Set(list.map(e => e.s).filter(Boolean))].sort();
  const held = new Map(); if (window.Territory) for (const e of mapped) { const h = Territory.control(e, y); if (h) held.set(h.id, (held.get(h.id) || 0) + 1); }
  const top = [...held].sort((a, b) => b[1] - a[1]).slice(0, 6), color = id => (window.FACTIONS || []).find(f => f.id === id)?.color || '#888';
  const holders = top.map(([id, n]) => `<div class="row"><span>${n} place${n > 1 ? 's' : ''}</span><span><i class="swatch" style="background:${color(id)}"></i>${A.facLink(id)}</span></div>`).join('');
  const both = has('C') && has('L'), b = q => `<button data-region="${i}" data-cont="${q}" aria-pressed="${c === q}"><i class="mk ${q.toLowerCase()}"></i>${q === 'C' ? 'Canon' : 'Legends'}</button>`;
  const step = d => { const n = i + d; return n >= 0 && n < G.regions.length ? `<button class="ref" data-region="${n}" data-cont="${c}">${esc(G.regions[n])}</button>` : ''; };
  A.openPanel(`<h2>${esc(name)}</h2><div class="sub">Region of the galaxy</div>${both ? `<div class="tabs">${b('C')}${b('L')}</div>` : `<p>${tag(c)}</p>`}
    <p>${PLAIN[i]}</p><p><button data-regionmap="${i}" data-cont="${c}">Show it on the map</button></p>
    <dl><dt>Toward the Core</dt><dd>${step(-1) || 'Nothing: this is the centre'}</dd><dt>Farther out</dt><dd>${step(1) || 'Nothing charted'}</dd><dt>Known places</dt><dd>${list.length.toLocaleString('en')}</dd><dt>Known sectors</dt><dd>${sectors.length.toLocaleString('en')}</dd></dl>
    ${block('More about it', prose(r?.d))}
    ${block(`Who held it in ${yearName(y)}`, holders && holders + '<p class="note">Estimated from allegiances and battles.</p>')}
    ${block('Best-known worlds', `<p>${places(list.filter(e => e.k === 'planet' || e.k === 'moon').map(e => e.t), 40)}</p>`)}
    ${block('Sectors', sectors.length ? `<p>${sectors.slice(0, 80).map(s => `<button class="ref" data-search="${esc(s)}">${esc(s)}</button>`).join(', ')}${sectors.length > 80 ? `, and ${sectors.length - 80} more` : ''}</p>` : '')}
    ${r ? article(r.t) : ''}`, 'region');
}
function regionOnMap(i, c) { const s = G.regionShapes.find(z => z.i === i && z.c === c) || G.regionShapes.find(z => z.i === i); if (s) A.fit(s.p.flatMap(rings => rings[0])); }

/* ---------- links and search ---------- */
const Pages = window.Pages = {
  war: (n, c) => withLore(() => { const w = find(wars, n, c); w ? showWar(w) : A.searchFor(n); }, () => A.searchFor(n)),
  species: (n, c) => withLore(() => { const s = find(species, n, c); s ? showSpecies(s) : A.searchFor(n); }, () => A.searchFor(n)),
  region: (i, c) => withLore(() => showRegion(+i, c || 'C'))
};
document.addEventListener('click', e => {
  const b = e.target.closest?.('button'); if (!b) return; const d = b.dataset, c = d.cont || 'C';
  if (d.war) Pages.war(d.war, c); else if (d.species) Pages.species(d.species, c); else if (d.region) Pages.region(d.region, c);
  else if (d.warmap) warOnMap(d.warmap); else if (d.regionmap) regionOnMap(+d.regionmap, c);
});
// Added to search once the map has settled, so the first view is not held up.
const later = window.requestIdleCallback || (f => setTimeout(f, 200));
let queued = false;
function addToSearch() {
  if (queued) return; queued = true;
  let going = false; const run = () => { if (going) return; going = true; load().then(() => {
    const text = f => f ? Object.values(f).join(' ; ') : '';
    A.addSearch([
      ...G.regions.flatMap((n, i) => ['C', 'L'].filter(c => LORE.regions.some(r => r.i === i && r.c === c)).map(c => ({ n, c, v: 40, h: 'region rim', label: 'Region of the galaxy', open: () => showRegion(i, c) }))),
      ...LORE.wars.map(w => ({ n: w.n, c: w.c, v: w.v, h: text(w.f), label: `War, ${span(w.y)}`, open: () => showWar(w) })),
      ...LORE.species.map(s => ({ n: s.n, c: s.c, v: s.v, h: text(s.f), label: `Species${s.f?.origin ? ' from ' + s.f.origin.split('; ')[0] : ''}`, open: () => showSpecies(s) }))
    ]);
  }).catch(e => { console.warn(e.message); A.addSearch([]); }); };
  setTimeout(() => later(run), 2500); $('#q').addEventListener('focus', run, { once: true }); // sooner if someone starts a search
}
document.addEventListener('atlas', e => { if (e.detail.type === 'ready') addToSearch(); });
if (!$('#loading')) addToSearch();
})();
