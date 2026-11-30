/* 善意迴響 — world: terrain, sky, lighting, buildings, roads, nature, colliders */
(function () {
  'use strict';
  const KE = window.KE;
  const U = KE.util, D = KE.data;
  const W = (KE.world = {});

  // ================================================================
  // Height field
  // ================================================================
  const RIV = D.WORLD.river;
  W.heightAt = function (x, z) {
    const r = Math.max(Math.abs(x), Math.abs(z));
    let h = 0;
    if (r > 118) {
      const t = U.smooth(U.clamp((r - 118) / 60, 0, 1));
      h = t * (6 + U.fbm(x * 0.012 + 3, z * 0.012, 4) * 34);
    }
    // river channel
    if (z > RIV.z0 - 3 && z < RIV.z1 + 3 && r < 200) {
      const edge = Math.min(z - (RIV.z0 - 3), RIV.z1 + 3 - z);
      const k = U.smooth(U.clamp(edge / 4, 0, 1));
      h = U.lerp(h, -2.2, k);
    }
    return h;
  };
  W.onBridge = (x, z) => x > D.WORLD.bridge.x0 && x < D.WORLD.bridge.x1 && z > RIV.z0 - 3 && z < RIV.z1 + 3;
  W.groundY = function (x, z) {
    if (W.onBridge(x, z)) return 0.55;
    return W.heightAt(x, z);
  };

  // ================================================================
  // Colliders (axis-aligned boxes with height, circles)
  // ================================================================
  W.boxes = []; // {x0,z0,x1,z1,h}
  W.circles = []; // {x,z,r,h}
  const CELL = 16;
  const grid = new Map();
  function gkey(cx, cz) { return cx * 1000 + cz; }
  function addToGrid(obj, x0, z0, x1, z1) {
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
      for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
        const k = gkey(cx, cz);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(obj);
      }
  }
  W.addBox = function (x0, z0, x1, z1, h, tag) {
    const b = { type: 'box', x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), h: h == null ? 10 : h, tag, enabled: true };
    W.boxes.push(b); addToGrid(b, b.x0, b.z0, b.x1, b.z1);
    return b;
  };
  W.addCircle = function (x, z, r, h, tag) {
    const c = { type: 'circle', x, z, r, h: h == null ? 4 : h, tag, enabled: true };
    W.circles.push(c); addToGrid(c, x - r, z - r, x + r, z + r);
    return c;
  };
  W.moveCircle = function (c, x, z) {
    for (const l of grid.values()) { const i = l.indexOf(c); if (i >= 0) l.splice(i, 1); }
    c.x = x; c.z = z;
    addToGrid(c, x - c.r, z - c.r, x + c.r, z + c.r);
  };
  W.nearColliders = function (x, z, rad) {
    const out = new Set();
    for (let cx = Math.floor((x - rad) / CELL); cx <= Math.floor((x + rad) / CELL); cx++)
      for (let cz = Math.floor((z - rad) / CELL); cz <= Math.floor((z + rad) / CELL); cz++) {
        const l = grid.get(gkey(cx, cz));
        if (l) for (const o of l) if (o.enabled) out.add(o);
      }
    return out;
  };
  // push a circle (px,pz,r) out of colliders; returns corrected {x,z}
  W.resolve = function (px, pz, r, footY) {
    for (let iter = 0; iter < 3; iter++) {
      for (const o of W.nearColliders(px, pz, r + 2)) {
        if (footY != null && footY > o.h - 0.1) continue; // standing above it
        if (o.type === 'box') {
          const cx = U.clamp(px, o.x0, o.x1), cz = U.clamp(pz, o.z0, o.z1);
          let dx = px - cx, dz = pz - cz;
          const d = Math.hypot(dx, dz);
          if (d < r) {
            if (d < 1e-5) { // inside: push along smallest axis
              const l = px - o.x0, rr = o.x1 - px, t = pz - o.z0, b = o.z1 - pz;
              const m = Math.min(l, rr, t, b);
              if (m === l) px = o.x0 - r; else if (m === rr) px = o.x1 + r; else if (m === t) pz = o.z0 - r; else pz = o.z1 + r;
            } else { px = cx + (dx / d) * r; pz = cz + (dz / d) * r; }
          }
        } else {
          const dx = px - o.x, dz = pz - o.z, d = Math.hypot(dx, dz), m = r + o.r;
          if (d < m && d > 1e-5) { px = o.x + (dx / d) * m; pz = o.z + (dz / d) * m; }
        }
      }
    }
    // world boundary
    const lim = D.WORLD.playRadius;
    px = U.clamp(px, -lim, lim); pz = U.clamp(pz, -lim, lim);
    return { x: px, z: pz };
  };
  // ray (origin o, dir d normalized, maxLen) vs boxes -> nearest hit distance
  W.raycastBoxes = function (o, d, maxLen) {
    let best = maxLen;
    const mx = (o.x + d.x * maxLen * 0.5), mz = (o.z + d.z * maxLen * 0.5);
    for (const b of W.nearColliders(mx, mz, maxLen * 0.6 + 2)) {
      if (b.type !== 'box' || b.h < 1.5 || b.tag === 'river') continue;
      let tmin = 0, tmax = best;
      const mins = [b.x0 - 0.25, -1, b.z0 - 0.25], maxs = [b.x1 + 0.25, b.h + 0.25, b.z1 + 0.25];
      const oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
      let hit = true;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(dd[i]) < 1e-8) { if (oo[i] < mins[i] || oo[i] > maxs[i]) { hit = false; break; } }
        else {
          let t1 = (mins[i] - oo[i]) / dd[i], t2 = (maxs[i] - oo[i]) / dd[i];
          if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
          if (tmin > tmax) { hit = false; break; }
        }
      }
      if (hit && tmin < best) best = tmin;
    }
    return best;
  };

  // ================================================================
  // Geometry batcher (merges static parts per material, box-projected UVs)
  // ================================================================
  function Batcher() { this.groups = {}; }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
  Batcher.prototype.add = function (key, geom, matrix, color) {
    (this.groups[key] = this.groups[key] || []).push({ geom, matrix: matrix.clone(), color: new THREE.Color(color == null ? 0xffffff : color) });
  };
  Batcher.prototype.box = function (key, w, h, d, x, y, z, color, rotY, rotX, rotZ) {
    _e.set(rotX || 0, rotY || 0, rotZ || 0);
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(w, h, d));
    this.add(key, UNIT_BOX, _m, color);
  };
  Batcher.prototype.geo = function (key, geom, x, y, z, color, rotY, sx, sy, sz, rotX, rotZ) {
    _e.set(rotX || 0, rotY || 0, rotZ || 0);
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(sx || 1, sy || sx || 1, sz || sx || 1));
    this.add(key, geom, _m, color);
  };
  Batcher.prototype.build = function (materials, parent, opts) {
    opts = opts || {};
    const meshes = {};
    for (const key in this.groups) {
      const items = this.groups[key];
      const mat = materials[key] || materials[key.split('_')[0]];
      if (!mat) { console.warn('no material', key); continue; }
      const uvScale = (mat.userData && mat.userData.uvScale) || 2;
      const projRoof = key.startsWith('roof');
      let total = 0;
      const parts = items.map((it) => {
        const g = (it.geom.index ? it.geom.toNonIndexed() : it.geom.clone()).applyMatrix4(it.matrix);
        total += g.attributes.position.count;
        return { g, c: it.color };
      });
      const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2), col = new Float32Array(total * 3);
      let o = 0;
      for (const { g, c } of parts) {
        const P = g.attributes.position.array, N = g.attributes.normal.array;
        const n = g.attributes.position.count;
        pos.set(P, o * 3); nor.set(N, o * 3);
        const ownUV = mat.userData && mat.userData.ownUV && g.attributes.uv;
        for (let i = 0; i < n; i++) {
          const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
          const nx = Math.abs(N[i * 3]), ny = Math.abs(N[i * 3 + 1]), nz = Math.abs(N[i * 3 + 2]);
          let u, v;
          if (ownUV) { u = g.attributes.uv.array[i * 2]; v = g.attributes.uv.array[i * 2 + 1]; }
          else if (projRoof) { if (nx > nz) { u = pz; v = px; } else { u = px; v = pz; } u /= uvScale; v /= uvScale; }
          else if (ny > nx && ny > nz) { u = px / uvScale; v = pz / uvScale; }
          else if (nx > nz) { u = pz / uvScale; v = py / uvScale; }
          else { u = px / uvScale; v = py / uvScale; }
          uv[(o + i) * 2] = u; uv[(o + i) * 2 + 1] = v;
          col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b;
        }
        o += n;
        g.dispose();
      }
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geom.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geom.computeBoundingSphere();
      const mesh = new THREE.Mesh(geom, mat);
      mesh.castShadow = opts.castShadow !== false && !(mat.userData && mat.userData.noShadow);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.name = 'batch:' + key;
      parent.add(mesh);
      meshes[key] = mesh;
    }
    this.groups = {};
    return meshes;
  };
  W.Batcher = Batcher;
  const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
  W.UNIT_BOX = UNIT_BOX;

  // gable roof prism geometry (unit: width 1 along x, depth 1 along z, height 1, ridge along x)
  const GABLE = (function () {
    const g = new THREE.BufferGeometry();
    const v = [
      // two slopes
      -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1, 0, -0.5, 0, 0.5, 0.5, 1, 0, -0.5, 1, 0,
      0.5, 0, -0.5, -0.5, 0, -0.5, -0.5, 1, 0, 0.5, 0, -0.5, -0.5, 1, 0, 0.5, 1, 0,
      // gable ends
      -0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0,
      0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 1, 0,
      // bottom
      -0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5,
    ];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  })();
  W.GABLE = GABLE;

  // ================================================================
  // Materials
  // ================================================================
  const M = (W.mat = {});
  W.gradeUniforms = {}; // per district saturation uniform
  function std(opts, uvScale, extra) {
    const m = new THREE.MeshStandardMaterial(opts);
    m.userData.uvScale = uvScale || 2;
    Object.assign(m.userData, extra || {});
    return m;
  }
  // inject per-district desaturation into a vertex-coloured material
  function graded(mat, district) {
    if (!W.gradeUniforms[district]) W.gradeUniforms[district] = { value: 0.25 };
    const u = W.gradeUniforms[district];
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uSat = u;
      sh.fragmentShader = 'uniform float uSat;\n' + sh.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n float _l = dot(diffuseColor.rgb, vec3(0.299,0.587,0.114));\n diffuseColor.rgb = mix(vec3(_l) * vec3(0.93,0.93,0.95), diffuseColor.rgb, uSat);');
    };
    mat.customProgramCacheKey = () => 'graded-' + district;
    return mat;
  }

  W.makeMaterials = function () {
    const T = KE.tex;
    for (const d of Object.keys(D.DISTRICTS)) {
      M['wall_' + d] = graded(std({ map: T.get('plaster'), vertexColors: true, roughness: 0.92 }, 3.2), d);
      M['brick_' + d] = graded(std({ map: T.get('brick'), vertexColors: true, roughness: 0.9 }, 2.4), d);
      M['roof_' + d] = graded(std({ map: T.get('roof'), vertexColors: true, roughness: 0.75 }, 2.2), d);
      M['awning_' + d] = graded(std({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }, 2), d);
    }
    M.trim = std({ vertexColors: true, roughness: 0.7 }, 2);
    M.stone = std({ map: T.get('paving'), vertexColors: true, roughness: 0.95 }, 2.5);
    M.glass = std({ color: 0x9fb7c8, vertexColors: true, roughness: 0.12, metalness: 0.6, emissive: 0xffc977, emissiveIntensity: 0 }, 2);
    M.door = std({ map: T.get('wood'), vertexColors: true, roughness: 0.7 }, 1.5);
    M.wood = std({ map: T.get('wood'), vertexColors: true, roughness: 0.75 }, 1.2);
    M.metal = std({ vertexColors: true, roughness: 0.45, metalness: 0.7 }, 2);
    M.paint = std({ vertexColors: true, roughness: 0.6 }, 2);
    M.bulb = std({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.3 }, 1, { noShadow: true });
    M.bulbPlaza = std({ color: 0xbbbbbb, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.3 }, 1, { noShadow: true });
    M.bulbSchool = std({ color: 0xbbbbbb, emissive: 0xfff2d0, emissiveIntensity: 0, roughness: 0.3 }, 1, { noShadow: true });
    M.asphalt = std({ map: T.get('asphalt'), roughness: 0.95, color: 0xffffff }, 6);
    M.sidewalk = std({ map: T.get('paving'), vertexColors: true, roughness: 0.92 }, 2.6);
    M.paving = std({ map: T.get('paving'), color: 0xf2e6d2, roughness: 0.9 }, 3);
    M.marking = std({ color: 0xf4f1e6, roughness: 0.8 }, 1, { noShadow: true });
    M.dirt = std({ map: T.get('dirt'), vertexColors: true, roughness: 1 }, 2);
    M.bark = std({ map: T.get('bark'), roughness: 0.95 }, 1);
    M.leaf = new THREE.MeshStandardMaterial({ vertexColors: false, roughness: 0.85, color: 0xffffff });
    M.hedge = std({ vertexColors: true, roughness: 0.9 }, 2);
    M.ground = new THREE.MeshStandardMaterial({ map: T.get('grass'), vertexColors: true, roughness: 0.97 });
    M.ground.map.repeat.set(120, 120);
    M.water = new THREE.MeshStandardMaterial({ color: 0x6f6a45, roughness: 0.08, metalness: 0.1, normalMap: T.get('water'), transparent: true, opacity: 0.92 });
    M.water.normalScale.set(0.6, 0.6);
    M.lightPool = new THREE.MeshBasicMaterial({ map: radialTex('rgba(255,210,140,1)'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 });
    M.lightPoolPlaza = M.lightPool.clone();
    M.lightPoolSchool = M.lightPool.clone();
    M.blob = new THREE.MeshBasicMaterial({ map: radialTex('rgba(0,0,0,1)'), transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  };
  function radialTex(col) {
    const c = KE.tex.canvas(128), x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, col); g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }
  W.radialTex = radialTex;

  // ================================================================
  // Sky
  // ================================================================
  const skyUniforms = {
    uTop: { value: new THREE.Color(0x4a86c5) }, uHorizon: { value: new THREE.Color(0xf2d2b0) },
    uGround: { value: new THREE.Color(0x6a6a60) }, uSunColor: { value: new THREE.Color(0xfff0d0) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uHaze: { value: 0.5 }, uStars: { value: 0 },
  };
  W.skyUniforms = skyUniforms;
  function makeSky() {
    const mat = new THREE.ShaderMaterial({
      uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
      fragmentShader: [
        'uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uGround; uniform vec3 uSunColor; uniform vec3 uSunDir; uniform float uHaze; uniform float uStars;',
        'varying vec3 vDir;',
        'float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
        'void main(){ vec3 d = normalize(vDir); float h = d.y;',
        ' vec3 col = mix(uHorizon, uTop, pow(clamp(h,0.0,1.0), 0.5));',
        ' col = mix(col, uGround, smoothstep(0.0, -0.2, h));',
        ' float s = max(dot(d, normalize(uSunDir)), 0.0);',
        ' col += uSunColor * (pow(s, 900.0) * 30.0 + pow(s, 24.0) * 0.45 + pow(s, 4.0) * 0.18);',
        ' col = mix(col, uHorizon, uHaze * (1.0 - clamp(abs(h)*2.0,0.0,1.0)) * 0.6);',
        ' if (uStars > 0.0 && h > 0.0) { vec3 q = floor(d * 400.0); float st = step(0.9975, hash(q)); col += vec3(st) * uStars * h; }',
        ' gl_FragColor = vec4(col, 1.0);',
        ' #include <tonemapping_fragment>',
        ' #include <encodings_fragment>',
        '}',
      ].join('\n'),
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
    m.frustumCulled = false; m.renderOrder = -10;
    return m;
  }

  // ================================================================
  // Build
  // ================================================================
  W.build = function (scene, renderer, quality) {
    W.scene = scene; W.renderer = renderer; W.quality = quality;
    W.makeMaterials();
    W.root = new THREE.Group(); scene.add(W.root);
    W.dynamic = new THREE.Group(); scene.add(W.dynamic);

    // sky + env
    W.sky = makeSky(); scene.add(W.sky);
    W.pmrem = new THREE.PMREMGenerator(renderer);
    W.refreshEnv();

    // lights
    W.hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6b5b45, 0.6); scene.add(W.hemi);
    W.sun = new THREE.DirectionalLight(0xfff0d6, 2.2);
    W.sun.castShadow = quality.shadows > 0;
    const ss = quality.shadows > 1 ? 2048 : 1024;
    W.sun.shadow.mapSize.set(ss, ss);
    const sc = W.sun.shadow.camera; sc.left = -55; sc.right = 55; sc.top = 55; sc.bottom = -55; sc.near = 1; sc.far = 260;
    W.sun.shadow.bias = -0.0004; W.sun.shadow.normalBias = 0.04;
    scene.add(W.sun); scene.add(W.sun.target);
    scene.fog = new THREE.Fog(0xd8c8b8, 40, 330);

    buildTerrain();
    buildRiver();
    const batch = new Batcher();
    buildRoads(batch);
    buildPlaza(batch);
    buildLandmarks(batch);
    buildHouses(batch);
    buildStalls(batch);
    buildStreetFurniture(batch);
    buildSchoolyard(batch);
    buildBridge(batch);
    buildFarm(batch);
    W.batchMeshes = batch.build(M, W.root);
    buildNature();
    buildClouds();
    buildBirds();
    buildDistantMountains();
    buildSigns();
  };

  W.refreshEnv = function () {
    const s = new THREE.Scene();
    const sky = makeSky(); s.add(sky);
    if (W.envRT) W.envRT.dispose();
    W.envRT = W.pmrem.fromScene(s, 0, 1, 1000);
    W.scene.environment = W.envRT.texture;
    sky.geometry.dispose(); sky.material.dispose();
  };

  // ---------------- terrain ----------------
  function buildTerrain() {
    const size = 640, seg = 160;
    const g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const y = W.heightAt(x, z);
      p.setY(i, y);
      const n = U.fbm(x * 0.05, z * 0.05, 3);
      c.setRGB(0.82 + n * 0.3, 0.9 + n * 0.2, 0.75 + n * 0.2);
      if (y < -0.3) c.lerp(new THREE.Color(0.55, 0.47, 0.36), U.clamp(-y / 1.2, 0, 1));
      if (y > 4) c.multiplyScalar(0.92 - U.clamp((y - 4) / 60, 0, 0.2));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, M.ground);
    m.receiveShadow = true; m.name = 'terrain';
    W.root.add(m);
    W.terrain = m;
  }

  function buildRiver() {
    const len = 640;
    const g = new THREE.PlaneGeometry(len, RIV.z1 - RIV.z0 + 6, 1, 1);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, M.water);
    m.position.set(0, RIV.y, (RIV.z0 + RIV.z1) / 2);
    m.receiveShadow = true;
    W.root.add(m);
    W.water = m;
    M.water.normalMap.repeat.set(len / 12, 2);
    // block the river except the bridge
    W.addBox(-400, RIV.z0 - 1.2, D.WORLD.bridge.x0 + 0.4, RIV.z1 + 1.2, 99, 'river');
    W.addBox(D.WORLD.bridge.x1 - 0.4, RIV.z0 - 1.2, 400, RIV.z1 + 1.2, 99, 'river');
  }

  // ---------------- roads ----------------
  function inRoad(x, z, pad) {
    pad = pad || 0;
    for (const r of D.ROADS) if (x > r[0] - pad && x < r[2] + pad && z > r[1] - pad && z < r[3] + pad) return true;
    return false;
  }
  W.inRoad = inRoad;
  function inPlaza(x, z, pad) { return Math.hypot(x - D.PLAZA.x, z - D.PLAZA.z) < D.PLAZA.r + (pad || 0); }
  W.inPlaza = inPlaza;

  function buildRoads(batch) {
    const roadGroup = new THREE.Group();
    for (const r of D.ROADS) {
      const w = r[2] - r[0], d = r[3] - r[1];
      const horizontal = w > d;
      // asphalt (skip river span; bridge has its own deck)
      const segs = [];
      if (!horizontal && r[1] < RIV.z0 && r[3] > RIV.z1) { segs.push([r[1], RIV.z0 - 3]); segs.push([RIV.z1 + 3, r[3]]); }
      else segs.push(horizontal ? [r[0], r[2]] : [r[1], r[3]]);
      for (const s of segs) {
        const L = s[1] - s[0];
        const g = new THREE.PlaneGeometry(horizontal ? L : w, horizontal ? d : L);
        g.rotateX(-Math.PI / 2);
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (horizontal ? L : w) / 6, uv.getY(i) * (horizontal ? d : L) / 6);
        const mesh = new THREE.Mesh(g, M.asphalt);
        mesh.position.set(horizontal ? (s[0] + s[1]) / 2 : (r[0] + r[2]) / 2, 0.02, horizontal ? (r[1] + r[3]) / 2 : (s[0] + s[1]) / 2);
        mesh.receiveShadow = true;
        roadGroup.add(mesh);
        // centre dashes
        const cx = horizontal ? null : (r[0] + r[2]) / 2, cz = horizontal ? (r[1] + r[3]) / 2 : null;
        for (let t = s[0] + 2; t < s[1] - 2; t += 6) {
          const x = horizontal ? t : cx, z = horizontal ? cz : t;
          if (inPlaza(x, z, 1)) continue;
          if (isIntersection(x, z)) continue;
          batch.box('marking', horizontal ? 2.6 : 0.18, 0.02, horizontal ? 0.18 : 2.6, x, 0.035, z, 0xffffff);
        }
        // sidewalks + curbs on both sides
        const sw = 2.2;
        for (const side of [-1, 1]) {
          for (let t = s[0]; t < s[1]; t += 4) {
            const t1 = Math.min(t + 4, s[1]);
            const mid = (t + t1) / 2, len = t1 - t;
            const x = horizontal ? mid : (side < 0 ? r[0] - sw / 2 : r[2] + sw / 2);
            const z = horizontal ? (side < 0 ? r[1] - sw / 2 : r[3] + sw / 2) : mid;
            if (inRoad(x, z, -0.2) || inPlaza(x, z, 0.5)) continue;
            if (z > RIV.z0 - 3.5 && z < RIV.z1 + 3.5) continue;
            batch.box('sidewalk', horizontal ? len : sw, 0.16, horizontal ? sw : len, x, 0.08, z, 0xe8e2d8);
          }
        }
      }
    }
    W.root.add(roadGroup);
    // plaza disc
    const pg = new THREE.CircleGeometry(D.PLAZA.r, 64); pg.rotateX(-Math.PI / 2);
    const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 14, uv.getY(i) * 14);
    const plaza = new THREE.Mesh(pg, M.paving); plaza.position.set(D.PLAZA.x, 0.05, D.PLAZA.z); plaza.receiveShadow = true;
    W.root.add(plaza);
    // zebra crossings at main intersections (some added later by escort quest)
    W.crossings = [];
  }
  function isIntersection(x, z) {
    let n = 0;
    for (const r of D.ROADS) if (x > r[0] - 1 && x < r[2] + 1 && z > r[1] - 1 && z < r[3] + 1) n++;
    return n > 1;
  }

  // ---------------- plaza ----------------
  function buildPlaza(batch) {
    const f = D.FOUNTAIN;
    // fountain basin (lathe)
    const prof = [[0, 0], [5.6, 0], [5.8, 0.2], [5.8, 0.8], [5.4, 0.85], [5.3, 0.3], [0, 0.3]].map((a) => new THREE.Vector2(a[0], a[1]));
    const basin = new THREE.LatheGeometry(prof, 48);
    batch.geo('stone', basin, f.x, 0.05, f.z, 0xd9d2c3);
    const bowl = new THREE.LatheGeometry([[0, 0], [0.5, 0], [0.55, 1.8], [2.2, 2.1], [2.3, 2.5], [0.4, 2.45], [0.3, 3.4], [0.6, 3.6], [0, 3.7]].map((a) => new THREE.Vector2(a[0], a[1])), 36);
    batch.geo('stone', bowl, f.x, 0.05, f.z, 0xe8e0cf);
    W.addCircle(f.x, f.z, 6.0, 0.85, 'fountain');
    // plaza ring of planters
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(a) * 19.5, z = Math.sin(a) * 19.5;
      if (Math.abs(z) < 5 || Math.abs(x) < 5) continue;
      batch.box('stone', 3.2, 0.6, 1.4, x, 0.3, z, 0xcfc6b5, -a + Math.PI / 2);
      batch.box('hedge', 2.9, 0.5, 1.1, x, 0.8, z, 0x5d8a3f, -a + Math.PI / 2);
    }
  }

  // ---------------- buildings ----------------
  const WALL_COLORS = ['#f3e7d3', '#e9d8c0', '#f0dcc8', '#dfe6e0', '#efe2c0', '#e7d3d0', '#f6efe3', '#d9e2ea', '#f2d8b4', '#e5e0d2'];
  const ROOF_COLORS = ['#8a4b38', '#7a3f30', '#6f5446', '#5e6670', '#8c5a3c', '#4f5d58', '#9a5b3d'];

  W.buildings = [];
  function building(batch, b) {
    const dist = D.districtAt(b.x, b.z);
    const wallKey = (b.brick ? 'brick_' : 'wall_') + dist;
    const roofKey = 'roof_' + dist;
    const x0 = b.x - b.w / 2, z0 = b.z - b.d / 2;
    const floorH = b.h / b.floors;
    // plinth + body
    batch.box('stone', b.w + 0.3, 0.6, b.d + 0.3, b.x, 0.3, b.z, 0xb8b0a2);
    batch.box(wallKey, b.w, b.h, b.d, b.x, b.h / 2, b.z, b.wall);
    // floor ledges
    for (let f = 1; f < b.floors; f++) batch.box('trim', b.w + 0.24, 0.22, b.d + 0.24, b.x, f * floorH, b.z, 0xf2efe8);
    batch.box('trim', b.w + 0.3, 0.3, b.d + 0.3, b.x, b.h, b.z, 0xe8e3da);
    // roof
    if (b.roofType === 'gable') {
      const rh = Math.min(b.w, b.d) * 0.38;
      const along = b.w >= b.d;
      if (along) batch.geo(roofKey, GABLE, b.x, b.h + 0.1, b.z, b.roof, 0, b.w + 0.9, rh, b.d + 1.2);
      else batch.geo(roofKey, GABLE, b.x, b.h + 0.1, b.z, b.roof, Math.PI / 2, b.d + 0.9, rh, b.w + 1.2);
      b.topY = b.h + rh;
    } else {
      // flat roof with parapet
      batch.box(roofKey, b.w - 0.2, 0.2, b.d - 0.2, b.x, b.h + 0.05, b.z, 0x8f8a82);
      const ph = 0.8;
      batch.box('trim', b.w + 0.3, ph, 0.3, b.x, b.h + ph / 2, z0, 0xe8e3da);
      batch.box('trim', b.w + 0.3, ph, 0.3, b.x, b.h + ph / 2, z0 + b.d, 0xe8e3da);
      batch.box('trim', 0.3, ph, b.d, x0, b.h + ph / 2, b.z, 0xe8e3da);
      batch.box('trim', 0.3, ph, b.d, x0 + b.w, b.h + ph / 2, b.z, 0xe8e3da);
      b.topY = b.h + ph;
    }
    // windows on all four sides
    const sides = [
      { n: 's', len: b.w, ox: (t) => x0 + t, oz: () => z0 + b.d, rot: 0 },
      { n: 'n', len: b.w, ox: (t) => x0 + t, oz: () => z0, rot: Math.PI },
      { n: 'e', len: b.d, ox: () => x0 + b.w, oz: (t) => z0 + t, rot: Math.PI / 2 },
      { n: 'w', len: b.d, ox: () => x0, oz: (t) => z0 + t, rot: -Math.PI / 2 },
    ];
    const r = U.rng(Math.floor(b.x * 13 + b.z * 7 + 999));
    for (const s of sides) {
      const count = Math.max(1, Math.floor(s.len / 3.2));
      const step = s.len / count;
      const nx = Math.round(Math.sin(s.rot)), nz = Math.round(Math.cos(s.rot));
      for (let f = 0; f < b.floors; f++) {
        for (let i = 0; i < count; i++) {
          const t = step * (i + 0.5);
          let px = s.ox(t), pz = s.oz(t);
          const isDoor = f === 0 && s.n === b.door && i === Math.floor(count / 2);
          const ww = b.style === 'shop' && f === 0 && s.n === b.door ? Math.min(step * 0.8, 2.6) : 1.2;
          const wh = b.style === 'shop' && f === 0 && s.n === b.door ? 2.0 : 1.5;
          const cy = f * floorH + (f === 0 ? 1.7 : floorH * 0.55);
          if (isDoor) {
            const dw = b.style === 'civic' || b.style === 'school' || b.style === 'hall' ? 2.6 : 1.3;
            batch.box('trim', dw + 0.4, 2.7, 0.14, px + nx * 0.02, 1.35, pz + nz * 0.02, 0xf4f0e8, s.rot);
            batch.box('door', dw, 2.4, 0.16, px + nx * 0.06, 1.2 + 0.05, pz + nz * 0.06, b.doorColor || 0x8a5a3a, s.rot);
            // step + small canopy
            batch.box('stone', dw + 1.4, 0.25, 1.2, px + nx * 0.6, 0.12, pz + nz * 0.6, 0xcfc8ba, s.rot);
            batch.box('awning_' + dist, dw + 1.2, 0.12, 1.3, px + nx * 0.65, 2.95, pz + nz * 0.65, b.accent || 0x4a5560, s.rot);
            b.doorPos = { x: px + nx * 1.6, z: pz + nz * 1.6 };
            continue;
          }
          if (r() < 0.06 && b.style === 'house') continue;
          batch.box('trim', ww + 0.3, wh + 0.3, 0.1, px + nx * 0.02, cy, pz + nz * 0.02, 0xf5f2ea, s.rot);
          batch.box('glass', ww, wh, 0.1, px + nx * 0.04, cy, pz + nz * 0.04, r() < 0.3 ? 0xd8e4ee : 0xffffff, s.rot);
          batch.box('trim', ww + 0.5, 0.12, 0.35, px + nx * 0.14, cy - wh / 2 - 0.12, pz + nz * 0.14, 0xeeeae2, s.rot);
          // shutters / flower boxes on houses
          if (b.style === 'house' && f > 0 && r() < 0.4) {
            batch.box('wood', 0.5, wh, 0.08, px + nx * 0.08 + nz * (ww / 2 + 0.3), cy, pz + nz * 0.08 - nx * (ww / 2 + 0.3), b.accent || 0x5a7a6a, s.rot);
            batch.box('wood', 0.5, wh, 0.08, px + nx * 0.08 - nz * (ww / 2 + 0.3), cy, pz + nz * 0.08 + nx * (ww / 2 + 0.3), b.accent || 0x5a7a6a, s.rot);
          }
        }
      }
      // drainpipe at corners
      if (s.n === 's' || s.n === 'n') {
        batch.box('metal', 0.14, b.h, 0.14, s.ox(0.25), b.h / 2, s.oz(0) + nz * 0.12, 0x6c6f73);
      }
    }
    // shop awning
    if (b.style === 'shop') {
      const s = sides.find((q) => q.n === b.door);
      const nx = Math.round(Math.sin(s.rot)), nz = Math.round(Math.cos(s.rot));
      batch.box('awning_' + dist, s.len * 0.92, 0.15, 1.8, s.ox(s.len / 2) + nx * 0.9, 3.4, s.oz(s.len / 2) + nz * 0.9, b.accent || 0xc0504d, s.rot, -0.25);
    }
    W.addBox(x0 - 0.15, z0 - 0.15, x0 + b.w + 0.15, z0 + b.d + 0.15, b.topY || b.h + 1, 'building');
    W.buildings.push(b);
  }

  function buildLandmarks(batch) {
    W.landmarks = {};
    for (const L of D.LANDMARKS) {
      const b = Object.assign({}, L);
      b.wall = new THREE.Color(L.wall);
      b.roof = new THREE.Color(L.roof);
      b.roofType = ['school', 'hall', 'clinic'].includes(L.style) ? 'flat' : 'gable';
      b.brick = L.style === 'school' || L.id === 'library';
      b.accent = { townhall: 0x6b3b2b, clinic: 0x2f8f6f, markethall: 0xb5532f, kitchen: 0xd0703a, workshop: 0x6b4b35, school: 0xa1543d, library: 0x3f6a5a, farmhouse: 0x8c3b2f, cafe: 0x5a3a2a }[L.id];
      building(batch, b);
      W.landmarks[L.id] = b;
    }
    // town hall clock tower + columns
    const th = W.landmarks.townhall;
    batch.box('wall_square', 4.4, 6, 4.4, th.x, th.h + 3, th.z, th.wall);
    batch.geo('roof_square', new THREE.ConeGeometry(3.6, 3.4, 4), th.x, th.h + 6 + 1.7, th.z, th.roof, Math.PI / 4);
    for (let i = -2; i <= 2; i++) if (i !== 0) batch.geo('trim', new THREE.CylinderGeometry(0.35, 0.4, 6, 12), th.x + i * 3, 3, th.z + th.d / 2 + 1.2, 0xf4efe4);
    batch.box('trim', 14, 0.6, 2.8, th.x, 6.2, th.z + th.d / 2 + 1.2, 0xefe9dc);
    // clinic red cross sign done in signs; school flagpole
    const sc = W.landmarks.school;
    batch.geo('metal', new THREE.CylinderGeometry(0.08, 0.1, 10, 8), sc.x + 22, 5, sc.z + 14, 0xc8c8c8);
  }

  function buildHouses(batch) {
    const r = U.rng(4242);
    const placed = [];
    const L = D.LANDMARKS;
    function overlaps(x0, z0, x1, z1) {
      for (const p of placed) if (x0 < p[2] && x1 > p[0] && z0 < p[3] && z1 > p[1]) return true;
      for (const l of L) if (x0 < l.x + l.w / 2 + 3 && x1 > l.x - l.w / 2 - 3 && z0 < l.z + l.d / 2 + 3 && z1 > l.z - l.d / 2 - 3) return true;
      for (const q of D.RESERVED) if (x0 < q[2] && x1 > q[0] && z0 < q[3] && z1 > q[1]) return true;
      for (const rd of D.ROADS) if (x0 < rd[2] + 3.2 && x1 > rd[0] - 3.2 && z0 < rd[3] + 3.2 && z1 > rd[1] - 3.2) return true;
      return false;
    }
    for (let gx = -116; gx <= 116; gx += 15) {
      for (let gz = -116; gz <= 128; gz += 15) {
        if (r() < 0.12) continue;
        const w = 7 + Math.floor(r() * 5), d = 7 + Math.floor(r() * 4);
        const x = gx + (r() - 0.5) * 4, z = gz + (r() - 0.5) * 4;
        if (Math.max(Math.abs(x), Math.abs(z)) > 118) continue;
        const x0 = x - w / 2 - 1, z0 = z - d / 2 - 1, x1 = x + w / 2 + 1, z1 = z + d / 2 + 1;
        if (overlaps(x0, z0, x1, z1)) continue;
        placed.push([x0, z0, x1, z1]);
        // face toward nearest road
        let best = 1e9, door = 's';
        for (const rd of D.ROADS) {
          const cx = U.clamp(x, rd[0], rd[2]), cz = U.clamp(z, rd[1], rd[3]);
          const dd = Math.hypot(cx - x, cz - z);
          if (dd < best) { best = dd; const dx = cx - x, dz = cz - z; door = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'e' : 'w') : (dz > 0 ? 's' : 'n'); }
        }
        const floors = 1 + Math.floor(r() * 2.6);
        const b = {
          x, z, w, d, floors, h: floors * 3.1, style: r() < 0.15 && floors === 1 ? 'shop' : 'house', door,
          wall: new THREE.Color(WALL_COLORS[Math.floor(r() * WALL_COLORS.length)]),
          roof: new THREE.Color(ROOF_COLORS[Math.floor(r() * ROOF_COLORS.length)]),
          roofType: r() < 0.78 ? 'gable' : 'flat', brick: r() < 0.18,
          accent: new THREE.Color().setHSL(r(), 0.35, 0.4).getHex(),
        };
        building(batch, b);
        // yard hedge / fence on some
        if (r() < 0.45) {
          const hz = door === 's' ? z + d / 2 + 2.3 : door === 'n' ? z - d / 2 - 2.3 : z;
          const hx = door === 'e' ? x + w / 2 + 2.3 : door === 'w' ? x - w / 2 - 2.3 : x;
          const horizontal = door === 's' || door === 'n';
          const len = (horizontal ? w : d) * 0.35;
          for (const sgn of [-1, 1]) {
            const ox = horizontal ? sgn * (w / 2 - len / 2) : 0, oz = horizontal ? 0 : sgn * (d / 2 - len / 2);
            batch.box('hedge', horizontal ? len : 0.8, 0.9, horizontal ? 0.8 : len, hx + ox, 0.45, hz + oz, 0x4f7f3a);
          }
        }
      }
    }
  }

  // ---------------- market stalls ----------------
  W.stallMeshes = [];
  function buildStalls(batch) {
    const colors = [0xd9534f, 0x3f88c5, 0xf0ad4e, 0x5cb85c, 0x9b59b6, 0xe67e22, 0x1abc9c, 0xc0392b];
    D.STALLS.forEach((s, i) => {
      const rot = s.face === 'n' ? Math.PI : 0;
      const sx = s.x, sz = s.z;
      // counter
      batch.box('wood', 5, 1.0, 1.4, sx, 0.5, sz + (s.face === 'n' ? -0.8 : 0.8), 0xb08860);
      // posts
      for (const dx of [-2.4, 2.4]) for (const dz of [-1.6, 1.6]) batch.box('wood', 0.14, 2.8, 0.14, sx + dx, 1.4, sz + dz, 0x8a6a4a);
      // canopy (striped look via two colours)
      const c = colors[i % colors.length];
      for (let k = 0; k < 5; k++) batch.box('awning_market', 1.0, 0.08, 3.8, sx - 2 + k, 2.9 + (k % 2) * 0.02, sz, k % 2 ? 0xf4efe6 : c, 0, s.face === 'n' ? -0.12 : 0.12);
      // goods
      const r = U.rng(i * 31 + 5);
      for (let k = 0; k < 10; k++) {
        const gx = sx - 2 + r() * 4, gz = sz + (s.face === 'n' ? -0.8 : 0.8) + (r() - 0.5) * 0.9;
        batch.geo('paint', new THREE.SphereGeometry(0.16, 8, 6), gx, 1.12, gz, new THREE.Color().setHSL(r() * 0.2, 0.75, 0.5).getHex());
      }
      batch.box('wood', 4.4, 0.25, 1.1, sx, 1.05, sz + (s.face === 'n' ? -0.8 : 0.8), 0x7a5a3a);
      W.addBox(sx - 2.6, sz - 1.8, sx + 2.6, sz + 1.8, 3, 'stall');
    });
  }

  // ---------------- street furniture ----------------
  W.lamps = []; // {x,z,group}
  function lamp(batch, x, z, group) {
    const bulbKey = group === 'plaza' ? 'bulbPlaza' : group === 'school' ? 'bulbSchool' : 'bulb';
    batch.geo('metal', new THREE.CylinderGeometry(0.07, 0.1, 4.6, 8), x, 2.3, z, 0x2f3438);
    batch.geo('metal', new THREE.CylinderGeometry(0.2, 0.26, 0.3, 8), x, 0.15, z, 0x2f3438);
    batch.geo('metal', new THREE.ConeGeometry(0.42, 0.45, 8, 1, true), x, 4.75, z, 0x2f3438);
    batch.geo(bulbKey, new THREE.SphereGeometry(0.22, 10, 8), x, 4.5, z, 0xffffff);
    W.lamps.push({ x, z, group });
    W.addCircle(x, z, 0.2, 4.6, 'lamp');
  }
  function bench(batch, x, z, rot, key) {
    key = key || 'wood';
    const c = Math.cos(rot), s = Math.sin(rot);
    const P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    let p = P(0, 0); batch.box(key, 1.9, 0.1, 0.5, p[0], 0.48, p[1], 0x9a6b45, rot);
    p = P(0, -0.25); batch.box(key, 1.9, 0.45, 0.08, p[0], 0.78, p[1], 0x9a6b45, rot, -0.15);
    for (const lx of [-0.8, 0.8]) { p = P(lx, 0); batch.box('metal', 0.08, 0.48, 0.5, p[0], 0.24, p[1], 0x34383c, rot); }
    W.addCircle(x, z, 0.7, 0.9, 'bench');
  }
  W.benchFn = bench; W.lampFn = lamp;
  function buildStreetFurniture(batch) {
    // lamps along roads
    for (const r of D.ROADS) {
      const horizontal = r[2] - r[0] > r[3] - r[1];
      const a = horizontal ? r[0] : r[1], b = horizontal ? r[2] : r[3];
      for (let t = a + 10; t < b - 6; t += 22) {
        const x = horizontal ? t : r[2] + 1.6, z = horizontal ? r[3] + 1.6 : t;
        if (inPlaza(x, z, 2) || inRoad(x, z, 0.3) || (z > RIV.z0 - 4 && z < RIV.z1 + 4)) continue;
        if (W.nearColliders(x, z, 1.5).size && [...W.nearColliders(x, z, 1.2)].some((o) => o.type === 'box' && x > o.x0 - 1 && x < o.x1 + 1 && z > o.z0 - 1 && z < o.z1 + 1)) continue;
        const dist = D.districtAt(x, z);
        lamp(batch, x, z, dist === 'school' && x < -40 && z < -30 ? 'school' : 'street');
      }
    }
    // plaza lamps (broken until benches quest)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      lamp(batch, Math.cos(a) * 16.5, Math.sin(a) * 16.5, 'plaza');
    }
    // bins
    const bins = [[24, 6], [-24, -6], [60, 30], [-50, -40], [10, 54], [-66, 46], [96, -20]];
    for (const [x, z] of bins) {
      batch.geo('metal', new THREE.CylinderGeometry(0.35, 0.3, 0.9, 10), x, 0.45, z, 0x3f5a48);
      W.addCircle(x, z, 0.4, 1, 'bin');
    }
    // riverside promenade benches + railing
    for (let x = -110; x <= 110; x += 20) {
      if (Math.abs(x) < 8) continue;
      bench(batch, x, 56, Math.PI);
    }
    for (let x = -120; x <= 120; x += 2) {
      if (Math.abs(x) < 6) continue;
      batch.box('metal', 0.07, 1.0, 0.07, x, 0.5, RIV.z0 - 2.4, 0x55595c);
      batch.box('metal', 2.0, 0.06, 0.06, x + 1, 1.0, RIV.z0 - 2.4, 0x55595c);
    }
    W.addBox(-130, RIV.z0 - 2.6, -5.5, RIV.z0 - 2.2, 1.0, 'rail');
    W.addBox(5.5, RIV.z0 - 2.6, 130, RIV.z0 - 2.2, 1.0, 'rail');
    // bus stop on main street
    batch.box('metal', 4, 0.1, 1.6, -40, 2.6, 6.6, 0x4a5a6a);
    batch.box('glass', 4, 2.2, 0.05, -40, 1.5, 7.4, 0xffffff);
    bench(batch, -40, 6.8, Math.PI);
  }

  function buildSchoolyard(batch) {
    const y = D.SCHOOLYARD;
    // track/court surface
    const g = new THREE.PlaneGeometry(y.x1 - y.x0, y.z1 - y.z0); g.rotateX(-Math.PI / 2);
    const court = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x9a4c38, roughness: 0.95 }));
    court.position.set((y.x0 + y.x1) / 2, 0.04, (y.z0 + y.z1) / 2); court.receiveShadow = true;
    W.root.add(court);
    // court lines
    batch.box('marking', 0.15, 0.02, y.z1 - y.z0 - 4, (y.x0 + y.x1) / 2, 0.06, (y.z0 + y.z1) / 2, 0xffffff);
    batch.box('marking', y.x1 - y.x0 - 4, 0.02, 0.15, (y.x0 + y.x1) / 2, 0.06, y.z0 + 2, 0xffffff);
    batch.box('marking', y.x1 - y.x0 - 4, 0.02, 0.15, (y.x0 + y.x1) / 2, 0.06, y.z1 - 2, 0xffffff);
    // fence along the street sides (south), gap for gate
    for (let x = y.x0; x < y.x1; x += 2.5) {
      if (Math.abs(x - -82) < 5) continue;
      batch.box('metal', 2.5, 1.4, 0.06, x + 1.25, 0.7, y.z1 + 0.6, 0x3e5a4c);
    }
    W.addBox(y.x0, y.z1 + 0.4, -87, y.z1 + 0.8, 1.4, 'fence');
    W.addBox(-77, y.z1 + 0.4, y.x1, y.z1 + 0.8, 1.4, 'fence');
    // basketball hoop
    batch.geo('metal', new THREE.CylinderGeometry(0.08, 0.08, 3.4, 8), -98, 1.7, -63, 0x777777);
    batch.box('trim', 0.1, 1.1, 1.6, -97.7, 3.3, -63, 0xffffff);
    W.addCircle(-98, -63, 0.25, 3.4);
    // school front steps (the ramp quest adds a ramp beside them)
    const sd = D.SPOTS.schoolDoor;
    for (let i = 0; i < 3; i++) batch.box('stone', 5, 0.2, 0.6, sd.x, 0.1 + i * 0.2, sd.z + 1.2 - i * 0.6 + 0.9, 0xd0c8b8);
    // tutor desk
    const t = D.SPOTS.tutorDesk;
    batch.box('wood', 2.4, 0.08, 1.2, t.x, 0.78, t.z, 0xb08a60);
    for (const dx of [-1.1, 1.1]) for (const dz of [-0.5, 0.5]) batch.box('metal', 0.06, 0.78, 0.06, t.x + dx, 0.39, t.z + dz, 0x555555);
    W.addBox(t.x - 1.2, t.z - 0.6, t.x + 1.2, t.z + 0.6, 0.85, 'desk');
    // aid cabinet on the school's east side
    const a = D.SPOTS.aidStation;
    batch.box('paint', 1.2, 1.9, 0.6, a.x, 0.95, a.z - 0.6, 0xf2f2f2);
    batch.box('paint', 0.6, 0.18, 0.05, a.x, 1.5, a.z - 0.28, 0xd9534f);
    batch.box('paint', 0.18, 0.6, 0.05, a.x, 1.5, a.z - 0.28, 0xd9534f);
    // solar frame base
    const so = D.SPOTS.solarSite;
    batch.box('metal', 1.2, 1.1, 0.8, so.x, 0.55, so.z, 0x8a9096);
    // SDG wall base (blank until tutor quest)
    const sw = D.SPOTS.sdgWall;
    batch.box('wall_school', 0.5, 3, 12, sw.x - 0.6, 1.5, sw.z, 0xe9e2d6);
    W.addBox(sw.x - 0.85, sw.z - 6, sw.x - 0.35, sw.z + 6, 3, 'wall');
  }

  function buildBridge(batch) {
    const z0 = RIV.z0 - 3, z1 = RIV.z1 + 3, x0 = D.WORLD.bridge.x0, x1 = D.WORLD.bridge.x1;
    batch.box('stone', x1 - x0 + 0.8, 0.5, z1 - z0, 0, 0.3, (z0 + z1) / 2, 0xbfb6a6);
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 0.4, z1 - z0).rotateX(-Math.PI / 2), M.asphalt);
    deck.position.set(0, 0.56, (z0 + z1) / 2); deck.receiveShadow = true; W.root.add(deck);
    // parapets
    for (const sx of [x0 - 0.1, x1 + 0.1]) {
      batch.box('stone', 0.4, 0.9, z1 - z0, sx, 0.95, (z0 + z1) / 2, 0xcfc6b5);
      W.addBox(sx - 0.25, z0 + 1.5, sx + 0.25, z1 - 1.5, 1.4, 'parapet');
    }
    // arch underside + piers
    for (const pz of [RIV.z0 + 3, RIV.z1 - 3]) batch.box('stone', x1 - x0 + 0.8, 3.4, 1.4, 0, -1.4, pz, 0xa99f8f);
  }

  function buildFarm(batch) {
    // fields south of the river
    const r = U.rng(77);
    for (let i = 0; i < 5; i++) {
      const fx = 22 + i * 18, fz = 112;
      for (let k = 0; k < 7; k++) batch.box('dirt', 14, 0.3, 0.9, fx, 0.1, fz - 9 + k * 2.4, 0x8a6a4a);
      for (let k = 0; k < 7; k++) for (let j = 0; j < 10; j++)
        batch.geo('hedge', new THREE.IcosahedronGeometry(0.35, 0), fx - 6.5 + j * 1.4, 0.45, fz - 9 + k * 2.4, 0x6aa04a + Math.floor(r() * 3) * 0x050500);
    }
    // farm yard fence
    const f = W.landmarks.farmhouse;
    for (let x = f.x - 10; x < f.x + 10; x += 2) batch.box('wood', 2, 0.7, 0.1, x + 1, 0.5, f.z - f.d / 2 - 4.5, 0x8a6a4a);
  }

  // ---------------- nature (instanced) ----------------
  W.treeSpots = [];
  function buildNature() {
    const q = W.quality;
    const r = U.rng(9001);
    const crownGeo = (function () {
      const g = new THREE.IcosahedronGeometry(1, 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
        const n = 1 + (U.noise2(v.x * 2.3 + 5, v.y * 2.3 + v.z * 1.7) - 0.5) * 0.45;
        v.multiplyScalar(n); p.setXYZ(i, v.x, v.y * 0.85, v.z);
      }
      g.computeVertexNormals();
      return g;
    })();
    const coneGeo = new THREE.ConeGeometry(1, 2.4, 9, 3);
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1, 7);
    trunkGeo.translate(0, 0.5, 0);
    const spots = [];
    function ok(x, z, pad) {
      if (inRoad(x, z, pad + 1.8) || inPlaza(x, z, pad)) return false;
      if (z > RIV.z0 - 3.5 && z < RIV.z1 + 3.5) return false;
      for (const o of W.nearColliders(x, z, pad + 2)) {
        if (o.type === 'box' && x > o.x0 - pad && x < o.x1 + pad && z > o.z0 - pad && z < o.z1 + pad) return false;
        if (o.type === 'circle' && Math.hypot(x - o.x, z - o.z) < o.r + pad) return false;
      }
      const y = D.SCHOOLYARD;
      if (x > y.x0 && x < y.x1 && z > y.z0 && z < y.z1) return false;
      return true;
    }
    // street trees
    for (const rd of D.ROADS) {
      const horizontal = rd[2] - rd[0] > rd[3] - rd[1];
      const a = horizontal ? rd[0] : rd[1], b = horizontal ? rd[2] : rd[3];
      for (let t = a + 4; t < b; t += 13) {
        const x = horizontal ? t : rd[0] - 2.4, z = horizontal ? rd[1] - 2.4 : t;
        if (ok(x, z, 1.2)) spots.push({ x, z, s: 0.8 + r() * 0.3, type: 0 });
      }
    }
    // park (riverside) + random yard trees
    for (let i = 0; i < 70; i++) {
      const x = -118 + r() * 236, z = 55 + r() * 21;
      if (Math.abs(x - D.MURAL_WALL.x) < 9 && Math.abs(z - D.MURAL_WALL.z) < 4) continue;
      if (D.PLANT_PLOTS.some((p) => Math.hypot(p.x - x, p.z - z) < 4)) continue;
      if (Math.hypot(x - 10, z - 56) < 5 || Math.hypot(x + 80, z - 56) < 4 || Math.hypot(x + 22, z - 62) < 4 || Math.hypot(x + 46, z - 58) < 3) continue;
      if (ok(x, z, 1.5)) spots.push({ x, z, s: 0.8 + r() * 0.6, type: r() < 0.2 ? 1 : 0 });
    }
    for (let i = 0; i < 160; i++) {
      const x = -116 + r() * 232, z = -116 + r() * 232;
      if (ok(x, z, 2.5)) spots.push({ x, z, s: 0.7 + r() * 0.5, type: r() < 0.25 ? 1 : 0 });
    }
    // hills ring forest
    for (let i = 0; i < 900; i++) {
      const a = r() * Math.PI * 2, rad = 125 + r() * 170;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      if (Math.max(Math.abs(x), Math.abs(z)) < 122) continue;
      if (z > RIV.z0 - 5 && z < RIV.z1 + 5) continue;
      if (x > 10 && x < 110 && z > 100 && z < 124) continue;
      spots.push({ x, z, s: 1 + r() * 0.9, type: r() < 0.55 ? 1 : 0, far: true });
    }
    W.treeSpots = spots;
    const n = spots.length;
    const trunks = new THREE.InstancedMesh(trunkGeo, M.bark, n);
    const crowns = new THREE.InstancedMesh(crownGeo, M.leaf, n);
    const cones = new THREE.InstancedMesh(coneGeo, M.leaf, n);
    let ci = 0, ki = 0;
    const m = new THREE.Matrix4(), col = new THREE.Color();
    spots.forEach((sp, i) => {
      const y = W.heightAt(sp.x, sp.z);
      const th = sp.type === 1 ? 2.2 * sp.s : 2.6 * sp.s;
      m.compose(new THREE.Vector3(sp.x, y - 0.1, sp.z), new THREE.Quaternion(), new THREE.Vector3(sp.s * 1.1, th, sp.s * 1.1));
      trunks.setMatrixAt(i, m);
      if (sp.type === 0) {
        const cs = 2.1 * sp.s;
        m.compose(new THREE.Vector3(sp.x, y + th + cs * 0.55, sp.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(cs, cs * (0.9 + r() * 0.3), cs));
        crowns.setMatrixAt(ci, m);
        col.setHSL(0.23 + r() * 0.08, 0.45 + r() * 0.15, 0.3 + r() * 0.1);
        crowns.setColorAt(ci, col); ci++;
      } else {
        for (let k = 0; k < 2; k++) {
          const cs = (1.7 - k * 0.45) * sp.s;
          m.compose(new THREE.Vector3(sp.x, y + th + 0.6 + k * 1.4 * sp.s, sp.z), new THREE.Quaternion(), new THREE.Vector3(cs, cs, cs));
          if (ki < n) { cones.setMatrixAt(ki, m); col.setHSL(0.3 + r() * 0.05, 0.4, 0.22 + r() * 0.06); cones.setColorAt(ki, col); ki++; }
        }
      }
      if (!sp.far) W.addCircle(sp.x, sp.z, 0.35 * sp.s + 0.1, th + 2, 'tree');
    });
    crowns.count = ci; cones.count = ki;
    for (const im of [trunks, crowns, cones]) { im.castShadow = true; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; W.root.add(im); }
    W.crownMesh = crowns;
    W.crownBaseColors = [];
    for (let i = 0; i < ci; i++) { const c = new THREE.Color(); crowns.getColorAt(i, c); W.crownBaseColors.push(c); }

    // grass tufts
    const tuftGeo = (function () {
      const g = new THREE.BufferGeometry();
      const v = [];
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI, c = Math.cos(a) * 0.25, s = Math.sin(a) * 0.25;
        v.push(-c, 0, -s, c, 0, s, 0, 0.55, 0);
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      return g;
    })();
    const tuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide });
    W.tuftMat = tuftMat;
    const tuftCount = q.grass;
    const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
    let ti = 0;
    for (let tries = 0; tries < tuftCount * 3 && ti < tuftCount; tries++) {
      const x = -125 + r() * 250, z = -125 + r() * 250;
      if (!ok(x, z, 0.3)) continue;
      m.compose(new THREE.Vector3(x, W.heightAt(x, z), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 3, 0)), new THREE.Vector3(1 + r(), 0.6 + r() * 0.9, 1 + r()));
      tufts.setMatrixAt(ti, m);
      col.setHSL(0.2 + r() * 0.08, 0.45, 0.28 + r() * 0.12); tufts.setColorAt(ti, col);
      ti++;
    }
    tufts.count = ti; tufts.instanceMatrix.needsUpdate = true; tufts.receiveShadow = true;
    W.root.add(tufts);
    W.tufts = tufts;

    // flowers (count driven by happiness)
    const flowerGeo = new THREE.IcosahedronGeometry(0.13, 0);
    const flowers = new THREE.InstancedMesh(flowerGeo, new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: 0x111111 }), 1400);
    const fcols = [0xff6b8b, 0xffd23f, 0xffffff, 0xb57cff, 0xff8a3d, 0x6cc4ff];
    let fi = 0;
    for (let tries = 0; tries < 6000 && fi < 1400; tries++) {
      // cluster near the plaza, park, school, houses first (shuffle order by distance later)
      const x = -120 + r() * 240, z = -120 + r() * 240;
      if (!ok(x, z, 0.4)) continue;
      m.compose(new THREE.Vector3(x, W.heightAt(x, z) + 0.28 + r() * 0.15, z), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
      flowers.setMatrixAt(fi, m); flowers.setColorAt(fi, col.setHex(fcols[Math.floor(r() * fcols.length)])); fi++;
    }
    flowers.userData.max = fi; flowers.count = 0; flowers.instanceMatrix.needsUpdate = true;
    W.root.add(flowers);
    W.flowers = flowers;

    // bushes along the plaza
    const bushGeo = new THREE.IcosahedronGeometry(1, 1);
    const bushes = new THREE.InstancedMesh(bushGeo, M.leaf, 164);
    let bi = 0;
    for (let i = 0; i < 400 && bi < 160; i++) {
      const x = -120 + r() * 240, z = -120 + r() * 240;
      if (!ok(x, z, 1)) continue;
      const s = 0.5 + r() * 0.6;
      m.compose(new THREE.Vector3(x, s * 0.5, z), new THREE.Quaternion(), new THREE.Vector3(s * 1.3, s, s * 1.3));
      bushes.setMatrixAt(bi, m); bushes.setColorAt(bi, col.setHSL(0.27, 0.45, 0.25 + r() * 0.08)); bi++;
    }
    // wallet bush cluster
    for (const [dx, dz] of [[-1.2, -0.6], [1.0, -0.9], [0.2, 1.1]]) {
      m.compose(new THREE.Vector3(D.SPOTS.wallet.x + dx, 0.45, D.SPOTS.wallet.z + dz), new THREE.Quaternion(), new THREE.Vector3(1.1, 0.8, 1.1));
      bushes.setMatrixAt(bi, m); bushes.setColorAt(bi, col.setHSL(0.27, 0.5, 0.27)); bi++;
    }
    bushes.count = bi; bushes.castShadow = true; bushes.receiveShadow = true;
    W.root.add(bushes);
  }

  function buildClouds() {
    const c = KE.tex.canvas(256), x = c.getContext('2d');
    for (let i = 0; i < 14; i++) {
      const g = x.createRadialGradient(60 + Math.random() * 136, 90 + Math.random() * 60, 0, 128, 128, 60 + Math.random() * 30);
      const cx = 50 + Math.random() * 156, cy = 100 + Math.random() * 50, rr = 30 + Math.random() * 40;
      const gg = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
      gg.addColorStop(0, 'rgba(255,255,255,0.9)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gg; x.fillRect(0, 0, 256, 256);
    }
    const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
    W.cloudMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0.85 });
    W.clouds = [];
    const r = U.rng(555);
    for (let i = 0; i < 22; i++) {
      const s = new THREE.Sprite(W.cloudMat);
      const a = r() * Math.PI * 2, d = 250 + r() * 350;
      s.position.set(Math.cos(a) * d, 90 + r() * 70, Math.sin(a) * d);
      const sc = 120 + r() * 140; s.scale.set(sc, sc * 0.45, 1);
      W.scene.add(s); W.clouds.push(s);
    }
  }

  function buildBirds() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.3, -0.7, 0.15, -0.1, 0, 0, -0.1, 0, 0, 0.3, 0.7, 0.15, -0.1, 0, 0, -0.1], 3));
    g.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ color: 0x2a2a2a, side: THREE.DoubleSide });
    W.birds = [];
    for (let i = 0; i < 24; i++) {
      const b = new THREE.Mesh(g, mat);
      b.userData = { r: 20 + Math.random() * 60, a: Math.random() * 6, s: 0.2 + Math.random() * 0.25, y: 22 + Math.random() * 18, cx: (Math.random() - 0.5) * 160, cz: (Math.random() - 0.5) * 160, flap: Math.random() * 6 };
      b.scale.setScalar(1.4);
      b.visible = false;
      W.scene.add(b); W.birds.push(b);
    }
  }

  function buildDistantMountains() {
    const g = new THREE.CylinderGeometry(560, 560, 1, 96, 1, true);
    const p = g.attributes.position;
    const pos = [], idx = [];
    // build a jagged ring manually
    const N = 160;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const h = 40 + U.fbm(i * 0.08, 3, 4) * 140;
      const R = 560;
      pos.push(Math.cos(a) * R, -10, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mg.setIndex(idx); mg.computeVertexNormals();
    W.mountainMat = new THREE.MeshBasicMaterial({ color: 0x8a9aa8, side: THREE.DoubleSide, fog: false });
    const m = new THREE.Mesh(mg, W.mountainMat); m.renderOrder = -5;
    W.scene.add(m);
    g.dispose(); void p;
  }

  // ---------------- name signs on landmarks ----------------
  function buildSigns() {
    for (const L of D.LANDMARKS) {
      const b = W.landmarks[L.id];
      const c = KE.tex.canvas(512, 96), x = c.getContext('2d');
      x.fillStyle = '#2d3b36'; x.fillRect(0, 0, 512, 96);
      x.strokeStyle = '#d8c08a'; x.lineWidth = 6; x.strokeRect(6, 6, 500, 84);
      x.fillStyle = '#f6ecd2'; x.font = `700 54px ${getComputedStyle(document.body).fontFamily}`;
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(L.name, 256, 52);
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
      const w = Math.min(b.w * 0.6, 7), h = w * 96 / 512;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
      const side = L.door;
      const y = Math.min(b.h - 0.6, 3.9);
      if (side === 's') { m.position.set(b.x, y, b.z + b.d / 2 + 0.08); }
      else if (side === 'n') { m.position.set(b.x, y, b.z - b.d / 2 - 0.08); m.rotation.y = Math.PI; }
      if (L.id === 'townhall') m.position.y = 7.6, m.position.z += 2.6;
      W.root.add(m);
    }
    // clinic cross
    const cl = W.landmarks.clinic;
    const crossMat = new THREE.MeshStandardMaterial({ color: 0x2fae6f, emissive: 0x1f8f4f, emissiveIntensity: 0.4 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.2), crossMat), c2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6, 0.2), crossMat);
    for (const c of [c1, c2]) { c.position.set(cl.x + 4.5, 5.6, cl.z - cl.d / 2 - 0.15); W.root.add(c); }
  }

  // ================================================================
  // Time of day + happiness driven atmosphere
  // ================================================================
  const KEYS = [
    // hour, top, horizon, sun colour, sun intensity, hemi intensity
    [0, 0x0b1430, 0x1d2a48, 0x8090c0, 0.18, 0.22],
    [5, 0x1b2a55, 0x5d5a78, 0xff9a70, 0.25, 0.28],
    [6.5, 0x5a7fb8, 0xffb987, 0xffb070, 1.6, 0.5],
    [9, 0x4f8fd6, 0xdbe6ee, 0xfff0d8, 2.6, 0.7],
    [13, 0x3f86d8, 0xd6e6f2, 0xfffaf0, 3.0, 0.75],
    [16.5, 0x4a86cf, 0xe9dccb, 0xffe2b8, 2.5, 0.68],
    [18.3, 0x51619a, 0xff9b6a, 0xff8a50, 1.4, 0.45],
    [19.5, 0x1d2850, 0x4a4566, 0x9090c0, 0.3, 0.3],
    [24, 0x0b1430, 0x1d2a48, 0x8090c0, 0.18, 0.22],
  ];
  const cA = new THREE.Color(), cB = new THREE.Color(), grey = new THREE.Color(0xb7b4ae);
  function sample(hour) {
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1][0] <= hour) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const t = U.clamp((hour - a[0]) / (b[0] - a[0]), 0, 1);
    return {
      top: new THREE.Color(a[1]).lerp(cB.set(b[1]), t),
      horizon: new THREE.Color(a[2]).lerp(cB.set(b[2]), t),
      sun: new THREE.Color(a[3]).lerp(cB.set(b[3]), t),
      sunI: U.lerp(a[4], b[4], t), hemiI: U.lerp(a[5], b[5], t),
    };
  }
  W.night = 0;
  W.updateAtmosphere = function (hour, happy, playerPos) {
    const s = sample(hour % 24);
    // gloom when the town is unhappy: grey, hazy, flat light
    const gloom = 1 - U.smooth(U.clamp(happy, 0, 1));
    s.top.lerp(grey, gloom * 0.45); s.horizon.lerp(grey, gloom * 0.5);
    s.sun.lerp(grey, gloom * 0.25);
    skyUniforms.uTop.value.copy(s.top);
    skyUniforms.uHorizon.value.copy(s.horizon);
    skyUniforms.uGround.value.copy(s.horizon).multiplyScalar(0.55);
    skyUniforms.uSunColor.value.copy(s.sun);
    skyUniforms.uHaze.value = 0.25 + gloom * 0.6;
    // sun direction: rises in the east (+x), sets in the west
    const ang = ((hour - 6) / 12) * Math.PI;
    const el = Math.sin(ang);
    const dir = new THREE.Vector3(Math.cos(ang), Math.max(el, -0.3), -0.35).normalize();
    const isDay = el > -0.05;
    const night = U.clamp(1 - (el + 0.08) / 0.25, 0, 1);
    W.night = night;
    skyUniforms.uSunDir.value.copy(isDay ? dir : new THREE.Vector3(-dir.x, -dir.y, 0.3).normalize());
    skyUniforms.uStars.value = night * (0.5 + 0.5 * (1 - gloom));
    W.sun.color.copy(s.sun);
    W.sun.intensity = s.sunI * (1 - gloom * 0.35);
    const ld = isDay ? dir : new THREE.Vector3(-dir.x * 0.6, 0.7, 0.4).normalize();
    W.sun.position.set(playerPos.x + ld.x * 120, ld.y * 120, playerPos.z + ld.z * 120);
    W.sun.target.position.set(playerPos.x, 0, playerPos.z);
    W.hemi.intensity = s.hemiI;
    W.hemi.color.copy(s.top).lerp(cA.set(0xffffff), 0.5);
    W.hemi.groundColor.set(0x5a4c3a).lerp(cA.set(0x2a2d20), night);
    W.scene.fog.color.copy(s.horizon).lerp(s.top, 0.15);
    W.scene.fog.near = U.lerp(70, 25, gloom);
    W.scene.fog.far = U.lerp(520, 260, gloom);
    W.mountainMat.color.copy(s.horizon).lerp(s.top, 0.35).multiplyScalar(0.82);
    W.cloudMat.color.copy(s.horizon).lerp(cA.set(0xffffff), 0.5 * (1 - night)).multiplyScalar(1 - night * 0.6);
    W.renderer.toneMappingExposure = U.lerp(0.86, 0.74, gloom * 0.6) + night * 0.15;
    // window + lamp glow
    M.glass.emissiveIntensity = night * 0.85;
    M.bulb.emissiveIntensity = night * 3;
    M.lightPool.opacity = night * 0.55;
  };

  // grass lushness & flowers with happiness
  const dry = new THREE.Color(0xc9b98a), lush = new THREE.Color(0xffffff);
  W.applyHappiness = function (happy) {
    const t = U.smooth(U.clamp(happy, 0, 1));
    M.ground.color.copy(dry).lerp(lush, t);
    if (W.tuftMat) W.tuftMat.color.copy(dry).lerp(lush, t);
    if (W.flowers) W.flowers.count = Math.floor(W.flowers.userData.max * U.clamp((happy - 0.15) / 0.85, 0, 1));
    if (W.crownMesh) {
      const c = new THREE.Color();
      const tint = new THREE.Color(0x9a9a60);
      for (let i = 0; i < W.crownBaseColors.length; i++) {
        c.copy(tint).lerp(W.crownBaseColors[i], 0.55 + t * 0.45);
        W.crownMesh.setColorAt(i, c);
      }
      W.crownMesh.instanceColor.needsUpdate = true;
    }
    const nb = Math.round(t * W.birds.length);
    W.birds.forEach((b, i) => (b.visible = i < nb));
  };
  W.setDistrictGrade = function (district, v) {
    if (W.gradeUniforms[district]) W.gradeUniforms[district].value = v;
  };

  W.update = function (dt, time) {
    if (W.water) {
      M.water.normalMap.offset.x += dt * 0.012;
      M.water.normalMap.offset.y += dt * 0.004;
    }
    for (const c of W.clouds) { c.position.x += dt * 2.2; if (c.position.x > 600) c.position.x = -600; }
    for (const b of W.birds) {
      if (!b.visible) continue;
      const u = b.userData;
      u.a += dt * u.s;
      b.position.set(u.cx + Math.cos(u.a) * u.r, u.y + Math.sin(u.a * 3) * 1.5, u.cz + Math.sin(u.a) * u.r);
      b.rotation.y = -u.a;
      b.scale.y = 1.4 * (0.6 + Math.abs(Math.sin(time * 8 + u.flap)) * 0.8);
    }
  };
})();
