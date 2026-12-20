// SKYLANCE — synthesized audio. No samples, no files: every sound is built
// from oscillators and filtered noise at runtime. Layers: gunfire ticks,
// explosions sized by the victim, pickup arpeggios, chain pitch-ladder,
// graze sparkle, boss alarm, and a slow synthwave pad + arp bed that
// intensifies during boss fights.
'use strict';
var SKY = window.SKY || (window.SKY = {});

SKY.audio = (function () {
  var ctx = null, master = null, musicGain = null, noiseBuf = null;
  var muted = false, lastShot = 0, musicTimer = 0, step = 0, bossMode = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55;
      master.connect(ctx.destination);
      musicGain = ctx.createGain(); musicGain.gain.value = 0.16;
      musicGain.connect(master);
      var len = ctx.sampleRate * 1.2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; return false; }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo, dest, delay) {
    if (!ctx) return;
    var t = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, vol, cutoff, slideTo, delay) {
    if (!ctx) return;
    var t = ctx.currentTime + (delay || 0);
    var src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, t);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + dur + 0.02);
  }

  // Am – F – C – G pad roots with a pentatonic arp on top.
  var CHORDS = [[110, 220, 261.6, 329.6], [87.3, 174.6, 220, 261.6],
                [130.8, 196, 261.6, 329.6], [98, 196, 246.9, 293.7]];
  var ARP = [440, 523.3, 659.3, 783.99, 659.3, 523.3];

  function tickMusic(dt, playing) {
    if (!ctx || muted) return;
    musicTimer -= dt;
    if (musicTimer > 0) return;
    var beat = bossMode ? 0.21 : 0.27;
    musicTimer = beat;
    var chord = CHORDS[Math.floor(step / 8) % 4];
    if (step % 8 === 0) { // pad swell once per bar
      for (var i = 1; i < 4; i++)
        tone(chord[i], beat * 8.5, 'triangle', 0.05, null, musicGain);
      tone(chord[0], beat * 8.5, 'sine', 0.11, null, musicGain);
    }
    if (playing) {
      tone(ARP[step % ARP.length] * (bossMode ? 2 : 1), beat * 0.9, 'square', 0.016, null, musicGain);
      if (step % 2 === 0) tone(chord[0] * 2, beat * 0.8, 'sawtooth', 0.02, chord[0] * 1.9, musicGain);
    }
    step++;
  }

  return {
    unlock: function () { ensure(); },
    setMuted: function (m) {
      muted = m;
      if (master) master.gain.value = m ? 0 : 0.55;
    },
    isMuted: function () { return muted; },
    setBossMode: function (b) { bossMode = b; },
    tick: tickMusic,
    shoot: function () {
      if (!ctx || muted) return;
      var now = performance.now();
      if (now - lastShot < 55) return; // throttle: gunfire is texture, not spam
      lastShot = now;
      tone(880 + Math.random() * 120, 0.07, 'square', 0.018, 320);
    },
    enemyHit: function () { if (ctx) tone(300 + Math.random() * 80, 0.04, 'square', 0.012, 180); },
    explode: function (size) { // size 0 small drone … 1 boss
      if (!ctx) return;
      noise(0.25 + size * 0.9, 0.10 + size * 0.22, 2400 - size * 1600, 90);
      tone(160 - size * 80, 0.3 + size * 0.7, 'sine', 0.12 + size * 0.18, 38);
      if (size > 0.5) { noise(0.8, 0.14, 900, 60, 0.12); tone(90, 0.9, 'triangle', 0.16, 30, null, 0.1); }
    },
    pickup: function () {
      if (!ctx) return;
      [659.3, 830.6, 987.8].forEach(function (f, i) { tone(f, 0.14, 'triangle', 0.07, null, null, i * 0.05); });
    },
    chainUp: function (mult) { if (ctx) tone(520 + mult * 90, 0.16, 'triangle', 0.07, 780 + mult * 120); },
    graze: function () { if (ctx) tone(1560 + Math.random() * 300, 0.05, 'sine', 0.025, 2100); },
    roll: function () { if (ctx) { noise(0.22, 0.06, 1600, 500); tone(420, 0.2, 'sine', 0.04, 760); } },
    bomb: function () {
      if (!ctx) return;
      tone(1200, 0.5, 'sawtooth', 0.05, 90);
      noise(1.1, 0.3, 3200, 70, 0.08);
      tone(70, 1.1, 'sine', 0.3, 28, null, 0.08);
    },
    shieldBreak: function () { if (ctx) { tone(980, 0.3, 'triangle', 0.1, 240); noise(0.3, 0.08, 3000, 700); } },
    playerDown: function () {
      if (!ctx) return;
      noise(0.9, 0.26, 2000, 60);
      tone(220, 0.9, 'sawtooth', 0.1, 40);
    },
    alarm: function () {
      if (!ctx) return;
      for (var i = 0; i < 3; i++) {
        tone(392, 0.22, 'square', 0.06, null, null, i * 0.46);
        tone(587, 0.22, 'square', 0.06, null, null, i * 0.46 + 0.23);
      }
    },
    phase2: function () { if (ctx) { tone(196, 0.7, 'sawtooth', 0.09, 392); noise(0.6, 0.1, 1200, 300); } },
    ui: function () { if (ctx) tone(740, 0.07, 'triangle', 0.05, 990); },
    upgrade: function () {
      if (!ctx) return;
      [523.3, 659.3, 783.99, 1046.5].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.08, null, null, i * 0.08); });
    },
    victory: function () {
      if (!ctx) return;
      [523.3, 659.3, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach(function (f, i) {
        tone(f, 0.34, 'triangle', 0.09, null, null, i * 0.14);
      });
    },
    defeat: function () {
      if (!ctx) return;
      [392, 329.6, 261.6, 196].forEach(function (f, i) { tone(f, 0.45, 'triangle', 0.09, null, null, i * 0.24); });
    }
  };
})();
// Browsers refuse to start an AudioContext before a user gesture, so the
// context is created lazily on first unlock() (pointer/key handlers in
// main.js). Every public method above no-ops safely while ctx is null,
// which also keeps headless playtests silent and error-free.
