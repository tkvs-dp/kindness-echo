/* 善意迴響 — boot, input, main loop */
(function () {
  'use strict';
  const KE = window.KE;
  const U = KE.util, D = KE.data, W = KE.world;
  const $ = (id) => document.getElementById(id);

  const QUALITY = {
    low: { shadows: 0, grass: 2500, pr: 1 },
    medium: { shadows: 1, grass: 7000, pr: 1.25 },
    high: { shadows: 2, grass: 14000, pr: 1.75 },
  };
  KE.settings = KE.save.loadSettings();
  KE.running = false;

  // ------------------------------------------------------------
  // Input
  // ------------------------------------------------------------
  const input = (KE.input = {
    down: new Set(), pressedSet: new Set(),
    key(c) { return this.down.has(c); },
    pressed(c) { return this.pressedSet.has(c); },
  });

  function webglOK() {
    try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); }
    catch (e) { return false; }
  }

  // ------------------------------------------------------------
  // Boot
  // ------------------------------------------------------------
  function boot() {
    if (!webglOK() || typeof THREE === 'undefined') { $('webgl-error').classList.remove('hidden'); return; }
    $('loading').classList.remove('hidden');
    setTimeout(build, 30);
  }

  function build() {
    const canvas = $('scene');
    const q = QUALITY[KE.settings.quality] || QUALITY.medium;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (e) { $('loading').classList.add('hidden'); $('webgl-error').classList.remove('hidden'); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.shadowMap.enabled = q.shadows > 0;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    KE.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    KE.renderer = renderer;

    const scene = (KE.scene = new THREE.Scene());
    const camera = (KE.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1500));

    W.build(scene, renderer, q);
    KE.player.init(scene, camera);
    KE.npcs.init(scene);
    KE.town.build();
    KE.quests.initBeacon(scene);
    KE.mini.init();
    KE.ui.init();

    KE.town.applyWorldState();
    KE.quests.refreshProps();
    KE.player.setPosition(0, 14, Math.PI);

    // warm up shaders
    W.updateAtmosphere(KE.state.hour, KE.town.happiness(), KE.player.pos);
    renderer.compile(scene, camera);

    window.addEventListener('resize', onResize);
    setupInput(canvas);
    setupTitle();
    $('loading').classList.add('hidden');
    KE.audio.setVolume(KE.settings.volume); KE.audio.setMusic(KE.settings.music);
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function onResize() {
    const r = KE.renderer;
    r.setSize(window.innerWidth, window.innerHeight);
    KE.camera.aspect = window.innerWidth / window.innerHeight;
    KE.camera.updateProjectionMatrix();
  }
  KE.applyQuality = function () {
    const q = QUALITY[KE.settings.quality] || QUALITY.medium;
    KE.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr));
    onResize();
  };

  // ------------------------------------------------------------
  // Title screen
  // ------------------------------------------------------------
  function setupTitle() {
    const latest = KE.save.latest();
    if (latest) {
      $('btn-continue').classList.remove('hidden');
      $('btn-continue').onclick = () => KE.startGame(latest.slot);
    }
    $('btn-new').onclick = () => {
      if (latest && !confirm('開始新遊戲會從頭開始（原本的存檔仍會保留在存檔欄位中，但自動存檔會被覆蓋）。確定嗎？')) return;
      KE.startGame(null);
    };
    $('btn-load').onclick = () => { KE.ui.openSaves('title'); };
    $('btn-howto').onclick = () => KE.ui.openModal('🎮 操作說明', KE.ui.helpHTML());
    $('btn-sdgs').onclick = () => KE.ui.openModal('🌍 關於 SDGs', KE.ui.sdgHTML());
  }

  KE.startGame = function (slot, data) {
    KE.audio.init();
    KE.audio.setVolume(KE.settings.volume); KE.audio.setMusic(KE.settings.music);
    try {
      if (slot) KE.save.load(slot);
      else if (data) KE.save.apply(data);
      else {
        KE.state = KE.newState();
        for (const n of KE.npcs.list) { n.mode = 'idle'; }
        KE.town.applyWorldState();
        KE.quests.refreshProps();
        KE.player.setPosition(0, 14, Math.PI);
      }
    } catch (e) {
      alert('讀取存檔失敗：' + e.message + '\n將開始新遊戲。');
      KE.state = KE.newState();
      KE.town.applyWorldState(); KE.quests.refreshProps();
      KE.player.setPosition(0, 14, Math.PI);
    }
    if (KE.ui.modalOpen()) KE.ui.closeModal();
    $('title-screen').classList.add('hidden');
    $('hud').classList.remove('hidden');
    KE.running = true;
    KE.ui.refreshHUD();
    $('scene').focus();
    if (!KE.state.flags.intro) {
      KE.state.flags.intro = true;
      const narrator = { name: '旁白', role: '晨曦鎮・清晨', look: { top: '#ffb547' } };
      KE.ui.dialogue({ def: narrator }, [
        '清晨的陽光灑在「晨曦鎮」上。這是一座小小的城鎮，卻好像少了點什麼——噴水池乾涸、街道髒亂，居民們也很少交談。',
        '你是剛搬來的志工。也許，你可以從一件小小的善行開始，讓這座城鎮重新亮起來。',
        '用 WASD 移動、滑鼠拖曳轉動鏡頭。看到頭上有「!」的居民，靠近按 E 和他聊聊吧！',
        '先去廣場北邊，跟林里長打聲招呼吧。',
      ], null, () => {
        KE.ui.toast('💡 提示：按 J 打開任務日誌、M 打開地圖、H 查看操作說明', 'good');
        KE.save.write('auto');
      });
    } else KE.ui.toast('👋 歡迎回到晨曦鎮！', 'good');
  };

  // ------------------------------------------------------------
  // Input handlers
  // ------------------------------------------------------------
  let dragging = false, lastX = 0, lastY = 0;
  function setupInput(canvas) {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') && e.code !== 'Escape') return;
      const UI = KE.ui;
      if (e.code === 'F5') { e.preventDefault(); if (KE.running && !UI.isBusy()) UI.quickSave(); return; }
      if (!KE.running) { if (e.code === 'Escape' && UI.modalOpen()) UI.closeModal(); return; }
      if (UI.dialogueOpen()) { UI.dialogueKey(e); return; }
      if (KE.mini.isOpen()) { if (e.code === 'Escape') KE.mini.close(false); return; }
      if (UI.modalOpen()) {
        if (e.code === 'Escape') UI.closeModal();
        else if (e.code === 'KeyM' && UI._modalKind && UI._modalKind.includes('地圖')) UI.closeModal();
        else if (e.code === 'KeyJ' && UI._modalKind && UI._modalKind.includes('任務')) UI.closeModal();
        else if (e.code === 'KeyT' && UI._modalKind && UI._modalKind.includes('城鎮')) UI.closeModal();
        return;
      }
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!input.down.has(e.code)) input.pressedSet.add(e.code);
      input.down.add(e.code);
      if (e.code === 'Escape') UI.action('menu');
      else if (e.code === 'KeyJ') UI.action('quests');
      else if (e.code === 'KeyM') UI.action('map');
      else if (e.code === 'KeyT') UI.action('town');
      else if (e.code === 'KeyH') UI.action('help');
      else if (e.code === 'Tab') cycleTracked();
    });
    window.addEventListener('keyup', (e) => { input.down.delete(e.code); });
    window.addEventListener('blur', () => { input.down.clear(); dragging = false; });
    canvas.addEventListener('pointerdown', (e) => {
      if (!KE.running) return;
      dragging = true; lastX = e.clientX; lastY = e.clientY;
      canvas.classList.add('dragging');
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      if (!KE.ui.isBusy()) KE.player.orbit(dx, dy, KE.settings.sens, KE.settings.invertY);
    });
    const stop = () => { dragging = false; canvas.classList.remove('dragging'); };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('wheel', (e) => { if (KE.running && !KE.ui.isBusy()) { e.preventDefault(); KE.player.zoom(e.deltaY); } }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  function cycleTracked() {
    const act = KE.quests.active();
    if (!act.length) return;
    const i = act.findIndex((q) => q.id === KE.state.tracked);
    KE.state.tracked = act[(i + 1) % act.length].id;
    KE.ui.refreshHUD();
    KE.ui.toast('📍 追蹤任務：' + D.QUEST_BY_ID[KE.state.tracked].title);
  }

  // ------------------------------------------------------------
  // Main loop
  // ------------------------------------------------------------
  let last = 0, clock = 0, holdT = 0, holdTarget = null, autoT = 0, envT = 0, envHappy = -1, envHour = -10, hudT = 0;
  KE.fps = 0;
  let fpsAcc = 0, fpsN = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    let dt = (now - last) / 1000; last = now;
    fpsAcc += Math.max(0, dt); fpsN++;
    if (dt > 0.05) dt = 0.05;
    if (dt <= 0) dt = 0.001;
    clock += dt;
    if (fpsAcc > 1) { KE.fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
    const UI = KE.ui;
    const st = KE.state;
    const camera = KE.camera;

    if (!KE.running) {
      // title: slow orbit over the plaza
      const a = clock * 0.05;
      camera.position.set(Math.sin(a) * 52, 20 + Math.sin(clock * 0.1) * 3, Math.cos(a) * 52);
      camera.lookAt(0, 3, 0);
      W.updateAtmosphere(st.hour, KE.town.happiness() + 0.25, { x: 0, z: 0 });
    } else {
      const paused = UI.modalOpen() || KE.mini.isOpen();
      const locked = UI.isBusy() || !!KE.player.cinematic;
      if (!paused) {
        st.playtime += dt;
        st.hour += dt / 40;
        if (st.hour >= 24) st.hour -= 24;
      }
      KE.player.update(dt, input, locked);
      KE.quests.update(dt);
      // interactions
      let it = null;
      if (!locked) it = KE.quests.scan(KE.player.pos);
      if (it && it.kind === 'hold') {
        if (input.key('KeyE')) {
          if (holdTarget !== it.key) { holdTarget = it.key; holdT = 0; }
          holdT += dt;
          if (holdT >= it.duration) { holdT = 0; holdTarget = null; it.fn(); }
        } else { holdT = 0; holdTarget = null; }
      } else {
        holdT = 0; holdTarget = null;
        if (it && input.pressed('KeyE')) { it.fn(); it = null; }
      }
      UI.setInteract(it, holdT);
      KE.player.updateCamera(dt);
      W.updateAtmosphere(st.hour, KE.town.happiness(), KE.player.pos);
      KE.quests.updateBeacon(KE.player.pos);
      hudT -= dt;
      if (hudT <= 0) {
        hudT = 0.1;
        UI.drawMinimap(KE.player.pos, KE.player.yaw);
        UI.setClock(st.hour);
        UI.setLocation(KE.player.pos.x, KE.player.pos.z);
        UI.updateTrackerDist(KE.player.pos);
      }
      autoT += dt;
      if (autoT > 60) { autoT = 0; if (!locked) KE.save.write('auto'); }
    }
    const playerPos = KE.running ? KE.player.pos : { x: 0, z: 0 };
    KE.npcs.update(dt, playerPos, camera);
    KE.town.update(dt, clock);
    W.update(dt, clock);
    W.sky.position.copy(camera.position);
    KE.audio.update(KE.town.happiness(), W.night);
    // refresh the environment map occasionally
    envT -= dt;
    const h = KE.town.happiness();
    if (envT <= 0 && (Math.abs(h - envHappy) > 0.02 || Math.abs(st.hour - envHour) > 0.6)) {
      envT = 2; envHappy = h; envHour = st.hour;
      W.refreshEnv();
    }
    KE.renderer.render(KE.scene, camera);
    input.pressedSet.clear();
  }

  // ------------------------------------------------------------
  // Debug / test hooks
  // ------------------------------------------------------------
  KE.debug = {
    completeQuest(id) { KE.quests.debugComplete(id); KE.ui.refreshHUD(); return KE.town.happiness(); },
    completeAll() { for (const q of D.QUESTS) if (!KE.state.isDone(q.id)) KE.quests.debugComplete(q.id); KE.ui.refreshHUD(); return KE.town.happiness(); },
    teleport(x, z, yaw) { KE.player.setPosition(x, z, yaw); },
    setHour(h) { KE.state.hour = h; },
    state() { return JSON.parse(JSON.stringify(KE.save.serialize())); },
    info() { return { fps: KE.fps, calls: KE.renderer.info.render.calls, tris: KE.renderer.info.render.triangles, happiness: KE.town.happiness(), kindness: KE.state.kindness }; },
    winMini() { KE.mini._win('debug'); },
    interact() { const it = KE.quests.scan(KE.player.pos); if (it) { it.fn(); return it.text; } return null; },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
