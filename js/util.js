/* 善意迴響 — shared utilities (namespace KE) */
(function () {
  'use strict';
  const KE = (window.KE = window.KE || {});

  // ---------- math ----------
  const U = (KE.util = {});
  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.smooth = (t) => t * t * (3 - 2 * t);
  U.damp = (a, b, lambda, dt) => U.lerp(a, b, 1 - Math.exp(-lambda * dt));
  U.angleDiff = (a, b) => {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  U.dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

  // deterministic RNG (mulberry32)
  U.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // value noise 2D
  const perm = new Uint8Array(512);
  (function () {
    const r = U.rng(1337);
    const p = [];
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  })();
  function hash(x, y) { return perm[(perm[x & 255] + y) & 511] / 255; }
  U.noise2 = function (x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = U.smooth(xf), v = U.smooth(yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return U.lerp(U.lerp(a, b, u), U.lerp(c, d, u), v);
  };
  U.fbm = function (x, y, oct) {
    let s = 0, amp = 0.5, f = 1, n = 0;
    for (let i = 0; i < (oct || 4); i++) { s += amp * U.noise2(x * f, y * f); n += amp; amp *= 0.5; f *= 2; }
    return s / n;
  };

  // ---------- canvas textures ----------
  const T = (KE.tex = {});
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
  T.canvas = canvas;

  function finish(c, repeatX, repeatY, srgb) {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX || 1, repeatY || repeatX || 1);
    t.anisotropy = KE.maxAniso || 4;
    if (srgb !== false) t.encoding = THREE.sRGBEncoding;
    return t;
  }
  T.finish = finish;

  function noiseFill(ctx, w, h, base, variance, scale, seed) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const r = U.rng(seed || 7);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = U.fbm(x / scale + seed, y / scale, 4) - 0.5;
        const g = (r() - 0.5) * 0.35;
        const k = 1 + (n + g * 0.4) * variance;
        const i = (y * w + x) * 4;
        d[i] = U.clamp(base[0] * k, 0, 255);
        d[i + 1] = U.clamp(base[1] * k, 0, 255);
        d[i + 2] = U.clamp(base[2] * k, 0, 255);
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const cache = {};
  T.get = function (name) {
    if (cache[name]) return cache[name];
    const fn = T['_' + name];
    cache[name] = fn();
    return cache[name];
  };

  T._grass = function () {
    const c = canvas(256), x = c.getContext('2d');
    noiseFill(x, 256, 256, [92, 130, 62], 0.55, 22, 3);
    const r = U.rng(11);
    for (let i = 0; i < 2600; i++) {
      const px = r() * 256, py = r() * 256;
      x.strokeStyle = `rgba(${60 + r() * 70},${100 + r() * 70},${40 + r() * 30},${0.35 + r() * 0.4})`;
      x.lineWidth = 1;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 3, py - 2 - r() * 4); x.stroke();
    }
    return finish(c, 1, 1);
  };
  T._asphalt = function () {
    const c = canvas(256), x = c.getContext('2d');
    noiseFill(x, 256, 256, [78, 80, 84], 0.35, 8, 5);
    const r = U.rng(21);
    for (let i = 0; i < 1800; i++) { x.fillStyle = `rgba(${r() < 0.5 ? 255 : 0},${r() < 0.5 ? 255 : 0},255,${r() * 0.08})`; x.fillRect(r() * 256, r() * 256, 1.5, 1.5); }
    return finish(c, 1, 1);
  };
  T._paving = function () {
    const c = canvas(256), x = c.getContext('2d');
    noiseFill(x, 256, 256, [178, 168, 150], 0.25, 16, 9);
    const r = U.rng(4);
    const s = 32;
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const off = row % 2 ? s / 2 : 0;
        const tint = 0.85 + r() * 0.25;
        x.fillStyle = `rgba(${150 * tint},${140 * tint},${125 * tint},0.35)`;
        x.fillRect(col * s + off + 1, row * s + 1, s - 2, s - 2);
      }
    }
    x.strokeStyle = 'rgba(70,62,52,0.55)'; x.lineWidth = 2;
    for (let row = 0; row <= 8; row++) {
      x.beginPath(); x.moveTo(0, row * s); x.lineTo(256, row * s); x.stroke();
      for (let col = 0; col <= 8; col++) {
        const off = row % 2 ? s / 2 : 0;
        x.beginPath(); x.moveTo(col * s + off, row * s); x.lineTo(col * s + off, row * s + s); x.stroke();
      }
    }
    return finish(c, 1, 1);
  };
  T._plaster = function () {
    const c = canvas(256), x = c.getContext('2d');
    noiseFill(x, 256, 256, [236, 232, 224], 0.12, 30, 13);
    // grime near bottom
    const g = x.createLinearGradient(0, 256, 0, 180);
    g.addColorStop(0, 'rgba(90,80,70,0.25)'); g.addColorStop(1, 'rgba(90,80,70,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    return finish(c, 1, 1);
  };
  T._brick = function () {
    const c = canvas(256), x = c.getContext('2d');
    x.fillStyle = '#c9c0b4'; x.fillRect(0, 0, 256, 256);
    const r = U.rng(17);
    const bw = 32, bh = 14;
    for (let row = 0; row < 256 / bh + 1; row++) {
      const off = row % 2 ? bw / 2 : 0;
      for (let col = -1; col < 256 / bw + 1; col++) {
        const t = 0.8 + r() * 0.35;
        x.fillStyle = `rgb(${200 * t},${196 * t},${190 * t})`;
        x.fillRect(col * bw + off + 1, row * bh + 1, bw - 2, bh - 2);
      }
    }
    return finish(c, 1, 1);
  };
  T._roof = function () {
    const c = canvas(256), x = c.getContext('2d');
    x.fillStyle = '#ddd'; x.fillRect(0, 0, 256, 256);
    const r = U.rng(23);
    const rows = 12, h = 256 / rows;
    for (let row = 0; row < rows; row++) {
      const off = row % 2 ? 10 : 0;
      for (let col = -1; col < 14; col++) {
        const t = 0.75 + r() * 0.3;
        const gr = x.createLinearGradient(0, row * h, 0, row * h + h);
        gr.addColorStop(0, `rgb(${230 * t},${230 * t},${230 * t})`);
        gr.addColorStop(1, `rgb(${150 * t},${150 * t},${150 * t})`);
        x.fillStyle = gr;
        x.fillRect(col * 20 + off + 1, row * h, 18, h - 1);
      }
    }
    return finish(c, 1, 1);
  };
  T._wood = function () {
    const c = canvas(128), x = c.getContext('2d');
    noiseFill(x, 128, 128, [150, 108, 70], 0.4, 6, 31);
    x.globalAlpha = 0.25;
    for (let i = 0; i < 40; i++) { x.fillStyle = i % 2 ? '#5b3a20' : '#c9925a'; x.fillRect(0, i * 3.2, 128, 1); }
    return finish(c, 1, 1);
  };
  T._bark = function () {
    const c = canvas(64, 128), x = c.getContext('2d');
    noiseFill(x, 64, 128, [96, 72, 52], 0.5, 4, 41);
    return finish(c, 1, 1);
  };
  T._dirt = function () {
    const c = canvas(128), x = c.getContext('2d');
    noiseFill(x, 128, 128, [120, 92, 66], 0.45, 10, 51);
    return finish(c, 1, 1);
  };
  T._water = function () {
    // normal map from noise height
    const s = 256, c = canvas(s), x = c.getContext('2d');
    const img = x.createImageData(s, s), d = img.data;
    const hgt = (px, py) => U.fbm(px / 18, py / 18, 4) + 0.5 * U.fbm(px / 7 + 30, py / 7, 3);
    for (let y = 0; y < s; y++) for (let xx = 0; xx < s; xx++) {
      const hL = hgt((xx - 1 + s) % s, y), hR = hgt((xx + 1) % s, y), hD = hgt(xx, (y - 1 + s) % s), hU = hgt(xx, (y + 1) % s);
      let nx = (hL - hR) * 2.2, ny = (hD - hU) * 2.2, nz = 1;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = (y * s + xx) * 4;
      d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return finish(c, 6, 1, false);
  };
  T._windows = function () {
    // emissive mask for window glow (white panes on black)
    const c = canvas(64), x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#fff'; x.fillRect(6, 6, 52, 52);
    return finish(c, 1, 1);
  };

  // simple text/emoji sprite
  T.label = function (text, opts) {
    opts = opts || {};
    const fs = opts.size || 64;
    const c = canvas(opts.w || 128, opts.h || 128), x = c.getContext('2d');
    if (opts.bg) {
      x.fillStyle = opts.bg;
      x.beginPath(); x.arc(c.width / 2, c.height / 2, c.width / 2 - 6, 0, Math.PI * 2); x.fill();
      x.lineWidth = 6; x.strokeStyle = opts.stroke || '#fff'; x.stroke();
    }
    x.fillStyle = opts.color || '#fff';
    x.font = `900 ${fs}px ${getComputedStyle(document.body).fontFamily}`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, c.width / 2, c.height / 2 + (opts.dy || 4));
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
  };

  // ---------- misc ----------
  U.fmtTime = function (secs) {
    secs = Math.floor(secs);
    const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60);
    return h > 0 ? `${h} 小時 ${m} 分` : `${m} 分鐘`;
  };
  U.el = function (tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  U.esc = function (s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  };
  U.shuffle = function (arr, r) {
    r = r || Math.random;
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  };
})();
