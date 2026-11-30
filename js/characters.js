/* 善意迴響 — procedural humanoid characters, animals and props */
(function () {
  'use strict';
  const KE = window.KE;
  const C = (KE.chars = {});

  const matCache = {};
  function mat(color, rough) {
    const k = color + '|' + (rough || 0.8);
    if (!matCache[k]) matCache[k] = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: rough || 0.8 });
    return matCache[k];
  }
  C.mat = mat;
  const G = {
    torso: new THREE.CapsuleGeometry(0.2, 0.42, 4, 12),
    limb: new THREE.CapsuleGeometry(0.075, 0.5, 3, 8),
    leg: new THREE.CapsuleGeometry(0.095, 0.56, 3, 8),
    head: new THREE.SphereGeometry(0.17, 20, 14),
    hand: new THREE.SphereGeometry(0.06, 8, 6),
    shoe: new THREE.BoxGeometry(0.13, 0.08, 0.26),
    hairCap: new THREE.SphereGeometry(0.182, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    bun: new THREE.SphereGeometry(0.09, 10, 8),
    tail: new THREE.CapsuleGeometry(0.05, 0.22, 3, 6),
    long: new THREE.CylinderGeometry(0.17, 0.2, 0.36, 14, 1, true, Math.PI * 0.25, Math.PI * 1.5),
    hatBrim: new THREE.CylinderGeometry(0.26, 0.26, 0.03, 18),
    hatTop: new THREE.CylinderGeometry(0.17, 0.18, 0.13, 16),
    eye: new THREE.SphereGeometry(0.022, 6, 6),
    neck: new THREE.CylinderGeometry(0.07, 0.08, 0.1, 8),
    hip: new THREE.CapsuleGeometry(0.19, 0.08, 3, 10),
    wheel: new THREE.TorusGeometry(0.3, 0.035, 6, 20),
    glasses: new THREE.TorusGeometry(0.045, 0.008, 4, 12),
  };

  function part(geo, material, x, y, z, parent) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = false;
    parent.add(m);
    return m;
  }

  // look: { skin, hair, hairStyle, top, bottom, hat, scale, elder, wheelchair, child, glasses }
  C.makeHuman = function (look) {
    look = look || {};
    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body);
    const skin = mat(look.skin || '#e8bf9a', 0.6), top = mat(look.top || '#5577aa'), bottom = mat(look.bottom || '#333'), hairM = mat(look.hair || '#222', 0.9);
    const shoeM = mat(look.shoe || '#2b2622', 0.6);
    const seated = !!look.wheelchair;
    const hipY = seated ? 0.62 : 0.98;

    // legs (pivot at hip)
    const legs = [];
    for (const sx of [-0.1, 0.1]) {
      const pivot = new THREE.Group(); pivot.position.set(sx, hipY, 0); body.add(pivot);
      const leg = part(G.leg, bottom, 0, -0.38, 0, pivot);
      const shoe = part(G.shoe, shoeM, 0, -0.74, 0.05, pivot);
      if (seated) { pivot.rotation.x = -Math.PI / 2; }
      legs.push(pivot); void leg; void shoe;
    }
    if (seated) {
      // lower legs hanging down from the knee
      for (const lp of legs) {
        lp.children.forEach((c) => (c.visible = false));
        const thigh = part(G.leg, bottom, 0, 0, 0, lp); thigh.scale.y = 0.55; thigh.position.set(0, -0.2, 0);
        const shin = part(G.leg, bottom, 0, -0.42, -0.25, lp); shin.scale.y = 0.6; shin.rotation.x = Math.PI / 2;
        const shoe = part(G.shoe, shoeM, 0, -0.42, -0.5, lp); shoe.rotation.x = Math.PI / 2;
      }
    }
    part(G.hip, bottom, 0, hipY + 0.04, 0, body).scale.set(1, 1, 0.75);
    const torso = part(G.torso, top, 0, hipY + 0.38, 0, body);
    torso.scale.set(1.05, 1, 0.72);
    part(G.neck, skin, 0, hipY + 0.74, 0, body);
    const headG = new THREE.Group(); headG.position.set(0, hipY + 0.92, 0); body.add(headG);
    const head = part(G.head, skin, 0, 0, 0, headG);
    head.scale.set(0.95, 1.05, 1);
    const eyeM = mat('#1a1a1a', 0.3);
    part(G.eye, eyeM, -0.06, 0.02, 0.15, headG); part(G.eye, eyeM, 0.06, 0.02, 0.15, headG);
    if (look.glasses) {
      const gm = mat('#222', 0.3);
      for (const sx of [-0.06, 0.06]) { const g = part(G.glasses, gm, sx, 0.02, 0.165, headG); g.castShadow = false; }
    }
    // hair
    const hs = look.hairStyle || 'short';
    if (hs !== 'bald') {
      const cap = part(G.hairCap, hairM, 0, 0.015, -0.01, headG);
      cap.rotation.x = -0.25;
      if (hs === 'bun') part(G.bun, hairM, 0, 0.12, -0.16, headG);
      if (hs === 'ponytail') { const t = part(G.tail, hairM, 0, -0.05, -0.2, headG); t.rotation.x = 0.4; }
      if (hs === 'pigtails') for (const sx of [-0.16, 0.16]) { const t = part(G.tail, hairM, sx, -0.06, -0.06, headG); t.rotation.z = sx > 0 ? -0.5 : 0.5; }
      if (hs === 'long') { const l = part(G.long, hairM, 0, -0.17, -0.02, headG); l.rotation.y = Math.PI; }
    } else {
      // grey fringe for bald elders
      const f = part(G.hairCap, hairM, 0, -0.06, -0.02, headG); f.scale.set(1.02, 0.5, 1.02); f.rotation.x = -0.6;
    }
    if (look.hat) {
      const hm = mat(look.hat, 0.7);
      part(G.hatBrim, hm, 0, 0.12, 0.02, headG);
      part(G.hatTop, hm, 0, 0.19, 0, headG);
    }
    // arms (pivot at shoulder)
    const arms = [];
    for (const sx of [-0.27, 0.27]) {
      const pivot = new THREE.Group(); pivot.position.set(sx, hipY + 0.6, 0); body.add(pivot);
      part(G.limb, top, 0, -0.27, 0, pivot);
      part(G.hand, skin, 0, -0.56, 0, pivot);
      pivot.rotation.z = sx > 0 ? -0.08 : 0.08;
      arms.push(pivot);
    }
    if (seated) {
      arms.forEach((a) => (a.rotation.x = -0.5));
      const cm = mat('#3a3f45', 0.4), seat = mat('#2a5d8a', 0.7);
      const chair = new THREE.Group(); root.add(chair);
      for (const sx of [-0.33, 0.33]) { const w = part(G.wheel, cm, sx, 0.32, -0.05, chair); w.rotation.y = Math.PI / 2; }
      const s = part(new THREE.BoxGeometry(0.5, 0.06, 0.46), seat, 0, 0.55, 0, chair); void s;
      part(new THREE.BoxGeometry(0.5, 0.5, 0.05), seat, 0, 0.82, -0.24, chair);
      for (const sx of [-0.2, 0.2]) part(new THREE.SphereGeometry(0.06, 8, 6), cm, sx, 0.06, 0.3, chair);
      root.userData.chair = chair;
    }
    if (look.elder) { body.rotation.x = 0.12; headG.rotation.x = -0.1; }
    const sc = look.scale || 1;
    root.scale.setScalar(sc);
    root.userData.rig = { body, legs, arms, headG, torso, phase: Math.random() * 6, seated, elder: !!look.elder, carry: null };
    return root;
  };

  // animate walking: speed in m/s
  C.animate = function (obj, dt, speed, opts) {
    const r = obj.userData.rig;
    if (!r) return;
    opts = opts || {};
    const moving = speed > 0.1;
    const rate = r.elder ? 5 : 8;
    r.phase += dt * (moving ? rate * Math.min(speed / 3.2, 1.6) : 1.2);
    const amp = moving ? Math.min(speed / 4, 1) * (r.elder ? 0.35 : 0.6) : 0;
    if (!r.seated) {
      r.legs[0].rotation.x = Math.sin(r.phase) * amp;
      r.legs[1].rotation.x = -Math.sin(r.phase) * amp;
      r.body.position.y = moving ? Math.abs(Math.cos(r.phase)) * 0.05 * amp : Math.sin(r.phase * 1.3) * 0.006;
    }
    if (r.carry) {
      r.arms[0].rotation.x = r.arms[1].rotation.x = -1.2;
    } else if (opts.wave) {
      r.arms[1].rotation.x = -2.6 + Math.sin(r.phase * 6) * 0.3;
      r.arms[1].rotation.z = -0.3;
      r.arms[0].rotation.x = 0;
    } else if (!r.seated) {
      r.arms[0].rotation.x = -Math.sin(r.phase) * amp * 0.8;
      r.arms[1].rotation.x = Math.sin(r.phase) * amp * 0.8;
      r.arms[1].rotation.z = -0.08;
    }
    if (opts.talk) r.headG.rotation.y = Math.sin(r.phase * 2) * 0.06;
  };

  C.setCarry = function (obj, mesh) {
    const r = obj.userData.rig;
    if (r.carry) { r.body.remove(r.carry); r.carry = null; }
    if (mesh) { mesh.position.set(0, 1.15, 0.42); r.body.add(mesh); r.carry = mesh; }
  };

  // ---------- animals ----------
  C.makeCat = function (color) {
    const g = new THREE.Group();
    const m = mat(color || '#e08a3a', 0.9);
    const b = part(new THREE.CapsuleGeometry(0.12, 0.28, 3, 8), m, 0, 0.2, 0, g); b.rotation.x = Math.PI / 2;
    const h = part(new THREE.SphereGeometry(0.11, 12, 10), m, 0, 0.32, 0.22, g); void h;
    for (const sx of [-0.06, 0.06]) { const e = part(new THREE.ConeGeometry(0.04, 0.08, 4), m, sx, 0.43, 0.22, g); void e; }
    for (const sx of [-0.07, 0.07]) for (const sz of [-0.12, 0.12]) part(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 5), m, sx, 0.07, sz, g);
    const t = part(new THREE.CapsuleGeometry(0.025, 0.25, 3, 5), m, 0, 0.32, -0.24, g); t.rotation.x = -0.6;
    part(new THREE.TorusGeometry(0.07, 0.015, 4, 10), mat('#d33', 0.5), 0, 0.27, 0.2, g).rotation.x = Math.PI / 2;
    g.userData.tail = t;
    return g;
  };
  C.makeDuck = function () {
    const g = new THREE.Group();
    const w = mat('#f2efe6', 0.8), gr = mat('#2f6b3f', 0.5), o = mat('#f0a030', 0.6);
    const b = part(new THREE.SphereGeometry(0.22, 12, 8), w, 0, 0, 0, g); b.scale.set(0.8, 0.6, 1.2);
    part(new THREE.SphereGeometry(0.11, 10, 8), gr, 0, 0.2, 0.2, g);
    const bk = part(new THREE.ConeGeometry(0.04, 0.12, 6), o, 0, 0.19, 0.34, g); bk.rotation.x = Math.PI / 2;
    return g;
  };
  C.makeFish = function () {
    const g = new THREE.Group();
    const m = mat('#c0c8d0', 0.3);
    const b = part(new THREE.SphereGeometry(0.15, 10, 6), m, 0, 0, 0, g); b.scale.set(0.5, 0.7, 1.5);
    const t = part(new THREE.ConeGeometry(0.1, 0.16, 4), m, 0, 0, -0.26, g); t.rotation.x = -Math.PI / 2;
    return g;
  };

  // ---------- small props ----------
  C.makeCrate = function (fill) {
    const g = new THREE.Group();
    part(new THREE.BoxGeometry(0.5, 0.3, 0.38), mat('#b8895a', 0.8), 0, 0, 0, g);
    for (let i = 0; i < 5; i++) part(new THREE.SphereGeometry(0.07, 6, 5), mat(fill || ['#e2a040', '#d9534f', '#7cb342', '#c98a3d', '#f0d070'][i], 0.6), -0.16 + i * 0.08, 0.17, (i % 2) * 0.08 - 0.04, g);
    return g;
  };
  C.makePlank = function () {
    const g = new THREE.Group();
    part(new THREE.BoxGeometry(0.3, 0.06, 1.6), mat('#c49a6c', 0.8), 0, 0, 0.2, g);
    part(new THREE.BoxGeometry(0.3, 0.06, 1.6), mat('#b88c5e', 0.8), 0, 0.07, 0.2, g);
    return g;
  };
  C.makeBook = function (color) {
    const g = new THREE.Group();
    part(new THREE.BoxGeometry(0.32, 0.07, 0.24), mat(color || '#3a6fb0', 0.7), 0, 0.04, 0, g);
    part(new THREE.BoxGeometry(0.3, 0.055, 0.22), mat('#f4efe2', 0.9), 0.012, 0.04, 0, g);
    return g;
  };
  C.makeLitter = function (kind, r) {
    const g = new THREE.Group();
    r = r || Math.random;
    if (kind === 0) { const c = part(new THREE.CylinderGeometry(0.06, 0.05, 0.16, 8), mat('#e8e8e8', 0.5), 0, 0.06, 0, g); c.rotation.z = Math.PI / 2; }
    else if (kind === 1) { const c = part(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 10), mat('#9fd0e8', 0.2), 0, 0.05, 0, g); c.rotation.z = Math.PI / 2; c.material = new THREE.MeshStandardMaterial({ color: 0x9fd0e8, transparent: true, opacity: 0.7, roughness: 0.1 }); }
    else if (kind === 2) { part(new THREE.BoxGeometry(0.28, 0.12, 0.2), mat('#c8a06a', 0.9), 0, 0.06, 0, g).rotation.y = r() * 3; }
    else { const s = part(new THREE.IcosahedronGeometry(0.16, 0), mat('#f0f0f0', 0.6), 0, 0.08, 0, g); s.scale.set(1, 0.5, 1.2); }
    g.rotation.y = r() * 6;
    return g;
  };
  C.makeWallet = function () {
    const g = new THREE.Group();
    part(new THREE.BoxGeometry(0.2, 0.04, 0.14), mat('#a0302a', 0.5), 0, 0.03, 0, g);
    return g;
  };

  // floating quest marker (sprite)
  const markerTex = {};
  C.makeMarker = function (kind) {
    if (!markerTex[kind]) {
      const map = { offer: ['!', '#ffb547'], turnin: ['?', '#5fcf8a'], item: ['✦', '#ffe08a'], target: ['▼', '#ffb547'] };
      const [ch, col] = map[kind];
      markerTex[kind] = KE.tex.label(ch, { size: 74, bg: col, color: '#2a1a00', stroke: '#fff' });
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: markerTex[kind], depthTest: false, transparent: true }));
    s.scale.set(0.7, 0.7, 1);
    s.renderOrder = 5;
    return s;
  };
})();
