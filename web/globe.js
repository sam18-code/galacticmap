/* Procedural planet globe, raw WebGL, no dependencies.
 *
 *   var g = Globe.create(canvas);          // null when WebGL is unavailable
 *   g.show({ name, kind, f });  g.stop();  g.destroy();
 *   Globe.describe(planet)                 // { type: 'desert', label: 'Desert world' }
 *
 * How it works: each look is a small noise shader that is baked ONCE into three cube maps
 * (colour, normals + glow, clouds), a few faces per frame. After that a frame costs only a handful
 * of texture reads, so it stays light on integrated graphics.
 */
(function () {
  'use strict';

  // ------------------------------------------------------------------ reading the wiki text

  var LABELS = {
    desert: 'Desert world', ice: 'Ice world', ocean: 'Ocean world', temperate: 'Temperate world',
    jungle: 'Jungle world', forest: 'Forest world', swamp: 'Swamp world', volcanic: 'Volcanic world',
    city: 'City world', gas: 'Gas giant', barren: 'Barren world', toxic: 'Toxic world',
    star: 'Star', asteroid: 'Asteroid', unknown: 'Surface unknown'
  };

  var PAST = /\b(histor\w*|former\w*|previous\w*|original\w*|once|before|prior|until|pre-\w+)\b/;
  var MINOR = /\b(polar|poles?|caps?|few|small|some|scattered|occasional\w*|isolated|rare|minor|pockets?|patches|artificial|underground|subterranean)\b/;
  var NEGATED = /\b(no|not|non|without|lack\w*|absent)\b/;

  // [pattern, { look: strength }]. The strong rules describe a whole landscape; when one matches,
  // the weaker words in the same phrase are ignored ("frozen plains" and "lava rivers" are not green).
  var STRONG = [
    [/\b(lava|magma|molten)\b/, { volcanic: 2 }],
    [/\bvolcan\w*\b/, { volcanic: 1.5 }],
    [/\b(ice|icy|iced|ice-\w+|frozen|glaci\w*|snow\w*|frost\w*|permafrost)\b/, { ice: 1.4 }],
    [/\b(tundras?|arctic|sub-?arctic)\b/, { ice: 1.1 }],
    [/\b(toxic|acid\w*|poison\w*|pollut\w*|contaminat\w*|corrosive|sulph?ur\w*|radioactive|irradiated|chemical)\b/, { toxic: 1.5 }],
    [/\b(swamp\w*|bogs?|marsh\w*|bayous?|wetlands?|mires?|quagmires?|mudflats?|mud)\b/, { swamp: 1.4 }],
    [/\b(deserts?|dunes?|sands?|sandy)\b/, { desert: 1.4 }],
    [/\b(ecumenopolis|cityscapes?|city-?(planet|world)|planet-?wide city)\b/, { city: 2 }]
  ];
  var WEAK = [
    [/\b(urban\w*)\b/, { city: 1.3 }],
    [/\b(cit(y|ies)|skyscrapers?|metropol\w*|industrial\w*|factor(y|ies))\b/, { city: 0.7 }],
    [/\b(rain ?forests?|jungles?)\b/, { jungle: 1.5 }],
    [/\b(fung\w*|mushrooms?)\b/, { jungle: 0.8 }],
    [/\b(forest\w*|wood(s|ed|lands?)|taiga)\b/, { forest: 1.4, temperate: 0.2 }],
    [/\b(aquatic|water ?world|underwater|submerged|ocean ?world)\b/, { ocean: 1.7 }],
    [/\b(oceans?|oceanic)\b/, { ocean: 1, temperate: 0.35 }],
    [/\b(islands?|archipelagos?|reefs?|atolls?)\b/, { ocean: 0.7 }],
    [/\bseas?\b/, { ocean: 0.5, temperate: 0.4 }],
    [/\b(badlands|mesas?|salt flats?|dust\w*|scrub\w*)\b/, { desert: 0.7 }],
    [/\b(wastelands?|wastes)\b/, { barren: 0.5, desert: 0.4 }],
    [/\b(barren|lifeless|airless|crater\w*|desolate)\b/, { barren: 1.3 }],
    [/\b(rock|rocks|rocky|stone|stony|obsidian|asteroid)\b/, { barren: 0.6 }],
    [/\b(mountain\w*|cliffs?|canyons?|caves?|caverns?|peaks?|chasms?|crags?|craggy|plateaus?)\b/, { barren: 0.22, temperate: 0.15 }],
    [/\bcrystal\w*\b/, { barren: 0.6 }],
    [/\b(grass\w*|meadows?|prairies?|farm\w*|agricultur\w*|gardens?|parks?|fertile|moors?)\b/, { temperate: 0.9 }],
    [/\b(plains?|hills?|hilly|fields?|valleys?|savannah?s?|steppes?|lakes?|rivers?|beach\w*|vegetation|landmass\w*)\b/, { temperate: 0.6 }]
  ];
  var CLIMATE = [
    [/\b(temperate|mild|controlled|moderate|pleasant)\b/, { temperate: 0.55 }],
    [/\b(arid|dry|parched)\b/, { desert: 0.9 }],
    [/\b(hot|torrid)\b/, { desert: 0.3 }],
    [/\b(searing|scorching)\b/, { desert: 0.4, volcanic: 0.4, barren: 0.2 }],
    [/\b(frigid|freezing|frozen|arctic|icy|ice|glacial|sub-?zero|polar)\b/, { ice: 1.5 }],
    [/\b(cold|snow\w*)\b/, { ice: 0.8 }],
    [/\b(tropical|sub-?tropical)\b/, { jungle: 0.8, ocean: 0.15 }],
    [/\bhumid\b/, { jungle: 0.35, swamp: 0.35 }],
    [/\b(murky|muggy|dank)\b/, { swamp: 0.6 }],
    [/\b(toxic|pollut\w*|acid\w*|poison\w*)\b/, { toxic: 1.5 }],
    [/\bvolcanic\b/, { volcanic: 1.4 }]
  ];

  function items(text) {
    var all = String(text || '').toLowerCase().replace(/[…]/g, '')
      .split(/(?:[;\n]|,(?!\d))(?![^(]*\))|\band\b(?![^(]*\))/) // not the comma in 10,465
      .map(function (s) { return s.trim(); }).filter(Boolean);
    // "Modern: barren; Historic: jungle; lakes": a heading covers everything up to the next heading
    var past = false, now = all.filter(function (s) {
      if (/^[^:(]*:/.test(s)) past = PAST.test(s.split(':')[0]);
      return !past && !PAST.test(s);
    });
    return now.length ? now : all; // a world known only from its past still gets that look
  }

  function percent(s) {
    var m = /(\d+(?:\.\d+)?)\s*%/.exec(s);
    return m ? Math.min(100, parseFloat(m[1])) : null;
  }

  function people(text) { // "4.8 billion: 84% Humans" -> 4.8e9
    var m = /(\d[\d,]*(?:\.\d+)?)\s*(thousand|million|billion|trillion|quadrillion)?(?!\s*%)/i.exec(items(text).join('; ').replace(/[\d.]+\s*%/g, ''));
    if (!m) return 0;
    var unit = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12, quadrillion: 1e15 };
    return parseFloat(m[1].replace(/,/g, '')) * (m[2] ? unit[m[2].toLowerCase()] : 1);
  }

  function add(score, gains, w) { for (var k in gains) score[k] = (score[k] || 0) + gains[k] * w; }

  function weigh(score, text, scale) {
    items(text).forEach(function (s, i) {
      if (NEGATED.test(s)) return;
      var pct = percent(s), w = scale * (pct !== null ? pct / 50 : i === 0 ? 2 : Math.max(0.35, 1.1 - 0.12 * i));
      if (MINOR.test(s)) w *= 0.12;
      var hit = false;
      STRONG.forEach(function (r) { if (r[0].test(s)) { hit = true; add(score, r[1], w); } });
      if (hit) return;
      WEAK.forEach(function (r) { if (r[0].test(s)) add(score, r[1], w); });
    });
  }

  // Films show these differently from what a literal reading of the terrain list gives.
  var KNOWN = { naboo: 'temperate' };

  function classify(planet) {
    planet = planet || {};
    if (KNOWN[String(planet.name).toLowerCase()] && planet.kind === 'planet') return KNOWN[planet.name.toLowerCase()];
    var f = planet.f || {}, kind = planet.kind, cls = items(f['class']).join('; ');
    var terrain = items(f.terrain).join('; ');

    if (/\b(gas(eous)? (giant|planet|dwarf|supergiant)|ice giant|jovian)\b/.test(cls) && !/orbit|moon of/.test(cls)) return 'gas';
    if (/\basteroids?\b|\bcomet\b|\bplanetoid\b/.test(cls) || kind === 'asteroid') return 'asteroid';
    if (kind === 'star') return 'star';
    if (/\b(star|sun|(red|blue|orange|white) (super)?giant|(white|red|brown|yellow) dwarf|pulsar)\b/.test(cls) && !/station|orbit/.test(cls)) return 'star';
    if (kind === 'system' && !terrain && !f.climate) return 'star';
    if (/\bgas(eous)?\b/.test(terrain) && !/\b(rock\w*|desert|forest|swamp|mountain)/.test(terrain)) return 'gas';

    var score = {}, pop = people(f.population);
    weigh(score, f['class'], 0.75);
    weigh(score, f.terrain, 1);
    items(f.climate).forEach(function (s, i) {
      if (NEGATED.test(s)) return;
      CLIMATE.forEach(function (r) { if (r[0].test(s)) add(score, r[1], (i ? 0.7 : 1) * (MINOR.test(s) && !/^polar$/.test(s) ? 0.3 : 1)); });
    });

    var water = items(f.water).join('; '), wet = percent(water);
    if (/\b(lava|magma)\b/.test(water)) add(score, { volcanic: 1 }, 1);
    if (/\b(ice|icy|frozen)\b/.test(water) && !/\bcaps?\b/.test(water)) add(score, { ice: 1.2 }, 1);
    else if (wet !== null && wet >= 85) add(score, { ocean: 3 }, 1);
    else if (wet !== null && wet >= 40) add(score, { ocean: wet > 70 ? 0.6 : 0, temperate: 0.6 }, 1);
    else if (/^(none|no\b|dry|arid)/.test(water) || (wet !== null && wet <= 5)) add(score, { desert: 0.25, barren: 0.25 }, 1);
    else if (/\b(oceans?|seas?|lakes?|rivers?)\b/.test(water)) add(score, { temperate: 0.45, ocean: 0.2 }, 1);

    var air = items(f.atmosphere).join('; ');
    if (/\b(toxic|poison\w*|corrosive|acid\w*|methane|chlorine|ammonia)\b/.test(air) && !/\b(non-?toxic|breathable)\b/.test(air)) add(score, { toxic: 1.3 }, 1);
    if (/^(none|no\b|airless|vacuum)/.test(air)) add(score, { barren: 1.3 }, 1);
    if (pop >= 1e11 && score.city) score.city += 1.5;

    var best = pick(score);
    // Landmarks are a last resort: "Dune Sea" says something, but only when nothing else does.
    if (!best && f.interest) { score = {}; weigh(score, f.interest, 0.5); best = pick(score); }
    return best || 'unknown';
  }
  function pick(score) {
    var best = null, top = 0.42;
    for (var k in score) if (score[k] > top) { top = score[k]; best = k; }
    return best;
  }

  function describe(planet) {
    var type = classify(planet), label = LABELS[type], kind = planet && planet.kind;
    if (type === 'star' && kind === 'system') label = 'Star system';
    else if (kind === 'moon' && / world$/.test(label)) label = label.replace('world', 'moon');
    return { type: type, label: label };
  }

  // ------------------------------------------------------------------ looks

  // Colours are c0..c4 as used by each surface shader below. Several palettes = picked by name.
  // cloud: cover 0..1, air: rim colour, bump: relief strength.
  var LOOKS = {
    desert: { sh: 'DESERT', bump: 0.16, cloud: 0.1, air: 'e8b88a', cc: 'f3e2c6', pal: [
      ['e6bd83', 'd39a5a', 'b87640', '7f4a29', 'f3dcb0'], ['d9845a', 'c06238', '9a4428', '5f2a1c', 'edb58c'], ['dcc9a0', 'c4a877', '9d8056', '66513a', 'f1e6c8']] },
    ice: { sh: 'ICE', bump: 0.13, cloud: 0.3, air: 'a9d4ff', cc: 'ffffff', pal: [
      ['f4f8fc', 'cfe0ee', '6f9fc4', '66727f', 'ffffff'], ['eaf6fa', 'b9dbe6', '4f97ae', '5a6a72', 'ffffff']] },
    ocean: { sh: 'LAND', sea: 0.79, bump: 0.12, cloud: 0.55, freq: 1.7, cap: 1.1, air: '7db8ff', cc: 'f2f6fa', pal: [
      ['0a2c55', '1b6690', '5f7d4a', '8b8a62', '7a7468'], ['08394f', '1f8492', '6d8a50', 'a59a6c', '837a6a']] },
    temperate: { sh: 'LAND', sea: 0.5, bump: 0.17, cloud: 0.42, freq: 1.45, cap: 0.9, air: '86bcff', cc: 'ffffff', pal: [
      ['0c2f60', '2a7295', '4c7a39', 'a59458', '796c58'], ['0f3a62', '2f8494', '5f8440', 'b09a62', '80705c'], ['143058', '35688f', '3d6b3a', '8f8a52', '6d675c']] },
    forest: { sh: 'LAND', sea: 0.36, bump: 0.2, cloud: 0.34, freq: 1.8, cap: 0.97, canopy: 1, air: '9accf0', cc: 'ffffff', pal: [
      ['123a55', '2d6a7c', '2d5c2c', '5b7a3c', '77694f'], ['15384a', '30666a', '25523a', '4f7447', '6d6a58']] },
    jungle: { sh: 'LAND', sea: 0.42, bump: 0.18, cloud: 0.42, freq: 1.9, cap: 1.3, canopy: 1, air: '9ee0c0', cc: 'f6fff8', pal: [
      ['0d4252', '2b8078', '1f6a22', '56912f', '5f6a38'], ['124a4a', '358a72', '2c7428', '7a9a34', '66683a']] },
    swamp: { sh: 'SWAMP', bump: 0.1, cloud: 0.48, freq: 2.4, air: 'a9bd8c', cc: 'bfc6a4', pal: [
      ['1b2a20', '3a4a30', '4e5c33', '73703f', '5d5238'], ['1d2b2a', '394c42', '46593c', '6a7348', '574f3c']] },
    volcanic: { sh: 'LAVA', bump: 0.22, cloud: 0.2, air: 'ff7038', cc: '40322e', glow: ['ff4a0c', 'ffd060'], day: 1, pal: [
      ['2b2523', '4a3b35', '1a1514', '6a4a3c', '8a4022'], ['25252a', '403c40', '161518', '5a4c4a', '7c3626']] },
    city: { sh: 'CITY', bump: 0.04, cloud: 0.26, air: 'c2b8d8', cc: 'eeeaf0', glow: ['ffb45c', 'fff0cc'], day: 0, pal: [
      ['6e6a68', '9a9086', 'c2b196', '4d4c52', '3c4654'], ['666b72', '8e959b', 'b9bcb8', '484c54', '384a58']] },
    gas: { sh: 'GAS', bump: 0, cloud: 0, air: 'ffd9b8', cc: 'ffffff', pal: [
      ['f3d9b8', 'dba37c', 'c07a5c', 'f8ead6', 'e8b090'], ['e6d5b0', 'c49a68', '96683f', 'f4ecd8', 'b5502f'],
      ['bcd8e8', '7fb0d0', '4c7eac', 'e4f1f6', 'f4fafc'], ['cfe0c4', '8fb59a', '5b8880', 'edf4dc', 'e0d49a'], ['d8c4dc', 'a387b4', '71598c', 'f0e4ee', 'efc6b4']] },
    barren: { sh: 'ROCK', bump: 0.55, cloud: 0, air: 'c4b8a8', cc: 'd8ccbc', pal: [
      ['8d8880', '6c6761', 'b2aca2', '4c4844', 'c8c2b8'], ['94806c', '725e4e', 'b8a48c', '4e4036', 'cbb8a0'], ['7e8288', '5e6268', 'a4a8ac', '42464c', 'bcc0c4']] },
    toxic: { sh: 'TOXIC', bump: 0.14, cloud: 0.4, freq: 1.8, air: 'c8e04a', cc: 'c9bf5e', glow: ['9adf30', 'e6ff7a'], day: 0.35, pal: [
      ['6e9a1e', 'a8c832', '6a5c2a', '8f7a34', '4a4226'], ['5a9440', '9ccc58', '5c5a38', '86804a', '40402c']] },
    star: { sh: 'STAR', bump: 0, cloud: 0, pal: [
      ['ffb03a', 'fff2c0', 'ff7a18'], ['ff7a3a', 'ffd49a', 'e03c10'], ['9cc4ff', 'ffffff', '5a8cff'], ['ffe9c8', 'ffffff', 'ffb870']] },
    asteroid: { sh: 'ASTEROID', bump: 1, cloud: 0, pal: [
      ['827a70', '5c554e', 'a89e90', '3c3834', 'b8ae9e'], ['7a7470', '56504e', '9c9692', '383434', 'aeaaa6'], ['8a7258', '62503e', 'ac9274', '40342a', 'bca488']] },
    unknown: { sh: 'UNKNOWN', bump: 0.06, cloud: 0, air: '6fc8e8', cc: 'ffffff', glow: ['4fc3e8', '9fe6ff'], day: 1, pal: [
      ['4d6272', '64798a', '3b4d5c', '7d91a0', '8ea2b0']] }
  };
  // Well-known worlds whose palette is worth pinning rather than leaving to the name's hash.
  var PINNED = { tatooine: 0, jakku: 2, geonosis: 1, bespin: 0, hoth: 0, kamino: 0, coruscant: 0, naboo: 0, endor: 0, dagobah: 0, mustafar: 0, kashyyyk: 0, scarif: 1, 'yavin prime': 1 };
  var STAR_COLOUR = [[/\bred\b/, 1], [/\bblue\b/, 2], [/\bwhite\b/, 3], [/\b(yellow|orange)\b/, 0]];

  function randomFrom(name) {
    var h = 2166136261, s = String(name || 'unnamed').toLowerCase();
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () { // mulberry32
      h = (h + 0x6D2B79F5) | 0;
      var t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function rgb(hex) { // to linear light
    return [0, 2, 4].map(function (i) { return Math.pow(parseInt(hex.substr(i, 2), 16) / 255, 2.2); });
  }

  function kilometres(text) {
    var m = /(\d[\d,]*(?:\.\d+)?)\s*(million)?\s*(km|kilomet|miles?|mi\b|m\b|met)?/i.exec(items(text).join('; '));
    if (!m) return 0;
    var v = parseFloat(m[1].replace(/,/g, '')) * (m[2] ? 1e6 : 1), u = (m[3] || 'km').toLowerCase();
    return u.indexOf('mi') === 0 ? v * 1.609 : u.charAt(0) === 'm' ? v / 1000 : v;
  }

  function airOf(type, f) {
    if (type === 'star' || type === 'asteroid') return 0;
    var a = items(f.atmosphere).join('; ');
    if (!a) return type === 'barren' ? 0 : type === 'unknown' ? 0.45 : 1;
    if (/^(none|no\b|airless|vacuum|negligible)/.test(a)) return type === 'gas' ? 1 : 0;
    if (/\b(thin|trace|tenuous)\b/.test(a)) return 0.45;
    if (/\btype iv\b/.test(a) && type === 'barren') return 0;
    return type === 'barren' ? 0.7 : 1;
  }

  function settings(planet) {
    var f = planet.f || {}, type = classify(planet), look = LOOKS[type], rnd = randomFrom(planet.name);
    var name = String(planet.name || '').toLowerCase(), cls = String(f['class'] || '').toLowerCase();
    var v = Math.floor(rnd() * look.pal.length);
    if (name in PINNED && PINNED[name] < look.pal.length) v = PINNED[name];
    if (type === 'star') STAR_COLOUR.some(function (r) { if (r[0].test(cls)) { v = r[1]; return true; } return false; });
    if (type === 'gas' && /ice giant/.test(cls)) v = 2;

    var air = airOf(type, f), cloud = look.cloud * Math.min(1, air * 1.2);
    var weather = String(f.climate || '').toLowerCase();
    if (cloud) {
      if (/\b(storm\w*|rain\w*|overcast|cloud\w*|fog\w*|mist\w*|murky|wet|humid)\b/.test(weather)) cloud += 0.1;
      if (/\b(arid|dry)\b/.test(weather)) cloud *= 0.7;
      cloud = clamp(cloud + (rnd() - 0.5) * 0.08, 0.02, 0.68);
    }
    var sea = look.sea || 0, wet = percent(items(f.water).join('; '));
    if (type === 'temperate' && wet !== null) sea = clamp(0.32 + wet / 100 * 0.36, 0.34, 0.68);
    if (sea) sea += (rnd() - 0.5) * 0.05;

    var km = kilometres(f.diameter), size;
    if (type === 'star') size = 0.55;
    else if (km) size = 0.58 + 0.28 * clamp((Math.log(km) / Math.LN10 - 3) / 2.1, 0, 1);
    else size = type === 'gas' ? 0.86 : type === 'asteroid' ? 0.74 : planet.kind === 'moon' ? 0.68 : 0.75;
    if (type === 'asteroid') size = Math.max(size, 0.7); // the lumpy shape fills less of its sphere

    var pop = people(f.population);
    return {
      type: type, look: look, colours: look.pal[v].concat(look.pal[v].slice(0, 5 - look.pal[v].length)).map(rgb),
      seed: [rnd() * 60 + 5, rnd() * 60 + 5, rnd() * 60 + 5], rand: [rnd(), rnd(), rnd(), rnd()],
      air: air, cloud: cloud, sea: sea, size: size,
      lights: pop > 1e6 ? clamp((Math.log(pop) / Math.LN10 - 6) / 5, 0.15, 1) : 0,
      tilt: (rnd() < 0.5 ? -1 : 1) * (0.1 + rnd() * 0.4), spin: rnd() * 6.283
    };
  }

  // ------------------------------------------------------------------ shaders

  var NOISE = [
    'precision highp float;',
    'vec3 hash3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}',
    'float g(vec3 i,vec3 f,vec3 o){return dot(hash3(i+o)*2.-1.,f-o);}',
    'float noise(vec3 p){vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);',
    ' return 1.25*mix(mix(mix(g(i,f,vec3(0,0,0)),g(i,f,vec3(1,0,0)),u.x),mix(g(i,f,vec3(0,1,0)),g(i,f,vec3(1,1,0)),u.x),u.y),',
    '  mix(mix(g(i,f,vec3(0,0,1)),g(i,f,vec3(1,0,1)),u.x),mix(g(i,f,vec3(0,1,1)),g(i,f,vec3(1,1,1)),u.x),u.y),u.z);}',
    'float fbm3(vec3 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*noise(p);p=p*2.03+7.1;a*=.5;}return s;}',
    'float fbm6(vec3 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*noise(p);p=p*2.03+7.1;a*=.52;}return s;}',
    ''
  ].join('\n');

  var VERT = 'attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}';

  var BAKE_HEAD = NOISE + [
    'varying vec2 v;uniform mat3 uFace;uniform int uPass;uniform vec3 uS;uniform vec4 uR;uniform vec3 uC[5];',
    'uniform float uSea,uFreq,uCap,uCanopy,uCloud,uLights;',
    'float ridge(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){float n=1.-abs(noise(p))*1.7;s+=a*n*n;p=p*2.1+3.7;a*=.5;}return s;}',
    // three smooth random values at once: much cheaper to compile than three separate noises
    'vec3 drift(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec2 o=vec2(0.,1.);',
    ' return mix(mix(mix(hash3(i),hash3(i+o.yxx),f.x),mix(hash3(i+o.xyx),hash3(i+o.yyx),f.x),f.y),mix(mix(hash3(i+o.xxy),hash3(i+o.yxy),f.x),mix(hash3(i+o.xyy),hash3(i+1.),f.x),f.y),f.z)-.5;}',
    'vec3 warp(vec3 q){return .8*drift(q+3.1)+.42*drift(q*2.03+9.7)+.2*drift(q*4.1+1.3);}',
    'vec3 ramp(float t){t=clamp(t,0.,1.)*3.;return t<1.?mix(uC[0],uC[1],t):t<2.?mix(uC[1],uC[2],t-1.):mix(uC[2],uC[3],t-2.);}',
    // nearest / second nearest cell and a random number for the cell
    'vec3 cells(vec3 p){vec3 i=floor(p),f=p-i;float a=9.,b=9.,id=0.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){',
    ' vec3 o=vec3(float(x),float(y),float(z)),h=hash3(i+o);float d=length(o+h-f);if(d<a){b=a;a=d;id=h.x;}else if(d<b)b=d;}return vec3(a,b,id);}',
    'float craters(vec3 p){vec3 i=floor(p),f=p-i;float s=0.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){',
    ' vec3 o=vec3(float(x),float(y),float(z)),h=hash3(i+o);float r=.18+.4*h.y*h.y,d=length(o+.2+.6*h-f)/r;',
    ' s+=r*(smoothstep(1.,.35,d)*-.7+.45*exp(-pow((d-1.)*5.,2.)));}return s;}',
    // spiral weather: turns the point around a few random centres
    'vec4 centre(int i){vec3 h=hash3(uS+float(i)*13.7);float y=(h.x-.5)*1.3,a=h.y*6.283,r=sqrt(1.-y*y);return vec4(r*cos(a),y,r*sin(a),.6+.8*h.z);}',
    'vec3 swirl(vec3 p,float size,float turn){for(int i=0;i<3;i++){vec4 e=centre(i);vec3 c=e.xyz;',
    ' float s=size*e.w,d=dot(p-c,p-c)/(s*s),t=turn*exp(-d)*sign(c.y);',
    ' p=p*cos(t)+cross(c,p)*sin(t)+c*dot(c,p)*(1.-cos(t));}return p;}',
    'float towns(vec3 p){if(uLights<=0.)return 0.;float w=smoothstep(.02,.42,fbm3(p*4.+uS+40.)+.3*uLights);return w*uLights*(smoothstep(.12,.5,noise(p*55.+uS))+.6*smoothstep(.2,.5,noise(p*110.-uS)));}',
    ''
  ].join('\n');

  // One function per look: p is a point on the unit sphere, h comes back as relief (0..2).
  var SURFACE = {
    LAND: [
      'vec3 surface(vec3 p,out float h,out float spec,out float glow){vec3 q=p*uFreq+uS;float lat=abs(p.y),n=fbm3(p*6.+uS);',
      ' h=.5+.95*fbm6(q+warp(q)*.8);h+=ridge(p*4.+uS)*.2*smoothstep(uSea-.02,uSea+.2,h)+uCanopy*.012*noise(p*42.+uS);',
      ' float ice=smoothstep(uCap-.03,uCap+.03,lat+n*.16);vec3 c;spec=0.;glow=0.;',
      ' if(h<uSea){c=mix(uC[0],uC[1],pow(smoothstep(uSea-.22,uSea,h),2.));spec=1.-ice;h=uSea;}',
      ' else{float t=(h-uSea)/(1.05-uSea),dry=smoothstep(-.1,.3,fbm3(p*2.7-uS)+.22*(1.-lat*1.8)*(1.-uCanopy)-.1);',
      '  c=mix(uC[2],uC[3],dry)*(1.+n*.7);c=mix(c,uC[3]*1.15,smoothstep(.03,0.,t)*.6);',
      '  c=mix(c,uC[4]*(1.+n*.5),smoothstep(.38,.7,t+n*.25));c=mix(c,vec3(.85),smoothstep(.72,.9,t+n*.2+lat*.12)*step(uCap,1.));',
      '  glow=towns(p)*(1.-ice)*smoothstep(.6,.3,t);}',
      ' return mix(c,vec3(.86,.91,.95),ice);}'],
    SWAMP: [
      'vec3 surface(vec3 p,out float h,out float spec,out float glow){vec3 q=p*uFreq+uS;h=.5+.55*fbm6(q+warp(q)*.9)+.42*fbm3(p*9.+uS);',
      ' float n=fbm3(p*7.-uS),w=smoothstep(.5,.44,h);',
      ' vec3 c=mix(uC[2],uC[3],smoothstep(.5,.75,h+n*.2));c=mix(c,uC[4],smoothstep(.05,.35,n));c*=1.+.5*noise(p*38.+uS);',
      ' c=mix(c,mix(uC[1],uC[0],smoothstep(.46,.3,h)),w);spec=w*.55;glow=(1.-w)*towns(p)*.6;h=max(h,.46);return c;}'],
    DESERT: [
      'vec3 surface(vec3 p,out float h,out float spec,out float glow){vec3 q=p*2.+uS,w=warp(q);float n=fbm6(p*3.2-uS),d=noise(p*vec3(9.,34.,9.)+uS+3.*w);',
      ' float can=smoothstep(.07,0.,abs(noise(q*1.3+w*.9)))*smoothstep(-.05,.2,noise(p*1.7-uS)*.6);',
      ' h=.5+.55*fbm6(q+w*.6)+.16*ridge(p*3.3+uS);spec=0.;',
      ' vec3 c=ramp(.36+(h-.55)*.9+n*.75);c=mix(c,uC[4],smoothstep(.12,.42,n-.35*(h-.5))*.75);c*=1.+.16*d;',
      ' h+=.02*d-.13*can;c=mix(c,uC[3],can*.65);c=mix(c,uC[4]*1.05,smoothstep(.9,1.,abs(p.y)+n*.1)*.6);glow=towns(p)*.7;return c;}'],
    ICE: [
      'vec3 surface(vec3 p,out float h,out float spec,out float glow){vec3 q=p*1.9+uS,w=warp(q);float n=fbm6(p*2.4-uS);',
      ' float cr=max(smoothstep(.045,0.,abs(noise(q*1.2+w*.8))),.7*smoothstep(.06,0.,abs(noise(q*3.1+w*1.4))));',
      ' h=.5+.5*fbm6(q+w*.5)+.24*ridge(p*4.2+uS);',
      ' vec3 c=mix(uC[0],uC[1],smoothstep(-.12,.3,n));c=mix(c,uC[2],smoothstep(.5,.3,h)*.5);c=mix(c,uC[2],cr*.75);',
      ' c=mix(c,uC[3],smoothstep(.86,1.02,h+n*.25)*.7);c=mix(c,uC[4],smoothstep(.7,.95,abs(p.y))*.6);spec=.18+.3*cr;glow=towns(p)*.6;h-=.1*cr;return c;}'],
    LAVA: [
      'vec3 surface(vec3 p,out float h,out float spec,out float glow){vec3 q=p*2.1+uS,w=warp(q);float n=fbm3(p*8.+uS),b=.5+.7*fbm6(q+w*.7);',
      ' float cr=max(smoothstep(.05,0.,abs(noise(q*1.5+w))),.75*smoothstep(.07,0.,abs(noise(q*4.+w*1.6))))*smoothstep(-.15,.12,noise(p*1.6-uS)*.6);',
      ' h=b+.22*ridge(p*4.+uS);',
      ' float sea=smoothstep(.36,.29,b);glow=clamp(max(sea*(.55+.9*max(0.,n+.25)),cr*.95)+.16*smoothstep(.45,.33,b),0.,1.);',
      ' vec3 c=mix(uC[0],uC[1],smoothstep(.4,.85,h+n*.3));c=mix(c,uC[2],smoothstep(0.,.3,n));c=mix(c,uC[3],smoothstep(.85,1.05,h));',
      ' spec=.12;h-=.08*cr;return mix(c,uC[4],glow*.6);}'],
    CITY: [
      'vec3 surface(vec3 p,out float h,out float spec,out float glow){vec3 a=cells(p*2.3+uS),b=cells(p*15.+uS);float n=fbm6(p*3.+uS),k=noise(p*60.+uS);',
      ' float hub=smoothstep(.55,.3,a.x),rings=smoothstep(.2,.9,cos(a.x*75.))*hub,road=smoothstep(.04,0.,a.y-a.x),street=smoothstep(.09,0.,b.y-b.x);',
      ' float dense=smoothstep(-.25,.25,n+.35*hub);h=.5+.4*b.z+.25*k;',
      ' vec3 c=mix(uC[0],uC[1],b.z);c=mix(c,uC[3],smoothstep(.05,.4,n)*.75);c=mix(c,uC[4],smoothstep(.08,.35,-n)*.65);c*=.85+.35*k+.2*b.z;',
      ' c=mix(c,uC[2],max(rings*.6,road*.6));c=mix(c,uC[3],street*.35);',
      ' float speck=smoothstep(.05,.5,noise(p*75.+uS))+.6*smoothstep(.1,.5,noise(p*130.-uS));',
      ' glow=clamp(rings*.7+road*.8+(street*.35+speck*.75)*(.06+.94*dense)+.05*dense,0.,1.);spec=.15;return c;}'],
    GAS: [
      'vec3 surface(vec3 p,out float h,out float spec,out float glow){vec3 o=p;p=swirl(p,.17,3.6);',
      ' float t=fbm3(vec3(p.x*2.2,p.y*7.,p.z*2.2)+uS)*.12;float y=p.y+t;',
      ' float f=fbm6(vec3(p.x*3.,y*21.,p.z*3.)+uS+warp(p*vec3(3.,8.,3.)+uS)*.9);',
      ' float b=noise(vec3(y*(5.+3.*uR.x),uS.x,uS.y)),b2=noise(vec3(y*17.,uS.y,uS.z));',
      ' vec3 c=ramp(.45+b*1.15+b2*.38+f*.45);c=mix(c,uC[3],smoothstep(.12,.42,f+b2*.3)*.45);',
      ' for(int i=0;i<3;i++){vec4 e=centre(i);',
      '  vec3 d=(o-e.xyz)*vec3(1.,1.9,1.);float r=length(d)/(.17*e.w);c=mix(c,uC[4]*(1.+f*.5),smoothstep(.85,.35,r)*.75);c*=1.-.22*exp(-pow(abs(r-.95)*6.,2.));}',
      ' c*=mix(1.,.72,smoothstep(.65,1.,abs(p.y)));h=0.;spec=0.;glow=0.;return c;}'],
    ROCK: [
      'vec3 surface(vec3 p,out float h,out float spec,out float glow){float n=fbm6(p*1.8-uS),m=fbm3(p*9.+uS);h=.5+.13*fbm6(p*2.2+uS);',
      ' float a=.2,s=2.1;for(int i=0;i<3;i++){h+=a*craters(p*s+uS);a*=.5;s*=2.3;}',
      ' vec3 c=mix(uC[0],uC[1],smoothstep(-.12,.2,n));c=mix(c,uC[3],smoothstep(.16,.38,n)*.7);c=mix(c,uC[2],smoothstep(.02,.35,m-n)*.6);',
      ' c*=1.+(h-.5)*1.6;c=mix(c,uC[4],smoothstep(.56,.66,h)*.4);spec=0.;glow=towns(p)*.5;return c;}'],
    TOXIC: [
      'vec3 surface(vec3 p,out float h,out float spec,out float glow){vec3 q=p*uFreq+uS;h=.5+.85*fbm6(q+warp(q))+.1*ridge(p*4.+uS);float n=fbm3(p*7.+uS),w=smoothstep(.5,.46,h);',
      ' vec3 c=mix(uC[2],uC[3],smoothstep(-.1,.3,n));c=mix(c,uC[4],smoothstep(.7,.95,h));c=mix(c,mix(uC[1],uC[0],smoothstep(.46,.3,h)),w);',
      ' spec=w*.7;glow=w*(.35+.5*smoothstep(.4,.5,h));h=max(h,.47);return c;}'],
    STAR: [
      'vec3 surface(vec3 p,out float h,out float spec,out float glow){vec3 q=p*5.+uS;float n=fbm6(q+warp(q)*1.2),c=cells(p*13.+uS+n).x;',
      ' float spot=smoothstep(.2,.36,fbm3(p*2.2-uS));h=0.;spec=0.;glow=0.;return vec3(clamp(.5+n*.9-c*.25,0.,1.),spot,0.);}'],
    ASTEROID: [ // h is the radius here
      'vec3 surface(vec3 p,out float h,out float spec,out float glow){vec3 q=p*(vec3(.75,1.1,.85)+.35*uR.xyz);h=.74+.42*fbm3(q*1.25+uS)+.1*fbm3(p*3.4+uS)+.006*noise(p*20.+uS);',
      ' float a=.13,s=1.7;for(int i=0;i<2;i++){h+=a*craters(p*s+uS);a*=.42;s*=2.5;}h=clamp(h,.42,1.);float n=fbm6(p*2.6-uS),m=noise(p*30.+uS);',
      ' vec3 c=mix(uC[0],uC[1],smoothstep(-.15,.2,n));c=mix(c,uC[2],smoothstep(.1,.4,-n)*.6);c=mix(c,uC[3],smoothstep(.15,.4,n)*.6);spec=0.;glow=0.;return c*(1.+m*.35);}'],
    UNKNOWN: [ // deliberately plain: a survey grid over a vague grey world
      'vec3 surface(vec3 p,out float h,out float spec,out float glow){vec3 q=p*1.6+uS;h=.5+.6*fbm6(q+warp(q)*.5);float n=fbm3(p*3.-uS);',
      ' vec3 c=mix(uC[2],uC[0],smoothstep(.35,.5,h));c=mix(c,uC[1],smoothstep(.5,.7,h+n*.2));',
      ' float lat=asin(clamp(p.y,-1.,1.)),lon=atan(p.z,p.x),r=length(p.xz);',
      ' float a=abs(fract(lat*3.8197+.5)-.5)/3.8197,b=abs(fract(lon*1.90986+.5)-.5)/1.90986*r;',
      ' spec=0.;glow=max(smoothstep(.011,.003,a),smoothstep(.011,.003,b)*step(.13,r))*.45;return c;}']
  };

  // Pass 0 writes colour, pass 1 writes relief (16 bits in rg) and glow for the normal pass to read.
  var BAKE_MAIN = [
    'void main(){float h,spec,glow;vec3 c=surface(normalize(uFace*vec3(v,1.)),h,spec,glow);',
    ' if(uPass==0)gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),spec);',
    ' else{float k=floor(clamp(h*.5,0.,1.)*65535.+.5),a=floor(k/256.);gl_FragColor=vec4(a/255.,(k-a*256.)/255.,glow,1.);}}'
  ].join('\n');

  var CLOUD_MAIN = [
    'void main(){vec3 p=swirl(normalize(uFace*vec3(v,1.)),.27,2.1),q=p*vec3(1.7,2.5,1.7)+uS.zxy;',
    ' float n=.5+fbm6(q+warp(q)*1.15)*1.05;gl_FragColor=vec4(vec3(smoothstep(.98-uCloud,1.36-uCloud,n)*.96),1.);}'
  ].join('\n');

  // Reads the relief of one cube face (with a one-texel border) and turns it into normals.
  var NORMAL = [
    'precision highp float;varying vec2 v;uniform mat3 uFace;uniform sampler2D uH;uniform float uBump,uLumpy;',
    'vec3 at(vec2 o){vec2 s=v+o*2./512.;vec4 t=texture2D(uH,(s*512./514.)*.5+.5);float h=(t.r*65280.+t.g*255.)/65535.*2.;return normalize(uFace*vec3(s,1.))*mix(1.+uBump*h,h,uLumpy);}',
    'void main(){vec3 p=normalize(uFace*vec3(v,1.)),n=cross(at(vec2(1,0))-at(vec2(-1,0)),at(vec2(0,1))-at(vec2(0,-1)));n=normalize(n);n*=sign(dot(n,p));',
    ' vec4 t=texture2D(uH,(v*512./514.)*.5+.5);gl_FragColor=vec4(n*.5+.5,mix(t.b,(t.r*65280.+t.g*255.)/65535.*2.,uLumpy));}'
  ].join('\n');

  // Per-frame shaders. q = position in units of the globe's radius; uRot takes view space to globe space.
  var VIEW_HEAD = [
    'precision highp float;varying vec2 v;uniform samplerCube uA,uB,uD;uniform vec2 uHalf;uniform float uPx,uEdge,uFade,uT,uAir,uDay,uCloud,uGlow;',
    'uniform mat3 uRot,uRotC;uniform vec3 uAirC,uCloudC,uG0,uG1,uC[5];',
    'const vec3 L=vec3(-.6155,.4431,.6518);',
    'vec3 tone(vec3 c){c=c*(1.+c*.12)/(1.+c*.35);return pow(clamp(c*1.12,0.,1.),vec3(1./2.2));}',
    'float edge(float r){return smoothstep(uEdge,1.+(uEdge-1.)*.35,r);}', ''
  ].join('\n');

  var VIEW = {
    PLANET: [
      'void main(){vec2 q=v*uHalf;float r=length(q);vec3 n=vec3(q,sqrt(max(0.,1.-r*r)));if(r>1.)n=vec3(q/r,0.);',
      ' vec3 d=uRot*n;vec4 A=textureCube(uA,d),B=textureCube(uB,d);vec3 alb=pow(A.rgb,vec3(2.2)),N=normalize(mix((B.rgb*2.-1.)*uRot,n,.04+.96*pow(1.-n.z,5.)));', // plain sphere at the very edge, where texels smear
      ' float geo=dot(n,L),dif=max(0.,dot(N,L))*smoothstep(-.1,.18,geo),lit=max(0.,geo*.92+.08);',
      ' float cover=0.,shade=0.;if(uCloud>0.){vec3 e=uRotC*n;cover=textureCube(uD,e).r;shade=textureCube(uD,uRotC*normalize(n+L*.035)).r;}',
      ' vec3 warm=mix(vec3(1.),vec3(1.25,.8,.55),uAir*.7*smoothstep(.35,0.,geo));',
      ' vec3 c=alb*(dif*1.65*(1.-.55*shade)*warm+vec3(.016,.02,.028));',
      ' vec3 H=normalize(L+vec3(0.,0.,1.));c+=A.a*warm*pow(max(0.,dot(N,H)),55.)*.55*step(0.,geo)*(1.-shade);',
      ' float night=smoothstep(.12,-.14,geo);vec3 g=mix(uG0,uG1,B.a*B.a)*B.a;c+=g*uGlow*mix(night,1.,uDay)*mix(1.,1.35,night);',
      ' c=mix(c,uCloudC*(lit*1.4*warm*(.72+.28*(1.-shade*cover))+.012),cover);',
      ' float sun=smoothstep(-.28,.45,geo),rim=pow(1.-n.z,2.6);',
      ' c=mix(c,uAirC*sun*1.15,rim*.62*uAir);c+=uAirC*uAir*sun*.045;',
      ' float in_=clamp((1.-r)*uPx+.5,0.,1.),halo=0.;',
      ' if(r>1.){float x=r-1.;halo=uAir*(.62*exp(-x*26.)+.16*exp(-x*8.))*smoothstep(-.35,.5,geo)*edge(r);}',
      ' vec3 body=tone(c),air=pow(uAirC,vec3(1./2.2));gl_FragColor=vec4(body*in_+air*halo*(1.-in_),in_+halo*(1.-in_))*uFade;}'],
    STAR: [
      'void main(){vec2 q=v*uHalf;float r=length(q);vec3 n=vec3(q,sqrt(max(0.,1.-r*r)));vec3 d=uRot*n;',
      ' vec2 a=textureCube(uA,d).rg,b=textureCube(uA,uRotC*n).rg;float w=.5+.5*sin(uT*.35),s=pow(mix(a.r,b.r,w),2.2)*1.7;',
      ' vec3 c=mix(uC[2],uC[0],smoothstep(.08,.42,s));c=mix(c,uC[1],smoothstep(.35,.85,s));c*=1.-.45*a.g;',
      ' c=mix(c*1.5,uC[0]*1.25,pow(1.-n.z,1.6)*.75);c+=uC[1]*.3*n.z;',
      ' vec2 u=q/max(r,.001);float f=fbm3(vec3(u*2.4,uT*.07-r*.9))*.8+noise(vec3(u*7.,uT*.13-r*2.))*.3;',
      ' float x=max(0.,r-1.),glow=(.95*exp(-x*13.)+.5*exp(-x*3.6)*(1.+1.5*f)+.35*max(0.,f)*exp(-x*2.6))*edge(r);glow=clamp(glow,0.,1.);',
      ' float in_=clamp((1.-r)*uPx+.5,0.,1.);vec3 cor=pow(mix(uC[2],uC[0],exp(-x*5.)),vec3(1./2.2));',
      ' gl_FragColor=vec4(mix(cor*glow,pow(clamp(c,0.,1.),vec3(1./2.2)),in_),mix(glow,1.,in_))*uFade;}'],
    ASTEROID: [
      'float gap(vec3 p){return length(p)-textureCube(uB,uRot*p).a;}',
      'void main(){vec2 q=v*uHalf;vec3 p=vec3(q,1.);float m=9.;',
      ' for(int i=0;i<40;i++){float d=gap(p);m=min(m,d);p.z-=max(d,0.)*.62*step(-1.,p.z);}',
      ' float a=clamp(1.-(m-.006)*uPx,0.,1.);vec3 d=uRot*p;vec3 alb=pow(textureCube(uA,d).rgb,vec3(2.2)),N=normalize((textureCube(uB,d).rgb*2.-1.)*uRot);',
      ' float sh=1.;vec3 s=p+N*.02;for(int i=0;i<12;i++){s+=L*.045;sh=min(sh,.5+gap(s)*22.);}sh=clamp(sh,0.,1.);',
      ' vec3 c=alb*(max(0.,dot(N,L))*2.4*sh+vec3(.022,.026,.034));gl_FragColor=vec4(tone(c)*a,a)*uFade;}']
  };

  // column vectors that turn (s, t, 1) into a direction, for the six cube faces in GL order
  var FACES = [
    [0, 0, -1, 0, -1, 0, 1, 0, 0], [0, 0, 1, 0, -1, 0, -1, 0, 0], [1, 0, 0, 0, 0, 1, 0, 1, 0],
    [1, 0, 0, 0, 0, -1, 0, -1, 0], [1, 0, 0, 0, -1, 0, 0, 0, 1], [-1, 0, 0, 0, -1, 0, 0, 0, -1]
  ];

  // ------------------------------------------------------------------ renderer

  // view -> globe matrix (column-major) for a globe spun about its axis, tilted sideways, then pitched toward us
  function rotation(spin, tilt, pitch) {
    var a = Math.cos(spin), b = Math.sin(spin), c = Math.cos(tilt), d = Math.sin(tilt), e = Math.cos(pitch), f = Math.sin(pitch);
    // globe -> view = Rx(pitch) Rz(tilt) Ry(spin); its rows are the columns of the inverse
    return new Float32Array([
      c * a, -d, c * b,
      e * d * a + f * b, e * c, e * d * b - f * a,
      f * d * a - e * b, f * c, f * d * b + e * a]);
  }

  function create(canvas, bakeSize) { // bakeSize: texture size per cube face; small for map markers
    var Q = bakeSize || 512, sized_ = function (src) { return Q === 512 ? src : src.replace(/512\./g, Q + '.').replace(/514\./g, (Q + 2) + '.'); };
    var gl = null, opts = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false };
    try { gl = canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts); } catch (e) { /* unavailable */ }
    if (!gl || gl.isContextLost()) return null;

    var parallel, programs, textures, relief, fbo, quad;
    var cur = null, planetNow = null, jobs = [], ready = false, baked = false;
    var running = false, dead = false, onScreen = true, raf = 0, last = 0, born = 0, dirty = true, clock = 0;
    var spin = 0, pitch = 0, drift = 0, push = 0, drag = null, sized = false;
    var motion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

    function build(frag) {
      var p = gl.createProgram();
      [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]].forEach(function (s) {
        var sh = gl.createShader(s[0]); gl.shaderSource(sh, s[1]); gl.compileShader(sh); gl.attachShader(p, sh); gl.deleteShader(sh);
      });
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
      return { p: p, u: null };
    }
    function program(key, source) { return programs[key] || (programs[key] = build(source())); }
    function compiled(o) { return !!o.u || !parallel || gl.getProgramParameter(o.p, parallel.COMPLETION_STATUS_KHR); }
    function use(o) {
      if (!o.u) {
        if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) {
          if (gl.isContextLost()) return null;
          var why = (gl.getAttachedShaders(o.p) || []).map(function (s) { return gl.getShaderInfoLog(s); }).join('\n') + gl.getProgramInfoLog(o.p);
          throw new Error('Globe shader failed: ' + why);
        }
        o.u = {};
        for (var i = 0, n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); i < n; i++) {
          var name = gl.getActiveUniform(o.p, i).name.replace('[0]', '');
          o.u[name] = gl.getUniformLocation(o.p, name);
        }
      }
      gl.useProgram(o.p); return o.u;
    }

    function init() {
      programs = {}; parallel = gl.getExtension('KHR_parallel_shader_compile');
      quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      fbo = gl.createFramebuffer();
      textures = [Q, Q, Q / 2].map(function (size, unit) {
        var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
        for (var i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        return { t: t, size: size };
      });
      relief = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, relief);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, Q + 2, Q + 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x, gl.NEAREST); });
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x, gl.CLAMP_TO_EDGE); });
    }

    function bakeProgram() {
      var sh = cur.look.sh;
      return program('bake' + sh, function () { return BAKE_HEAD + SURFACE[sh].join('\n') + '\n' + BAKE_MAIN; });
    }
    function cloudProgram() { return program('clouds', function () { return BAKE_HEAD + CLOUD_MAIN; }); }
    function normalProgram() { return program('normals', function () { return sized_(NORMAL); }); }
    function viewKind() { return cur.type === 'star' ? 'STAR' : cur.type === 'asteroid' ? 'ASTEROID' : 'PLANET'; }
    function viewProgram() {
      var k = viewKind();
      return program('view' + k, function () { return (k === 'STAR' ? NOISE : '') + VIEW_HEAD + VIEW[k].join('\n'); });
    }

    function begin(planet) {
      planetNow = planet; cur = settings(planet); jobs = []; ready = baked = false; dirty = true;
      for (var i = 0; i < 6; i++) {
        jobs.push(['colour', i]);
        if (cur.type !== 'star') jobs.push(['normal', i]);
        if (cur.cloud) jobs.push(['cloud', i]);
      }      spin = cur.spin; pitch = 0.12; drift = 0; push = 0;
      programsNeeded(); // start compiling now, all at once
    }

    function programsNeeded() {
      return [viewProgram(), bakeProgram()].concat(cur.type === 'star' ? [] : normalProgram(), cur.cloud ? cloudProgram() : []);
    }

    function paint(prog, texture, size, face, values) {
      var u = use(prog), k = size === Q + 2 ? (Q + 2) / Q : 1, F = FACES[face]; if (!u) return;
      if (texture === relief) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, texture, 0);
      gl.viewport(0, 0, size, size);
      gl.uniformMatrix3fv(u.uFace, false, F.map(function (x, i) { return i < 6 ? x * k : x; })); // k widens the view by the border
      if (u.uS) gl.uniform3fv(u.uS, cur.seed);
      if (u.uR) gl.uniform4fv(u.uR, cur.rand);
      if (u.uC) gl.uniform3fv(u.uC, [].concat.apply([], cur.colours));
      if (u.uH) gl.uniform1i(u.uH, 3);
      if (u.uPass) gl.uniform1i(u.uPass, texture === relief ? 1 : 0);
      for (var n in values) if (u[n]) gl.uniform1f(u[n], values[n]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function bake(count) {
      var k = cur.look, v = { uSea: cur.sea, uFreq: k.freq || 1, uCap: k.cap || 0.9, uCanopy: k.canopy || 0, uCloud: cur.cloud, uLights: cur.lights, uBump: k.bump, uLumpy: cur.type === 'asteroid' ? 1 : 0 };
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      while (count-- && jobs.length) {
        var j = jobs.shift(), i = j[1];
        if (j[0] === 'colour') paint(bakeProgram(), textures[0].t, Q, i, v);
        else if (j[0] === 'cloud') paint(cloudProgram(), textures[2].t, Q / 2, i, v);
        else { paint(bakeProgram(), relief, Q + 2, i, v); paint(normalProgram(), textures[1].t, Q, i, v); }
      }
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (gl.isContextLost()) return;
      if (!jobs.length) {
        textures.forEach(function (x, i) {
          gl.activeTexture(gl.TEXTURE0 + i); gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
          // the asteroid shader steps through its height map, where automatic mip choice would tear
          gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, i === 1 && cur.type === 'asteroid' ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
        });
        baked = true;
      }
    }

    function fit() {
      var w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return false;
      var k = Math.min(2, window.devicePixelRatio || 1), W = Math.round(w * k), H = Math.round(h * k);
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W; canvas.height = H; dirty = true;
        // no CSS size on the canvas: pin it, or setting the pixel size would make it grow
        if (canvas.clientWidth !== w) canvas.style.width = w + 'px';
        if (canvas.clientHeight !== h) canvas.style.height = h + 'px';
      }
      return true;
    }

    function clear() { gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }

    function draw(fade) {
      var u = use(viewProgram()); if (!u) return;
      var W = canvas.width, H = canvas.height, R = Math.min(W, H) / 2 * cur.size, k = cur.look;
      gl.viewport(0, 0, W, H);
      function set(name, value) { if (u[name]) gl.uniform1f(u[name], value); }
      function vec(name, hex) { if (u[name]) gl.uniform3fv(u[name], rgb(hex)); }
      ['uA', 'uB', 'uD'].forEach(function (s, i) { if (u[s]) gl.uniform1i(u[s], i); });
      gl.uniform2f(u.uHalf, W / 2 / R, H / 2 / R);
      set('uPx', R); set('uEdge', 1 / cur.size); set('uFade', fade); set('uT', clock);
      set('uAir', cur.air); set('uDay', k.day || 0); set('uCloud', cur.cloud);
      set('uGlow', cur.type === 'volcanic' ? 2.6 : cur.type === 'city' ? 1.9 : cur.type === 'toxic' ? 0.5 : cur.type === 'unknown' ? 0.75 : 1.5);
      vec('uAirC', k.air || 'ffffff'); vec('uCloudC', k.cc || 'ffffff');
      vec('uG0', (k.glow || ['ffb45c'])[0]); vec('uG1', (k.glow || [0, 'fff0cc'])[1]);
      if (u.uC) gl.uniform3fv(u.uC, [].concat.apply([], cur.colours));
      gl.uniformMatrix3fv(u.uRot, false, rotation(spin, cur.tilt, pitch));
      if (u.uRotC) gl.uniformMatrix3fv(u.uRotC, false, rotation(spin + (cur.type === 'star' ? 0.7 : 0) + drift, cur.tilt, pitch));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function active() { return running && !dead && cur && onScreen && !document.hidden && !gl.isContextLost(); }
    function wake() { if (!raf && active()) { last = 0; raf = requestAnimationFrame(frame); } }

    function frame(now) {
      raf = 0; if (!active()) return;
      try { step(now); } catch (e) { running = false; if (window.console) console.error(e); return; }
      // with reduced motion nothing moves by itself, so stop asking for frames once drawn
      if (!motion.matches || !ready || dirty || drag) raf = requestAnimationFrame(frame);
    }

    function step(now) {
      if (!ready) {
        if (!fit()) return;
        if (!sized) { clear(); sized = true; }
        if (!baked) { if (programsNeeded().every(compiled)) bake(2); return; }
        ready = true; born = now; last = now; dirty = true;
      }
      // a slow spin does not need 60 fps; dragging gets every frame
      if (!dirty && !drag && Math.abs(push) < 0.2 && now - born > 500 && last && now - last < 30) return;
      var dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
      if (!fit()) return;
      if (!motion.matches) {
        clock = (clock + dt) % 3600;
        if (!drag) { spin += ((cur.type === 'gas' ? 0.14 : 0.09) + push) * dt; push *= Math.exp(-dt * 2.2); if (Math.abs(push) < 0.005) push = 0; }
        drift -= (cur.type === 'star' ? 0.03 : 0.012) * dt;
      }
      dirty = false;
      draw(motion.matches ? 1 : clamp((now - born) / 400, 0, 1));
    }

    // ---- input and page events
    function down(e) {
      if (e.button || !cur) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }; push = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* synthetic event */ }
      canvas.style.cursor = 'grabbing'; wake();
    }
    function move(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var R = Math.max(20, Math.min(canvas.clientWidth, canvas.clientHeight) / 2 * cur.size);
      var dx = (e.clientX - drag.x) / R, dy = (e.clientY - drag.y) / R, dt = Math.max(0.004, (e.timeStamp - drag.t) / 1000);
      spin += dx; pitch = clamp(pitch + dy, -1.45, 1.45);
      push = clamp(push * 0.6 + dx / dt * 0.4, -5, 5);
      drag.x = e.clientX; drag.y = e.clientY; drag.t = e.timeStamp; dirty = true; wake();
    }
    function up(e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (motion.matches || e.type !== 'pointerup' || e.timeStamp - drag.t > 80) push = 0;
      drag = null; canvas.style.cursor = 'grab'; wake();
    }
    function redraw() { dirty = true; wake(); }
    function lost(e) { e.preventDefault(); }
    function restored() { if (dead) return; init(); sized = false; if (planetNow) begin(planetNow); wake(); }

    var hooks = [
      [canvas, 'pointerdown', down], [canvas, 'pointermove', move], [canvas, 'pointerup', up], [canvas, 'pointercancel', up], [canvas, 'lostpointercapture', up],
      [canvas, 'webglcontextlost', lost], [canvas, 'webglcontextrestored', restored],
      [document, 'visibilitychange', redraw], [window, 'resize', redraw]
    ];
    if (motion.addEventListener) hooks.push([motion, 'change', redraw]);

    try {
      init();
      cur = settings({}); // check now that this GPU accepts the shaders, so callers get null rather than a blank box
      use(viewProgram()); cur = null;
    } catch (e) { return null; }

    hooks.forEach(function (h) { h[0].addEventListener(h[1], h[2]); });
    var sizeWatch = window.ResizeObserver ? new ResizeObserver(redraw) : null; if (sizeWatch) sizeWatch.observe(canvas);
    var viewWatch = window.IntersectionObserver ? new IntersectionObserver(function (es) { onScreen = es[es.length - 1].isIntersecting; redraw(); }) : null;
    if (viewWatch) viewWatch.observe(canvas);
    var before = { cursor: canvas.style.cursor, touch: canvas.style.touchAction };
    canvas.style.cursor = 'grab'; canvas.style.touchAction = 'pan-y'; // the panel can still be scrolled by touch

    return {
      // Draws one still at the canvas's current pixel size; copy it out in the same task.
      // Returns false while that look's shaders are still compiling: try again later.
      snapshot: function (planet) {
        if (dead || gl.isContextLost()) return false;
        begin(planet); if (!programsNeeded().every(compiled)) return false;
        bake(99); cur.size = 0.94; draw(1); return true;
      },
      // True once everything snapshot() needs for this planet is compiled. Starts nothing itself.
      ready: function (planet) {
        var s = settings(planet), k = s.type === 'star' ? 'STAR' : s.type === 'asteroid' ? 'ASTEROID' : 'PLANET';
        return ['view' + k, 'bake' + s.look.sh].concat(s.type === 'star' ? [] : 'normals', s.cloud ? 'clouds' : []).every(function (n) { return programs[n] && compiled(programs[n]); });
      },
      show: function (planet) {
        if (dead) return;
        planet = planet || {};
        var same = planetNow && planetNow.name === planet.name && planetNow.kind === planet.kind && planetNow.f === planet.f;
        running = true;
        if (!same && !gl.isContextLost()) { sized = false; drag = null; clear(); begin(planet); } else planetNow = planet;
        redraw();
      },
      stop: function () { running = false; drag = null; push = 0; if (raf) cancelAnimationFrame(raf); raf = 0; },
      destroy: function () {
        if (dead) return;
        this.stop(); dead = true;
        hooks.forEach(function (h) { h[0].removeEventListener(h[1], h[2]); });
        if (sizeWatch) sizeWatch.disconnect(); if (viewWatch) viewWatch.disconnect();
        canvas.style.cursor = before.cursor; canvas.style.touchAction = before.touch;
        for (var k in programs) gl.deleteProgram(programs[k].p);
        textures.forEach(function (t) { gl.deleteTexture(t.t); });
        gl.deleteTexture(relief); gl.deleteFramebuffer(fbo); gl.deleteBuffer(quad); clear();
      }
    };
  }

  window.Globe = { create: create, describe: describe };
})();
