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
      tone(ARP[(step + 3) % ARP.length] * 2, beat * 0.5, 'sine', 0.008, null, musicGain, beat * 0.5);
      if (step % 2 === 0) tone(chord[0] * 2, beat * 0.8, 'sawtooth', 0.02, chord[0] * 1.9, musicGain);
      // kick on the beat, hat ticks between — the drive under the arp
      if (step % 4 === 0) tone(128, 0.16, 'sine', 0.16, 44, musicGain);
      if (step % 4 === 2) tone(96, 0.12, 'sine', 0.09, 40, musicGain);
      if (step % 2 === 1) {
        var hatSrc = ctx.createBufferSource(); hatSrc.buffer = noiseBuf; hatSrc.loop = true;
        var hatF = ctx.createBiquadFilter(); hatF.type = 'highpass'; hatF.frequency.value = 7200;
        var hatG = ctx.createGain();
        var ht = ctx.currentTime;
        hatG.gain.setValueAtTime(bossMode ? 0.035 : 0.022, ht);
        hatG.gain.exponentialRampToValueAtTime(0.0001, ht + 0.045);
        hatSrc.connect(hatF); hatF.connect(hatG); hatG.connect(musicGain);
        hatSrc.start(ht); hatSrc.stop(ht + 0.06);
      }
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
      var base = 920 + Math.random() * 160;
      tone(base, 0.07, 'square', 0.016, 300);
      tone(base * 2.02, 0.045, 'sine', 0.008, 640);
    },
    enemyHit: function () {
      if (!ctx) return;
      tone(340 + Math.random() * 110, 0.04, 'square', 0.011, 170);
      tone(1900 + Math.random() * 500, 0.03, 'sine', 0.006, 1200);
    },
    explode: function (size) { // size 0 small drone … 1 boss
      if (!ctx) return;
      // crack (bright transient) + body (filtered noise) + sub thump
      noise(0.09, 0.10 + size * 0.10, 5200, 1400);
      noise(0.28 + size * 0.95, 0.11 + size * 0.24, 2600 - size * 1700, 85);
      tone(175 - size * 85, 0.32 + size * 0.75, 'sine', 0.13 + size * 0.20, 36);
      tone(720 + Math.random() * 260, 0.16, 'triangle', 0.03 + size * 0.03, 190, null, 0.02);
      // debris crackle tail
      for (var i = 0; i < 3; i++)
        noise(0.05, 0.028, 3400 - i * 700, 900, 0.07 + i * 0.06 + Math.random() * 0.03);
      if (size > 0.5) {
        noise(0.9, 0.16, 950, 55, 0.13);
        tone(92, 0.95, 'triangle', 0.18, 29, null, 0.11);
        tone(54, 1.1, 'sine', 0.2, 26, null, 0.16);
      }
    },
    pickup: function () {
      if (!ctx) return;
      [659.3, 830.6, 987.8, 1318.5].forEach(function (f, i) {
        tone(f, 0.16, 'triangle', 0.07, null, null, i * 0.05);
        tone(f * 2, 0.1, 'sine', 0.02, null, null, i * 0.05);
      });
    },
    chainUp: function (mult) {
      if (!ctx) return;
      var root = 460 + mult * 82;
      [1, 1.25, 1.5, 2].forEach(function (m, i) {
        tone(root * m, 0.17, 'triangle', 0.065, null, null, i * 0.045);
      });
      noise(0.14, 0.03, 4200, 1600);
    },
    graze: function () {
      if (!ctx) return;
      var f = 1560 + Math.random() * 320;
      tone(f, 0.06, 'sine', 0.026, f * 1.45);
      tone(f * 1.5, 0.05, 'sine', 0.014, f * 2, null, 0.03);
    },
    roll: function () {
      if (!ctx) return;
      noise(0.26, 0.07, 700, 2600);
      noise(0.2, 0.045, 2600, 600, 0.08);
      tone(420, 0.22, 'sine', 0.04, 820);
    },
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
