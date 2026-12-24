/* Sound effects, generated in the browser. Files in web\sounds replace them (see the README there). Listens to the "atlas" events from app.js. */
(() => {
'use strict';
const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
const $ = s => document.querySelector(s), store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { } } };
let on = store.get('atlas-sound', 'on') === 'on', volume = Math.min(1, Math.max(0, +store.get('atlas-volume', .5) || 0)), ctx, out, wet, space, hum;

/* ---------- building blocks; c = audio context, o = where the sound goes, t = start time ---------- */
const noises = new WeakMap();
function noiseOf(c) { let b = noises.get(c); if (!b) { b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noises.set(c, b); } return b; }
function env(c, o, t, peak, attack, length) { const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + length); g.connect(o); return g; }
function tone(c, o, t, { type = 'sine', from, to = from, length, peak, attack = .01, detune = 0 }) {
  const s = c.createOscillator(); s.type = type; s.detune.value = detune; s.frequency.setValueAtTime(from, t); s.frequency.exponentialRampToValueAtTime(to, t + length); s.connect(env(c, o, t, peak, attack, length)); s.start(t); s.stop(t + length + .05);
}
function hiss(c, o, t, { from, to = from, length, peak, attack = .01, q = 1, type = 'bandpass' }) {
  const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = noiseOf(c); s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + length); s.connect(f).connect(env(c, o, t, peak, attack, length)); s.start(t, Math.random()); s.stop(t + length + .05);
}
function drive(c, o, amount) { const w = c.createWaveShaper(), n = 1025, k = new Float32Array(n); for (let i = 0; i < n; i++) k[i] = Math.tanh((i / 512 - 1) * amount) / Math.tanh(amount); w.curve = k; w.oversample = '2x'; w.connect(o); return w; }
function low(c, o, t, from, to, length, q = .7) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + length); f.connect(o); return f; }
function metal(c, o, t, { from, to = from, ratio, depth, length, peak, attack = .003 }) { // one tone wobbling another very fast gives a metallic, electronic edge
  const a = c.createOscillator(), m = c.createOscillator(), d = c.createGain(); a.frequency.setValueAtTime(from, t); a.frequency.exponentialRampToValueAtTime(to, t + length); m.frequency.value = from * ratio; d.gain.setValueAtTime(depth, t); d.gain.exponentialRampToValueAtTime(depth * .05 + .01, t + length);
  m.connect(d).connect(a.frequency); a.connect(env(c, o, t, peak, attack, length)); for (const x of [a, m]) { x.start(t); x.stop(t + length + .05); }
}
const FX = {
  jump(c, o, t) { // engines wind up, the stars stretch, then a heavy boom
    const wind = low(c, drive(c, o, 2), t, 260, 4200, 1); for (const d of [0, 11, -13]) tone(c, wind, t, { type: 'sawtooth', from: 55, to: 460, length: 1.02, peak: .11, attack: .85, detune: d });
    metal(c, o, t, { from: 190, to: 1500, ratio: 1.41, depth: 260, length: 1, peak: .07, attack: .8 }); hiss(c, o, t, { from: 160, to: 6200, length: 1.05, peak: .4, attack: .9, q: .8 });
    const boom = drive(c, o, 3); tone(c, boom, t + 1, { from: 96, to: 27, length: 1.7, peak: .62, attack: .005 }); tone(c, boom, t + 1, { from: 190, to: 44, length: .5, peak: .3, attack: .003 });
    hiss(c, o, t + 1, { type: 'lowpass', from: 2600, to: 90, length: 1.7, peak: .6, attack: .004, q: .5 }); metal(c, o, t + 1.02, { from: 420, to: 90, ratio: 2.76, depth: 500, length: 1.1, peak: .07 });
  },
  open(c, o, t) { [1320, 1980, 1650].forEach((f, i) => metal(c, o, t + i * .055, { from: f, to: f * 1.04, ratio: .5, depth: 240, length: .075, peak: .09 })); hiss(c, o, t, { from: 6500, to: 2400, length: .32, peak: .06, q: 4 }); tone(c, o, t, { from: 150, to: 240, length: .22, peak: .08 }); },
  close(c, o, t) { [1650, 1100].forEach((f, i) => metal(c, o, t + i * .06, { from: f, to: f * .9, ratio: .5, depth: 220, length: .09, peak: .09 })); tone(c, o, t + .05, { from: 230, to: 80, length: .24, peak: .1 }); hiss(c, o, t, { from: 2600, to: 420, length: .24, peak: .06, q: 2 }); },
  blade(c, o, t) { // a heavy swing: the hum climbs, passes and falls away
    const f = low(c, drive(c, o, 2.5), t, 520, 1500, .7, 2); for (const d of [0, 14, -9]) for (const [a, b, at] of [[62, 150, 0], [150, 58, .24]]) tone(c, f, t + at, { type: 'sawtooth', from: a, to: b, length: .42, peak: .15, attack: .1, detune: d });
    tone(c, o, t, { from: 60, to: 46, length: .7, peak: .25, attack: .18 }); hiss(c, o, t, { from: 340, to: 1300, length: .55, peak: .2, attack: .22, q: 1.4 });
  },
  clash(c, o, t) { // blades meet: a thud, a buzz and a spray of sparks
    const hard = drive(c, o, 4); tone(c, hard, t, { from: 170, to: 42, length: .42, peak: .4, attack: .002 }); metal(c, hard, t, { from: 310, to: 120, ratio: 3.17, depth: 900, length: .5, peak: .16, attack: .002 }); hiss(c, o, t, { from: 3800, to: 700, length: .4, peak: .5, attack: .002, q: .6 });
    for (let i = 0; i < 9; i++) hiss(c, o, t + .03 + i * .045 + Math.random() * .03, { from: 3000 + Math.random() * 4500, length: .03 + Math.random() * .04, peak: .3 * (1 - i / 11), attack: .001, q: 2 });
  },
  rise(c, o, t) { const f = low(c, o, t, 240, 2600, 1.1); for (const z of [41, 55, 82.4, 110]) tone(c, f, t, { type: 'sawtooth', from: z, to: z * 1.5, length: 1.2, peak: .07, attack: .7 }); metal(c, o, t + .25, { from: 620, to: 1240, ratio: 1.5, depth: 300, length: .9, peak: .04, attack: .5 }); hiss(c, o, t, { from: 200, to: 2400, length: 1.1, peak: .1, attack: .8 }); },
  lower(c, o, t) { const f = low(c, o, t, 2200, 160, .95); for (const z of [61.7, 82.4, 123, 165]) tone(c, f, t, { type: 'sawtooth', from: z, to: z / 1.5, length: 1, peak: .07, attack: .06 }); tone(c, o, t + .7, { from: 90, to: 38, length: .4, peak: .2 }); },
  tick(c, o, t) { metal(c, o, t, { from: 1450, ratio: .5, depth: 300, length: .03, peak: .035, attack: .001 }); },
  press(c, o, t) { metal(c, o, t, { from: 990, ratio: .5, depth: 260, length: .04, peak: .04, attack: .002 }); metal(c, o, t + .035, { from: 1480, ratio: .5, depth: 260, length: .05, peak: .04, attack: .002 }); },
  arrive(c, o, t) { [660, 990, 1320].forEach((f, i) => metal(c, o, t + i * .08, { from: f, ratio: .5, depth: 160, length: i === 2 ? .4 : .1, peak: .08 })); }
};
const LOUD = { jump: .95, open: 3, close: 2.3, blade: 1, clash: 1.7, rise: 2.3, lower: 2.3, tick: 14, press: 6, arrive: 3.6 }; // evens out how loud they seem
// Your own files, from web\sounds, replace the generated ones. The numbers are how loud each may get.
const PEAK = { jump: .95, open: .26, close: .24, blade: .6, clash: .7, rise: .45, lower: .4, tick: .07, press: .08, arrive: .3, hum: .35, ambience: .14 }, own = {};
async function findOwn() { // only the local server can list the folder; opened as a plain file, the map keeps its generated sounds
  if (!location.protocol.startsWith('http')) return;
  try {
    const r = await fetch('sounds/list.json'); if (!r.ok) return;
    await Promise.all((await r.json()).map(async file => {
      const name = file.replace(/\.[^.]+$/, '').toLowerCase(); if (!(name in PEAK)) return;
      try { const b = await ctx.decodeAudioData(await (await fetch('sounds/' + encodeURIComponent(file))).arrayBuffer()); let top = 0; for (let k = 0; k < b.numberOfChannels; k++) for (const v of b.getChannelData(k)) { const a = Math.abs(v); if (a > top) top = a; } if (top > 0) own[name] = { b, gain: PEAK[name] / top }; }
      catch { console.warn(`Sound: could not read sounds/${file}`); }
    }));
    if (own.ambience && space) { space.gain.cancelScheduledValues(ctx.currentTime); space.gain.setTargetAtTime(0, ctx.currentTime, .5); sample('ambience', true); }
  } catch (e) { console.warn('Sound:', e.message); }
}
function sample(name, loop) { const { b, gain } = own[name], s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = !!loop; g.gain.value = gain; s.connect(g).connect(out); s.start(); return { s, g }; }
function sound(name, c, o, t) { const g = c.createGain(); g.gain.value = LOUD[name]; g.connect(o); FX[name](c, g, t); }
function chain(c, level) { // volume, then a limiter, with a little of everything sent through a large hall
  const input = c.createGain(), master = c.createGain(), limit = c.createDynamicsCompressor(), hall = c.createConvolver(), send = c.createGain();
  const n = c.sampleRate * 1.6 | 0, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
  hall.buffer = b; send.gain.value = .22; limit.threshold.value = -10; limit.ratio.value = 12; limit.attack.value = .002; master.gain.value = level;
  input.connect(master); input.connect(send).connect(hall).connect(master); master.connect(limit).connect(c.destination); return { input, master };
}

/* ---------- playing ---------- */
const level = () => volume * volume * 1.4; // hearing is not linear
function wake() { // browsers allow sound only after a click or a key
  if (!on) return false;
  if (!ctx) { ctx = new Ctx({ latencyHint: 'interactive' }); const c = chain(ctx, level()); out = c.input; wet = c.master; space = ambience(); findOwn(); }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume(); return true;
}
const last = {};
function play(name, gap = 60) { if (!ctx || !on || document.hidden || ctx.state !== 'running') return; const n = performance.now(); if (n - (last[name] ?? -1e9) < gap) return; last[name] = n; own[name] ? sample(name) : sound(name, ctx, out, ctx.currentTime + .01); }
function ambience() { // the far-off drone of a ship's bridge
  const g = ctx.createGain(), f = ctx.createBiquadFilter(), s = ctx.createBufferSource(); g.gain.value = .0001; g.gain.exponentialRampToValueAtTime(.05, ctx.currentTime + 6); f.type = 'lowpass'; f.frequency.value = 210; f.connect(g).connect(out);
  for (const [hz, v] of [[41.2, .8], [55, .5], [61.7, .35], [110.4, .12]]) { const o = ctx.createOscillator(), a = ctx.createGain(), l = ctx.createOscillator(), d = ctx.createGain(); o.frequency.value = hz; a.gain.value = v; l.frequency.value = .03 + hz / 3000; d.gain.value = v * .4; l.connect(d).connect(a.gain); o.connect(a).connect(f); o.start(); l.start(); }
  s.buffer = noiseOf(ctx); s.loop = true; const n = ctx.createGain(); n.gain.value = .25; s.connect(n).connect(f); s.start(); return g;
}
function startHum() { // held while the lightsaber slider is dragged
  if (hum || !wake()) return; if (own.hum) { const h = sample('hum', true); hum = { own: h, x: null, t: 0 }; return; } const g = ctx.createGain(), f = ctx.createBiquadFilter(), parts = [61.7, 62.5, 123.9, 92.6].map((hz, i) => { const o = ctx.createOscillator(); o.type = i < 3 ? 'sawtooth' : 'sine'; o.frequency.value = hz; o.connect(f); o.start(); return [o, hz]; });
  f.type = 'lowpass'; f.frequency.value = 460; f.connect(g).connect(out); g.gain.value = .0001; g.gain.exponentialRampToValueAtTime(.17, ctx.currentTime + .12); const w = ctx.createOscillator(), wd = ctx.createGain(); w.frequency.value = 11.3; wd.gain.value = .03; w.connect(wd).connect(g.gain); w.start(); parts.push([w, 11.3]); hum = { g, f, parts, x: null, t: 0 };
}
function swing(x) { if (!hum) return; const n = performance.now(), v = hum.x == null ? 0 : Math.min(1, Math.abs(x - hum.x) / Math.max(8, n - hum.t) / 1.6); hum.x = x; hum.t = n; const t = ctx.currentTime; if (hum.own) { const r = hum.own.s.playbackRate; r.setTargetAtTime(1 + v * .35, t, .03); r.setTargetAtTime(1, t + .1, .12); return; } for (const [o, hz] of hum.parts) { o.frequency.setTargetAtTime(hz * (1 + v * .55), t, .03); o.frequency.setTargetAtTime(hz, t + .1, .12); } hum.f.frequency.setTargetAtTime(460 + v * 1500, t, .03); hum.f.frequency.setTargetAtTime(460, t + .1, .12); }
function stopHum() { if (!hum) return; const h = hum, t = ctx.currentTime; hum = null; if (h.own) { h.own.g.gain.setTargetAtTime(0, t, .06); h.own.s.stop(t + .5); return; } h.g.gain.setTargetAtTime(.0001, t, .06); for (const [o] of h.parts) o.stop(t + .5); }

/* ---------- what triggers what ---------- */
let kind = '';
const react = {
  jump() { play('jump', 900); }, close() { kind = ''; play('close'); }, mode() { play('blade', 200); }, tilt(d) { play(d.on ? 'rise' : 'lower', 300); }, year() { if (!hum) play('tick', 70); },
  panel(d) { play(d.kind === 'battle' || d.kind === 'war' ? 'clash' : 'open', 120); kind = d.kind; }
};
document.addEventListener('atlas', e => { try { react[e.detail.type]?.(e.detail); } catch (x) { console.warn('Sound:', x); } });
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => wake(), { capture: true, passive: true });
document.addEventListener('click', e => { const b = e.target.closest?.('button, input[type=checkbox]'); if (b && !b.matches('[data-close],[data-m],[data-point],[data-battle],[data-hit]')) play('press'); }, true);
const slider = $('#slider'); slider?.addEventListener('pointerdown', startHum); addEventListener('pointermove', e => swing(e.clientX), { passive: true }); for (const ev of ['pointerup', 'pointercancel', 'blur']) addEventListener(ev, stopHum);
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) { stopHum(); ctx.suspend(); } else if (on) ctx.resume(); });

/* ---------- controls ---------- */
const box = document.createElement('div'); box.id = 'soundBox';
box.innerHTML = `<label><input type="checkbox"${on ? ' checked' : ''}> Sound</label><input type="range" min="0" max="1" step="0.05" value="${volume}" aria-label="Sound volume"${on ? '' : ' disabled'}>`;
$('#key')?.before(box); box.addEventListener('click', e => e.stopPropagation());
const [tick, range] = box.querySelectorAll('input');
for (const ev of ['change', 'input']) box.addEventListener(ev, e => {
  e.stopPropagation(); if (e.target === range) { volume = +range.value; store.set('atlas-volume', volume); if (wet) wet.gain.setTargetAtTime(level(), ctx.currentTime, .03); if (ev === 'change') play('press'); return; }
  if (ev !== 'change') return; on = tick.checked; range.disabled = !on; store.set('atlas-sound', on ? 'on' : 'off'); if (on) { wake(); setTimeout(() => play('arrive'), 80); } else { stopHum(); ctx?.suspend(); }
});
document.head.insertAdjacentHTML('beforeend', '<style>#soundBox{display:flex;align-items:center;gap:10px}#soundBox input[type=range]{flex:1;min-width:0;width:60px;height:14px;accent-color:var(--holo)}</style>');

window.AtlasSound = { play, async render(name) { // draws one effect to numbers, for testing
  const c = new OfflineAudioContext(1, 48000 * 3, 48000), k = chain(c, .5 * .5 * 1.4); sound(name, c, k.input, 0); const d = (await c.startRendering()).getChannelData(0); let peak = 0, sum = 0, end = 0; d.forEach((v, i) => { const a = Math.abs(v); if (a > peak) peak = a; sum += v * v; if (a > .002) end = i; }); return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(4), seconds: +(end / 48000).toFixed(2) };
}, names: Object.keys(FX), state: () => ({ on, volume, context: ctx?.state || 'not started', hum: !!hum, own: Object.keys(own) }) };
})();
