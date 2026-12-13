/*!
 * TEGEX background effect: blueprint
 * Standalone module. It draws a subtle animated canvas behind the content of any
 * element marked data-fx="blueprint": faint floor plans that draw themselves line
 * by line on a drafting grid, with a few gold points at the doors. A building plan
 * stands for all three service lines (security posts, offices, building systems).
 * Nothing else on the page depends on it.
 *
 *   Remove from one section:  delete that section's data-fx="blueprint" attribute.
 *   Remove everywhere:        delete this file's <script> tag.
 *   Turn all effects off:     set TEGEX_CONFIG.backgroundEffects = false.
 *
 * Optional tuning attributes on the section:
 *   data-fx-opacity="1"   overall strength (0.5 = half as visible)
 *   data-fx-density="1"   how many plans are on screen at once
 *   data-fx-speed="1"     drawing speed (0.5 = half speed)
 *   data-fx-grid="0"      hide the background drafting grid
 *   data-fx-avoid="h2,p"  CSS selector for content the plans should try to keep clear of
 * It does not run for visitors who ask for reduced motion, pauses when the section
 * is off screen or the tab is hidden, and stays blank on light backgrounds.
 */
(function () {
  'use strict';
  var NAME = 'blueprint';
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
      get opacity() { return num(host.dataset.fxOpacity, 1); }, get density() { return num(host.dataset.fxDensity, 1); },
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
    const G = 20;                                   // drawing grid, in pixels
    const snap = v => Math.round(v / G) * G;
    const ROOMS = ['LOBBY', 'OFFICE', 'RECORDS', 'POST 1', 'MECH', 'STORAGE', 'CONF', 'RECEPTION', 'ELEC', 'SUPPLY', 'CLINIC', 'OPS', 'INTAKE', 'CUSTODIAL'];
    let plans = [], tNext = 0.4;

    // One plan is a small floor plan: outer walls, a few rooms, doors, two
    // dimension lines and room labels. It is drawn line by line, holds, then fades.
    function makePlan() {
      const narrow = S.W < 700;
      const w = snap(narrow ? rand(200, 260) : rand(300, 460)), h = snap(narrow ? rand(140, 200) : rand(200, 300));
      const top = S.vt + 30, bottom = S.vb - h - 14;
      if (bottom <= top || S.W < w + 40) return null;
      let x = 0, y = 0, ok = false;
      for (let pass = 0; pass < 2 && !ok; pass++) {
        for (let i = 0; i < 24 && !ok; i++) {
          x = snap(rand(20, S.W - w - 20)); y = snap(rand(top, bottom));
          if (S.blockedRectMedia(x - 24, y - 24, x + w + 12, y + h + 12)) continue;
          if (plans.some(p => x < p.x + p.w + 40 && x + w + 40 > p.x && y < p.y + p.h + 40 && y + h + 40 > p.y)) continue;
          if (pass === 0 && S.blockedRect(x, y, x + w, y + h)) continue;   // first try clear of text, then allow behind it
          ok = true;
        }
      }
      if (!ok) return null;

      const items = [];
      let t = 0;
      const line = (x1, y1, x2, y2, a, speed = 260) => {
        const dur = Math.max(0.25, Math.hypot(x2 - x1, y2 - y1) / speed);
        items.push({ k: 'line', x1, y1, x2, y2, a, t0: t, dur }); t += dur * 0.55;
      };
      // outer walls: two parallel lines, drawn as one continuous loop
      const wall = 0.13, o = 4;
      line(x, y, x + w, y, wall); line(x + w, y, x + w, y + h, wall); line(x + w, y + h, x, y + h, wall); line(x, y + h, x, y, wall);
      line(x + o, y + o, x + w - o, y + o, wall * 0.6); line(x + w - o, y + o, x + w - o, y + h - o, wall * 0.6);
      line(x + w - o, y + h - o, x + o, y + h - o, wall * 0.6); line(x + o, y + h - o, x + o, y + o, wall * 0.6);

      // rooms: split the largest room until there are enough
      let rooms = [{ x, y, w, h }];
      const want = Math.round(rand(narrow ? 3 : 4, narrow ? 4 : 6)), MIN = 60, doors = [];
      for (let guard = 0; rooms.length < want && guard < 20; guard++) {
        rooms.sort((a, b) => b.w * b.h - a.w * a.h);
        const r = rooms[0], vertical = r.w >= r.h;
        const span = vertical ? r.w : r.h;
        if (span < MIN * 2) break;
        const cut = snap(clamp(span * rand(0.35, 0.65), MIN, span - MIN));
        const len = vertical ? r.h : r.w, D = 22;
        const d0 = len > D + 30 ? snap(rand(14, len - D - 14)) : -1;          // where the door gap starts
        const seg = (a, b) => { if (b - a > 2) vertical ? line(r.x + cut, r.y + a, r.x + cut, r.y + b, 0.1) : line(r.x + a, r.y + cut, r.x + b, r.y + cut, 0.1); };
        if (d0 < 0) seg(0, len); else {
          seg(0, d0); seg(d0 + D, len);
          const hx = vertical ? r.x + cut : r.x + d0, hy = vertical ? r.y + d0 : r.y + cut;   // hinge
          doors.push({ hx, hy, vertical, D });
        }
        rooms.shift();
        if (vertical) rooms.push({ x: r.x, y: r.y, w: cut, h: r.h }, { x: r.x + cut, y: r.y, w: r.w - cut, h: r.h });
        else rooms.push({ x: r.x, y: r.y, w: r.w, h: cut }, { x: r.x, y: r.y + cut, w: r.w, h: r.h - cut });
      }
      // doors: the open leaf and its swing arc
      for (const d of doors) {
        if (d.vertical) {
          items.push({ k: 'line', x1: d.hx, y1: d.hy, x2: d.hx + d.D, y2: d.hy, a: 0.1, t0: t, dur: 0.3 });
          items.push({ k: 'arc', cx: d.hx, cy: d.hy, r: d.D, a0: 0, a1: Math.PI / 2, a: 0.07, t0: t + 0.2, dur: 0.5 });
        } else {
          items.push({ k: 'line', x1: d.hx, y1: d.hy, x2: d.hx, y2: d.hy + d.D, a: 0.1, t0: t, dur: 0.3 });
          items.push({ k: 'arc', cx: d.hx, cy: d.hy, r: d.D, a0: Math.PI / 2, a1: 0, a: 0.07, t0: t + 0.2, dur: 0.5 });
        }
        t += 0.3;
      }
      // dimension lines above and to the left, with end ticks and a length in feet
      const feet = px => Math.round(px / 5) + "'-0\"";
      const dy = y - 12, dx = x - 12;
      items.push({ k: 'line', x1: x, y1: dy, x2: x + w, y2: dy, a: 0.07, t0: t, dur: 0.7 });
      items.push({ k: 'line', x1: dx, y1: y, x2: dx, y2: y + h, a: 0.07, t0: t + 0.3, dur: 0.6 });
      for (const [tx, ty] of [[x, dy], [x + w, dy], [dx, y], [dx, y + h]])
        items.push({ k: 'line', x1: tx - 3, y1: ty + 3, x2: tx + 3, y2: ty - 3, a: 0.1, t0: t + 0.7, dur: 0.2 });
      items.push({ k: 'text', x: x + w / 2, y: dy - 7, s: feet(w), a: 0.2, t0: t + 0.8 });
      t += 1.1;
      // room labels, largest rooms first; skipped where they would sit under page text
      const names = ROOMS.slice().sort(() => Math.random() - 0.5);
      rooms.sort((a, b) => b.w * b.h - a.w * a.h).forEach((r, i) => {
        if (r.w < 70 || r.h < 44) return;
        items.push({ k: 'text', x: r.x + r.w / 2, y: r.y + r.h / 2, s: names[i % names.length], a: 0.22, t0: t + i * 0.25, room: true });
      });
      t += rooms.length * 0.25;
      // gold points at a few doors: the places people work, watch and maintain
      const nodes = doors.sort(() => Math.random() - 0.5).slice(0, Math.min(3, doors.length)).map((d, i) => ({
        x: d.vertical ? d.hx : d.hx + d.D / 2, y: d.vertical ? d.hy + d.D / 2 : d.hy, t0: t + 0.4 + i * 0.7, next: rand(3, 8), ping: -1
      }));
      return { x, y, w, h, items, nodes, age: 0, drawn: t + 1.4, hold: rand(9, 14), fade: 3 };
    }

    function layout() { plans = []; tNext = 0.4; }

    function update(dt) {
      dt *= num(host.dataset.fxSpeed, 1);
      for (const p of plans) {
        p.age += dt;
        for (const n of p.nodes) {
          if (p.age < n.t0) continue;
          if (n.ping < 0 && p.age - n.t0 < dt * 1.5) n.ping = 0;            // first appearance
          n.next -= dt;
          if (n.next <= 0) { n.next = rand(5, 11); n.ping = 0; }
          if (n.ping >= 0) { n.ping += dt / 1.6; if (n.ping > 1) n.ping = -1; }
        }
      }
      // drop plans that finished, or that scrolled out of view
      plans = plans.filter(p => p.age < p.drawn + p.hold + p.fade && p.y + p.h > S.vt - 40 && p.y < S.vb + 40);
      tNext -= dt;
      const max = Math.max(1, Math.round((S.W < 700 ? 1 : 2) * S.density));
      if (tNext <= 0 && plans.length < max) {
        const p = makePlan();
        if (p) plans.push(p);
        tNext = p ? rand(3.5, 6.5) / Math.max(0.3, S.density) : 1;
      }
    }

    function drawGrid() {
      const y0 = Math.floor(S.vt / G) * G, y1 = S.vb;
      for (const major of [false, true]) {
        ctx.strokeStyle = S.C(STEEL, major ? 0.035 : 0.016);
        ctx.beginPath();
        for (let gx = 0, i = 0; gx <= S.W; gx += G, i++) if ((i % 5 === 0) === major) { ctx.moveTo(gx + 0.5, y0); ctx.lineTo(gx + 0.5, y1); }
        for (let gy = y0; gy <= y1; gy += G) if ((Math.round(gy / G) % 5 === 0) === major) { ctx.moveTo(0, gy + 0.5); ctx.lineTo(S.W, gy + 0.5); }
        ctx.stroke();
      }
    }

    function draw() {
      ctx.lineWidth = 1;
      if (host.dataset.fxGrid !== '0') drawGrid();
      ctx.font = MONO; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      for (const p of plans) {
        const out = p.age - p.drawn - p.hold, f = out > 0 ? clamp(1 - out / p.fade) : 1;
        for (const it of p.items) {
          const q = (p.age - it.t0) / (it.dur || 0.8);
          if (q <= 0) continue;
          const e = easeOut(clamp(q));
          if (it.k === 'line') {
            const ex = it.x1 + (it.x2 - it.x1) * e, ey = it.y1 + (it.y2 - it.y1) * e;
            ctx.strokeStyle = S.C(STEEL, it.a * f);
            ctx.beginPath(); ctx.moveTo(it.x1 + 0.5, it.y1 + 0.5); ctx.lineTo(ex + 0.5, ey + 0.5); ctx.stroke();
            if (q < 1) { ctx.fillStyle = S.C(WHITE, 0.4 * f); ctx.fillRect(ex - 0.5, ey - 0.5, 2, 2); }   // the pen tip
          } else if (it.k === 'arc') {
            ctx.strokeStyle = S.C(STEEL, it.a * f);
            ctx.beginPath(); ctx.arc(it.cx + 0.5, it.cy + 0.5, it.r, it.a0, it.a0 + (it.a1 - it.a0) * e, it.a1 < it.a0); ctx.stroke();
          } else if (!it.room || !S.blockedRect(it.x - 34, it.y - 8, it.x + 34, it.y + 8)) {
            ctx.fillStyle = S.C(GRAY, it.a * f * clamp(q)); ctx.fillText(it.s, it.x, it.y);
          }
        }
        for (const n of p.nodes) {
          const q = clamp((p.age - n.t0) / 0.6);
          if (q <= 0) continue;
          ctx.fillStyle = S.C(GOLD, 0.14 * q * f); ctx.beginPath(); ctx.arc(n.x, n.y, 5.5, 0, TAU); ctx.fill();
          ctx.fillStyle = S.C(GOLD_HI, 0.7 * q * f); ctx.beginPath(); ctx.arc(n.x, n.y, 1.6, 0, TAU); ctx.fill();
          if (n.ping >= 0) {
            ctx.strokeStyle = S.C(GOLD, 0.26 * Math.pow(1 - n.ping, 2) * f);
            ctx.beginPath(); ctx.arc(n.x, n.y, easeOut(n.ping) * 26, 0, TAU); ctx.stroke();
          }
        }
      }
    }
    return { layout, update, draw };
  }

  Array.prototype.forEach.call(hosts, mount);
})();
