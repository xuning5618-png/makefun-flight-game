// SKYLANCE — simulation engine. Owns all mutable game state and the rules:
// movement, auto-fire, enemy brains, boss patterns, collisions (player hit
// circle is far smaller than the sprite), chain scoring, graze, pickups,
// particles. Rendering and input live elsewhere; the engine only advances
// time in fixed steps and emits events the renderer/audio can react to.
'use strict';
var SKY = window.SKY || (window.SKY = {});

SKY.Engine = (function () {
  var W = SKY.W, H = SKY.H;
  var TAU = Math.PI * 2;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  function rand(a, b) { return a + Math.random() * (b - a); }

  // ------------------------------------------------------------ state
  var S = null;
  function freshRun(stage) {
    return {
      screen: 'title',           // title|select|help|playing|paused|upgrade|over|victory
      stage: stage || 0,
      time: 0, stageTime: 0, shake: 0, flash: 0, slowmo: 0,
      score: 0, best: loadBest(), kills: 0, grazes: 0, shotsFired: 0,
      chain: 0, chainTimer: 0, mult: 1,
      lives: 3, bombs: 3, weapon: 1, wingmen: 0,
      mods: { dmg: 1, rate: 1, speed: 1, magnet: 90, plating: false, nova: 0, chainDecay: 1, grazeMul: 1 },
      player: null, enemies: [], pBullets: [], eBullets: [], pickups: [],
      particles: [], floaters: [], waves: [], boss: null,
      waveIdx: 0, bossSpawned: false, banner: null, bannerT: 0,
      tutorial: 0, tutorialDone: loadFlag('skylance_tutorial_done'),
      upgradeChoices: [], pendingStage: 0, demo: false, seedFx: 0
    };
  }
  function loadBest() { try { return +localStorage.getItem('skylance_best') || 0; } catch (e) { return 0; } }
  function loadFlag(k) { try { return !!localStorage.getItem(k); } catch (e) { return false; } }
  function saveFlag(k) { try { localStorage.setItem(k, '1'); } catch (e) {} }
  function unlocked() { try { return clamp(+localStorage.getItem('skylance_unlocked') || 0, 0, 2); } catch (e) { return 0; } }
  function saveUnlocked(n) { try { localStorage.setItem('skylance_unlocked', String(Math.max(unlocked(), n))); } catch (e) {} }

  function newPlayer() {
    return {
      x: W / 2, y: H - 130, vx: 0, vy: 0, r: 7,          // r = true hit circle
      tilt: 0, fireT: 0, invuln: 1.2, shield: false,
      rollT: 0, rollCd: 0, rollDx: 0, rollDy: -1, dead: false, respawnT: 0,
      trailT: 0
    };
  }

  function startStage(stage, keepRun) {
    var keep = keepRun ? {
      score: S.score, lives: S.lives, bombs: S.bombs + S.mods.nova,
      weapon: S.weapon, wingmen: S.wingmen, mods: S.mods,
      kills: S.kills, grazes: S.grazes, mult: S.mult, chain: S.chain
    } : null;
    var best = S ? S.best : loadBest();
    S = freshRun(stage);
    S.best = best;
    if (keep) {
      S.score = keep.score; S.lives = keep.lives; S.bombs = keep.bombs;
      S.weapon = keep.weapon; S.wingmen = keep.wingmen; S.mods = keep.mods;
      S.kills = keep.kills; S.grazes = keep.grazes;
      S.mult = keep.mult; S.chain = keep.chain;
    }
    S.player = newPlayer();
    if (S.mods.plating) S.player.shield = true;
    S.screen = 'playing';
    S.banner = { big: SKY.STAGES[stage].name, small: SKY.STAGES[stage].title + ' — ' + SKY.STAGES[stage].sub };
    S.bannerT = 2.6;
    SKY.audio.setBossMode(false);
  }

  // ------------------------------------------------------------ spawning
  function spawnEnemy(type, x, y, phase) {
    var def = SKY.ENEMIES[type];
    var st = SKY.STAGES[S.stage];
    S.enemies.push({
      type: type, x: x, y: y, vx: 0, vy: def.speed, r: def.r,
      hp: Math.round(def.hp * st.hpMul), maxHp: Math.round(def.hp * st.hpMul),
      t: 0, phase: phase || 0, baseX: x, homeY: y, fireT: rand(0.8, 1.8),
      state: 'enter', stateT: 0, flash: 0, score: def.score, seed: Math.random() * TAU
    });
  }

  function spawnWave(w) {
    var type = w[1], n = w[2], form = w[3], i, x;
    var margin = 150, span = W - margin * 2;
    for (i = 0; i < n; i++) {
      var f = n === 1 ? 0.5 : i / (n - 1);
      if (form === 'line') { x = margin + span * f; spawnEnemy(type, x, -50 - (i % 2) * 46, i * 0.7); }
      else if (form === 'vee') { x = W / 2 + (i - (n - 1) / 2) * 92; spawnEnemy(type, x, -50 - Math.abs(i - (n - 1) / 2) * 52, i * 0.6); }
      else if (form === 'arc') { x = margin + span * f; spawnEnemy(type, x, -50 - Math.sin(f * Math.PI) * 90, i * 0.55); }
      else if (form === 'sides') { x = i % 2 ? W - 110 - (i >> 1) * 40 : 110 + (i >> 1) * 40; spawnEnemy(type, x, -50 - (i >> 1) * 70, i * 0.8); }
      else if (form === 'pair') { x = W / 2 + (i - (n - 1) / 2) * 340; spawnEnemy(type, x, -70, i); }
      else { x = W / 2 + rand(-160, 160); spawnEnemy(type, x, -70 - i * 60, i); } // column
    }
  }

  function spawnBoss() {
    var def = SKY.BOSSES[SKY.STAGES[S.stage].boss];
    S.boss = {
      def: def, x: W / 2, y: -140, tx: W / 2, ty: 168, r: def.r,
      hp: def.hp, maxHp: def.hp, t: 0, phase: 1, entered: false,
      fireT: 1.2, spiralA: 0, flash: 0, moveT: 0, warnT: 2.2
    };
    S.banner = { big: '⚠ ' + def.name, small: def.title };
    S.bannerT = 2.8;
    SKY.audio.alarm();
    SKY.audio.setBossMode(true);
  }

  function spawnPickup(x, y, kind) {
    if (!kind) {
      var roll = Math.random();
      kind = roll < 0.42 ? 'power' : roll < 0.62 ? 'shield' : roll < 0.8 ? 'wing' : roll < 0.96 ? 'bomb' : 'life';
      if (kind === 'power' && S.weapon >= 5) kind = 'bomb';
      if (kind === 'wing' && S.wingmen >= 2) kind = 'shield';
    }
    S.pickups.push({ kind: kind, x: x, y: y, vx: rand(-30, 30), vy: 66, t: 0, r: 17 });
  }

  // ------------------------------------------------------------ fx helpers
  function burst(x, y, color, n, speed, life, size) {
    for (var i = 0; i < n; i++) {
      if (S.particles.length > 900) return;
      var a = Math.random() * TAU, sp = rand(0.25, 1) * speed;
      S.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
        life: rand(0.4, 1) * life, maxLife: life, size: rand(0.5, 1.4) * size,
        color: color, drag: 2.2, grav: 130, kind: 'spark'
      });
    }
  }
  function shockwave(x, y, color, maxR) {
    S.particles.push({ x: x, y: y, vx: 0, vy: 0, life: 0.45, maxLife: 0.45, size: 6, color: color, kind: 'ring', maxR: maxR });
  }
  // Layered explosion kit: white-hot flash core, tumbling hull debris,
  // drifting smoke and fast spark streaks on top of the plain burst.
  function flashAt(x, y, color, size) {
    S.particles.push({ x: x, y: y, vx: 0, vy: 0, life: 0.22, maxLife: 0.22, size: size, color: color, kind: 'flash', drag: 0, grav: 0 });
  }
  function debrisBurst(x, y, color, n) {
    for (var i = 0; i < n; i++) {
      if (S.particles.length > 950) return;
      var a = Math.random() * TAU, sp = rand(70, 330);
      S.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 70,
        life: rand(0.5, 1.05), maxLife: 1.05, size: rand(3.5, 8.5),
        color: Math.random() < 0.4 ? '#ffd9a0' : color,
        drag: 1.5, grav: 340, kind: 'debris',
        rot: Math.random() * TAU, vr: rand(-13, 13)
      });
    }
  }
  function smokePuff(x, y, n, size) {
    for (var i = 0; i < n; i++) {
      if (S.particles.length > 950) return;
      S.particles.push({
        x: x + rand(-16, 16), y: y + rand(-12, 12),
        vx: rand(-46, 46), vy: rand(-70, -18),
        life: rand(0.7, 1.4), maxLife: 1.4, size: rand(0.7, 1.3) * (size || 20),
        color: '#2c3350', drag: 1.1, grav: -36, kind: 'smoke'
      });
    }
  }
  function streakBurst(x, y, color, n, speed) {
    for (var i = 0; i < n; i++) {
      if (S.particles.length > 950) return;
      var a = Math.random() * TAU, sp = rand(0.55, 1.15) * speed;
      S.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.16, 0.34), maxLife: 0.34, size: rand(1.8, 3.2),
        color: color, drag: 2.6, grav: 0, kind: 'streak'
      });
    }
  }
  function explodeFx(x, y, color, big) {
    flashAt(x, y, 'rgba(255,190,110,0.85)', big ? 118 : 66);
    burst(x, y, color, big ? 52 : 28, big ? 380 : 285, 0.85, big ? 4.8 : 3.6);
    burst(x, y, '#ffffff', big ? 20 : 11, 220, 0.42, 2.6);
    burst(x, y, '#ffb84d', big ? 26 : 15, big ? 300 : 215, 0.6, 3.8);
    streakBurst(x, y, '#ffe9a8', big ? 22 : 13, big ? 560 : 430);
    debrisBurst(x, y, color, big ? 16 : 9);
    smokePuff(x, y, big ? 8 : 5, big ? 27 : 19);
    shockwave(x, y, color, big ? 150 : 82);
    shockwave(x, y, '#ffffff', big ? 96 : 52);
  }
  function floater(x, y, text, color, big) {
    S.floaters.push({ x: x, y: y, text: text, color: color || '#fff', t: 0, life: big ? 1.5 : 0.95, big: !!big });
    if (S.floaters.length > 40) S.floaters.shift();
  }
  function addScore(base, x, y) {
    var pts = Math.round(base * S.mult);
    S.score += pts;
    if (x !== undefined) floater(x, y, '+' + pts, S.mult >= 4 ? '#ffd94d' : '#eaf4ff');
    return pts;
  }
  function bumpChain() {
    S.chain++;
    S.chainTimer = 3.2;
    var m = S.chain >= 40 ? 8 : S.chain >= 28 ? 6 : S.chain >= 18 ? 5 : S.chain >= 11 ? 4 : S.chain >= 6 ? 3 : S.chain >= 3 ? 2 : 1;
    if (m > S.mult) {
      S.mult = m;
      floater(S.player.x, S.player.y - 56, 'CHAIN ×' + m, '#ffd94d', true);
      SKY.audio.chainUp(m);
    }
  }
  // ------------------------------------------------------------ combat
  function firePlayer(dt) {
    var p = S.player;
    p.fireT -= dt;
    var w = SKY.WEAPONS[S.weapon];
    var interval = 1 / (w.rate * S.mods.rate);
    while (p.fireT <= 0) {
      p.fireT += interval;
      var i, s;
      for (i = 0; i < w.shots.length; i++) {
        s = w.shots[i];
        S.pBullets.push({
          x: p.x + s[0], y: p.y - 22, vx: Math.sin(s[1]) * 920, vy: -Math.cos(s[1]) * 920,
          r: s[2] > 1 ? 7 : 5, dmg: s[2] * S.mods.dmg, lance: s[2] > 1
        });
        S.shotsFired++;
      }
      for (i = 0; i < S.wingmen; i++) { // wingmen mirror a single bolt each
        var wx = p.x + (i === 0 ? -58 : 58);
        S.pBullets.push({ x: wx, y: p.y + 6, vx: 0, vy: -920, r: 5, dmg: S.mods.dmg, lance: false });
      }
      SKY.audio.shoot();
      flashAt(p.x, p.y - 34, 'rgba(160,235,255,0.8)', 26);
      streakBurst(p.x, p.y - 34, '#bfe9ff', 2, 190);
    }
  }

  function enemyShoot(e, angle, speed, r) {
    var st = SKY.STAGES[S.stage];
    S.eBullets.push({
      x: e.x, y: e.y + e.r * 0.5,
      vx: Math.cos(angle) * speed * st.bulletMul,
      vy: Math.sin(angle) * speed * st.bulletMul,
      r: r || 6, grazed: false, t: 0
    });
  }
  function aimedAngle(e) { return Math.atan2(S.player.y - e.y, S.player.x - e.x); }

  function damageEnemy(e, dmg, hx, hy) {
    e.hp -= dmg; e.flash = 0.07;
    SKY.audio.enemyHit();
    streakBurst(hx, hy, '#ffe9a8', 3, 280);
    burst(hx, hy, '#ffffff', 2, 150, 0.18, 2.4);
    if (e.hp > 0 && e.hp < e.maxHp * 0.35 && Math.random() < 0.4)
      smokePuff(e.x, e.y - 8, 1, 13); // wounded craft trail smoke
    if (e.hp > 0) return false;
    killEnemy(e);
    return true;
  }

  var CHAIN_CALLS = { 3: 'CHAIN ×2!', 6: 'ON FIRE ×3!', 11: 'RAMPAGE ×4!', 18: 'UNSTOPPABLE ×5!', 28: 'SKY REAPER ×6!', 40: 'AURORA LEGEND ×8!' };
  function killEnemy(e) {
    e.dead = true;
    S.kills++;
    bumpChain();
    var def = SKY.ENEMIES[e.type];
    var big = e.type === 'bulwark' || e.type === 'ace';
    addScore(e.score, e.x, e.y - 14);
    if (S.kills === 1) floater(e.x, e.y - 58, 'FIRST BLOOD!', '#ffd94d', true);
    else if (big) floater(e.x, e.y - 62, e.type === 'ace' ? 'ACE DOWN!' : 'BULWARK BROKEN!', '#ff7ad9', true);
    else if (CHAIN_CALLS[S.chain]) floater(S.player.x, S.player.y - 92, CHAIN_CALLS[S.chain], '#ffd94d', true);
    explodeFx(e.x, e.y, def.color, big);
    S.shake = Math.min(11, S.shake + (big ? 6 : 2.4));
    if (big) S.slowmo = Math.max(S.slowmo, 0.07); // hit-stop sells the kill
    SKY.audio.explode(big ? 0.6 : 0.22);
    if (Math.random() < def.drop) spawnPickup(e.x, e.y);
    if (e.type === 'ember') { // kamikaze also bursts into a small ring
      for (var i = 0; i < 6; i++) enemyShoot(e, (i / 6) * TAU + e.seed, 128, 5);
    }
  }

  function hurtPlayer() {
    var p = S.player;
    if (S.demo) return; // showcase scenes never die on camera
    if (p.invuln > 0 || p.rollT > 0 || p.dead || S.screen !== 'playing') return;
    if (p.shield) {
      p.shield = false; p.invuln = 1.4;
      shockwave(p.x, p.y, '#4dd8ff', 110);
      floater(p.x, p.y - 44, 'SHIELD DOWN', '#4dd8ff', true);
      SKY.audio.shieldBreak();
      S.shake = Math.min(10, S.shake + 5);
      return;
    }
    p.dead = true; p.respawnT = 1.15;
    S.lives--;
    S.chain = 0; S.mult = 1; S.chainTimer = 0;
    S.weapon = Math.max(1, S.weapon - 1);
    explodeFx(p.x, p.y, '#4dd8ff', true);
    burst(p.x, p.y, '#ffd94d', 30, 320, 0.8, 3.6);
    shockwave(p.x, p.y, '#ffd94d', 210);
    S.shake = 14; S.flash = 0.38; S.slowmo = Math.max(S.slowmo, 0.16);
    SKY.audio.playerDown();
    S.eBullets.length = 0; // mercy clear so respawn is fair
    if (S.lives < 0) {
      S.screen = 'over';
      saveBest();
      SKY.audio.defeat();
      SKY.audio.setBossMode(false);
    } else {
      floater(W / 2, H / 2 - 40, S.lives === 0 ? 'LAST SHIP' : 'SHIP LOST', '#ff6e7a', true);
    }
  }
  function saveBest() {
    if (S.score > S.best) {
      S.best = S.score;
      try { localStorage.setItem('skylance_best', String(S.best)); } catch (e) {}
    }
  }

  function useBomb() {
    var p = S.player;
    if (S.screen !== 'playing' || p.dead || S.bombs <= 0) return;
    S.bombs--;
    S.flash = 0.55; S.shake = 17; S.slowmo = Math.max(S.slowmo, 0.12);
    flashAt(p.x, p.y, 'rgba(255,170,240,0.9)', 320);
    shockwave(p.x, p.y, '#ff7ad9', 980);
    shockwave(p.x, p.y, '#ffffff', 680);
    shockwave(p.x, p.y, '#ffd94d', 440);
    burst(p.x, p.y, '#ffb3ec', 100, 660, 1.05, 4.2);
    streakBurst(p.x, p.y, '#ffffff', 36, 780);
    debrisBurst(p.x, p.y, '#ff7ad9', 14);
    floater(p.x, p.y - 84, '✸ NOVA BOMB ✸', '#ff7ad9', true);
    SKY.audio.bomb();
    var i;
    for (i = 0; i < S.eBullets.length; i++)
      burst(S.eBullets[i].x, S.eBullets[i].y, '#ffd94d', 2, 120, 0.35, 2.4);
    addScore(S.eBullets.length * 10);
    S.eBullets.length = 0;
    for (i = S.enemies.length - 1; i >= 0; i--) damageEnemy(S.enemies[i], 30, S.enemies[i].x, S.enemies[i].y);
    if (S.boss && S.boss.entered) damageBoss(90);
    p.invuln = Math.max(p.invuln, 1.0);
  }

  function doRoll() {
    var p = S.player;
    if (S.screen !== 'playing' || p.dead || p.rollCd > 0) return;
    var dx = p.vx, dy = p.vy;
    var len = Math.hypot(dx, dy);
    if (len < 12) { dx = p.tilt >= 0 ? 1 : -1; dy = -0.25; len = Math.hypot(dx, dy); }
    p.rollDx = dx / len; p.rollDy = dy / len;
    p.rollT = 0.34; p.rollCd = 0.85;
    p.invuln = Math.max(p.invuln, 0.42);
    SKY.audio.roll();
    if (S.tutorial === 1) advanceTutorial();
  }

  function advanceTutorial() {
    S.tutorial++;
    if (S.player && !S.player.dead) {
      floater(S.player.x, S.player.y - 78, S.tutorial >= 3 ? '★ READY, PILOT! ★' : '✓ NICE!', '#8aff6e', true);
      burst(S.player.x, S.player.y - 30, '#8aff6e', 16, 220, 0.5, 3);
      shockwave(S.player.x, S.player.y, '#8aff6e', 78);
    }
    SKY.audio.pickup();
    if (S.tutorial >= 3) { S.tutorialDone = true; saveFlag('skylance_tutorial_done'); }
  }

  // ------------------------------------------------------------ boss
  function damageBoss(dmg) {
    var b = S.boss;
    if (!b || b.hp <= 0) return;
    b.hp -= dmg; b.flash = 0.06;
    if (S.demo) b.hp = Math.max(b.hp, b.maxHp * 0.3); // showcase boss stays in phase 2
    if (b.phase === 1 && b.hp <= b.maxHp / 2) {
      b.phase = 2; b.fireT = 0.7;
      S.banner = { big: b.def.name + ' — PHASE 2', small: 'It is changing its attack pattern!' };
      S.bannerT = 2.0;
      S.shake = 11; S.flash = 0.3;
      shockwave(b.x, b.y, b.def.accent, 340);
      burst(b.x, b.y, b.def.color, 70, 420, 1.0, 4.4);
      S.eBullets.length = 0;
      SKY.audio.phase2();
    }
    if (b.hp <= 0) bossDown();
  }

  function bossDown() {
    var b = S.boss;
    addScore(b.def.score, b.x, b.y);
    S.kills++;
    for (var i = 0; i < 6; i++)
      explodeFx(b.x + rand(-90, 90), b.y + rand(-56, 56), i % 2 ? b.def.color : '#ffb84d', true);
    flashAt(b.x, b.y, 'rgba(255,240,210,0.95)', 420);
    shockwave(b.x, b.y, '#ffffff', 620);
    shockwave(b.x, b.y, b.def.accent, 900);
    shockwave(b.x, b.y, '#ffd94d', 380);
    S.shake = 18; S.flash = 0.7; S.slowmo = 0.55;
    SKY.audio.explode(1);
    SKY.audio.setBossMode(false);
    S.eBullets.length = 0;
    S.enemies.forEach(function (e) { e.dead = true; burst(e.x, e.y, '#ffd9a0', 18, 260, 0.7, 3.4); });
    spawnPickup(b.x - 60, b.y, 'power');
    spawnPickup(b.x + 60, b.y, 'bomb');
    saveUnlocked(Math.min(2, S.stage + 1));
    S.boss = null;
    S.banner = { big: 'STAGE CLEAR', small: SKY.STAGES[S.stage].title + ' secured' };
    S.bannerT = 2.6;
    if (S.stage >= 2) {
      S.screen = 'victory';
      saveBest();
      SKY.audio.victory();
    } else {
      S.pendingStage = S.stage + 1;
      S.upgradeChoices = draftUpgrades();
      S.screen = 'upgrade';
      SKY.audio.upgrade();
    }
  }

  function draftUpgrades() {
    var pool = SKY.UPGRADES.slice(), out = [];
    while (out.length < 3 && pool.length) {
      var i = Math.floor(Math.random() * pool.length);
      out.push(pool.splice(i, 1)[0]);
    }
    return out;
  }
  function applyUpgrade(u) {
    var m = S.mods;
    if (u.apply === 'dmg') m.dmg *= 1.25;
    else if (u.apply === 'rate') m.rate *= 1.18;
    else if (u.apply === 'speed') m.speed *= 1.14;
    else if (u.apply === 'magnet') m.magnet += 130;
    else if (u.apply === 'plating') m.plating = true;
    else if (u.apply === 'nova') { m.nova += 1; S.bombs += 2; }
    else if (u.apply === 'life') S.lives += 1;
    else if (u.apply === 'chain') m.chainDecay *= 0.6;
    else if (u.apply === 'graze') m.grazeMul *= 3;
  }
  // ------------------------------------------------------------ update
  function updatePlayer(dt, input) {
    var p = S.player;
    if (p.dead) {
      p.respawnT -= dt;
      if (p.respawnT <= 0 && S.lives >= 0) {
        var keepShield = false;
        S.player = newPlayer();
        S.player.shield = keepShield || S.mods.plating;
        floater(S.player.x, S.player.y - 54, 'REDEPLOYED', '#8aff6e');
      }
      return;
    }
    p.invuln = Math.max(0, p.invuln - dt);
    p.rollCd = Math.max(0, p.rollCd - dt);
    var speed = 430 * S.mods.speed;
    if (p.rollT > 0) {
      p.rollT -= dt;
      p.vx = p.rollDx * 980; p.vy = p.rollDy * 980;
      burst(p.x, p.y, '#9fe8ff', 3, 90, 0.3, 3);
    } else if (input.drag) {
      var dx = input.drag.x - p.x, dy = input.drag.y - p.y;
      var k = 1 - Math.pow(0.0001, dt); // critically-damped chase
      p.vx = dx * k / Math.max(dt, 0.001) * 0.92;
      p.vy = dy * k / Math.max(dt, 0.001) * 0.92;
      p.x += dx * k; p.y += dy * k;
      if (Math.hypot(dx, dy) > 26 && S.tutorial === 0) advanceTutorial();
    } else {
      p.vx = input.dx * speed; p.vy = input.dy * speed;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if ((input.dx || input.dy) && S.tutorial === 0) advanceTutorial();
    }
    if (p.rollT > 0) { p.x += p.vx * dt; p.y += p.vy * dt; }
    p.x = clamp(p.x, 44, W - 44);
    p.y = clamp(p.y, 150, H - 52);
    var targetTilt = clamp(p.vx / 620, -0.62, 0.62);
    p.tilt += (targetTilt - p.tilt) * Math.min(1, dt * 10);
    // twin engine trails + wingtip vapour ribbons
    p.trailT -= dt;
    if (p.trailT <= 0) {
      p.trailT = 0.014;
      [-6, 6].forEach(function (ex) {
        S.particles.push({
          x: p.x + ex + rand(-2, 2), y: p.y + 30, vx: rand(-14, 14) - p.vx * 0.08, vy: rand(220, 320),
          life: 0.34, maxLife: 0.34, size: rand(3, 5.4),
          color: Math.random() < 0.55 ? '#ffb84d' : '#4dd8ff', kind: 'flame', drag: 0, grav: 0
        });
      });
      if (Math.abs(p.vx) > 240) {
        var tipX = p.x + (p.vx > 0 ? -46 : 46);
        S.particles.push({
          x: tipX, y: p.y + 24, vx: -p.vx * 0.22, vy: 150,
          life: 0.4, maxLife: 0.4, size: 3.2,
          color: 'rgba(220,242,255,0.8)', kind: 'flame', drag: 0, grav: 0
        });
      }
    }
    firePlayer(dt);
    if (S.tutorial === 2 && S.stageTime > 14) advanceTutorial();
  }

  function updateEnemy(e, dt) {
    var p = S.player, def = SKY.ENEMIES[e.type];
    e.t += dt; e.flash = Math.max(0, e.flash - dt);
    if (e.type === 'weaver') {
      e.y += def.speed * dt;
      e.x = e.baseX + Math.sin(e.t * 2.1 + e.phase) * 74;
      e.fireT -= dt;
      if (e.fireT <= 0 && e.y > 30 && e.y < H * 0.62) {
        e.fireT = def.fireEvery * rand(0.85, 1.2);
        enemyShoot(e, aimedAngle(e), 215);
      }
    } else if (e.type === 'lancer') {
      e.stateT += dt;
      if (e.state === 'enter') {
        e.y += 150 * dt;
        if (e.y > 150 + (e.phase % 3) * 56) { e.state = 'aim'; e.stateT = 0; }
      } else if (e.state === 'aim') {
        e.x += Math.sin(e.t * 3 + e.phase) * 26 * dt;
        if (e.stateT > 0.85) {
          e.state = 'dive'; e.stateT = 0;
          var a = aimedAngle(e);
          e.vx = Math.cos(a) * 468; e.vy = Math.sin(a) * 468;
          burst(e.x, e.y, '#ffb84d', 8, 130, 0.3, 2.6);
        }
      } else {
        e.x += e.vx * dt; e.y += e.vy * dt;
        if (Math.random() < 0.6)
          S.particles.push({ x: e.x, y: e.y, vx: 0, vy: 40, life: 0.26, maxLife: 0.26, size: 3, color: '#ffb84d', kind: 'flame', drag: 0, grav: 0 });
      }
    } else if (e.type === 'bulwark') {
      var homeB = clamp(e.homeY, 168, 320);
      if (e.y < homeB) e.y += def.speed * 2.1 * dt;
      else {
        e.x = e.baseX + Math.sin(e.t * 0.55 + e.phase) * 130;
        e.y = homeB + Math.sin(e.t * 0.9) * 18;
      }
      e.fireT -= dt;
      if (e.fireT <= 0 && e.y > 60) {
        e.fireT = def.fireEvery;
        var n = 10 + S.stage * 2, off = e.seed + e.t;
        for (var i = 0; i < n; i++) enemyShoot(e, off + (i / n) * TAU, 142, 6);
      }
    } else if (e.type === 'ember') {
      var ang = Math.atan2(p.y - e.y, p.x - e.x);
      var cur = Math.atan2(e.vy, e.vx);
      var turn = clamp(((ang - cur + Math.PI * 3) % TAU) - Math.PI, -2.4 * dt, 2.4 * dt);
      var sp = Math.min(268, Math.hypot(e.vx, e.vy) + 130 * dt);
      if (e.t < 0.05) { e.vx = 0; e.vy = def.speed; }
      else { e.vx = Math.cos(cur + turn) * sp; e.vy = Math.sin(cur + turn) * sp; }
      e.x += e.vx * dt; e.y += e.vy * dt;
      e.pulse = 0.5 + 0.5 * Math.sin(e.t * 14);
      if (!p.dead && dist2(e.x, e.y, p.x, p.y) < 52 * 52) { killEnemy(e); hurtPlayer(); }
    } else if (e.type === 'ace') {
      e.stateT += dt;
      var homeA = clamp(e.homeY, 190, 330);
      if (e.y < homeA) e.y += 170 * dt;
      else {
        e.x += Math.sin(e.t * 1.15 + e.phase) * 300 * dt;
        e.y = homeA + Math.sin(e.t * 1.7) * 44;
        if (e.stateT > 9) e.y += 190 * dt; // eventually breaks off downward
      }
      e.fireT -= dt;
      if (e.fireT <= 0 && e.y > 50) {
        e.fireT = def.fireEvery;
        var base = aimedAngle(e);
        [-0.24, 0, 0.24].forEach(function (o) { enemyShoot(e, base + o, 262); });
      }
    }
    e.x = clamp(e.x, 26, W - 26);
    if (e.y > H + 90 || e.x < -90 || e.x > W + 90) e.dead = true, e.escaped = true;
  }

  function updateBoss(dt) {
    var b = S.boss, p = S.player;
    b.t += dt; b.flash = Math.max(0, b.flash - dt);
    if (!b.entered) {
      b.y += (b.ty - b.y) * Math.min(1, dt * 1.1);
      if (Math.abs(b.y - b.ty) < 6) { b.entered = true; b.fireT = 0.6; }
      return;
    }
    b.moveT += dt;
    var sway = b.phase === 2 ? 330 : 250;
    b.x = W / 2 + Math.sin(b.moveT * (b.phase === 2 ? 0.62 : 0.45)) * sway;
    b.y = b.ty + Math.sin(b.moveT * 1.3) * 26;
    b.fireT -= dt;
    var pattern = b.phase === 1 ? b.def.phase1 : b.def.phase2;
    var i, a;
    if (pattern === 'fan' && b.fireT <= 0) {
      b.fireT = 1.05;
      var base = aimedAngle(b);
      for (i = -3; i <= 3; i++) enemyShoot(b, base + i * 0.16, 238);
    } else if (pattern === 'fanSpiral' && b.fireT <= 0) {
      b.fireT = 0.34;
      b.spiralA += 0.42;
      for (i = 0; i < 3; i++) enemyShoot(b, b.spiralA + i * TAU / 3, 196);
      if (Math.floor(b.t * 3) % 4 === 0) {
        var bb = aimedAngle(b);
        for (i = -2; i <= 2; i++) enemyShoot(b, bb + i * 0.2, 286);
      }
    } else if (pattern === 'spiral' && b.fireT <= 0) {
      b.fireT = 0.16;
      b.spiralA += 0.30;
      enemyShoot(b, b.spiralA, 205); enemyShoot(b, b.spiralA + Math.PI, 205);
    } else if (pattern === 'spiralRain' && b.fireT <= 0) {
      b.fireT = 0.13;
      b.spiralA += 0.36;
      enemyShoot(b, b.spiralA, 218); enemyShoot(b, b.spiralA + TAU / 3, 218); enemyShoot(b, b.spiralA + 2 * TAU / 3, 218);
      if (Math.random() < 0.16) spawnEnemy('ember', b.x + rand(-180, 180), b.y + 40, Math.random() * 4);
    } else if (pattern === 'rings' && b.fireT <= 0) {
      b.fireT = 1.35;
      var off = b.t * 0.7;
      for (i = 0; i < 22; i++) enemyShoot(b, off + i / 22 * TAU, 168, 6);
      enemyShoot(b, aimedAngle(b), 320, 7);
    } else if (pattern === 'ringsCross' && b.fireT <= 0) {
      b.fireT = 0.95;
      var o1 = b.t * 0.9, o2 = -b.t * 0.7;
      for (i = 0; i < 18; i++) enemyShoot(b, o1 + i / 18 * TAU, 178, 6);
      for (i = 0; i < 14; i++) enemyShoot(b, o2 + i / 14 * TAU, 232, 6);
      var ba = aimedAngle(b);
      [-0.14, 0, 0.14].forEach(function (o) { enemyShoot(b, ba + o, 330, 7); });
      if (Math.random() < 0.3) spawnEnemy('weaver', b.x + rand(-320, 320), -40, Math.random() * 4);
    }
    // boss body contact
    if (!p.dead && dist2(b.x, b.y, p.x, p.y) < Math.pow(b.r * 0.72 + p.r, 2)) hurtPlayer();
  }

  function update(dt, input) {
    S.time += dt;
    S.shake = Math.max(0, S.shake - dt * 34);
    S.flash = Math.max(0, S.flash - dt * 1.8);
    if (S.bannerT > 0) S.bannerT -= dt;
    // particles & floaters always animate (menus stay alive)
    var i, pt;
    for (i = S.particles.length - 1; i >= 0; i--) {
      pt = S.particles[i]; pt.life -= dt;
      if (pt.life <= 0) { S.particles.splice(i, 1); continue; }
      if (pt.kind === 'ring') continue;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      if (pt.drag) { var d = Math.max(0, 1 - pt.drag * dt); pt.vx *= d; pt.vy *= d; }
      if (pt.grav) pt.vy += pt.grav * dt;
    }
    for (i = S.floaters.length - 1; i >= 0; i--) {
      var f = S.floaters[i]; f.t += dt; f.y -= 44 * dt;
      if (f.t > f.life) S.floaters.splice(i, 1);
    }
    if (S.screen !== 'playing') return;

    var scale = S.slowmo > 0 ? 0.35 : 1;
    if (S.slowmo > 0) S.slowmo -= dt;
    dt *= scale;
    S.stageTime += dt;

    // wave script + boss arrival
    var waves = SKY.WAVES[S.stage];
    while (S.waveIdx < waves.length && waves[S.waveIdx][0] <= S.stageTime) {
      spawnWave(waves[S.waveIdx]); S.waveIdx++;
    }
    if (!S.bossSpawned && S.stageTime >= SKY.BOSS_AT[S.stage]) {
      S.bossSpawned = true; spawnBoss();
    }

    // chain decay
    if (S.chain > 0) {
      S.chainTimer -= dt * S.mods.chainDecay;
      if (S.chainTimer <= 0) { S.chain = 0; S.mult = 1; }
    }

    updatePlayer(dt, input);
    var p = S.player;

    for (i = S.enemies.length - 1; i >= 0; i--) {
      updateEnemy(S.enemies[i], dt);
      if (S.enemies[i].dead) S.enemies.splice(i, 1);
    }
    if (S.boss) updateBoss(dt);

    // player bullets vs enemies / boss
    for (i = S.pBullets.length - 1; i >= 0; i--) {
      var b = S.pBullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y < -40 || b.x < -40 || b.x > W + 40) { S.pBullets.splice(i, 1); continue; }
      var hit = false;
      for (var j = 0; j < S.enemies.length; j++) {
        var e = S.enemies[j];
        if (e.dead) continue;
        var rr2 = e.r + b.r;
        if (dist2(b.x, b.y, e.x, e.y) < rr2 * rr2) {
          damageEnemy(e, b.dmg, b.x, b.y);
          hit = !b.lance;
          break;
        }
      }
      if (!hit && S.boss && S.boss.entered) {
        var br = S.boss.r * 0.92 + b.r;
        if (dist2(b.x, b.y, S.boss.x, S.boss.y) < br * br) {
          damageBoss(b.dmg);
          burst(b.x, b.y, '#ffe9a8', 2, 150, 0.2, 2.6);
          hit = !b.lance;
        }
      }
      if (hit) S.pBullets.splice(i, 1);
    }
    S.enemies = S.enemies.filter(function (e) { return !e.dead; });

    // enemy bullets vs player (+ graze)
    for (i = S.eBullets.length - 1; i >= 0; i--) {
      if (i >= S.eBullets.length) continue; // hurtPlayer() may mercy-clear mid-loop
      var eb = S.eBullets[i];
      eb.t += dt; eb.x += eb.vx * dt; eb.y += eb.vy * dt;
      if (eb.y > H + 40 || eb.y < -60 || eb.x < -60 || eb.x > W + 60) { S.eBullets.splice(i, 1); continue; }
      if (p.dead) continue;
      var d2 = dist2(eb.x, eb.y, p.x, p.y);
      var hitR = eb.r + p.r;
      if (d2 < hitR * hitR) {
        S.eBullets.splice(i, 1);
        hurtPlayer();
        continue;
      }
      if (!eb.grazed && d2 < 46 * 46 && p.invuln <= 0) {
        eb.grazed = true; S.grazes++;
        addScore(25 * S.mods.grazeMul);
        if (!S.grazeFloaterT || S.time - S.grazeFloaterT > 0.45) {
          S.grazeFloaterT = S.time;
          floater(p.x + rand(-30, 30), p.y - 46, 'GRAZE +' + Math.round(25 * S.mods.grazeMul * S.mult), '#9fe8ff');
        }
        streakBurst(p.x, p.y, '#9fe8ff', 5, 210);
        SKY.audio.graze();
      }
    }
    // enemy body contact
    if (!p.dead) {
      for (i = 0; i < S.enemies.length; i++) {
        var en = S.enemies[i];
        var cr = en.r * 0.8 + p.r;
        if (dist2(en.x, en.y, p.x, p.y) < cr * cr) {
          damageEnemy(en, 6, en.x, en.y);
          hurtPlayer();
          break;
        }
      }
    }

    // pickups: drift down, magnet toward player, collect
    for (i = S.pickups.length - 1; i >= 0; i--) {
      var pk = S.pickups[i];
      pk.t += dt;
      var pd = Math.hypot(p.x - pk.x, p.y - pk.y);
      if (!p.dead && !S.demo && pd < S.mods.magnet) {
        pk.vx += (p.x - pk.x) / Math.max(pd, 1) * 1500 * dt;
        pk.vy += (p.y - pk.y) / Math.max(pd, 1) * 1500 * dt;
      } else {
        pk.vy = Math.min(pk.vy + 60 * dt, 120);
        pk.vx *= Math.max(0, 1 - 1.6 * dt);
      }
      pk.x += pk.vx * dt; pk.y += pk.vy * dt;
      if (pk.y > H + 40) { S.pickups.splice(i, 1); continue; }
      if (!p.dead && !S.demo && pd < 40) {
        collectPickup(pk);
        S.pickups.splice(i, 1);
      }
    }
  }

  function collectPickup(pk) {
    var def = SKY.PICKUPS[pk.kind];
    floater(pk.x, pk.y - 30, def.label, def.color, true);
    flashAt(pk.x, pk.y, 'rgba(255,255,255,0.75)', 62);
    burst(pk.x, pk.y, def.color, 26, 260, 0.55, 3.4);
    streakBurst(pk.x, pk.y, def.color, 10, 340);
    shockwave(pk.x, pk.y, def.color, 86);
    shockwave(pk.x, pk.y, '#ffffff', 52);
    SKY.audio.pickup();
    if (pk.kind === 'power') {
      if (S.weapon < 5) S.weapon++;
      else addScore(1000, pk.x, pk.y);
    } else if (pk.kind === 'shield') S.player.shield = true;
    else if (pk.kind === 'wing') S.wingmen = Math.min(2, S.wingmen + 1);
    else if (pk.kind === 'bomb') S.bombs = Math.min(9, S.bombs + 1);
    else if (pk.kind === 'life') S.lives = Math.min(6, S.lives + 1);
    addScore(50);
  }
  // ------------------------------------------------------------ actions
  function action(id) {
    if (id === 'start') startStage(0, false);
    else if (id === 'select') S.screen = 'select';
    else if (id === 'help') S.screen = 'help';
    else if (id === 'title') { var b = S.best; S = freshRun(0); S.best = b; S.player = newPlayer(); seedTitleFx(); }
    else if (id.indexOf('stage') === 0) {
      var n = Number(id.slice(5));
      if (n <= unlocked()) startStage(n, false);
    }
    else if (id === 'pause') { if (S.screen === 'playing') S.screen = 'paused'; }
    else if (id === 'resume') { if (S.screen === 'paused') S.screen = 'playing'; }
    else if (id === 'roll') doRoll();
    else if (id === 'bomb') { useBomb(); if (S.tutorial === 2) advanceTutorial(); }
    else if (id.indexOf('upgrade') === 0) {
      var u = S.upgradeChoices[Number(id.slice(7))];
      if (u && S.screen === 'upgrade') { applyUpgrade(u); startStage(S.pendingStage, true); }
    }
  }

  // ------------------------------------------------------------ showcase
  // Rich deterministic scenes for screenshots / ?scene=showcase deep links.
  // Builds a real mid-battle state and keeps simulating under a gentle
  // autopilot so captures look alive rather than staged.
  function showcase(kind) {
    if (kind === 'title') { action('title'); return; }
    if (kind === 'victory') {
      startStage(2, false);
      S.score = 128450; S.kills = 214; S.grazes = 96; S.lives = 2; S.weapon = 5;
      S.screen = 'victory'; saveBest(); seedCelebration();
      return;
    }
    if (kind === 'boss') {
      startStage(2, false);
      S.score = 86400; S.mult = 6; S.chain = 31; S.chainTimer = 3; S.kills = 87;
      S.tutorialDone = true; S.tutorial = 3;
      S.weapon = 5; S.wingmen = 2; S.player.shield = true;
      S.stageTime = SKY.BOSS_AT[2]; S.waveIdx = SKY.WAVES[2].length;
      S.bossSpawned = true; spawnBoss();
      S.boss.ty = 222; S.boss.y = S.boss.ty; S.boss.entered = true; S.boss.moveT = -1.35;
      S.boss.hp = S.boss.maxHp * 0.38; S.boss.phase = 2;
      S.banner = null; S.bannerT = 0;
      seedBattleFx(true); S.demo = true;
      return;
    }
    startStage(0, false); // battle
    S.tutorialDone = true; S.tutorial = 3; S.kills = 14;
    S.score = 24750; S.mult = 4; S.chain = 14; S.chainTimer = 3;
    S.weapon = 4; S.wingmen = 1; S.player.shield = true;
    S.banner = null; S.bannerT = 0;
    seedBattleFx(false); S.demo = true;
  }
  function seedTitleFx() {
    for (var i = 0; i < 46; i++)
      S.particles.push({
        x: rand(0, W), y: rand(0, H), vx: rand(-14, 14), vy: rand(24, 70),
        life: rand(1, 3), maxLife: 3, size: rand(1.6, 3.4),
        color: ['#ffd9a0', '#9fe8ff', '#ffb3ec'][i % 3], kind: 'spark', drag: 0, grav: 0
      });
  }
  function seedCelebration() {
    for (var i = 0; i < 140; i++)
      S.particles.push({
        x: rand(60, W - 60), y: rand(-40, H * 0.7), vx: rand(-40, 40), vy: rand(40, 150),
        life: rand(1.2, 3.2), maxLife: 3.2, size: rand(2, 4.6),
        color: ['#ffd94d', '#4dd8ff', '#ff7ad9', '#8aff6e', '#ffffff'][i % 5],
        kind: 'spark', drag: 0.4, grav: 60
      });
  }
  function seedBattleFx(withBoss) {
    var types = ['weaver', 'weaver', 'lancer', 'ember', 'ace', 'weaver', 'lancer', 'ember', 'bulwark', 'weaver'];
    for (var i = 0; i < types.length; i++) {
      var x = 180 + (i % 5) * 230 + rand(-36, 36);
      var y = 118 + Math.floor(i / 5) * 152 + rand(-24, 24);
      if (withBoss && y < 310) y += 200;
      spawnEnemy(types[i], x, y, i * 0.9);
      var e = S.enemies[S.enemies.length - 1];
      e.baseX = x; e.t = rand(0.4, 1.6);
      e.hp *= 4; e.maxHp = e.hp; // showcase formation survives the capture
      if (e.type === 'lancer') e.state = 'aim';
      if (e.type === 'ember') { e.vx = rand(-60, 60); e.vy = 90; }
    }
    for (i = 0; i < 26; i++)
      S.pBullets.push({ x: S.player.x + rand(-200, 200), y: rand(190, 640), vx: rand(-40, 40), vy: -920, r: 5, dmg: 1, lance: i % 6 === 0 });
    for (i = 0; i < 30; i++) {
      var a = rand(0.5, Math.PI - 0.5);
      S.eBullets.push({ x: rand(150, W - 150), y: rand(180, 550), vx: Math.cos(a) * 165, vy: Math.sin(a) * 165, r: 6, grazed: false, t: 0 });
    }
    spawnPickup(W / 2 - 215, 440, 'power');
    spawnPickup(W / 2 + 255, 385, 'shield');
    explodeFx(430, 305, '#ff7a59', true);
    explodeFx(880, 255, '#ffb84d', false);
    explodeFx(655, 410, '#ff7ad9', false);
    floater(430, 238, '+1200', '#ffd94d', true);
    floater(880, 200, '+600', '#eaf4ff', true);
    floater(655, 352, 'CHAIN ×' + S.mult + '!', '#ffd94d', true);
    floater(S.player.x + 120, S.player.y - 70, 'GRAZE +100', '#9fe8ff');
    // stretch seeded fx so captures catch explosions mid-bloom
    S.particles.forEach(function (pt) { pt.life *= 2.1; pt.maxLife *= 2.1; });
    S.floaters.forEach(function (fl) { fl.life *= 1.7; });
  }
  function demoInput(t) {
    // Orbit the lower-centre of the sky so showcase captures stay composed.
    return {
      dx: 0, dy: 0, focus: false,
      drag: { x: W / 2 + Math.sin(t * 0.75 - 1.4) * 270, y: H - 175 + Math.sin(t * 1.5) * 42 }
    };
  }

  return {
    get S() { return S; },
    init: function () { S = freshRun(0); S.player = newPlayer(); seedTitleFx(); },
    startStage: startStage,
    update: update,
    action: action,
    showcase: showcase,
    demoInput: demoInput,
    unlocked: unlocked,
    clamp: clamp,
    _warpBoss: function () {
      if (S.screen !== 'playing') startStage(S.stage, false);
      S.stageTime = SKY.BOSS_AT[S.stage];
      S.waveIdx = SKY.WAVES[S.stage].length;
      if (!S.bossSpawned) { S.bossSpawned = true; spawnBoss(); }
      if (S.boss) { S.boss.y = S.boss.ty; S.boss.entered = true; }
    },
    _hurtBoss: function (frac) { if (S.boss) damageBoss(S.boss.maxHp * frac); },
    _setWeapon: function (n) { S.weapon = clamp(n, 1, 5); }
  };
})();
