/* 善意迴響 — player controller and third-person camera */
(function () {
  'use strict';
  const KE = window.KE;
  const U = KE.util, W = KE.world;
  const P = (KE.player = {});

  P.radius = 0.38;
  P.pos = new THREE.Vector3(0, 0, 14);
  P.yaw = Math.PI; // facing direction (model)
  P.vy = 0;
  P.grounded = true;
  P.speed = 0;
  P.cam = { yaw: Math.PI * 0.0, pitch: 0.32, dist: 7.5, curDist: 7.5, target: new THREE.Vector3() };
  P.cinematic = null;

  P.init = function (scene, camera) {
    P.camera = camera;
    P.obj = KE.chars.makeHuman({ skin: '#eec39f', hair: '#2b211c', hairStyle: 'short', top: '#ff9f43', bottom: '#34495e', hat: null, shoe: '#f4f4f4' });
    // volunteer vest stripe
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.32), new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0x554400, roughness: 0.5 }));
    vest.position.set(0, 1.34, 0); P.obj.userData.rig.body.add(vest);
    // soft blob shadow helps grounding in low quality
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), W.mat.blob);
    blob.position.y = 0.03; P.blob = blob; scene.add(blob);
    scene.add(P.obj);
    P.cam.yaw = P.yaw + Math.PI;
  };

  P.setPosition = function (x, z, yaw) {
    P.pos.set(x, W.groundY(x, z), z);
    if (yaw != null) { P.yaw = yaw; P.cam.yaw = yaw + Math.PI; }
    P.vy = 0;
    P.snapCamera = true;
  };

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), mv = new THREE.Vector3();
  P.update = function (dt, input, locked) {
    // --- movement ---
    let ix = 0, iz = 0;
    if (!locked) {
      if (input.key('KeyW') || input.key('ArrowUp')) iz += 1;
      if (input.key('KeyS') || input.key('ArrowDown')) iz -= 1;
      if (input.key('KeyA') || input.key('ArrowLeft')) ix -= 1;
      if (input.key('KeyD') || input.key('ArrowRight')) ix += 1;
    }
    const camYaw = P.cam.yaw;
    // camera looks along -(sin yaw, cos yaw) from behind; forward for movement = from camera toward player
    fwd.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    right.set(-fwd.z, 0, fwd.x);
    mv.set(0, 0, 0).addScaledVector(fwd, iz).addScaledVector(right, ix);
    const running = input.key('ShiftLeft') || input.key('ShiftRight');
    const maxSpeed = running ? 7.6 : 4.3;
    let target = 0;
    if (mv.lengthSq() > 0.01) {
      mv.normalize();
      target = maxSpeed;
      const want = Math.atan2(mv.x, mv.z);
      P.yaw += U.angleDiff(P.yaw, want) * Math.min(1, dt * 12);
    }
    P.speed = U.damp(P.speed, target, target > P.speed ? 10 : 14, dt);
    let nx = P.pos.x, nz = P.pos.z;
    if (P.speed > 0.01) {
      const dirx = Math.sin(P.yaw), dirz = Math.cos(P.yaw);
      // move mostly along input dir, model rotates smoothly
      const mx = mv.lengthSq() > 0.01 ? mv.x : dirx, mz = mv.lengthSq() > 0.01 ? mv.z : dirz;
      nx += mx * P.speed * dt; nz += mz * P.speed * dt;
    }
    // jump & gravity
    if (!locked && input.pressed('Space') && P.grounded) { P.vy = 5.6; P.grounded = false; KE.audio && KE.audio.play('jump'); }
    P.vy -= 18 * dt;
    let ny = P.pos.y + P.vy * dt;
    const res = W.resolve(nx, nz, P.radius, ny);
    nx = res.x; nz = res.z;
    const gy = W.groundY(nx, nz);
    if (ny <= gy) { ny = gy; P.vy = 0; P.grounded = true; }
    else if (ny - gy > 0.05) P.grounded = false;
    // actual speed for animation
    const moved = Math.hypot(nx - P.pos.x, nz - P.pos.z) / Math.max(dt, 1e-4);
    P.pos.set(nx, ny, nz);
    P.obj.position.copy(P.pos);
    P.obj.rotation.y = P.yaw;
    KE.chars.animate(P.obj, dt, P.grounded ? moved : 0);
    P.blob.position.set(nx, gy + 0.04, nz);
    // footsteps
    if (P.grounded && moved > 1) {
      P._step = (P._step || 0) + dt * moved;
      if (P._step > (running ? 1.9 : 1.5)) { P._step = 0; KE.audio && KE.audio.play('step'); }
    }
  };

  // --- camera ---
  const tgt = new THREE.Vector3(), desired = new THREE.Vector3(), dir = new THREE.Vector3();
  P.updateCamera = function (dt) {
    const cam = P.camera;
    if (P.cinematic) {
      const c = P.cinematic;
      c.t += dt;
      const k = U.smooth(U.clamp(c.t / 1.2, 0, 1));
      const orbit = c.t * 0.12;
      desired.set(c.look.x + Math.sin(c.angle + orbit) * c.dist, c.look.y + c.height, c.look.z + Math.cos(c.angle + orbit) * c.dist);
      if (!c.from) c.from = cam.position.clone();
      cam.position.lerpVectors(c.from, desired, k);
      cam.lookAt(c.look);
      if (c.t > c.dur) { P.cinematic = null; P.snapCamera = false; }
      return;
    }
    tgt.set(P.pos.x, P.pos.y + 1.55, P.pos.z);
    P.cam.target.lerp(tgt, P.snapCamera ? 1 : 1 - Math.exp(-14 * dt));
    const pitch = P.cam.pitch, yaw = P.cam.yaw;
    dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    // spring arm against buildings
    let d = P.cam.dist;
    const hit = W.raycastBoxes(P.cam.target, dir, d + 0.4);
    if (hit < d + 0.4) d = Math.max(0.5, hit - 0.35);
    P.cam.curDist = d < P.cam.curDist ? d : U.damp(P.cam.curDist, d, 4, dt);
    if (P.snapCamera) { P.cam.curDist = d; P.snapCamera = false; }
    desired.copy(P.cam.target).addScaledVector(dir, P.cam.curDist);
    const gy = W.groundY(desired.x, desired.z) + 0.35;
    if (desired.y < gy) desired.y = gy;
    cam.position.copy(desired);
    cam.lookAt(P.cam.target);
  };

  P.orbit = function (dx, dy, sens, invert) {
    P.cam.yaw -= dx * 0.0042 * sens;
    P.cam.pitch = U.clamp(P.cam.pitch + dy * 0.0035 * sens * (invert ? -1 : 1), -0.25, 1.25);
  };
  P.zoom = function (delta) {
    P.cam.dist = U.clamp(P.cam.dist + delta * 0.006, 3, 16);
  };

  // short camera pan to show a world change
  P.showcase = function (pos, dur) {
    const angle = Math.atan2(P.pos.x - pos.x, P.pos.z - pos.z);
    P.cinematic = { look: new THREE.Vector3(pos.x, (pos.y || 0) + 1.2, pos.z), angle, dist: 12, height: 6, t: 0, dur: dur || 4, from: null };
  };
})();
