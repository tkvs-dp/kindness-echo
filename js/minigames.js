/* 善意迴響 — DOM mini-games used by good-deed quests */
(function () {
  'use strict';
  const KE = window.KE;
  const U = KE.util, D = KE.data;
  const MG = (KE.mini = {});

  let root, area, status, title, desc, onDone = null, cleanup = null, finished = false, winTimer = null;

  MG.init = function () {
    root = document.getElementById('minigame');
    area = document.getElementById('mg-area');
    status = document.getElementById('mg-status');
    title = document.getElementById('mg-title');
    desc = document.getElementById('mg-desc');
    document.getElementById('mg-close').addEventListener('click', () => MG.close(false));
  };
  MG.isOpen = () => !root.classList.contains('hidden');

  MG.open = function (game, params, cb) {
    params = params || {};
    onDone = cb; finished = false;
    area.innerHTML = ''; status.textContent = ''; status.style.color = '';
    root.classList.remove('hidden');
    const fn = GAMES[game];
    if (!fn) { console.error('unknown game', game); MG.close(false); return; }
    cleanup = fn(params) || null;
    KE.audio && KE.audio.play('open');
  };
  MG.close = function (success) {
    if (winTimer) { clearTimeout(winTimer); winTimer = null; success = true; } // closing during the win message still counts
    if (cleanup) { try { cleanup(); } catch (e) { /* ignore */ } cleanup = null; }
    root.classList.add('hidden');
    const cb = onDone; onDone = null;
    if (cb) cb(!!success);
  };
  function win(msg) {
    if (finished) return;
    finished = true;
    status.style.color = '#5fcf8a';
    status.textContent = msg || '完成了！';
    KE.audio && KE.audio.play('success');
    winTimer = setTimeout(() => { winTimer = null; MG.close(true); }, 1100);
  }
  function say(msg, bad) { status.style.color = bad ? '#ff8a8a' : ''; status.textContent = msg; }
  MG._win = win; // debug

  const GAMES = {};

  // ------------------------------------------------------------
  // Pipe puzzle
  // ------------------------------------------------------------
  const DIRS = [[-1, 0, 1, 4], [0, 1, 2, 8], [1, 0, 4, 1], [0, -1, 8, 2]]; // dr, dc, bit, opposite bit (N,E,S,W)
  function rotMask(m, k) { for (let i = 0; i < k; i++) m = ((m << 1) | (m >> 3)) & 15; return m; }
  GAMES.pipe = function () {
    title.textContent = '接通噴水池管線';
    desc.innerHTML = '點擊水管可以旋轉 90°。讓水從左邊的 <b>水源</b> 流到右邊的 <b>噴口</b>，所有接通的管子會變成藍色。';
    const R = 4, Cc = 5;
    const rnd = Math.random;
    // build a path
    const sr = Math.floor(rnd() * R), er = Math.floor(rnd() * R);
    const path = [];
    let r = sr;
    for (let c = 0; c < Cc; c++) {
      const nr = c === Cc - 1 ? er : Math.floor(rnd() * R);
      path.push([r, c]);
      while (r !== nr) { r += nr > r ? 1 : -1; path.push([r, c]); }
    }
    const mask = [];
    for (let i = 0; i < R; i++) mask.push(new Array(Cc).fill(0));
    path.forEach(([pr, pc], i) => {
      const prev = i === 0 ? [pr, pc - 1] : path[i - 1];
      const next = i === path.length - 1 ? [pr, pc + 1] : path[i + 1];
      let m = 0;
      for (const n of [prev, next]) {
        const dr = n[0] - pr, dc = n[1] - pc;
        DIRS.forEach((d) => { if (d[0] === dr && d[1] === dc) m |= d[2]; });
      }
      mask[pr][pc] = m;
    });
    for (let i = 0; i < R; i++) for (let j = 0; j < Cc; j++) if (!mask[i][j]) mask[i][j] = rnd() < 0.5 ? 5 : 3;
    const rot = mask.map((row) => row.map(() => Math.floor(rnd() * 4)));
    // make sure it is not solved at start
    rot[sr][0] = (rot[sr][0] + 1) % 4 || 1;
    const grid = U.el('div', 'pipe-grid');
    grid.style.gridTemplateColumns = `repeat(${Cc}, 64px)`;
    const cells = [];
    for (let i = 0; i < R; i++) for (let j = 0; j < Cc; j++) {
      const cell = U.el('div', 'pipe-cell');
      cell.innerHTML = svgFor(mask[i][j]);
      cell.addEventListener('click', () => { if (finished) return; rot[i][j] = (rot[i][j] + 1) % 4; KE.audio && KE.audio.play('click'); render(); });
      grid.appendChild(cell); cells.push(cell);
    }
    const wrap = U.el('div'); wrap.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px';
    const src = U.el('div', '', '💧<br><small>水源</small>'); src.style.cssText = 'text-align:center;font-size:22px;';
    const dst = U.el('div', '', '⛲<br><small>噴口</small>'); dst.style.cssText = 'text-align:center;font-size:22px;';
    const left = U.el('div'); left.style.cssText = 'display:grid;grid-template-rows:repeat(4,68px);align-items:center';
    const right = left.cloneNode();
    for (let i = 0; i < R; i++) { left.appendChild(i === sr ? src : U.el('div')); right.appendChild(i === er ? dst : U.el('div')); }
    wrap.append(left, grid, right);
    area.appendChild(wrap);
    function m(i, j) { return rotMask(mask[i][j], rot[i][j]); }
    function render() {
      // flood from source entering via W of (sr,0)
      const wet = new Set();
      let reached = false;
      const stack = [];
      if (m(sr, 0) & 8) { stack.push([sr, 0]); wet.add(sr * 10); }
      while (stack.length) {
        const [ci, cj] = stack.pop();
        const mm = m(ci, cj);
        if (ci === er && cj === Cc - 1 && (mm & 2)) reached = true;
        for (const d of DIRS) {
          if (!(mm & d[2])) continue;
          const ni = ci + d[0], nj = cj + d[1];
          if (ni < 0 || nj < 0 || ni >= R || nj >= Cc) continue;
          if (!(m(ni, nj) & d[3])) continue;
          const k = ni * 10 + nj;
          if (!wet.has(k)) { wet.add(k); stack.push([ni, nj]); }
        }
      }
      for (let i = 0; i < R; i++) for (let j = 0; j < Cc; j++) {
        const c = cells[i * Cc + j];
        c.firstChild.style.transform = `rotate(${rot[i][j] * 90}deg)`;
        c.classList.toggle('wet', wet.has(i * 10 + j));
      }
      if (reached) win('水流通了！噴水池重新運作！');
      else say(`已接通 ${wet.size} 段水管`);
    }
    render();
  };
  function svgFor(mask) {
    const s = '<path d="M32 32 L32 0" /> ';
    const segs = [];
    if (mask & 1) segs.push('M32 32 L32 0');
    if (mask & 2) segs.push('M32 32 L64 32');
    if (mask & 4) segs.push('M32 32 L32 64');
    if (mask & 8) segs.push('M32 32 L0 32');
    void s;
    return `<svg viewBox="0 0 64 64"><path d="${segs.join(' ')}" stroke="#b9c3cc" stroke-width="14" stroke-linecap="round" fill="none"/><circle cx="32" cy="32" r="8" fill="#7d8891"/></svg>`;
  }

  // ------------------------------------------------------------
  // Sort (drag & drop or click-select)
  // ------------------------------------------------------------
  GAMES.sort = function (p) {
    const set = D.SORT_SETS[p.set];
    title.textContent = set.title;
    desc.textContent = set.desc;
    const items = U.shuffle(set.items.map((x, i) => Object.assign({ id: i }, x)));
    const pile = U.el('div', 'sort-items');
    const bins = U.el('div', 'sort-bins');
    let selected = null, left = items.length, mistakes = 0;
    const binEls = {};
    set.bins.forEach((b) => {
      const el = U.el('div', 'sort-bin', `${b.name}<div class="got"></div>`);
      el.dataset.bin = b.id;
      el.addEventListener('click', () => { if (selected) drop(selected, b.id); });
      el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('hover'); });
      el.addEventListener('dragleave', () => el.classList.remove('hover'));
      el.addEventListener('drop', (e) => {
        e.preventDefault(); el.classList.remove('hover');
        const id = +e.dataTransfer.getData('text/plain');
        const it = pile.querySelector(`[data-id="${id}"]`);
        if (it) drop(it, b.id);
      });
      bins.appendChild(el); binEls[b.id] = el;
    });
    items.forEach((it) => {
      const el = U.el('div', 'sort-item', U.esc(it.t));
      el.dataset.id = it.id; el.dataset.bin = it.b; el.draggable = true;
      el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', String(it.id)); selected = el; });
      el.addEventListener('click', () => {
        if (selected) selected.classList.remove('sel');
        selected = el; el.classList.add('sel');
        say('已選取：' + it.t + '，請點選要放入的分類籃');
      });
      pile.appendChild(el);
    });
    function drop(el, binId) {
      if (el.dataset.bin === binId) {
        const got = binEls[binId].querySelector('.got');
        got.innerHTML += `<div>${el.innerHTML}</div>`;
        el.remove(); selected = null; left--;
        KE.audio && KE.audio.play('pickup');
        if (left === 0) win(mistakes === 0 ? '全部分類正確，太完美了！' : '分類完成！');
        else say(`分對了！還剩 ${left} 件`);
      } else {
        mistakes++;
        el.classList.remove('wrong'); void el.offsetWidth; el.classList.add('wrong');
        KE.audio && KE.audio.play('error');
        say('好像不是放這裡喔，再想想看！', true);
      }
    }
    area.append(pile, bins);
  };

  // ------------------------------------------------------------
  // Timing bar
  // ------------------------------------------------------------
  GAMES.timing = function (p) {
    const hits = p.hits || 5;
    title.textContent = p.label === '固定木板' ? '釘牢無障礙坡道' : '修理長椅與路燈';
    desc.innerHTML = `當白色游標進入 <b style="color:#5fcf8a">綠色區域</b> 時，按下 <kbd>Space</kbd> 或點擊「${U.esc(p.label || '敲擊')}」按鈕。成功 ${hits} 次就完成了！`;
    const track = U.el('div', 'timing-track');
    const zone = U.el('div', 'timing-zone'), cursor = U.el('div', 'timing-cursor');
    track.append(zone, cursor);
    const pips = U.el('div', 'timing-pips');
    for (let i = 0; i < hits; i++) pips.appendChild(U.el('i'));
    const btn = U.el('button', 'btn primary', '🔨 ' + U.esc(p.label || '敲擊'));
    btn.style.cssText = 'display:block;margin:10px auto 0;font-size:18px;padding:10px 30px';
    area.append(track, pips, btn);
    let pos = 0, dir = 1, speed = 0.55, got = 0, zs = 0, zw = 0.18, raf, last = performance.now(), cool = 0;
    function newZone() { zw = Math.max(0.09, 0.2 - got * 0.022); zs = 0.08 + Math.random() * (0.84 - zw); zone.style.left = zs * 100 + '%'; zone.style.width = zw * 100 + '%'; }
    newZone();
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      pos += dir * speed * dt;
      if (pos > 1) { pos = 1; dir = -1; } if (pos < 0) { pos = 0; dir = 1; }
      cursor.style.left = pos * 100 + '%';
      cool -= dt;
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    function hit() {
      if (finished || cool > 0) return;
      cool = 0.25;
      if (pos >= zs && pos <= zs + zw) {
        pips.children[got].classList.add('on'); got++;
        KE.audio && KE.audio.play('hammer');
        if (got >= hits) { win('修好了！又穩又牢固！'); return; }
        speed += 0.12; newZone(); say('漂亮！');
      } else { KE.audio && KE.audio.play('error'); say('差一點點，再試一次！', true); }
    }
    btn.addEventListener('click', hit);
    const key = (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); hit(); } };
    window.addEventListener('keydown', key);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', key); };
  };

  // ------------------------------------------------------------
  // Memory order (fruit stall)
  // ------------------------------------------------------------
  GAMES.memory = function (p) {
    const rounds = p.rounds || 3;
    title.textContent = '攤販小幫手：照順序拿水果';
    desc.textContent = '記住客人點的水果順序，等卡片蓋起來後，依照順序點選下方的水果。';
    const show = U.el('div', 'mem-show'), opts = U.el('div', 'mem-options');
    const info = U.el('div'); info.style.cssText = 'text-align:center;margin-bottom:6px;color:#c9c3b8';
    area.append(info, show, opts);
    let round = 0, seq = [], idx = 0, accepting = false, timer;
    D.MEMORY_FRUITS.forEach((f, i) => {
      const b = U.el('button', '', `${f.e}<small>${f.t}</small>`);
      b.addEventListener('click', () => pick(i, b));
      opts.appendChild(b);
    });
    function start() {
      const len = 3 + round;
      seq = [];
      for (let i = 0; i < len; i++) seq.push(Math.floor(Math.random() * D.MEMORY_FRUITS.length));
      idx = 0; accepting = false;
      info.textContent = `第 ${round + 1} / ${rounds} 位客人：「我要……」`;
      show.innerHTML = '';
      seq.forEach((k) => { const f = D.MEMORY_FRUITS[k]; show.appendChild(U.el('div', 'card', `${f.e}<small>${f.t}</small>`)); });
      say('請記住順序……');
      timer = setTimeout(() => {
        show.innerHTML = '';
        seq.forEach(() => show.appendChild(U.el('div', 'card', '❔')));
        accepting = true; say('換你了！依序點選水果');
      }, 1600 + len * 700);
    }
    function pick(k, btn) {
      if (!accepting || finished) return;
      if (k === seq[idx]) {
        const f = D.MEMORY_FRUITS[k];
        show.children[idx].innerHTML = `${f.e}<small>${f.t}</small>`;
        idx++; KE.audio && KE.audio.play('pickup');
        btn.classList.add('picked'); setTimeout(() => btn.classList.remove('picked'), 250);
        if (idx >= seq.length) {
          round++; accepting = false;
          if (round >= rounds) win('客人們都很滿意！');
          else { say('答對了！下一位客人～'); timer = setTimeout(start, 1000); }
        }
      } else {
        accepting = false; KE.audio && KE.audio.play('error');
        btn.classList.add('bad'); setTimeout(() => btn.classList.remove('bad'), 400);
        say('拿錯了！沒關係，客人再說一次。', true);
        timer = setTimeout(start, 1300);
      }
    }
    start();
    return () => clearTimeout(timer);
  };

  // ------------------------------------------------------------
  // Pick the right items (first-aid kit)
  // ------------------------------------------------------------
  GAMES.pick = function (p) {
    const set = D.PICK_SETS[p.set];
    title.textContent = set.title;
    desc.textContent = set.desc;
    const opts = U.el('div', 'mem-options');
    let got = 0;
    U.shuffle(set.items.slice()).forEach((it) => {
      const b = U.el('button', '', `${it.e}<small>${U.esc(it.t)}</small>`);
      b.addEventListener('click', () => {
        if (finished || b.classList.contains('picked')) return;
        if (it.ok) {
          b.classList.add('picked'); got++; KE.audio && KE.audio.play('pickup');
          if (got >= set.need) win('急救箱補齊了！');
          else say(`正確！已放入 ${got} / ${set.need} 樣`);
        } else {
          b.classList.add('bad'); setTimeout(() => b.classList.remove('bad'), 500);
          KE.audio && KE.audio.play('error');
          say(`「${it.t}」不適合放進急救箱喔！`, true);
        }
      });
      opts.appendChild(b);
    });
    area.appendChild(opts);
  };

  // ------------------------------------------------------------
  // Paint the mural (reveal by brushing)
  // ------------------------------------------------------------
  GAMES.paint = function () {
    title.textContent = '塗鴉牆的新生';
    desc.textContent = '按住滑鼠在牆上塗刷，把灰色的牆面變成彩色壁畫！塗滿 90% 就完成了。';
    const W = 640, H = 200;
    const wrap = U.el('div', 'paint-wrap');
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    wrap.appendChild(cv); area.appendChild(wrap);
    const x = cv.getContext('2d');
    x.fillStyle = '#9b968c'; x.fillRect(0, 0, W, H);
    // faint graffiti
    x.strokeStyle = 'rgba(50,40,60,0.6)'; x.lineWidth = 6; x.lineCap = 'round';
    for (let i = 0; i < 18; i++) { x.beginPath(); x.moveTo(Math.random() * W, Math.random() * H); x.quadraticCurveTo(Math.random() * W, Math.random() * H, Math.random() * W, Math.random() * H); x.stroke(); }
    const mural = document.createElement('canvas'); mural.width = W; mural.height = H;
    KE.town.drawMural(mural.getContext('2d'), W, H);
    const GX = 32, GY = 10, cells = new Uint8Array(GX * GY);
    let covered = 0, painting = false, lastP = null;
    const R = 26;
    function paintAt(px, py) {
      x.save(); x.beginPath(); x.arc(px, py, R, 0, Math.PI * 2); x.clip(); x.drawImage(mural, 0, 0); x.restore();
      for (let gy = 0; gy < GY; gy++) for (let gx = 0; gx < GX; gx++) {
        const i = gy * GX + gx; if (cells[i]) continue;
        const cx = (gx + 0.5) * (W / GX), cy = (gy + 0.5) * (H / GY);
        if (Math.hypot(cx - px, cy - py) < R * 0.9) { cells[i] = 1; covered++; }
      }
    }
    function pos(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)]; }
    function stroke(e) {
      if (!cv.isConnected || cv.getBoundingClientRect().width === 0) { painting = false; lastP = null; return; } // closed or hidden mid-stroke
      const [px, py] = pos(e);
      if (lastP) { const d = Math.hypot(px - lastP[0], py - lastP[1]); const n = Math.ceil(d / 8); for (let i = 1; i <= n; i++) paintAt(U.lerp(lastP[0], px, i / n), U.lerp(lastP[1], py, i / n)); }
      else paintAt(px, py);
      lastP = [px, py];
      const pct = Math.round((covered / cells.length) * 100);
      if (pct >= 90) { x.drawImage(mural, 0, 0); win('壁畫完成了！好美！'); painting = false; }
      else say(`完成度 ${pct}%`);
      if (Math.random() < 0.15) KE.audio && KE.audio.play('brush');
    }
    cv.addEventListener('pointerdown', (e) => { if (finished) return; painting = true; lastP = null; cv.setPointerCapture(e.pointerId); stroke(e); });
    cv.addEventListener('pointermove', (e) => { if (painting && !finished) stroke(e); });
    const up = () => { painting = false; lastP = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    say('完成度 0%');
    return up;
  };

  // ------------------------------------------------------------
  // SDG quiz
  // ------------------------------------------------------------
  GAMES.quiz = function (p) {
    const count = p.count || 4, pass = p.pass || 3;
    title.textContent = '課後陪讀：SDGs 小問答';
    desc.textContent = `陪孩子們一起回答 ${count} 題，答對 ${pass} 題就成功囉！`;
    let qs, i, correct;
    function start() {
      qs = U.shuffle(D.QUIZ.slice()).slice(0, count); i = 0; correct = 0; ask();
    }
    function ask() {
      area.innerHTML = '';
      const q = qs[i];
      area.appendChild(U.el('div', 'quiz-q', `<b>第 ${i + 1} 題</b>　${U.esc(q.q)}`));
      const opts = U.el('div', 'quiz-opts');
      const ex = U.el('div', 'quiz-explain');
      let answered = false;
      q.o.forEach((o, k) => {
        const b = U.el('button', '', `${'ABCD'[k]}. ${U.esc(o)}`);
        b.addEventListener('click', () => {
          if (answered) return; answered = true;
          if (k === q.a) { b.classList.add('right'); correct++; KE.audio && KE.audio.play('pickup'); }
          else { b.classList.add('wrong'); opts.children[q.a].classList.add('right'); KE.audio && KE.audio.play('error'); }
          ex.textContent = '💡 ' + q.e;
          const next = U.el('button', 'btn primary', i + 1 < qs.length ? '下一題 ▸' : '看結果');
          next.style.marginTop = '10px';
          next.addEventListener('click', () => { i++; if (i < qs.length) ask(); else result(); });
          area.appendChild(next);
          next.focus();
        });
        opts.appendChild(b);
      });
      area.append(opts, ex);
      say(`目前答對 ${correct} 題`);
    }
    function result() {
      area.innerHTML = '';
      if (correct >= pass) { area.appendChild(U.el('div', 'quiz-q', `答對 ${correct} / ${qs.length} 題！孩子們學到好多。`)); win('陪讀成功！'); }
      else {
        area.appendChild(U.el('div', 'quiz-q', `答對 ${correct} / ${qs.length} 題，再一起複習一次吧！`));
        const b = U.el('button', 'btn primary', '再試一次'); b.addEventListener('click', start); area.appendChild(b);
        say('');
      }
    }
    start();
  };

  // ------------------------------------------------------------
  // Solar panel alignment
  // ------------------------------------------------------------
  GAMES.solar = function () {
    title.textContent = '屋頂上的太陽：對準陽光';
    desc.textContent = '調整面板的「傾斜角度」與「朝向」，讓發電效率超過 95% 並維持 1.5 秒。';
    const scene = U.el('div', 'solar-scene');
    const sun = U.el('div', 'solar-sun'), panel = U.el('div', 'solar-panel'), post = U.el('div', 'solar-post');
    scene.append(sun, post, panel);
    const sunEl = 25 + Math.random() * 50; // elevation degrees
    const sunAz = Math.round(120 + Math.random() * 120); // azimuth 120..240 (south-ish)
    // place sun in side view by elevation
    const rad = (sunEl * Math.PI) / 180;
    sun.style.left = `calc(50% + ${Math.cos(rad) * 150 - 23}px)`;
    sun.style.bottom = `${66 + Math.sin(rad) * 120}px`;
    const tilt = mkSlider('傾斜角度', 0, 90, 10, '°');
    const az = mkSlider('朝向（方位角）', 90, 270, 180, '°');
    const meter = U.el('div', 'solar-meter', '<div class="stat-label">發電效率 <span id="solar-pct">0%</span></div><div class="bar"><div class="bar-fill" id="solar-bar"></div></div>');
    const hint = U.el('div'); hint.style.cssText = 'font-size:13px;color:#c9c3b8;margin-top:6px';
    hint.textContent = `☀ 太陽目前位於方位角約 ${sunAz}°（${sunAz < 160 ? '東南' : sunAz > 200 ? '西南' : '正南'}方）`;
    area.append(scene, tilt.row, az.row, meter, hint);
    let hold = 0, raf, last = performance.now();
    function eff() {
      // panel normal tilt from vertical = tilt; best tilt = 90 - sunEl
      const best = 90 - sunEl;
      const dT = ((+tilt.input.value - best) * Math.PI) / 180;
      const dA = ((+az.input.value - sunAz) * Math.PI) / 180;
      return Math.max(0, Math.cos(dT) * Math.cos(dA));
    }
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      // panel drawn in side view: tilt rotates it toward the sun side
      panel.style.transform = `rotate(${-(+tilt.input.value)}deg) scaleX(${0.4 + 0.6 * Math.abs(Math.cos(((+az.input.value - 180) * Math.PI) / 180))})`;
      const e = eff();
      const pct = Math.round(e * 100);
      document.getElementById('solar-pct').textContent = pct + '%';
      const bar = document.getElementById('solar-bar'); bar.style.width = pct + '%';
      if (e > 0.95) { hold += dt; say(`效率 ${pct}%，保持住…`); } else { hold = 0; say(''); }
      if (hold > 1.5) { win('發電量滿格！'); return; }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  };
  function mkSlider(label, min, max, val, unit) {
    const row = U.el('div', 'slider-row');
    const l = U.el('span', '', label); l.style.minWidth = '120px';
    const input = document.createElement('input'); input.type = 'range'; input.min = min; input.max = max; input.value = val;
    const v = U.el('span', '', val + unit); v.style.minWidth = '44px';
    input.addEventListener('input', () => (v.textContent = input.value + unit));
    row.append(l, input, v);
    return { row, input };
  }
})();
