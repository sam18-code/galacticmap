/* Galactic Atlas: animation layer. Loads just before app.js and only listens; the app works without it.
   Four gestures, each with one meaning:
     starlines  travel        the opening and long flights
     blade      a beam of light that switches on: panels, slider, continuity, hover
     reticle    target locked: a selected place; a holotable plane for 3D territories
     impact     a hit         battles appearing, buttons pressed
   Motion is on by default, even if the system asks for less (the owner's choice); the Animations box in
   Map layers turns it off. Nothing here moves the camera or takes a click away from a control. */
(() => {
'use strict';
const $ = s => document.querySelector(s), root = document.documentElement, body = document.body;
const store = (area, k, v) => { try { return v === undefined ? window[area].getItem(k) : window[area].setItem(k, v); } catch { return null; } };

/* ---------- motion preference ---------- */
const REDUCE = /prefers-reduced-motion:\s*reduce/, realMedia = window.matchMedia.bind(window), osCalm = realMedia('(prefers-reduced-motion: reduce)');
const choice = store('localStorage', 'atlas-motion') || 'on'; // 'on' unless switched off here, whatever the system asks for
if (choice) window.matchMedia = q => REDUCE.test(q) // so the camera and the globes follow the same choice
  ? { matches: choice === 'off', media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false } : realMedia(q);
const wantsMotion = () => choice ? choice === 'on' : !osCalm.matches;
let live = wantsMotion() && !!Element.prototype.animate;
const mark = () => { root.classList.toggle('fx-on', live); root.classList.toggle('fx-off', !live); };
mark();
osCalm.addEventListener?.('change', () => { live = wantsMotion() && !!Element.prototype.animate; mark(); if (!live) calmDown(); });
{
  const label = document.createElement('label'), box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: live });
  label.append(box, ' Animations'); $('#layerBody').insertBefore(label, $('#key'));
  box.addEventListener('change', e => { // the app reads this setting once, at load
    e.stopPropagation(); store('localStorage', 'atlas-motion', box.checked ? 'on' : 'off'); store('sessionStorage', 'atlas-seen', box.checked ? '' : '1');
    setTimeout(() => location.reload(), 300); // after the app has saved the view in the address
  });
}

/* ---------- small helpers ---------- */
const make = (cls, html = '', parent = body) => { const n = document.createElement('div'); n.className = cls; n.setAttribute('aria-hidden', 'true'); n.innerHTML = html; parent.append(n); return n; };
const OUT = 'cubic-bezier(.16,.84,.3,1)', INOUT = 'cubic-bezier(.7,0,.2,1)';
const running = new WeakMap(); // one animation per element and slot: a new one replaces the old, so nothing piles up
const move = (el, frames, opt, slot = 'a') => {
  const m = running.get(el) || {}; m[slot]?.cancel(); const a = m[slot] = el.animate(frames, { fill: 'backwards', ...opt }); running.set(el, m); return a;
};
const map = () => window.atlasMap;
const featuresOf = id => { try { return map()?.getSource(id)?.serialize().data.features || []; } catch { return []; } };
const small = () => innerWidth <= 900;
const COLOR = { C: '#62c8ff', L: '#ffb347', B: '#8df0a8', battle: '#ff5a4d', holo: '#7fd4ff', lock: '#ffe81f' };

/* ---------- starlines, for the opening and for jumps ----------
   Self-contained on purpose: the opening runs a copy of this function in a worker, where it keeps moving
   while the map is being built and the page itself is busy. view() gives { w, h, dpr }. */
function starlines(cv, view) {
  const N = 620, STRETCH = 380, EXIT = 280, TAIL = 320;
  let gl = null, lines, tunnel, buf, quad, raf = 0, t0 = 0, last = 0, travel = 0, hold = 1150, state = 'off', focus = [.5, .5], quality = 1, slow = [], onClear = null, dead = false, taken = false;
  const NOISE = 128;
  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, 'a'); gl.bindAttribLocation(p, 1, 'c'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader');
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); }
    return { p, u };
  }
  function init() {
    if (gl || dead) return !dead;
    try {
      gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
      if (!gl) { dead = true; return false; } taken = true; // from here on the built-in 2D effect can no longer use this canvas
      lines = program(`precision highp float; attribute vec4 a; attribute vec2 c; uniform vec2 size, focus; uniform float travel, len, px; varying vec2 v; varying float near, tint;
        void main() {
          float z = fract(a.z - travel) + .04, far = z + len, R = length(size) * .5; vec2 d = vec2(cos(a.x), sin(a.x));
          float head = R * a.y / z, tail = R * a.y / far, w = px * (.7 + a.w * 1.1) * (1. + .10 / z);
          head = max(head, tail + w); vec2 p = focus + d * mix(tail, head, c.x) + vec2(-d.y, d.x) * c.y * w * (.35 + .65 * c.x);
          v = c; tint = a.w; near = smoothstep(1.04, .55, z); gl_Position = vec4(p / size * 2. - 1., 0., 1.);
        }`, `precision highp float; varying vec2 v; varying float near, tint; uniform float alpha, len;
        void main() {
          float core = 1. - abs(v.y), along = mix(1., v.x * v.x, clamp(len * 6., 0., 1.)); core *= core;
          vec3 col = mix(mix(vec3(.30, .58, 1.), vec3(1., .86, .7), step(.9, tint) * (1. - clamp(len * 4., 0., 1.))), vec3(1.), core * along);
          float k = core * along * near * alpha; gl_FragColor = vec4(col * k, k * .7);
        }`);
      tunnel = program('attribute vec4 a; attribute vec2 c; void main() { gl_Position = vec4(a.xy, 0., 1.); }', `precision highp float; uniform sampler2D tex; uniform vec2 size, focus; uniform float time, amount, flash;
        void main() {
          vec2 q = (gl_FragCoord.xy - focus) / (length(size) * .5); float r = length(q) + .001, a = atan(q.y, q.x) / 6.28318, d = .22 / r;
          float tw = a + d * .05 + time * .03;
          float n1 = texture2D(tex, vec2(tw * 2., d * .30 + time * .85)).r, n2 = texture2D(tex, vec2(tw * 5. + .3, d * .22 + time * 1.25)).r, n3 = texture2D(tex, vec2(tw * 11., d * .12 + time * 1.7)).r;
          float calm = smoothstep(.05, .42, r), n = mix(.53, n1 * .45 + n2 * .35 + n3 * .3, calm), streak = smoothstep(.50, .90, n);
          float edge = smoothstep(.0, .55, r), heart = exp(-r * r * 30.) + .35 * exp(-r * 5.);
          vec3 col = mix(vec3(.010, .030, .085), vec3(.08, .22, .52), smoothstep(.28, .72, n)); col += vec3(.42, .64, .95) * streak * (.26 + .42 * edge);
          col *= .45 + .75 * edge; col += vec3(.50, .74, 1.) * heart * .75 + vec3(.7, .86, 1.) * flash * exp(-r * 3.2);
          float al = amount * .93; gl_FragColor = vec4(col * amount, min(1., al + flash * .3 * exp(-r * 3.)));
        }`);
      const data = new Float32Array(N * 36), corners = [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]];
      for (let i = 0, k = 0; i < N; i++) {
        const s = [Math.random() * 6.2832, .035 + Math.random() ** 1.3 * .75, Math.random(), Math.random()];
        for (const c of corners) { data.set(s, k); data.set(c, k + 4); k += 6; }
      }
      buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 0, 0, 0, 3, -1, 0, 0, 0, 0, -1, 3, 0, 0, 0, 0]), gl.STATIC_DRAW);
      // Smooth tiling noise, sampled at three scales by the tunnel
      const G = 32, g = Array.from({ length: G * G }, Math.random), px = new Uint8Array(NOISE * NOISE), sm = t => t * t * (3 - 2 * t);
      for (let y = 0; y < NOISE; y++) for (let x = 0; x < NOISE; x++) {
        const fx = x / NOISE * G, fy = y / NOISE * G, X = fx | 0, Y = fy | 0, u = sm(fx - X), w = sm(fy - Y), at = (i, j) => g[(j % G) * G + i % G];
        px[y * NOISE + x] = 255 * ((at(X, Y) * (1 - u) + at(X + 1, Y) * u) * (1 - w) + (at(X, Y + 1) * (1 - u) + at(X + 1, Y + 1) * u) * w);
      }
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, NOISE, NOISE, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, px);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enable(gl.BLEND); gl.clearColor(0, 0, 0, 0);
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); stop(); gl = null; dead = true; });
      return true;
    } catch (e) { console.warn('Starlines:', e); dead = true; gl = null; return false; }
  }
  function size() { // about 1.3 million pixels at most, less if this machine was slow last time
    const { w, h, dpr } = view(), k = Math.min(dpr || 1, Math.sqrt(1.3e6 / (w * h))) * quality; cv.width = Math.max(1, w * k | 0); cv.height = Math.max(1, h * k | 0);
  }
  const ease = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  function look(t) { // everything visible is a function of the time since the jump began
    if (state === 'drift') return { len: 0, speed: .012, alpha: 1, tun: 0, flash: 0 };
    if (t < STRETCH) { const k = t / STRETCH; return { len: .7 * k ** 3, speed: .02 + 1.1 * k ** 4, alpha: state === 'open' ? 1 : Math.min(1, t / 110), tun: ease((k - .7) / .3), flash: 0 }; }
    if (t < hold) return { len: .7, speed: 1.5, alpha: .8, tun: 1, flash: .5 * Math.exp((STRETCH - t) / 110) };
    if (t < hold + EXIT) { const k = (t - hold) / EXIT; return { len: .7 * (1 - k) ** 3, speed: 1.5 * (1 - k) ** 3 + .02, alpha: 1, tun: 1 - ease(k * 1.25), flash: 0 }; }
    return { len: 0, speed: .02, alpha: Math.max(0, 1 - (t - hold - EXIT) / TAIL), tun: 0, flash: 0 };
  }
  function draw(l) {
    const w = cv.width, h = cv.height, f = [w * focus[0], h * (1 - focus[1])]; gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT);
    const use = (prog, b) => { gl.useProgram(prog.p); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16); gl.uniform2f(prog.u.size, w, h); gl.uniform2f(prog.u.focus, f[0], f[1]); };
    if (l.tun > .002) { use(tunnel, quad); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(tunnel.u.time, travel * .55); gl.uniform1f(tunnel.u.amount, l.tun); gl.uniform1f(tunnel.u.flash, l.flash); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    use(lines, buf); gl.blendFunc(gl.ONE, gl.ONE); gl.uniform1f(lines.u.travel, travel); gl.uniform1f(lines.u.len, l.len); gl.uniform1f(lines.u.alpha, l.alpha); gl.uniform1f(lines.u.px, Math.max(1, w / view().w) * 1.15); gl.drawArrays(gl.TRIANGLES, 0, N * 6);
  }
  function step(now) {
    raf = 0; if (state === 'off' || !gl) return;
    const dt = Math.min(50, now - last), t = Math.max(0, now - t0); if (state === 'jump' && t > 60) slow.push(now - last); last = now;
    const l = look(t); travel += l.speed * dt / 1000; draw(l);
    if (state !== 'drift' && t >= hold) { onClear?.(); onClear = null; }
    if (state !== 'drift' && t > hold + EXIT + TAIL) return stop();
    raf = requestAnimationFrame(step);
  }
  function stop() {
    cancelAnimationFrame(raf); raf = 0; if (state === 'off') return; state = 'off'; if (gl) gl.clear(gl.COLOR_BUFFER_BIT); onClear?.(); onClear = null;
    if (slow.length > 20) { const m = slow.sort((a, b) => a - b)[slow.length >> 1]; if (m > 24) quality = Math.max(.45, quality * .75); } slow = [];
  }
  function begin(kind, at, holdMs) { size(); focus = at; hold = holdMs; state = kind; t0 = last = performance.now(); if (!raf) raf = requestAnimationFrame(step); }
  return {
    init, stop, get busy() { return state !== 'off'; },
    clear(f) { if (state === 'off') f(); else onClear = f; }, // runs f when the tunnel opens, whatever the frame rate
    drift() { if (!init()) return false; begin('drift', [.5, .5], 0); draw(look(0)); return true; },
    open() { if (state !== 'drift') return; state = 'open'; hold = Infinity; t0 = last = performance.now(); }, // stays in the tunnel until exit()
    exit() { if (state === 'open') hold = Math.max(performance.now() - t0, STRETCH); else stop(); },
    jump(at) { // true if the starlines are taken care of
      if (!init()) return taken; const now = performance.now();
      if (state === 'jump' && now - t0 < hold) { focus = at; if (now - t0 > STRETCH) t0 = now - STRETCH - 1; return true; } // already in hyperspace: stay there
      begin('jump', at, 1150); return true;
    },
    arrive() { const now = performance.now(); if (state === 'jump' && now - t0 < hold) hold = Math.max(now - t0, 1); },
    /* For testing: draws one moment of a jump and keeps it there until stop(). */
    peek(t, at = [.5, .5]) { if (!init()) return; cancelAnimationFrame(raf); raf = 0; size(); focus = at; hold = 1150; state = 'jump'; travel = t / 700; draw(look(t)); }
  };
}
const viewNow = () => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio }), stars = starlines($('#warp'), viewNow);
function openingStars(wait) { // { exit, end }: in a worker where possible, otherwise on the page
  const cv = document.createElement('canvas'); cv.className = 'fx-tunnel'; cv.setAttribute('aria-hidden', 'true'); body.append(cv);
  try {
    const url = URL.createObjectURL(new Blob([`const make = ${starlines}; let e; onmessage = ({ data: d }) => { if (!d.cv) return e.exit(); e = make(d.cv, () => d.view); if (e.drift()) setTimeout(() => e.open(), d.wait); };`], { type: 'text/javascript' }));
    const w = new Worker(url), off = cv.transferControlToOffscreen(); w.postMessage({ cv: off, view: viewNow(), wait }, [off]);
    return { exit() { w.postMessage({}); }, end() { w.terminate(); URL.revokeObjectURL(url); cv.remove(); } };
  } catch {
    const spare = cv.cloneNode(); cv.replaceWith(spare); const e = starlines(spare, viewNow), t = e.drift() && setTimeout(() => e.open(), wait);
    return { exit() { e.exit(); }, end() { clearTimeout(t); e.stop(); spare.remove(); } };
  }
}

/* ---------- blade: a beam that draws a surface in, or folds it away ---------- */
const CUT = b => `polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% ${b}, 14px ${b}, 0 calc(${b} - 14px))`;
const beams = new WeakMap();
function beam(el, color, frames, opt, box) {
  let b = beams.get(el); if (!b) beams.set(el, b = make('fx-beam')); const r = box || el.getBoundingClientRect();
  b.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;--c:${color}`; move(b, frames(r.height), opt); return r;
}
function project(el, color = COLOR.holo, delay = 0) { // the surface is scanned into the air from top to bottom
  if (!live || el.hidden) return;
  beam(el, color, h => [{ opacity: 1, transform: 'scaleX(0)', easing: OUT }, { opacity: 1, transform: 'scaleX(1)', offset: .28, easing: INOUT }, { opacity: .9, transform: `translateY(${h}px)`, offset: .9 }, { opacity: 0, transform: `translateY(${h}px)` }], { duration: 460, delay });
  move(el, [{ clipPath: CUT('14px'), opacity: .9, offset: 0 }, { clipPath: CUT('14px'), opacity: .9, offset: .28, easing: INOUT }, { opacity: .62, offset: .6 }, { opacity: .95, offset: .74 }, { clipPath: CUT('100%'), opacity: 1, offset: .9 }, { clipPath: CUT('100%'), opacity: 1 }], { duration: 460, delay });
}
function retune(el, color, dir) { // same projector, new subject: a short slip and one quick scan
  if (!live) return;
  beam(el, color, h => [{ opacity: 1, transform: 'none' }, { opacity: .8, transform: `translateY(${h}px)`, offset: .9 }, { opacity: 0, transform: `translateY(${h}px)` }], { duration: 300, easing: INOUT });
  move(el, [{ opacity: .5, transform: `translateX(${dir * 12}px) skewX(${dir * -.8}deg)` }, { opacity: .92, transform: `translateX(${dir * -2}px)`, offset: .45 }, { opacity: .78, transform: 'none', offset: .6 }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'ease-out' });
}
let ghost = null;
function fold(el, color) { // the app has already hidden the panel, so an empty pane of glass collapses in its place
  if (!live) return; el.hidden = false; const r = el.getBoundingClientRect(), title = el.querySelector('h2')?.textContent || ''; el.hidden = true;
  running.get(el)?.a?.cancel(); // what is left of it burns out as a blade
  beam(el, color, h => [{ opacity: 0, transform: `translateY(${h / 2}px)` }, { opacity: 1, transform: `translateY(${h / 2}px)`, offset: .3 }, { opacity: 1, transform: `translateY(${h / 2}px) scaleX(0)` }], { duration: 260, delay: 90, easing: 'ease-in' }, r);
  ghost ||= make('fx-ghost holo', '<h2></h2>'); ghost.firstChild.textContent = title; ghost.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;--c:${color}`;
  move(ghost, [{ opacity: 1, transform: 'none', easing: 'cubic-bezier(.6,0,.9,.4)' }, { opacity: .9, transform: 'scaleY(.006)' }], { duration: 160 });
}

/* ---------- things pinned to a spot on the map ---------- */
const pins = new Set();
const setPin = p => { const q = map().project(p.at()); p.el.style.transform = `translate(${q.x}px,${q.y}px)`; p.also?.(); };
const follow = () => { for (const p of pins) setPin(p); };
function pin(p, anim) { // follows the camera for exactly as long as its animation lasts
  if (!pins.size) map().on('move', follow); pins.add(p); setPin(p); p.el.hidden = false;
  const done = () => { if (p.anim !== anim) return; p.el.hidden = true; pins.delete(p); if (!pins.size) map().off('move', follow); };
  p.anim = anim; anim.finished.then(done, done);
}

/* ---------- reticle: target lock on a selected place ---------- */
const lock = { el: null, spot: null, at: () => lock.spot };
function target(spot, delay) {
  if (!lock.el) {
    lock.el = make('fx-lock', `<i class="v"></i><i class="h"></i><svg viewBox="-60 -60 120 120"><path d="M-30-18V-30H-18M18-30H30V-18M30 18V30H18M-18 30H-30V18"/></svg><svg viewBox="-60 -60 120 120"><circle r="44" pathLength="72" stroke-dasharray=".5 5.5"/><path d="M-56 0H-46M46 0H56M0-56V-46M0 46V56"/></svg>`);
  }
  lock.spot = spot; const [v, h, br, ring] = lock.el.children, o = { delay, duration: 1250 };
  move(v, [{ opacity: 0, transform: 'translateX(38vw)', easing: OUT }, { opacity: .75, offset: .12 }, { opacity: .75, transform: 'none', offset: .4 }, { opacity: 0, transform: 'none', offset: .7 }, { opacity: 0, transform: 'none' }], o);
  move(h, [{ opacity: 0, transform: 'translateY(-34vh)', easing: OUT }, { opacity: .75, offset: .16 }, { opacity: .75, transform: 'none', offset: .46 }, { opacity: 0, transform: 'none', offset: .72 }, { opacity: 0, transform: 'none' }], o);
  move(ring, [{ opacity: 0, transform: 'scale(2.6) rotate(-70deg)', easing: OUT }, { opacity: .8, offset: .3 }, { opacity: .8, transform: 'none', offset: .52 }, { opacity: 0, transform: 'scale(1.12)' }], o);
  pin(lock, move(br, [{ opacity: 0, transform: 'scale(4)', easing: OUT }, { opacity: 1, offset: .2 }, { opacity: 1, transform: 'scale(1)', offset: .5 }, { opacity: 1, transform: 'scale(1.22)', offset: .56 }, { opacity: 1, transform: 'scale(1)', offset: .66 }, { opacity: 1, transform: 'scale(1)', offset: .86 }, { opacity: 0, transform: 'scale(1)' }], o));
}
let lastSpot = '';
function selected() { // the app marks the chosen place in its "sel" source
  const c = featuresOf('sel')[0]?.geometry.coordinates, k = String(c || ''); if (k === lastSpot) return; lastSpot = k;
  if (!c) { lock.anim?.cancel(); return; } stars.clear(() => { if (live && k === lastSpot) target(c, 0); });
}

/* ---------- holotable: rings lie in the map's own plane and rise with the territories ---------- */
const table = { el: null, at: () => map().getCenter(), also() {
  const m = map(), p = 1.5 * innerHeight; // the map camera's own distance, so both share one perspective
  table.el.firstChild.style.transform = `perspective(${p}px) rotateX(${m.getPitch()}deg) rotateZ(${-m.getBearing()}deg)`;
} };
function holotable(up) {
  if (!table.el) {
    const ring = '<svg viewBox="-100 -100 200 200"><circle r="96"/><circle r="91" pathLength="120" stroke-dasharray=".35 .65" stroke-width="3"/><circle r="62" pathLength="8" stroke-dasharray=".6 .4"/></svg>';
    table.el = make('fx-table', `<div>${ring + ring + ring}</div>`);
  }
  const size = Math.min(innerWidth, innerHeight) * (small() ? .95 : .86); table.el.firstChild.style.setProperty('--s', size + 'px'); let a;
  [...table.el.firstChild.children].forEach((r, i) => {
    const z = 14 + i * size * .11, low = { opacity: 0, transform: 'translateZ(0) scale(.55)' }, mid = { opacity: .75 - i * .2, transform: `translateZ(${up ? z : 0}px) scale(1)` }, gone = { opacity: 0, transform: `translateZ(${z}px) scale(1.04)` };
    a = move(r, up ? [{ ...low, easing: OUT }, { ...mid, offset: .55 }, { ...mid, offset: .7 }, gone] : [gone, { ...mid, transform: `translateZ(${z * .6}px)`, offset: .25 }, low], { duration: up ? 1500 : 800, delay: up ? i * 90 : 0, easing: up ? 'ease-in' : 'ease-in-out' });
  });
  pin(table, a);
}

/* ---------- impact: battles striking the map, and a spark under a pressed button ---------- */
const hits = Array.from({ length: 8 }, () => ({ el: null, spot: null, at() { return this.spot; } })); let nextHit = 0;
function strike(spot, delay) {
  const h = hits[nextHit++ % hits.length]; h.el ||= make('fx-hit', '<i></i><i></i><b></b>'); h.spot = spot; const [r, b, ring] = h.el.children, o = { duration: 620, delay };
  [[r, 45, -1], [b, -45, 1]].forEach(([n, deg, side]) => move(n, [{ opacity: 0, transform: `translateX(${side * 30}px) rotate(${deg * 1.9}deg) scaleY(.2)`, easing: 'cubic-bezier(.5,0,.9,.5)' }, { opacity: 1, offset: .12 }, { opacity: 1, transform: `rotate(${deg}deg) scaleY(1.25)`, offset: .32, easing: 'ease-out' }, { opacity: 0, transform: `rotate(${deg}deg) scaleY(1)` }], o));
  pin(h, move(ring, [{ opacity: 0, transform: 'scale(.2)' }, { opacity: 0, transform: 'scale(.2)', offset: .3 }, { opacity: .95, transform: 'scale(.35)', offset: .34, easing: OUT }, { opacity: 0, transform: 'scale(1.5)' }], o));
}
let known = new Set(), battleTimer = 0;
function battles() { // only battles that were not there a moment ago; the best known come first
  const now = featuresOf('battles'), fresh = now.filter(f => !known.has(f.properties.b)); known = new Set(now.map(f => f.properties.b)); if (!live || stars.busy || document.hidden) return;
  const m = map(); if (!m?.getLayer('battles') || m.getLayoutProperty('battles', 'visibility') === 'none') return; const box = m.getContainer(), w = box.clientWidth, h = box.clientHeight;
  fresh.filter(f => { const q = m.project(f.geometry.coordinates); return q.x > 0 && q.y > 0 && q.x < w && q.y < h; }).slice(0, 6).forEach((f, i) => strike(f.geometry.coordinates, i * 45));
}
let spark = null;
addEventListener('pointerdown', e => {
  if (!live) return; if (stars.busy) stars.arrive(); // touching anything ends a jump early
  if (!e.target.closest?.('button')) return; spark ||= make('fx-spark', '<svg viewBox="-20 -20 40 40"><path d="M0-7V-17M6-4 14-9M6 4 13 11M0 7V15M-6 4-15 8M-6-4-12-12"/></svg>');
  spark.style.left = e.clientX + 'px'; spark.style.top = e.clientY + 'px'; move(spark, [{ opacity: 1, transform: 'scale(.3)' }, { opacity: 0, transform: 'scale(1.15)' }], { duration: 240, easing: OUT });
}, true);
$('#layersToggle').addEventListener('click', () => root.classList.add('fx-used'));
addEventListener('wheel', () => { if (stars.busy) stars.arrive(); }, { capture: true, passive: true });

/* ---------- time: a rolling counter and a blade on the slider ---------- */
const year = $('#year'), slider = $('#slider');
const dial = (() => {
  const wrap = make('fx-year'), face = make('fx-dial', '', wrap); wrap.removeAttribute('aria-hidden'); year.before(wrap); wrap.prepend(year); // the real <output> stays for reading aloud and copying
  let shown = '', cells = [];
  const value = t => parseInt(t.replace(/\D/g, ''), 10) || 0;
  return (roll) => {
    const text = year.textContent; if (text === shown) return; const dir = value(text) >= value(shown) ? 1 : -1, was = shown; shown = text;
    while (cells.length < text.length) { const c = document.createElement('span'); c.append(document.createElement('span')); face.prepend(c); cells.unshift(c); } while (cells.length > text.length) cells.shift().remove();
    cells.forEach((c, i) => { // compared from the right, so units stay under units
      const ch = text[i], old = was[was.length - text.length + i], strip = c.firstChild, digit = /\d/.test(ch); c.className = digit ? 'd' : ''; running.get(strip)?.a?.cancel();
      if (!roll || !live || !old || ch === old || ch === ' ') { strip.textContent = ch; return; }
      const path = [old]; if (digit && /\d/.test(old)) for (let n = +old; n !== +ch;) path.push(n = (n + dir + 10) % 10); else path.push(ch);
      if (dir < 0) path.reverse(); strip.replaceChildren(...path.map(g => Object.assign(document.createElement('span'), { textContent: g })));
      const a = `translateY(${-(path.length - 1)}em)`, f = [{ transform: dir > 0 ? 'none' : a }, { transform: dir > 0 ? a : 'none' }];
      move(strip, f, { duration: 420, easing: 'cubic-bezier(.3,.7,.25,1.12)', fill: 'both' }).finished.then(() => { strip.textContent = ch; running.get(strip)?.a?.cancel(); }, () => {});
    });
  };
})();
const syncSlider = () => slider.style.setProperty('--p', (slider.value - slider.min) / (slider.max - slider.min));
slider.addEventListener('input', syncSlider);
let lastYear = 0, calmTimer = 0;
function yearChanged() {
  const now = performance.now(), fast = now - lastYear < 260; lastYear = now; syncSlider(); dial(!fast);
  if (fast) { root.classList.add('fx-fast'); clearTimeout(calmTimer); calmTimer = setTimeout(() => root.classList.remove('fx-fast'), 260); } // scrubbing: numbers and lists change plainly
  clearTimeout(battleTimer); battleTimer = setTimeout(battles, fast ? 280 : 60);
}

/* ---------- continuity: the blade slides to the chosen timeline and lends its colour ---------- */
const cont = $('#cont'), edge = document.createElement('i'); edge.className = 'fx-edge'; edge.setAttribute('aria-hidden', 'true'); cont.append(edge);
function syncMode() {
  const b = cont.querySelector('[aria-checked=true]'); if (!b) return; root.style.setProperty('--fx', COLOR[b.dataset.m]);
  edge.style.transform = `translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth / 100})`;
}
new MutationObserver(syncMode).observe(cont, { attributes: true, attributeFilter: ['aria-checked'], subtree: true });
addEventListener('resize', syncMode); document.fonts?.ready.then(syncMode);
let wipe = null;
function changeTimeline(mode) { // one blade passes over the map, like turning a page
  slider.classList.remove('fx-ignite'); void slider.offsetWidth; slider.classList.add('fx-ignite');
  wipe ||= make('fx-wipe'); const back = mode === 'L'; wipe.classList.toggle('back', back); const a = 'translateX(-30vw)', b = 'translateX(100vw)';
  move(wipe, [{ opacity: 1, transform: back ? b : a }, { opacity: 1, transform: back ? a : b }], { duration: 560, easing: 'cubic-bezier(.45,0,.4,1)' });
}

/* ---------- opening ---------- */
let opening = null;
function openShow() {
  const t0 = performance.now(), veil = make('fx-veil'), name = make('fx-name', `<span>${$('h1').textContent}</span>`), blade = make('fx-blade'); root.classList.add('fx-opening');
  move(blade, [{ opacity: 1, transform: 'scaleX(0)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 120, easing: OUT });
  move(name.firstChild, [{ transform: 'translateY(108%)' }, { transform: 'none' }], { duration: 620, delay: 420, easing: OUT });
  const flight = openingStars(1150); let gone = false, left = false; const timers = [];
  const end = () => {
    if (gone) return; gone = true; opening = null; timers.forEach(clearTimeout); removeEventListener('keydown', skip, true); flight.end(); veil.remove(); name.remove(); blade.remove(); root.classList.remove('fx-opening'); $('h1').style.opacity = '';
    lastSpot = ''; selected(); battles();
  };
  const land = (el, to, k) => { const r = el.getBoundingClientRect(); return move(el, [{ transform: 'none' }, { transform: `translate(${to.left - r.left}px,${to.top + (k === 'x' ? to.height / 2 - r.height / 2 : 0) - r.top}px) scale(${to.width / r.width},${k === 'x' ? 1 : to.width / r.width})` }], { duration: 620, easing: INOUT, fill: 'both' }); };
  const leave = () => { // out of hyperspace: the title becomes the heading, its blade becomes the timeline
    if (left || gone) return; left = true; flight.exit(); veil.style.pointerEvents = 'none'; $('h1').style.opacity = 0; land(name, $('h1').getBoundingClientRect()); land(blade, slider.getBoundingClientRect(), 'x').finished.then(end, end);
    move(veil, [{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-out', fill: 'both' }); move($('#top'), [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 60 }); // #top holds the h1, already see-through
    project($('#layers'), COLOR.holo, 140); project($('#time'), COLOR.holo, 230); project($('#panel'), COLOR.holo, 280);
  };
  const skip = () => { if (gone) return; for (const s of ['#layers', '#time', '#panel', '#top']) { running.get($(s))?.a?.cancel(); const b = beams.get($(s)); if (b) running.get(b)?.a?.cancel(); } end(); };
  veil.addEventListener('pointerdown', skip); addEventListener('keydown', skip, true); timers.push(setTimeout(leave, 3000)); // never waits longer than this for the map
  opening = { ready() { timers.push(setTimeout(leave, Math.max(0, 1950 - (performance.now() - t0)))); }, skip };
}
if (live && !document.hidden && store('sessionStorage', 'atlas-seen') !== '1') { store('sessionStorage', 'atlas-seen', '1'); openShow(); }

/* ---------- what the app announces ---------- */
const panel = $('#panel'); let isOpen = false, tabbed = 0, tint = COLOR.holo;
addEventListener('click', e => { const t = e.target.closest?.('[data-tab]'); if (t) { tabbed = t.dataset.tab === 'L' ? 1 : -1; setTimeout(() => { tabbed = 0; }); } }, true);
function destination() { // where the app's camera will put the target: the middle of the free part of the map
  const w = innerWidth, h = innerHeight; return small() ? [.5, (60 + h * .5) / 2 / h] : [(240 + w - 410) / 2 / w, (70 + h - 160) / 2 / h];
}
const on = {
  ready() { battles(); opening?.ready(); if (live) (window.requestIdleCallback || setTimeout)(() => stars.init()); }, // so the first jump starts without a hitch
  panel(d) {
    const legends = panel.querySelector('.tabs [aria-pressed=true]')?.dataset.tab === 'L' || !!panel.querySelector('.tag.l'); tint = d.kind === 'battle' ? COLOR.battle : legends ? COLOR.L : COLOR.holo;
    if (!opening && live) isOpen ? retune(panel, tint, tabbed || 1) : project(panel, tint); isOpen = true;
    setTimeout(() => { if (live && !opening) selected(); }); // once the app has finished marking and flying
  },
  close() { isOpen = false; lastSpot = ''; lock.anim?.cancel(); fold(panel, tint); },
  jump(d, e) { if (!live || opening || document.hidden || stars.jump(destination())) e.preventDefault(); },
  year: yearChanged,
  mode(d) { syncMode(); if (live) changeTimeline(d.mode); },
  tilt(d) { if (live) holotable(d.on); }
};
document.addEventListener('atlas', e => { try { on[e.detail.type]?.(e.detail, e); } catch (x) { console.warn('Effects:', x); } });
document.addEventListener('DOMContentLoaded', () => { syncSlider(); syncMode(); dial(false); }); // after app.js has set the first year
function calmDown() { opening?.skip(); stars.stop(); document.getAnimations?.().forEach(a => { if (a.effect?.target?.className?.toString().startsWith('fx-')) a.cancel(); }); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { opening?.skip(); stars.stop(); } });

window.AtlasFX = { stars, get live() { return live; } };
})();
