// SKYLANCE — renderer. Pure Canvas 2D, everything drawn procedurally:
// three parallax layers (starfield, cloud sea, ridge silhouettes) plus
// aurora ribbons, speed lines, vector-drawn aircraft with banking and
// engine flames, glowing ordnance, particles, and every UI screen
// (title / stage select / help / HUD / pause / upgrade draft / results).
// The renderer never mutates simulation state; it also records clickable
// button rectangles into SKY.uiButtons for the input layer.
'use strict';
var SKY = window.SKY || (window.SKY = {});
SKY.uiButtons = [];

SKY.Render = (function () {
  var W = SKY.W, H = SKY.H, TAU = Math.PI * 2;
  var ctx = null;

  // Deterministic pseudo-random field so stars/clouds don't swim.
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function text(str, x, y, size, color, align, weight, spacing) {
    ctx.font = (weight || 700) + ' ' + size + 'px "Segoe UI", "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    if (spacing) { try { ctx.letterSpacing = spacing + 'px'; } catch (e) {} }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    if (spacing) { try { ctx.letterSpacing = '0px'; } catch (e) {} }
  }
  function glowText(str, x, y, size, color, glow, align, weight, spacing) {
    ctx.save();
    ctx.shadowColor = glow; ctx.shadowBlur = 22;
    text(str, x, y, size, color, align, weight, spacing);
    ctx.restore();
    text(str, x, y, size, color, align, weight, spacing);
  }

  // ---------------------------------------------------------- background
  function drawSky(stage, t, scroll) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, stage.sky[0]); g.addColorStop(0.42, stage.sky[1]);
    g.addColorStop(0.74, stage.sky[2]); g.addColorStop(1, stage.sky[3]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // sun / moon with halo
    var sun = stage.sun;
    var halo = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, sun.r * 4.2);
    halo.addColorStop(0, sun.c); halo.addColorStop(0.25, 'rgba(255,220,170,0.35)');
    halo.addColorStop(1, 'rgba(255,220,170,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(sun.x, sun.y, sun.r * 4.2, 0, TAU); ctx.fill();
    ctx.fillStyle = sun.c;
    ctx.beginPath(); ctx.arc(sun.x, sun.y, sun.r, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.arc(sun.x - sun.r * 0.18, sun.y - sun.r * 0.18, sun.r * 0.62, 0, TAU); ctx.fill();

    // aurora ribbons (stage 2 faint, stage 3 full)
    if (stage.aurora > 0) {
      for (var band = 0; band < 3; band++) {
        ctx.beginPath();
        for (var x = -40; x <= W + 40; x += 32) {
          var y = 90 + band * 56 + Math.sin(x * 0.004 + t * 0.35 + band * 1.7) * 34
                + Math.sin(x * 0.011 - t * 0.22) * 14;
          if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.lineWidth = 34 - band * 8;
        ctx.strokeStyle = 'rgba(' + (band === 1 ? '120,200,255' : '80,255,190') + ','
          + (0.10 * stage.aurora * (1 - band * 0.22)).toFixed(3) + ')';
        ctx.stroke();
      }
    }

    // layer 1 — starfield (slowest)
    var i, sx, sy;
    for (i = 0; i < 150; i++) {
      sx = hash(i * 3 + 1) * W;
      sy = (hash(i * 3 + 2) * (H + 40) + scroll * 0.12 * (0.5 + hash(i))) % (H + 40) - 20;
      var tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.8 + hash(i * 7)) + i));
      ctx.fillStyle = 'rgba(255,255,255,' + (stage.star * tw * 0.85).toFixed(3) + ')';
      var r = hash(i * 5) < 0.12 ? 2.1 : 1.2;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill();
    }

    // layer 2 — cloud sea (mid speed): overlapping soft ellipses in rows
    for (var row = 0; row < 7; row++) {
      var baseY = ((row * 150 + scroll * 0.55) % (H + 240)) - 120;
      for (i = 0; i < 6; i++) {
        var cx = hash(row * 31 + i * 7) * W + Math.sin(t * 0.12 + i + row) * 14;
        var cw = 150 + hash(row * 17 + i * 3) * 230;
        var grad = ctx.createRadialGradient(cx, baseY, 8, cx, baseY, cw * 0.62);
        grad.addColorStop(0, stage.cloud + '0.30)');
        grad.addColorStop(0.65, stage.cloud + '0.13)');
        grad.addColorStop(1, stage.cloud + '0)');
        ctx.fillStyle = grad;
        ctx.save(); ctx.translate(cx, baseY); ctx.scale(1, 0.34); ctx.translate(-cx, -baseY);
        ctx.beginPath(); ctx.arc(cx, baseY, cw * 0.62, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }

    // layer 3 — mountain ridges scrolling past on both flanks (fastest)
    drawRidge(stage.ridgeFar, scroll * 1.05, 0.55, 7);
    drawRidge(stage.ridge, scroll * 1.7, 1.0, 13);

    // speed lines at the edges sell the velocity
    ctx.strokeStyle = 'rgba(255,255,255,0.20)';
    ctx.lineWidth = 2;
    for (i = 0; i < 26; i++) {
      var lx = hash(i * 11 + 4) * W;
      if (lx > 190 && lx < W - 190) continue;
      var ly = (hash(i * 13) * (H + 220) + scroll * 3.4) % (H + 220) - 110;
      var len = 42 + hash(i * 19) * 70;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + len); ctx.stroke();
    }

    // vignette
    var vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(2,4,18,0.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  function drawRidge(color, scroll, alpha, seed) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    for (var side = 0; side < 2; side++) {
      ctx.beginPath();
      var edgeX = side === 0 ? 0 : W;
      ctx.moveTo(edgeX, -60);
      for (var y = -60; y <= H + 60; y += 46) {
        var yy = y + (scroll % 46);
        var peak = 46 + hash(seed + side * 101 + Math.floor((y + scroll) / 46) * 3) * 118;
        ctx.lineTo(side === 0 ? peak : W - peak, yy);
      }
      ctx.lineTo(edgeX, H + 60);
      ctx.closePath(); ctx.fill();
      // snow glints on the near ridge
      if (alpha > 0.9) {
        ctx.fillStyle = 'rgba(255,255,255,0.20)';
        for (var y2 = -60; y2 <= H + 60; y2 += 46) {
          var yy2 = y2 + (scroll % 46);
          var peak2 = 46 + hash(seed + side * 101 + Math.floor((y2 + scroll) / 46) * 3) * 118;
          var px = side === 0 ? peak2 : W - peak2;
          ctx.beginPath();
          ctx.moveTo(px, yy2); ctx.lineTo(px + (side === 0 ? -17 : 17), yy2 + 12);
          ctx.lineTo(px + (side === 0 ? -4 : 4), yy2 + 15);
          ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = color;
      }
    }
    ctx.restore();
  }
  // ---------------------------------------------------------- aircraft
  function drawPlayer(p, t, wingmen) {
    if (p.dead) return;
    var blink = p.invuln > 0 && p.rollT <= 0 && Math.floor(t * 14) % 2 === 0;
    // wingmen first (behind the lead ship)
    for (var i = 0; i < wingmen; i++) {
      var wx = p.x + (i === 0 ? -58 : 58), wy = p.y + 16 + Math.sin(t * 3 + i * 2.4) * 4;
      drawJet(wx, wy, 0.52, p.tilt * 0.7, '#8aff6e', '#1d5c2e', t, false);
    }
    if (p.shield) {
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 5);
      ctx.strokeStyle = '#4dd8ff'; ctx.lineWidth = 2.4;
      ctx.shadowColor = '#4dd8ff'; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(p.x, p.y, 44 + Math.sin(t * 5) * 2.5, 0, TAU); ctx.stroke();
      ctx.globalAlpha *= 0.35;
      ctx.fillStyle = '#4dd8ff';
      ctx.beginPath(); ctx.arc(p.x, p.y, 44, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.save();
    if (blink) ctx.globalAlpha = 0.35;
    if (p.rollT > 0) { // barrel roll: squash + spin streaks
      var rp = 1 - p.rollT / 0.34;
      ctx.translate(p.x, p.y);
      ctx.scale(Math.max(0.18, Math.abs(Math.cos(rp * Math.PI))), 1);
      ctx.translate(-p.x, -p.y);
      ctx.strokeStyle = 'rgba(159,232,255,0.75)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, 40, rp * TAU, rp * TAU + 2.2); ctx.stroke();
    }
    drawJet(p.x, p.y, 1, p.tilt, '#4dd8ff', '#144a75', t, true);
    ctx.restore();
    // true hit core — always visible so dodging feels honest
    ctx.save();
    ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 10;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(p.x, p.y, 4.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawJet(x, y, s, tilt, color, dark, t, lead) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(tilt * 0.55); ctx.scale(s * (1 - Math.abs(tilt) * 0.22), s);
    // engine flame
    var fl = 26 + Math.sin(t * 42 + x) * 7;
    var fg = ctx.createLinearGradient(0, 22, 0, 22 + fl + 16);
    fg.addColorStop(0, 'rgba(255,255,255,0.95)');
    fg.addColorStop(0.35, 'rgba(255,184,77,0.9)');
    fg.addColorStop(1, 'rgba(77,216,255,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-6, 22); ctx.lineTo(0, 24 + fl + 14); ctx.lineTo(6, 22);
    ctx.closePath(); ctx.fill();
    // swept wings
    var wg = ctx.createLinearGradient(-46, 0, 46, 0);
    wg.addColorStop(0, dark); wg.addColorStop(0.5, color); wg.addColorStop(1, dark);
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(-7, -4); ctx.lineTo(-47, 22); ctx.lineTo(-45, 29); ctx.lineTo(-12, 20);
    ctx.lineTo(-15, 30); ctx.lineTo(-6, 27); ctx.lineTo(6, 27); ctx.lineTo(15, 30);
    ctx.lineTo(12, 20); ctx.lineTo(45, 29); ctx.lineTo(47, 22); ctx.lineTo(7, -4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    // fuselage
    var bg = ctx.createLinearGradient(-10, 0, 10, 0);
    bg.addColorStop(0, dark); bg.addColorStop(0.42, '#eaf7ff'); bg.addColorStop(0.58, color); bg.addColorStop(1, dark);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(0, -36);
    ctx.quadraticCurveTo(9, -16, 8, 8);
    ctx.quadraticCurveTo(7, 24, 4, 28);
    ctx.lineTo(-4, 28);
    ctx.quadraticCurveTo(-7, 24, -8, 8);
    ctx.quadraticCurveTo(-9, -16, 0, -36);
    ctx.closePath(); ctx.fill();
    // canopy + nose stripe
    ctx.fillStyle = '#0b2a4a';
    ctx.beginPath(); ctx.ellipse(0, -13, 4.6, 10.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(159,232,255,0.9)';
    ctx.beginPath(); ctx.ellipse(-1.4, -17, 1.8, 5.5, -0.2, 0, TAU); ctx.fill();
    if (lead) {
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.moveTo(-2.4, -35); ctx.lineTo(2.4, -35); ctx.lineTo(1.2, -24); ctx.lineTo(-1.2, -24); ctx.closePath(); ctx.fill();
      // wingtip lights
      ctx.fillStyle = Math.floor(t * 2.4) % 2 ? '#ff4d6d' : '#7c1230';
      ctx.beginPath(); ctx.arc(-45, 25, 3, 0, TAU); ctx.fill();
      ctx.fillStyle = Math.floor(t * 2.4) % 2 ? '#8aff6e' : '#1d5c2e';
      ctx.beginPath(); ctx.arc(45, 25, 3, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawEnemy(e, t) {
    var def = SKY.ENEMIES[e.type];
    ctx.save();
    ctx.translate(e.x, e.y);
    var flash = e.flash > 0;
    var body = flash ? '#ffffff' : def.color;
    var dark = flash ? '#ffd9d9' : def.dark;
    if (e.type === 'weaver') {
      ctx.rotate(Math.sin(e.t * 2.1 + e.phase) * 0.34);
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(0, 26); ctx.lineTo(-30, -12); ctx.lineTo(-12, -8); ctx.lineTo(-9, -22);
      ctx.lineTo(9, -22); ctx.lineTo(12, -8); ctx.lineTo(30, -12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(0, 24); ctx.quadraticCurveTo(10, 2, 7, -18); ctx.lineTo(-7, -18);
      ctx.quadraticCurveTo(-10, 2, 0, 24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2a0d08';
      ctx.beginPath(); ctx.ellipse(0, 2, 4.4, 8, 0, 0, TAU); ctx.fill();
    } else if (e.type === 'lancer') {
      var aiming = e.state === 'aim';
      var ang = e.state === 'dive' ? Math.atan2(e.vy, e.vx) + Math.PI / 2 : Math.PI;
      ctx.rotate(ang - Math.PI);
      if (aiming) { // telegraph: pulsing aim line + warning chevron
        ctx.save(); ctx.rotate(Math.PI);
        ctx.strokeStyle = 'rgba(255,184,77,' + (0.35 + 0.4 * Math.abs(Math.sin(t * 10))) + ')';
        ctx.lineWidth = 2; ctx.setLineDash([7, 9]);
        ctx.beginPath(); ctx.moveTo(0, 26); ctx.lineTo(0, 190); ctx.stroke();
        ctx.setLineDash([]); ctx.restore();
      }
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(0, 34); ctx.lineTo(-8, 6); ctx.lineTo(-26, -18); ctx.lineTo(-10, -16);
      ctx.lineTo(-6, -26); ctx.lineTo(6, -26); ctx.lineTo(10, -16); ctx.lineTo(26, -18); ctx.lineTo(8, 6);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(0, 32); ctx.quadraticCurveTo(7, 4, 5, -22); ctx.lineTo(-5, -22);
      ctx.quadraticCurveTo(-7, 4, 0, 32); ctx.closePath(); ctx.fill();
      ctx.fillStyle = aiming ? '#ff4d6d' : '#3a2405';
      ctx.beginPath(); ctx.arc(0, 6, 4.6, 0, TAU); ctx.fill();
    } else if (e.type === 'bulwark') {
      ctx.rotate(Math.sin(e.t * 0.8) * 0.06);
      // armoured hull
      var hg = ctx.createLinearGradient(-52, 0, 52, 0);
      hg.addColorStop(0, dark); hg.addColorStop(0.5, body); hg.addColorStop(1, dark);
      ctx.fillStyle = hg;
      rr(-52, -30, 104, 62, 16); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = dark;
      rr(-66, -8, 22, 40, 8); ctx.fill();
      rr(44, -8, 22, 40, 8); ctx.fill();
      // rotating turret ring + core
      ctx.save(); ctx.rotate(e.t * 1.4);
      ctx.fillStyle = flash ? '#fff' : '#e6ccff';
      for (var i = 0; i < 6; i++) {
        ctx.save(); ctx.rotate(i * TAU / 6);
        rr(-4, -34, 8, 15, 3); ctx.fill(); ctx.restore();
      }
      ctx.restore();
      ctx.fillStyle = '#2a1045';
      ctx.beginPath(); ctx.arc(0, 2, 19, 0, TAU); ctx.fill();
      ctx.fillStyle = flash ? '#fff' : '#ff7ad9';
      ctx.shadowColor = '#ff7ad9'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(0, 2, 10 + Math.sin(t * 6) * 1.6, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      // hp arc
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(0, 2, 46, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, e.hp / e.maxHp)); ctx.stroke();
    } else if (e.type === 'ember') {
      var pulse = e.pulse || 0.5;
      ctx.rotate(e.t * 4.4);
      ctx.fillStyle = dark;
      for (var k = 0; k < 4; k++) {
        ctx.save(); ctx.rotate(k * Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(6, -6); ctx.lineTo(-6, -6); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = body;
      ctx.shadowColor = '#ff4d6d'; ctx.shadowBlur = 12 + pulse * 14;
      ctx.beginPath(); ctx.arc(0, 0, 11 + pulse * 2.4, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(0, 0, 4.4, 0, TAU); ctx.fill();
    } else if (e.type === 'ace') {
      ctx.rotate(Math.cos(e.t * 1.15 + e.phase) * 0.42);
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(0, 34); ctx.lineTo(-13, 8); ctx.lineTo(-44, -16); ctx.lineTo(-40, -4);
      ctx.lineTo(-16, -2); ctx.lineTo(-13, -26); ctx.lineTo(13, -26); ctx.lineTo(16, -2);
      ctx.lineTo(40, -4); ctx.lineTo(44, -16); ctx.lineTo(13, 8);
      ctx.closePath(); ctx.fill();
      var ag = ctx.createLinearGradient(-14, 0, 14, 0);
      ag.addColorStop(0, dark); ag.addColorStop(0.5, flash ? '#fff' : '#d8f6ff'); ag.addColorStop(1, body);
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.moveTo(0, 34); ctx.quadraticCurveTo(11, 6, 8, -24); ctx.lineTo(-8, -24);
      ctx.quadraticCurveTo(-11, 6, 0, 34); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#06283d';
      ctx.beginPath(); ctx.ellipse(0, 4, 5, 11, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.font = '900 13px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, -14);
      // hp pips
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(-26, -44, 52, 7, 3.5); ctx.fill();
      ctx.fillStyle = '#4dd8ff'; rr(-24.5, -42.5, 49 * Math.max(0, e.hp / e.maxHp), 4, 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawBoss(b, t) {
    var def = b.def, flash = b.flash > 0;
    ctx.save();
    ctx.translate(b.x, b.y);
    var R = b.r;
    // side pods / engines
    [-1, 1].forEach(function (side) {
      ctx.save(); ctx.translate(side * R * 1.02, 6);
      var pg = ctx.createLinearGradient(-34, 0, 34, 0);
      pg.addColorStop(0, def.dark); pg.addColorStop(0.5, flash ? '#fff' : def.color); pg.addColorStop(1, def.dark);
      ctx.fillStyle = pg;
      rr(-32, -46, 64, 96, 20); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2; ctx.stroke();
      // pod cannon
      ctx.fillStyle = def.dark; rr(-7, 34, 14, 34, 5); ctx.fill();
      ctx.fillStyle = def.accent;
      ctx.shadowColor = def.accent; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(0, 70, 6 + Math.sin(t * 8 + side) * 1.4, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      // engine glow on top
      var eg = ctx.createRadialGradient(0, -46, 2, 0, -46, 30);
      eg.addColorStop(0, 'rgba(255,255,255,0.9)'); eg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.arc(0, -46, 30, 0, TAU); ctx.fill();
      ctx.restore();
    });
    // main hull — broad arrowhead dreadnought
    var hg = ctx.createLinearGradient(-R, 0, R, 0);
    hg.addColorStop(0, def.dark); hg.addColorStop(0.38, flash ? def.accent : def.color);
    hg.addColorStop(0.62, def.accent); hg.addColorStop(1, def.dark);
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(0, R * 0.92);
    ctx.lineTo(-R * 0.52, R * 0.3); ctx.lineTo(-R * 1.06, -R * 0.34);
    ctx.lineTo(-R * 0.72, -R * 0.44); ctx.lineTo(-R * 0.4, -R * 0.78);
    ctx.lineTo(R * 0.4, -R * 0.78); ctx.lineTo(R * 0.72, -R * 0.44);
    ctx.lineTo(R * 1.06, -R * 0.34); ctx.lineTo(R * 0.52, R * 0.3);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2.4; ctx.stroke();
    // hull panel lines
    ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-R * 0.52, R * 0.3); ctx.lineTo(0, R * 0.1); ctx.lineTo(R * 0.52, R * 0.3);
    ctx.moveTo(-R * 0.4, -R * 0.78); ctx.lineTo(-R * 0.3, R * 0.05);
    ctx.moveTo(R * 0.4, -R * 0.78); ctx.lineTo(R * 0.3, R * 0.05);
    ctx.stroke();
    // rotating shield ring (phase 2 spins faster, turns hot)
    ctx.save();
    ctx.rotate(t * (b.phase === 2 ? 1.5 : 0.6));
    ctx.strokeStyle = b.phase === 2 ? 'rgba(255,110,122,0.85)' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 4; ctx.setLineDash([26, 18]);
    ctx.beginPath(); ctx.arc(0, 0, R * 0.86, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    // core eye
    var coreR = R * 0.3 + Math.sin(t * 5) * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.arc(0, -R * 0.05, coreR + 12, 0, TAU); ctx.fill();
    var cg = ctx.createRadialGradient(0, -R * 0.05, 2, 0, -R * 0.05, coreR);
    cg.addColorStop(0, '#ffffff');
    cg.addColorStop(0.45, b.phase === 2 ? '#ff6e7a' : def.accent);
    cg.addColorStop(1, def.dark);
    ctx.fillStyle = cg;
    ctx.shadowColor = b.phase === 2 ? '#ff6e7a' : def.accent; ctx.shadowBlur = 30;
    ctx.beginPath(); ctx.arc(0, -R * 0.05, coreR, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.beginPath(); ctx.ellipse(0, -R * 0.05, coreR * 0.22, coreR * 0.5, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // ---------------------------------------------------------- ordnance & fx
  function drawBullets(S) {
    var i, b;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < S.pBullets.length; i++) {
      b = S.pBullets[i];
      var ang = Math.atan2(b.vy, b.vx);
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang);
      var len = b.lance ? 44 : 26, wid = b.lance ? 7 : 4.6;
      var g = ctx.createLinearGradient(-len, 0, 6, 0);
      g.addColorStop(0, 'rgba(77,216,255,0)');
      g.addColorStop(0.7, b.lance ? 'rgba(255,217,77,0.85)' : 'rgba(77,216,255,0.85)');
      g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(-len / 2 + 4, 0, len / 2, wid / 2, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    for (i = 0; i < S.eBullets.length; i++) {
      b = S.eBullets[i];
      var pulse = 1 + Math.sin(b.t * 16) * 0.14;
      ctx.fillStyle = 'rgba(255,77,109,0.26)';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.65 * pulse, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * pulse, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.45, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawPickups(S, t) {
    S.pickups.forEach(function (pk) {
      var def = SKY.PICKUPS[pk.kind];
      var bob = Math.sin(t * 4.4 + pk.x) * 3;
      ctx.save(); ctx.translate(pk.x, pk.y + bob);
      ctx.shadowColor = def.color; ctx.shadowBlur = 18;
      ctx.fillStyle = 'rgba(6,12,34,0.88)';
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, TAU); ctx.fill();
      ctx.strokeStyle = def.color; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, TAU); ctx.stroke();
      ctx.save(); ctx.rotate(t * 2.2);
      ctx.strokeStyle = def.color; ctx.globalAlpha = 0.65; ctx.lineWidth = 2;
      ctx.setLineDash([8, 10]);
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.stroke();
      ctx.restore();
      ctx.shadowBlur = 0;
      text(def.glyph, 0, 1, 19, def.color, 'center', 900);
      ctx.restore();
    });
  }

  function drawParticles(S) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    S.particles.forEach(function (pt) {
      var f = Math.max(0, pt.life / pt.maxLife);
      if (pt.kind === 'ring') {
        var r = (1 - f) * (pt.maxR || 80) + 8;
        ctx.globalAlpha = f * 0.8;
        ctx.strokeStyle = pt.color; ctx.lineWidth = 2 + f * 5;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, TAU); ctx.stroke();
      } else {
        ctx.globalAlpha = f;
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * (pt.kind === 'flame' ? f : 1), 0, TAU); ctx.fill();
      }
    });
    ctx.restore();
    ctx.globalAlpha = 1;
    S.floaters.forEach(function (fl) {
      var f = 1 - fl.t / fl.life;
      ctx.save(); ctx.globalAlpha = Math.min(1, f * 1.6);
      glowText(fl.text, fl.x, fl.y, fl.big ? 27 : 18, fl.color, fl.color, 'center', 900);
      ctx.restore();
    });
  }

  // ---------------------------------------------------------- HUD
  function panel(x, y, w, h, alpha) {
    ctx.fillStyle = 'rgba(5,10,32,' + (alpha === undefined ? 0.55 : alpha) + ')';
    rr(x, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(140,200,255,0.35)'; ctx.lineWidth = 1.4;
    rr(x, y, w, h, 14); ctx.stroke();
  }
  function drawHUD(S, t) {
    var stage = SKY.STAGES[S.stage];
    // top-left: score block
    panel(18, 16, 300, 86);
    text('SCORE', 38, 38, 14, '#9fc7ff', 'left', 800, 2);
    text(String(S.score).padStart(8, '0'), 38, 68, 34, '#ffffff', 'left', 900);
    text('BEST ' + String(Math.max(S.best, S.score)).padStart(8, '0'), 196, 38, 14, '#ffd94d', 'left', 800);
    // chain meter
    if (S.mult > 1 || S.chain > 0) {
      var cw = 300 * Math.max(0, S.chainTimer / 3.2);
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(18, 110, 300, 26, 13); ctx.fill();
      var cg = ctx.createLinearGradient(18, 0, 318, 0);
      cg.addColorStop(0, '#ffb84d'); cg.addColorStop(1, '#ff4d6d');
      ctx.fillStyle = cg; rr(18, 110, Math.max(26, cw), 26, 13); ctx.fill();
      text('CHAIN ×' + S.mult + '   ' + S.chain + ' HITS', 168, 124, 16, '#ffffff', 'center', 900, 1);
    }
    // top-center: stage + progress
    panel(W / 2 - 170, 16, 340, 52);
    text(stage.name + ' · ' + stage.title.toUpperCase(), W / 2, 35, 16, '#eaf4ff', 'center', 900, 1);
    var prog = S.bossSpawned ? 1 : Math.min(1, S.stageTime / SKY.BOSS_AT[S.stage]);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(W / 2 - 140, 52, 280, 8, 4); ctx.fill();
    ctx.fillStyle = '#4dd8ff'; rr(W / 2 - 140, 52, Math.max(8, 280 * prog), 8, 4); ctx.fill();
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath(); ctx.arc(W / 2 + 140, 56, 6, 0, TAU); ctx.fill();
    text('BOSS', W / 2 + 140, 76, 11, '#ff9db1', 'center', 800, 1);
    // top-right: lives / bombs / weapon
    panel(W - 318, 16, 300, 86);
    text('SHIPS', W - 298, 38, 14, '#9fc7ff', 'left', 800, 2);
    for (var i = 0; i < Math.max(0, S.lives); i++)
      drawJet(W - 222 + i * 32, 38, 0.32, 0, '#4dd8ff', '#144a75', t, false);
    text('BOMBS', W - 298, 78, 14, '#9fc7ff', 'left', 800, 2);
    for (i = 0; i < S.bombs; i++) {
      ctx.fillStyle = '#ff7ad9';
      ctx.shadowColor = '#ff7ad9'; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(W - 228 + i * 24, 78, 7, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      text('✸', W - 228 + i * 24, 79, 11, '#fff', 'center', 900);
    }
    // weapon pips bottom-left
    panel(18, H - 62, 252, 46);
    text('WEAPON', 36, H - 39, 14, '#9fc7ff', 'left', 800, 2);
    for (i = 0; i < 5; i++) {
      ctx.fillStyle = i < S.weapon ? '#ffd94d' : 'rgba(255,255,255,0.18)';
      if (i < S.weapon) { ctx.shadowColor = '#ffd94d'; ctx.shadowBlur = 8; }
      rr(118 + i * 28, H - 50, 22, 22, 6); ctx.fill();
      ctx.shadowBlur = 0;
      if (i < S.weapon) text('◆', 129 + i * 28, H - 38, 13, '#5c3d05', 'center', 900);
    }
    if (S.player.shield) text('⬢ AEGIS UP', 36, H - 84, 15, '#4dd8ff', 'left', 900, 1);
    if (S.wingmen) text('WINGMEN ×' + S.wingmen, 36, H - (S.player.shield ? 108 : 84), 15, '#8aff6e', 'left', 900, 1);
    // roll cooldown bottom-right
    panel(W - 270, H - 62, 252, 46);
    var ready = S.player.rollCd <= 0;
    text(ready ? '⟳ ROLL READY [SHIFT]' : '⟳ ROLL…', W - 144, H - 39, 15,
      ready ? '#9fe8ff' : 'rgba(180,210,240,0.55)', 'center', 900, 1);
    // boss health bar
    if (S.boss) {
      var b = S.boss, bw = 540;
      panel(W / 2 - bw / 2 - 14, 84, bw + 28, 58, 0.62);
      text(b.def.name + (b.phase === 2 ? '  —  PHASE 2' : ''), W / 2, 102, 17,
        b.phase === 2 ? '#ff9db1' : '#ffe9d2', 'center', 900, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(W / 2 - bw / 2, 116, bw, 14, 7); ctx.fill();
      var frac = Math.max(0, b.hp / b.maxHp);
      var bg2 = ctx.createLinearGradient(W / 2 - bw / 2, 0, W / 2 + bw / 2, 0);
      bg2.addColorStop(0, '#ff4d6d'); bg2.addColorStop(0.55, '#ffb84d'); bg2.addColorStop(1, '#ffd94d');
      ctx.fillStyle = bg2; rr(W / 2 - bw / 2, 116, Math.max(14, bw * frac), 14, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(W / 2 - 1.5, 114, 3, 18); // half-health phase marker
    }
    // banner
    if (S.banner && S.bannerT > 0) {
      var a = Math.min(1, S.bannerT / 0.5, (2.8 - S.bannerT) / 0.35 + 0.2);
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.fillStyle = 'rgba(4,8,28,0.45)';
      ctx.fillRect(0, H * 0.3, W, 128);
      glowText(S.banner.big, W / 2, H * 0.3 + 48, 52, '#ffffff', '#4dd8ff', 'center', 900, 3);
      text(S.banner.small, W / 2, H * 0.3 + 94, 21, '#cfe6ff', 'center', 700, 1);
      ctx.restore();
    }
    // first-flight tutorial strip (three steps, advances as you do them)
    if (!S.tutorialDone && S.screen === 'playing') {
      var steps = [
        '① MOVE — WASD / arrows / drag. Your guns fire on their own.',
        '② BARREL ROLL — press SHIFT (or tap) to roll through bullets unharmed.',
        '③ NOVA BOMB — press SPACE to clear the sky. Graze bullets for bonus points!'
      ];
      panel(W / 2 - 430, H - 122, 860, 44, 0.68);
      text(steps[Math.min(2, S.tutorial)], W / 2, H - 100, 19, '#ffe9a8', 'center', 800);
    }
  }
  // ---------------------------------------------------------- screens
  function button(id, x, y, w, h, label, sub, accent, hover) {
    SKY.uiButtons.push({ id: id, x: x, y: y, w: w, h: h });
    var hot = hover.x >= x && hover.x <= x + w && hover.y >= y && hover.y <= y + h;
    ctx.save();
    if (hot) { ctx.shadowColor = accent; ctx.shadowBlur = 22; }
    var g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, hot ? 'rgba(38,64,140,0.95)' : 'rgba(16,28,72,0.88)');
    g.addColorStop(1, hot ? 'rgba(20,36,92,0.95)' : 'rgba(9,16,48,0.88)');
    ctx.fillStyle = g; rr(x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = accent; ctx.lineWidth = hot ? 2.6 : 1.8;
    rr(x, y, w, h, 16); ctx.stroke();
    ctx.restore();
    text(label, x + w / 2, y + (sub ? h / 2 - 13 : h / 2), 24, '#ffffff', 'center', 900, 2);
    if (sub) text(sub, x + w / 2, y + h / 2 + 17, 15, '#b9d6ff', 'center', 600);
  }
  function dim(alpha) { ctx.fillStyle = 'rgba(3,6,24,' + alpha + ')'; ctx.fillRect(0, 0, W, H); }

  function drawTitle(S, t, hover) {
    // hero ship + escorts cruising the dawn
    drawJet(W / 2 + Math.sin(t * 0.7) * 26, 468 + Math.sin(t * 1.6) * 9, 1.55, Math.sin(t * 0.7) * 0.3, '#4dd8ff', '#144a75', t, true);
    drawJet(W / 2 - 210 + Math.sin(t * 0.7 + 1) * 18, 512, 0.85, 0.18, '#8aff6e', '#1d5c2e', t, false);
    drawJet(W / 2 + 210 + Math.sin(t * 0.7 + 2) * 18, 512, 0.85, -0.18, '#ffb84d', '#8a5410', t, false);
    text('A U R O R A   S Q U A D R O N', W / 2, 118, 21, '#9fe8ff', 'center', 800, 4);
    glowText('SKYLANCE', W / 2, 196, 118, '#ffffff', '#4dd8ff', 'center', 900, 10);
    var ug = ctx.createLinearGradient(W / 2 - 330, 0, W / 2 + 330, 0);
    ug.addColorStop(0, 'rgba(77,216,255,0)'); ug.addColorStop(0.5, '#ffd94d'); ug.addColorStop(1, 'rgba(255,122,217,0)');
    ctx.fillStyle = ug; rr(W / 2 - 330, 258, 660, 5, 2.5); ctx.fill();
    text('Three skies. Five hunters. One lance against the storm.', W / 2, 296, 23, '#e6f2ff', 'center', 600);
    if (S.best > 0) text('BEST  ' + String(S.best).padStart(8, '0'), W / 2, 334, 18, '#ffd94d', 'center', 900, 2);
    button('start', W / 2 - 190, 596, 380, 72, '▶  LAUNCH', 'Stage 1 · Dawn Coast', '#4dd8ff', hover);
    button('select', W / 2 - 392, 596, 182, 72, 'STAGES', 'pick your sky', '#8aff6e', hover);
    button('help', W / 2 + 210, 596, 182, 72, 'HOW TO FLY', 'controls & rules', '#ffb84d', hover);
    text('WASD / arrows / drag to fly · guns auto-fire · SHIFT roll · SPACE bomb · P pause · M mute',
      W / 2, 716, 17, 'rgba(220,238,255,0.85)', 'center', 600);
    text('Pure Canvas + WebAudio · no libraries · plays offline', W / 2, 748, 14, 'rgba(170,200,240,0.6)', 'center', 600);
  }

  function drawSelect(S, t, hover) {
    dim(0.35);
    glowText('CHOOSE YOUR SKY', W / 2, 108, 54, '#ffffff', '#4dd8ff', 'center', 900, 4);
    var unlocked = SKY.Engine.unlocked();
    SKY.STAGES.forEach(function (st, i) {
      var x = 118 + i * 368, y = 190, w = 328, h = 392;
      var locked = i > unlocked;
      ctx.save();
      var g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, st.sky[1]); g.addColorStop(0.6, st.sky[2]); g.addColorStop(1, st.sky[3]);
      ctx.globalAlpha = locked ? 0.45 : 0.92;
      ctx.fillStyle = g; rr(x, y, w, h, 20); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = locked ? 'rgba(255,255,255,0.25)' : '#9fe8ff'; ctx.lineWidth = 2.2;
      rr(x, y, w, h, 20); ctx.stroke();
      // mini boss silhouette
      var boss = SKY.BOSSES[st.boss];
      ctx.save(); ctx.translate(x + w / 2, y + 128); ctx.scale(0.62, 0.62);
      ctx.translate(-(x + w / 2), -(y + 128));
      drawBoss({ def: boss, x: x + w / 2, y: y + 128, r: 84, phase: 1, flash: 0 }, t);
      ctx.restore();
      text(st.name, x + w / 2, y + 232, 17, '#cfe6ff', 'center', 900, 3);
      text(st.title, x + w / 2, y + 264, 29, '#ffffff', 'center', 900);
      text(st.sub, x + w / 2, y + 296, 15.5, 'rgba(235,245,255,0.9)', 'center', 600);
      text('BOSS · ' + boss.name, x + w / 2, y + 330, 14.5, '#ffd94d', 'center', 800, 1);
      if (locked) text('🔒 CLEAR THE PREVIOUS SKY', x + w / 2, y + 362, 16, '#ffb3c2', 'center', 900, 1);
      else button('stage' + i, x + 54, y + 344, w - 108, 40, 'FLY  [' + (i + 1) + ']', null, '#4dd8ff', hover);
    });
    button('title', W / 2 - 120, 640, 240, 58, '← BACK', null, '#9fc7ff', hover);
  }

  function drawHelp(S, t, hover) {
    dim(0.55);
    panel(190, 74, 900, 620, 0.82);
    glowText('HOW TO FLY', W / 2, 126, 46, '#ffffff', '#4dd8ff', 'center', 900, 4);
    var rows = [
      ['FLY', 'WASD / arrow keys, or drag with mouse / finger. Guns auto-fire — you steer, they shoot.'],
      ['BARREL ROLL', 'SHIFT or tap: a burst of speed with invincibility frames. Roll through bullet walls.'],
      ['NOVA BOMB', 'SPACE / X: clears every bullet (each pays points) and mauls everything on screen.'],
      ['HIT CORE', 'Only the white core at your centre can be hit — the wings are decoration. Thread the gaps!'],
      ['GRAZE', 'Bullets that shave past your core pay bonus points. Danger is profitable.'],
      ['CHAIN', 'Kills in quick succession raise your multiplier to ×8. Getting hit resets it.'],
      ['PICKUPS', 'P weapon up (5 levels) · S aegis shield · W wingman · B bomb · + extra ship.'],
      ['BOSSES', 'Every sky ends with a dreadnought. At half health it changes pattern — watch the bar.'],
      ['UPGRADES', 'Clear a stage, draft one of three permanent upgrades, then climb to the next sky.']
    ];
    rows.forEach(function (r, i) {
      var y = 190 + i * 50;
      text(r[0], 262, y, 18, '#ffd94d', 'left', 900, 1);
      text(r[1], 470, y, 17.5, '#e6f2ff', 'left', 600);
    });
    // enemy legend
    text('THE HUNTERS', W / 2, 648 - 8, 16, '#9fc7ff', 'center', 900, 3);
    button('title', W / 2 - 130, 694 - 60, 260, 52, '← BACK', null, '#9fc7ff', hover);
  }

  function drawUpgrade(S, t, hover) {
    dim(0.5);
    glowText('STAGE CLEAR!', W / 2, 120, 58, '#ffffff', '#8aff6e', 'center', 900, 4);
    text('Draft one upgrade before ' + SKY.STAGES[S.pendingStage].name + ' · ' + SKY.STAGES[S.pendingStage].title,
      W / 2, 172, 21, '#cfe6ff', 'center', 700);
    text('SCORE ' + S.score + '   ·   SHIPS ' + Math.max(0, S.lives) + '   ·   WEAPON LV ' + S.weapon,
      W / 2, 206, 17, '#ffd94d', 'center', 900, 1);
    S.upgradeChoices.forEach(function (u, i) {
      var x = 148 + i * 348, y = 262, w = 312, h = 300;
      var hot = hover.x >= x && hover.x <= x + w && hover.y >= y && hover.y <= y + h;
      ctx.save();
      if (hot) { ctx.shadowColor = '#ffd94d'; ctx.shadowBlur = 26; }
      var g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, hot ? 'rgba(52,64,140,0.96)' : 'rgba(22,34,88,0.92)');
      g.addColorStop(1, 'rgba(10,16,52,0.92)');
      ctx.fillStyle = g; rr(x, y, w, h, 20); ctx.fill();
      ctx.strokeStyle = hot ? '#ffd94d' : 'rgba(140,200,255,0.6)'; ctx.lineWidth = hot ? 3 : 2;
      rr(x, y, w, h, 20); ctx.stroke();
      ctx.restore();
      glowText(u.icon, x + w / 2, y + 74, 58, '#ffd94d', '#ffb84d', 'center', 900);
      text(u.name, x + w / 2, y + 140, 24, '#ffffff', 'center', 900);
      // wrap description
      var words = u.desc.split(' '), line = '', ly = y + 182;
      words.forEach(function (word) {
        if ((line + ' ' + word).length > 30) { text(line, x + w / 2, ly, 17.5, '#cfe6ff', 'center', 600); ly += 26; line = word; }
        else line = line ? line + ' ' + word : word;
      });
      if (line) text(line, x + w / 2, ly, 17.5, '#cfe6ff', 'center', 600);
      text('PRESS ' + (i + 1), x + w / 2, y + h - 30, 15, '#9fc7ff', 'center', 900, 2);
      SKY.uiButtons.push({ id: 'upgrade' + i, x: x, y: y, w: w, h: h });
    });
  }

  function drawResults(S, t, hover, won) {
    dim(won ? 0.28 : 0.55);
    if (won) {
      drawJet(W / 2 + Math.sin(t * 0.8) * 20, 300, 1.5, Math.sin(t * 0.8) * 0.28, '#4dd8ff', '#144a75', t, true);
      glowText('AURORA RESTORED', W / 2, 128, 64, '#ffffff', '#4dffc3', 'center', 900, 4);
      text('The Sovereign falls. Dawn breaks over all three skies.', W / 2, 182, 22, '#d8fff0', 'center', 600);
    } else {
      glowText('SHIP LOST', W / 2, 150, 68, '#ffffff', '#ff4d6d', 'center', 900, 4);
      text('The squadron will remember this sky. Fly again, pilot.', W / 2, 204, 22, '#ffd9e2', 'center', 600);
    }
    panel(W / 2 - 300, 392, 600, 196, 0.72);
    var rows = [
      ['FINAL SCORE', String(S.score)], ['BEST', String(Math.max(S.best, S.score))],
      ['KILLS', String(S.kills)], ['BULLETS GRAZED', String(S.grazes)]
    ];
    rows.forEach(function (r, i) {
      var y = 432 + i * 42;
      text(r[0], W / 2 - 240, y, 18, '#9fc7ff', 'left', 900, 2);
      text(r[1], W / 2 + 240, y, 26, i === 0 ? '#ffd94d' : '#ffffff', 'right', 900);
    });
    button('start', W / 2 - 330, 630, 310, 66, '↻  FLY AGAIN', 'back to Dawn Coast', '#4dd8ff', hover);
    button('title', W / 2 + 20, 630, 310, 66, 'TITLE', 'return to base', '#9fc7ff', hover);
  }

  function drawPaused(S, hover) {
    dim(0.55);
    glowText('PAUSED', W / 2, 250, 64, '#ffffff', '#4dd8ff', 'center', 900, 6);
    text('The sky waits for no one — except now.', W / 2, 308, 20, '#cfe6ff', 'center', 600);
    button('resume', W / 2 - 170, 368, 340, 66, '▶  RESUME', null, '#8aff6e', hover);
    button('start', W / 2 - 170, 452, 340, 66, '↻  RESTART RUN', null, '#ffb84d', hover);
    button('title', W / 2 - 170, 536, 340, 66, 'TITLE', null, '#9fc7ff', hover);
  }

  // ---------------------------------------------------------- master draw
  var scroll = 0;
  function draw(S, dt, hover) {
    SKY.uiButtons.length = 0;
    var t = S.time;
    var speedMul = S.screen === 'playing' ? 1 : 0.32;
    scroll += dt * 150 * speedMul;
    var stage = SKY.STAGES[S.stage];
    ctx.save();
    if (S.shake > 0.2) ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake);
    drawSky(stage, t, scroll);
    if (S.screen === 'title') {
      drawParticles(S);
      drawTitle(S, t, hover);
    } else if (S.screen === 'select') {
      drawParticles(S);
      drawSelect(S, t, hover);
    } else if (S.screen === 'help') {
      drawHelp(S, t, hover);
    } else {
      // battle world (also behind pause / upgrade / results)
      S.pickups && drawPickups(S, t);
      S.enemies.forEach(function (e) { drawEnemy(e, t); });
      if (S.boss) drawBoss(S.boss, t);
      if (S.screen === 'playing' || S.screen === 'paused' || S.screen === 'upgrade')
        drawPlayer(S.player, t, S.wingmen);
      drawBullets(S);
      drawParticles(S);
      if (S.screen === 'playing' || S.screen === 'paused') drawHUD(S, t);
      if (S.screen === 'paused') drawPaused(S, hover);
      else if (S.screen === 'upgrade') drawUpgrade(S, t, hover);
      else if (S.screen === 'over') drawResults(S, t, hover, false);
      else if (S.screen === 'victory') drawResults(S, t, hover, true);
    }
    ctx.restore();
    if (S.flash > 0) {
      ctx.fillStyle = 'rgba(255,246,230,' + Math.min(0.75, S.flash).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  return {
    setCtx: function (c) { ctx = c; },
    draw: draw,
    drawSky: drawSky
  };
})();
