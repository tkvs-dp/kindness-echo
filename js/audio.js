/* 善意迴響 — procedural Web Audio: UI sounds, ambience, gentle music */
(function () {
  'use strict';
  const KE = window.KE;
  const A = (KE.audio = {});
  let ctx = null, master = null, sfxBus = null, musicBus = null;
  A.volume = 0.7; A.musicVolume = 0.5;

  A.init = function () {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch (e) { return; }
    master = ctx.createGain(); master.gain.value = A.volume; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = A.musicVolume * 0.5; musicBus.connect(master);
    // simple reverb for music
    const conv = ctx.createConvolver();
    const len = ctx.sampleRate * 2.2, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    conv.buffer = buf;
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    musicBus.connect(conv); conv.connect(wet); wet.connect(master);
    A.reverbIn = conv;
  };
  A.setVolume = function (v) { A.volume = v; if (master) master.gain.value = v; };
  A.setMusic = function (v) { A.musicVolume = v; if (musicBus) musicBus.gain.value = v * 0.5; };

  function tone(freq, t0, dur, type, gain, bus, attack) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.2, t0 + (attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(bus || sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }
  function noise(t0, dur, gain, freq, q) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = b;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 1000; f.Q.value = q || 1;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain || 0.2, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t0);
  }
  const N = (m) => 440 * Math.pow(2, (m - 69) / 12);

  A.play = function (name) {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    switch (name) {
      case 'step': noise(t, 0.06, 0.05, 300 + Math.random() * 200, 0.8); break;
      case 'jump': tone(300, t, 0.15, 'sine', 0.08); tone(450, t + 0.04, 0.12, 'sine', 0.05); break;
      case 'click': tone(900, t, 0.05, 'triangle', 0.08); break;
      case 'open': tone(N(72), t, 0.15, 'triangle', 0.1); tone(N(79), t + 0.07, 0.2, 'triangle', 0.08); break;
      case 'pickup': tone(N(76), t, 0.12, 'triangle', 0.12); tone(N(83), t + 0.06, 0.18, 'triangle', 0.1); break;
      case 'drop': tone(160, t, 0.18, 'sine', 0.18); noise(t, 0.1, 0.08, 400, 1); break;
      case 'error': tone(220, t, 0.18, 'sawtooth', 0.05); tone(196, t + 0.09, 0.2, 'sawtooth', 0.05); break;
      case 'accept': [60, 64, 67].forEach((m, i) => tone(N(m + 12), t + i * 0.07, 0.35, 'triangle', 0.09)); break;
      case 'step-done': tone(N(79), t, 0.2, 'sine', 0.12); tone(N(84), t + 0.1, 0.3, 'sine', 0.1); break;
      case 'success': [72, 76, 79, 84].forEach((m, i) => tone(N(m), t + i * 0.08, 0.4, 'triangle', 0.1)); break;
      case 'complete':
        [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => tone(N(m), t + i * 0.09, 1.2, 'sine', 0.09));
        [48, 55, 64].forEach((m) => tone(N(m), t, 2.2, 'triangle', 0.06, sfxBus, 0.3));
        break;
      case 'levelup': [67, 71, 74, 79].forEach((m, i) => tone(N(m), t + i * 0.1, 0.6, 'square', 0.04)); break;
      case 'hammer': noise(t, 0.12, 0.3, 1800, 2); tone(140, t, 0.12, 'sine', 0.2); break;
      case 'meow': { const o = tone(700, t, 0.5, 'sawtooth', 0.04); o.frequency.linearRampToValueAtTime(950, t + 0.15); o.frequency.linearRampToValueAtTime(600, t + 0.45); break; }
      case 'plant': noise(t, 0.25, 0.15, 500, 0.7); tone(N(74), t + 0.2, 0.3, 'sine', 0.08); break;
      case 'brush': noise(t, 0.15, 0.06, 2500, 0.6); break;
      case 'hello': tone(N(76), t, 0.12, 'sine', 0.07); tone(N(81), t + 0.1, 0.18, 'sine', 0.06); break;
      case 'firework': noise(t, 0.6, 0.08, 300, 0.5); break;
      case 'chirp': { const f = 2400 + Math.random() * 1600; const o = tone(f, t, 0.09, 'sine', 0.03); o.frequency.exponentialRampToValueAtTime(f * 1.4, t + 0.08); break; }
    }
  };

  // ---------- generative background music ----------
  // C major pentatonic, chords I-vi-IV-V; more layers as the town gets happier
  const CHORDS = [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]];
  const PENTA = [60, 62, 64, 67, 69, 72, 74, 76];
  let nextBar = 0, bar = 0;
  A.update = function (happy, night) {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    if (nextBar < t) nextBar = t + 0.1;
    while (nextBar < t + 0.5) {
      const ch = CHORDS[bar % 4];
      const barLen = 3.2;
      // pad
      ch.forEach((m) => tone(N(m), nextBar, barLen * 1.05, 'sine', 0.035, musicBus, 0.8));
      if (happy > 0.35) tone(N(ch[0] - 12), nextBar, barLen, 'triangle', 0.04, musicBus, 0.2);
      // melody notes
      const notes = happy < 0.35 ? 2 : happy < 0.7 ? 4 : 6;
      for (let i = 0; i < notes; i++) {
        if (Math.random() < 0.25) continue;
        const m = PENTA[Math.floor(Math.random() * PENTA.length)] + (night > 0.5 ? -12 : 0);
        tone(N(m), nextBar + (i * barLen) / notes, 0.9, happy > 0.7 ? 'triangle' : 'sine', 0.045, musicBus, 0.02);
      }
      // twinkle layer when the town is joyful
      if (happy > 0.85) for (let i = 0; i < 4; i++) tone(N(PENTA[(bar + i * 3) % PENTA.length] + 12), nextBar + i * 0.8 + 0.4, 0.4, 'sine', 0.02, musicBus);
      nextBar += barLen; bar++;
    }
    // birds in daytime
    if (night < 0.3 && Math.random() < 0.004 + happy * 0.02) A.play('chirp');
  };
})();
