/* 善意迴響 — NPCs: quest characters, townsfolk, escort, labels */
(function () {
  'use strict';
  const KE = window.KE;
  const U = KE.util, D = KE.data, W = KE.world;
  const N = (KE.npcs = {});

  N.list = [];
  N.byId = {};
  N.walkers = [];
  N.trail = [];

  N.init = function (scene) {
    N.scene = scene;
    N.labelLayer = document.getElementById('hud');
    for (const id in D.NPCS) {
      const def = D.NPCS[id];
      const obj = KE.chars.makeHuman(def.look);
      obj.position.set(def.x, W.groundY(def.x, def.z), def.z);
      obj.rotation.y = def.face || 0;
      scene.add(obj);
      const label = U.el('div', 'npc-label hidden');
      N.labelLayer.appendChild(label);
      const marker = KE.chars.makeMarker('offer');
      marker.visible = false; scene.add(marker);
      const n = { id, def, obj, home: { x: def.x, z: def.z, face: def.face || 0 }, label, marker, markKind: null, talking: false, speed: 0, mode: 'idle', homeFace: def.face || 0 };
      n.collider = W.addCircle(def.x, def.z, 0.45, 2, 'npc');
      N.list.push(n); N.byId[id] = n;
    }
    // townsfolk pool
    const looks = [];
    const r = U.rng(321);
    const tops = ['#4f7cac', '#c75b5b', '#e0a458', '#6a994e', '#8e7dbe', '#3d5a80', '#ee6c4d', '#98c1d9', '#f2cc8f', '#81b29a', '#b56576', '#355070'];
    const hairs = ['#1a1a1a', '#3b2b25', '#5a3825', '#7a4a2a', '#c9c9c9', '#2a1d18'];
    const styles = ['short', 'long', 'bun', 'ponytail', 'short', 'bald'];
    for (let i = 0; i < 30; i++) {
      const child = r() < 0.15, elder = !child && r() < 0.18;
      looks.push({
        skin: ['#f0c9a8', '#e2b591', '#c99a72', '#b07e55', '#eac3a0'][Math.floor(r() * 5)],
        hair: elder ? '#d8d8d8' : hairs[Math.floor(r() * hairs.length)], hairStyle: styles[Math.floor(r() * styles.length)],
        top: tops[Math.floor(r() * tops.length)], bottom: ['#2f3640', '#3e3e48', '#5a5040', '#2a3a46', '#444'][Math.floor(r() * 5)],
        hat: r() < 0.15 ? tops[Math.floor(r() * tops.length)] : null, elder, child, scale: child ? 0.68 : 0.92 + r() * 0.12,
      });
    }
    looks.forEach((lk, i) => {
      const obj = KE.chars.makeHuman(lk);
      obj.visible = false; scene.add(obj);
      const w = { obj, active: false, target: null, speed: lk.elder ? 1.1 : lk.child ? 2.2 : 1.5 + r() * 0.5, idle: 0, i, lineIdx: Math.floor(r() * 4), name: ['鎮民', '路過的居民', '鄰居', '散步的人'][i % 4] };
      const p = randomSidewalkPoint(r);
      obj.position.set(p.x, 0, p.z);
      N.walkers.push(w);
    });
    N._r = U.rng(99);
  };

  function randomSidewalkPoint(r) {
    for (let k = 0; k < 30; k++) {
      const rd = D.ROADS[Math.floor(r() * D.ROADS.length)];
      const horizontal = rd[2] - rd[0] > rd[3] - rd[1];
      const side = r() < 0.5 ? -1 : 1;
      const t = r();
      let x, z;
      if (horizontal) { x = U.lerp(rd[0] + 6, rd[2] - 6, t); z = side < 0 ? rd[1] - 1.1 : rd[3] + 1.1; }
      else { z = U.lerp(rd[1] + 6, rd[3] - 6, t); x = side < 0 ? rd[0] - 1.1 : rd[2] + 1.1; }
      if (z > D.WORLD.river.z0 - 4 && z < D.WORLD.river.z1 + 4) continue;
      if (Math.max(Math.abs(x), Math.abs(z)) > 115) continue;
      if (r() < 0.3) { const a = r() * 6.28, d = 8 + r() * 12; x = Math.cos(a) * d; z = Math.sin(a) * d; }
      return { x, z };
    }
    return { x: 0, z: 10 };
  }

  N.setTownsfolkCount = function (n) {
    N.walkers.forEach((w, i) => {
      const on = i < n;
      if (on && !w.active) { const p = randomSidewalkPoint(N._r || Math.random); w.obj.position.set(p.x, W.groundY(p.x, p.z), p.z); }
      w.active = on; w.obj.visible = on;
    });
  };

  N.setHome = function (id, x, z, face) {
    const n = N.byId[id];
    if (!n) return;
    n.home = { x, z, face: face == null ? n.home.face : face };
    n.obj.position.set(x, W.groundY(x, z), z);
    n.obj.rotation.y = n.home.face;
    W.moveCircle(n.collider, x, z);
    n.collider.enabled = true;
  };

  N.faceTo = function (n, x, z) {
    n.obj.rotation.y = Math.atan2(x - n.obj.position.x, z - n.obj.position.z);
  };

  const v3 = new THREE.Vector3();
  N.update = function (dt, playerPos, camera) {
    const t = performance.now() / 1000;
    for (const n of N.list) {
      const o = n.obj;
      let speed = 0;
      if (n.mode === 'follow') {
        // escort: walk along the player's breadcrumb trail so she can follow around corners
        const tr = N.trail;
        const lastP = tr[tr.length - 1];
        if (!lastP || Math.hypot(playerPos.x - lastP.x, playerPos.z - lastP.z) > 1.2) { tr.push({ x: playerPos.x, z: playerPos.z }); if (tr.length > 400) tr.shift(); }
        const dpx = playerPos.x - o.position.x, dpz = playerPos.z - o.position.z, d = Math.hypot(dpx, dpz);
        n.followDist = d;
        // drop trail points she has already reached (or that are behind a shortcut)
        while (tr.length > 1 && Math.hypot(tr[0].x - o.position.x, tr[0].z - o.position.z) < 1.0) tr.shift();
        if (d > 2.2) {
          const tgt = tr.length ? tr[0] : { x: playerPos.x, z: playerPos.z };
          let dx = tgt.x - o.position.x, dz = tgt.z - o.position.z, dd = Math.hypot(dx, dz);
          if (dd < 0.05) { dx = dpx; dz = dpz; dd = d; }
          const sp = Math.min(d > 12 ? 2.2 : 2.7, d * 0.9);
          let nx = o.position.x + (dx / dd) * sp * dt, nz = o.position.z + (dz / dd) * sp * dt;
          const res = W.resolve(nx, nz, 0.35, null);
          nx = res.x; nz = res.z;
          speed = sp;
          o.position.set(nx, W.groundY(nx, nz), nz);
          o.rotation.y = Math.atan2(dx, dz);
          n.collider.enabled = false; // do not block the player while following
        }
      } else {
        const dp = Math.hypot(playerPos.x - o.position.x, playerPos.z - o.position.z);
        // turn toward player when near
        if (dp < 5 || n.talking) {
          const want = Math.atan2(playerPos.x - o.position.x, playerPos.z - o.position.z);
          o.rotation.y += U.angleDiff(o.rotation.y, want) * Math.min(1, dt * 5);
        } else {
          o.rotation.y += U.angleDiff(o.rotation.y, n.home.face) * Math.min(1, dt * 2);
        }
      }
      KE.chars.animate(o, dt, speed, { talk: n.talking, wave: !n.talking && n.markKind === 'offer' && Math.hypot(playerPos.x - o.position.x, playerPos.z - o.position.z) < 9 && Math.sin(t * 1.3 + n.id.length) > 0.3 });
      // marker
      const mk = KE.quests ? KE.quests.npcMark(n.id) : null;
      if (mk !== n.markKind) {
        n.markKind = mk;
        if (mk) { const s = KE.chars.makeMarker(mk); n.marker.material = s.material; }
      }
      n.marker.visible = !!mk;
      if (mk) {
        const h = (n.def.look.scale || 1) * (n.def.look.wheelchair ? 1.55 : 2.15);
        n.marker.position.set(o.position.x, o.position.y + h + 0.35 + Math.sin(t * 3) * 0.08, o.position.z);
      }
    }
    // labels
    const w = window.innerWidth, h = window.innerHeight;
    for (const n of N.list) {
      const o = n.obj;
      const d = Math.hypot(playerPos.x - o.position.x, playerPos.z - o.position.z);
      if (d > 22 || n.marker.visible && d > 40) { n.label.classList.add('hidden'); continue; }
      const hh = (n.def.look.scale || 1) * (n.def.look.wheelchair ? 1.45 : 2.0);
      v3.set(o.position.x, o.position.y + hh + (n.marker.visible ? 0.75 : 0.25), o.position.z).project(camera);
      if (v3.z > 1 || v3.x < -1.1 || v3.x > 1.1 || v3.y < -1.1 || v3.y > 1.1) { n.label.classList.add('hidden'); continue; }
      const mark = n.markKind === 'offer' ? '<span class="mark">!</span>' : n.markKind === 'turnin' ? '<span class="mark done">?</span>' : '';
      const html = mark + U.esc(n.def.name);
      if (n.label._h !== html) { n.label.innerHTML = html; n.label._h = html; }
      n.label.style.left = ((v3.x + 1) / 2) * w + 'px';
      n.label.style.top = ((1 - v3.y) / 2) * h + 'px';
      n.label.style.opacity = U.clamp(1.4 - d / 18, 0.25, 1);
      n.label.classList.remove('hidden');
    }
    // townsfolk
    for (const wk of N.walkers) {
      if (!wk.active) continue;
      const o = wk.obj;
      if (wk.chat > 0) { wk.chat -= dt; KE.chars.animate(o, dt, 0, { talk: true }); continue; }
      if (!wk.target || wk.idle > 0) {
        if (wk.idle > 0) { wk.idle -= dt; KE.chars.animate(o, dt, 0); continue; }
        wk.target = randomSidewalkPoint(N._r);
        // prefer nearby targets
        if (Math.hypot(wk.target.x - o.position.x, wk.target.z - o.position.z) > 70) {
          const a = Math.random() * 6.28;
          wk.target = { x: o.position.x + Math.cos(a) * 25, z: o.position.z + Math.sin(a) * 25 };
        }
        wk.stuck = 0;
      }
      const dx = wk.target.x - o.position.x, dz = wk.target.z - o.position.z, d = Math.hypot(dx, dz);
      if (d < 0.6) { wk.target = null; wk.idle = 1 + Math.random() * 4; continue; }
      const sp = wk.speed;
      let nx = o.position.x + (dx / d) * sp * dt, nz = o.position.z + (dz / d) * sp * dt;
      const res = W.resolve(nx, nz, 0.3, null);
      const movedSq = (res.x - o.position.x) ** 2 + (res.z - o.position.z) ** 2;
      if (movedSq < (sp * dt * 0.3) ** 2) { wk.stuck += dt; if (wk.stuck > 1.2) { wk.target = null; wk.idle = 0.5; } }
      // keep out of the river
      if (res.z > D.WORLD.river.z0 - 2 && res.z < D.WORLD.river.z1 + 2 && !W.onBridge(res.x, res.z)) { wk.target = null; continue; }
      o.position.set(res.x, W.groundY(res.x, res.z), res.z);
      o.rotation.y += U.angleDiff(o.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
      KE.chars.animate(o, dt, sp);
    }
  };

  // nearest townsfolk within radius (for greeting)
  N.nearestWalker = function (pos, rad) {
    let best = null, bd = rad;
    for (const wk of N.walkers) {
      if (!wk.active) continue;
      const d = Math.hypot(wk.obj.position.x - pos.x, wk.obj.position.z - pos.z);
      if (d < bd) { bd = d; best = wk; }
    }
    return best;
  };
})();
