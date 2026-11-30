/* 善意迴響 — town state: kindness, happiness, and the world changes good deeds cause */
(function () {
  'use strict';
  const KE = window.KE;
  const U = KE.util, D = KE.data, W = KE.world, C = KE.chars;
  const T = (KE.town = {});

  T.changes = {}; // questId -> { before: Object3D|null, after: Object3D|null, update?: fn }
  T.ownedColliders = {}; // questId -> colliders that only exist after the quest is done
  function own(id, c) { (T.ownedColliders[id] = T.ownedColliders[id] || []).push(c); c.enabled = false; return c; }
  T.anim = []; // per-frame animators {fn}

  // ------------------------------------------------------------
  // Derived values (never stored)
  // ------------------------------------------------------------
  T.districtHappiness = function (district) {
    const qs = D.QUESTS.filter((q) => q.district === district && !q.finale);
    const done = qs.filter((q) => KE.state.isDone(q.id)).length;
    let h = 0.2 + 0.8 * (done / qs.length);
    if (KE.state.isDone('festival')) h = 1;
    return U.clamp(h, 0, 1);
  };
  T.happiness = function () {
    const ds = Object.keys(D.DISTRICTS);
    let s = 0;
    for (const d of ds) s += T.districtHappiness(d);
    return s / ds.length;
  };
  T.rank = function (k) {
    let r = D.RANKS[0];
    for (const x of D.RANKS) if (k >= x.min) r = x;
    return r;
  };
  T.nextRank = function (k) {
    return D.RANKS.find((x) => x.min > k) || null;
  };

  // ------------------------------------------------------------
  // Build all before/after objects for quests
  // ------------------------------------------------------------
  function grp(parent) { const g = new THREE.Group(); (parent || W.dynamic).add(g); return g; }
  function mesh(geo, color, x, y, z, parent, opts) {
    opts = opts || {};
    const m = new THREE.Mesh(geo, opts.mat || C.mat(color, opts.rough || 0.7));
    m.position.set(x, y, z); m.castShadow = opts.shadow !== false; m.receiveShadow = true;
    parent.add(m); return m;
  }
  const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  T.build = function () {
    const ch = T.changes;
    const S = D.SPOTS;

    // --- fountain ---
    {
      const before = grp(), after = grp();
      const f = D.FOUNTAIN;
      // dry, stained basin + puddles + broken pipe
      mesh(new THREE.CircleGeometry(5.3, 40).rotateX(-Math.PI / 2), '#6d6a5e', f.x, 0.36, f.z, before, { rough: 1 });
      const pud = new THREE.MeshStandardMaterial({ color: 0x3d4a50, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.75 });
      for (const [x, z, s] of [[5, 6, 2.2], [7.5, 3, 1.4], [3.2, 8.2, 1.2]]) mesh(new THREE.CircleGeometry(s, 20).rotateX(-Math.PI / 2), 0, x, 0.07, z, before, { mat: pud, shadow: false });
      const pipe = mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 8), '#6b6f73', S.fountainValve.x + 0.8, 0.25, S.fountainValve.z + 0.5, before, { rough: 0.4 });
      pipe.rotation.z = Math.PI / 2; pipe.rotation.y = 0.6;
      // valve (both states)
      const valve = grp();
      mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 8), '#556', S.fountainValve.x, 0.4, S.fountainValve.z, valve, { rough: 0.4 });
      mesh(new THREE.TorusGeometry(0.22, 0.04, 6, 16), '#c0392b', S.fountainValve.x, 0.85, S.fountainValve.z, valve).rotation.x = Math.PI / 2;
      // water
      const wmat = new THREE.MeshStandardMaterial({ color: 0x5fb3d9, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85, normalMap: KE.tex.get('water') });
      mesh(new THREE.CircleGeometry(5.3, 40).rotateX(-Math.PI / 2), 0, f.x, 0.7, f.z, after, { mat: wmat, shadow: false });
      mesh(new THREE.CircleGeometry(2.2, 30).rotateX(-Math.PI / 2), 0, f.x, 2.42, f.z, after, { mat: wmat, shadow: false });
      // spout particles
      const N = 260;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(N * 3), seeds = [];
      for (let i = 0; i < N; i++) seeds.push({ a: Math.random() * 6.283, s: 0.6 + Math.random() * 0.7, t: Math.random() });
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xdff4ff, size: 0.12, transparent: true, opacity: 0.85, depthWrite: false }));
      pts.frustumCulled = false; after.add(pts);
      T.anim.push((dt) => {
        if (!after.visible) return;
        for (let i = 0; i < N; i++) {
          const s = seeds[i]; s.t += dt * 0.7; if (s.t > 1) s.t -= 1;
          const t = s.t * 1.1;
          const tier = i % 3 === 0;
          const r = tier ? t * 2.0 * s.s : t * 4.6 * s.s;
          const y = tier ? 3.7 + t * 2.6 - t * t * 4.6 : 2.5 + t * 1.2 - t * t * 3.2;
          pos[i * 3] = f.x + Math.cos(s.a) * r; pos[i * 3 + 1] = Math.max(y, 0.7); pos[i * 3 + 2] = f.z + Math.sin(s.a) * r;
        }
        geo.attributes.position.needsUpdate = true;
        wmat.normalMap.offset.x += dt * 0.05;
      });
      // green turf patches around plaza
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        mesh(new THREE.CircleGeometry(3.2, 24).rotateX(-Math.PI / 2), '#5f9a3e', Math.cos(a) * 11, 0.08, Math.sin(a) * 11, after, { rough: 1, shadow: false });
        for (let k = 0; k < 6; k++) mesh(new THREE.IcosahedronGeometry(0.15, 0), ['#ff6b8b', '#ffd23f', '#fff'][k % 3], Math.cos(a) * 11 + Math.cos(k) * 1.8, 0.25, Math.sin(a) * 11 + Math.sin(k) * 1.8, after, { shadow: false });
      }
      ch.fountain = { before, after };
    }

    // --- benches & plaza lamps ---
    {
      const before = grp(), after = grp();
      for (const b of D.BENCHES) {
        // broken: tilted seat, one leg
        const g = grp(before); g.position.set(b.x, 0, b.z); g.rotation.y = b.rot;
        const s = mesh(BOX(1.9, 0.1, 0.5), '#6e5a48', 0, 0.3, 0, g); s.rotation.z = 0.28;
        mesh(BOX(0.08, 0.48, 0.5), '#34383c', 0.8, 0.24, 0, g);
        const p = mesh(BOX(0.9, 0.08, 0.15), '#6e5a48', -0.6, 0.05, 0.6, g); p.rotation.y = 0.7;
        // fixed bench + flower pots
        const g2 = grp(after); g2.position.set(b.x, 0, b.z); g2.rotation.y = b.rot;
        mesh(BOX(1.9, 0.1, 0.5), '#a8754a', 0, 0.48, 0, g2);
        const back = mesh(BOX(1.9, 0.45, 0.08), '#a8754a', 0, 0.78, -0.25, g2); back.rotation.x = -0.15;
        for (const lx of [-0.8, 0.8]) mesh(BOX(0.08, 0.48, 0.5), '#2d3135', lx, 0.24, 0, g2);
        mesh(new THREE.CylinderGeometry(0.25, 0.2, 0.4, 10), '#b5651d', 1.4, 0.2, 0, g2);
        mesh(new THREE.IcosahedronGeometry(0.3, 0), '#e75480', 1.4, 0.55, 0, g2);
      }
      for (const b of D.BENCHES) W.addCircle(b.x, b.z, 0.8, 0.9, 'bench');
      ch.benches = { before, after, onApply: (done) => { W.mat.bulbPlaza.color.set(done ? 0xffffff : 0x888888); T.plazaLamps = done; } };
    }

    // --- cat house ---
    {
      const after = grp();
      const x = -12, z = 18;
      mesh(BOX(1.4, 0.9, 1.1), '#e8c07a', x, 0.45, z, after);
      const roof = mesh(new THREE.ConeGeometry(1.05, 0.6, 4), '#c0504d', x, 1.2, z, after); roof.rotation.y = Math.PI / 4;
      mesh(new THREE.CircleGeometry(0.28, 16), '#3a2a1a', x, 0.42, z + 0.56, after);
      const cat1 = C.makeCat('#e08a3a'); cat1.position.set(x + 1.2, 0, z + 0.4); cat1.rotation.y = 0.8; after.add(cat1);
      const cat2 = C.makeCat('#444'); cat2.position.set(x - 1.0, 0, z + 0.8); cat2.rotation.y = -0.5; after.add(cat2);
      mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.08, 12), '#5aa0d8', x + 0.6, 0.04, z + 1.0, after);
      own('cat', W.addBox(x - 0.75, z - 0.6, x + 0.75, z + 0.6, 1.4));
      T.anim.push((dt, t) => { if (after.visible) { cat1.userData.tail.rotation.z = Math.sin(t * 3) * 0.4; cat2.userData.tail.rotation.z = Math.sin(t * 2.4 + 1) * 0.4; } });
      ch.cat = { before: null, after };
    }

    // --- lost & found kiosk ---
    {
      const after = grp();
      const x = -16, z = -27;
      mesh(BOX(2.6, 2.4, 1.6), '#3d6fa5', x, 1.2, z, after);
      mesh(BOX(2.9, 0.15, 1.9), '#f4f0e6', x, 2.48, z, after);
      const sign = makeSignMesh('失物招領', '#3d6fa5', 2.2, 0.55); sign.position.set(x, 1.9, z + 0.82); after.add(sign);
      mesh(BOX(2.0, 0.08, 0.5), '#ddd', x, 1.0, z + 0.9, after);
      own('wallet', W.addBox(x - 1.4, z - 0.9, x + 1.4, z + 0.9, 2.5));
      ch.wallet = { before: null, after };
    }

    // --- shared kitchen fridge + lunch tables ---
    {
      const after = grp();
      const k = W.landmarks.kitchen;
      const fx = k.x - 4, fz = k.z - k.d / 2 - 0.6;
      mesh(BOX(1.0, 1.9, 0.8), '#e9f3f5', fx, 0.95, fz, after, { rough: 0.3 });
      mesh(BOX(0.06, 0.6, 0.04), '#888', fx + 0.4, 1.2, fz - 0.42, after);
      const s = makeSignMesh('愛心冰箱', '#e46b5a', 0.9, 0.3); s.position.set(fx, 1.55, fz - 0.42); s.rotation.y = Math.PI; after.add(s);
      for (const tx of [k.x + 1, k.x + 5]) {
        const tz = k.z - k.d / 2 - 4;
        mesh(BOX(2.2, 0.08, 1.0), '#c8a070', tx, 0.76, tz, after);
        for (const lx of [-0.9, 0.9]) mesh(BOX(0.08, 0.76, 0.9), '#555', tx + lx, 0.38, tz, after);
        for (const lz of [-0.9, 0.9]) mesh(BOX(2.0, 0.06, 0.35), '#a8754a', tx, 0.45, tz + lz, after);
        for (let i = 0; i < 3; i++) mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.07, 12), '#fff', tx - 0.6 + i * 0.6, 0.83, tz, after);
        own('bread', W.addBox(tx - 1.2, tz - 1.2, tx + 1.2, tz + 1.2, 0.8));
      }
      own('bread', W.addBox(fx - 0.5, fz - 0.4, fx + 0.5, fz + 0.4, 1.9));
      ch.bread = { before: null, after };
    }

    // --- free clothing rack ---
    {
      const after = grp(), base = grp();
      const x = D.SPOTS.clothes.x, z = D.SPOTS.clothes.z;
      // donation booth (always)
      mesh(BOX(2.6, 1.0, 1.0), '#c78bd6', x, 0.5, z - 0.8, base);
      const sb = makeSignMesh('愛心衣物站', '#8e44ad', 2.2, 0.5); sb.position.set(x, 1.4, z - 0.25); base.add(sb);
      mesh(BOX(0.6, 0.5, 0.5), '#b8895a', x - 0.6, 1.25, z - 0.8, base); mesh(BOX(0.6, 0.4, 0.5), '#b8895a', x + 0.6, 1.2, z - 0.8, base);
      W.addBox(x - 1.4, z - 1.4, x + 1.4, z - 0.2, 1.4);
      // rack
      const rx = x - 4;
      mesh(new THREE.CylinderGeometry(0.03, 0.03, 3, 6), '#999', rx, 1.6, z, after).rotation.z = Math.PI / 2;
      for (const sx of [-1.5, 1.5]) mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), '#999', rx + sx, 0.8, z, after);
      const cols = ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71', '#9b59b6', '#e67e22', '#1abc9c'];
      for (let i = 0; i < 7; i++) mesh(BOX(0.36, 0.7, 0.05), cols[i], rx - 1.2 + i * 0.4, 1.2, z, after).rotation.y = 0.15 * (i % 2 ? 1 : -1);
      const sg = makeSignMesh('免費取用', '#27ae60', 1.2, 0.35); sg.position.set(rx, 1.95, z + 0.05); after.add(sg);
      own('clothes', W.addBox(rx - 1.6, z - 0.3, rx + 1.6, z + 0.3, 1.8));
      ch.clothes = { before: null, after };
    }

    // --- vendor: bunting across market street + expanded stall ---
    {
      const after = grp();
      const cols = [0xe74c3c, 0xf1c40f, 0x3498db, 0x2ecc71, 0xe67e22, 0x9b59b6];
      const tri = new THREE.BufferGeometry();
      tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.25, 0, 0, 0.25, 0, 0, 0, -0.5, 0], 3)); tri.computeVertexNormals();
      for (let line = 0; line < 4; line++) {
        const x = 36 + line * 18;
        for (let i = 0; i <= 14; i++) {
          const t = i / 14, z = -13 + t * 26, y = 5.2 - Math.sin(t * Math.PI) * 1.0;
          const m = new THREE.Mesh(tri, new THREE.MeshStandardMaterial({ color: cols[(i + line) % cols.length], side: THREE.DoubleSide, roughness: 0.7 }));
          m.position.set(x, y, z); m.rotation.y = Math.PI / 2; after.add(m);
        }
        const rope = mesh(new THREE.CylinderGeometry(0.015, 0.015, 26, 4), '#ddd', x, 4.8, 0, after, { shadow: false }); rope.rotation.x = Math.PI / 2;
        for (const pz of [-13.5, 13.5]) mesh(new THREE.CylinderGeometry(0.06, 0.06, 5.4, 6), '#777', x, 2.7, pz, after);
      }
      // expanded stall: extra table with fruit crates
      const s = D.SPOTS.fruitStall;
      const ext = grp(after);
      mesh(BOX(3, 0.9, 1.2), '#b08860', s.x + 4.6, 0.45, s.z - 0.8, ext);
      for (let i = 0; i < 3; i++) { const c = C.makeCrate(['#f0a030', '#e04040', '#80c040'][i]); c.position.set(s.x + 3.7 + i * 0.9, 1.05, s.z - 0.8); ext.add(c); }
      const sg = makeSignMesh('在地好果', '#e67e22', 1.4, 0.4); sg.position.set(s.x + 4.6, 1.7, s.z - 1.45); sg.rotation.y = Math.PI; ext.add(sg);
      own('vendor', W.addBox(s.x + 3.1, s.z - 1.4, s.x + 6.1, s.z - 0.2, 1));
      ch.vendor = { before: null, after };
    }

    // --- recycling station / litter heaps ---
    {
      const before = grp(), after = grp();
      const r = U.rng(66);
      for (const [hx, hz] of [[66, 28], [56, -20], [92, -18], [70, 20]]) {
        for (let i = 0; i < 14; i++) { const l = C.makeLitter(i % 4, r); l.position.set(hx + (r() - 0.5) * 2.4, 0.02, hz + (r() - 0.5) * 2); before.add(l); }
        mesh(new THREE.IcosahedronGeometry(0.5, 0), '#2b2b2b', hx, 0.3, hz, before, { rough: 0.4 }).scale.set(1.2, 0.7, 1);
      }
      const s = D.SPOTS.recycle;
      const cols = [['#3a78c2', '紙'], ['#e0a030', '塑'], ['#7f8c8d', '金'], ['#5a8f3a', '餘']];
      cols.forEach(([c, t], i) => {
        const x = s.x - 2.25 + i * 1.5;
        mesh(BOX(1.2, 1.2, 1.0), c, x, 0.6, s.z + 0.6, after);
        const sg = makeSignMesh(t, c, 0.6, 0.6); sg.position.set(x, 0.75, s.z + 0.08); sg.rotation.y = Math.PI; after.add(sg);
      });
      mesh(BOX(6.4, 0.12, 1.6), '#4a6a4a', s.x, 1.9, s.z + 0.6, after);
      for (const sx of [-3.1, 3.1]) mesh(BOX(0.1, 1.9, 0.1), '#555', s.x + sx, 0.95, s.z + 0.1, after);
      const sg = makeSignMesh('資源回收站', '#2e7d32', 2.4, 0.45); sg.position.set(s.x, 2.3, s.z - 0.2); sg.rotation.y = Math.PI; after.add(sg);
      T._recycleBox = W.addBox(s.x - 3.2, s.z + 0, s.x + 3.2, s.z + 1.2, 2);
      ch.recycle = { before, after };
    }

    // --- reading corner ---
    {
      const after = grp();
      const x = -38, z = -72;
      mesh(new THREE.CircleGeometry(3, 28).rotateX(-Math.PI / 2), '#d9534f', x, 0.06, z, after, { shadow: false });
      mesh(BOX(2.4, 1.6, 0.5), '#8b5e3c', x, 0.8, z - 2.7, after);
      const cols = ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71', '#9b59b6', '#1abc9c', '#e67e22'];
      for (let r2 = 0; r2 < 3; r2++) for (let i = 0; i < 8; i++) mesh(BOX(0.18, 0.38, 0.3), cols[(i + r2) % 7], x - 1 + i * 0.27, 0.35 + r2 * 0.5, z - 2.55, after);
      const umb = mesh(new THREE.ConeGeometry(2.6, 0.9, 10), '#f4d35e', x + 1.4, 2.8, z + 0.6, after); void umb;
      mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), '#888', x + 1.4, 1.3, z + 0.6, after);
      // kids reading
      const kids = [];
      for (let i = 0; i < 3; i++) {
        const k = C.makeHuman({ child: true, scale: 0.6, top: cols[i * 2], bottom: '#445', hair: '#222', hairStyle: ['pigtails', 'short', 'ponytail'][i] });
        k.position.set(x - 1.4 + i * 1.4, -0.3, z + 0.8 - (i % 2) * 0.8); k.rotation.y = Math.PI + (i - 1) * 0.4;
        const rig = k.userData.rig; rig.legs.forEach((l) => (l.rotation.x = -1.4)); rig.arms.forEach((a) => (a.rotation.x = -1.0));
        const b = C.makeBook(cols[i + 1]); b.position.set(0, 1.0, 0.35); b.rotation.x = -0.9; rig.body.add(b);
        after.add(k); kids.push(k);
      }
      own('books', W.addBox(x - 1.3, z - 3, x + 1.3, z - 2.4, 1.6));
      own('books', W.addCircle(x + 1.4, z + 0.6, 0.15, 2.6));
      ch.books = { before: null, after };
    }

    // --- SDG wall ---
    {
      const after = grp();
      const s = D.SPOTS.sdgWall;
      const c = KE.tex.canvas(1024, 256), x = c.getContext('2d');
      x.fillStyle = '#fbf6ec'; x.fillRect(0, 0, 1024, 256);
      const ff = getComputedStyle(document.body).fontFamily;
      for (let i = 1; i <= 17; i++) {
        const col = (i - 1) % 9, row = Math.floor((i - 1) / 9);
        const tx = 14 + col * 111, ty = 14 + row * 118;
        x.fillStyle = D.SDG[i].color; x.fillRect(tx, ty, 104, 108);
        x.fillStyle = '#fff'; x.font = `900 42px ${ff}`; x.textAlign = 'left'; x.textBaseline = 'top'; x.fillText(String(i), tx + 8, ty + 6);
        x.font = `700 17px ${ff}`; wrapText(x, D.SDG[i].name, tx + 8, ty + 56, 92, 20);
      }
      x.fillStyle = '#19486a'; x.fillRect(14 + 8 * 111, 14 + 118, 104, 108);
      x.fillStyle = '#fff'; x.font = `900 24px ${ff}`; x.textAlign = 'center'; x.fillText('SDGs', 14 + 8 * 111 + 52, 14 + 118 + 30);
      x.font = `700 15px ${ff}`; x.fillText('晨曦國小', 14 + 8 * 111 + 52, 14 + 118 + 64);
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 2.85), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
      m.position.set(s.x - 0.33, 1.55, s.z); m.rotation.y = Math.PI / 2; after.add(m);
      ch.tutor = { before: null, after };
    }

    // --- ramp ---
    {
      const after = grp();
      const sd = D.SPOTS.schoolDoor;
      const rx = sd.x + 4.2;
      const ramp = mesh(BOX(1.6, 0.12, 5.2), '#b0a28c', rx, 0.3, sd.z + 2.9, after);
      ramp.rotation.x = 0.12;
      for (const sx of [-0.85, 0.85]) {
        const rail = mesh(new THREE.CylinderGeometry(0.035, 0.035, 5.3, 6), '#e0b32c', rx + sx, 1.2, sd.z + 2.9, after, { rough: 0.4 });
        rail.rotation.x = Math.PI / 2 + 0.12;
        for (let k = 0; k < 4; k++) mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 6), '#e0b32c', rx + sx, 0.75 - k * 0.1, sd.z + 0.8 + k * 1.4, after);
      }
      mesh(BOX(1.7, 0.5, 1.4), '#b0a28c', rx, 0.38, sd.z + 0.1, after);
      const sign = makeSignMesh('♿ 無障礙通道', '#2c6fbb', 1.5, 0.4); sign.position.set(rx + 0.9, 1.5, sd.z + 5.4); sign.rotation.y = 0; after.add(sign);
      ch.ramp = { before: null, after };
    }

    // --- solar panels on school roof ---
    {
      const after = grp();
      const sc = W.landmarks.school;
      const pm = new THREE.MeshStandardMaterial({ color: 0x1b3b6f, roughness: 0.15, metalness: 0.6 });
      for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) {
        const p = mesh(BOX(3.6, 0.08, 2.0), 0, sc.x - 15 + i * 5, sc.h + 1.0, sc.z - 2.4 + j * 4, after, { mat: pm });
        p.rotation.x = -0.45;
        mesh(BOX(0.08, 0.8, 0.08), '#999', sc.x - 15 + i * 5, sc.h + 0.5, sc.z - 2.4 + j * 4 + 0.6, after);
      }
      // the ground frame gets a panel too
      const so = D.SPOTS.solarSite;
      const gp = mesh(BOX(1.8, 0.06, 1.1), 0, so.x, 1.3, so.z, after, { mat: pm }); gp.rotation.x = -0.5;
      ch.solar = { before: null, after, onApply: (done) => { T.schoolLamps = done; W.mat.bulbSchool.color.set(done ? 0xffffff : 0x888888); } };
    }

    // --- AED stations ---
    {
      const after = grp();
      for (const [x, z, ry] of [[D.SPOTS.aidStation.x + 1.6, D.SPOTS.aidStation.z - 0.8, 0], [12, -24, Math.PI]]) {
        const g = grp(after); g.position.set(x, 0, z); g.rotation.y = ry;
        mesh(BOX(0.8, 1.0, 0.35), '#2e9e5b', 0, 1.3, 0, g);
        mesh(BOX(0.12, 1.0, 0.12), '#888', 0, 0.4, 0, g);
        const s = makeSignMesh('AED', '#2e9e5b', 0.7, 0.3); s.position.set(0, 1.95, 0.02); g.add(s);
        const heart = KE.tex.label('♥', { size: 90, color: '#fff' });
        const hm = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: heart, transparent: true }));
        hm.position.set(0, 1.35, 0.18); g.add(hm);
      }
      ch.firstaid = { before: null, after };
    }

    // --- river: ducks, fish; floating trash before ---
    {
      const before = grp(), after = grp();
      const r = U.rng(31);
      for (let i = 0; i < 30; i++) { const l = C.makeLitter(i % 4, r); l.position.set(-110 + r() * 220, D.WORLD.river.y + 0.02, 81 + r() * 14); before.add(l); }
      const ducks = [];
      for (let i = 0; i < 7; i++) { const d = C.makeDuck(); d.userData = { a: r() * 6, r: 3 + r() * 5, cx: -60 + r() * 120, sp: 0.1 + r() * 0.15 }; d.position.y = D.WORLD.river.y + 0.08; after.add(d); ducks.push(d); }
      const fish = [];
      for (let i = 0; i < 6; i++) { const f = C.makeFish(); f.userData = { x: -80 + r() * 160, z: 82 + r() * 12, ph: r() * 10 }; after.add(f); fish.push(f); }
      T.anim.push((dt, t) => {
        if (!after.visible) return;
        for (const d of ducks) { const u = d.userData; u.a += dt * u.sp; d.position.x = u.cx + Math.cos(u.a) * u.r; d.position.z = 88 + Math.sin(u.a) * 3.5; d.rotation.y = -u.a + Math.PI; d.position.y = D.WORLD.river.y + 0.08 + Math.sin(t * 2 + u.cx) * 0.02; }
        for (const f of fish) {
          const u = f.userData; const ph = (t + u.ph) % 6;
          if (ph < 0.8) { const k = ph / 0.8; f.visible = true; f.position.set(u.x + k * 1.2, D.WORLD.river.y + Math.sin(k * Math.PI) * 0.8, u.z); f.rotation.x = -Math.cos(k * Math.PI) * 0.9; f.rotation.y = Math.PI / 2; }
          else f.visible = false;
        }
      });
      ch.river = {
        before, after, onApply: (done) => {
          W.mat.water.color.set(done ? 0x3f8fb0 : 0x6f6a45);
          W.mat.water.opacity = done ? 0.82 : 0.95;
        },
      };
    }

    // --- tree planting: dirt plots before, growing trees after ---
    {
      const before = grp(), after = grp();
      const crown = new THREE.IcosahedronGeometry(1, 1);
      T.saplings = [];
      T.plotSaplings = [];
      for (const p of D.PLANT_PLOTS) {
        mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.15, 14), '#6b4f36', p.x, 0.05, p.z, before, { rough: 1 });
        const sp = grp(before); sp.position.set(p.x, 0, p.z); sp.visible = false;
        mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.8, 6), '#6b4f36', 0, 0.4, 0, sp);
        mesh(new THREE.IcosahedronGeometry(0.35, 1), '#5fae45', 0, 0.9, 0, sp);
        T.plotSaplings.push(sp);
        const g = grp(after); g.position.set(p.x, 0, p.z);
        mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.1, 14), '#5a4330', 0, 0.04, 0, g, { rough: 1 });
        const tree = grp(g);
        mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.6, 7), '#6b4f36', 0, 0.8, 0, tree);
        const cr = mesh(crown, '#4f9a3a', 0, 2.1, 0, tree); cr.scale.set(0.9, 1, 0.9);
        mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 4), '#c9a66b', 0.3, 0.6, 0, g);
        T.saplings.push(tree);
      }
      // nesting birdhouse
      const bh = grp(after); bh.position.set(-86, 0, 74);
      mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), '#6b4f36', 0, 1.1, 0, bh);
      mesh(BOX(0.5, 0.5, 0.5), '#d9a066', 0, 2.4, 0, bh);
      mesh(new THREE.ConeGeometry(0.45, 0.35, 4), '#a0522d', 0, 2.8, 0, bh).rotation.y = Math.PI / 4;
      ch.trees = { before, after, onApply: (done) => { T.treesDone = done; } };
    }

    // --- mural ---
    {
      const before = grp(), after = grp();
      const mw = D.MURAL_WALL;
      // wall
      const wall = mesh(BOX(mw.len, 3.5, 0.6), '#c9c4ba', mw.x, 1.75, mw.z, W.dynamic, { rough: 0.95 });
      wall.material = new THREE.MeshStandardMaterial({ map: KE.tex.get('plaster'), color: 0xcfcac0, roughness: 0.95 });
      W.addBox(mw.x - mw.len / 2, mw.z - 0.35, mw.x + mw.len / 2, mw.z + 0.35, 3.5);
      const graff = new THREE.Mesh(new THREE.PlaneGeometry(mw.len - 0.4, 3.1), new THREE.MeshStandardMaterial({ map: graffitiTexture(), roughness: 0.9, transparent: true }));
      graff.position.set(mw.x, 1.75, mw.z - 0.31); graff.rotation.y = Math.PI; before.add(graff);
      const mural = new THREE.Mesh(new THREE.PlaneGeometry(mw.len - 0.4, 3.1), new THREE.MeshStandardMaterial({ map: muralTexture(), roughness: 0.85 }));
      mural.position.set(mw.x, 1.75, mw.z - 0.31); mural.rotation.y = Math.PI; after.add(mural);
      ch.mural = { before, after };
    }

    // --- escort: bridge handrails + zebra crossings ---
    {
      const after = grp();
      const z0 = D.WORLD.river.z0 - 3, z1 = D.WORLD.river.z1 + 3;
      for (const sx of [D.WORLD.bridge.x0 + 0.3, D.WORLD.bridge.x1 - 0.3]) {
        const r = mesh(new THREE.CylinderGeometry(0.04, 0.04, z1 - z0 - 1, 6), '#e0b32c', sx, 1.45, (z0 + z1) / 2, after, { rough: 0.4 });
        r.rotation.x = Math.PI / 2;
        for (let z = z0 + 1; z < z1; z += 2.5) mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), '#e0b32c', sx, 1.0, z, after);
      }
      const zebra = new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.8 });
      // crossings on riverside road at the avenue and near the clinic
      for (const [cx, cz, horizontal] of [[0, 48, false], [-8, 48, false], [20, 0, true], [0, 38, true]]) {
        for (let i = 0; i < 6; i++) {
          const off = -3 + i * 1.2;
          const m = mesh(BOX(horizontal ? 0.6 : 3.2, 0.02, horizontal ? 3.2 : 0.6), 0, cx + (horizontal ? off : 0), 0.04, cz + (horizontal ? 0 : off), after, { mat: zebra, shadow: false });
          void m;
        }
      }
      ch.escort = { before: null, after };
    }

    // --- festival ---
    {
      const after = grp();
      const lanternMat = new THREE.MeshStandardMaterial({ color: 0xff5a3c, emissive: 0xff7a3c, emissiveIntensity: 1.2, roughness: 0.6 });
      const lanternMat2 = new THREE.MeshStandardMaterial({ color: 0xffc23c, emissive: 0xffb02c, emissiveIntensity: 1.2, roughness: 0.6 });
      const lg = new THREE.SphereGeometry(0.32, 12, 10);
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * Math.PI * 2 + 0.3, a1 = ((i + 3) / 6) * Math.PI * 2 + 0.3;
        const x0 = Math.cos(a0) * 16.5, z0 = Math.sin(a0) * 16.5, x1 = Math.cos(a1) * 16.5, z1 = Math.sin(a1) * 16.5;
        if (i >= 3) continue;
        for (let k = 1; k < 16; k++) {
          const t = k / 16;
          const m = new THREE.Mesh(lg, k % 2 ? lanternMat : lanternMat2);
          m.scale.y = 1.25;
          m.position.set(U.lerp(x0, x1, t), 5.4 - Math.sin(t * Math.PI) * 1.4, U.lerp(z0, z1, t));
          after.add(m);
        }
      }
      // stage
      mesh(BOX(8, 0.8, 4), '#8b5e3c', 0, 0.4, -18, after);
      mesh(BOX(8.4, 0.2, 0.3), '#c0392b', 0, 4.2, -19.8, after);
      for (const sx of [-4, 4]) mesh(BOX(0.25, 4.2, 0.25), '#c0392b', sx, 2.1, -19.8, after);
      const banner = makeSignMesh('晨曦節・善意的迴響', '#c0392b', 6.5, 0.9); banner.position.set(0, 3.6, -19.7); after.add(banner);
      own('festival', W.addBox(-4, -20, 4, -16, 0.8, 'stage'));
      // fireworks (night) + confetti
      const FN = 300;
      const fg = new THREE.BufferGeometry(); const fp = new Float32Array(FN * 3), fc = new Float32Array(FN * 3);
      fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
      const fw = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.5, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      fw.frustumCulled = false; after.add(fw);
      const bursts = [];
      T.anim.push((dt, t) => {
        if (!after.visible) return;
        if (Math.random() < dt * 0.9) {
          const col = new THREE.Color().setHSL(Math.random(), 0.9, 0.6);
          bursts.push({ x: (Math.random() - 0.5) * 50, y: 35 + Math.random() * 15, z: -30 + (Math.random() - 0.5) * 30, t: 0, col, seed: Math.random() * 100 });
          if (bursts.length > 6) bursts.shift();
          KE.audio && W.night > 0.5 && KE.audio.play('firework');
        }
        let i = 0;
        for (const b of bursts) {
          b.t += dt;
          for (let k = 0; k < 50 && i < FN; k++, i++) {
            const a = k * 2.4 + b.seed, e = (k % 7) / 7 * Math.PI - Math.PI / 2;
            const r = b.t * 12 * (0.7 + (k % 3) * 0.15);
            fp[i * 3] = b.x + Math.cos(a) * Math.cos(e) * r; fp[i * 3 + 1] = b.y + Math.sin(e) * r - b.t * b.t * 3; fp[i * 3 + 2] = b.z + Math.sin(a) * Math.cos(e) * r;
            const fade = Math.max(0, 1 - b.t / 2.2) * (W.night * 0.85 + 0.15);
            fc[i * 3] = b.col.r * fade; fc[i * 3 + 1] = b.col.g * fade; fc[i * 3 + 2] = b.col.b * fade;
          }
        }
        for (; i < FN; i++) { fp[i * 3 + 1] = -100; }
        fg.attributes.position.needsUpdate = true; fg.attributes.color.needsUpdate = true;
        lanternMat.emissiveIntensity = lanternMat2.emissiveIntensity = 0.25 + W.night * 0.75;
      });
      ch.festival = { before: null, after };
    }

    buildLightPools();
    T.buildQuestProps();
  };

  T.plantedPreview = function (i) { if (T.plotSaplings[i]) T.plotSaplings[i].visible = true; };

  // fake light pools under lamps (additive decals)
  function buildLightPools() {
    const groups = { street: [], plaza: [], school: [] };
    for (const l of W.lamps) groups[l.group].push(l);
    const mats = { street: W.mat.lightPool, plaza: W.mat.lightPoolPlaza, school: W.mat.lightPoolSchool };
    for (const k in groups) {
      const list = groups[k]; if (!list.length) continue;
      const g = new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2);
      const im = new THREE.InstancedMesh(g, mats[k], list.length);
      const m = new THREE.Matrix4();
      list.forEach((l, i) => { m.makeTranslation(l.x, 0.07, l.z); im.setMatrixAt(i, m); });
      im.renderOrder = 2;
      W.dynamic.add(im);
    }
  }

  // quest pickups & stations (visibility controlled by quest system)
  T.props = {}; // key -> [{obj, pos, idx}]
  T.buildQuestProps = function () {
    const r = U.rng(8);
    const bookCols = ['#c0392b', '#2980b9', '#27ae60', '#8e44ad', '#d35400'];
    for (const key in D.ITEMS) {
      const def = D.ITEMS[key];
      T.props[key] = def.pos.map((p, i) => {
        let obj;
        if (key === 'books') obj = C.makeBook(bookCols[i]);
        else if (key === 'cat') obj = C.makeCat('#e08a3a');
        else if (key === 'wallet') obj = C.makeWallet();
        else obj = C.makeLitter(i % 4, r);
        obj.position.set(p.x, W.groundY(p.x, p.z) + 0.02, p.z);
        obj.visible = false;
        W.dynamic.add(obj);
        const glow = C.makeMarker('item'); glow.scale.set(0.45, 0.45, 1); glow.position.set(p.x, obj.position.y + 1.0, p.z); glow.visible = false;
        W.dynamic.add(glow);
        return { obj, glow, pos: p, idx: i };
      });
    }
    // street litter (free good deed)
    T.streetLitter = D.STREET_LITTER.map((p, i) => {
      const obj = C.makeLitter(i % 4, r);
      obj.position.set(p.x, W.groundY(p.x, p.z) + 0.02, p.z);
      W.dynamic.add(obj);
      return { obj, pos: p, idx: i };
    });
    // deliver pickups (crates / planks) pooled
    T.cargoProps = [];
    for (let i = 0; i < 3; i++) {
      const c = C.makeCrate(); c.visible = false; W.dynamic.add(c);
      const p = C.makePlank(); p.visible = false; W.dynamic.add(p);
      T.cargoProps.push({ crate: c, plank: p });
    }
  };

  // ------------------------------------------------------------
  // Apply the derived world state (called on load and after every quest)
  // ------------------------------------------------------------
  T.applyWorldState = function () {
    const st = KE.state;
    for (const id in T.changes) {
      const c = T.changes[id];
      const done = st.isDone(id);
      if (c.before) c.before.visible = !done;
      if (c.after) c.after.visible = done;
      if (c.onApply) c.onApply(done);
    }
    if (T._recycleBox) T._recycleBox.enabled = st.isDone('recycle');
    for (const id in T.ownedColliders) for (const c of T.ownedColliders[id]) c.enabled = st.isDone(id);
    // district grade
    for (const d in D.DISTRICTS) W.setDistrictGrade(d, 0.3 + 0.7 * U.smooth((T.districtHappiness(d) - 0.2) / 0.8));
    const h = T.happiness();
    W.applyHappiness(h);
    KE.npcs.setTownsfolkCount(Math.round(5 + 23 * U.smooth((h - 0.2) / 0.8)));
    // relocate NPCs whose story moved on
    const N = KE.npcs;
    if (st.isDone('escort')) N.setHome('liao', 24, 22, Math.PI);
    if (st.isDone('ramp')) N.setHome('jie', -78, -66, Math.PI);
    if (st.isDone('cat')) N.setHome('kui', -10, 16.5, 0.6);
    if (st.isDone('festival')) {
      N.setHome('wu', -5, -14, Math.PI * 0.85); N.setHome('chen', 5, -14, -Math.PI * 0.85);
      N.setHome('ahai', -9, -10, Math.PI * 0.7); N.setHome('ade', 9, -10, -Math.PI * 0.7);
    }
    // street litter that was picked up
    for (const l of T.streetLitter) l.obj.visible = !st.flags.litter.includes(l.idx);
    T.lastHappiness = h;
  };

  T.update = function (dt, t) {
    for (const f of T.anim) f(dt, t);
    // lamps that depend on quests
    W.mat.bulbPlaza.emissiveIntensity = T.plazaLamps ? W.night * 3 : 0;
    W.mat.lightPoolPlaza.opacity = T.plazaLamps ? W.night * 0.55 : 0;
    W.mat.bulbSchool.emissiveIntensity = T.schoolLamps ? W.night * 3 : 0;
    W.mat.lightPoolSchool.opacity = T.schoolLamps ? W.night * 0.55 : 0;
    // saplings grow over playtime after planting
    if (T.treesDone && T.saplings) {
      const since = KE.state.playtime - (KE.state.doneAt.trees || 0);
      const s = 0.45 + U.clamp(since / 240, 0, 1) * 0.85;
      for (const tr of T.saplings) tr.scale.setScalar(s);
    }
    // bobbing item glows
    for (const key in T.props) for (const p of T.props[key]) if (p.glow.visible) p.glow.position.y = p.obj.position.y + 0.9 + Math.sin(t * 3 + p.idx) * 0.12;
  };

  // ------------------------------------------------------------
  // texture helpers
  // ------------------------------------------------------------
  function makeSignMesh(text, bg, w, h) {
    const c = KE.tex.canvas(512, Math.round(512 * h / w)), x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#fff';
    const fs = Math.min(c.height * 0.62, (c.width * 0.86) / Math.max(text.length, 1));
    x.font = `800 ${fs}px ${getComputedStyle(document.body).fontFamily}`;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, c.height / 2 + 2);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
  }
  T.makeSignMesh = makeSignMesh;
  function wrapText(ctx, text, x, y, maxW, lh) {
    let line = '';
    for (const ch of text) {
      if (ctx.measureText(line + ch).width > maxW) { ctx.fillText(line, x, y); y += lh; line = ch; }
      else line += ch;
    }
    ctx.fillText(line, x, y);
  }
  function graffitiTexture() {
    const c = KE.tex.canvas(1024, 256), x = c.getContext('2d');
    x.fillStyle = 'rgba(160,155,145,1)'; x.fillRect(0, 0, 1024, 256);
    const r = U.rng(12);
    for (let i = 0; i < 40; i++) {
      x.strokeStyle = ['#333', '#6b2d5c', '#2d4a6b', '#5c5c2d', '#222'][i % 5];
      x.globalAlpha = 0.5 + r() * 0.4; x.lineWidth = 3 + r() * 10; x.lineCap = 'round';
      x.beginPath(); let px = r() * 1024, py = r() * 256; x.moveTo(px, py);
      for (let k = 0; k < 5; k++) { px += (r() - 0.5) * 160; py += (r() - 0.5) * 120; x.quadraticCurveTo(px + (r() - 0.5) * 80, py + (r() - 0.5) * 80, px, py); }
      x.stroke();
    }
    x.globalAlpha = 1;
    return finishTex(c);
  }
  // mural "a day in Dawnlight Town" — also used by the paint mini-game as the reveal
  function drawMural(x, w, h) {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#ffcf8a'); g.addColorStop(0.55, '#ffe9c2'); g.addColorStop(0.56, '#8fd17a'); g.addColorStop(1, '#5aa35a');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ffb02e'; x.beginPath(); x.arc(w * 0.82, h * 0.28, h * 0.16, 0, 7); x.fill();
    x.strokeStyle = '#ffb02e'; x.lineWidth = h * 0.02;
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.beginPath(); x.moveTo(w * 0.82 + Math.cos(a) * h * 0.2, h * 0.28 + Math.sin(a) * h * 0.2); x.lineTo(w * 0.82 + Math.cos(a) * h * 0.27, h * 0.28 + Math.sin(a) * h * 0.27); x.stroke(); }
    const hc = ['#e76f51', '#f4a261', '#2a9d8f', '#e9c46a', '#8ab17d', '#b56576', '#6d597a'];
    for (let i = 0; i < 9; i++) {
      const hx = w * 0.04 + i * w * 0.075, hw = w * 0.06, hh = h * (0.22 + (i % 3) * 0.06), by = h * 0.58;
      x.fillStyle = hc[i % hc.length]; x.fillRect(hx, by - hh, hw, hh);
      x.fillStyle = '#7a3b2e'; x.beginPath(); x.moveTo(hx - hw * 0.1, by - hh); x.lineTo(hx + hw / 2, by - hh - hh * 0.4); x.lineTo(hx + hw * 1.1, by - hh); x.fill();
      x.fillStyle = '#fff7d6'; x.fillRect(hx + hw * 0.2, by - hh * 0.75, hw * 0.25, hh * 0.22); x.fillRect(hx + hw * 0.55, by - hh * 0.75, hw * 0.25, hh * 0.22);
    }
    // people holding hands
    for (let i = 0; i < 14; i++) {
      const px = w * 0.05 + i * w * 0.065, py = h * 0.8;
      x.fillStyle = hc[(i + 2) % hc.length];
      x.fillRect(px - h * 0.025, py - h * 0.08, h * 0.05, h * 0.12);
      x.fillStyle = '#f2c9a0'; x.beginPath(); x.arc(px, py - h * 0.12, h * 0.035, 0, 7); x.fill();
      if (i < 13) { x.strokeStyle = '#f2c9a0'; x.lineWidth = h * 0.012; x.beginPath(); x.moveTo(px + h * 0.025, py - h * 0.05); x.lineTo(px + w * 0.065 - h * 0.025, py - h * 0.05); x.stroke(); }
    }
    // hearts
    x.fillStyle = '#ff6b8b';
    for (let i = 0; i < 6; i++) { const hx = w * (0.15 + i * 0.12), hy = h * (0.12 + (i % 2) * 0.08), s = h * 0.035; x.beginPath(); x.arc(hx - s / 2, hy, s / 2, 0, 7); x.arc(hx + s / 2, hy, s / 2, 0, 7); x.moveTo(hx - s, hy); x.lineTo(hx, hy + s * 1.2); x.lineTo(hx + s, hy); x.fill(); }
    x.fillStyle = '#ffffff'; x.font = `900 ${h * 0.11}px ${getComputedStyle(document.body).fontFamily}`; x.textAlign = 'left';
    x.fillText('晨曦鎮的一天', w * 0.04, h * 0.14);
  }
  T.drawMural = drawMural;
  function muralTexture() {
    const c = KE.tex.canvas(1024, 256), x = c.getContext('2d');
    drawMural(x, 1024, 256);
    return finishTex(c);
  }
  function finishTex(c) { const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t; }
})();
