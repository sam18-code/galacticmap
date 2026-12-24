/* Galactic Atlas: map, search, time and encyclopedia panels.
   Data: data.js, then text\part-*.js once the map is up (tools\build.ps1). Optional helpers: factions.js, territory.js, globe.js. */
(() => {
'use strict';
const G = window.GALAXY, $ = s => document.querySelector(s);
const FACTIONS = window.FACTIONS || [], ERAS = window.ERAS || [], EVENTS = window.EVENTS || [], T = window.Territory;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LL = (x, y) => [(x - 12) * .1, -(y - 11) * .1];
const base = t => t.replace(/\/Legends$/, '');
const fc = features => ({ type: 'FeatureCollection', features });
const CNAME = { C: 'Canon', L: 'Legends', B: 'Canon and Legends' };
const S = { m: 'B', tc: 'C', y: 0, sel: null };
// Announces what happens so fx.js can animate it. Returns false if a listener took over.
const say = (type, more) => document.dispatchEvent(new CustomEvent('atlas', { cancelable: true, detail: { type, ...more } }));
const inMode = c => S.m === 'B' || c === 'B' || c === S.m;
const tag = c => `<span class="tag ${c.toLowerCase()}"><i class="mk ${c.toLowerCase()}"></i>${CNAME[c]}</span>`;

/* ---------- years ---------- */
const STOPS = [-36000, -25000, -7000, -5000, -3950, -3600, -1000, -232, -100, -32, -22, -19, 0, 5, 9, 19, 25, 30, 35, 45, 140, 240];
const yearName = y => y < 0 ? `${(-y).toLocaleString('en')} BBY` : `${y} ABY`;
const toSlider = y => { let i = 1; while (i < STOPS.length - 1 && y > STOPS[i]) i++; return (i - 1 + (y - STOPS[i - 1]) / (STOPS[i] - STOPS[i - 1])) / (STOPS.length - 1) * 1e4; };
const fromSlider = v => { const p = v / 1e4 * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(p)); return Math.round(STOPS[i] + (p - i) * (STOPS[i + 1] - STOPS[i])); };

/* ---------- long texts: data.js has names and positions; summaries, facts and pictures follow in parts ---------- */
const PARTS = G.parts || [], got = [], asked = [], now = () => performance.now();
if (PARTS.length) {
  G.ents.forEach((e, j) => { e.j = j; e.d = e.img = ''; e.f = e.a ? { affiliation: e.a } : {}; });
  G.battles.forEach((b, i) => { b.j = G.ents.length + i; for (const k of ['r', 's1', 's2', 'd', 'img', 'dt', 'pl', 'w']) b[k] ||= ''; });
}
window.GALAXY_TEXT = (k, rows) => {
  rows.forEach((row, q) => {
    const j = PARTS[k] + q, e = G.ents[j], b = G.battles[j - G.ents.length];
    if (e) { [e.img, e.d, e.f] = row; if (e.a) e.f.affiliation = e.a; } else [b.img, b.d, b.dt, b.pl, b.w] = row;
  });
  got[k] = true;
};
const partOf = x => { let k = PARTS.length - 1; while (k > 0 && PARTS[k] > x.j) k--; return k; };
const hasText = x => !PARTS.length || !!got[partOf(x)];
const loadPart = k => asked[k] ||= new Promise(done => { // a script tag, because pages opened from disk may not fetch files
  const s = Object.assign(document.createElement('script'), { src: `text/part-${G.build}-${k}.js` });
  s.onload = () => { s.remove(); done(); }; s.onerror = () => { s.remove(); asked[k] = null; console.warn(`Texts: part ${k} is missing. Run tools\\build.ps1 again.`); done(); }; document.head.append(s);
});
let request = 0; // opening something else in the meantime cancels the wait
function withText(x, go) { if (hasText(x)) return go(); const n = ++request; loadPart(partOf(x)).then(() => { if (n === request) go(); }); }
// Work that can wait runs in the gaps between frames, a few milliseconds at a time.
const idle = f => window.requestIdleCallback ? requestIdleCallback(() => f(), { timeout: 300 }) : setTimeout(f, 16);
const slices = (n, step) => new Promise(done => { let i = 0; (function go() { const end = now() + 6; while (i < n && now() < end) step(i++); i < n ? idle(go) : done(); })(); });

/* ---------- places: a canon and a Legends article about the same world share one marker ---------- */
const byTitle = new Map(G.ents.map(e => [e.t, e])), P = [], pointOf = new Map(), groups = new Map();
for (const e of G.ents) { const k = base(e.t); groups.has(k) ? groups.get(k).push(e) : groups.set(k, [e]); }
const addPoint = (C, L) => {
  const e = C || L, p = { i: P.length, C, L, n: e.n, k: e.k, c: C && L ? 'B' : C ? 'C' : 'L', x: e.x ?? L?.x ?? null, y: e.y ?? L?.y ?? null, v: Math.max(C?.v || 0, L?.v || 0) };
  P.push(p); if (C) pointOf.set(C.t, p); if (L) pointOf.set(L.t, p);
};
for (const g of groups.values()) {
  const C = g.find(e => e.c === 'C'), L = g.find(e => e.c === 'L');
  if (C && L && C.x != null && L.x != null && Math.hypot(C.x - L.x, C.y - L.y) > .7) { addPoint(C, null); addPoint(null, L); }
  else addPoint(C, L);
}
const ranked = P.filter(p => p.x != null).sort((a, b) => b.v - a.v);
ranked.forEach((p, i) => { p.rank = i; p.z = (i < 130 ? 0 : i < 700 ? 9.7 : i < 2500 ? 10.5 : 11.3) + (p.k === 'planet' || p.k === 'system' ? 0 : i < 130 ? 0 : 1.2); });
const battlesAt = new Map();
G.battles.forEach((b, i) => { b.i = i; if (b.at) { const p = pointOf.get(b.at); if (p) battlesAt.has(p) ? battlesAt.get(p).push(b) : battlesAt.set(p, [b]); } });
const bestName = new Map(); // plain name -> best known point, for turning text into links
for (const p of [...P].sort((a, b) => a.v - b.v)) bestName.set(p.n.toLowerCase(), p);
G.routes.forEach((r, i) => { r.i = i; });
const routeByName = new Map(G.routes.map(r => [r.n.toLowerCase(), r]));

/* ---------- map ---------- */
/* Markers: a small 3D globe, a gap, then a ring. Blue = canon, orange = Legends, half and half = both.
   Each is drawn the first time the map needs it: a plain disc at once, the globe a moment later.
   Image names: g12 = the globe of place 12 (the best-known 1,500), sCdesert:3 = one of six shared canon deserts, dC = disc. */
const MK = 80, OWN = 1500, ROW = 10, RING = { C: ['#62c8ff'], L: ['#ffb347'], B: ['#62c8ff', '#ffb347'] };
const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
const strip = canvasOf(MK * ROW, MK), pen = strip.getContext('2d', { willReadFrequently: false }); // stays on the graphics card: globes are read back ten at a time
const shots = canvasOf(50, 50), models = new Map(), waiting = []; let studio, drawn = [], busy = true; // busy until the map is up: see startGlobes
const imageOf = p => p.rank < OWN ? 'g' + p.i : p.look ? `s${p.c}${p.look}` : 'd' + p.c;
function marker(c, globe, x) {
  const m = MK / 2; pen.setTransform(1, 0, 0, 1, x, 0); pen.clearRect(0, 0, MK, MK);
  if (globe) pen.drawImage(globe, m - 25, m - 25); else { pen.fillStyle = '#5d7285'; pen.beginPath(); pen.arc(m, m, 20, 0, 7); pen.fill(); }
  const arc = (col, w, a, b) => { pen.strokeStyle = col; pen.lineWidth = w; pen.beginPath(); pen.arc(m, m, 35, a, b); pen.stroke(); };
  arc('rgba(5,7,13,.85)', 9, 0, 7);
  if (RING[c].length === 1) arc(RING[c][0], 5, 0, 7); else { arc(RING[c][0], 5, Math.PI / 2, Math.PI * 1.5); arc(RING[c][1], 5, -Math.PI / 2, Math.PI / 2); }
}
const DISC = {}; 'CLB'.split('').forEach((c, i) => marker(c, null, i * MK));
{ const all = pen.getImageData(0, 0, MK * 3, MK); 'CLB'.split('').forEach((c, i) => { DISC[c] = cut(all, i); }); }
function cut(all, i) { // one marker out of a row of them
  const out = new ImageData(MK, MK), w = all.width * 4; for (let y = 0; y < MK; y++) out.data.set(all.data.subarray(y * w + i * MK * 4, y * w + (i + 1) * MK * 4), y * MK * 4); return out;
}
function addMarker(id) {
  const m = /^(?:g(\d+)|([sd])([CLB])(.*))$/.exec(id); if (!m) return; const p = m[1] ? P[+m[1]] : models.get(m[4]), c = m[1] ? p.c : m[3];
  map.addImage(id, new ImageData(new Uint8ClampedArray(DISC[c].data), MK, MK), { pixelRatio: 2 });
  if (m[2] !== 'd' && p) { const e = p.C || p.L; waiting.push({ id, c, e, name: m[1] ? e.n : m[4], tries: 0 }); if (!busy) { busy = true; setTimeout(develop, 16); } }
}
/* The first visit has to compile a shader for each kind of globe, which takes the graphics driver a second or so each. All at once they
   block the map's own shaders and freeze the page, so they start after the map is up and only a few are compiled at a time. */
const COMPILING = 2, brewing = new Set();
function startGlobes() { busy = !!waiting.length; if (busy) develop(); }
function develop() { // one step draws a few globes, the next reads them back in one go, so panning stays smooth
  if (studio === undefined) studio = window.Globe?.create(shots, 64) || null; if (!studio?.snapshot) return;
  if (drawn.length) {
    const all = pen.getImageData(0, 0, MK * drawn.length, MK); drawn.forEach((id, i) => map.updateImage(id, cut(all, i))); drawn = []; map.triggerRepaint();
  } else {
    const end = now() + 5; let n = waiting.length;
    while (n-- && drawn.length < ROW && now() < end) { // newest first: that is where the visitor is looking
      const job = waiting.pop(); if (!hasText(job.e)) { waiting.unshift(job); continue; }
      const world = { name: job.name, kind: job.e.k, f: job.e.f }, look = job.look ||= window.Globe.describe(world).type, done = studio.ready(world);
      if (done) brewing.delete(look); else if (!brewing.has(look) && brewing.size >= COMPILING) { waiting.unshift(job); continue; }
      if (studio.snapshot(world)) { marker(job.c, shots, drawn.length * MK); drawn.push(job.id); }
      else { brewing.add(look); if (++job.tries < 1500) waiting.unshift(job); else brewing.delete(look); } // its shaders are still on the way
    }
  }
  busy = !!(drawn.length || waiting.length); if (busy) setTimeout(develop, 24);
}
const clash = () => {
  const n = 48, v = Object.assign(document.createElement('canvas'), { width: n, height: n }), g = v.getContext('2d');
  g.translate(24, 24); g.lineCap = 'round';
  for (const [a, col] of [[.78, '#ff4a3d'], [-.78, '#6fb8ff']]) { g.save(); g.rotate(a); g.shadowColor = col; g.shadowBlur = 9; g.strokeStyle = col; g.lineWidth = 6; g.beginPath(); g.moveTo(0, -15); g.lineTo(0, 11); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.restore(); }
  return g.getImageData(0, 0, n, n);
};
const poly = s => ({ type: 'MultiPolygon', coordinates: s.p.map(rings => rings.map(r => r.map(q => LL(q[0], q[1])))) });
const outline = s => ({ type: 'MultiLineString', coordinates: s.p.map(rings => rings[0].map(q => LL(q[0], q[1]))) });
const REGION_COLORS = ['#fff2b0', '#ffd27a', '#f5a962', '#e58a7a', '#c77fb0', '#8f83d6', '#5a8fd8', '#4aa7a0', '#5c6f8c'];
const grid = [], gridNames = [];
for (let i = 0; i <= 24; i++) {
  grid.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [LL(i, 0), LL(i, 24)] } }, { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [LL(0, i), LL(24, i)] } });
  if (i < 24) for (const [n, x, y] of [[String.fromCharCode(65 + i), i + .5, .4], [String(i + 1), .4, i + .5]]) gridNames.push({ type: 'Feature', properties: { n }, geometry: { type: 'Point', coordinates: LL(x, y) } });
}
const src = d => ({ type: 'geojson', data: d }), FONT = ['Barlow'];
const map = window.atlasMap = new maplibregl.Map({
  container: 'map', bounds: [LL(1.5, 21.5), LL(21.5, .8)], fitBoundsOptions: { padding: View.start() }, pixelRatio: Math.min(devicePixelRatio || 1, 2), minZoom: 6, maxZoom: 17, maxPitch: 65, attributionControl: false, renderWorldCopies: false,
  style: { version: 8, sources: {}, layers: [], transition: { duration: 250 } }
});
const LAYERS = {
  territory: ['terr-fill', 'terr-line'], battles: ['battles'], lanes: ['lane-glow', 'lanes', 'lane-names'],
  regions: ['region-fill', 'region-line', 'region-names'], sectors: ['sector-hit', 'sector-line', 'sector-names'], grid: ['grid', 'grid-names']
};
const on = l => $(`[data-layer=${l}]`).checked;

map.on('load', () => {
  map.on('styleimagemissing', e => addMarker(e.id)); map.addImage('clash', clash(), { pixelRatio: 2 });
  map.addSource('regions', src(fc(G.regionShapes.map(s => ({ type: 'Feature', properties: { n: s.n, i: s.i, c: s.c }, geometry: poly(s) })))));
  map.addSource('regionLines', src(fc(G.regionShapes.map(s => ({ type: 'Feature', properties: { n: s.n, i: s.i, c: s.c }, geometry: outline(s) })))));
  for (const s of ['sectors', 'terr', 'grid', 'gridNames']) map.addSource(s, src(fc([]))); // sectors and grid are filled when first switched on
  map.addSource('lanes', src(fc(G.routes.filter(r => r.p.length).map(r => ({ type: 'Feature', properties: { i: r.i, n: r.n, c: r.c, v: r.v, w: r.s.length }, geometry: { type: 'MultiLineString', coordinates: r.p.map(s => s.map(q => LL(q[0], q[1]))) } })))));
  map.addSource('battles', src(fc([])));
  ranked.forEach((p, r) => { p.f = { type: 'Feature', id: p.i, properties: { i: p.i, im: imageOf(p), n: p.n, c: p.c, z: p.z, r, m: p.k === 'planet' || p.k === 'system' ? 0 : 1 }, geometry: { type: 'Point', coordinates: LL(p.x, p.y) } }; });
  map.addSource('pts', src(fc(ranked.filter(p => p.z <= 9).map(p => p.f)))); // the first view shows only these; addTheRest() brings the others
  map.on('zoom', () => { if (map.getZoom() > 8.5) addTheRest(); }); if (S.sel) addTheRest();
  map.addSource('sel', src(fc([])));

  const reg = ['match', ['get', 'i'], ...REGION_COLORS.flatMap((c, i) => [i, c]), '#888'];
  const text = { 'text-font': FONT, 'text-max-width': 9 }, halo = { 'text-halo-color': '#05070d', 'text-halo-width': 1.4 };
  const add = l => map.addLayer(l);
  add({ id: 'region-fill', type: 'fill', source: 'regions', paint: { 'fill-color': reg, 'fill-opacity': .07 } });
  add({ id: 'grid', type: 'line', source: 'grid', paint: { 'line-color': '#7fd4ff', 'line-opacity': .22, 'line-width': .7 } });
  add({ id: 'terr-fill', type: 'fill', source: 'terr', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': .3 } });
  add({ id: 'terr-line', type: 'line', source: 'terr', paint: { 'line-color': ['get', 'color'], 'line-width': 1.6, 'line-opacity': .9 } });
  add({ id: 'sector-hit', type: 'fill', source: 'sectors', paint: { 'fill-color': '#7fd4ff', 'fill-opacity': .02 } });
  add({ id: 'sector-line', type: 'line', source: 'sectors', paint: { 'line-color': ['match', ['get', 'c'], 'L', '#ffb347', '#62c8ff'], 'line-opacity': .45, 'line-width': .8 } });
  add({ id: 'region-line', type: 'line', source: 'regionLines', paint: { 'line-color': reg, 'line-opacity': .6, 'line-width': 1.2, 'line-dasharray': [4, 3] } });
  add({ id: 'lane-glow', type: 'line', source: 'lanes', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#4fb4ff', 'line-blur': 6, 'line-opacity': .32, 'line-width': ['interpolate', ['linear'], ['get', 'w'], 2, 3, 40, 10] } });
  add({ id: 'lanes', type: 'line', source: 'lanes', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['match', ['get', 'c'], 'L', '#ffd9a0', '#c4ecff'], 'line-opacity': .75, 'line-width': ['interpolate', ['linear'], ['get', 'w'], 2, .6, 40, 2] } });
  add({ id: 'lane-names', type: 'symbol', source: 'lanes', minzoom: 9.2, layout: { ...text, 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-size': 12, 'symbol-spacing': 420 }, paint: { ...halo, 'text-color': '#a9dcff' } });
  add({ id: 'region-names', type: 'symbol', source: 'regionLines', layout: { ...text, 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-size': 14, 'symbol-spacing': 600, 'text-letter-spacing': .06 }, paint: { ...halo, 'text-color': reg } });
  add({ id: 'sector-names', type: 'symbol', source: 'sectors', minzoom: 10.4, layout: { ...text, 'text-field': ['get', 'n'], 'text-size': 12 }, paint: { ...halo, 'text-color': '#9fc3d6' } });
  add({ id: 'grid-names', type: 'symbol', source: 'gridNames', layout: { ...text, 'text-field': ['get', 'n'], 'text-size': 13 }, paint: { ...halo, 'text-color': '#7fd4ff' } });
  add({ id: 'pts', type: 'symbol', source: 'pts', layout: { 'icon-image': ['get', 'im'], 'icon-allow-overlap': true, 'symbol-sort-key': ['-', 0, ['get', 'r']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 8, ['case', ['<', ['get', 'r'], 130], .5, .36], 12, ['case', ['==', ['get', 'm'], 1], .6, .95], 15, ['case', ['==', ['get', 'm'], 1], .8, 1.25]] } });
  add({ id: 'names', type: 'symbol', source: 'pts', layout: { ...text, 'text-field': ['get', 'n'], 'symbol-sort-key': ['get', 'r'], 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.1, 'text-justify': 'auto', 'text-size': ['interpolate', ['linear'], ['zoom'], 8, 12, 13, 15] }, paint: { ...halo, 'text-color': '#e6f4fc' } });
  add({ id: 'battles', type: 'symbol', source: 'battles', filter: ['<', ['get', 'k'], ['step', ['zoom'], 30, 8.5, 60, 9.3, 140, 10.2, 9999]], layout: { 'icon-image': 'clash', 'icon-allow-overlap': true, 'icon-offset': [15, -15], 'icon-size': 1.05 } });
  add({ id: 'sel', type: 'circle', source: 'sel', paint: { 'circle-radius': 25, 'circle-color': 'transparent', 'circle-stroke-color': '#ffe81f', 'circle-stroke-width': 2 } });
  ready = true; map.once('idle', () => { $('#loading')?.remove(); say('ready'); setTimeout(startGlobes, 200); background(); }); applyMode(); applyLayers(); setYear(S.y);
  const p = S.sel && pointOf.get(S.sel); if (p) select(p, byTitle.get(S.sel).c, true);
});
let ready = false;
let sent = null; // the worlds seen only from closer in, handed over in pieces because one big piece would hold up a few frames
function addTheRest() {
  return sent ||= (async () => {
    const rest = ranked.filter(p => p.z > 9).map(p => p.f), s = map.getSource('pts');
    for (let i = 0; i < rest.length; i += 3000) { s.updateData({ add: rest.slice(i, i + 3000) }); await new Promise(idle); }
  })();
}
async function background() { // everything the first view can do without, in order of how soon it is likely to be wanted
  for (let k = 0; k < PARTS.length; k++) { await loadPart(k); await new Promise(idle); }
  if (T?.warm) for (const c of terrCont() === 'L' ? 'LC' : 'CL') await new Promise(done => { (function go() { T.warm(c, now() + 6) ? done() : idle(go); })(); });
  if (window.Globe) {
    await slices(Math.max(0, ranked.length - OWN), q => { // the lesser-known places share a set of globes for each kind of world
      const p = ranked[OWN + q], e = p.C || p.L; p.look = `${window.Globe.describe({ name: e.n, kind: e.k, f: e.f }).type}:${p.i % 6}`; if (!models.has(p.look)) models.set(p.look, p); p.f.properties.im = imageOf(p);
    });
    if (sent) { // already on the map as plain discs: tell it which globe each one gets
      await sent; const s = map.getSource('pts'), rest = ranked.slice(OWN);
      for (let i = 0; i < rest.length; i += 3000) { s.updateData({ update: rest.slice(i, i + 3000).map(p => ({ id: p.i, addOrUpdateProperties: [{ key: 'im', value: p.f.properties.im }] })) }); await new Promise(idle); }
    }
  }
  await addTheRest(); await deepIndex(); idle(theGlobe);
}
function applyMode() {
  document.querySelectorAll('#cont button').forEach(b => b.setAttribute('aria-checked', b.dataset.m === S.m));
  if (!ready) return;
  const has = S.m === 'B' ? ['literal', true] : ['any', ['==', ['get', 'c'], 'B'], ['==', ['get', 'c'], S.m]];
  const seen = ['all', has, ['<=', ['get', 'z'], ['zoom']]];
  map.setFilter('pts', seen); map.setFilter('names', seen);
  for (const l of ['lane-glow', 'lanes', 'lane-names']) map.setFilter(l, has);
  const one = ['==', ['get', 'c'], S.m === 'L' ? 'L' : S.m === 'C' ? 'C' : S.tc]; // shapes for both at once would be unreadable
  for (const l of [...LAYERS.regions, ...LAYERS.sectors]) map.setFilter(l, one);
}
const filled = {}, fill = (k, make) => { if (!filled[k] && on(k)) { filled[k] = true; make(); } };
function applyLayers() {
  if (!ready) return;
  fill('sectors', () => map.getSource('sectors').setData(fc(G.sectorShapes.map((s, id) => ({ type: 'Feature', id, properties: { n: s.n, c: s.c }, geometry: poly(s) })))));
  fill('grid', () => { map.getSource('grid').setData(fc(grid)); map.getSource('gridNames').setData(fc(gridNames)); });
  for (const k in LAYERS) for (const l of LAYERS[k]) if (map.getLayer(l)) map.setLayoutProperty(l, 'visibility', on(k) ? 'visible' : 'none');
}
const territoryOn = () => { const b = $('[data-layer=territory]'); if (!b.checked) { b.checked = true; applyLayers(); } }; // off at first; turned on by whatever needs it
function setTilt() {
  const up = on('tilt'); if (up) territoryOn();
  if (map.getLayer('terr-3d')) map.removeLayer('terr-3d');
  LAYERS.territory = up ? ['terr-3d', 'terr-line'] : ['terr-fill', 'terr-line'];
  for (const l of ['terr-fill', 'terr-line']) map.setLayoutProperty(l, 'visibility', 'none');
  if (up) map.addLayer({ id: 'terr-3d', type: 'fill-extrusion', source: 'terr', paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-opacity': .45, 'fill-extrusion-vertical-gradient': true } }, 'sector-hit');
  map.moveLayer('terr-line', 'sector-hit'); // borders above the slabs, so small powers inside large ones stay visible
  applyLayers(); say('tilt', { on: up }); map.easeTo({ pitch: up ? 52 : 0, bearing: up ? -14 : 0, duration: calm ? 0 : 1100 });
}

/* ---------- time ---------- */
const terrCont = () => S.m === 'B' ? S.tc : S.m;
const during = b => b.y && inMode(b.c) && b.y[0] <= S.y && S.y <= b.y[1] && b.y[1] - b.y[0] <= Math.max(25, Math.abs(S.y) * .02);
const dated = G.battles.filter(b => b.y).sort((a, b) => b.v - a.v), eraButtons = () => document.querySelectorAll('#eras button');
const put = (box, html) => { if (box.shown !== html) { box.shown = html; box.innerHTML = html; } }; // leave the page alone when nothing changed
let frame = 0, lastTerr = null, lastFights = '';
function setYear(y) {
  const from = S.y;
  S.y = Math.max(STOPS[0], Math.min(STOPS.at(-1), Math.round(y)));
  $('#year').textContent = yearName(S.y); $('#slider').value = toSlider(S.y); $('#slider').setAttribute('aria-valuetext', yearName(S.y));
  if (from !== S.y) say('year', { year: S.y, from });
  cancelAnimationFrame(frame); frame = requestAnimationFrame(drawYear);
}
function drawYear() {
  const now = dated.filter(during), heads = EVENTS.filter(e => e.y === S.y && inMode(e.c));
  let near = -1, gap = 1e9; ERAS.forEach((e, i) => { const d = Math.abs(e.y - S.y); if (d < gap && (!e.m || inMode(e.m))) { gap = d; near = i; } });
  eraButtons().forEach((b, i) => b.classList.toggle('on', i === near));
  put($('#events'), heads.map(e => `<span class="headline" title="${esc(e.d)}">${esc(e.t)}</span>`).join('') +
    (now.length ? now.slice(0, 40).map(b => `<button class="ref war" data-battle="${b.i}">${esc(b.n)}</button>`).join('') : heads.length ? '' : '<span class="sub">No dated battles recorded for this year</span>'));
  if (!ready) return;
  const fights = now.map(b => b.i).join();
  if (fights !== lastFights) { lastFights = fights; map.getSource('battles').setData(fc(now.filter(b => b.at).map((b, k) => ({ type: 'Feature', properties: { b: b.i, n: b.n, k }, geometry: { type: 'Point', coordinates: LL(b.x, b.z) } })))); }
  const c = terrCont(), box = $('#powers');
  if (!T) box.innerHTML = '<p>Faction territories are still being built.</p>';
  else {
    const shapes = T.shapes(S.y, c); if (shapes !== lastTerr) map.getSource('terr').setData(lastTerr = shapes);
    const held = shapes.features.map(f => f.properties).sort((a, b) => b.worlds - a.worlds);
    put(box, `<p>${yearName(S.y)}, ${CNAME[c]} timeline${S.m === 'B' ? ` <button class="ref" data-swap>show ${c === 'C' ? 'Legends' : 'canon'}</button>` : ''}</p>` + (held.map(h => `<div><i style="background:${esc(h.color)}"></i>${facLink(h.id)}</div>`).join('') || '<p>No recorded control this year.</p>') + '<button class="link" data-powers>All powers through history</button>');
  }
  saveHash();
}
let playing = 0;
const busyYears = [...new Set([...EVENTS.map(e => e.y), ...G.battles.filter(b => b.y).map(b => b.y[0])])].sort((a, b) => a - b);
function play(go) {
  clearInterval(playing); playing = 0; $('#play').textContent = go ? '❚❚' : '▶'; $('#play').setAttribute('aria-label', go ? 'Pause' : 'Play through time');
  if (go) playing = setInterval(() => { // quiet centuries are skipped; the film era runs year by year
    const n = S.y >= -35 && S.y < 45 ? S.y + 1 : busyYears.find(y => y > S.y); n == null || n > STOPS.at(-1) ? play(false) : setYear(n);
  }, 900);
}

/* ---------- search ---------- */
const FIELD_NAMES = { interest: 'Landmark', cities: 'City', species: 'Native species', otherspecies: 'Species', terrain: 'Terrain', climate: 'Climate', affiliation: 'Affiliation', language: 'Language', fauna: 'Fauna', flora: 'Flora', routes: 'Hyperspace lane', exports: 'Exports', government: 'Government', moons: 'Moon', stations: 'Station', class: 'Type' };
const plain = s => { s = s.toLowerCase(); return /[^\x00-\x5f\x61-\x7f]/.test(s) ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'") : s; };
// Names can be searched at once; the texts join in as soon as they have all arrived.
let INDEX = null, deep = false, last = null, joined = 0; // joined: how many of the three later lists (wars and species, characters, landmarks) are in
async function addSearch(items) { // from pages.js: { n: name, c: continuity, v: weight, h: more text to search, label: second line, open() }
  const all = index(), ready = []; await slices(items.length, i => { const x = items[i]; ready.push({ x, c: x.c, n: plain(x.n), v: x.v || 0, h: plain(x.h || ''), a: x.a ? plain('|' + x.a.join('|') + '|') : '' }); }); // a: other names, as |one|two|
  for (const it of ready) all.push(it); joined++; last = null; if (!$('#results').hidden && cur === 0) showHits();
}
const index = () => INDEX ||= [
  ...FACTIONS.map(f => ({ f, c: f.C && f.L ? 'B' : f.C ? 'C' : 'L', n: plain(f.name), v: 34, h: plain(f.about || '') })),
  ...P.map(p => ({ p, c: p.c, n: plain(p.n), v: p.v, h: '' })),
  ...G.routes.map(r => ({ r, c: r.c, n: plain(r.n), v: r.v, h: plain(r.d) })),
  ...G.sectorShapes.map(s => ({ s, c: s.c, n: plain(s.n), v: 8, h: '' })),
  ...G.battles.map(b => ({ b, c: b.c, n: plain(b.n), v: b.v / 2, h: '' }))
];
async function deepIndex() {
  const all = index(), text = e => [e.s, e.sy, G.regions[e.r] || '', ...Object.values(e.f), e.d].join(' ; ');
  await slices(all.length, i => { const it = all[i], b = it.b; if (it.p) it.h = plain([it.p.C, it.p.L].filter(Boolean).map(text).join(' ; ')); else if (b) it.h = plain(`${b.pl} ; ${b.w} ; ${b.s1} ; ${b.s2}`); });
  deep = true; last = null; if (!$('#results').hidden && cur === 0) showHits();
}
function search(q) {
  const w = plain(q).split(/\s+/).filter(Boolean), full = w.join(' '); if (!w.length) return [];
  // Typing on only ever narrows the matches, so look through the previous ones again rather than everything.
  const from = deep && last && last.m === S.m && full.startsWith(last.full) ? last.found : index(), found = [], out = []; let least = -1;
  for (const it of from) {
    if (!inMode(it.c)) continue; let s = 0, ok = true;
    for (const t of w) { if (it.n.includes(t) || it.a && it.a.includes(t)) s += 30; else if (it.h.includes(t)) s += 6; else { ok = false; break; } }
    if (!ok) continue;
    if (it.n === full || it.a && it.a.includes('|' + full + '|')) s += 200; else if (it.n.startsWith(full) || it.a && it.a.includes('|' + full)) s += 90; else if (it.h.includes(full)) s += 14;
    found.push(it); s += Math.min(it.v, 40) * .8; if (out.length === 40 && s <= least) continue; // keep just the best 40, in order
    let at = out.length; while (at && out[at - 1][0] < s) at--; out.splice(at, 0, [s, it]); if (out.length > 40) out.pop(); least = out[out.length - 1][0];
  }
  last = { m: S.m, full, found }; return out.map(o => o[1]);
}
function why(it, q) {
  if (it.x) { const t = plain(q).trim(), also = it.a && !it.n.includes(t) && it.x.a.find(n => plain(n).includes(t)); return (it.x.label || '') + (also ? `, also called ${also}` : ''); } if (it.f) return 'Faction'; if (it.r) return 'Hyperspace lane'; if (it.s) return 'Sector'; if (it.b) return `Battle, ${it.b.dt || (it.b.y ? yearName(it.b.y[0]) : 'date unknown')}`;
  const w = plain(q).split(/\s+/).filter(Boolean), es = [it.p.C, it.p.L].filter(Boolean);
  if (!w.every(t => it.n.includes(t))) for (const e of es) for (const k in FIELD_NAMES) for (const part of (e.f[k] || '').split('; ')) if (w.some(t => plain(part).includes(t))) return `${FIELD_NAMES[k]}: ${part}`;
  const e = es[0]; return [e.k[0].toUpperCase() + e.k.slice(1), e.s, G.regions[e.r], it.p.x == null ? 'not on the map' : ''].filter(Boolean).join(', ');
}
let hits = [], cur = 0;
function showHits() {
  const q = $('#q').value.trim(), box = $('#results'); hits = search(q); cur = 0; box.hidden = !q; $('#q').setAttribute('aria-expanded', !!q);
  box.innerHTML = (q && joined < 3 ? '<p class="empty" role="status">Still loading characters, species, wars and landmarks…</p>' : '') + (hits.map((h, i) => `<button class="hit" role="option" tabindex="-1" data-hit="${i}" aria-selected="${i === 0}"><b><i class="mk ${h.c.toLowerCase()}" title="${CNAME[h.c]}"></i>${esc((h.x || h.p || h.r || h.s || h.b || { n: h.f.name }).n)}</b><small>${esc(why(h, q))}</small></button>`).join('') || `<p class="empty">Nothing found for “${esc(q)}”${S.m === 'B' ? '' : ` in ${CNAME[S.m]}. Try Both`}.${deep ? '' : ' Descriptions are still loading, so only names were searched.'}</p>`);
}
function openHit(h) { if (!h) return; $('#results').hidden = true; $('#q').setAttribute('aria-expanded', false); $('#q').blur(); h.x ? h.x.open() : h.f ? openFaction(h.f.id) : h.p ? select(h.p) : h.r ? openRoute(h.r) : h.s ? openSector(h.s) : openBattle(h.b); }
function searchFor(t) { $('#q').value = t; $('#q').focus(); showHits(); }

/* ---------- panels ---------- */
const panel = $('#panel'); let globe; // one globe, moved from panel to panel: starting a new one each time is slow
function theGlobe() {
  if (globe !== undefined) return globe; globe = null; const cv = document.createElement('canvas');
  try { globe = window.Globe?.create(cv) || null; if (globe) globe.canvas = cv; } catch (x) { console.warn('Globe:', x); } return globe;
}
function openPanel(html, kind) {
  const at = panel.contains(document.activeElement) ? [...panel.querySelectorAll('.tabs button')].indexOf(document.activeElement) : -1; // the canon / Legends tab in use
  request++; globe?.stop(); panel.hidden = false; if (View.sheet() || View.short()) fold(false);
  panel.innerHTML = '<button class="grip" aria-label="Make taller or shorter"></button><button class="close" aria-label="Close" data-close>✕</button>' + html;
  if (at >= 0) panel.querySelectorAll('.tabs button')[at]?.focus({ preventScroll: true });
  panel.scrollTop = 0; panel.classList.remove('on'); void panel.offsetWidth; panel.classList.add('on'); say('panel', { kind });
}
function closePanel() { request++; globe?.stop(); panel.hidden = true; panel.classList.remove('tall'); S.sel = null; say('close'); if (ready) map.getSource('sel').setData(fc([])); saveHash(); }
const pad = View.pad;
function fly(x, y, zoom) {
  if (x == null || !ready) return; const c = map.getCenter(), to = LL(x, y), far = Math.hypot(c.lng - to[0], c.lat - to[1]) > .25;
  if (far && say('jump')) warp(); map.flyTo({ center: to, zoom: Math.max(zoom, Math.min(map.getZoom(), 13)), padding: pad(), duration: calm ? 0 : far ? 1700 : 700 });
}
// Lists become links: known worlds and lanes open, anything else searches.
const linkList = (v, how, c) => v.split('; ').filter(Boolean).map(x => {
  const key = x.replace(/\s*\([^)]*\)/g, '').replace(/^\d+[:.]?\s*/, '').trim(), k = key.toLowerCase();
  if (how === 'text' || !key) return esc(x); if (how === 'species' && window.Pages) return `<button class="ref" data-species="${esc(key)}" data-cont="${c}">${esc(x)}</button>`; if (how === 'power') { const g = FACTIONS.find(f => f.re.test(x)); if (g) return `<button class="ref" data-faction="${g.id}">${esc(x)}</button>`; } if (routeByName.has(k)) return `<button class="ref" data-route="${routeByName.get(k).i}">${esc(x)}</button>`;
  if (how === 'place' && bestName.has(k)) return `<button class="ref" data-point="${bestName.get(k).i}">${esc(x)}</button>`;
  return `<button class="ref" data-search="${esc(key)}">${esc(x)}</button>`;
}).join(how === 'text' ? '; ' : ', ');
const facts = (e, list) => { const rows = list.filter(([, k]) => e.f[k]).map(([n, k, how]) => `<dt>${n}</dt><dd>${linkList(e.f[k], how, e.c)}</dd>`).join(''); return rows && `<dl>${rows}</dl>`; };
const block = (h, body) => body ? `<h3>${h}</h3>${body}` : '';
const source = t => `<p class="note">Text from <a href="https://starwars.fandom.com/wiki/${encodeURIComponent(t.replace(/ /g, '_'))}" target="_blank" rel="noopener">Wookieepedia: ${esc(t)}</a>, CC BY-SA. Star Wars is © Lucasfilm.</p>`;
const picture = (src, n) => src ? `<img src="${esc(src)}" alt="${esc(n)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';

function select(p, c, still) {
  c = c && p[c] ? c : S.m !== 'B' && p[S.m] ? S.m : p.C ? 'C' : 'L'; const e = p[c]; if (!hasText(e)) return withText(e, () => showPlace(p, c, still)); showPlace(p, c, still);
}
function showPlace(p, c, still) {
  const e = p[c]; S.sel = e.t;
  const rim = G.regions[e.r], where = [e.sy && esc(e.sy), e.s && esc(e.s), rim && (window.Pages ? `<button class="ref" data-region="${e.r}" data-cont="${e.c}">${esc(rim)}</button>` : esc(rim))].filter(Boolean).join(', ');
  const approx = e.ga === 'sector' ? ' Only its sector is known, so the marker is a rough guess.' : e.ga ? ' Its square comes from the other continuity.' : '';
  const line = T?.timeline?.(e) || [], held = T?.control?.(e, S.y), fac = id => FACTIONS.find(f => f.id === id) || { name: id, color: '#888' };
  const fights = (battlesAt.get(p) || []).filter(b => inMode(b.c)).sort((a, b) => (a.y?.[0] ?? 1e9) - (b.y?.[0] ?? 1e9));
  const look = window.Globe?.describe?.({ name: e.n, kind: e.k, f: e.f });
  openPanel(`<h2>${esc(e.n)}</h2><div class="sub">${esc(e.k[0].toUpperCase() + e.k.slice(1))}${where ? ' in ' + where : ''}</div>
    ${p.c === 'B' ? `<div class="tabs"><button data-tab="C" aria-pressed="${c === 'C'}"><i class="mk c"></i>Canon</button><button data-tab="L" aria-pressed="${c === 'L'}"><i class="mk l"></i>Legends</button></div>` : `<p>${tag(c)}</p>`}
    ${window.Globe && e.k !== 'system' ? `<div class="visual"></div><p class="note">${look ? esc(look.label) + '. ' : ''}Artist's impression from its climate and terrain. Drag to turn.</p>` : ''}
    <p>${esc(e.d) || 'The wiki has no summary for this place yet.'}</p>${picture(e.img, e.n)}
    ${block('Location', `<dl><dt>Grid square</dt><dd>${esc(e.g || 'Unknown')}</dd></dl>` + facts(e, [['From the Core', 'distance', 'text'], ['Lanes', 'routes'], ['Suns', 'suns', 'text'], ['Moons', 'moons', 'place'], ['Orbits', 'orbited', 'place'], ['Worlds', 'orbits', 'place'], ['Stations', 'stations']]) + `<p class="note">${e.g ? 'The square is documented; the exact spot inside it is not.' : 'No source places this world, so it is not on the map.'}${approx}</p>`)}
    ${block('The world', facts(e, [['Type', 'class', 'text'], ['Diameter', 'diameter', 'text'], ['Climate', 'climate'], ['Terrain', 'terrain'], ['Surface water', 'water', 'text'], ['Atmosphere', 'atmosphere', 'text'], ['Gravity', 'gravity', 'text'], ['Day', 'lengthday', 'text'], ['Year', 'lengthyear', 'text'], ['Plants', 'flora'], ['Animals', 'fauna']]))}
    ${block('Peoples and culture', facts(e, [['Native species', 'species', 'species'], ['Others', 'otherspecies', 'species'], ['Languages', 'language'], ['Population', 'population', 'text'], ['Demonym', 'demonym', 'text'], ['Government', 'government', 'text'], ['Societies', 'socialgroup'], ['Imports', 'imports', 'text'], ['Exports', 'exports', 'text']]))}
    ${block('Landmarks and cities', facts(e, [['Landmarks', 'interest'], ['Cities', 'cities']]))}
    ${block('Who controlled it', (held ? `<p><i class="swatch" style="background:${fac(held.id).color}"></i>${yearName(S.y)}: ${facLink(held.id)}${held.contested ? ' (contested)' : ''}</p>` : '') + line.map(l => `<div class="row"><span>${l.from < -2e4 ? 'Early' : yearName(l.from)}${l.to > 1e3 ? ' on' : ''}</span><span><i class="swatch" style="background:${fac(l.id).color}"></i>${facLink(l.id)}<br><span class="note">${esc(l.why)}</span></span></div>`).join('') + (line.length ? '<p class="note">Estimated from its listed allegiances and battles.</p>' : '') + facts(e, [['Affiliations', 'affiliation', 'power']]))}
    ${block('Battles here', fights.map(b => `<div class="row"><span>${esc(b.y ? yearName(b.y[0]) : 'Undated')}</span><button class="ref" data-battle="${b.i}">${esc(b.n)}</button></div>`).join(''))}
    <h3>Full history and culture</h3><div id="archive"><button data-archive="${esc(e.t)}">Open the full article</button></div>${source(e.t)}`, 'place');
  const box = panel.querySelector('.visual');
  if (box) { if (theGlobe()) { box.append(globe.canvas); globe.show({ name: e.n, kind: e.k, f: e.f }); } else box.remove(); }
  if (ready) map.getSource('sel').setData(fc(p.x == null ? [] : [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: LL(p.x, p.y) } }]));
  if (!still || p.x != null) fly(p.x, p.y, Math.max(11, Math.min(12.5, p.z + .4 || 11)));
  saveHash();
}
function openBattle(b) { withText(b, () => showBattle(b)); }
function showBattle(b) {
  const p = b.at && pointOf.get(b.at);
  openPanel(`<h2>${esc(b.n)}</h2><div class="sub">${esc(b.dt || 'Date unknown')}</div><p>${tag(b.c)}</p><p>${esc(b.d)}</p>${picture(b.img, b.n)}
    <dl><dt>War</dt><dd>${b.w && window.Pages ? b.w.split('; ').filter(Boolean).map(w => `<button class="ref" data-war="${esc(w)}" data-cont="${b.c}">${esc(w)}</button>`).join('; ') : esc(b.w || 'Not recorded')}</dd><dt>Where</dt><dd>${p ? `<button class="ref" data-point="${p.i}">${esc(b.pl)}</button>` : esc(b.pl || 'Not recorded')}</dd><dt>Side one</dt><dd>${esc(b.s1 || 'Not recorded')}</dd><dt>Side two</dt><dd>${esc(b.s2 || 'Not recorded')}</dd><dt>Outcome</dt><dd>${esc(b.r || 'Not recorded')}</dd></dl>
    <h3>Full account</h3><div id="archive"><button data-archive="${esc(b.t)}">Open the full article</button></div>${source(b.t)}`, 'battle');
  if (b.y && !during(b)) setYear(b.y[0]); if (b.at) fly(b.x, b.z, 10.5);
}
function openRoute(r) {
  openPanel(`<h2>${esc(r.n)}</h2><div class="sub">Hyperspace lane</div><p>${tag(r.c)}</p><p>${esc(r.d) || 'The wiki has no summary for this lane yet.'}</p>${r.y ? `<dl><dt>Founded</dt><dd>${esc(r.y)}</dd></dl>` : ''}
    <h3>Stops in order</h3>${r.s.map(t => { const p = pointOf.get(t), e = byTitle.get(t); return p ? `<div><button class="ref" data-point="${p.i}">${esc(e.n)}</button></div>` : `<div>${esc(base(t))}</div>`; }).join('') || '<p>No mapped stops.</p>'}
    <p class="note">Ships follow lanes like this because they are charted clear of stars and other gravity wells. Stops that could not be placed are left out.</p>
    <h3>More</h3><div id="archive"><button data-archive="${esc(r.t)}">Open the full article</button></div>${source(r.t)}`, 'route');
  fit(r.p.flat());
}
function fit(points) { // [[x, y], ...] in grid squares
  if (!points.length || !ready) return; const b = new maplibregl.LngLatBounds(); points.forEach(z => b.extend(LL(z[0], z[1]))); map.fitBounds(b, { padding: pad(), maxZoom: 11, duration: calm ? 0 : 1200 });
}
function openSector(s) {
  const list = P.filter(p => p[s.c]?.s === s.n).sort((a, b) => b.v - a.v);
  openPanel(`<h2>${esc(s.n)}</h2><div class="sub">Sector</div><p>${tag(s.c)}</p><h3>Known worlds and systems (${list.length})</h3>${list.slice(0, 200).map(p => `<div><button class="ref" data-point="${p.i}">${esc(p.n)}</button></div>`).join('')}
    <p class="note">The boundary is an estimate drawn around these worlds. Few sectors have a published border.</p><h3>More</h3><div id="archive"><button data-archive="${esc(s.t)}">Open the full article</button></div>${source(s.t)}`, 'sector');
  const q = s.p.flat(2); let x = 0, y = 0; q.forEach(z => { x += z[0]; y += z[1]; }); fly(x / q.length, y / q.length, 10.5);
}
/* ---------- powers ---------- */
// Words that mean this power in headline events, where its full name is rarely used. Checked only within its own years.
const SPOKEN = { republic: /\bRepublic\b/, empire: /\bEmpire\b|Imperial|Death Star/, rebels: /Rebel|\bAlliance\b/, cis: /Separatist/, vong: /Vong/, hutts: /Hutt/, mandalorians: /Mandalor/, jedi: /Jedi/, newjedi: /Jedi/, resistance: /Resistance/, sith: /Sith/, newsith: /Sith/, oldsith: /Sith/, brotherhood: /Sith|Brotherhood/, revan: /Revan|Malak/, neocrusaders: /Mandalor/, infinite: /Rakata/, eternal: /Zakuul|Eternal/, krayt: /Krayt|Sith/, thrawn: /Thrawn/, alliance: /Galactic Alliance/, xim: /Xim/ };
const ARTICLES = { exarkun: 'Sith Empire (Exar Kun)/Legends', krayt: "Darth Krayt's Galactic Empire", huttsL: 'Grand Hutt Council/Legends', rebels: 'Alliance to Restore the Republic', vong: 'Yuuzhan Vong empire', hutts: 'Hutt Clan', mandalorians: 'Mandalorian', corporate: 'Corporate Sector Authority', alliance: 'Galactic Federation of Free Alliances', oldsith: 'Sith Empire', guilds: 'Trade Federation', syndicates: 'Black Sun', senex: 'Ancient Houses', holdouts: 'Separatist holdouts', warlords: 'Imperial warlord', tion: 'Tion Hegemony', sithlords: 'New Sith Wars', newsith: 'New Sith Wars', resistance: 'Resistance' };
const facBy = new Map(FACTIONS.map(f => [f.id, f])), facLink = id => { const f = facBy.get(id); return f ? `<button class="ref" data-faction="${esc(id)}">${esc(f.name)}</button>` : esc(id); };
const sideOf = (s, f) => s.split('; ').some(x => f.re.test(x.replace(/[†*]/g, '').trim()));
const span = w => w.map(([a, b]) => a === b ? yearName(a) : `${yearName(a)} to ${yearName(b)}`).join(', then ');
const heldCache = new Map();
function sampleYears(w) { // every year for short-lived powers, evenly spaced points for ancient ones
  const out = new Set(); for (const [a, b] of w) { const step = Math.max(1, Math.ceil((b - a) / (44 / w.length))); for (let y = a; y < b; y += step) out.add(y); out.add(b); }
  return [...out].filter(y => y >= STOPS[0]).sort((a, b) => a - b);
}
let facToken = 0;
function openFaction(id, c) {
  const f = facBy.get(id); if (!f) return; c = c && f[c] ? c : f[terrCont()] ? terrCont() : f.C ? 'C' : 'L';
  const w = f[c], both = f.C && f.L, inside = y => w.some(([a, b]) => a <= y && y <= b), token = ++facToken;
  const fights = G.battles.filter(b => b.c === c && b.y && inside(b.y[0]) && (sideOf(b.s1, f) || sideOf(b.s2, f))), foes = new Map();
  for (const b of fights) { const other = sideOf(b.s1, f) ? b.s2 : b.s1; for (const g of FACTIONS) if (g !== f && g[c]?.some(([p, q]) => p <= b.y[0] && b.y[0] <= q) && sideOf(other, g)) foes.set(g.id, (foes.get(g.id) || 0) + 1); }
  const rivals = [...foes].sort((a, b) => b[1] - a[1]).slice(0, 5), key = SPOKEN[id] || new RegExp(f.name.replace(/[^\w ]/g, '.'), 'i');
  const heads = EVENTS.filter(e => (e.c === 'B' || e.c === c) && inside(e.y) && (key.test(e.t) || key.test(e.d)));
  const title = c === 'L' && ARTICLES[id + 'L'] || (ARTICLES[id] || f.name) + (c === 'L' && f.C ? '/Legends' : ''), listed = [...fights].sort((a, b) => b.v - a.v).slice(0, 30).sort((a, b) => a.y[0] - b.y[0]);
  openPanel(`<h2>${esc(f.name)}</h2><div class="sub">${f.local ? 'Regional power' : f.minor ? 'Movement or order' : 'Galactic power'}, ${span(w)}</div>
    ${both ? `<div class="tabs"><button data-ftab="C" data-fid="${id}" aria-pressed="${c === 'C'}"><i class="mk c"></i>Canon</button><button data-ftab="L" data-fid="${id}" aria-pressed="${c === 'L'}"><i class="mk l"></i>Legends</button></div>` : `<p>${tag(c)}</p>`}
    <p>${esc(f.about)}</p>
    <h3>Rise and fall</h3><div id="rise"><p class="sub">Counting the worlds it held…</p></div><div id="held"></div>
    ${block('Key moments', heads.map(e => `<div class="row"><button class="ref" data-year="${e.y}">${yearName(e.y)}</button><span>${esc(e.t)}<br><span class="note">${esc(e.d)}</span></span></div>`).join(''))}
    ${block('Fought most often against', rivals.map(([g, n]) => `<div class="row"><span>${n} battle${n > 1 ? 's' : ''}</span><span><i class="swatch" style="background:${facBy.get(g).color}"></i>${facLink(g)}</span></div>`).join(''))}
    ${block(`Battles (${fights.length})`, listed.map(b => `<div class="row"><span>${yearName(b.y[0])}</span><button class="ref" data-battle="${b.i}">${esc(b.n)}</button></div>`).join('') + (fights.length > listed.length ? '<p class="note">The 30 best documented are shown.</p>' : ''))}
    <h3>Full history and culture</h3><div id="archive"><button data-archive="${esc(title)}">Open the full article</button></div>${source(title)}`, 'faction');
  if (!T) { $('#rise').innerHTML = '<p class="note">Territory data is not loaded.</p>'; return; }
  setTimeout(() => { // after the panel itself is on screen
    if (token !== facToken || !$('#rise')) return; const ck = c + id, years = sampleYears(w); let pts = heldCache.get(ck);
    if (!pts) { const n = T.count(id, years, c); heldCache.set(ck, pts = years.map((y, i) => [y, n[i]])); } drawRise(f, c, pts);
  }, 0);
}
function drawRise(f, c, pts) {
  const top = pts.reduce((a, b) => b[1] > a[1] ? b : a), box = $('#rise');
  if (!top[1]) { box.innerHTML = '<p>It held no territory of its own that the map can show.</p>'; return; }
  const W = 350, H = 130, L = 4, B = 108, A = 18, y0 = pts[0][0], y1 = pts.at(-1)[0], X = y => L + (y1 > y0 ? (y - y0) / (y1 - y0) : .5) * (W - 2 * L), Y = n => B - n / top[1] * (B - A);
  const line = pts.length > 1 ? pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('') : `M${L},${Y(top[1])}H${W - L}`, end = pts.length > 1 ? `L${X(y1)},${B}L${X(y0)},${B}Z` : `V${B}H${L}Z`;
  const ink = `color-mix(in srgb, ${f.color} 78%, white)`, anchor = X(top[0]) < 60 ? 'start' : X(top[0]) > W - 60 ? 'end' : 'middle';
  box.innerHTML = `<p>Known worlds held each year. It peaked at ${top[1]} in ${yearName(top[0])}.</p>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Known worlds held by ${esc(f.name)} from ${yearName(y0)} to ${yearName(y1)}, peaking at ${top[1]} in ${yearName(top[0])}">
      <line x1="${L}" x2="${W - L}" y1="${B}" y2="${B}" class="axis"/><path d="${line}${end}" style="fill:${f.color};opacity:.22"/><path d="${line}" style="fill:none;stroke:${ink};stroke-width:2;stroke-linejoin:round"/>
      <circle cx="${X(top[0])}" cy="${Y(top[1])}" r="4.5" style="fill:${ink}" class="peak"/><text x="${X(top[0])}" y="${Y(top[1]) - 8}" text-anchor="${anchor}">${top[1]}</text>
      <text x="${L}" y="${H - 6}" class="dim">${yearName(y0)}</text><text x="${W - L}" y="${H - 6}" text-anchor="end" class="dim">${y1 > y0 ? yearName(y1) : ''}</text>
      <g class="cross" hidden><line y1="${A - 6}" y2="${B}"/><circle r="4.5" style="fill:${ink}" class="peak"/></g></svg>
    <p class="note" id="readout">Point at the chart to read a year, or click to go there. Estimated from allegiances and battles.</p>
    <details><summary>Show as a table</summary>${pts.map(p => `<div class="row"><button class="ref" data-year="${p[0]}">${yearName(p[0])}</button><span>${p[1]} worlds</span></div>`).join('')}</details>`;
  const svg = box.querySelector('svg'), cross = svg.querySelector('.cross'), idle = $('#readout').textContent;
  const near = e => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; return pts.reduce((a, b) => Math.abs(X(b[0]) - x) < Math.abs(X(a[0]) - x) ? b : a); };
  svg.onpointermove = e => { const p = near(e), x = X(p[0]); cross.removeAttribute('hidden'); cross.firstElementChild.setAttribute('x1', x); cross.firstElementChild.setAttribute('x2', x); cross.lastElementChild.setAttribute('cx', x); cross.lastElementChild.setAttribute('cy', Y(p[1])); $('#readout').textContent = `${yearName(p[0])}: ${p[1]} known worlds`; };
  svg.onpointerleave = () => { cross.setAttribute('hidden', ''); $('#readout').textContent = idle; };
  svg.onclick = e => { play(false); territoryOn(); showTerr(c); setYear(near(e)[0]); listHeld(f, c, S.y); };
  listHeld(f, c, f[c].some(([a, b]) => a <= S.y && S.y <= b) ? S.y : top[0]);
}
function listHeld(f, c, y) {
  const box = $('#held'); if (!box) return; const own = G.ents.filter(e => e.c === c && e.x != null && T.holds(e, y) === f.id).sort((a, b) => b.v - a.v);
  box.innerHTML = block(`Worlds in ${yearName(y)}`, own.length ? `<p>${own.slice(0, 40).map(e => `<button class="ref" data-point="${pointOf.get(e.t).i}">${esc(e.n)}</button>`).join(', ')}${own.length > 40 ? `, and ${own.length - 40} more places` : ''}</p>${y !== S.y ? `<button data-year="${y}" data-terr>Show ${yearName(y)} on the map</button>` : ''}` : '<p>No known worlds that year.</p>');
}
function showTerr(c) { if (terrCont() === c) return; if (S.m === 'B') S.tc = c; else { S.m = 'B'; S.tc = c; } applyMode(); }
function openPowers() {
  const list = c => FACTIONS.filter(f => f[c]).sort((a, b) => a[c][0][0] - b[c][0][0]).map(f => `<div class="row"><span>${f[c][0][0] < STOPS[0] ? 'Earliest' : yearName(f[c][0][0])}</span><span><i class="swatch" style="background:${f.color}"></i>${facLink(f.id)}</span></div>`).join('');
  openPanel(`<h2>Powers of the galaxy</h2><p>Every government, empire and movement on this map, by the year it appears.</p>${inMode('C') ? block('Canon', list('C')) : ''}${inMode('L') ? block('Legends', list('L')) : ''}`, 'faction');
}
function openAbout() {
  openPanel(`<h2>How this map was made</h2><p>${P.length.toLocaleString('en')} places, ${G.routes.length} hyperspace lanes and ${G.battles.length.toLocaleString('en')} battles, collected from Wookieepedia on ${esc(G.date)}.</p>
    <h3>What is documented</h3><p>Grid squares, regions, sectors, lane stops, battle dates and the facts on each page come from the wiki.</p>
    <h3>What is estimated</h3><p>The exact spot inside a grid square, sector and region outlines, and who controlled which area in a given year. Control is worked out from each world's allegiances, the years each power existed, and who won the battles there.</p>
    <h3>Canon and Legends</h3><p>Canon is the current timeline. Legends is the older one, set aside in 2014. A place found in both has a tab for each. Non-canon material such as the LEGO specials is left out.</p>
    <p class="note">A personal, non-commercial fan project. Text is from Wookieepedia under CC BY-SA. Star Wars is © Lucasfilm.</p>`, 'about');
}
// Full article, fetched when asked for. Only text is kept, so nothing from the page can run here.
const SKIP = /^(appearances|non-canon appearances|sources|non-canon sources|notes and references|external links|bibliography|see also|contents)$/i;
async function openArchive(title, box) {
  box.textContent = 'Receiving transmission…';
  try {
    const r = await fetch('https://starwars.fandom.com/api.php?' + new URLSearchParams({ action: 'parse', page: title, prop: 'text', redirects: 1, format: 'json', formatversion: 2, origin: '*' }));
    if (r.status === 429) throw new Error('The wiki is limiting requests right now. Try again later'); if (!r.ok) throw new Error(`The wiki answered with error ${r.status}`);
    const j = await r.json(); if (!j.parse) throw new Error('The wiki has no such article');
    const root = new DOMParser().parseFromString(j.parse.text, 'text/html').querySelector('.mw-parser-output'), out = document.createDocumentFragment(); let keep = false;
    root.querySelectorAll('sup.reference, .mw-editsection, style, script, aside, table, figure, .toc').forEach(n => n.remove());
    for (const n of root.children) {
      const h = n.matches('h2,h3,h4') ? n : n.querySelector(':scope > h2, :scope > h3, :scope > h4'), t = (h || n).textContent.trim(); if (!t) continue;
      if (h) { if (h.tagName === 'H2') keep = !SKIP.test(t); if (keep) out.append(Object.assign(document.createElement(h.tagName === 'H2' ? 'h3' : 'h4'), { textContent: t })); }
      else if (keep && n.matches('p,ul,ol,blockquote,dl')) for (const q of n.matches('ul,ol') ? n.children : [n]) out.append(Object.assign(document.createElement('p'), { textContent: (n.matches('ul,ol') ? '• ' : '') + q.textContent.trim() }));
    }
    box.replaceChildren(out.childNodes.length ? out : 'This article is only a short summary, shown above.');
  } catch (e) { box.innerHTML = `<p>${esc(e.message === 'Failed to fetch' ? 'Could not reach the wiki. Check your connection' : e.message)}.</p><button data-archive="${esc(title)}">Try again</button>`; }
}

/* ---------- effects ---------- */
function drawStars() {
  const v = $('#stars'), d = Math.min(devicePixelRatio || 1, 2), w = v.width = innerWidth * d, h = v.height = innerHeight * d, g = v.getContext('2d');
  const core = g.createRadialGradient(w * .5, h * .48, 0, w * .5, h * .48, Math.min(w, h) * .62);
  core.addColorStop(0, 'rgba(255,226,170,.20)'); core.addColorStop(.22, 'rgba(170,150,190,.10)'); core.addColorStop(1, 'transparent'); g.fillStyle = core; g.fillRect(0, 0, w, h);
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) { g.globalAlpha = .15 + r() * .6; g.fillStyle = r() > .85 ? '#ffd9b0' : '#cfe6ff'; const z = (r() ** 6 * 1.6 + .4) * d; g.fillRect(r() * w, r() * h, z, z); }
}
let warping = 0;
function warp() { // hyperspace jump: starlines stretch outward from the middle, then snap back
  if (calm) return; const v = $('#warp'), g = v.getContext('2d'), w = v.width = innerWidth, h = v.height = innerHeight, t0 = performance.now(), D = 1300;
  const L = Array.from({ length: 260 }, () => [Math.random() * 6.283, .05 + Math.random() * .9, Math.random()]); cancelAnimationFrame(warping);
  const step = now => {
    const t = (now - t0) / D; g.clearRect(0, 0, w, h); if (t >= 1) return; const k = Math.sin(Math.PI * t) ** 2, R = Math.hypot(w, h) / 2;
    for (const [a, r, q] of L) { const r1 = R * (r + t * .4), r2 = r1 + R * k * (.15 + q * .55); g.strokeStyle = `rgba(${190 + q * 60 | 0},${225 + q * 25 | 0},255,${k * .55})`; g.lineWidth = .6 + q * 1.6; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * r1, h / 2 + Math.sin(a) * r1); g.lineTo(w / 2 + Math.cos(a) * r2, h / 2 + Math.sin(a) * r2); g.stroke(); }
    warping = requestAnimationFrame(step);
  };
  warping = requestAnimationFrame(step);
}

/* ---------- address bar: year, continuity and place can be bookmarked ---------- */
let hashT = 0;
function saveHash() { clearTimeout(hashT); hashT = setTimeout(() => history.replaceState(null, '', '#' + new URLSearchParams({ y: S.y, m: S.m, ...(S.sel ? { p: S.sel } : {}) })), 250); }
{ const h = new URLSearchParams(location.hash.slice(1)); if (/^-?\d+$/.test(h.get('y') || '')) S.y = +h.get('y'); if ('BCL'.includes(h.get('m') || '-')) S.m = h.get('m'); if (byTitle.has(h.get('p'))) S.sel = h.get('p'); }

/* ---------- events ---------- */
const tip = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'tip', hidden: true }));
const under = (pt, r = 5) => { const L = ['battles', 'pts', 'names', 'lanes', ...(window.Pages ? ['region-names'] : []), 'sector-hit', 'terr-3d', 'terr-fill', ...(window.Pages ? ['region-fill'] : [])].filter(l => map.getLayer(l)); return map.queryRenderedFeatures([[pt.x - r, pt.y - r], [pt.x + r, pt.y + r]], { layers: L }).map(f => [L.indexOf(f.layer.id), f.geometry.type === 'Point' ? gap(f, pt) : 0, f]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0]?.[2]; };
const gap = (f, pt) => { const q = map.project(f.geometry.coordinates); return Math.hypot(q.x - pt.x, q.y - pt.y); };
let pointer = null, looking = 0;
map.on('mousemove', e => { if (View.touch()) return; pointer = e; if (!looking) looking = requestAnimationFrame(lookUnder); }); // at most once per frame, and not while the map is moving
function lookUnder() {
  looking = 0; const e = pointer; if (!ready || !e) return; if (map.isMoving()) { tip.hidden = true; return; } const f = under(e.point); map.getCanvas().style.cursor = f && !f.layer.id.startsWith('terr') ? 'pointer' : ''; tip.hidden = !f; if (!f) return; const q = f.properties;
  tip.innerHTML = f.source === 'pts' ? `<b>${esc(q.n)}</b>${CNAME[q.c]}` : f.source === 'battles' ? `<b>${esc(q.n)}</b>Battle` : f.source === 'lanes' ? `<b>${esc(q.n)}</b>Hyperspace lane, ${CNAME[q.c]}` : f.source === 'sectors' ? `<b>${esc(q.n)}</b>Sector` : f.source.startsWith('region') ? `<b>${esc(q.n)}</b>Region of the galaxy` : `<b>${esc(q.name)}</b>Held ${q.worlds} known systems in ${yearName(S.y)} (estimate)`;
  tip.style.left = Math.min(e.point.x + 14, innerWidth - 270) + 'px'; tip.style.top = e.point.y + 14 + 'px';
}
map.on('mouseout', () => { pointer = null; tip.hidden = true; });
map.on('click', e => {
  if (!ready) return; const f = under(e.point) || View.touch() && under(e.point, 16); if (!f) return; const q = f.properties;
  if (f.source === 'pts') select(P[q.i]); else if (f.source === 'battles') openBattle(G.battles[q.b]); else if (f.source === 'lanes') openRoute(G.routes[q.i]); else if (f.source === 'sectors') openSector(G.sectorShapes[f.id]); else if (f.source === 'terr') openFaction(q.id, terrCont()); else if (f.source.startsWith('region')) window.Pages?.region(q.i, q.c);
});
map.on('error', e => console.error('Map:', e.error?.message || e));
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!e.target.closest('#searchbox') && !b?.dataset.search) $('#results').hidden = true; if (!b) return; const d = b.dataset;
  if (d.hit) openHit(hits[d.hit]); else if (d.point) select(P[d.point]); else if (d.route) openRoute(G.routes[d.route]); else if (d.battle) openBattle(G.battles[d.battle]);
  else if (d.search) searchFor(d.search); else if (d.archive) openArchive(d.archive, b.closest('#archive')); else if ('close' in d) closePanel();
  else if (d.faction) openFaction(d.faction); else if (d.ftab) openFaction(d.fid, d.ftab); else if ('powers' in d) openPowers(); else if (d.year) { if ('terr' in d) territoryOn(); play(false); setYear(+d.year); }
  else if (d.tab) select(pointOf.get(S.sel), d.tab, true); else if (d.m) { S.m = d.m; applyMode(); say('mode', { mode: S.m }); setYear(S.y); if (!$('#results').hidden) showHits(); }
  else if ('swap' in d) { S.tc = S.tc === 'C' ? 'L' : 'C'; applyMode(); setYear(S.y); }
  else if (d.era) { const x = ERAS[d.era]; play(false); if (x.m) { S.tc = x.m; if (S.m !== 'B' && S.m !== x.m) S.m = 'B'; applyMode(); } setYear(x.y); }
});
$('#eras').innerHTML = ERAS.map((e, i) => `<button data-era="${i}" title="${esc(e.about || yearName(e.y))}">${esc(e.n)}</button>`).join('');
$('#q').addEventListener('input', showHits); $('#q').addEventListener('focus', () => { if ($('#q').value.trim()) showHits(); });
$('#q').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); openHit(hits[cur]); } else if (e.key === 'Escape') $('#results').hidden = true;
  else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) { e.preventDefault(); cur = (cur + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; document.querySelectorAll('.hit').forEach((h, i) => { h.setAttribute('aria-selected', i === cur); if (i === cur) h.scrollIntoView({ block: 'nearest' }); }); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden && document.activeElement !== $('#q')) closePanel(); });
$('#layers').addEventListener('change', e => { if (!ready) return; e.target.dataset.layer === 'tilt' ? setTilt() : applyLayers(); });
const fold = open => { $('#layerBody').hidden = !open; $('#layersToggle').setAttribute('aria-expanded', open); };
$('#layersToggle').onclick = () => fold($('#layerBody').hidden); if (View.compact()) fold(false);
$('#about').onclick = openAbout; $('#play').onclick = () => play(!playing);
$('#prev').onclick = () => { play(false); setYear(S.y - 1); }; $('#next').onclick = () => { play(false); setYear(S.y + 1); };
$('#slider').oninput = e => { play(false); setYear(fromSlider(+e.target.value)); };
$('#jump').onsubmit = e => { e.preventDefault(); const m = $('#yearIn').value.match(/^\s*([\d,]+)\s*(bby|aby)?\s*$/i); $('#yearIn').setCustomValidity(m ? '' : 'Type a year such as 19 BBY or 4 ABY'); if (m) { $('#yearIn').blur(); play(false); setYear(+m[1].replace(/,/g, '') * (/bby/i.test(m[2] || '') ? -1 : 1)); } else $('#yearIn').reportValidity(); };
$('#yearIn').oninput = () => $('#yearIn').setCustomValidity('');
let resized = 0, upright = View.sheet(); addEventListener('resize', () => { if (upright !== View.sheet()) { upright = !upright; if (View.compact()) fold(false); if (!panel.hidden && ready) map.easeTo({ padding: pad(), duration: 300 }); } cancelAnimationFrame(resized); resized = requestAnimationFrame(drawStars); }); drawStars(); applyMode(); setYear(S.y);

/* ---------- for pages.js: war, region and species pages ---------- */
const battleNo = new Map(G.battles.map(b => [b.t, b.i]));
window.Atlas = { openPanel, block, esc, tag, source, picture, yearName, inMode, facLink, searchFor, showTerr, fit, addSearch, state: S, setYear: y => { play(false); setYear(y); }, pointOf: t => pointOf.get(t)?.i ?? -1, battleOf: t => battleNo.get(t) ?? -1 };
})();
