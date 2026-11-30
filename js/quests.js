/* 善意迴響 — game state, quest logic, interactions */
(function () {
  'use strict';
  const KE = window.KE;
  const U = KE.util, D = KE.data, W = KE.world;
  const Q = (KE.quests = {});

  // ------------------------------------------------------------
  // State
  // ------------------------------------------------------------
  KE.newState = function () {
    return {
      version: 2,
      kindness: 0,
      quests: {}, // id -> { s: 'active'|'done', step, prog }
      flags: { litter: [], greeted: [], intro: false },
      doneAt: {},
      playtime: 0,
      hour: 6.4,
      tracked: null,
      player: { x: 0, z: 14, yaw: Math.PI },
      stats: { deeds: 0, small: 0 },
      isDone(id) { return !!(this.quests[id] && this.quests[id].s === 'done'); },
      isActive(id) { return !!(this.quests[id] && this.quests[id].s === 'active'); },
    };
  };
  KE.state = KE.newState();

  Q.status = function (q) {
    const st = KE.state.quests[q.id];
    if (st) return st.s;
    if (q.requireHappiness && KE.town.happiness() * 100 < q.requireHappiness - 0.01) return 'locked';
    if (q.finale && !KE.state.isDone('benches')) return 'locked';
    return 'available';
  };
  Q.step = function (q) {
    const st = KE.state.quests[q.id];
    return st && st.s === 'active' ? q.steps[st.step] : null;
  };
  Q.prog = (q) => KE.state.quests[q.id].prog;
  Q.active = () => D.QUESTS.filter((q) => KE.state.isActive(q.id));

  // ------------------------------------------------------------
  // Kindness
  // ------------------------------------------------------------
  Q.addKindness = function (n, reason, worldPos) {
    const before = KE.town.rank(KE.state.kindness);
    KE.state.kindness += n;
    KE.ui.floatText('+' + n + ' 善意值', worldPos);
    if (reason) KE.ui.toast(`♥ ${reason}　+${n}`, 'heart');
    const after = KE.town.rank(KE.state.kindness);
    if (after !== before) {
      KE.ui.toast(`🌟 稱號升級：「${after.name}」`, 'good');
      KE.audio.play('levelup');
    }
    KE.ui.refreshHUD();
  };

  // ------------------------------------------------------------
  // Start / advance / complete
  // ------------------------------------------------------------
  Q.start = function (q) {
    KE.state.quests[q.id] = { s: 'active', step: 0, prog: {} };
    KE.state.tracked = q.id;
    Q.enterStep(q);
    KE.ui.toast(`📜 接下任務：${q.title}`, 'good');
    KE.audio.play('accept');
    Q.refreshProps();
    KE.ui.refreshHUD();
    KE.save.auto();
  };

  Q.enterStep = function (q) {
    const step = Q.step(q);
    if (!step) return;
    const prog = Q.prog(q);
    if (step.type === 'escort') {
      const n = KE.npcs.byId[step.npc];
      n.mode = 'follow';
      n.collider.enabled = false;
      KE.npcs.trail.length = 0;
      if (prog.x != null) { n.obj.position.set(prog.x, W.groundY(prog.x, prog.z), prog.z); }
    }
    if (step.type === 'deliver' && prog.carrying && !Q.carrying) {
      // resume carrying after loading a save made mid-trip
      const mesh = step.cargo === '木板' ? KE.chars.makePlank() : KE.chars.makeCrate();
      if (step.cargo === '木板') mesh.rotation.y = Math.PI / 2;
      KE.chars.setCarry(KE.player.obj, mesh);
      Q.carrying = { q: q.id };
    }
  };

  Q.advance = function (q) {
    const st = KE.state.quests[q.id];
    st.step++;
    st.prog = {};
    if (st.step >= q.steps.length) return Q.complete(q);
    Q.enterStep(q);
    KE.audio.play('step-done');
    KE.ui.toast(`✔ ${Q.step(q).text}`);
    Q.refreshProps();
    KE.ui.refreshHUD();
    KE.save.auto();
  };

  Q.complete = function (q, silent) {
    const st = KE.state.quests[q.id];
    st.s = 'done'; st.step = q.steps.length; delete st.prog;
    KE.state.doneAt[q.id] = KE.state.playtime;
    KE.state.stats.deeds++;
    if (KE.state.tracked === q.id) {
      const next = Q.active()[0];
      KE.state.tracked = next ? next.id : null;
    }
    const giver = KE.npcs.byId[q.giver];
    if (giver.mode === 'follow') { giver.mode = 'idle'; }
    const lastStep = q.steps[q.steps.length - 1];
    const speaker = lastStep.type === 'talk' ? KE.npcs.byId[lastStep.npc] : giver;
    if (Q.carrying && Q.carrying.q === q.id) { Q.carrying = null; KE.chars.setCarry(KE.player.obj, null); }
    Q.refreshProps();
    // commit everything first (so a save at any moment is consistent), then present it
    const hBefore = KE.town.lastHappiness || KE.town.happiness();
    if (silent) { KE.state.kindness += q.reward; KE.town.applyWorldState(); KE.ui.refreshHUD(); return; }
    Q.addKindness(q.reward, null, q.change.pos);
    KE.town.applyWorldState();
    const hAfter = KE.town.happiness();
    KE.save.auto();
    const finish = () => {
      KE.ui.echoBanner(q, Math.round((hAfter - hBefore) * 100));
      KE.player.showcase({ x: q.change.pos.x, y: 0, z: q.change.pos.z }, 4.2);
      KE.audio.play('complete');
      KE.ui.refreshHUD();
      KE.save.auto();
      // unlock check for the finale
      const fest = D.QUEST_BY_ID.festival;
      if (q.id !== 'festival' && Q.status(fest) === 'available' && !KE.state.flags.festivalHinted) {
        KE.state.flags.festivalHinted = true;
        setTimeout(() => KE.ui.toast('🏮 城鎮幸福度達到 70%！林里長好像有話想對你說。', 'good'), 5200);
      }
      if (q.id === 'festival') { clearTimeout(KE.ui._endingT); KE.ui._endingT = setTimeout(() => KE.ui.showEnding(), 5200); }
    };
    KE.ui.dialogue(speaker, q.done.slice(), null, finish);
  };

  // ------------------------------------------------------------
  // NPC interaction
  // ------------------------------------------------------------
  Q.npcMark = function (id) {
    for (const q of D.QUESTS) {
      const step = Q.step(q);
      if (!step) continue;
      if ((step.type === 'talk' || step.type === 'deduce') && step.npc === id) return 'turnin';
      if (step.type === 'invite' && step.npcs.includes(id) && !(Q.prog(q).invited || []).includes(id)) return 'turnin';
    }
    for (const q of D.QUESTS) if (q.giver === id && Q.status(q) === 'available') return 'offer';
    return null;
  };

  Q.talkTo = function (npc) {
    const id = npc.id;
    // 1. quest steps that target this NPC
    for (const q of D.QUESTS) {
      const step = Q.step(q);
      if (!step) continue;
      if (step.type === 'talk' && step.npc === id) {
        if (q.steps.indexOf(step) === q.steps.length - 1) { Q.advance(q); return; } // completion dialogue shown by complete()
        KE.ui.dialogue(npc, ['謝謝你！'], null, () => Q.advance(q));
        return;
      }
      if (step.type === 'deduce' && step.npc === id) {
        const ask = () => KE.ui.dialogue(npc, [step.question], step.options.map((o) => ({
          text: o.text,
          cb: () => {
            if (o.correct) KE.ui.dialogue(npc, [o.reply, '我們把錢包送回去給她吧！她應該在晨光咖啡。'], null, () => Q.advance(q));
            else KE.ui.dialogue(npc, [o.reply], null, ask);
          },
        })));
        KE.ui.dialogue(npc, ['你找到錢包了！太好了。我們來看看裡面有什麼線索。'], null, ask);
        return;
      }
      if (step.type === 'invite' && step.npcs.includes(id)) {
        const p = Q.prog(q); p.invited = p.invited || [];
        if (!p.invited.includes(id)) {
          KE.ui.dialogue(npc, ['晨曦節？', q.inviteLines[id]], null, () => {
            p.invited.push(id);
            KE.audio.play('pickup');
            KE.ui.toast(`🏮 已邀請 ${npc.def.name}（${p.invited.length}/${step.npcs.length}）`);
            if (p.invited.length >= step.npcs.length) Q.advance(q); else { KE.ui.refreshHUD(); KE.save.auto(); }
          });
          return;
        }
      }
    }
    // 2. offer a quest
    const offer = D.QUESTS.find((q) => q.giver === id && Q.status(q) === 'available');
    if (offer) {
      const sdgTxt = offer.sdg.map((n) => `SDG ${n}「${D.SDG[n].name}」`).join('、');
      KE.ui.dialogue(npc, offer.offer.slice(), [
        { text: '✅ ' + offer.accept, cb: () => { Q.start(offer); KE.ui.toast(`🌍 這個善行呼應 ${sdgTxt}`); } },
        { text: '⏳ ' + offer.decline, cb: () => {} },
      ]);
      return;
    }
    // 3. active quest given by this npc -> reminder
    const mine = D.QUESTS.find((q) => q.giver === id && KE.state.isActive(q.id));
    if (mine) {
      const step = Q.step(mine);
      if (step.type === 'escort') {
        KE.ui.dialogue(npc, ['慢慢走，阿嬤跟著你。診所就在橋的另一邊。'], null);
        return;
      }
      KE.ui.dialogue(npc, ['拜託你了！' + step.text + '。'], null);
      return;
    }
    // 4. locked finale hint
    const locked = D.QUESTS.find((q) => q.giver === id && Q.status(q) === 'locked');
    if (locked) {
      KE.ui.dialogue(npc, ['等晨曦鎮再多一點笑容的時候（城鎮幸福度 70%），我有件很重要的事想拜託你。', `現在的幸福度是 ${Math.round(KE.town.happiness() * 100)}%，繼續加油！`], null);
      return;
    }
    // 5. greeting
    const done = D.QUESTS.filter((q) => q.giver === id && KE.state.isDone(q.id));
    const lines = done.length ? done[done.length - 1].after.slice() : [npc.def.greet[Math.floor(Math.random() * npc.def.greet.length)]];
    const first = !KE.state.flags.greeted.includes(id);
    KE.ui.dialogue(npc, lines, null, () => {
      if (first) { KE.state.flags.greeted.push(id); KE.state.stats.small++; Q.addKindness(2, `向${npc.def.name}打招呼，溫暖從問候開始`, npc.obj.position); }
    });
  };

  // ------------------------------------------------------------
  // Interactables
  // ------------------------------------------------------------
  Q.carrying = null;
  // gather the list of possible interactions near the player
  Q.scan = function (pos) {
    const st = KE.state;
    const out = [];
    const add = (d, text, fn, kind, extra) => out.push(Object.assign({ d, text, fn, kind: kind || 'press' }, extra || {}));
    for (const n of KE.npcs.list) {
      const d = U.dist2(pos.x, pos.z, n.obj.position.x, n.obj.position.z);
      if (d < 3.0) add(d - (n.markKind ? 0.5 : 0), `與 ${n.def.name} 交談`, () => Q.talkTo(n));
    }
    for (const q of Q.active()) {
      const step = Q.step(q), p = Q.prog(q);
      if (step.type === 'collect') {
        for (const it of KE.town.props[step.item]) {
          if ((p.got || []).includes(it.idx)) continue;
          const d = U.dist2(pos.x, pos.z, it.pos.x, it.pos.z);
          if (d < 2.6) add(d - 1, `撿起${D.ITEMS[step.item].name}`, () => Q.collect(q, step, it));
        }
      } else if (step.type === 'minigame') {
        const d = U.dist2(pos.x, pos.z, step.at.x, step.at.z);
        if (d < 3.2) add(d - 1, step.text.replace(/^到[^，,]*[，,]/, ''), () => Q.playMini(q, step));
      } else if (step.type === 'deliver') {
        p.n = p.n || 0;
        if (!Q.carrying) {
          const pick = step.pickups[p.n];
          if (pick) { const d = U.dist2(pos.x, pos.z, pick.x, pick.z); if (d < 2.6) add(d - 1, `搬起${step.cargo}（${p.n + 1}/${step.pickups.length}）`, () => Q.pickCargo(q, step)); }
        } else if (Q.carrying.q === q.id) {
          const d = U.dist2(pos.x, pos.z, step.dropoff.x, step.dropoff.z);
          if (d < 3.4) add(d - 1, `放下${step.cargo}`, () => Q.dropCargo(q, step));
        }
      } else if (step.type === 'hold') {
        p.done = p.done || [];
        step.spots.forEach((s, i) => {
          if (p.done.includes(i)) return;
          const d = U.dist2(pos.x, pos.z, s.x, s.z);
          if (d < 2.4) add(d - 1, `按住 E ${step.verb}`, () => Q.holdDone(q, step, i), 'hold', { duration: step.duration, key: q.id + ':' + i });
        });
      }
    }
    // free good deeds: street litter, greeting townsfolk
    for (const l of KE.town.streetLitter) {
      if (!l.obj.visible) continue;
      const d = U.dist2(pos.x, pos.z, l.pos.x, l.pos.z);
      if (d < 2.2) add(d + 0.3, '撿起路邊的垃圾', () => Q.pickLitter(l));
    }
    const wk = KE.npcs.nearestWalker(pos, 2.4);
    if (wk) add(U.dist2(pos.x, pos.z, wk.obj.position.x, wk.obj.position.z) + 1.2, `向${wk.name}打招呼`, () => Q.greetWalker(wk));
    out.sort((a, b) => a.d - b.d);
    return out[0] || null;
  };

  Q.collect = function (q, step, it) {
    const p = Q.prog(q);
    p.got = p.got || [];
    p.got.push(it.idx);
    it.obj.visible = false; it.glow.visible = false;
    KE.audio.play(step.item === 'cat' ? 'meow' : 'pickup');
    KE.ui.floatText(`${D.ITEMS[step.item].icon} ${p.got.length}/${step.count}`, it.obj.position);
    if (p.got.length >= step.count) Q.advance(q);
    else { KE.ui.refreshHUD(); KE.save.auto(); }
  };

  Q.playMini = function (q, step) {
    KE.mini.open(step.game, step.params, (ok) => {
      if (ok) Q.advance(q);
      else KE.ui.toast('沒關係，準備好再回來試試看。');
    });
  };

  Q.pickCargo = function (q, step) {
    const p = Q.prog(q);
    const props = KE.town.cargoProps[p.n];
    const isPlank = step.cargo === '木板';
    const mesh = (isPlank ? KE.chars.makePlank() : KE.chars.makeCrate());
    if (isPlank) mesh.rotation.y = Math.PI / 2;
    KE.chars.setCarry(KE.player.obj, mesh);
    Q.carrying = { q: q.id };
    p.carrying = true;
    (isPlank ? props.plank : props.crate).visible = false;
    KE.audio.play('pickup');
    KE.ui.refreshHUD();
  };
  Q.dropCargo = function (q, step) {
    const p = Q.prog(q);
    KE.chars.setCarry(KE.player.obj, null);
    Q.carrying = null;
    p.carrying = false;
    p.n = (p.n || 0) + 1;
    KE.audio.play('drop');
    KE.ui.floatText(`📦 ${p.n}/${step.pickups.length}`, KE.player.pos);
    if (p.n >= step.pickups.length) Q.advance(q);
    else { Q.refreshProps(); KE.ui.refreshHUD(); KE.save.auto(); }
  };
  Q.holdDone = function (q, step, i) {
    const p = Q.prog(q);
    p.done = p.done || [];
    p.done.push(i);
    KE.audio.play('plant');
    KE.ui.floatText(`🌱 ${p.done.length}/${step.spots.length}`, { x: step.spots[i].x, y: 1, z: step.spots[i].z });
    KE.town.plantedPreview(i);
    if (p.done.length >= step.spots.length) Q.advance(q);
    else { KE.ui.refreshHUD(); KE.save.auto(); }
  };
  Q.pickLitter = function (l) {
    KE.state.flags.litter.push(l.idx);
    l.obj.visible = false;
    KE.state.stats.small++;
    KE.audio.play('pickup');
    Q.addKindness(1, '隨手撿起垃圾，讓街道更乾淨', l.obj.position);
    const left = KE.town.streetLitter.filter((x) => x.obj.visible).length;
    if (left === 0) { KE.ui.toast('🧹 你把全鎮路邊的垃圾都撿光了！', 'good'); Q.addKindness(10, '街道清潔小英雄'); }
    KE.save.auto();
  };
  Q.greetWalker = function (wk) {
    const tier = KE.town.happiness();
    const pool = tier < 0.45 ? D.TOWNSFOLK_LINES.low : tier < 0.8 ? D.TOWNSFOLK_LINES.mid : D.TOWNSFOLK_LINES.high;
    const line = pool[(wk.lineIdx++) % pool.length];
    wk.chat = 3; wk.target = null;
    wk.obj.rotation.y = Math.atan2(KE.player.pos.x - wk.obj.position.x, KE.player.pos.z - wk.obj.position.z);
    KE.ui.toast(`💬 ${wk.name}：「${line}」`);
    const key = 'w' + wk.i;
    if (!KE.state.flags.greeted.includes(key)) {
      KE.state.flags.greeted.push(key);
      KE.state.stats.small++;
      Q.addKindness(1, '主動向鄰居問好', wk.obj.position);
    }
    KE.audio.play('hello');
  };

  // escort monitoring
  Q.update = function (dt) {
    for (const q of Q.active()) {
      const step = Q.step(q);
      if (step.type === 'escort') {
        if (KE.ui.isBusy()) continue;
        const n = KE.npcs.byId[step.npc];
        const p = Q.prog(q);
        p.x = n.obj.position.x; p.z = n.obj.position.z;
        const d = n.followDist || 0;
        Q.escortWarn = d > 11;
        if (U.dist2(n.obj.position.x, n.obj.position.z, step.dest.x, step.dest.z) < 5) { n.mode = 'idle'; Q.advance(q); }
      }
    }
  };

  // ------------------------------------------------------------
  // props visibility
  // ------------------------------------------------------------
  Q.refreshProps = function () {
    const T = KE.town;
    for (const key in T.props) for (const it of T.props[key]) { it.obj.visible = false; it.glow.visible = false; }
    T.cargoProps.forEach((c) => { c.crate.visible = false; c.plank.visible = false; });
    for (const q of Q.active()) {
      const step = Q.step(q), p = Q.prog(q);
      if (step.type === 'collect') {
        for (const it of T.props[step.item]) {
          const got = (p.got || []).includes(it.idx);
          it.obj.visible = !got; it.glow.visible = !got;
        }
      }
      if (step.type === 'deliver') {
        const isPlank = step.cargo === '木板';
        step.pickups.forEach((pk, i) => {
          const c = T.cargoProps[i];
          const o = isPlank ? c.plank : c.crate;
          o.position.set(pk.x, isPlank ? 0.1 : 0.16, pk.z);
          o.visible = i >= (p.n || 0) && !(p.carrying && i === (p.n || 0));
        });
      }
    }
    // saplings planted so far (tree quest in progress)
    const tq = D.QUEST_BY_ID.trees;
    const tp = KE.state.isActive('trees') ? (Q.prog(tq).done || []) : [];
    T.plotSaplings.forEach((s, i) => (s.visible = tp.includes(i)));
  };

  // ------------------------------------------------------------
  // tracking: where should the player go next?
  // ------------------------------------------------------------
  Q.targetOf = function (q, from) {
    const step = Q.step(q);
    if (!step) {
      if (Q.status(q) === 'available') { const n = KE.npcs.byId[q.giver]; return { x: n.obj.position.x, z: n.obj.position.z }; }
      return null;
    }
    const p = Q.prog(q);
    const npcPos = (id) => { const n = KE.npcs.byId[id]; return { x: n.obj.position.x, z: n.obj.position.z }; };
    switch (step.type) {
      case 'talk': case 'deduce': return npcPos(step.npc);
      case 'invite': {
        const left = step.npcs.filter((id) => !(p.invited || []).includes(id));
        return nearest(left.map(npcPos), from);
      }
      case 'minigame': return step.at;
      case 'collect': return nearest(KE.town.props[step.item].filter((it) => !(p.got || []).includes(it.idx)).map((it) => it.pos), from);
      case 'deliver': return Q.carrying && Q.carrying.q === q.id ? step.dropoff : step.pickups[p.n || 0];
      case 'hold': return nearest(step.spots.filter((s, i) => !(p.done || []).includes(i)), from);
      case 'escort': return step.dest;
    }
    return null;
  };
  function nearest(list, from) {
    let best = null, bd = 1e9;
    for (const p of list) { const d = U.dist2(p.x, p.z, from.x, from.z); if (d < bd) { bd = d; best = p; } }
    return best;
  }

  Q.progressText = function (q) {
    const step = Q.step(q);
    if (!step) return '';
    const p = Q.prog(q);
    let t = step.text;
    if (step.type === 'collect') t += `（${(p.got || []).length}/${step.count}）`;
    if (step.type === 'deliver') t += `（${p.n || 0}/${step.pickups.length}）` + (p.carrying ? '　— 搬運中' : '');
    if (step.type === 'hold') t += `（${(p.done || []).length}/${step.spots.length}）`;
    if (step.type === 'invite') t += `（${(p.invited || []).length}/${step.npcs.length}）`;
    return t;
  };

  // beacon column at the tracked target
  Q.initBeacon = function (scene) {
    const g = new THREE.CylinderGeometry(0.6, 0.6, 40, 16, 1, true);
    g.translate(0, 20, 0);
    const c = KE.tex.canvas(4, 64), x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 64, 0, 0);
    gr.addColorStop(0, 'rgba(255,200,90,0.8)'); gr.addColorStop(1, 'rgba(255,200,90,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 4, 64);
    const t = new THREE.CanvasTexture(c);
    Q.beacon = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    Q.beacon.visible = false;
    scene.add(Q.beacon);
  };
  Q.updateBeacon = function (pos) {
    const id = KE.state.tracked;
    const q = id && D.QUEST_BY_ID[id];
    const t = q && Q.targetOf(q, pos);
    Q.currentTarget = t || null;
    if (!t) { Q.beacon.visible = false; return; }
    const d = U.dist2(pos.x, pos.z, t.x, t.z);
    Q.beacon.visible = d > 6;
    Q.beacon.position.set(t.x, W.groundY(t.x, t.z), t.z);
    Q.beacon.material.opacity = U.clamp((d - 6) / 20, 0.2, 0.9);
  };

  // finish a quest instantly (debug / testing)
  Q.debugComplete = function (id) {
    const q = D.QUEST_BY_ID[id];
    if (KE.state.isDone(id)) return;
    if (!KE.state.quests[id]) KE.state.quests[id] = { s: 'active', step: 0, prog: {} };
    Q.complete(q, true);
  };
})();
