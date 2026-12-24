/* Galactic Atlas: which layout is showing. The same rules as the media queries at the end of style.css.
   sheet = upright phone or tablet, details slide up from the bottom; short = phone on its side; otherwise details stand on the right. */
window.View = (() => {
  const is = q => { const m = matchMedia(q); return () => m.matches; }, $ = s => document.querySelector(s);
  const sheet = is('(max-width: 900px) and (orientation: portrait)'), short = is('(max-height: 500px) and (orientation: landscape)'), phone = is('(max-width: 600px) and (orientation: portrait)');
  const touch = is('(hover: none), (pointer: coarse)'), compact = () => innerWidth <= 1200 || short();
  const time = () => $('#time').offsetHeight, side = () => short() ? Math.min(innerWidth * .46, 360) : innerWidth <= 1200 ? 350 : innerWidth >= 1800 ? 460 : 390;
  const left = () => $('#layerBody').hidden || short() ? 20 : 250;
  // Free part of the map while details are open
  const pad = () => sheet() ? { top: 104, bottom: innerHeight * .42 + (phone() ? 76 : time() + 24), left: 0, right: 0 } : { top: short() ? 54 : 70, bottom: short() ? 70 : time() + 24, left: left(), right: side() + 20 };
  // The whole galaxy, before anything is opened
  const start = () => ({ top: sheet() ? 110 : short() ? 50 : 60, bottom: time() + 20, left: 5, right: 5 });
  const measure = () => document.documentElement.style.setProperty('--time', time() + 'px');
  new ResizeObserver(measure).observe($('#time')); measure();

  /* The bottom sheet: tap the grip, or drag it up for more and down for less */
  const panel = $('#panel'); let from = null, dragged = false;
  panel.addEventListener('pointerdown', e => { if (e.target.closest('.grip')) { from = e.clientY; dragged = false; e.target.setPointerCapture?.(e.pointerId); } });
  panel.addEventListener('pointerup', e => {
    if (from === null) return; const by = e.clientY - from; from = null; if (Math.abs(by) < 24) return; dragged = true;
    if (by < 0) panel.classList.add('tall'); else if (panel.classList.contains('tall')) panel.classList.remove('tall'); else panel.querySelector('[data-close]').click();
  });
  panel.addEventListener('pointercancel', () => { from = null; });
  panel.addEventListener('click', e => { if (!e.target.closest('.grip')) return; if (!dragged) panel.classList.toggle('tall'); dragged = false; });
  return { sheet, short, phone, touch, compact, pad, start };
})();
