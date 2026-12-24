// Estimates who held each world in a given year and turns that into polygons for the 3D map.
// Plain script. Reads window.GALAXY (data.js) and window.FACTIONS / REPUBLIC_REACH (factions.js) on first use.
//
//   Territory.control(ent, year)  -> null | { id, why, contested }
//   Territory.shapes(year, c)     -> GeoJSON FeatureCollection, one MultiPolygon per power
//   Territory.timeline(ent)       -> [{ from, to, id, why }]
//   Territory.holds(ent, year)    -> null | power id; control() without the explanation
//   Territory.count(id, years, c) -> systems held in each of those years, without drawing any borders
//   Territory.warm(c, until)      -> true once everything for this continuity is ready; stops at performance.now() > until
// shapes() returns the very same object for years in which nothing changed hands, so callers can skip redrawing.
//
// How a holder is chosen. Every world gets a list of claims, each with a rank, a first and a last year:
//   rank 3  a listed local power (Hutts, Chiss...)
//   rank 2  a listed government, or whoever won a dated battle there
//   rank 1  a listed government the wiki qualifies ("briefly", "during occupation"...)
//   rank 0  minor powers: rebels, guilds, orders
// Highest rank wins, then the claim that STARTED LATEST. A battle therefore overrides everything that came before it,
// but a government that only comes into being afterwards (New Republic after an Imperial win) replaces the winner.
(function () {
  'use strict';
  var REACH = 1.2;            // how far, in grid squares, a world's influence extends
  var N = 16;                 // raster cells per grid square
  var X0 = -1.5, Y0 = -1.5, W = 29 * N, H = 27 * N, VW = W + 1; // padded so edge worlds keep round borders
  var S = null;               // state built on first use

  function yr(y) { return y < 0 ? -y + ' BBY' : y + (y ? ' ABY' : ' BBY'); }
  function windowAt(f, c, y) { return (f[c] || []).find(function (w) { return y >= w[0] && y <= w[1]; }); }
  function sysName(s) { return s.replace(/\/Legends$/, '').replace(/ system$/i, '').toLowerCase(); }

  // ---------- battles ----------
  var TAKES = /\b(?:battle|siege|invasion|conquest|occupation|liberation|subjugation|reconquest|recapture|takeover)\b/i;
  var HOLDS = /\b(?:occupation|conquest|subjugation)\b/i; // success is implied by the name
  // Loose wording, tried in order once the exact faction names have failed; the first power alive that year is used.
  var LOOSE = [
    [/\bseparatists?\b/i, ['cis']], [/\bmandalorians?\b/i, ['neocrusaders', 'mandalorians']], [/\bhutts?\b/i, ['hutts', 'huttempire']],
    [/\btionese\b/i, ['tion']], [/\bvong\b/i, ['vong']], [/\bsith\b/i, ['exarkun', 'revan', 'sith', 'oldsith', 'brotherhood', 'newsith', 'krayt']],
    [/\bimperials?\b|\bempire\b/i, ['empire', 'remnant', 'fel']], [/\brebels?\b/i, ['rebels']],
    [/\brepublic\b/i, ['republic', 'newrepublic']], [/\balliance\b/i, ['rebels', 'eternal', 'alliance']]
  ];
  function named(text, c, y) { // powers named in a phrase that existed that year, in order of mention
    var out = [];
    text.split(/\/|,|;|\band\b/).forEach(function (part) {
      part = part.trim(); if (!part) return;
      var f = S.F.find(function (f) { return f.re.test(part) && windowAt(f, c, y); });
      if (!f) LOOSE.some(function (l) {
        if (!l[0].test(part)) return false;
        var id = l[1].find(function (id) { return S.by[id] && windowAt(S.by[id], c, y); });
        f = S.by[id]; return true;
      });
      if (f && out.indexOf(f) < 0) out.push(f);
    });
    return out;
  }
  function winner(b, y) {
    var res = b.r || '', phrase = '', m;
    res.split(';').some(function (s) {
      if (/\bstalemate\b/i.test(s)) return true;
      if ((m = /^(.*?)\s*\bvictory\b/i.exec(s))) phrase = m[1];
      else if ((m = /\b(?:captured|recaptured|retaken|taken over|occupied|liberated|conquered|annexed) by (?:the )?(.+)$/i.exec(s))) phrase = m[1];
      else if ((m = /\bunder (?:the )?(.+?) (?:control|occupation|rule)\b/i.exec(s))) phrase = m[1];
      else if ((m = /\bsurrenders? to (?:the )?(.+)$/i.exec(s))) phrase = m[1];
      return !!phrase;
    });
    if (!phrase && !res && HOLDS.test(b.n)) phrase = b.s1 || '';
    if (!phrase) return null;
    var w = named(phrase, b.c, y);
    if (/\bjedi\b/i.test(phrase)) [b.s1, b.s2].forEach(function (s) { // the Jedi fight for the Republic when it is on their side
      if (/\bjedi\b/i.test(s || '')) w = w.concat(named(s, b.c, y).filter(function (f) { return f.id === 'republic'; }));
    });
    return w.find(function (f) { return !f.minor; }) || w[0] || null;
  }

  // ---------- claims ----------
  function build() {
    var G = window.GALAXY || {}, F = window.FACTIONS || [];
    S = { F: F, by: {}, no: {}, reach: window.REPUBLIC_REACH || [], claims: new Map(), events: new Map(), entries: new Map(), systems: {}, cache: new Map(), warm: { C: 0, L: 0 } };
    F.forEach(function (f, i) { S.by[f.id] = f; S.no[f.id] = i; });
    (G.battles || []).forEach(function (b) {
      if (!b.y || !b.at || !TAKES.test(b.n)) return;
      var from = b.y[0], to = b.y[1];
      if (to - from > Math.max(4, Math.abs(from) * 0.01)) return; // "some time in the war" is no use as a date
      var f = winner(b, from); if (!f) return;
      var w = windowAt(f, b.c, from), end = /\boccupation\b/i.test(b.n) && to > from ? to : w[1];
      var key = b.c + (/ system(?:\/Legends)?$/i.test(b.at) ? 's:' + sysName(b.at) : 't:' + b.at);
      if (!S.events.has(key)) S.events.set(key, []);
      S.events.get(key).push({ f: f, rank: f.minor ? 0 : 2, start: from, from: from, to: end, battle: 1, span: 0, why: f.name + ' came out on top here in ' + (to > from ? 'about ' : '') + yr(from) + ' (' + b.n + ').' });
    });
  }
  function dated(q, w) { // clip a window by a dated qualifier such as "From 8 ABY" or "25-29 ABY"
    var ys = [], re = /([\d,]+)(?:\s*[-\u2013\u2014]\s*([\d,]+))?\s*(BBY|ABY)/g, m;
    while ((m = re.exec(q))) [m[1], m[2]].forEach(function (n) { if (n) ys.push((m[3] === 'BBY' ? -1 : 1) * +n.replace(/,/g, '')); });
    if (!ys.length) return w;
    var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys), r = [w[0], w[1]];
    if (ys.length > 1) r = [Math.max(r[0], lo), Math.min(r[1], hi)];
    else if (/\b(?:until|pre|before)\b/i.test(q)) r[1] = Math.min(r[1], hi);
    else r[0] = Math.max(r[0], lo);
    return r;
  }
  function parseEntry(a, c) { // shared by every world with the same wording
    var k = c + a, hit = S.entries.get(k); if (hit) return hit;
    var q = (/\(([^)]*)\)/.exec(a) || [])[1] || ''; hit = [];
    if (!/\b(?:secret(?:ly)?|suspected|rumou?red|presence|memorial|historical|factually independent)\b/i.test(q)) S.F.forEach(function (f) {
      if (!f[c] || !f.re.test(a)) return;
      var weak = /\b(?:brief(?:ly)?|temporar(?:il)?y|occup\w*|vassal|protectorate|contested|indirectly|likely)\b/i.test(q);
      f[c].forEach(function (w) {
        var d = dated(q, w); if (d[0] > d[1]) return;
        hit.push({ f: f, from: d[0], to: d[1], rank: f.minor ? 0 : weak ? 1 : f.local ? 3 : 2, end: w[1], a: a });
      });
    });
    S.entries.set(k, hit); return hit;
  }
  function claimsOf(e) {
    if (!S) build();
    var got = S.claims.get(e.t); if (got) return got;
    var out = [], r = e.r >= 0 && e.r < S.reach.length ? S.reach[e.r] : S.reach[6]; // region unknown: assume the Outer Rim
    ((e.f && e.f.affiliation) || '').split(';').forEach(function (a) {
      a = a.trim(); if (a) parseEntry(a, e.c).forEach(function (p) {
        var from = p.from, late = false;
        if ((p.f.id === 'republic' || p.f.id === 'jedi') && r > from) { from = r; late = true; if (from > p.to) return; }
        out.push({ f: p.f, rank: p.rank, start: from, from: from, to: p.to, battle: 0, span: p.to - from,
          why: p.f.local && p.rank === 3 ? 'The wiki lists "' + p.a + '" here, and local powers keep their own worlds.'
            : 'The wiki lists "' + p.a + '" here, without dates. ' + (late ? 'The Republic is thought to have reached this region around ' + yr(from) + '.' : 'That power lasted from ' + yr(from) + ' to ' + yr(p.to) + '.') });
      });
    });
    var name = sysName(e.k === 'system' ? e.n : e.sy || '');
    out = out.concat(S.events.get(e.c + 't:' + e.t) || [], name && S.events.get(e.c + 's:' + name) || []);
    out.sort(function (a, b) { return b.rank - a.rank || b.start - a.start || b.battle - a.battle || a.span - b.span; });
    S.claims.set(e.t, out); return out;
  }
  function holder(cl, y) { for (var i = 0; i < cl.length; i++) if (y >= cl[i].from && y <= cl[i].to) return cl[i]; return null; }
  function control(e, y) {
    if (!e) return null;
    var cl = claimsOf(e), h = holder(cl, y); if (!h) return null;
    var both = 0;
    cl.forEach(function (k) { if (!k.battle && y >= k.from && y <= k.to) both |= k.f.id === 'republic' ? 1 : k.f.id === 'cis' ? 2 : 0; });
    return { id: h.f.id, why: h.why + (both === 3 ? ' Both the Republic and the Separatists are listed, so it was contested.' : ''), contested: both === 3 };
  }
  function holds(e, y) { var h = holder(claimsOf(e), y); return h ? h.f.id : null; }
  function timeline(e) {
    if (!e) return [];
    var cl = claimsOf(e), cuts = {}, out = [];
    cl.forEach(function (k) { cuts[k.from] = 1; cuts[k.to + 1] = 1; });
    cuts = Object.keys(cuts).map(Number).sort(function (a, b) { return a - b; });
    for (var i = 0; i + 1 < cuts.length; i++) {
      var h = holder(cl, cuts[i]), last = out[out.length - 1]; if (!h) continue;
      if (last && last.id === h.f.id && last.to === cuts[i] - 1) last.to = cuts[i + 1] - 1;
      else out.push({ from: cuts[i], to: cuts[i + 1] - 1, id: h.f.id, why: h.why });
    }
    return out;
  }

  // ---------- polygons ----------
  // One point per star system, led by its best documented world. Bodies the data puts well away from the rest of their
  // system get a point of their own, but share the system's number so that it is still counted once.
  function systems(c) {
    if (!S) build();
    if (S.systems[c]) return S.systems[c];
    var m = new Map(), list = [], count = 0;
    (window.GALAXY && window.GALAXY.ents || []).forEach(function (e) {
      if (e.c !== c || e.x == null || e.y == null) return;
      var key = sysName(e.k === 'system' ? e.n : e.sy || e.n) + '|' + (e.g || ''), near = m.get(key);
      if (!near) m.set(key, near = []);
      var g = near.find(function (g) { return Math.hypot(g.x - e.x, g.y - e.y) < 0.12; });
      if (!g) { g = { m: [], v: -1, x: 0, y: 0, n: near.length ? near[0].n : count++ }; near.push(g); list.push(g); }
      if (e.v > g.v) { g.v = e.v; g.x = e.x; g.y = e.y; }
      if (claimsOf(e).length) g.m.push(e);
    });
    list = list.filter(function (g) { return g.m.length; }); // worlds nobody ever claimed do not matter here
    list.forEach(function (g) { g.m = g.m.sort(function (a, b) { return b.v - a.v; }).map(claimsOf); });
    return (S.systems[c] = list);
  }

  function warm(c, until) {
    if (!S) build();
    var es = window.GALAXY && window.GALAXY.ents || [], i = S.warm[c];
    while (i < es.length) { if (es[i].c === c) claimsOf(es[i]); i++; if (!(i & 31) && performance.now() > until) break; }
    S.warm[c] = i; if (i < es.length) return false;
    if (!own) alloc(); systems(c); return true;
  }
  function leader(g, y) { for (var j = 0, h; j < g.m.length; j++) if ((h = holder(g.m[j], y))) return h; return null; }
  function count(id, years, c) {
    var list = systems(c === 'L' ? 'L' : 'C');
    list = list.map(function (g) { return { n: g.n, g: g, may: g.m.some(function (cl) { return cl.some(function (k) { return k.f.id === id; }); }) }; });
    var first = new Map(); // a system split over two points counts for whoever holds its first point
    list.forEach(function (x) { var a = first.get(x.n); a ? a.push(x) : first.set(x.n, [x]); });
    var groups = Array.from(first.values()).filter(function (a) { return a.some(function (x) { return x.may; }); });
    return years.map(function (y) {
      var n = 0; groups.forEach(function (a) { for (var i = 0, h; i < a.length; i++) if ((h = leader(a[i].g, y))) { if (h.f.id === id) n++; return; } });
      return n;
    });
  }

  var own, dist, comp, stack, vx, vy, tx, ty, vid, vlist, drop, used;
  function alloc() {
    own = new Uint8Array(W * H); dist = new Float32Array(W * H); comp = new Int32Array(W * H); stack = new Int32Array(W * H);
    var n = VW * (H + 1); vid = new Int32Array(n); vlist = new Int32Array(n); drop = new Uint8Array(n); used = new Uint8Array(n * 4);
    vx = new Float64Array(n); vy = new Float64Array(n); tx = new Float64Array(n); ty = new Float64Array(n);
  }
  var DX = [1, 0, -1, 0], DV = [1, VW, -1, -VW]; // directions: east, south, west, north

  function shapes(year, c) {
    c = c === 'L' ? 'L' : 'C';
    var list = systems(c), i, held = 0, who = new Array(list.length), sig = c;
    for (i = 0; i < list.length; i++) { who[i] = leader(list[i], year); sig += who[i] ? String.fromCharCode(48 + S.no[who[i].f.id]) : ' '; }
    var hit = S.cache.get(sig); if (hit) { S.cache.delete(sig); S.cache.set(sig, hit); return hit; } // same holders, same map
    if (!own) alloc();
    var j, x, y, k, v, d, R = REACH * N, R2 = R * R;

    // 1. Each cell belongs to the holder of the nearest held system in reach. Slot 0 = nobody.
    own.fill(0); dist.fill(R2);
    var slot = {}, facs = [null], worlds = [0], seen = new Set();
    for (i = 0; i < list.length; i++) {
      var g = list[i], h = who[i];
      if (!h) continue;
      var s = slot[h.f.id]; if (!s) { s = slot[h.f.id] = facs.length; facs.push(h.f); worlds.push(0); }
      if (!seen.has(g.n)) { seen.add(g.n); worlds[s]++; held++; }
      var cx = (g.x - X0) * N - 0.5, cy = (g.y - Y0) * N - 0.5;
      var y1 = Math.min(H - 2, Math.floor(cy + R)), x1 = Math.min(W - 2, Math.floor(cx + R)), xs = Math.max(1, Math.ceil(cx - R));
      for (y = Math.max(1, Math.ceil(cy - R)); y <= y1; y++) {
        var dy = (y - cy) * (y - cy);
        for (x = xs, k = y * W + x; x <= x1; x++, k++) { d = dy + (x - cx) * (x - cx); if (d < dist[k]) { dist[k] = d; own[k] = s; } }
      }
    }

    // 2. Label connected patches, so that holes can be matched to their outline without geometry tests.
    comp.fill(0); var patches = [null];
    for (i = 0; i < own.length; i++) if (own[i] && !comp[i]) {
      var id = patches.length, o = own[i], top = 0; patches.push({ s: o, outer: null, holes: [] }); comp[i] = id; stack[top++] = i;
      while (top) {
        k = stack[--top];
        if (own[k + 1] === o && !comp[k + 1]) { comp[k + 1] = id; stack[top++] = k + 1; }
        if (own[k - 1] === o && !comp[k - 1]) { comp[k - 1] = id; stack[top++] = k - 1; }
        if (own[k + W] === o && !comp[k + W]) { comp[k + W] = id; stack[top++] = k + W; }
        if (own[k - W] === o && !comp[k - W]) { comp[k - W] = id; stack[top++] = k - W; }
      }
    }

    // 3. Smooth the border network itself. Each border vertex exists once and every polygon touching it uses that one
    //    position, which is why neighbours cannot drift apart. Alternating shrink and grow steps (Taubin) round the
    //    staircase without eating small enclaves. vid = bit mask of the border edges leaving a vertex (E, S, W, N).
    var nv = 0;
    vid.fill(0);
    for (y = 1; y < H; y++) for (x = 1, k = y * W + 1; x < W; x++, k++) {
      var a = own[k - W - 1], b = own[k - W], p = own[k - 1], q = own[k]; // the four cells around this vertex
      if (a === b && p === q && a === p) continue;
      v = y * VW + x; vid[v] = (b !== q ? 1 : 0) | (p !== q ? 2 : 0) | (a !== p ? 4 : 0) | (a !== b ? 8 : 0);
      vlist[nv++] = v; vx[v] = x; vy[v] = y; drop[v] = 0;
    }
    for (var it = 0; it < 8; it++) {
      var f = it % 2 ? -0.53 : 0.5;
      for (i = 0; i < nv; i++) {
        v = vlist[i]; var mask = vid[v], n = 0, sx = 0, sy = 0;
        for (j = 0; j < 4; j++) if (mask >> j & 1) { sx += vx[v + DV[j]]; sy += vy[v + DV[j]]; n++; }
        if (n === 4) { tx[v] = vx[v]; ty[v] = vy[v]; } else { tx[v] = vx[v] + f * (sx / n - vx[v]); ty[v] = vy[v] + f * (sy / n - vy[v]); }
      }
      for (i = 0; i < nv; i++) { v = vlist[i]; vx[v] = tx[v]; vy[v] = ty[v]; }
    }
    // Thin out nearly straight stretches. The choice is made per vertex, so both sides of a border agree on it.
    for (i = 0; i < nv; i++) {
      v = vlist[i]; var u = [], mk = vid[v]; if ((v % VW + (v / VW | 0)) % 2) continue;
      for (j = 0; j < 4; j++) if (mk >> j & 1) u.push(v + DV[j]);
      if (u.length === 2 && Math.abs(vx[u[0]] + vx[u[1]] - 2 * vx[v]) + Math.abs(vy[u[0]] + vy[u[1]] - 2 * vy[v]) < 0.16) drop[v] = 1;
    }

    // 4. Walk the outlines with the owner's cell on the right-hand side in screen terms (clockwise as y points down).
    for (i = 0; i < nv; i++) { v = vlist[i] * 4; used[v] = used[v + 1] = used[v + 2] = used[v + 3] = 0; }
    var cellOf = function (v, dir) { // the cell on the right of the edge leaving v
      var vy0 = v / VW | 0, vx0 = v - vy0 * VW;
      return dir === 0 ? vy0 * W + vx0 : dir === 1 ? vy0 * W + vx0 - 1 : dir === 2 ? (vy0 - 1) * W + vx0 - 1 : (vy0 - 1) * W + vx0;
    };
    var finish = function (loop, patch) {
      var area = 0, pts = [], m = loop.length, t;
      for (t = 0; t < m; t++) { var A = loop[t], B = loop[(t + 1) % m]; area += (A % VW) * (B / VW | 0) - (B % VW) * (A / VW | 0); }
      for (t = 0; t < m; t++) if (!drop[loop[t]]) pts.push([Math.round(((vx[loop[t]] / N + X0) - 12) * 1e4) / 1e5, Math.round((11 - (vy[loop[t]] / N + Y0)) * 1e4) / 1e5]);
      if (pts.length < 3) return;
      pts.reverse(); pts.push(pts[0]); // reversed: outlines counter-clockwise, holes clockwise, as GeoJSON asks
      if (area > 0) patch.outer = pts; else patch.holes.push(pts);
    };
    for (i = 0; i < nv; i++) for (d = 0; d < 4; d++) {
      var v0 = vlist[i]; if (!(vid[v0] >> d & 1) || used[v0 * 4 + d]) continue;
      var cell = cellOf(v0, d), me = own[cell]; if (!me) continue;
      var path = [], at = new Map(), dir = d, patch = patches[comp[cell]]; v = v0;
      while (!used[v * 4 + dir]) {
        if (at.has(v)) { // the outline touches itself at a corner: split it into two clean loops
          var from = at.get(v), loop = path.splice(from); loop.forEach(function (z) { at.delete(z); }); finish(loop, patch);
        }
        at.set(v, path.length); path.push(v); used[v * 4 + dir] = 1; v += DV[dir];
        for (j = 1; j >= -1; j--) { // hug the same cell first, then go straight, then turn away
          var nd = (dir + j + 4) % 4;
          if (vid[v] >> nd & 1 && own[cellOf(v, nd)] === me) { dir = nd; break; }
        }
      }
      if (path.length) finish(path, patch);
    }

    var geo = facs.map(function () { return []; });
    patches.forEach(function (p) { if (p && p.outer) geo[p.s].push([p.outer].concat(p.holes)); });
    var out = { type: 'FeatureCollection', features: [] };
    for (i = 1; i < facs.length; i++) if (geo[i].length) out.features.push({
      type: 'Feature',
      // Height is measured against all systems that ever had a holder, so it is comparable from year to year.
      properties: { id: facs[i].id, name: facs[i].name, color: facs[i].color, worlds: worlds[i], share: Math.round(worlds[i] / held * 1000) / 1000, height: Math.round(1000 + 14000 * Math.sqrt(worlds[i] / list.length)) },
      geometry: { type: 'MultiPolygon', coordinates: geo[i] }
    });
    out.features.sort(function (a, b) { return b.properties.worlds - a.properties.worlds; });
    if (S.cache.size >= 40) S.cache.delete(S.cache.keys().next().value);
    S.cache.set(sig, out); return out;
  }

  window.Territory = { control: control, shapes: shapes, timeline: timeline, holds: holds, count: count, warm: warm };
})();
