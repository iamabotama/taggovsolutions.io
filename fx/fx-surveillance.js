/*!
 * TEGEX background effect: surveillance
 * Standalone module. It draws a subtle animated canvas behind the content of any
 * element marked data-fx="surveillance". Nothing else on the page depends on it.
 *
 *   Remove from one section:  delete that section's data-fx="surveillance" attribute.
 *   Remove everywhere:        delete this file's <script> tag.
 *   Turn all effects off:     set TEGEX_CONFIG.backgroundEffects = false.
 *
 * Optional tuning attributes on the section:
 *   data-fx-opacity="1"   overall strength (0.5 = half as visible)
 *   data-fx-density="1"   how often things appear
 *   data-fx-avoid="h2,p"  CSS selector for content the effect should keep clear of
 *   data-fx-x="0.76" data-fx-y="0.58"  radar centre, as a fraction of the section
 *   data-fx-r="0.5"   radar radius, as a fraction of the section's longer side
 *   data-fx-x-sm / data-fx-y-sm   radar centre on narrow screens (under 700px wide)
 * It does not run for visitors who ask for reduced motion, pauses when the section
 * is off screen or the tab is hidden, and stays blank on light backgrounds.
 */
(function () {
  'use strict';
  var NAME = 'surveillance';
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
  const MEDIA = 'img,picture,figure,video';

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
      ctx, host, W: 0, H: 0, avoid: [], media: [], vt: 0, vb: 0,
      opacity: num(host.dataset.fxOpacity, 1), density: num(host.dataset.fxDensity, 1),
      C: (rgb, a) => 'rgba(' + rgb + ',' + clamp(a * S.opacity) + ')',
      blocked: (x, y, pad = 0) => S.avoid.some(r => x > r.l - pad && x < r.r + pad && y > r.t - pad && y < r.b + pad),
      blockedRect: (l, t, r, b) => S.avoid.some(a => l < a.r && r > a.l && t < a.b && b > a.t),
      // photos only: content the effect must never sit behind, since it would be invisible there
      blockedMedia: (x, y, pad = 0) => S.media.some(r => x > r.l - pad && x < r.r + pad && y > r.t - pad && y < r.b + pad),
      blockedRectMedia: (l, t, r, b) => S.media.some(a => l < a.r && r > a.l && t < a.b && b > a.t),
      // the part of the section currently on screen (vt..vb, in section coordinates)
      onScreen: (y, pad = 0) => y > S.vt + pad && y < S.vb - pad,
      screenY: (m = 0) => { const t = S.vt + m, b = S.vb - m; return b > t ? rand(t, b) : rand(S.vt, S.vb); }
    };
    const fx = createEffect(S);
    let active = isDarkBackground(host), visible = false, raf = 0, last = 0;

    function rects(sel) {
      const hr = host.getBoundingClientRect();
      return Array.prototype.map.call(host.querySelectorAll(sel), el => {
        const r = el.getBoundingClientRect();
        return { l: r.left - hr.left, t: r.top - hr.top, r: r.right - hr.left, b: r.bottom - hr.top };
      }).filter(r => r.r > r.l && r.b > r.t);
    }
    function measureAvoid() { S.avoid = rects(host.dataset.fxAvoid || AVOID); S.media = rects(MEDIA); }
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
      const hr = host.getBoundingClientRect();
      S.vt = clamp(topInset() - hr.top, 0, S.H); S.vb = clamp(window.innerHeight - hr.top, 0, S.H);
      fx.update(dt);
      ctx.clearRect(0, 0, S.W, S.H);
      fx.draw();
      raf = requestAnimationFrame(frame);
    }
    // a fixed or sticky site header covers the top of the screen; keep effects below it
    let headerEl;
    function topInset() {
      if (headerEl === undefined) headerEl = document.querySelector('body > header, .site-header') || null;
      if (!headerEl) return 0;
      const pos = getComputedStyle(headerEl).position;
      return pos === 'fixed' || pos === 'sticky' ? clamp(headerEl.getBoundingClientRect().bottom, 0, 200) : 0;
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
    const { ctx, host } = S;
    const SCAN = '200,215,235';
    const radar = { cx: 0, cy: 0, R: 0, ang: -Math.PI / 2, period: 9 };
    const fx = num(host.dataset.fxX, 0.76), fy = num(host.dataset.fxY, 0.58), fr = num(host.dataset.fxR, 0.5);
    const fxs = num(host.dataset.fxXSm, fx), fys = num(host.dataset.fxYSm, fy);
    let contacts = [], pings = [], sonars = [], tSonar = 2.5, tContact = 0;
    const norm = a => ((a % TAU) + TAU) % TAU;

    const pos = c => [radar.cx + Math.cos(c.a) * c.rf * radar.R, radar.cy + Math.sin(c.a) * c.rf * radar.R];
    const visible = c => { const [x, y] = pos(c); return x > 8 && x < S.W - 8 && S.onScreen(y, 16) && !S.blockedMedia(x, y, 12); };

    // A contact is hidden until the sweep passes over it, then it blips and fades,
    // like an old sonar scope. New contacts are only placed where the viewer can see them.
    function spawnContact() {
      for (let i = 0; i < 30; i++) {
        const c = { rf: rand(0.15, 0.97), a: rand(0, TAU), va: rand(-0.015, 0.015), vr: rand(-0.004, 0.004),
          age: 0, life: rand(20, 45), paint: 0, seen: false,
          label: Math.random() < 0.4 ? 'TRK-' + String(Math.floor(rand(1, 99))).padStart(2, '0') : null };
        if (visible(c)) { contacts.push(c); return; }
      }
    }

    function layout() {
      const narrow = S.W < 700;
      radar.cx = S.W * (narrow ? fxs : fx); radar.cy = S.H * (narrow ? fys : fy);
      radar.R = Math.min(Math.max(S.W, S.H) * fr, 860);
      contacts = []; pings = []; sonars = [];
    }

    function update(dt) {
      const prev = radar.ang, step = TAU / radar.period * dt;
      radar.ang += step;
      for (const c of contacts) {
        c.age += dt; c.a += c.va * dt; c.rf += c.vr * dt;
        c.paint *= Math.exp(-dt / (radar.period * 0.45));
        if (norm(c.a - prev) < step) {
          c.paint = 1;
          const [x, y] = pos(c);
          if (!S.blockedMedia(x, y, 8)) pings.push({ x, y, t: 0, max: c.seen ? rand(22, 40) : rand(40, 60), first: !c.seen });
          c.seen = true;
        }
      }
      // drop contacts that died, drifted off the scope, or scrolled away unseen
      contacts = contacts.filter(c => c.age < c.life && c.rf > 0.1 && c.rf < 1.02 && (c.paint > 0.05 || visible(c)));
      tContact -= dt;
      if (tContact <= 0 && contacts.length < Math.round(7 * S.density)) { spawnContact(); tContact = rand(1, 3); }
      for (const p of pings) p.t += dt / 1.7;
      pings = pings.filter(p => p.t < 1);
      tSonar -= dt * S.density;
      if (tSonar <= 0) {
        tSonar = rand(6, 12);
        for (let i = 0; i < 12; i++) {
          const x = rand(S.W * 0.05, S.W * 0.95), y = S.screenY(60);
          if (!S.blocked(x, y, 40) && !S.blockedMedia(x, y, 80)) { sonars.push({ x, y, t: 0, max: rand(160, 280) }); break; }
        }
      }
      for (const s of sonars) s.t += dt;
      sonars = sonars.filter(s => s.t < 4.6);
    }

    function drawRadar() {
      const { cx, cy, R, ang } = radar;
      ctx.lineWidth = 1;
      ctx.strokeStyle = S.C(STEEL, 0.06);
      ctx.beginPath();
      for (let k = 1; k <= 4; k++) { ctx.moveTo(cx + R * k / 4, cy); ctx.arc(cx, cy, R * k / 4, 0, TAU); }
      ctx.stroke();
      ctx.strokeStyle = S.C(STEEL, 0.03);
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = i * TAU / 12;
        ctx.moveTo(cx + Math.cos(a) * R * 0.06, cy + Math.sin(a) * R * 0.06);
        ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      }
      ctx.stroke();
      ctx.strokeStyle = S.C(STEEL, 0.06);
      ctx.beginPath();
      for (let i = 0; i < 72; i++) {
        const a = i * TAU / 72, l = i % 6 === 0 ? 10 : 4;
        ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        ctx.lineTo(cx + Math.cos(a) * (R - l), cy + Math.sin(a) * (R - l));
      }
      ctx.stroke();
      const N = 30, span = 0.95;
      for (let i = 0; i < N; i++) {
        const a0 = ang - span * (i + 1) / N, a1 = ang - span * i / N;
        ctx.fillStyle = S.C(STEEL, 0.035 * Math.pow(1 - i / N, 2));
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a1 + 0.003); ctx.closePath(); ctx.fill();
      }
      const ex = cx + Math.cos(ang) * R, ey = cy + Math.sin(ang) * R;
      const g = ctx.createLinearGradient(cx, cy, ex, ey);
      g.addColorStop(0, S.C(STEEL, 0.03)); g.addColorStop(0.45, S.C(STEEL, 0.16)); g.addColorStop(1, S.C(STEEL, 0.04));
      ctx.strokeStyle = g; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
    }

    function draw() {
      drawRadar();
      ctx.lineWidth = 1;
      for (const p of pings) {
        const r = easeOut(p.t) * p.max, a = (p.first ? 0.34 : 0.24) * Math.pow(1 - p.t, 2);
        ctx.strokeStyle = S.C(GOLD, a); ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.stroke();
        ctx.strokeStyle = S.C(GOLD, a * 0.5); ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, 0, TAU); ctx.stroke();
      }
      for (const s of sonars) {
        for (const d of [0, 0.5, 1.0]) {
          const p = (s.t - d) / 3.4; if (p < 0 || p > 1) continue;
          ctx.strokeStyle = S.C(STEEL, 0.09 * Math.pow(1 - p, 1.6));
          ctx.beginPath(); ctx.arc(s.x, s.y, easeOut(p) * s.max, 0, TAU); ctx.stroke();
        }
        if (s.t < 0.6) { ctx.fillStyle = S.C(SCAN, 0.35 * (1 - s.t / 0.6)); ctx.fillRect(s.x - 1, s.y - 1, 2, 2); }
      }
      ctx.font = MONO; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      for (const c of contacts) {
        const a = clamp((c.life - c.age) / 2) * 0.75 * c.paint;
        if (a < 0.01) continue;
        const [x, y] = pos(c);
        ctx.fillStyle = S.C(GOLD, 0.16 * a); ctx.beginPath(); ctx.arc(x, y, 5.5, 0, TAU); ctx.fill();
        ctx.fillStyle = S.C(GOLD_HI, a); ctx.beginPath(); ctx.arc(x, y, 1.6, 0, TAU); ctx.fill();
        if (c.label && c.paint > 0.15 && !S.blockedRect(x + 4, y - 14, x + 60, y)) {
          ctx.fillStyle = S.C(GRAY, 0.38 * a); ctx.fillText(c.label, x + 8, y - 7);
        }
      }
    }
    return { layout, update, draw };
  }

  Array.prototype.forEach.call(hosts, mount);
})();
