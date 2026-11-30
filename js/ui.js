/* 善意迴響 — HUD, dialogue, menus, map, toasts */
(function () {
  'use strict';
  const KE = window.KE;
  const U = KE.util, D = KE.data;
  const UI = (KE.ui = {});
  const $ = (id) => document.getElementById(id);

  UI.init = function () {
    // HUD buttons
    document.querySelectorAll('#hud-bottom button').forEach((b) => b.addEventListener('click', () => UI.action(b.dataset.action)));
    $('modal-close').addEventListener('click', UI.closeModal);
    $('minimap').addEventListener('click', () => UI.action('map'));
    $('dialogue').addEventListener('click', (e) => { if (e.target.closest('.dlg-choices')) return; UI.dialogueNext(); });
    // district bars
    const db = $('district-bars');
    for (const id in D.DISTRICTS) db.appendChild(U.el('div', 'dbar', `${D.DISTRICTS[id].short} <span data-d="${id}">0%</span><div class="bar"><div class="bar-fill" data-bar="${id}"></div></div>`));
  };

  UI.action = function (a) {
    if (!KE.running || UI.dialogueOpen() || KE.mini.isOpen()) return;
    KE.audio.play('click');
    if (a === 'quests') UI.openQuestLog();
    else if (a === 'map') UI.openMap();
    else if (a === 'town') UI.openTown();
    else if (a === 'save') UI.quickSave();
    else if (a === 'help') UI.openHelp();
    else if (a === 'menu') UI.openMenu();
  };
  UI.quickSave = function () {
    const ok = KE.save.write('1');
    UI.toast(ok ? '💾 已快速存檔到「存檔 1」' : '⚠ 瀏覽器不允許儲存，已暫存在本次遊戲中。建議用選單的「匯出存檔」。', ok ? 'good' : '');
  };

  // ------------------------------------------------------------
  // HUD
  // ------------------------------------------------------------
  UI.refreshHUD = function () {
    const st = KE.state;
    $('kindness-value').textContent = st.kindness;
    $('rank-name').textContent = KE.town.rank(st.kindness).name;
    const h = Math.round(KE.town.happiness() * 100);
    $('happy-pct').textContent = h + '%';
    $('happy-bar').style.width = h + '%';
    for (const id in D.DISTRICTS) {
      const v = Math.round(KE.town.districtHappiness(id) * 100);
      const s = document.querySelector(`[data-d="${id}"]`); if (s) s.textContent = v + '%';
      const b = document.querySelector(`[data-bar="${id}"]`); if (b) b.style.width = v + '%';
    }
    UI.refreshTracker();
  };
  UI.refreshTracker = function () {
    const id = KE.state.tracked;
    const q = id && D.QUEST_BY_ID[id];
    const tr = $('tracker');
    if (!q || !KE.state.isActive(id)) {
      // suggest next quest when nothing is tracked
      tr.classList.add('hidden');
      return;
    }
    tr.classList.remove('hidden');
    const chip = $('tracker-sdg');
    chip.textContent = 'SDG ' + q.sdg.join('・');
    chip.style.background = D.SDG[q.sdg[0]].color;
    $('tracker-name').textContent = q.title;
    $('tracker-step').textContent = KE.quests.progressText(q);
    $('carry-hint').classList.toggle('hidden', !KE.quests.carrying);
    if (KE.quests.carrying) $('carry-hint').textContent = '📦 搬運中…把東西送到目的地（按 E 放下）';
  };
  UI.updateTrackerDist = function (pos) {
    const t = KE.quests.currentTarget;
    const el = $('tracker-dist');
    if (!t || $('tracker').classList.contains('hidden')) { el.textContent = ''; return; }
    const d = Math.round(U.dist2(pos.x, pos.z, t.x, t.z));
    const ang = Math.atan2(t.x - pos.x, t.z - pos.z);
    const rel = U.angleDiff(KE.player.cam.yaw + Math.PI, ang);
    const arrows = ['⬆', '↗', '➡', '↘', '⬇', '↙', '⬅', '↖'];
    const idx = ((Math.round((-rel / (Math.PI * 2)) * 8) % 8) + 8) % 8;
    el.textContent = d < 4 ? '📍 就在附近' : `${arrows[idx]} 距離 ${d} 公尺`;
    if (KE.quests.escortWarn) el.textContent += '　⚠ 阿嬤跟不上了，走慢一點！';
  };

  UI.setInteract = function (it, holdT) {
    const h = $('interact-hint');
    if (!it || UI.isBusy()) { h.classList.add('hidden'); $('hold-ring').classList.add('hidden'); return; }
    h.classList.remove('hidden');
    $('interact-text').textContent = it.text;
    const ring = $('hold-ring');
    if (it.kind === 'hold' && holdT > 0) {
      ring.classList.remove('hidden');
      $('hold-ring-fg').style.strokeDashoffset = 113.1 * (1 - U.clamp(holdT / it.duration, 0, 1));
    } else ring.classList.add('hidden');
  };

  UI.setClock = function (hour) {
    const h = Math.floor(hour) % 24, m = Math.floor((hour % 1) * 60);
    const icon = hour % 24 >= 5.5 && hour % 24 < 18.5 ? '☀' : '☾';
    $('clock').textContent = `${icon} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };
  UI.setLocation = function (x, z) {
    const d = D.districtAt(x, z);
    let name = D.DISTRICTS[d].name;
    if (KE.world.onBridge(x, z)) name = '清溪橋';
    else if (z > 98) name = '河對岸田園';
    if (UI._loc !== name) { UI._loc = name; $('location-name').textContent = '📍 ' + name; }
  };

  // ------------------------------------------------------------
  // Toasts, floating text, banner
  // ------------------------------------------------------------
  UI.toast = function (text, kind) {
    const t = U.el('div', 'toast ' + (kind || ''), U.esc(text));
    const box = $('toasts');
    box.appendChild(t);
    while (box.children.length > 5) box.firstChild.remove();
    setTimeout(() => t.classList.add('fade'), 4200);
    setTimeout(() => t.remove(), 4900);
  };
  const v3 = new THREE.Vector3();
  UI.floatText = function (text, worldPos) {
    const el = U.el('div', 'float-text', U.esc(text));
    let x = window.innerWidth / 2, y = window.innerHeight * 0.42;
    if (worldPos && KE.camera) {
      v3.set(worldPos.x, (worldPos.y || 0) + 2.2, worldPos.z).project(KE.camera);
      if (v3.z < 1 && Math.abs(v3.x) < 1 && Math.abs(v3.y) < 1) { x = ((v3.x + 1) / 2) * window.innerWidth; y = ((1 - v3.y) / 2) * window.innerHeight; }
    }
    el.style.left = x + 'px'; el.style.top = y + 'px';
    $('float-layer').appendChild(el);
    setTimeout(() => el.remove(), 1700);
  };
  UI.echoBanner = function (q, dh) {
    const b = $('echo-banner');
    const sdg = $('echo-sdg');
    sdg.textContent = q.sdg.map((n) => `SDG ${n} ${D.SDG[n].name}`).join('　');
    sdg.style.background = D.SDG[q.sdg[0]].color;
    $('echo-title').textContent = '善意迴響：' + q.title;
    $('echo-desc').textContent = '🌱 ' + q.change.text;
    $('echo-reward').textContent = `♥ 善意值 +${q.reward}` + (dh > 0 ? `　☀ 城鎮幸福度 +${dh}%` : '');
    b.classList.remove('hidden');
    b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
    clearTimeout(UI._bannerT);
    UI._bannerT = setTimeout(() => b.classList.add('hidden'), 4600);
  };

  // ------------------------------------------------------------
  // Dialogue
  // ------------------------------------------------------------
  let dlg = null;
  UI.dialogue = function (npc, lines, choices, onEnd) {
    const wasOpen = !!dlg;
    if (dlg) clearInterval(dlg.timer);
    dlg = { npc, lines, choices, onEnd, i: 0, typing: false, full: '' };
    if (npc && npc.talking !== undefined) {
      KE.npcs.list.forEach((n) => (n.talking = false));
      npc.talking = true;
      KE.npcs.faceTo(npc, KE.player.pos.x, KE.player.pos.z);
    }
    const def = npc.def || npc;
    $('dlg-name').textContent = def.name;
    $('dlg-role').textContent = def.role || '';
    const p = $('dlg-portrait');
    p.textContent = def.name.slice(-1);
    p.style.background = (def.look && def.look.top) || '#678';
    $('dialogue').classList.remove('hidden');
    if (!wasOpen) KE.audio.play('open');
    showLine();
  };
  function showLine() {
    const text = dlg.lines[dlg.i];
    const el = $('dlg-text');
    const ch = $('dlg-choices');
    ch.innerHTML = '';
    dlg.full = text; dlg.typing = true;
    let k = 0;
    clearInterval(dlg.timer);
    el.textContent = '';
    dlg.timer = setInterval(() => {
      k += 2;
      el.textContent = text.slice(0, k);
      if (k >= text.length) { clearInterval(dlg.timer); dlg.typing = false; afterTyped(); }
    }, 28);
    $('dlg-next').classList.remove('hidden');
  }
  function afterTyped() {
    const last = dlg.i >= dlg.lines.length - 1;
    if (last && dlg.choices && dlg.choices.length) {
      $('dlg-next').classList.add('hidden');
      const ch = $('dlg-choices');
      dlg.choices.forEach((c, i) => {
        const b = U.el('button', '', `${i + 1}. ${U.esc(c.text)}`);
        b.addEventListener('click', (e) => { e.stopPropagation(); UI.choose(i); });
        ch.appendChild(b);
      });
    }
  }
  UI.choose = function (i) {
    if (!dlg || !dlg.choices || dlg.typing) return;
    const c = dlg.choices[i];
    if (!c) return;
    KE.audio.play('click');
    closeDialogue();
    c.cb && c.cb();
  };
  UI.dialogueNext = function () {
    if (!dlg) return;
    if (dlg.typing) { clearInterval(dlg.timer); dlg.typing = false; $('dlg-text').textContent = dlg.full; afterTyped(); return; }
    if (dlg.i < dlg.lines.length - 1) { dlg.i++; showLine(); KE.audio.play('click'); return; }
    if (dlg.choices && dlg.choices.length) return; // must choose
    const end = dlg.onEnd;
    closeDialogue();
    end && end();
  };
  function closeDialogue() {
    if (dlg) clearInterval(dlg.timer);
    dlg = null;
    $('dialogue').classList.add('hidden');
    KE.npcs.list.forEach((n) => (n.talking = false));
  }
  UI.dialogueOpen = () => !!dlg;
  UI.dialogueKey = function (e) {
    if (!dlg) return false;
    const focusedChoice = document.activeElement && document.activeElement.closest && document.activeElement.closest('#dlg-choices');
    if (focusedChoice && (e.code === 'Space' || e.code === 'Enter')) return true; // let the button activate itself
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') { e.preventDefault(); UI.dialogueNext(); return true; }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 9 && dlg.choices && dlg.i >= dlg.lines.length - 1) { UI.choose(n - 1); return true; }
    if (e.code === 'Escape' && !(dlg.choices && dlg.i >= dlg.lines.length - 1)) {
      // skip to the end of the conversation
      if (dlg.typing) { clearInterval(dlg.timer); dlg.typing = false; }
      if (dlg.choices && dlg.choices.length) { dlg.i = dlg.lines.length - 1; showLine(); return true; }
      const end = dlg.onEnd; closeDialogue(); end && end(); return true;
    }
    return true;
  };

  UI.isBusy = () => !!dlg || UI.modalOpen() || KE.mini.isOpen();

  // ------------------------------------------------------------
  // Modal
  // ------------------------------------------------------------
  UI.modalOpen = () => !$('modal').classList.contains('hidden');
  UI.openModal = function (title, body, onClose) {
    $('modal-title').textContent = title;
    const mb = $('modal-body');
    mb.innerHTML = '';
    if (typeof body === 'string') mb.innerHTML = body; else mb.appendChild(body);
    $('modal').classList.remove('hidden');
    UI._modalClose = onClose || null;
    UI._modalKind = title;
  };
  UI.closeModal = function () {
    $('modal').classList.add('hidden');
    cancelAnimationFrame(UI._mapRaf);
    const cb = UI._modalClose; UI._modalClose = null;
    if (cb) cb();
  };

  // ---- quest log ----
  UI.openQuestLog = function (tab) {
    tab = tab || UI._qtab || 'active';
    UI._qtab = tab;
    const wrap = U.el('div');
    const tabs = U.el('div', 'tabs');
    const tabDefs = [['active', '進行中'], ['available', '可接取'], ['done', '已完成'], ['all', '全部']];
    tabDefs.forEach(([k, label]) => {
      const n = D.QUESTS.filter((q) => k === 'all' || KE.quests.status(q) === k).length;
      const b = U.el('button', k === tab ? 'on' : '', `${label} (${n})`);
      b.addEventListener('click', () => UI.openQuestLog(k));
      tabs.appendChild(b);
    });
    wrap.appendChild(tabs);
    const list = U.el('div', 'quest-list');
    const qs = D.QUESTS.filter((q) => tab === 'all' || KE.quests.status(q) === tab);
    if (!qs.length) list.appendChild(U.el('div', 'prose', tab === 'active' ? '目前沒有進行中的任務。到鎮上找頭上有 <b style="color:#ffb547">!</b> 的居民聊聊吧！' : '這裡還沒有任務。'));
    for (const q of qs) {
      const s = KE.quests.status(q);
      const card = U.el('div', 'quest-card ' + s);
      const stateTxt = { active: '進行中', available: '可接取', done: '✔ 已完成', locked: '🔒 未解鎖' }[s];
      const giver = D.NPCS[q.giver];
      let html = `<span class="state ${s}">${stateTxt}</span><h3>${q.sdg.map((n) => `<span class="sdg-chip" style="background:${D.SDG[n].color}">SDG ${n}</span>`).join('')} ${U.esc(q.title)}</h3>`;
      html += `<div class="meta">${D.DISTRICTS[q.district].name}・委託人：${U.esc(giver.name)}・獎勵 ♥${q.reward}</div>`;
      html += `<div>${U.esc(q.summary)}</div>`;
      if (s === 'active') html += `<div style="color:#ffb547;margin-top:4px">▸ ${U.esc(KE.quests.progressText(q))}</div>`;
      if (s === 'done') html += `<div class="change">🌱 ${U.esc(q.change.text)}</div>`;
      if (s === 'locked') html += `<div class="meta" style="margin-top:4px">需要城鎮幸福度 ${q.requireHappiness}%（目前 ${Math.round(KE.town.happiness() * 100)}%）</div>`;
      card.innerHTML = html;
      if (s === 'active') {
        const b = U.el('button', 'btn' + (KE.state.tracked === q.id ? ' primary' : ''), KE.state.tracked === q.id ? '📍 追蹤中' : '追蹤此任務');
        b.addEventListener('click', () => { KE.state.tracked = q.id; UI.refreshHUD(); UI.openQuestLog(tab); });
        card.appendChild(b);
      }
      if (s === 'available') {
        const b = U.el('button', 'btn', '📍 在地圖上標示委託人');
        b.addEventListener('click', () => { UI._mapFocus = q.giver; UI.openMap(); });
        card.appendChild(b);
      }
      list.appendChild(card);
    }
    wrap.appendChild(list);
    const done = D.QUESTS.filter((q) => KE.state.isDone(q.id)).length;
    UI.openModal(`📜 任務日誌　${done} / ${D.QUESTS.length}`, wrap);
  };

  // ---- town status ----
  UI.openTown = function () {
    const st = KE.state;
    const h = Math.round(KE.town.happiness() * 100);
    const rank = KE.town.rank(st.kindness), next = KE.town.nextRank(st.kindness);
    const wrap = U.el('div');
    let html = '<div class="town-grid">';
    html += `<div class="town-card"><h4>♥ 善意值</h4><div class="big-num">${st.kindness}</div>稱號：<b style="color:#ffb547">${rank.name}</b><br>${next ? `距離「${next.name}」還差 ${next.min - st.kindness}` : '已達最高稱號！'}</div>`;
    html += `<div class="town-card"><h4>☀ 城鎮幸福度</h4><div class="big-num">${h}%</div>${h < 45 ? '城鎮還有些灰暗，居民需要你的幫忙。' : h < 70 ? '笑容越來越多了！' : h < 100 ? '晨曦鎮正在發光！' : '晨曦鎮充滿了幸福！'}</div>`;
    html += `<div class="town-card"><h4>📊 善行紀錄</h4>完成任務：${D.QUESTS.filter((q) => st.isDone(q.id)).length} / ${D.QUESTS.length}<br>日常小善行：${st.stats.small} 次<br>遊玩時間：${U.fmtTime(st.playtime)}</div>`;
    html += '</div><h3 style="margin:16px 0 8px">各街區幸福度</h3><div class="town-grid">';
    for (const id in D.DISTRICTS) {
      const v = Math.round(KE.town.districtHappiness(id) * 100);
      const qs = D.QUESTS.filter((q) => q.district === id && !q.finale);
      html += `<div class="town-card"><h4>${D.DISTRICTS[id].name}　${v}%</h4><div class="bar"><div class="bar-fill" style="width:${v}%"></div></div>`;
      html += qs.map((q) => `${st.isDone(q.id) ? '✅' : '⬜'} ${U.esc(q.title)}`).join('<br>') + '</div>';
    }
    html += '</div><h3 style="margin:16px 0 8px">🌍 你實踐的永續發展目標</h3><div class="sdg-grid">';
    for (let i = 1; i <= 17; i++) {
      const qs = D.QUESTS.filter((q) => q.sdg.includes(i));
      const did = qs.some((q) => st.isDone(q.id));
      html += `<div class="sdg-tile" style="background:${D.SDG[i].color};opacity:${did ? 1 : qs.length ? 0.45 : 0.25}"><b>${i}</b>${D.SDG[i].name}<br><small>${did ? '✔ 已實踐' : qs.length ? '尚未實踐' : '在問答中學習'}</small></div>`;
    }
    html += '</div><p class="prose" style="margin-top:12px">環境變化：你完成的每一項善行，都會真實改變晨曦鎮——街區的建築會恢復色彩、草地轉綠、花朵綻放、居民與鳥兒變多，夜晚的燈火也會一盞盞亮起。</p>';
    wrap.innerHTML = html;
    UI.openModal('🏘 晨曦鎮狀態', wrap);
  };

  // ---- help / SDGs ----
  UI.helpHTML = function () {
    let h = '<div class="help-grid">' + D.HELP_TEXT.map(([k, v]) => `<div>${k}　${v}</div>`).join('') + '</div>';
    h += `<div class="prose"><h3>怎麼玩</h3>
      ・在晨曦鎮自由探索，頭上有 <b style="color:#ffb547">!</b> 的居民需要幫忙，靠近按 <kbd>E</kbd> 交談並接下任務。<br>
      ・頭上有 <b style="color:#5fcf8a">?</b> 的居民，代表任務要回報給他。<br>
      ・右上角小地圖與畫面中的金色光柱，會指引你前往目前追蹤的任務目標。<br>
      ・完成善行可以獲得 <b>善意值</b>，並提升所在街區與整座城鎮的 <b>幸福度</b>，城鎮環境會隨之改變。<br>
      ・撿起路邊垃圾、向路人打招呼等日常小事，也能累積善意值。<br>
      ・幸福度達到 70% 後，就能和林里長一起舉辦「晨曦節」。<br>
      ・遊戲會自動存檔，也可以按 <kbd>F5</kbd> 快速存檔或在選單中管理存檔。</div>`;
    return h;
  };
  UI.openHelp = function () { UI.openModal('🎮 操作說明', UI.helpHTML()); };
  UI.sdgHTML = function () {
    let h = `<div class="prose">2015 年，聯合國提出 <b>17 項永續發展目標（Sustainable Development Goals, SDGs）</b>，希望在 2030 年前，讓世界上每一個人都能過上更好的生活，同時守護我們的地球。核心精神是——<b style="color:#ffb547">「不遺落任何一個人」</b>。<br><br>
      在《善意迴響》中，你在晨曦鎮做的每一件好事，都對應著一項或多項 SDGs。看似微小的日常善行，正是讓世界更好的起點。</div><div class="sdg-grid">`;
    for (let i = 1; i <= 17; i++) h += `<div class="sdg-tile" style="background:${D.SDG[i].color}"><b>${i}</b>${D.SDG[i].name}</div>`;
    return h + '</div>';
  };

  // ---- pause menu ----
  UI.openMenu = function () {
    const wrap = U.el('div');
    const row = U.el('div', 'row');
    const mk = (label, fn, cls) => { const b = U.el('button', 'btn ' + (cls || ''), label); b.addEventListener('click', fn); row.appendChild(b); return b; };
    mk('▶ 繼續遊戲', UI.closeModal, 'primary');
    mk('💾 存檔 / 讀檔', () => UI.openSaves('game'));
    mk('⚙ 設定', UI.openSettings);
    mk('🎮 操作說明', UI.openHelp);
    mk('🌍 關於 SDGs', () => UI.openModal('🌍 關於 SDGs', UI.sdgHTML()));
    mk('🏠 回到標題畫面', () => {
      if (!KE.save.available() && !confirm('這個瀏覽器目前無法把存檔保存到本機，回到標題畫面會遺失進度。建議先在「存檔 / 讀檔」中匯出存檔。仍要回到標題嗎？')) return;
      KE.save.write('auto'); location.reload();
    }, 'danger');
    wrap.appendChild(row);
    wrap.appendChild(U.el('p', 'prose', '遊戲已暫停。進度會自動存檔到「自動存檔」欄位。'));
    UI.openModal('⏸ 選單', wrap);
  };

  // ---- save / load ----
  UI.openSaves = function (mode) {
    const wrap = U.el('div');
    if (!KE.save.available()) wrap.appendChild(U.el('p', 'prose', '⚠ 目前的瀏覽器設定不允許本機儲存（例如私密瀏覽或直接開啟檔案時的限制）。存檔只會保留到關閉分頁為止，請使用「匯出存檔」保存進度。'));
    for (const s of KE.save.SLOTS) {
      const info = KE.save.info(s);
      const row = U.el('div', 'save-slot');
      const left = U.el('div', '', `<b>${KE.save.slotName(s)}</b><div class="info">${info ? `${new Date(info.savedAt).toLocaleString('zh-TW')}・善意值 ${info.kindness}・幸福度 ${info.happiness}%・完成 ${info.done} 項・${U.fmtTime(info.playtime)}` : '（空）'}</div>`);
      const btns = U.el('div', 'row');
      if (mode === 'game' && s !== 'auto') {
        const b = U.el('button', 'btn', '儲存'); b.addEventListener('click', () => { KE.save.write(s); UI.toast('💾 已儲存到' + KE.save.slotName(s), 'good'); UI.openSaves(mode); }); btns.appendChild(b);
      }
      if (info) {
        const l = U.el('button', 'btn primary', '讀取');
        l.addEventListener('click', () => {
          try { if (mode === 'title') KE.startGame(s); else { KE.save.load(s); UI.closeModal(); UI.toast('📂 已讀取' + KE.save.slotName(s), 'good'); } }
          catch (e) { UI.toast('⚠ 讀取失敗：' + e.message); }
        });
        btns.appendChild(l);
        const del = U.el('button', 'btn danger', '刪除');
        del.addEventListener('click', () => { if (confirm(`確定要刪除「${KE.save.slotName(s)}」嗎？`)) { KE.save.remove(s); UI.openSaves(mode); } });
        btns.appendChild(del);
      }
      row.append(left, btns);
      wrap.appendChild(row);
    }
    const io = U.el('div', 'row'); io.style.marginTop = '12px';
    if (mode === 'game') { const ex = U.el('button', 'btn', '⬇ 匯出存檔（JSON）'); ex.addEventListener('click', KE.save.exportFile); io.appendChild(ex); }
    const file = document.createElement('input'); file.type = 'file'; file.accept = '.json,application/json'; file.style.display = 'none';
    const im = U.el('button', 'btn', '⬆ 匯入存檔'); im.addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      if (!file.files[0]) return;
      KE.save.importFile(file.files[0], (err, data) => {
        if (err) { UI.toast('⚠ 匯入失敗：' + err); return; }
        if (mode === 'title') KE.startGame(null, data);
        else { KE.save.apply(data); UI.closeModal(); UI.toast('📂 已匯入存檔', 'good'); }
      });
    });
    io.append(im, file);
    wrap.appendChild(io);
    UI.openModal('💾 存檔管理', wrap);
  };

  // ---- settings ----
  UI.openSettings = function () {
    const s = KE.settings;
    const wrap = U.el('div');
    const row = (label, ctrl) => { const r = U.el('div', 'setting-row', `<span>${label}</span>`); r.appendChild(ctrl); wrap.appendChild(r); };
    const sel = document.createElement('select');
    [['low', '低（較流暢）'], ['medium', '中'], ['high', '高（較精緻）']].forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; if (s.quality === v) o.selected = true; sel.appendChild(o); });
    sel.addEventListener('change', () => { s.quality = sel.value; KE.save.saveSettings(s); KE.applyQuality(); UI.toast('畫質已調整（陰影與草地密度會在重新開始後完整套用）'); });
    row('畫面品質', sel);
    const range = (val, min, max, step, fn) => { const r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = val; r.addEventListener('input', () => fn(+r.value)); return r; };
    row('音效音量', range(s.volume, 0, 1, 0.05, (v) => { s.volume = v; KE.audio.setVolume(v); KE.save.saveSettings(s); }));
    row('音樂音量', range(s.music, 0, 1, 0.05, (v) => { s.music = v; KE.audio.setMusic(v); KE.save.saveSettings(s); }));
    row('滑鼠靈敏度', range(s.sens, 0.3, 2.5, 0.1, (v) => { s.sens = v; KE.save.saveSettings(s); }));
    const inv = document.createElement('input'); inv.type = 'checkbox'; inv.checked = s.invertY;
    inv.addEventListener('change', () => { s.invertY = inv.checked; KE.save.saveSettings(s); });
    row('反轉鏡頭上下', inv);
    UI.openModal('⚙ 設定', wrap);
  };

  // ------------------------------------------------------------
  // Map (minimap + full map)
  // ------------------------------------------------------------
  let mapBase = null, miniBase = null;
  function drawBase(size, labels) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const x = c.getContext('2d');
    const S = size / 280, O = 140; // world [-140,140]
    const P = (wx) => (wx + O) * S;
    x.fillStyle = '#5b7f4a'; x.fillRect(0, 0, size, size);
    // district tint
    for (const id in D.DISTRICTS) {
      x.fillStyle = D.DISTRICTS[id].color + '22';
      if (id === 'river') x.fillRect(0, P(42), size, size - P(42));
      if (id === 'market') x.fillRect(P(28), 0, size - P(28), P(42));
      if (id === 'school') x.fillRect(0, 0, P(-28), P(42));
      if (id === 'square') x.fillRect(P(-28), 0, P(28) - P(-28), P(42));
    }
    // river
    x.fillStyle = '#4f8fb5'; x.fillRect(0, P(80), size, (96 - 80) * S);
    // roads
    x.fillStyle = '#d9d2c0';
    for (const r of D.ROADS) x.fillRect(P(r[0]), P(r[1]), (r[2] - r[0]) * S, (r[3] - r[1]) * S);
    // plaza
    x.fillStyle = '#efe4cc'; x.beginPath(); x.arc(P(0), P(0), 22 * S, 0, 7); x.fill();
    x.fillStyle = '#7fc4e8'; x.beginPath(); x.arc(P(0), P(0), 5 * S, 0, 7); x.fill();
    // schoolyard
    const y = D.SCHOOLYARD; x.fillStyle = '#c47a5a'; x.fillRect(P(y.x0), P(y.z0), (y.x1 - y.x0) * S, (y.z1 - y.z0) * S);
    // buildings
    for (const b of KE.world.buildings) {
      x.fillStyle = b.id ? '#8c6f5a' : '#a58f7c';
      x.fillRect(P(b.x - b.w / 2), P(b.z - b.d / 2), b.w * S, b.d * S);
    }
    if (labels === false) return c;
    // landmark labels
    x.font = `700 20px ${getComputedStyle(document.body).fontFamily}`;
    x.textAlign = 'center';
    for (const L of D.LANDMARKS) {
      x.fillStyle = 'rgba(0,0,0,.55)'; x.fillText(L.name, P(L.x) + 1, P(L.z) + 4 * S + 1);
      x.fillStyle = '#fff'; x.fillText(L.name, P(L.x), P(L.z) + 4 * S);
      void 0;
    }
    x.font = `900 30px ${getComputedStyle(document.body).fontFamily}`;
    for (const id in D.DISTRICTS) {
      const d = D.DISTRICTS[id];
      x.fillStyle = 'rgba(255,255,255,.75)';
      const lp = { square: [0, 34], market: [92, -58], school: [-92, -24], river: [-60, 106] }[id];
      x.fillText(d.name, P(lp[0]), P(lp[1]));
    }
    return c;
  }

  function markers() {
    const list = [];
    for (const n of KE.npcs.list) {
      const mk = n.markKind;
      list.push({ x: n.obj.position.x, z: n.obj.position.z, c: mk === 'offer' ? '#ffb547' : mk === 'turnin' ? '#5fcf8a' : '#e8e8e8', r: mk ? 5 : 3, label: n.def.name, npc: n.id, mk });
    }
    const t = KE.quests.currentTarget;
    if (t) list.push({ x: t.x, z: t.z, c: '#ff5a5a', r: 6, target: true });
    for (const q of KE.quests.active()) {
      const step = KE.quests.step(q), p = KE.quests.prog(q);
      if (step.type === 'collect') for (const it of KE.town.props[step.item]) if (!(p.got || []).includes(it.idx)) list.push({ x: it.pos.x, z: it.pos.z, c: '#ffe08a', r: 3.5, item: true });
    }
    return list;
  }

  UI.drawMinimap = function (pos, yaw) {
    const cv = $('minimap'), x = cv.getContext('2d');
    if (!miniBase) miniBase = drawBase(1120, false);
    const size = cv.width, zoom = 3.2; // px per metre
    const S = 1120 / 280;
    x.save();
    x.clearRect(0, 0, size, size);
    x.beginPath(); x.arc(size / 2, size / 2, size / 2, 0, 7); x.clip();
    x.fillStyle = '#3d5a35'; x.fillRect(0, 0, size, size);
    // draw base map region around player
    const sx = (pos.x + 140) * S, sz = (pos.z + 140) * S;
    const span = size / zoom * S;
    x.drawImage(miniBase, sx - span / 2, sz - span / 2, span, span, 0, 0, size, size);
    const W2 = (wx, wz) => [size / 2 + (wx - pos.x) * zoom, size / 2 + (wz - pos.z) * zoom];
    for (const m of markers()) {
      let [mx, my] = W2(m.x, m.z);
      const dx = mx - size / 2, dy = my - size / 2, d = Math.hypot(dx, dy);
      if (d > size / 2 - 8) { if (!m.target && !m.mk) continue; mx = size / 2 + (dx / d) * (size / 2 - 8); my = size / 2 + (dy / d) * (size / 2 - 8); }
      x.fillStyle = m.c; x.strokeStyle = '#222'; x.lineWidth = 1.5;
      x.beginPath(); x.arc(mx, my, m.r, 0, 7); x.fill(); x.stroke();
      if (m.mk) { x.fillStyle = '#2a1a00'; x.font = '900 8px sans-serif'; x.textAlign = 'center'; x.fillText(m.mk === 'offer' ? '!' : '?', mx, my + 3); }
    }
    // player arrow
    x.translate(size / 2, size / 2); x.rotate(-yaw + Math.PI);
    x.fillStyle = '#fff'; x.strokeStyle = '#ff7a1a'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(0, -9); x.lineTo(6, 7); x.lineTo(0, 3); x.lineTo(-6, 7); x.closePath(); x.fill(); x.stroke();
    x.restore();
    // N marker
    x.fillStyle = '#fff'; x.font = '700 12px sans-serif'; x.textAlign = 'center'; x.fillText('N', size / 2, 14);
  };

  UI.openMap = function () {
    const wrap = U.el('div');
    const cv = document.createElement('canvas'); cv.id = 'bigmap'; cv.width = cv.height = 1120;
    wrap.appendChild(cv);
    wrap.appendChild(U.el('div', 'map-legend', '<span style="--c:#ffb547">可接任務的居民 (!)</span><span style="--c:#5fcf8a">回報任務 (?)</span><span style="--c:#ff5a5a">追蹤目標</span><span style="--c:#ffe08a">任務物品</span><span style="--c:#fff">你的位置</span>'));
    const tip = U.el('p', 'prose', '提示：點選地圖上的居民標記，可以查看他是誰。'); tip.style.textAlign = 'center';
    wrap.appendChild(tip);
    UI.openModal('🗺 晨曦鎮地圖', wrap);
    if (!mapBase) mapBase = drawBase(1120);
    const x = cv.getContext('2d');
    const S = 1120 / 280;
    const P = (w) => (w + 140) * S;
    function draw() {
      x.drawImage(mapBase, 0, 0);
      const t = performance.now() / 1000;
      for (const m of markers()) {
        x.fillStyle = m.c; x.strokeStyle = '#222'; x.lineWidth = 2;
        const r = m.r * 2 * (m.target ? 1 + Math.sin(t * 5) * 0.15 : 1) * (UI._mapFocus && m.npc === UI._mapFocus ? 1.6 + Math.sin(t * 6) * 0.3 : 1);
        x.beginPath(); x.arc(P(m.x), P(m.z), r, 0, 7); x.fill(); x.stroke();
        if (m.mk) { x.fillStyle = '#2a1a00'; x.font = '900 16px sans-serif'; x.textAlign = 'center'; x.fillText(m.mk === 'offer' ? '!' : '?', P(m.x), P(m.z) + 6); }
        if (m.label && (m.mk || UI._mapFocus === m.npc)) { x.font = `700 18px ${getComputedStyle(document.body).fontFamily}`; x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(m.label, P(m.x), P(m.z) - 16); }
      }
      const p = KE.player.pos;
      x.save(); x.translate(P(p.x), P(p.z)); x.rotate(-KE.player.yaw + Math.PI);
      x.fillStyle = '#fff'; x.strokeStyle = '#ff7a1a'; x.lineWidth = 4;
      x.beginPath(); x.moveTo(0, -20); x.lineTo(13, 15); x.lineTo(0, 7); x.lineTo(-13, 15); x.closePath(); x.fill(); x.stroke();
      x.restore();
      UI._mapRaf = requestAnimationFrame(draw);
    }
    draw();
    cv.addEventListener('click', (e) => {
      const r = cv.getBoundingClientRect();
      const wx = ((e.clientX - r.left) / r.width) * 280 - 140, wz = ((e.clientY - r.top) / r.height) * 280 - 140;
      let best = null, bd = 8;
      for (const n of KE.npcs.list) { const d = U.dist2(wx, wz, n.obj.position.x, n.obj.position.z); if (d < bd) { bd = d; best = n; } }
      if (best) {
        UI._mapFocus = best.id;
        const q = D.QUESTS.find((qq) => qq.giver === best.id && KE.quests.status(qq) !== 'done');
        tip.innerHTML = `<b>${U.esc(best.def.name)}</b>（${U.esc(best.def.role)}）${q ? `・相關任務：${U.esc(q.title)}` : ''}`;
      }
    });
    UI._modalClose = () => { UI._mapFocus = null; };
  };

  // ------------------------------------------------------------
  // Ending
  // ------------------------------------------------------------
  UI.showEnding = function () {
    const st = KE.state;
    if (!st.isDone('festival')) return;
    st.flags.endingSeen = true;
    KE.save.auto();
    const wrap = U.el('div', 'prose');
    wrap.innerHTML = `<p style="font-size:17px">晨曦節的燈籠一盞盞亮起，廣場上擠滿了笑著的人。</p>
      <p>你修好的噴水池在唱歌，你種下的小樹正努力長高，清溪裡的魚又開始跳躍。小傑自己推著輪椅來到廣場，廖阿嬤坐在新的長椅上，和小葵一起逗著貓咪麻糬。</p>
      <p>你做的都不是什麼驚天動地的大事——撿起一個垃圾、陪一位長輩過橋、把一本書還回圖書館。<b style="color:#ffb547">但善意會迴響。</b>它從一個人傳到另一個人，最後改變了整座城鎮。</p>
      <p>聯合國的 17 項永續發展目標，聽起來很遙遠，其實就藏在每一天的生活裡。<br>謝謝你，讓晨曦鎮——也讓這個世界——變得更好一點。</p>
      <div class="town-grid" style="margin-top:12px">
        <div class="town-card"><h4>♥ 最終善意值</h4><div class="big-num">${st.kindness}</div>${KE.town.rank(st.kindness).name}</div>
        <div class="town-card"><h4>☀ 城鎮幸福度</h4><div class="big-num">${Math.round(KE.town.happiness() * 100)}%</div></div>
        <div class="town-card"><h4>🌱 善行</h4>任務 ${st.stats.deeds} 項・日常小善行 ${st.stats.small} 次<br>遊玩時間 ${U.fmtTime(st.playtime)}</div>
      </div>
      <p style="margin-top:12px">你可以繼續在晨曦鎮自由漫步，欣賞你親手改變的風景。🌅</p>`;
    const b = U.el('button', 'btn primary', '繼續漫步晨曦鎮'); b.addEventListener('click', UI.closeModal);
    wrap.appendChild(b);
    UI.openModal('🌅 尾聲：善意的迴響', wrap);
  };
})();
