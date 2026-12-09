/*!
 * TEGEX background effect: cyber
 * Standalone module. It draws a subtle animated canvas behind the content of any
 * element marked data-fx="cyber". Nothing else on the page depends on it.
 *
 *   Remove from one section:  delete that section's data-fx="cyber" attribute.
 *   Remove everywhere:        delete this file's <script> tag.
 *   Turn all effects off:     set TEGEX_CONFIG.backgroundEffects = false.
 *
 * Optional tuning attributes on the section:
 *   data-fx-opacity="1"   overall strength (0.5 = half as visible)
 *   data-fx-density="1"   how often things appear
 *   data-fx-avoid="h2,p"  CSS selector for content the effect should keep clear of
 * It does not run for visitors who ask for reduced motion, pauses when the section
 * is off screen or the tab is hidden, and stays blank on light backgrounds.
 */
(function () {
  'use strict';
  var NAME = 'cyber';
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
  /* Everything sits on one fixed monospace grid, so characters never move.
     A sparse network of nodes lives on that grid. Packets travel the links; when one
     arrives, the node "decodes" it: hex or binary blooms in place around the node,
     or a hash string resolves from blur to sharp, verifies, then dissolves. Faint
     hex-dump fragments fade in and out elsewhere. Text areas are kept clear. */
  function createEffect(S) {
    const { ctx } = S;
    const FONT = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const HEX = '0123456789ABCDEF', BIN = '01';
    const pick = s => s[Math.floor(Math.random() * s.length)];
    let cw = 8, chH = 16, cols = 0, rows = 0;
    let cells = new Map(), nodes = [], edges = [], packets = [], hashes = [], occ = new Set();
    let tAmb = 0, tPk = 0.4;

    const cx = c => c * cw + cw / 2, cy = r => r * chH + chH / 2;
    const free = (c, r, pad = 2) => !S.blocked(cx(c), cy(r), pad);

    function layout() {
      ctx.font = FONT;
      cw = Math.ceil(ctx.measureText('0').width) + 1;
      cols = Math.floor(S.W / cw); rows = Math.floor(S.H / chH);
      cells.clear(); hashes = []; packets = []; occ.clear();
      buildGraph();
    }

    function buildGraph() {
      nodes = []; edges = [];
      const target = Math.max(6, Math.min(20, Math.round(S.W * S.H / 75000)));
      for (let tries = 0; nodes.length < target && tries < 1200; tries++) {
        const c = Math.floor(rand(3, cols - 3)), r = Math.floor(rand(2, rows - 2));
        const x = Math.round(cx(c)) + 0.5, y = Math.round(cy(r)) + 0.5;
        if (S.blocked(x, y, 24) || nodes.some(n => Math.hypot(n.x - x, n.y - y) < 150)) continue;
        nodes.push({ c, r, x, y, pulse: 1, edges: [] });
      }
      const seen = new Set();
      nodes.forEach((n, i) => {
        nodes.map((m, j) => ({ j, d: Math.hypot(m.x - n.x, m.y - n.y) }))
          .filter(o => o.j !== i && o.d < 460).sort((a, b) => a.d - b.d)
          .slice(0, Math.random() < 0.4 ? 3 : 2)
          .forEach(({ j }) => {
            const key = i < j ? i + '-' + j : j + '-' + i;
            if (seen.has(key)) return; seen.add(key);
            const a = n, b = nodes[j];
            const k = Math.random() < 0.5 ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
            const l1 = Math.hypot(k.x - a.x, k.y - a.y), l2 = Math.hypot(b.x - k.x, b.y - k.y);
            const e = { a: i, b: j, pts: [a, k, b], l1, len: l1 + l2 };
            edges.push(e); a.edges.push(e); b.edges.push(e);
          });
      });
    }

    function pointAt(e, s) {
      const [a, k, b] = e.pts;
      if (s < e.l1) { const p = e.l1 ? s / e.l1 : 0; return { x: a.x + (k.x - a.x) * p, y: a.y + (k.y - a.y) * p }; }
      const l2 = e.len - e.l1, p = l2 ? (s - e.l1) / l2 : 1;
      return { x: k.x + (b.x - k.x) * p, y: k.y + (b.y - k.y) * p };
    }

    function setCell(c, r, o) {
      if (c < 0 || r < 0 || c >= cols || r >= rows || !free(c, r)) return;
      const k = r * cols + c;
      if (occ.has(k)) return;
      const ex = cells.get(k);
      if (ex && ex.age < ex.life * 0.6 && ex.peak >= o.peak) return;
      cells.set(k, { c, r, set: o.set, ch: pick(o.set), age: -(o.delay || 0), life: o.life, peak: o.peak, rgb: o.rgb,
        swap: rand(0.1, 0.5), smin: o.smin || 0.15, smax: o.smax || 0.7 });
    }

    function ambient() {
      const r = Math.min(rows - 1, Math.floor(S.screenY(4) / chH)), bytes = Math.floor(rand(1, 5));
      const c0 = Math.floor(rand(0, Math.max(1, cols - bytes * 3)));
      const bin = Math.random() < 0.25, life = rand(2.5, 5.5), peak = rand(0.07, 0.14);
      const n = bin ? bytes * 4 : bytes * 3 - 1;
      for (let i = 0; i < n; i++) {
        if (!bin && i % 3 === 2) continue;
        setCell(c0 + i, r, { set: bin ? BIN : HEX, delay: i * 0.05, life, peak, rgb: GRAY, smin: 0.25, smax: 1.1 });
      }
    }

    function burst(n) {
      const R = rand(2.5, 5.5), bin = Math.random() < 0.3, span = Math.ceil(R * chH / cw);
      for (let dr = -Math.ceil(R); dr <= Math.ceil(R); dr++)
        for (let dc = -span; dc <= span; dc++) {
          const d = Math.hypot(dc * cw, dr * chH) / chH;
          if (d > R || Math.random() > (1 - d / R) * 0.65) continue;
          const near = d < 1.4;
          setCell(n.c + dc, n.r + dr, { set: bin ? BIN : HEX, delay: d * 0.07, life: rand(1.4, 2.8),
            peak: (near ? 0.36 : 0.27) * (1 - 0.5 * d / R), rgb: near ? GOLD_HI : STEEL, smin: 0.06, smax: 0.3 });
        }
    }

    function spawnHash(n) {
      if (hashes.length >= 2) return;
      const len = Math.floor(rand(24, 41)), tag = ' ✓ verified', total = len + tag.length;
      for (const dr of [-2, 2, -3, 3]) {
        const r = n.r + dr;
        for (const c of [n.c + 2, n.c - total - 1]) {
          if (r < 1 || r >= rows - 1 || c < 1 || c + total >= cols) continue;
          let ok = true;
          for (let i = 0; i < total && ok; i++) if (occ.has(r * cols + c + i) || !free(c + i, r, 4)) ok = false;
          if (!ok) continue;
          const text = Array.from({ length: len }, () => pick(HEX));
          const lock = text.map((_, i) => 0.9 + i * 0.03 + rand(0, 0.25));
          const lockEnd = Math.max.apply(null, lock), hold = rand(2.2, 3.4);
          const dis = text.map(() => lockEnd + hold + rand(0, 0.9));
          const keys = [];
          for (let i = 0; i < total; i++) { const k = r * cols + c + i; occ.add(k); cells.delete(k); keys.push(k); }
          hashes.push({ c, r, len, text, tag, lock, dis, lockEnd, t: 0, end: lockEnd + hold + 1.6, cur: text.map(() => pick(HEX)), keys });
          return;
        }
      }
    }

    function glyph(ch, x, y, a, b, rgb) {
      if (a <= 0.004) return;
      if (b > 0.04) {
        const o = b * 2.4;
        ctx.fillStyle = S.C(rgb, a * 0.26);
        ctx.fillText(ch, x - o, y); ctx.fillText(ch, x + o, y);
        ctx.fillText(ch, x, y - o * 0.6); ctx.fillText(ch, x, y + o * 0.6);
        ctx.fillStyle = S.C(rgb, a * (1 - b * 0.75)); ctx.fillText(ch, x, y);
      } else { ctx.fillStyle = S.C(rgb, a); ctx.fillText(ch, x, y); }
    }

    function update(dt) {
      tAmb -= dt;
      const rate = (1.2 + 2.2 * S.W * S.H / 1e6) * S.density;
      while (tAmb <= 0) { ambient(); tAmb += rand(0.5, 1.5) / rate; }
      tPk -= dt * S.density;
      if (tPk <= 0 && packets.length < 8) {
        tPk = rand(0.6, 1.5);
        // only send packets toward a node the viewer can see
        const seen = edges.filter(e => S.onScreen(nodes[e.a].y, 10) || S.onScreen(nodes[e.b].y, 10));
        if (seen.length) {
          const e = seen[Math.floor(Math.random() * seen.length)];
          const toB = S.onScreen(nodes[e.b].y, 10) && (!S.onScreen(nodes[e.a].y, 10) || Math.random() < 0.5);
          packets.push({ e, dir: toB ? 1 : -1, s: 0, v: rand(80, 150) });
        }
      }
      for (const p of packets) p.s += p.v * dt;
      const arrived = packets.filter(p => p.s >= p.e.len);
      packets = packets.filter(p => p.s < p.e.len);
      for (const p of arrived) {
        const n = nodes[p.dir > 0 ? p.e.b : p.e.a];
        n.pulse = 0;
        const roll = Math.random();
        if (S.onScreen(n.y, 10)) { if (roll < 0.55) burst(n); else if (roll < 0.78) spawnHash(n); }
        if (Math.random() < 0.4 && packets.length < 8) {
          const nxt = n.edges.filter(e => e !== p.e && S.onScreen(nodes[e.a === nodes.indexOf(n) ? e.b : e.a].y, 10));
          if (nxt.length) { const e = nxt[Math.floor(Math.random() * nxt.length)];
            packets.push({ e, dir: nodes[e.a] === n ? 1 : -1, s: 0, v: p.v }); }
        }
      }
      for (const n of nodes) n.pulse = Math.min(1, n.pulse + dt / 1.2);
      for (const [k, c] of cells) {
        c.age += dt;
        if (c.age < 0) continue;
        if (c.age > c.life) { cells.delete(k); continue; }
        if (c.age < c.life * 0.55) { c.swap -= dt; if (c.swap <= 0) { c.ch = pick(c.set); c.swap = rand(c.smin, c.smax); } }
      }
      for (const h of hashes) {
        h.t += dt;
        for (let i = 0; i < h.len; i++)
          if ((h.t < h.lock[i] || h.t > h.dis[i]) && Math.random() < 0.3) h.cur[i] = pick(HEX);
      }
      hashes = hashes.filter(h => { if (h.t < h.end) return true; h.keys.forEach(k => occ.delete(k)); return false; });
    }

    function draw() {
      ctx.lineWidth = 1; ctx.strokeStyle = S.C(STEEL, 0.055);
      ctx.beginPath();
      for (const e of edges) { const [a, k, b] = e.pts; ctx.moveTo(a.x, a.y); ctx.lineTo(k.x, k.y); ctx.lineTo(b.x, b.y); }
      ctx.stroke();
      for (const n of nodes) {
        ctx.strokeStyle = S.C(STEEL, 0.18 + 0.25 * (1 - n.pulse)); ctx.strokeRect(n.x - 3, n.y - 3, 6, 6);
        ctx.fillStyle = S.C(GOLD_HI, 0.25 + 0.4 * (1 - n.pulse)); ctx.fillRect(n.x - 0.5, n.y - 0.5, 1, 1);
        if (n.pulse < 1) { const r = 4 + easeOut(n.pulse) * 16;
          ctx.strokeStyle = S.C(GOLD, 0.28 * Math.pow(1 - n.pulse, 2)); ctx.strokeRect(n.x - r, n.y - r, r * 2, r * 2); }
      }
      for (const p of packets) {
        for (let k = 5; k >= 0; k--) {
          const s = p.dir > 0 ? p.s - k * 4 : p.e.len - p.s + k * 4;
          if (s < 0 || s > p.e.len) continue;
          const q = pointAt(p.e, s);
          if (k === 0) { ctx.fillStyle = S.C(GOLD_HI, 0.6); ctx.fillRect(q.x - 1, q.y - 1, 2, 2); }
          else { ctx.fillStyle = S.C(GOLD, 0.3 * (1 - k / 6)); ctx.fillRect(q.x - 0.5, q.y - 0.5, 1, 1); }
        }
      }
      ctx.font = FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const c of cells.values()) {
        if (c.age < 0) continue;
        const a = c.peak * clamp(c.age / 0.35) * clamp((c.life - c.age) / 0.6);
        if (a < 0.004) continue;
        ctx.fillStyle = S.C(c.rgb, a);
        ctx.fillText(c.ch, cx(c.c), cy(c.r));
      }
      for (const h of hashes) {
        const fin = clamp(h.t / 0.3), y = cy(h.r);
        for (let i = 0; i < h.len; i++) {
          let a, b, ch, rgb;
          if (h.t < h.lock[i]) { const p = h.t / h.lock[i]; b = 1 - p; a = 0.05 + 0.17 * p; ch = h.cur[i]; rgb = GRAY; }
          else if (h.t < h.dis[i]) { const s = h.t - h.lock[i]; b = 0; a = 0.36 + (s < 0.18 ? 0.3 * (1 - s / 0.18) : 0); ch = h.text[i]; rgb = GOLD_HI; }
          else { const q = clamp((h.t - h.dis[i]) / 0.6); b = q; a = 0.36 * (1 - q); ch = h.cur[i]; rgb = GRAY; }
          glyph(ch, cx(h.c + i), y, a * fin, b, rgb);
        }
        const ta = clamp((h.t - h.lockEnd - 0.15) / 0.3) * (1 - clamp((h.t - (h.end - 1.6)) / 0.5));
        if (ta > 0) for (let i = 0; i < h.tag.length; i++) glyph(h.tag[i], cx(h.c + h.len + i), y, 0.26 * ta, 0, STEEL);
      }
    }
    return { layout, update, draw };
  }

  Array.prototype.forEach.call(hosts, mount);
})();
