/*!
 * TEGEX background effect: ballistics
 * Standalone module. It draws a subtle animated canvas behind the content of any
 * element marked data-fx="ballistics". Nothing else on the page depends on it.
 *
 *   Remove from one section:  delete that section's data-fx="ballistics" attribute.
 *   Remove everywhere:        delete this file's <script> tag.
 *   Turn all effects off:     set TEGEX_CONFIG.backgroundEffects = false.
 *
 * Optional tuning attributes on the section:
 *   data-fx-opacity="1"   overall strength (0.5 = half as visible)
 *   data-fx-density="1"   how often things appear
 *   data-fx-avoid="h2,p"  CSS selector for content the effect should keep clear of
 *   data-fx-ruler="false"  hide the rangefinder ruler along the bottom edge
 * It does not run for visitors who ask for reduced motion, pauses when the section
 * is off screen or the tab is hidden, and stays blank on light backgrounds.
 */
(function () {
  'use strict';
  var NAME = 'ballistics';
  var cfg = window.TEGEX_CONFIG || {};
  if (cfg.backgroundEffects === false) return;
  if (!window.ResizeObserver || !window.IntersectionObserver || !window.requestAnimationFrame) return;
  var hosts = document.querySelectorAll('[data-fx="' + NAME + '"]');
  if (!hosts.length) return;
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const easeOut = p => 1 - Math.pow(1 - p, 3);
  const num = (v, d) => { v = parseFloat(v); return isFinite(v) ? v : d; };
  const GOLD = '190,144,66', GOLD_HI = '232,198,132', GRAY = '167,169,172', STEEL = '150,170,200', WHITE = '255,238,205';
  const MONO = '10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  const AVOID = 'h1,h2,h3,p,span,.btn,img,figure';

  function isDarkBackground(el) {
    for (; el && el !== document.documentElement; el = el.parentElement) {
      const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
      if (m && (m.length < 4 || +m[3] > 0.5)) return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255 < 0.4;
    }
    return false;
  }

  function mount(host) {
    const canvas = document.createElement('canvas');
    canvas.className = 'fx-canvas fx-canvas--' + NAME;
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, { position: 'absolute', top: '0', left: '0', width: '100%', height: '100%',
      pointerEvents: 'none', zIndex: '-1', display: 'block' });
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.style.isolation = 'isolate';          // keeps the canvas behind this section's content only
    host.insertBefore(canvas, host.firstChild);

    const S = {
      ctx, host, W: 0, H: 0, avoid: [],
      opacity: num(host.dataset.fxOpacity, 1), density: num(host.dataset.fxDensity, 1),
      C: (rgb, a) => 'rgba(' + rgb + ',' + clamp(a * S.opacity) + ')',
      blocked: (x, y, pad = 0) => S.avoid.some(r => x > r.l - pad && x < r.r + pad && y > r.t - pad && y < r.b + pad),
      blockedRect: (l, t, r, b) => S.avoid.some(a => l < a.r && r > a.l && t < a.b && b > a.t)
    };
    const fx = createEffect(S);
    let active = isDarkBackground(host), visible = false, raf = 0, last = 0;

    function measureAvoid() {
      const hr = host.getBoundingClientRect();
      S.avoid = Array.prototype.map.call(host.querySelectorAll(host.dataset.fxAvoid || AVOID), el => {
        const r = el.getBoundingClientRect();
        return { l: r.left - hr.left, t: r.top - hr.top, r: r.right - hr.left, b: r.bottom - hr.top };
      }).filter(r => r.r > r.l && r.b > r.t);
    }
    function measure() {
      const r = host.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!r.width || !r.height) return;
      S.W = r.width; S.H = r.height;
      canvas.width = Math.round(S.W * dpr); canvas.height = Math.round(S.H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      measureAvoid(); fx.layout();
    }
    function frame(t) {
      raf = 0;
      if (!visible || document.hidden || !active || (reduce && reduce.matches) || !S.W) { ctx.clearRect(0, 0, S.W, S.H); return; }
      const dt = Math.min(0.05, (t - (last || t)) / 1000);
      last = t;
      fx.update(dt);
      ctx.clearRect(0, 0, S.W, S.H);
      fx.draw();
      raf = requestAnimationFrame(frame);
    }
    function start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }

    new ResizeObserver(measure).observe(host);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureAvoid);
    new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible) start(); }).observe(host);
    new MutationObserver(() => { active = isDarkBackground(host); start(); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
    if (reduce && reduce.addEventListener) reduce.addEventListener('change', start);
  }

  /* ======================= the effect itself ======================= */
  function createEffect(S) {
    const { ctx } = S;
    let tracers = [], reticles = [], tTracer = 0.6, tReticle = 1.2;
    const ruler = { x: 0, tx: 0, a: 0, label: '' };
    const showRuler = S.host.dataset.fxRuler !== 'false';
    const line = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };

    function spawnTracer() {
      const fromLeft = Math.random() < 0.6;
      const ang = rand(-0.2, 0.2) + (fromLeft ? 0 : Math.PI);
      tracers.push({ x0: fromLeft ? -10 : S.W + 10, y0: rand(S.H * 0.08, S.H * 0.92),
        dx: Math.cos(ang), dy: Math.sin(ang), len: Math.hypot(S.W, S.H) + 60,
        head: 0, speed: rand(1500, 2500), trail: rand(140, 280), bright: rand(0.55, 1), done: false, fade: 0 });
    }
    function spawnReticle() {
      if (reticles.length >= 2) return;
      for (let i = 0; i < 24; i++) {
        const x = rand(S.W * 0.04, S.W * 0.92), y = rand(S.H * 0.08, S.H * 0.88);
        // keep the reticle, brackets and readout clear of text and photos
        if (S.blockedRect(x - 55, y - 55, x + 150, y + 55)) continue;
        if (reticles.some(r => Math.hypot(r.x - x, r.y - y) < 220)) continue;
        const hold = rand(2.4, 3.8);
        reticles.push({ x, y, r: rand(18, 28), t: 0, holdEnd: 1.4 + hold, total: 2.3 + hold,
          range: Math.round(rand(180, 1480)), az: rand(0, 360), type: Math.random() < 0.5 ? 0 : 1, shown: '0000' });
        return;
      }
    }
    function layout() { tracers = []; reticles = []; }

    function update(dt) {
      tTracer -= dt * S.density;
      if (tTracer <= 0) { spawnTracer(); tTracer = Math.random() < 0.2 ? rand(0.07, 0.16) : rand(1.4, 4); }
      tReticle -= dt * S.density;
      if (tReticle <= 0) { spawnReticle(); tReticle = rand(3.5, 7); }
      for (const t of tracers) {
        if (!t.done) { t.head += t.speed * dt; if (t.head - t.trail > t.len) t.done = true; }
        else t.fade += dt / 1.4;
      }
      tracers = tracers.filter(t => t.fade < 1);
      for (const r of reticles) {
        r.t += dt;
        r.shown = String(Math.round(r.range * easeOut(clamp((r.t - 0.9) / 0.7)))).padStart(4, '0');
      }
      reticles = reticles.filter(r => r.t < r.total);
      const act = reticles.filter(r => r.t > 0.6 && r.t < r.holdEnd).pop();
      if (act) { if (ruler.a === 0) ruler.x = act.x; ruler.tx = act.x; ruler.label = act.shown; ruler.a = Math.min(1, ruler.a + dt * 2); }
      else ruler.a = Math.max(0, ruler.a - dt * 1.2);
      ruler.x += (ruler.tx - ruler.x) * Math.min(1, dt * 4);
    }

    function drawTracer(t) {
      const h = Math.min(t.head, t.len), tl = Math.max(0, t.head - t.trail);
      const hx = t.x0 + t.dx * h, hy = t.y0 + t.dy * h;
      ctx.lineWidth = 1;
      ctx.strokeStyle = S.C(GOLD, 0.05 * t.bright * (t.done ? 1 - t.fade : 1));
      line(t.x0, t.y0, hx, hy);
      if (!t.done && tl < h) {
        const tx = t.x0 + t.dx * tl, ty = t.y0 + t.dy * tl;
        const g = ctx.createLinearGradient(tx, ty, hx, hy);
        g.addColorStop(0, S.C(GOLD, 0)); g.addColorStop(0.8, S.C(GOLD, 0.32 * t.bright)); g.addColorStop(1, S.C(GOLD_HI, 0.75 * t.bright));
        ctx.strokeStyle = g; line(tx, ty, hx, hy);
        if (t.head < t.len) { ctx.fillStyle = S.C(WHITE, 0.85 * t.bright); ctx.fillRect(hx - 0.75, hy - 0.75, 1.5, 1.5); }
      }
    }
    function envelope(r) {
      if (r.t < 0.5) return easeOut(r.t / 0.5);
      if (r.t > r.holdEnd) return 1 - easeOut(clamp((r.t - r.holdEnd) / 0.9));
      return 1;
    }
    function drawReticle(r) {
      const A = envelope(r); if (A <= 0) return;
      const x = Math.round(r.x) + 0.5, y = Math.round(r.y) + 0.5, R = r.r;
      const p = easeOut(clamp((r.t - 0.2) / 1.0));
      ctx.lineWidth = 1;
      ctx.strokeStyle = S.C(GRAY, 0.32 * A);
      ctx.beginPath();
      if (r.type === 0) { ctx.moveTo(x + R, y); ctx.arc(x, y, R, 0, TAU); }
      else for (let k = 0; k < 4; k++) {
        const a0 = k * Math.PI / 2 + 0.28;
        ctx.moveTo(x + Math.cos(a0) * R, y + Math.sin(a0) * R);
        ctx.arc(x, y, R, a0, a0 + Math.PI / 2 - 0.56);
      }
      const g = R * 0.3, L = R * 1.7;
      ctx.moveTo(x - L, y); ctx.lineTo(x - g, y); ctx.moveTo(x + g, y); ctx.lineTo(x + L, y);
      ctx.moveTo(x, y - L); ctx.lineTo(x, y - g); ctx.moveTo(x, y + g); ctx.lineTo(x, y + L);
      ctx.stroke();
      ctx.strokeStyle = S.C(GRAY, 0.22 * A);
      ctx.beginPath();
      for (let d = g + 4, i = 1; d < L; d += 5, i++) {
        const h = i % 3 === 0 ? 3 : 1.5;
        ctx.moveTo(x + d, y - h); ctx.lineTo(x + d, y + h);
        ctx.moveTo(x - d, y - h); ctx.lineTo(x - d, y + h);
        ctx.moveTo(x - h, y + d); ctx.lineTo(x + h, y + d);
      }
      ctx.stroke();
      ctx.fillStyle = S.C(GOLD_HI, 0.6 * A); ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
      const b = R * (2.8 - 1.45 * p), s = 6;
      ctx.strokeStyle = S.C(GOLD, (0.24 + 0.2 * p) * A);
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const cx = x + sx * b, cy = y + sy * b;
        ctx.moveTo(cx, cy - sy * s); ctx.lineTo(cx, cy); ctx.lineTo(cx - sx * s, cy);
      }
      ctx.stroke();
      if (r.t > 0.9) {
        const ra = A * clamp((r.t - 0.9) / 0.3);
        ctx.font = MONO; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
        ctx.fillStyle = S.C(GOLD_HI, 0.45 * ra);
        ctx.fillText('RNG ' + r.shown + 'M', x + b + 8, y - b);
        ctx.fillStyle = S.C(GRAY, 0.32 * ra);
        ctx.fillText('AZ ' + r.az.toFixed(1).padStart(5, '0') + '°', x + b + 8, y - b + 13);
      }
    }
    function drawRuler() {
      const y = Math.round(S.H - 26) + 0.5, x0 = 24, x1 = S.W - 24;
      ctx.lineWidth = 1; ctx.strokeStyle = S.C(GRAY, 0.08);
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y);
      for (let x = x0, i = 0; x <= x1; x += 12, i++) {
        const xx = Math.round(x) + 0.5, h = i % 5 === 0 ? 6 : 3;
        ctx.moveTo(xx, y); ctx.lineTo(xx, y - h);
      }
      ctx.stroke();
      if (ruler.a > 0) {
        const x = ruler.x;
        ctx.fillStyle = S.C(GOLD, 0.45 * ruler.a);
        ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x - 4, y - 14); ctx.lineTo(x + 4, y - 14); ctx.closePath(); ctx.fill();
        ctx.font = MONO; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillStyle = S.C(GOLD_HI, 0.32 * ruler.a); ctx.fillText(ruler.label + 'M', x, y - 17);
      }
    }
    function draw() {
      if (showRuler) drawRuler();
      for (const t of tracers) drawTracer(t);
      for (const r of reticles) drawReticle(r);
    }
    return { layout, update, draw };
  }

  Array.prototype.forEach.call(hosts, mount);
})();
