/* Hyperspace route planner. Uses window.Atlas and window.atlasMap (app.js), window.GALAXY and window.Territory. */
(() => {
'use strict';
const A = window.Atlas, G = window.GALAXY, map = window.atlasMap; if (!A || !map) return;
const { esc, yearName } = A, $ = s => document.querySelector(s), LY = 4890; // a grid square is about 1,500 parsecs across
const OFF = 3, SWITCH = .05, HOSTILE = 8; // cost of leaving the lanes, changing lane, and crossing territory to be avoided
const base = t => t.replace(/\/Legends$/, ''), plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").trim();
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, small = () => innerWidth <= 900;
const LL = (x, y) => [(x - 12) * .1, -(y - 11) * .1], pad = () => small() ? { top: 60, bottom: innerHeight * .5, left: 0, right: 0 } : { top: 70, bottom: 160, left: 240, right: 410 };
const mode = () => A.state.m || 'B', dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const byTitle = new Map(G.ents.map(e => [e.t, e]));

/* ---------- places and the lane network, one per continuity setting ---------- */
const nets = {};
function net(m) {
  if (nets[m]) return nets[m];
  const nodes = [], byName = new Map(), byKey = new Map(), key = (x, y) => x.toFixed(2) + ',' + y.toFixed(2);
  const node = (title, x, y) => { // a world is one stop, however many lanes, articles or continuities mention it
    const b = base(title), k = key(x, y); let n = byName.get(b); if (!n || dist(n, { x, y }) > .05) n = byKey.get(k);
    if (!n) { n = { i: nodes.length, x, y, n: b.replace(/ \([^)]*\)$/, ''), e: byTitle.get(title), to: [] }; nodes.push(n); byKey.set(k, n); }
    if (!byName.has(b)) byName.set(b, n); if (!n.e) n.e = byTitle.get(title); return n;
  };
  for (const r of G.routes) {
    if (m !== 'B' && r.c !== m) continue; let at = 0, named = r.p.reduce((s, z) => s + z.length, 0) === r.s.length;
    for (const seg of r.p) { let prev = null; for (const q of seg) { const n = node(named ? r.s[at] : key(q[0], q[1]), q[0], q[1]); at++; if (prev && prev !== n) { const d = dist(prev, n); prev.to.push({ n, d, r }); n.to.push({ n: prev, d, r }); } prev = n; } }
  }
  const lanes = nodes.length, link = (a, b) => { const d = dist(a, b); a.to.push({ n: b, d, r: null }); b.to.push({ n: a, d, r: null }); };
  for (const a of nodes) nearest(nodes, a, 3).forEach(b => { if (!a.to.some(z => z.n === b)) link(a, b); });
  for (;;) { // join up anything still cut off, by its shortest gap
    const group = new Int32Array(lanes).fill(-1), sizes = [];
    for (const s of nodes) { if (group[s.i] >= 0) continue; const id = sizes.length, todo = [s]; group[s.i] = id; let c = 0; while (todo.length) { const a = todo.pop(); c++; for (const z of a.to) if (group[z.n.i] < 0) { group[z.n.i] = id; todo.push(z.n); } } sizes.push(c); }
    if (sizes.length < 2) break; const big = sizes.indexOf(Math.max(...sizes)), best = sizes.map(() => null);
    for (const a of nodes) { const id = group[a.i]; if (id === big) continue; for (const b of nodes) if (group[b.i] !== id) { const d = dist(a, b); if (!best[id] || d < best[id][2]) best[id] = [a, b, d]; } }
    for (const b of best) if (b) link(b[0], b[1]);
  }
  const places = new Map(); // what can be typed: the best-known place of each name
  for (const e of G.ents) if (e.x != null && (m === 'B' || e.c === m)) { const k = plain(e.n), o = places.get(k); if (!o || o.v < e.v) places.set(k, e); }
  return nets[m] = { nodes, byName, byKey, places, key };
}
function nearest(nodes, p, k) {
  const best = []; for (const n of nodes) { if (n === p) continue; const d = dist(n, p); if (best.length < k) { best.push([d, n]); best.sort((a, b) => a[0] - b[0]); } else if (d < best[k - 1][0]) { best[k - 1] = [d, n]; best.sort((a, b) => a[0] - b[0]); } }
  return best.map(b => b[1]);
}

/* ---------- shortest path ---------- */
const holder = (n, y) => !n.e || !window.Territory ? null : Territory.holds ? Territory.holds(n.e, y) : Territory.control(n.e, y)?.id;
function plan(from, to, avoid) {
  const N = net(mode()), y = A.state.y, own = new Map(), CELL = .25;
  // Space belongs to whoever holds the nearest known stop, within one grid square.
  const theirs = (x, yy) => { const cx = Math.floor(x / CELL), cy = Math.floor(yy / CELL), k = cx * 1000 + cy; if (!own.has(k)) { const p = { x: (cx + .5) * CELL, y: (cy + .5) * CELL }, n = nearest(N.nodes, p, 1)[0]; own.set(k, !!n && dist(n, p) < 1 && holder(n, y) === avoid); } return own.get(k); };
  const share = (p, q) => { const c = Math.max(2, Math.ceil(dist(p, q) / CELL)); let h = 0; for (let i = 0; i < c; i++) { const f = (i + .5) / c; if (theirs(p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f)) h++; } return h / c; };
  const at = e => N.byName.get(base(e.t)) && dist(N.byName.get(base(e.t)), e) < .05 ? N.byName.get(base(e.t)) : N.byKey.get(N.key(e.x, e.y)) || { i: -1, x: e.x, y: e.y, n: e.n, e, to: [] };
  const a = at(from), b = at(to); if (a === b) return null;
  const extra = new Map(), add = (p, q) => { const d = dist(p, q); (extra.get(p) || extra.set(p, []).get(p)).push({ n: q, d, r: null }); };
  for (const end of [a, b]) if (end.i < 0) for (const n of nearest(N.nodes, end, 8)) end === a ? add(a, n) : add(n, b); add(a, b);
  const cost = new Map([[a, 0]]), via = new Map(), done = new Set(), heap = [[0, a]];
  const push = v => { let i = heap.push(v) - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= v[0]) break; heap[i] = heap[p]; heap[p] = v; i = p; } };
  const pop = () => { const top = heap[0], v = heap.pop(); if (heap.length) { let i = 0; heap[0] = v; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= v[0]) break; heap[i] = heap[c]; heap[c] = v; i = c; } } return top[1]; };
  while (heap.length) {
    const n = pop(); if (done.has(n)) continue; done.add(n); if (n === b) break; const lane = via.get(n)?.r;
    for (const z of extra.has(n) ? n.to.concat(extra.get(n)) : n.to) {
      if (done.has(z.n)) continue; let c = z.r ? z.d : z.d * OFF; if (avoid) c *= 1 + (HOSTILE - 1) * share(n, z.n);
      if (lane !== undefined && z.r?.n !== lane?.n) c += SWITCH; c += cost.get(n) + 1e-4; if (c < (cost.get(z.n) ?? Infinity)) { cost.set(z.n, c); via.set(z.n, { from: n, r: z.r, d: z.d }); push([c, z.n]); }
    }
  }
  if (!via.has(b)) return null;
  const steps = []; for (let n = b; n !== a; n = via.get(n).from) steps.unshift({ n, ...via.get(n) });
  const legs = []; for (const s of steps) { let l = legs[legs.length - 1]; if (!l || l.r?.n !== s.r?.n) legs.push(l = { r: s.r, d: 0, stops: [s.from] }); l.d += s.d; l.stops.push(s.n); }
  const stops = [a, ...steps.map(s => s.n)];
  return { stops, legs, d: steps.reduce((t, s) => t + s.d, 0), direct: dist(a, b), avoid, y, met: avoid ? steps.reduce((t, s) => t + s.d * share(s.from, s.n), 0) : 0 };
}

/* ---------- drawing and flying ---------- */
const fc = f => ({ type: 'FeatureCollection', features: f }), line = (l, off) => ({ type: 'Feature', properties: { off }, geometry: { type: 'LineString', coordinates: l.map(n => LL(n.x, n.y)) } });
let trip = null, flight = 0;
function layers() {
  if (map.getSource('trip')) return; map.addSource('trip', { type: 'geojson', data: fc([]) }); map.addSource('tripShip', { type: 'geojson', data: fc([]) });
  const above = map.getLayer('pts') ? 'pts' : undefined, on = ['!', ['get', 'off']];
  map.addLayer({ id: 'trip-glow', type: 'line', source: 'trip', paint: { 'line-color': '#ffe81f', 'line-width': 12, 'line-opacity': .22, 'line-blur': 8 } }, above);
  map.addLayer({ id: 'trip-lane', type: 'line', source: 'trip', filter: on, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#ffe81f', 'line-width': 3 } }, above);
  map.addLayer({ id: 'trip-off', type: 'line', source: 'trip', filter: ['get', 'off'], paint: { 'line-color': '#ffe81f', 'line-width': 2.5, 'line-dasharray': [2, 2] } }, above);
  map.addLayer({ id: 'trip-ship', type: 'circle', source: 'tripShip', paint: { 'circle-radius': 6, 'circle-color': '#fff', 'circle-stroke-color': '#ffe81f', 'circle-stroke-width': 3 } });
}
function draw() { layers(); map.getSource('trip').setData(fc(trip ? trip.legs.map(l => line(l.stops, !l.r)) : [])); map.getSource('tripShip').setData(fc([])); }
function halt() { if (!flight) return; clearTimeout(flight); cancelAnimationFrame(flight); flight = 0; map.getSource('tripShip')?.setData(fc([])); const b = $('[data-trip=fly]'), s = $('#tripNow'); if (b) b.textContent = 'Fly the route'; if (s) s.textContent = ''; }
function fly() {
  if (flight) return halt(); const s = trip.stops, along = [0]; for (let i = 1; i < s.length; i++) along.push(along[i - 1] + dist(s[i - 1], s[i]));
  const total = along[along.length - 1], still = calm(), time = still ? s.length * 900 : Math.min(26000, Math.max(5000, total * 1500, s.length * 450)), t0 = performance.now(), zoom = Math.max(8.6, Math.min(map.getZoom(), 10)); let shown = -1;
  const button = $('[data-trip=fly]'); if (button) button.textContent = 'Stop';
  const frame = () => {
    const t = Math.min(1, (performance.now() - t0) / time), d = total * (still ? t : t * t * (3 - 2 * t)); let i = still ? Math.min(s.length - 1, Math.floor(t * s.length)) : 0; if (!still) while (i < s.length - 2 && along[i + 1] <= d) i++;
    const f = still || !s[i + 1] ? 0 : (d - along[i]) / (along[i + 1] - along[i] || 1), q = s[i + 1] || s[i], c = LL(s[i].x + (q.x - s[i].x) * f, s[i].y + (q.y - s[i].y) * f);
    if (!still || i !== shown) { map.jumpTo({ center: c, zoom, padding: pad() }); map.getSource('tripShip').setData({ type: 'Point', coordinates: c }); }
    if (i !== shown) { shown = i; const e = $('#tripNow'); if (e) e.textContent = `Passing ${s[i].e?.n || s[i].n}`; }
    if (t >= 1) { halt(); const e = $('#tripNow'); if (e) e.textContent = `Arrived at ${s[s.length - 1].e?.n || s[s.length - 1].n}`; return; }
    flight = still ? setTimeout(frame, 300) : requestAnimationFrame(frame);
  };
  flight = 1; frame();
}
for (const ev of ['mousedown', 'wheel', 'touchstart']) map.getCanvas().addEventListener(ev, halt, { passive: true });

/* ---------- panel ---------- */
const form = { from: '', to: '', avoid: '' };
const find = q => { const p = net(mode()).places, k = plain(q); if (!k) return null; if (p.has(k)) return p.get(k); let best = null; for (const [n, e] of p) if (n.startsWith(k) && (!best || e.v > best.v)) best = e; return best; };
const light = d => { const v = d * LY, r = v < 1000 ? 10 : v < 10000 ? 100 : 1000; return (Math.round(v / r) * r).toLocaleString('en') + ' light-years'; };
const world = n => { const i = n.e ? A.pointOf(n.e.t) : -1, name = esc(n.e?.n || n.n); return i >= 0 ? `<button class="ref" data-point="${i}">${name}</button>` : name; };
function result() {
  if (!trip) return ''; const lanes = new Set(trip.legs.filter(l => l.r).map(l => l.r.n)).size, off = trip.legs.filter(l => !l.r).reduce((s, l) => s + l.d, 0), rival = trip.avoid && FACTIONS.find(f => f.id === trip.avoid)?.name;
  return `<h3>${esc(trip.stops[0].e?.n || trip.stops[0].n)} to ${esc(trip.stops[trip.stops.length - 1].e?.n || trip.stops[trip.stops.length - 1].n)}</h3>
    <dl><dt>Distance</dt><dd>About ${light(trip.d)}</dd><dt>Straight line</dt><dd>About ${light(trip.direct)}</dd><dt>Stops between</dt><dd>${trip.stops.length - 2}</dd><dt>Lanes used</dt><dd>${lanes || 'None'}</dd>${off ? `<dt>Off the lanes</dt><dd>About ${light(off)}</dd>` : ''}</dl>
    ${rival ? `<p>${trip.met > .02 ? `The best way around still crosses about ${light(trip.met)} of space held by the ${esc(rival)} in ${yearName(trip.y)}.` : `Stays out of the space the ${esc(rival)} held in ${yearName(trip.y)}, as far as this map can tell.`}</p>` : ''}
    <p class="tripBar"><button data-trip="fly">Fly the route</button> <button data-trip="fit">Show all of it</button> <button data-trip="clear">Clear</button></p><p id="tripNow" class="note"></p>
    ${trip.legs.map((l, i) => `<h4>${l.r ? `<button class="ref" data-route="${G.routes.indexOf(l.r)}">${esc(l.r.n)}</button>` : 'Off the charted lanes'}</h4><p>${l.stops.map(world).join(' → ')}</p><p class="note">About ${light(l.d)}</p>`).join('')}
    <p class="note">Worked out on the lanes drawn on this map. Distances are estimates, taking a grid square as about 1,500 parsecs. Dashed stretches leave the charted lanes, which is slower and riskier.</p>`;
}
function powersNow() { const n = new Map(), y = A.state.y; for (const s of net(mode()).nodes) { const h = holder(s, y); if (h) n.set(h, (n.get(h) || 0) + 1); } return [...n].sort((a, b) => b[1] - a[1]).map(([id]) => (window.FACTIONS || []).find(f => f.id === id)).filter(Boolean); }
function open(message) {
  halt(); const powers = powersNow(); if (!powers.some(f => f.id === form.avoid)) form.avoid = '';
  A.openPanel(`<h2>Route planner</h2><div class="sub">Find a way through hyperspace</div>
    <form id="trip"><label>From<input name="from" list="tripPlaces" value="${esc(form.from)}" placeholder="Tatooine" autocomplete="off"></label><label>To<input name="to" list="tripPlaces" value="${esc(form.to)}" placeholder="Coruscant" autocomplete="off"></label><datalist id="tripPlaces"></datalist>
    <label>Avoid<select name="avoid"><option value="">Nobody</option>${powers.map(f => `<option value="${f.id}"${f.id === form.avoid ? ' selected' : ''}>${esc(f.name)}, ${yearName(A.state.y)}</option>`).join('')}</select></label>
    <div class="tripBar"><button>Find a route</button> <button type="button" data-trip="swap">Swap</button></div></form>
    <p id="tripSays" role="status">${message ? esc(message) : ''}</p>${result()}`, 'planner');
}
function read() { const f = $('#trip'); if (f) for (const k of ['from', 'to', 'avoid']) form[k] = f.elements[k].value.trim(); }
function go() {
  halt(); const a = find(form.from), b = find(form.to), miss = !form.from || !form.to ? 'Enter both a start and a destination.' : !a ? `No mapped place called “${form.from}” here.` : !b ? `No mapped place called “${form.to}” here.` : '';
  trip = miss ? null : plan(a, b, form.avoid); if (a && !miss) form.from = a.n; if (b && !miss) form.to = b.n; draw();
  open(miss || (trip ? '' : 'Those two are in the same place.')); if (trip) fit();
}
const fit = () => { const b = new maplibregl.LngLatBounds(); trip.stops.forEach(n => b.extend(LL(n.x, n.y))); const p = pad(); for (const k in p) p[k] += 30; map.fitBounds(b, { padding: p, maxZoom: 11, duration: calm() ? 0 : 1200 }); };

document.addEventListener('submit', e => { if (e.target.id === 'trip') { e.preventDefault(); read(); go(); } });
document.addEventListener('input', e => {
  if (!e.target.matches?.('#trip input')) return; const k = plain(e.target.value), hits = []; if (k.length > 1) for (const [n, p] of net(mode()).places) { const i = n.indexOf(k); if (i >= 0) hits.push([(i ? 0 : 1000) + p.v, p]); }
  $('#tripPlaces').innerHTML = hits.sort((a, b) => b[0] - a[0]).slice(0, 10).map(([, p]) => `<option value="${esc(p.n)}">${esc([p.k, G.regions[p.r]].filter(Boolean).join(', '))}</option>`).join('');
});
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-trip]'); if (!b) return; const d = b.dataset.trip;
  if (d === 'open') open(); else if (d === 'here') { form.from = byTitle.get(A.state.sel)?.n || ''; form.to = ''; trip = null; draw(); open(); $('#trip')?.elements.to.focus(); }
  else if (d === 'swap') { read(); [form.from, form.to] = [form.to, form.from]; trip ? go() : open(); }
  else if (d === 'clear') { trip = null; form.from = form.to = form.avoid = ''; draw(); open(); } else if (trip && d === 'fly') fly(); else if (trip && d === 'fit') { halt(); fit(); }
});
document.addEventListener('atlas', e => {
  const d = e.detail; if (d.type === 'close' || d.type === 'jump' || (d.type === 'panel' && d.kind !== 'planner')) halt();
  if (d.kind === 'place' && byTitle.get(A.state.sel)?.x != null) $('#panel .sub')?.insertAdjacentHTML('afterend', '<p><button data-trip="here">Plan a route from here</button></p>');
});
$('#about')?.insertAdjacentHTML('beforebegin', '<button class="link" data-trip="open">Plan a hyperspace route</button><br>');
document.head.insertAdjacentHTML('beforeend', `<style>#trip label{display:grid;grid-template-columns:60px 1fr;align-items:center;margin:8px 0;color:var(--muted)}#trip input,#trip select{width:100%;height:36px;padding:0 10px;font:inherit;color:var(--text);background:#07131f;border:1px solid var(--line);border-radius:3px}#trip button:not([type]){border-color:var(--crawl);color:var(--crawl)}.tripBar{display:flex;gap:8px;flex-wrap:wrap}</style>`);
window.Planner = { open, plan: (a, b, avoid) => (a = find(a)) && (b = find(b)) ? plan(a, b, avoid) : null, stats: () => ({ stops: net(mode()).nodes.length, places: net(mode()).places.size }) };
})();
