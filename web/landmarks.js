/* Landmark and city pages, and the Jedi and Sith sites layer. Uses window.Atlas and window.atlasMap (app.js); texts come from places.js. */
(() => {
'use strict';
const A = window.Atlas, G = window.GALAXY, map = window.atlasMap; if (!A || !map) return;
const { esc, block, yearName } = A, $ = s => document.querySelector(s), byTitle = new Map(G.ents.map(e => [e.t, e])), LL = e => [(e.x - 12) * .1, -(e.y - 11) * .1];
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/\s*\([^)]*\)/g, '').trim(), base = t => t.replace(/\/Legends$/, '');
const SIDES = { jedi: ['Jedi', '#8df0a8'], sith: ['Sith', '#ff5a4d'], force: ['The Force', '#c79bff'] };

/* ---------- data ---------- */
let places, onWorld, loading = null;
function load() {
  return loading ||= new Promise((done, fail) => {
    const s = document.createElement('script'); s.src = 'places.js'; s.onerror = () => { loading = null; s.remove(); fail(new Error('places.js did not load')); };
    s.onload = () => { places = window.PLACES; onWorld = new Map(); places.forEach((p, i) => p.p.forEach(t => (onWorld.get(t) || onWorld.set(t, []).get(t)).push(i))); done(); };
    document.head.append(s);
  });
}
const need = f => load().then(f).catch(e => console.warn(e.message));
const other = p => { const c = p.c === 'C' ? 'L' : 'C', b = base(p.t); return places.findIndex(o => o.c === c && base(o.t) === b); };
const world = t => { const i = A.pointOf(t), n = esc(byTitle.get(t)?.n || base(t)); return i >= 0 ? `<button class="ref" data-point="${i}">${n}</button>` : n; };
const link = i => `<button class="ref" data-place="${i}">${esc(places[i].n)}</button>`;
const badge = s => s ? `<i class="site ${s}" title="${SIDES[s][0]}"></i>` : '';

/* ---------- pages ---------- */
function show(i) {
  const p = places[i], o = other(p), f = p.f, tab = (c, n) => `<button data-place="${n}" aria-pressed="${p.c === c}"><i class="mk ${c.toLowerCase()}"></i>${c === 'C' ? 'Canon' : 'Legends'}</button>`;
  const rows = [['Kind', 'type'], ['Built', 'constructed'], ['Built', 'built'], ['Founded', 'founded'], ['Founder', 'founder'], ['Builder', 'builder'], ['Owner', 'owner'], ['Purpose', 'purpose'], ['Rebuilt', 'rebuilt'], ['Destroyed', 'destroyed'], ['Where', 'location'], ['Height', 'height'], ['Terrain', 'terrain'], ['Climate', 'climate'], ['Population', 'population'], ['Species', 'species'], ['Government', 'government'], ['Affiliation', 'affiliation'], ['Known for', 'interest']].filter(([, k]) => f[k]).map(([n, k]) => `<dt>${n}</dt><dd>${esc(f[k])}</dd>`).join('');
  const near = [...new Set(p.p.flatMap(t => onWorld.get(t)))].filter(k => k !== i).slice(0, 30), at = p.p.find(t => byTitle.get(t)?.x != null), fights = (p.b || []).map(t => A.battleOf(t)).filter(b => b >= 0);
  A.openPanel(`<h2>${esc(p.n)}</h2><div class="sub">${p.k} on ${p.p.slice(0, 3).map(world).join(', ')}</div>${o >= 0 ? `<div class="tabs">${tab('C', p.c === 'C' ? i : o)}${tab('L', p.c === 'L' ? i : o)}</div>` : `<p>${A.tag(p.c)}</p>`}
    ${p.s ? `<p>${badge(p.s)} ${p.s === 'force' ? 'Tied to the Force' : SIDES[p.s][0] + ' site'}</p>` : ''}${p.d.map(t => `<p>${esc(t)}</p>`).join('') || '<p>The wiki has no summary for this place.</p>'}${A.picture(p.img, p.n)}
    ${at ? `<p><button data-placemap="${esc(at)}">Show it on the map</button></p>` : ''}${rows ? `<h3>At a glance</h3><dl>${rows}</dl>` : ''}
    ${block('Battles here', fights.map(b => `<div class="row"><span>${G.battles[b].y ? yearName(G.battles[b].y[0]) : 'Undated'}</span><button class="ref" data-battle="${b}">${esc(G.battles[b].n)}</button></div>`).join(''))}
    ${block(`Also on ${esc(byTitle.get(p.p[0])?.n || base(p.p[0]))}`, near.length ? `<p>${near.map(k => badge(places[k].s) + link(k)).join(', ')}</p>` : '')}
    <h3>Full history</h3><div id="archive"><button data-archive="${esc(p.t)}">Open the full article</button></div>${A.source(p.t)}`, 'landmark');
}
function showSites(ids, title) { A.openPanel(`<h2>${esc(title)}</h2><div class="sub">Jedi, Sith and other Force sites</div>${Object.keys(SIDES).map(s => block(SIDES[s][0], ids.filter(i => places[i].s === s).map(i => `<div>${badge(s)} ${link(i)} <span class="note">${A.state.m === 'B' ? (places[i].c === 'C' ? 'Canon' : 'Legends') : ''}</span></div>`).join(''))).join('')}`, 'landmark'); }
function allSites() {
  const rows = s => places.map((p, i) => [p, i]).filter(([p]) => p.s === s && A.inMode(p.c)).sort((a, b) => a[0].n.localeCompare(b[0].n)).map(([p, i]) => `<div>${link(i)} <span class="note">${esc(byTitle.get(p.p[0])?.n || base(p.p[0]))}${A.state.m === 'B' ? p.c === 'C' ? ', canon' : ', Legends' : ''}</span></div>`);
  A.openPanel(`<h2>Jedi and Sith sites</h2><p>Temples, academies, tombs and other places tied to the Force.</p>${Object.keys(SIDES).map(s => { const r = rows(s); return block(`${SIDES[s][0]} (${r.length})`, r.join('')); }).join('')}<p class="note">Sorted automatically from each article's name, owner and opening line, so a few may be in the wrong list.</p>`, 'landmark');
}

/* ---------- the layer: one mark per world and side ---------- */
function icon(side) { // green: a raised blade. red: a downward spike. violet: a ring
  const c = document.createElement('canvas'), g = c.getContext('2d'), col = SIDES[side][1]; c.width = c.height = 44; g.translate(22, 22); g.fillStyle = 'rgba(5,7,13,.9)'; g.strokeStyle = col; g.lineWidth = 3; g.beginPath();
  if (side === 'jedi') { g.moveTo(0, -18); g.lineTo(14, 0); g.lineTo(0, 18); g.lineTo(-14, 0); } else if (side === 'sith') { g.moveTo(-16, -13); g.lineTo(16, -13); g.lineTo(0, 17); } else g.arc(0, 0, 15, 0, 7);
  g.closePath(); g.fill(); g.stroke(); g.fillStyle = col; g.beginPath(); if (side === 'jedi') g.rect(-1.8, -10, 3.6, 20); else if (side === 'sith') { g.moveTo(-6, -8); g.lineTo(6, -8); g.lineTo(0, 6); } else g.arc(0, 0, 5, 0, 7); g.fill(); return g.getImageData(0, 0, 44, 44);
}
const box = document.createElement('label'); box.innerHTML = '<input type="checkbox"> Jedi and Sith sites'; $('[data-layer=battles]')?.closest('label').after(box); const tick = box.firstChild;
function draw() {
  if (!tick.checked) { if (map.getLayer('sites')) map.setLayoutProperty('sites', 'visibility', 'none'); return; }
  if (!map.getSource('sites')) {
    for (const s in SIDES) map.addImage('site-' + s, icon(s), { pixelRatio: 2 }); map.addSource('sites', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'sites', type: 'symbol', source: 'sites', layout: { 'icon-image': ['concat', 'site-', ['get', 's']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 8, .8, 9.5, 1.1, 12, 1.3], 'icon-offset': ['match', ['get', 's'], 'jedi', ['literal', [-17, -13]], 'sith', ['literal', [-17, 6]], ['literal', [-31, -4]]], 'icon-allow-overlap': true, 'symbol-sort-key': ['get', 'v'] } });
    for (const [ev, cur] of [['mouseenter', 'pointer'], ['mouseleave', '']]) map.on(ev, 'sites', () => { map.getCanvas().style.cursor = cur; });
    map.on('click', 'sites', e => { const ids = JSON.parse(e.features[0].properties.ids); ids.length > 1 ? showSites(ids, e.features[0].properties.n) : show(ids[0]); });
  }
  const at = new Map(); places.forEach((p, i) => { if (!p.s || !A.inMode(p.c)) return; for (const t of p.p) { const e = byTitle.get(t); if (e?.x == null) continue; const k = `${p.s}|${base(t)}`; (at.get(k) || at.set(k, { e, s: p.s, ids: [] }).get(k)).ids.push(i); } });
  map.getSource('sites').setData({ type: 'FeatureCollection', features: [...at.values()].map(z => ({ type: 'Feature', properties: { s: z.s, n: z.e.n, v: z.ids.length, ids: JSON.stringify(z.ids) }, geometry: { type: 'Point', coordinates: LL(z.e) } })) }); map.setLayoutProperty('sites', 'visibility', 'visible');
}
box.addEventListener('change', e => { e.stopPropagation(); need(draw); });

/* ---------- links and search ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest?.('button'); if (!b) return; const d = b.dataset;
  if (d.place) need(() => show(+d.place)); else if ('sites' in d) need(allSites);
  else if (d.placemap) { const w = byTitle.get(d.placemap); A.fit([[w.x, w.y]]); }
  else if (d.search && places && b.closest('#panel') && A.state.sel) { // a landmark or city named on a planet's page
    const k = plain(d.search), i = (onWorld.get(A.state.sel) || []).find(n => plain(places[n].n) === k || plain(base(places[n].t)) === k); if (i != null) { e.stopImmediatePropagation(); e.preventDefault(); show(i); }
  }
}, true);
let queued = false;
document.addEventListener('atlas', e => { const d = e.detail; if (d.type === 'ready') later(); else if (d.type === 'mode' && places) draw(); });
function later() {
  if (queued) return; queued = true; const idle = window.requestIdleCallback || (f => setTimeout(f, 200));
  let going = false; const run = () => { if (going) return; going = true; load().then(() => A.addSearch(places.map((p, i) => ({ n: p.n, c: p.c, v: p.v, h: [p.s && SIDES[p.s][0], p.k, ...p.p.map(base)].filter(Boolean).join(' ; '), label: `${p.k} on ${byTitle.get(p.p[0])?.n || base(p.p[0])}`, open: () => show(i) })))).catch(e => { console.warn(e.message); A.addSearch([]); }); };
  setTimeout(() => idle(run), 5000); $('#q').addEventListener('focus', run, { once: true }); // sooner if someone starts a search
}
if (!$('#loading')) later();
$('#about')?.insertAdjacentHTML('beforebegin', '<button class="link" data-sites>Jedi and Sith sites</button><br>');
document.head.insertAdjacentHTML('beforeend', `<style>.site{display:inline-block;width:10px;height:10px;margin-right:5px;border:2px solid;background:none}.site.jedi{color:${SIDES.jedi[1]};transform:rotate(45deg)}.site.sith{color:${SIDES.sith[1]};border:0;width:12px;height:10px;background:currentColor;clip-path:polygon(0 0,100% 0,50% 100%)}.site.force{color:${SIDES.force[1]};border-radius:50%}</style>`);
window.Landmarks = { show: n => need(() => { const i = places.findIndex(p => p.n === n || p.t === n); if (i >= 0) show(i); }), sites: () => need(allSites) };
})();
