/* 善意迴響 — save / load (localStorage + JSON export/import) */
(function () {
  'use strict';
  const KE = window.KE;
  const D = KE.data, U = KE.util;
  const S = (KE.save = {});
  const PREFIX = 'kindnessEcho.save.';
  const VERSION = 2;
  S.SLOTS = ['auto', '1', '2', '3'];
  S.slotName = (s) => (s === 'auto' ? '自動存檔' : '存檔 ' + s);

  function storage() {
    try { const k = '__ke_test'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; }
    catch (e) { return null; }
  }
  S.available = () => !!storage();
  const memory = {}; // fallback when localStorage is blocked (e.g. some file:// setups)

  S.serialize = function () {
    const st = KE.state, p = KE.player;
    return {
      game: 'kindness-echo', version: VERSION, savedAt: Date.now(),
      playtime: st.playtime, kindness: st.kindness, hour: st.hour, tracked: st.tracked,
      quests: JSON.parse(JSON.stringify(st.quests)), flags: JSON.parse(JSON.stringify(st.flags)),
      doneAt: Object.assign({}, st.doneAt), stats: Object.assign({}, st.stats),
      player: { x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(3) },
      summary: { happiness: Math.round(KE.town.happiness() * 100), done: Object.values(st.quests).filter((q) => q.s === 'done').length },
    };
  };

  // migrations: version -> fn(data) returning data of version+1
  const MIGRATE = {
    1: (d) => { d.stats = d.stats || { deeds: 0, small: 0 }; d.flags = d.flags || {}; d.version = 2; return d; },
  };

  // keep only well-formed progress fields for the given step
  function idxList(a, max) { return Array.isArray(a) ? [...new Set(a.filter((n) => Number.isInteger(n) && n >= 0 && n < max))] : []; }
  function cleanProg(step, p) {
    p = p && typeof p === 'object' ? p : {};
    const out = {};
    if (step.type === 'collect') out.got = idxList(p.got, (D.ITEMS[step.item] || { pos: [] }).pos.length).slice(0, step.count);
    if (step.type === 'deliver') { out.n = U.clamp(Math.floor(+p.n || 0), 0, step.pickups.length - 1); out.carrying = !!p.carrying; }
    if (step.type === 'hold') out.done = idxList(p.done, step.spots.length);
    if (step.type === 'invite') out.invited = Array.isArray(p.invited) ? [...new Set(p.invited.filter((x) => step.npcs.includes(x)))] : [];
    if (step.type === 'escort' && isFinite(p.x) && isFinite(p.z)) { out.x = U.clamp(+p.x, -130, 130); out.z = U.clamp(+p.z, -130, 130); }
    return out;
  }

  S.validate = function (raw) {
    if (!raw || typeof raw !== 'object' || raw.game !== 'kindness-echo') throw new Error('不是《善意迴響》的存檔');
    let d = JSON.parse(JSON.stringify(raw));
    let guard = 0;
    while ((d.version || 1) < VERSION && guard++ < 10) {
      const fn = MIGRATE[d.version || 1];
      if (!fn) throw new Error('無法升級舊版存檔');
      d = fn(d);
    }
    if (d.version > VERSION) throw new Error('存檔版本比遊戲新，請更新遊戲');
    const quests = {};
    for (const id in d.quests || {}) {
      const q = D.QUEST_BY_ID[id];
      const v = d.quests[id];
      if (!q || !v || (v.s !== 'active' && v.s !== 'done')) continue;
      if (v.s === 'active') {
        const step = U.clamp(Math.floor(+v.step || 0), 0, q.steps.length - 1);
        quests[id] = { s: 'active', step, prog: cleanProg(q.steps[step], v.prog) };
      } else quests[id] = { s: 'done', step: q.steps.length };
    }
    const flags = d.flags || {};
    return {
      kindness: Math.max(0, Math.floor(+d.kindness || 0)),
      playtime: Math.max(0, +d.playtime || 0),
      hour: U.clamp(+d.hour || 6.4, 0, 24),
      tracked: D.QUEST_BY_ID[d.tracked] && quests[d.tracked] && quests[d.tracked].s === 'active' ? d.tracked : null,
      quests,
      flags: {
        litter: Array.isArray(flags.litter) ? flags.litter.filter((n) => Number.isInteger(n)) : [],
        greeted: Array.isArray(flags.greeted) ? flags.greeted.filter((n) => typeof n === 'string') : [],
        intro: !!flags.intro, festivalHinted: !!flags.festivalHinted, endingSeen: !!flags.endingSeen,
      },
      doneAt: d.doneAt || {},
      stats: { deeds: +((d.stats || {}).deeds) || 0, small: +((d.stats || {}).small) || 0 },
      player: d.player && isFinite(d.player.x) && isFinite(d.player.z) ? { x: U.clamp(d.player.x, -130, 130), z: U.clamp(d.player.z, -130, 130), yaw: +d.player.yaw || 0 } : { x: 0, z: 14, yaw: Math.PI },
    };
  };

  S.write = function (slot) {
    const data = S.serialize();
    const json = JSON.stringify(data);
    const ls = storage();
    try {
      if (ls) {
        const prev = ls.getItem(PREFIX + slot);
        if (prev) ls.setItem(PREFIX + slot + '.bak', prev);
        ls.setItem(PREFIX + slot, json);
      } else memory[slot] = json;
      return true;
    } catch (e) { console.warn('save failed', e); memory[slot] = json; return false; }
  };
  S.read = function (slot) {
    const ls = storage();
    let json = null;
    try { json = ls ? ls.getItem(PREFIX + slot) : memory[slot]; } catch (e) { json = memory[slot]; }
    if (!json) return null;
    try { return JSON.parse(json); } catch (e) {
      // corrupt: try the backup copy
      try { const b = ls && ls.getItem(PREFIX + slot + '.bak'); return b ? JSON.parse(b) : null; } catch (e2) { return null; }
    }
  };
  S.info = function (slot) {
    const d = S.read(slot);
    if (!d) return null;
    return { savedAt: d.savedAt, playtime: d.playtime, kindness: d.kindness, happiness: d.summary ? d.summary.happiness : null, done: d.summary ? d.summary.done : null };
  };
  S.remove = function (slot) {
    const ls = storage();
    try { if (ls) { ls.removeItem(PREFIX + slot); ls.removeItem(PREFIX + slot + '.bak'); } } catch (e) { /* ignore */ }
    delete memory[slot];
  };
  S.latest = function () {
    let best = null;
    for (const s of S.SLOTS) { const i = S.info(s); if (i && (!best || i.savedAt > best.info.savedAt)) best = { slot: s, info: i }; }
    return best;
  };

  // apply validated data to the running game
  S.apply = function (raw) {
    const v = S.validate(raw);
    const st = KE.newState();
    Object.assign(st, { kindness: v.kindness, playtime: v.playtime, hour: v.hour, tracked: v.tracked, quests: v.quests, flags: v.flags, doneAt: v.doneAt, stats: v.stats });
    KE.state = st;
    KE.quests.carrying = null;
    KE.chars.setCarry(KE.player.obj, null);
    // reset NPCs to their story positions
    for (const n of KE.npcs.list) { n.mode = 'idle'; KE.npcs.setHome(n.id, n.def.x, n.def.z, n.def.face || 0); }
    KE.player.setPosition(v.player.x, v.player.z, v.player.yaw);
    KE.town.applyWorldState();
    for (const q of KE.quests.active()) KE.quests.enterStep(q);
    KE.quests.refreshProps();
    if (!st.tracked) { const a = KE.quests.active()[0]; st.tracked = a ? a.id : null; }
    clearTimeout(KE.ui._endingT);
    KE.ui.refreshHUD();
    if (st.isDone('festival') && !st.flags.endingSeen) KE.ui._endingT = setTimeout(() => KE.running && KE.ui.showEnding(), 1500);
  };
  S.load = function (slot) {
    const d = S.read(slot);
    if (!d) throw new Error('這個欄位沒有存檔');
    S.apply(d);
  };

  let autoTimer = null;
  S.auto = function () {
    if (!KE.running) return;
    clearTimeout(autoTimer);
    autoTimer = setTimeout(() => S.write('auto'), 600);
  };

  S.exportFile = function () {
    const blob = new Blob([JSON.stringify(S.serialize(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    const d = new Date();
    a.href = URL.createObjectURL(blob);
    a.download = `善意迴響存檔-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  S.importFile = function (file, cb) {
    const r = new FileReader();
    r.onload = () => {
      try { const d = JSON.parse(r.result); S.validate(d); cb(null, d); }
      catch (e) { cb(e.message || '檔案格式錯誤'); }
    };
    r.onerror = () => cb('無法讀取檔案');
    r.readAsText(file);
  };

  // settings
  const SKEY = 'kindnessEcho.settings';
  S.defaultSettings = { quality: 'medium', volume: 0.7, music: 0.5, sens: 1, invertY: false };
  S.loadSettings = function () {
    try { const ls = storage(); const d = ls && JSON.parse(ls.getItem(SKEY) || 'null'); return Object.assign({}, S.defaultSettings, d || {}); }
    catch (e) { return Object.assign({}, S.defaultSettings); }
  };
  S.saveSettings = function (s) { try { const ls = storage(); if (ls) ls.setItem(SKEY, JSON.stringify(s)); } catch (e) { /* ignore */ } };
})();
