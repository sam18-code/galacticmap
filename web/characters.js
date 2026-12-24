/* Character pages and journeys. Uses window.Atlas and window.atlasMap (app.js); texts come from people.js, loaded when needed. */
(() => {
'use strict';
const A = window.Atlas, G = window.GALAXY, map = window.atlasMap; if (!A || !map) return;
const { esc, block, yearName } = A, $ = s => document.querySelector(s), byTitle = new Map(G.ents.map(e => [e.t, e]));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, LL = e => [(e.x - 12) * .1, -(e.y - 11) * .1];
const pad = View.pad;
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), base = t => t.replace(/\/Legends$/, '');

/* ---------- data ---------- */
let people, by, visits, loading = null;
function load() {
  return loading ||= new Promise((done, fail) => {
    const s = document.createElement('script'); s.src = 'people.js'; s.onerror = () => { loading = null; s.remove(); fail(new Error('people.js did not load')); };
    s.onload = () => {
      people = window.PEOPLE; by = new Map(people.map((p, i) => [p.t, i])); visits = new Map();
      people.forEach((p, i) => { for (const t of new Set(p.j.map(s => s[0]))) (visits.get(t) || visits.set(t, []).get(t)).push(i); }); done();
    };
    document.head.append(s);
  });
}
const other = p => { const c = p.c === 'C' ? 'L' : 'C', b = base(p.t); return people.findIndex(o => o.c === c && (base(o.t) === b || o.n === p.n)); };

/* ---------- pages ---------- */
let who = null, stops = [], at = -1, timer = 0;
const place = t => { const i = A.pointOf(t), n = esc(byTitle.get(t)?.n || base(t)); return i >= 0 ? `<button class="ref" data-point="${i}">${n}</button>` : n; };
const mapped = s => byTitle.get(s[0])?.x != null;
function show(i) {
  const p = people[i]; halt(); who = i; at = -1; stops = p.j.map((s, k) => k).filter(k => mapped(p.j[k])); const o = other(p), f = p.f, tab = (c, n) => `<button data-person="${n}" aria-pressed="${p.c === c}"><i class="mk ${c.toLowerCase()}"></i>${c === 'C' ? 'Canon' : 'Legends'}</button>`;
  const rows = [['Born', 'birth'], ['Died', 'death'], ['Kind', 'class'], ['Made by', 'manufacturer'], ['Height', 'height'], ['Mass', 'mass'], ['Hair', 'hair'], ['Eyes', 'eyes'], ['Skin', 'skin'], ['Cybernetics', 'cyber'], ['Served', 'affiliation'], ['Taught by', 'masters'], ['Taught', 'apprentices']].filter(([, k]) => f[k]).map(([n, k]) => `<dt>${n}</dt><dd>${esc(f[k])}</dd>`).join('');
  const home = f.homeworld?.split('; ')[0], homeT = home && [home + (p.c === 'L' ? '/Legends' : ''), home].find(t => byTitle.has(t)), kind = f.species?.split('; ')[0];
  A.openPanel(`<h2>${esc(p.n)}</h2><div class="sub">Character</div>${o >= 0 ? `<div class="tabs">${tab('C', p.c === 'C' ? i : o)}${tab('L', p.c === 'L' ? i : o)}</div>` : `<p>${A.tag(p.c)}</p>`}
    ${p.d.map(t => `<p>${esc(t)}</p>`).join('')}${A.picture(p.img, p.n)}
    <h3>At a glance</h3><dl>${kind ? `<dt>Species</dt><dd><button class="ref" data-species="${esc(kind.replace(/\s*\([^)]*\)/g, ''))}" data-cont="${p.c}">${esc(kind)}</button></dd>` : ''}${home ? `<dt>Homeworld</dt><dd>${homeT ? place(homeT) : esc(home)}</dd>` : ''}${rows}</dl>
    ${block('Journey', stops.length ? `<p>${stops.length} stops, in the order the story tells them.</p>
      <p class="tripBar"><button data-walk="go">Follow the journey</button> <button data-walk="back" aria-label="Previous stop">−</button> <button data-walk="next" aria-label="Next stop">+</button> <button data-walk="fit">Show all of it</button></p>
      <ol id="walk">${p.j.map((s, k) => { const n = stops.indexOf(k), b = s[4] ? A.battleOf(s[4]) : -1; return `<li${n >= 0 ? ` data-stop="${n}"` : ''}>${n >= 0 ? `<button class="num" data-walkto="${n}" aria-label="Go to stop ${n + 1}">${n + 1}</button>` : '<span class="num">·</span>'}<div>${place(s[0])}${s[1] != null ? ` <span class="note">${yearName(s[1])}</span>` : ''}<p>${esc(s[2])}</p>${b >= 0 ? `<button class="ref note" data-battle="${b}">${esc(G.battles[b].n)}</button>` : ''}</div></li>`; }).join('')}</ol>
      ${p.more ? `<p class="note">${p.more} later stops are left out here.</p>` : ''}<p class="note">Found automatically in the wiki biography, so a stop may be missing, or may be a place that was only talked about. Years are the latest one mentioned at that point in the story.</p>` : '')}
    <h3>Full biography</h3><div id="archive"><button data-archive="${esc(p.t)}">Open the full article</button></div>${A.source(p.t)}`, 'person');
  draw();
}
function list() {
  const names = c => people.map((p, i) => [p, i]).filter(([p]) => p.c === c).sort((a, b) => a[0].n.localeCompare(b[0].n)).map(([p, i]) => `<li><button class="ref" data-person="${i}">${esc(p.n)}</button></li>`).join('');
  A.openPanel(`<h2>Characters</h2><p>${people.length ? 'Pick someone to read about them and follow their path across the galaxy.' : 'No characters yet: their articles are still being downloaded. Refresh the map once that is done.'}</p>${['C', 'L'].filter(A.inMode).map(c => block(c === 'C' ? 'Canon' : 'Legends', `<ul class="names">${names(c)}</ul>`)).join('')}`, 'people');
}
const need = f => load().then(f).catch(e => { console.warn(e.message); });

/* ---------- the path on the map ---------- */
const fc = f => ({ type: 'FeatureCollection', features: f });
function layers() {
  if (map.getSource('walk')) return; const above = map.getLayer('pts') ? 'pts' : undefined, font = map.getLayer('names') && map.getLayoutProperty('names', 'text-font');
  map.addSource('walk', { type: 'geojson', data: fc([]) }); map.addSource('walkAt', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'walk-line', type: 'line', source: 'walk', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-join': 'round' }, paint: { 'line-color': '#ff8bd0', 'line-width': 2, 'line-opacity': .75, 'line-dasharray': [3, 1.5] } }, above);
  map.addLayer({ id: 'walk-now', type: 'circle', source: 'walkAt', paint: { 'circle-radius': 22, 'circle-color': '#ff8bd0', 'circle-opacity': .22, 'circle-stroke-color': '#ff8bd0', 'circle-stroke-width': 2 } }, above);
  map.addLayer({ id: 'walk-num', type: 'symbol', source: 'walk', filter: ['==', ['geometry-type'], 'Point'], layout: { 'text-field': ['get', 'n'], ...(font ? { 'text-font': font } : {}), 'text-size': 13, 'text-offset': [0, -1.7], 'text-allow-overlap': false }, paint: { 'text-color': '#ffc2e6', 'text-halo-color': '#05070d', 'text-halo-width': 2 } });
}
function draw() {
  layers(); const p = people?.[who], pts = who == null ? [] : stops.map(k => byTitle.get(p.j[k][0])), n = new Map();
  pts.forEach((e, i) => n.set(e, [...(n.get(e) || []), i + 1]));
  map.getSource('walk').setData(fc([...(pts.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts.map(LL) } }] : []), ...[...n].map(([e, k]) => ({ type: 'Feature', properties: { n: k.length > 4 ? k.slice(0, 4).join(', ') + '…' : k.join(', ') }, geometry: { type: 'Point', coordinates: LL(e) } }))])); map.getSource('walkAt').setData(fc([]));
}
function go(n) {
  if (who == null || !stops[n]?.toString()) return; at = n; const s = people[who].j[stops[n]], e = byTitle.get(s[0]), row = $(`#walk [data-stop="${n}"]`);
  document.querySelectorAll('#walk .on').forEach(x => x.classList.remove('on')); row?.classList.add('on'); const box = $('#panel'); if (row && box) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - 90;
  if (s[1] != null && s[1] !== A.state.y) { A.showTerr(people[who].c); A.setYear(s[1]); }
  map.getSource('walkAt').setData({ type: 'Point', coordinates: LL(e) }); map.flyTo({ center: LL(e), zoom: 9.4, padding: pad(), duration: calm() ? 0 : 1900 });
}
function halt() { if (!timer) return; clearTimeout(timer); timer = 0; const b = $('[data-walk=go]'); if (b) b.textContent = 'Follow the journey'; }
function follow() {
  if (timer) return halt(); const b = $('[data-walk=go]'); if (b) b.textContent = 'Pause'; let n = at >= stops.length - 1 ? -1 : at;
  const next = () => { if (++n >= stops.length) return halt(); go(n); timer = setTimeout(next, 3000 + Math.min(4000, people[who].j[stops[n]][2].length * 18)); }; timer = 1; next();
}
function fit() { halt(); A.fit(stops.map(k => { const e = byTitle.get(people[who].j[k][0]); return [e.x, e.y]; })); }
for (const ev of ['mousedown', 'wheel', 'touchstart']) map.getCanvas().addEventListener(ev, halt, { passive: true });

/* ---------- links, search and planet pages ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest?.('button'); if (!b) return; const d = b.dataset;
  if (d.person) need(() => show(+d.person)); else if ('people' in d) need(list); else if (d.walkto) { halt(); go(+d.walkto); }
  else if (d.walk === 'go') follow(); else if (d.walk === 'next' || d.walk === 'back') { halt(); go(Math.min(stops.length - 1, Math.max(0, at + (d.walk === 'next' ? 1 : -1)))); } else if (d.walk === 'fit') fit();
});
function onPlanet() {
  if (!visits) return; const list = visits.get(A.state.sel); if (!list || $('#panel .came')) return; const h = $('#panel #archive')?.previousElementSibling; if (!h) return;
  h.insertAdjacentHTML('beforebegin', `<div class="came"><h3>Characters who came here</h3><p>${list.slice(0, 40).map(i => `<button class="ref" data-person="${i}">${esc(people[i].n)}</button>`).join(', ')}</p></div>`);
}
document.addEventListener('atlas', e => {
  const d = e.detail; if (d.type === 'panel') { if (d.kind !== 'person') halt(); if (who != null && ['war', 'faction', 'planner', 'region', 'people'].includes(d.kind)) { who = null; stops = []; draw(); } if (d.kind === 'place') onPlanet(); }
  else if (d.type === 'close') { halt(); if (who != null) { who = null; stops = []; draw(); } } else if (d.type === 'ready') search();
});
// The wiki files people under their full names; these are the ones they are better known by.
const ALSO = {
  'Anakin Skywalker': 'Darth Vader|Vader|Lord Vader|Ani', 'Ben Solo': 'Kylo Ren', 'Darth Sidious': 'Palpatine|Emperor Palpatine|The Emperor|Emperor|Chancellor Palpatine|Sheev Palpatine|Senator Palpatine', 'Palpatine': 'Darth Sidious|Emperor Palpatine|The Emperor|Emperor|Chancellor Palpatine',
  'Leia Skywalker Organa Solo': 'Princess Leia|Leia Organa|General Organa|Leia', 'Leia Organa Solo': 'Princess Leia|Leia Organa|Leia', 'Rex': 'Captain Rex|CT-7567|Commander Rex', 'Cody': 'Commander Cody|CC-2224', 'Din Grogu': 'Grogu|Baby Yoda|The Child', 'Dooku': 'Count Dooku|Darth Tyranus', 'Grievous': 'General Grievous',
  'Gial Ackbar': 'Admiral Ackbar', "Mitth'raw'nuruodo": 'Thrawn|Grand Admiral Thrawn|Admiral Thrawn', 'Jabba Desilijic Tiure': 'Jabba the Hutt|Jabba', 'Obi-Wan Kenobi': 'Ben Kenobi|Obi Wan Kenobi|Old Ben', 'Bail Prestor Organa': 'Bail Organa|Senator Organa', 'Wilhuff Tarkin': 'Grand Moff Tarkin|Governor Tarkin', 'Phasma': 'Captain Phasma', 'Armitage Hux': 'General Hux',
  'Galen Marek': 'Starkiller', 'Din Djarin': 'The Mandalorian|Mandalorian|Mando', 'Mara Jade Skywalker': 'Mara Jade', 'Orson Callan Krennic': 'Director Krennic|Orson Krennic', 'Snoke': 'Supreme Leader Snoke', 'Chelli Lona Aphra': 'Doctor Aphra|Dr Aphra', 'C1-10P': 'Chopper', 'Garazeb Orrelios': 'Zeb Orrelios|Zeb', 'Revan': 'Darth Revan', 'Meetra Surik': 'Jedi Exile|The Exile',
  'Firmus Piett': 'Admiral Piett|Captain Piett', 'Cassian Jeron Andor': 'Cassian Andor|Captain Andor', 'Rey Skywalker': 'Rey|Rey Palpatine', 'Gideon': 'Moff Gideon', 'Reva Sevander': 'Third Sister|Reva', 'Second Sister': 'Trilla Suduri|Trilla', 'Tenebrae': 'Vitiate|Valkorion|Sith Emperor|Darth Vitiate', 'Amilyn Holdo': 'Admiral Holdo|Vice Admiral Holdo', 'Kreia': 'Darth Traya',
  'Padmé Amidala Naberrie': 'Padmé Amidala|Queen Amidala|Senator Amidala', 'Padmé Amidala': 'Queen Amidala|Senator Amidala', "Bossk'wassak'Cradossk": 'Bossk', 'Maximilian Veers': 'General Veers', 'Galen Walton Erso': 'Galen Erso', 'Beru Whitesun Lars': 'Aunt Beru|Beru Lars', 'Owen Lars': 'Uncle Owen', 'Carasynthia Dune': 'Cara Dune', 'Verosha Aniseya': 'Osha Aniseya|Osha', 'Mae-ho Aniseya': 'Mae Aniseya|Mae',
  'The Stranger': 'Qimir', 'Darth Malak': 'Malak|Alek', 'Darth Caedus': 'Jacen Solo', 'Jaina Solo Fel': 'Jaina Solo', 'Allana Djo Solo': 'Allana Solo', 'Darth Krayt': "A'Sharad Hett", 'Alpha (Advanced Recon Commando)': 'Alpha-17|ARC-17', 'Boss (clone commando)': 'RC-1138|RC-38', 'Isolder': 'Prince Isolder', 'IG-88B': 'IG-88', 'Wicket Wystri Warrick': 'Wicket', 'Landonis Balthazar Calrissian': 'Lando Calrissian|Lando', 'Shmi Skywalker Lars': 'Shmi Skywalker'
};
let queued = false;
function search() {
  if (queued) return; queued = true; const idle = window.requestIdleCallback || (f => setTimeout(f, 200));
  let going = false; const run = () => { if (going) return; going = true; load().then(() => { A.addSearch(people.map((p, i) => ({ n: p.n, c: p.c, v: p.v, a: ALSO[base(p.t)]?.split('|'), h: [plain(base(p.t)), p.f.species, p.f.homeworld].filter(Boolean).join(' ; '), label: ['Character', p.f.species?.split('; ')[0]].filter(Boolean).join(', '), open: () => show(i) }))); if (A.state.sel && !$('#panel').hidden) onPlanet(); }).catch(e => { console.warn(e.message); A.addSearch([]); }); };
  setTimeout(() => idle(run), 3500); $('#q').addEventListener('focus', run, { once: true }); // sooner if someone starts a search
}
if (!$('#loading')) search();
$('#about')?.insertAdjacentHTML('beforebegin', '<button class="link" data-people>Characters and journeys</button><br>');
document.head.insertAdjacentHTML('beforeend', `<style>#walk{list-style:none;margin:10px 0 0;padding:0}#walk li{display:flex;gap:10px;padding:8px 6px;border-left:2px solid transparent}#walk li.on{border-color:#ff8bd0;background:rgba(255,139,208,.1)}#walk p{margin:2px 0;font-size:14px}#walk .num{flex:none;width:32px;height:26px;padding:0;text-align:center;color:#ffc2e6}.names{columns:2;margin:0;padding:0;list-style:none}.names li{break-inside:avoid;padding:2px 0}.tripBar{display:flex;gap:8px;flex-wrap:wrap}</style>`);
window.Characters = { show: n => need(() => { const i = people.findIndex(p => p.n === n || p.t === n); if (i >= 0) show(i); }), list: () => need(list) };
})();
