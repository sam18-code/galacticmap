/* Sound effects, generated in the browser: no recordings are used. Listens to the "atlas" events from app.js. */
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
const FX = {
  jump(c, o, t) { // stars stretch, then a drop out of hyperspace
    hiss(c, o, t, { from: 180, to: 5200, length: 1.05, peak: .5, attack: .85, q: .8 }); tone(c, o, t, { type: 'sawtooth', from: 48, to: 310, length: 1, peak: .1, attack: .8 }); tone(c, o, t, { type: 'sawtooth', from: 48.7, to: 306, length: 1, peak: .1, attack: .8 });
    tone(c, o, t + 1, { from: 130, to: 32, length: 1.1, peak: .7, attack: .008 }); hiss(c, o, t + 1, { from: 3200, to: 140, length: 1.3, peak: .35, attack: .01, q: .6 });
  },
  open(c, o, t) { tone(c, o, t, { type: 'triangle', from: 620, to: 1240, length: .16, peak: .1 }); tone(c, o, t + .07, { type: 'triangle', from: 930, to: 1860, length: .2, peak: .07 }); hiss(c, o, t, { from: 5200, to: 2600, length: .3, peak: .06, q: 3 }); },
  close(c, o, t) { tone(c, o, t, { type: 'triangle', from: 1240, to: 420, length: .2, peak: .09 }); hiss(c, o, t, { from: 2600, to: 500, length: .22, peak: .06, q: 2 }); },
  blade(c, o, t) { // a swing: the hum rises and falls as it passes
    for (const d of [0, 9]) for (const [a, b, at] of [[88, 168, 0], [168, 82, .24]]) tone(c, o, t + at, { type: 'sawtooth', from: a, to: b, length: .34, peak: .16, attack: .1, detune: d }); hiss(c, o, t, { from: 500, to: 1700, length: .5, peak: .16, attack: .2, q: 1.5 });
  },
  clash(c, o, t) { hiss(c, o, t, { from: 4200, to: 900, length: .45, peak: .5, attack: .003, q: .7 }); tone(c, o, t, { type: 'square', from: 190, to: 74, length: .4, peak: .12, attack: .003 }); tone(c, o, t, { type: 'sawtooth', from: 1480, to: 610, length: .22, peak: .07, attack: .003 }); },
  rise(c, o, t) { for (const f of [55, 82.4, 110]) tone(c, o, t, { type: 'sawtooth', from: f, to: f * 1.5, length: 1.1, peak: .06, attack: .6 }); hiss(c, o, t, { from: 200, to: 1800, length: 1.1, peak: .12, attack: .7 }); },
  lower(c, o, t) { for (const f of [82.4, 123, 165]) tone(c, o, t, { type: 'sawtooth', from: f, to: f / 1.5, length: .9, peak: .06, attack: .1 }); },
  tick(c, o, t) { tone(c, o, t, { type: 'square', from: 1700, to: 1500, length: .035, peak: .035, attack: .002 }); },
  press(c, o, t) { tone(c, o, t, { type: 'square', from: 880, to: 1180, length: .05, peak: .04, attack: .002 }); },
  arrive(c, o, t) { [523, 784, 1046].forEach((f, i) => tone(c, o, t + i * .09, { type: 'triangle', from: f, length: .35, peak: .09 })); }
};
const LOUD = { jump: 1, open: 5, close: 11, blade: 2.2, clash: 5, rise: 4, lower: 4.5, tick: 13, press: 13, arrive: 3 }; // evens out how loud they seem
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
  if (!ctx) { ctx = new Ctx({ latencyHint: 'interactive' }); const c = chain(ctx, level()); out = c.input; wet = c.master; space = ambience(); }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume(); return true;
}
const last = {};
function play(name, gap = 60) { if (!ctx || !on || document.hidden || ctx.state !== 'running') return; const n = performance.now(); if (n - (last[name] ?? -1e9) < gap) return; last[name] = n; sound(name, ctx, out, ctx.currentTime + .01); }
function ambience() { // the far-off drone of a ship's bridge
  const g = ctx.createGain(), f = ctx.createBiquadFilter(), s = ctx.createBufferSource(); g.gain.value = .0001; g.gain.exponentialRampToValueAtTime(.05, ctx.currentTime + 6); f.type = 'lowpass'; f.frequency.value = 210; f.connect(g).connect(out);
  for (const [hz, v] of [[41.2, .8], [55, .5], [61.7, .35], [110.4, .12]]) { const o = ctx.createOscillator(), a = ctx.createGain(), l = ctx.createOscillator(), d = ctx.createGain(); o.frequency.value = hz; a.gain.value = v; l.frequency.value = .03 + hz / 3000; d.gain.value = v * .4; l.connect(d).connect(a.gain); o.connect(a).connect(f); o.start(); l.start(); }
  s.buffer = noiseOf(ctx); s.loop = true; const n = ctx.createGain(); n.gain.value = .25; s.connect(n).connect(f); s.start(); return g;
}
function startHum() { // held while the lightsaber slider is dragged
  if (hum || !wake()) return; const g = ctx.createGain(), f = ctx.createBiquadFilter(), parts = [92, 93.1, 184.6].map((hz, i) => { const o = ctx.createOscillator(); o.type = i < 2 ? 'sawtooth' : 'sine'; o.frequency.value = hz; o.connect(f); o.start(); return [o, hz]; });
  f.type = 'lowpass'; f.frequency.value = 460; f.connect(g).connect(out); g.gain.value = .0001; g.gain.exponentialRampToValueAtTime(.12, ctx.currentTime + .12); hum = { g, f, parts, x: null, t: 0 };
}
function swing(x) { if (!hum) return; const n = performance.now(), v = hum.x == null ? 0 : Math.min(1, Math.abs(x - hum.x) / Math.max(8, n - hum.t) / 1.6); hum.x = x; hum.t = n; const t = ctx.currentTime; for (const [o, hz] of hum.parts) { o.frequency.setTargetAtTime(hz * (1 + v * .55), t, .03); o.frequency.setTargetAtTime(hz, t + .1, .12); } hum.f.frequency.setTargetAtTime(460 + v * 1500, t, .03); hum.f.frequency.setTargetAtTime(460, t + .1, .12); }
function stopHum() { if (!hum) return; const h = hum, t = ctx.currentTime; hum = null; h.g.gain.setTargetAtTime(.0001, t, .06); for (const [o] of h.parts) o.stop(t + .5); }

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
}, names: Object.keys(FX), state: () => ({ on, volume, context: ctx?.state || 'not started', hum: !!hum }) };
})();
