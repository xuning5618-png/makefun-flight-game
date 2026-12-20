// SKYLANCE — entry point. Wires input (keyboard / mouse drag / touch drag),
// the fixed-step main loop, screen routing, localStorage persistence, the
// ?scene=showcase deep links used for screenshots, and the window.__game
// automation surface used by headless playtests.
'use strict';
var SKY = window.SKY || (window.SKY = {});

(function () {
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  SKY.Render.setCtx(ctx);
  SKY.Engine.init();
  var E = SKY.Engine;

  // Fit the 1280×800 stage into the window, letterboxed, crisp on retina.
  function fit() {
    var scale = Math.min(window.innerWidth / SKY.W, window.innerHeight / SKY.H);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = Math.floor(SKY.W * scale) + 'px';
    canvas.style.height = Math.floor(SKY.H * scale) + 'px';
    canvas.width = SKY.W * dpr;
    canvas.height = SKY.H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', fit);
  fit();

  // ------------------------------------------------------------- input
  var keys = {};
  var pointer = { down: false, x: 0, y: 0, id: null, moved: 0 };
  var dragTarget = null;   // {x,y} the ship should chase while dragging
  var hover = { x: -99, y: -99 };

  function toGame(ev) {
    var r = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) / r.width * SKY.W,
      y: (ev.clientY - r.top) / r.height * SKY.H
    };
  }
  function pressButton(x, y) {
    for (var i = SKY.uiButtons.length - 1; i >= 0; i--) {
      var b = SKY.uiButtons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        SKY.audio.unlock(); SKY.audio.ui();
        E.action(b.id);
        return true;
      }
    }
    return false;
  }

  canvas.addEventListener('pointerdown', function (ev) {
    SKY.audio.unlock();
    var p = toGame(ev);
    pointer.down = true; pointer.id = ev.pointerId;
    pointer.x = p.x; pointer.y = p.y; pointer.moved = 0;
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
    if (E.S.screen !== 'playing') { pressButton(p.x, p.y); return; }
    // During play: drag to fly. The ship rides above the finger/cursor so
    // it is never hidden under the hand that steers it.
    dragTarget = { x: p.x, y: p.y - (ev.pointerType === 'touch' ? 84 : 26) };
  });
  canvas.addEventListener('pointermove', function (ev) {
    var p = toGame(ev);
    hover.x = p.x; hover.y = p.y;
    if (!pointer.down || ev.pointerId !== pointer.id) return;
    pointer.moved += Math.abs(p.x - pointer.x) + Math.abs(p.y - pointer.y);
    pointer.x = p.x; pointer.y = p.y;
    if (E.S.screen === 'playing')
      dragTarget = { x: p.x, y: p.y - (ev.pointerType === 'touch' ? 84 : 26) };
  });
  function endPointer(ev) {
    if (ev.pointerId !== pointer.id) return;
    // A clean tap during play = barrel roll toward the tap side.
    if (E.S.screen === 'playing' && pointer.moved < 14 && ev.type === 'pointerup')
      E.action('roll');
    pointer.down = false; pointer.id = null; dragTarget = null;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

  window.addEventListener('keydown', function (ev) {
    var k = ev.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) ev.preventDefault();
    if (ev.repeat) return;
    keys[k] = true;
    SKY.audio.unlock();
    var S = E.S;
    if (k === 'm') { toggleMute(); return; }
    if (S.screen === 'playing') {
      if (k === 'shift') E.action('roll');
      else if (k === ' ' || k === 'x') E.action('bomb');
      else if (k === 'p' || k === 'escape') E.action('pause');
    } else if (S.screen === 'paused') {
      if (k === 'p' || k === 'escape' || k === 'enter') E.action('resume');
    } else if (S.screen === 'title') {
      if (k === 'enter' || k === ' ') E.action('start');
      else if (k === 'h') E.action('help');
      else if (k === 's') E.action('select');
    } else if (S.screen === 'select') {
      if (k === '1' || k === '2' || k === '3') E.action('stage' + (Number(k) - 1));
      else if (k === 'escape') E.action('title');
    } else if (S.screen === 'help') {
      if (k === 'escape' || k === 'enter') E.action('title');
    } else if (S.screen === 'upgrade') {
      if (k === '1' || k === '2' || k === '3') E.action('upgrade' + (Number(k) - 1));
    } else if (S.screen === 'over' || S.screen === 'victory') {
      if (k === 'enter' || k === ' ') E.action('start');
      else if (k === 'escape') E.action('title');
    }
  });
  window.addEventListener('keyup', function (ev) { keys[ev.key.toLowerCase()] = false; });
  window.addEventListener('blur', function () {
    keys = {};
    if (E.S.screen === 'playing' && !E.S.demo) E.action('pause');
  });

  function toggleMute() {
    var m = !SKY.audio.isMuted();
    SKY.audio.setMuted(m);
    try { localStorage.setItem('skylance_muted', m ? '1' : '0'); } catch (e) {}
  }
  try { if (localStorage.getItem('skylance_muted') === '1') SKY.audio.setMuted(true); } catch (e) {}

  function inputVector() {
    var dx = 0, dy = 0;
    if (keys['a'] || keys['arrowleft']) dx -= 1;
    if (keys['d'] || keys['arrowright']) dx += 1;
    if (keys['w'] || keys['arrowup']) dy -= 1;
    if (keys['s'] || keys['arrowdown']) dy += 1;
    if (dx && dy) { dx *= 0.7071; dy *= 0.7071; }
    var focus = !!(keys['shift'] && false); // shift is roll; focus is hold-Z
    if (keys['z']) { dx *= 0.45; dy *= 0.45; focus = true; }
    return { dx: dx, dy: dy, drag: dragTarget, focus: focus };
  }
  // ------------------------------------------------------------- loop
  // Fixed-step simulation (120 Hz substeps cap) so bullet patterns behave
  // identically on 60 Hz and 144 Hz displays; rendering every rAF.
  var last = performance.now(), acc = 0;
  var STEP = 1 / 120;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    var S = E.S;
    var input = S.demo && S.screen === 'playing' ? E.demoInput(S.time) : inputVector();
    var guard = 0;
    while (acc >= STEP && guard++ < 14) {
      E.update(STEP, input);
      acc -= STEP;
    }
    if (guard >= 14) acc = 0;
    SKY.audio.tick(dt, S.screen === 'playing');
    SKY.Render.draw(E.S, dt, hover);
  }
  requestAnimationFrame(frame);

  // ------------------------------------------------- deep links / scenes
  // ?scene=showcase&kind=title|battle|boss|victory — rich live scenes used
  // for screenshots; ?scene=battle etc. also accepted as shorthand.
  var params = new URLSearchParams(window.location.search);
  var scene = params.get('scene');
  if (scene) {
    var kind = params.get('kind') || (scene === 'showcase' ? 'battle' : scene);
    E.showcase(kind);
  }

  // ------------------------------------------- automation / playtest API
  window.__game = {
    state: function () {
      var S = E.S;
      return {
        screen: S.screen, stage: S.stage, score: S.score, best: S.best,
        lives: S.lives, bombs: S.bombs, weapon: S.weapon, wingmen: S.wingmen,
        mult: S.mult, chain: S.chain, kills: S.kills, grazes: S.grazes,
        enemies: S.enemies.length, pBullets: S.pBullets.length,
        eBullets: S.eBullets.length, pickups: S.pickups.length,
        boss: S.boss ? { hp: Math.ceil(S.boss.hp), maxHp: S.boss.maxHp, phase: S.boss.phase, entered: S.boss.entered } : null,
        player: { x: Math.round(S.player.x), y: Math.round(S.player.y), dead: S.player.dead, shield: S.player.shield },
        stageTime: Math.round(S.stageTime * 10) / 10,
        unlocked: E.unlocked(), muted: SKY.audio.isMuted()
      };
    },
    action: function (id) {
      if (id === 'mute') { toggleMute(); return; }
      E.action(id);
    },
    start: function (stage) { E.startStage(stage || 0, false); },
    showcase: function (kind) { E.showcase(kind || 'battle'); },
    warpBoss: function () { E._warpBoss(); },
    hurtBoss: function (frac) { E._hurtBoss(frac); },
    setWeapon: function (n) { E._setWeapon(n); },
    buttons: function () { return SKY.uiButtons.map(function (b) { return b.id; }); }
  };
})();
