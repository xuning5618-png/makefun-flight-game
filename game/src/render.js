// SKYLANCE 3D — renderer. Pure Canvas, everything drawn procedurally,
// with a pseudo-3D projection layer (three.js) over the parallax sky:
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

    // aurora curtains: five glowing ribbons plus hanging light rays that
    // shimmer as they drift — the signature sky of the squadron.
    if (stage.aurora > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var band = 0; band < 5; band++) {
        var cols = ['80,255,190', '120,200,255', '255,122,217', '80,255,190', '160,140,255'];
        ctx.beginPath();
        for (var x = -40; x <= W + 40; x += 26) {
          var y = 64 + band * 44 + Math.sin(x * 0.004 + t * 0.4 + band * 1.7) * 36
                + Math.sin(x * 0.011 - t * 0.26 + band) * 16;
          if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.lineWidth = 40 - band * 6;
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(' + cols[band] + ','
          + (0.23 * stage.aurora * (1 - band * 0.15)).toFixed(3) + ')';
        ctx.stroke();
        // bright core thread inside each ribbon
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = 'rgba(230,255,245,'
          + (0.20 * stage.aurora * (1 - band * 0.15)).toFixed(3) + ')';
        ctx.stroke();
      }
      // hanging rays under the top curtain
      for (var rx = 24; rx < W; rx += 38) {
        var ry = 64 + Math.sin(rx * 0.004 + t * 0.4) * 36 + Math.sin(rx * 0.011 - t * 0.26) * 16;
        var rayLen = 80 + 80 * (0.5 + 0.5 * Math.sin(t * 0.9 + rx * 0.043));
        var rayA = 0.085 * stage.aurora * (0.55 + 0.45 * Math.sin(t * 1.3 + rx * 0.11));
        var rg = ctx.createLinearGradient(0, ry, 0, ry + rayLen);
        rg.addColorStop(0, 'rgba(120,255,205,' + rayA.toFixed(3) + ')');
        rg.addColorStop(1, 'rgba(120,255,205,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(rx - 13, ry, 26, rayLen);
      }
      // occasional shooting star streaking the upper sky
      var shootCycle = (t * 0.14) % 1;
      if (shootCycle < 0.16) {
        var sp = shootCycle / 0.16;
        var sxp = W * (0.15 + 0.55 * hash(Math.floor(t * 0.14) + 9)) + sp * 340;
        var syp = 60 + hash(Math.floor(t * 0.14) + 4) * 130 + sp * 150;
        var sg = ctx.createLinearGradient(sxp, syp, sxp - 130, syp - 58);
        sg.addColorStop(0, 'rgba(255,255,255,0.9)');
        sg.addColorStop(1, 'rgba(160,220,255,0)');
        ctx.strokeStyle = sg; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sxp, syp); ctx.lineTo(sxp - 130, syp - 58); ctx.stroke();
      }
      ctx.restore();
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
    // twin afterburners: outer glow cone, hot core, mach diamonds
    var fl = 30 + Math.sin(t * 46 + x) * 8 + Math.sin(t * 91) * 3;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    [-5.5, 5.5].forEach(function (ex) {
      var glow = ctx.createRadialGradient(ex, 30, 2, ex, 30, 30);
      glow.addColorStop(0, 'rgba(255,205,120,0.55)');
      glow.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(ex, 30, 30, 0, TAU); ctx.fill();
      var fg = ctx.createLinearGradient(0, 24, 0, 26 + fl + 18);
      fg.addColorStop(0, 'rgba(255,255,255,0.98)');
      fg.addColorStop(0.3, 'rgba(255,214,120,0.95)');
      fg.addColorStop(0.62, 'rgba(255,122,80,0.75)');
      fg.addColorStop(1, 'rgba(77,216,255,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(ex - 4.6, 24);
      ctx.quadraticCurveTo(ex - 2, 24 + fl * 0.6, ex, 26 + fl + 16);
      ctx.quadraticCurveTo(ex + 2, 24 + fl * 0.6, ex + 4.6, 24);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (var md = 0; md < 3; md++) {
        var my = 34 + md * 9 + Math.sin(t * 60 + md) * 1.5;
        ctx.beginPath();
        ctx.moveTo(ex, my - 3.4); ctx.lineTo(ex + 2.2, my); ctx.lineTo(ex, my + 3.4); ctx.lineTo(ex - 2.2, my);
        ctx.closePath(); ctx.fill();
      }
    });
    ctx.restore();
    // swept wings with hard outline so the silhouette reads at speed
    var wg = ctx.createLinearGradient(-46, 0, 46, 0);
    wg.addColorStop(0, dark); wg.addColorStop(0.32, color);
    wg.addColorStop(0.5, '#eaf7ff'); wg.addColorStop(0.68, color); wg.addColorStop(1, dark);
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(-7, -4); ctx.lineTo(-47, 22); ctx.lineTo(-45, 29); ctx.lineTo(-12, 20);
    ctx.lineTo(-15, 30); ctx.lineTo(-6, 27); ctx.lineTo(6, 27); ctx.lineTo(15, 30);
    ctx.lineTo(12, 20); ctx.lineTo(45, 29); ctx.lineTo(47, 22); ctx.lineTo(7, -4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(4,16,40,0.85)'; ctx.lineWidth = 2.1; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-9, 0); ctx.lineTo(-43, 22); ctx.moveTo(9, 0); ctx.lineTo(43, 22);
    ctx.stroke();
    // wing stripes + panel lines + intake scoops
    ctx.fillStyle = lead ? '#ffd94d' : 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(-40, 19); ctx.lineTo(-30, 13.5); ctx.lineTo(-27, 19); ctx.lineTo(-37, 24.5);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(40, 19); ctx.lineTo(30, 13.5); ctx.lineTo(27, 19); ctx.lineTo(37, 24.5);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(4,16,40,0.4)'; ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-34, 22); ctx.lineTo(-16, 14); ctx.moveTo(34, 22); ctx.lineTo(16, 14);
    ctx.stroke();
    ctx.fillStyle = 'rgba(4,16,40,0.8)';
    ctx.beginPath(); ctx.ellipse(-13, 8, 3.4, 6, 0.5, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(13, 8, 3.4, 6, -0.5, 0, TAU); ctx.fill();
    // fuselage: glossy spine highlight down the centre
    var bg = ctx.createLinearGradient(-10, 0, 10, 0);
    bg.addColorStop(0, dark); bg.addColorStop(0.34, color);
    bg.addColorStop(0.5, '#ffffff'); bg.addColorStop(0.66, color); bg.addColorStop(1, dark);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(0, -38);
    ctx.quadraticCurveTo(9.5, -16, 8.5, 8);
    ctx.quadraticCurveTo(7.5, 24, 4.5, 28);
    ctx.lineTo(-4.5, 28);
    ctx.quadraticCurveTo(-7.5, 24, -8.5, 8);
    ctx.quadraticCurveTo(-9.5, -16, 0, -38);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(4,16,40,0.85)'; ctx.lineWidth = 1.9; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-2.6, -30); ctx.quadraticCurveTo(-4.4, -8, -3.4, 18); ctx.stroke();
    // canopy with sky reflection + frame
    var cg = ctx.createLinearGradient(0, -26, 0, 0);
    cg.addColorStop(0, '#bfe9ff'); cg.addColorStop(0.45, '#1d6adf'); cg.addColorStop(1, '#0b2a4a');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.ellipse(0, -13, 4.8, 11, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(4,16,40,0.9)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.ellipse(-1.6, -18, 1.7, 5.2, -0.22, 0, TAU); ctx.fill();
    if (lead) {
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.moveTo(-2.6, -37); ctx.lineTo(2.6, -37); ctx.lineTo(1.3, -25); ctx.lineTo(-1.3, -25); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(92,61,5,0.8)'; ctx.lineWidth = 0.9; ctx.stroke();
      // blinking wingtip strobes with halos
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var strobe = Math.floor(t * 2.6) % 2;
      [[-45, strobe ? '#ff4d6d' : '#7c1230'], [45, strobe ? '#8aff6e' : '#1d5c2e']].forEach(function (wl) {
        var wg2 = ctx.createRadialGradient(wl[0], 25, 1, wl[0], 25, 13);
        wg2.addColorStop(0, wl[1]); wg2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = wg2;
        ctx.beginPath(); ctx.arc(wl[0], 25, 13, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(wl[0], 25, 2.6, 0, TAU); ctx.fill();
      });
      ctx.restore();
    }
    ctx.restore();
  }

  // Exhaust flame for hostile craft (they face down, so flames point up).
  function enemyFlame(x, y, len, t, seed) {
    var fl = len + Math.sin(t * 40 + seed) * len * 0.28;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var fg = ctx.createLinearGradient(0, y, 0, y - fl);
    fg.addColorStop(0, 'rgba(255,255,255,0.9)');
    fg.addColorStop(0.35, 'rgba(255,160,80,0.85)');
    fg.addColorStop(1, 'rgba(255,77,109,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(x - 4.4, y);
    ctx.quadraticCurveTo(x - 1.6, y - fl * 0.6, x, y - fl);
    ctx.quadraticCurveTo(x + 1.6, y - fl * 0.6, x + 4.4, y);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function outline(width) {
    ctx.strokeStyle = 'rgba(10,6,24,0.85)';
    ctx.lineWidth = width || 2;
    ctx.stroke();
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
      enemyFlame(-6, -20, 24, t, e.seed); enemyFlame(6, -20, 24, t, e.seed + 2);
      var wvg = ctx.createLinearGradient(-30, 0, 30, 0);
      wvg.addColorStop(0, dark); wvg.addColorStop(0.5, body); wvg.addColorStop(1, dark);
      ctx.fillStyle = wvg;
      ctx.beginPath();
      ctx.moveTo(0, 27); ctx.lineTo(-32, -13); ctx.lineTo(-12, -8); ctx.lineTo(-9, -23);
      ctx.lineTo(9, -23); ctx.lineTo(12, -8); ctx.lineTo(32, -13);
      ctx.closePath(); ctx.fill(); outline(2.1);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(-28, -11); ctx.lineTo(-10, -5); ctx.moveTo(28, -11); ctx.lineTo(10, -5); ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.moveTo(-24, -10); ctx.lineTo(-16, -7); ctx.lineTo(-18, -3); ctx.lineTo(-25, -6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(24, -10); ctx.lineTo(16, -7); ctx.lineTo(18, -3); ctx.lineTo(25, -6); ctx.closePath(); ctx.fill();
      var wbg = ctx.createLinearGradient(-10, 0, 10, 0);
      wbg.addColorStop(0, dark); wbg.addColorStop(0.5, flash ? '#fff' : '#ffd9c9'); wbg.addColorStop(1, body);
      ctx.fillStyle = wbg;
      ctx.beginPath();
      ctx.moveTo(0, 25); ctx.quadraticCurveTo(10, 2, 7, -19); ctx.lineTo(-7, -19);
      ctx.quadraticCurveTo(-10, 2, 0, 25); ctx.closePath(); ctx.fill(); outline(1.8);
      ctx.fillStyle = '#2a0d08';
      ctx.beginPath(); ctx.ellipse(0, 2, 4.6, 8.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ff4d6d';
      ctx.shadowColor = '#ff4d6d'; ctx.shadowBlur = 9;
      ctx.beginPath(); ctx.arc(0, 5, 2.7, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.ellipse(-1.6, -3, 1.4, 3.6, -0.2, 0, TAU); ctx.fill();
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
      enemyFlame(0, -24, e.state === 'dive' ? 52 : 26, t, e.seed);
      var lwg = ctx.createLinearGradient(-26, 0, 26, 0);
      lwg.addColorStop(0, dark); lwg.addColorStop(0.5, body); lwg.addColorStop(1, dark);
      ctx.fillStyle = lwg;
      ctx.beginPath();
      ctx.moveTo(0, 36); ctx.lineTo(-8, 6); ctx.lineTo(-28, -19); ctx.lineTo(-10, -16);
      ctx.lineTo(-6, -27); ctx.lineTo(6, -27); ctx.lineTo(10, -16); ctx.lineTo(28, -19); ctx.lineTo(8, 6);
      ctx.closePath(); ctx.fill(); outline(2.1);
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath(); ctx.moveTo(-25, -17); ctx.lineTo(-17, -15); ctx.lineTo(-19, -10); ctx.lineTo(-26, -12); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(25, -17); ctx.lineTo(17, -15); ctx.lineTo(19, -10); ctx.lineTo(26, -12); ctx.closePath(); ctx.fill();
      var lbg = ctx.createLinearGradient(-8, 0, 8, 0);
      lbg.addColorStop(0, dark); lbg.addColorStop(0.5, flash ? '#fff' : '#fff3d6'); lbg.addColorStop(1, body);
      ctx.fillStyle = lbg;
      ctx.beginPath();
      ctx.moveTo(0, 34); ctx.quadraticCurveTo(7.5, 4, 5, -23); ctx.lineTo(-5, -23);
      ctx.quadraticCurveTo(-7.5, 4, 0, 34); ctx.closePath(); ctx.fill(); outline(1.8);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-2, 26); ctx.quadraticCurveTo(-3.4, 2, -2, -16); ctx.stroke();
      ctx.fillStyle = aiming ? '#ff4d6d' : '#3a2405';
      if (aiming) { ctx.shadowColor = '#ff4d6d'; ctx.shadowBlur = 16; }
      ctx.beginPath(); ctx.arc(0, 6, aiming ? 5.4 + Math.sin(t * 14) * 0.9 : 4.6, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-1.4, 4.4, 1.5, 0, TAU); ctx.fill();
    } else if (e.type === 'bulwark') {
      ctx.rotate(Math.sin(e.t * 0.8) * 0.06);
      enemyFlame(-55, -34, 30, t, e.seed); enemyFlame(55, -34, 30, t, e.seed + 3);
      // side pods first, behind the hull
      [-55, 55].forEach(function (px) {
        var pg = ctx.createLinearGradient(px - 13, 0, px + 13, 0);
        pg.addColorStop(0, dark); pg.addColorStop(0.5, body); pg.addColorStop(1, dark);
        ctx.fillStyle = pg;
        rr(px - 13, -36, 26, 72, 10); ctx.fill(); outline(2);
        ctx.fillStyle = '#ff7ad9';
        ctx.shadowColor = '#ff7ad9'; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(px, 26, 5 + Math.sin(t * 7 + px) * 1.1, 0, TAU); ctx.fill();
        ctx.shadowBlur = 0;
      });
      // armoured hull with bevel highlight and rivets
      var hg = ctx.createLinearGradient(-52, -30, 52, 32);
      hg.addColorStop(0, flash ? '#fff' : '#e6ccff'); hg.addColorStop(0.35, body);
      hg.addColorStop(1, dark);
      ctx.fillStyle = hg;
      rr(-52, -30, 104, 62, 16); ctx.fill(); outline(2.4);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.6;
      rr(-47, -25, 94, 52, 12); ctx.stroke();
      ctx.strokeStyle = 'rgba(20,8,40,0.45)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-52, -2); ctx.lineTo(-24, -2); ctx.moveTo(24, -2); ctx.lineTo(52, -2);
      ctx.moveTo(-30, -30); ctx.lineTo(-30, 32); ctx.moveTo(30, -30); ctx.lineTo(30, 32);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      [[-42, -20], [42, -20], [-42, 22], [42, 22], [-42, 1], [42, 1]].forEach(function (rv) {
        ctx.beginPath(); ctx.arc(rv[0], rv[1], 2.2, 0, TAU); ctx.fill();
      });
      // hazard chevrons along the lower hull edge
      ctx.fillStyle = '#ffd94d';
      for (var hz = -4; hz < 4; hz++) {
        ctx.beginPath();
        ctx.moveTo(hz * 12 - 2, 32); ctx.lineTo(hz * 12 + 4, 24); ctx.lineTo(hz * 12 + 9, 24); ctx.lineTo(hz * 12 + 3, 32);
        ctx.closePath(); ctx.fill();
      }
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
      // danger halo + countdown ring so the kamikaze reads instantly
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var eh = ctx.createRadialGradient(0, 0, 4, 0, 0, 42 + pulse * 12);
      eh.addColorStop(0, 'rgba(255,77,109,' + (0.35 + pulse * 0.3).toFixed(3) + ')');
      eh.addColorStop(1, 'rgba(255,77,109,0)');
      ctx.fillStyle = eh;
      ctx.beginPath(); ctx.arc(0, 0, 42 + pulse * 12, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,120,150,' + (0.5 + pulse * 0.5).toFixed(3) + ')';
      ctx.lineWidth = 2.2; ctx.setLineDash([6, 7]);
      ctx.beginPath(); ctx.arc(0, 0, 27 + pulse * 4, e.t * 3, e.t * 3 + TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.rotate(e.t * 4.4);
      var esg = ctx.createLinearGradient(0, -24, 0, 24);
      esg.addColorStop(0, body); esg.addColorStop(1, dark);
      ctx.fillStyle = esg;
      for (var k = 0; k < 6; k++) {
        ctx.save(); ctx.rotate(k * Math.PI / 3);
        ctx.beginPath(); ctx.moveTo(0, -25); ctx.lineTo(6.5, -6); ctx.lineTo(-6.5, -6); ctx.closePath();
        ctx.fill(); outline(1.6);
        ctx.restore();
      }
      var ecg = ctx.createRadialGradient(-4, -5, 2, 0, 0, 15);
      ecg.addColorStop(0, '#ffffff'); ecg.addColorStop(0.4, '#ffb3c2'); ecg.addColorStop(1, body);
      ctx.fillStyle = ecg;
      ctx.shadowColor = '#ff4d6d'; ctx.shadowBlur = 16 + pulse * 18;
      ctx.beginPath(); ctx.arc(0, 0, 11.5 + pulse * 2.6, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0; outline(1.8);
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, TAU); ctx.fill();
    } else if (e.type === 'ace') {
      ctx.rotate(Math.cos(e.t * 1.15 + e.phase) * 0.42);
      enemyFlame(-7, -24, 34, t, e.seed); enemyFlame(7, -24, 34, t, e.seed + 2);
      var awg = ctx.createLinearGradient(-44, 0, 44, 0);
      awg.addColorStop(0, dark); awg.addColorStop(0.5, body); awg.addColorStop(1, dark);
      ctx.fillStyle = awg;
      ctx.beginPath();
      ctx.moveTo(0, 36); ctx.lineTo(-13, 8); ctx.lineTo(-46, -17); ctx.lineTo(-42, -4);
      ctx.lineTo(-16, -2); ctx.lineTo(-13, -27); ctx.lineTo(13, -27); ctx.lineTo(16, -2);
      ctx.lineTo(42, -4); ctx.lineTo(46, -17); ctx.lineTo(13, 8);
      ctx.closePath(); ctx.fill(); outline(2.2);
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.moveTo(-43, -15); ctx.lineTo(-33, -11); ctx.lineTo(-35, -5); ctx.lineTo(-44, -8); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(43, -15); ctx.lineTo(33, -11); ctx.lineTo(35, -5); ctx.lineTo(44, -8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-40, -13); ctx.lineTo(-16, -1); ctx.moveTo(40, -13); ctx.lineTo(16, -1); ctx.stroke();
      var ag = ctx.createLinearGradient(-14, 0, 14, 0);
      ag.addColorStop(0, dark); ag.addColorStop(0.42, flash ? '#fff' : '#d8f6ff');
      ag.addColorStop(0.6, body); ag.addColorStop(1, dark);
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.moveTo(0, 36); ctx.quadraticCurveTo(11.5, 6, 8, -25); ctx.lineTo(-8, -25);
      ctx.quadraticCurveTo(-11.5, 6, 0, 36); ctx.closePath(); ctx.fill(); outline(1.9);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(-3, 28); ctx.quadraticCurveTo(-5, 2, -3.4, -18); ctx.stroke();
      var acg = ctx.createLinearGradient(0, -8, 0, 16);
      acg.addColorStop(0, '#9fe8ff'); acg.addColorStop(1, '#06283d');
      ctx.fillStyle = acg;
      ctx.beginPath(); ctx.ellipse(0, 4, 5.2, 11.5, 0, 0, TAU); ctx.fill(); outline(1.3);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.ellipse(-1.8, -1, 1.6, 4.6, -0.2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.shadowColor = '#ffd94d'; ctx.shadowBlur = 8;
      ctx.font = '900 14px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, -15); ctx.shadowBlur = 0;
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
    ctx.strokeStyle = 'rgba(6,4,20,0.9)'; ctx.lineWidth = 3.4; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, R * 0.88); ctx.lineTo(-R * 0.5, R * 0.3); ctx.lineTo(-R * 1.02, -R * 0.32);
    ctx.moveTo(0, R * 0.88); ctx.lineTo(R * 0.5, R * 0.3); ctx.lineTo(R * 1.02, -R * 0.32);
    ctx.stroke();
    // hull panel lines + rivet rows
    ctx.strokeStyle = 'rgba(0,0,0,0.32)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-R * 0.52, R * 0.3); ctx.lineTo(0, R * 0.1); ctx.lineTo(R * 0.52, R * 0.3);
    ctx.moveTo(-R * 0.4, -R * 0.78); ctx.lineTo(-R * 0.3, R * 0.05);
    ctx.moveTo(R * 0.4, -R * 0.78); ctx.lineTo(R * 0.3, R * 0.05);
    ctx.moveTo(-R * 0.72, -R * 0.44); ctx.lineTo(R * 0.72, -R * 0.44);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (var rv2 = -3; rv2 <= 3; rv2++) {
      if (!rv2) continue;
      ctx.beginPath(); ctx.arc(rv2 * R * 0.19, -R * 0.52, 2.6, 0, TAU); ctx.fill();
    }
    // running lights marching along the wing edges
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var li = 0; li < 6; li++) {
      var lf = li / 5, lit = Math.floor(t * 3 + li) % 2 === 0;
      [-1, 1].forEach(function (side) {
        var lx2 = side * (R * 0.52 + (R * 1.06 - R * 0.52) * lf);
        var ly2 = R * 0.3 + (-R * 0.34 - R * 0.3) * lf;
        ctx.fillStyle = lit ? def.accent : 'rgba(255,255,255,0.25)';
        ctx.shadowColor = def.accent; ctx.shadowBlur = lit ? 12 : 0;
        ctx.beginPath(); ctx.arc(lx2, ly2, 3.6, 0, TAU); ctx.fill();
      });
    }
    ctx.restore(); ctx.shadowBlur = 0;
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
      var len = b.lance ? 58 : 34, wid = b.lance ? 10 : 6.4;
      var g = ctx.createLinearGradient(-len, 0, 8, 0);
      g.addColorStop(0, 'rgba(77,216,255,0)');
      g.addColorStop(0.55, b.lance ? 'rgba(255,160,60,0.75)' : 'rgba(60,160,255,0.7)');
      g.addColorStop(0.85, b.lance ? 'rgba(255,217,77,0.95)' : 'rgba(140,235,255,0.95)');
      g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(-len / 2 + 5, 0, len / 2, wid / 2, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(2, 0, b.lance ? 9 : 6, wid * 0.26, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    for (i = 0; i < S.eBullets.length; i++) {
      b = S.eBullets[i];
      var pulse = 1 + Math.sin(b.t * 16) * 0.16;
      var halo = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.r * 2.3 * pulse);
      halo.addColorStop(0, 'rgba(255,120,160,0.55)');
      halo.addColorStop(0.5, 'rgba(255,77,109,0.28)');
      halo.addColorStop(1, 'rgba(255,77,109,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 2.3 * pulse, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ff2e63';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * pulse, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,190,210,0.9)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * pulse, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(b.x - b.r * 0.18, b.y - b.r * 0.18, b.r * 0.46, 0, TAU); ctx.fill();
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
    // smoke first (normal blending, behind the fire)
    S.particles.forEach(function (pt) {
      if (pt.kind !== 'smoke') return;
      var f = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = f * 0.34;
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * (1.7 - f * 0.9), 0, TAU); ctx.fill();
      ctx.restore();
    });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    S.particles.forEach(function (pt) {
      var f = Math.max(0, pt.life / pt.maxLife);
      if (pt.kind === 'smoke') return;
      if (pt.kind === 'ring') {
        var r = (1 - f) * (pt.maxR || 80) + 8;
        ctx.globalAlpha = f * 0.85;
        ctx.strokeStyle = pt.color; ctx.lineWidth = 2 + f * 6;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, TAU); ctx.stroke();
        ctx.globalAlpha = f * 0.4; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, r * 0.72, 0, TAU); ctx.stroke();
      } else if (pt.kind === 'flash') {
        var fr = pt.size * (1.25 - f * 0.55);
        var fg = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, fr);
        fg.addColorStop(0, 'rgba(255,255,255,' + (0.95 * f).toFixed(3) + ')');
        fg.addColorStop(0.4, pt.color);
        fg.addColorStop(1, 'rgba(255,140,60,0)');
        ctx.globalAlpha = Math.min(1, f * 1.5);
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, fr, 0, TAU); ctx.fill();
      } else if (pt.kind === 'streak') {
        ctx.globalAlpha = f;
        ctx.strokeStyle = pt.color; ctx.lineWidth = pt.size;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - pt.vx * 0.045, pt.y - pt.vy * 0.045);
        ctx.stroke();
      } else if (pt.kind === 'debris') {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate((pt.rot || 0) + (pt.maxLife - pt.life) * (pt.vr || 6));
        ctx.globalAlpha = Math.min(1, f * 1.8);
        ctx.fillStyle = pt.color;
        var ds = pt.size;
        ctx.fillRect(-ds, -ds * 0.42, ds * 2, ds * 0.84);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(-ds, -ds * 0.42, ds * 2, 1.6);
        ctx.restore();
      } else {
        ctx.globalAlpha = f;
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * (pt.kind === 'flame' ? f : 1), 0, TAU); ctx.fill();
        if (pt.kind === 'flame') {
          ctx.globalAlpha = f * 0.55;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * f * 0.45, 0, TAU); ctx.fill();
        }
      }
    });
    ctx.restore();
    ctx.globalAlpha = 1;
    // floaters pop in with overshoot, dark outline, then drift and fade
    S.floaters.forEach(function (fl) {
      var f = 1 - fl.t / fl.life;
      var pop = 1 + 0.85 * Math.exp(-fl.t * 9) * Math.cos(fl.t * 16);
      var size = (fl.big ? 31 : 20) * Math.max(0.6, pop);
      ctx.save(); ctx.globalAlpha = Math.min(1, f * 1.7);
      ctx.font = '900 ' + size + 'px "Segoe UI", "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, size * 0.16);
      ctx.strokeStyle = 'rgba(4,8,30,0.9)';
      ctx.strokeText(fl.text, fl.x, fl.y);
      ctx.shadowColor = fl.color; ctx.shadowBlur = fl.big ? 20 : 12;
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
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
    // banner — slams in with a scale pop and gold rules top and bottom
    if (S.banner && S.bannerT > 0) {
      var a = Math.min(1, S.bannerT / 0.5, (2.8 - S.bannerT) / 0.35 + 0.2);
      var bAge = 2.8 - S.bannerT;
      var bPop = 1 + 0.35 * Math.exp(-bAge * 6);
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, a));
      var bGrad = ctx.createLinearGradient(0, H * 0.28, 0, H * 0.28 + 148);
      bGrad.addColorStop(0, 'rgba(4,8,28,0)');
      bGrad.addColorStop(0.25, 'rgba(4,8,28,0.62)');
      bGrad.addColorStop(0.75, 'rgba(4,8,28,0.62)');
      bGrad.addColorStop(1, 'rgba(4,8,28,0)');
      ctx.fillStyle = bGrad;
      ctx.fillRect(0, H * 0.28, W, 148);
      ctx.fillStyle = '#ffd94d';
      ctx.fillRect(W / 2 - 330, H * 0.28 + 22, 660, 3);
      ctx.fillRect(W / 2 - 330, H * 0.28 + 126, 660, 3);
      glowText(S.banner.big, W / 2, H * 0.28 + 68, Math.round(60 * bPop), '#ffffff', '#4dd8ff', 'center', 900, 3);
      text(S.banner.small, W / 2, H * 0.28 + 108, 22, '#ffe9a8', 'center', 800, 1);
      ctx.restore();
    }
    // first-flight tutorial: big pulsing coach card with key caps and
    // step dots — impossible to miss, retires itself step by step.
    if (!S.tutorialDone && S.screen === 'playing') {
      var steps = [
        ['WASD / DRAG', 'MOVE — your guns fire on their own. Steer, dodge, hunt!'],
        ['SHIFT / TAP', 'BARREL ROLL — roll straight through bullets, unharmed!'],
        ['SPACE', 'NOVA BOMB — clear the whole sky. Graze bullets for bonus!']
      ];
      var step = steps[Math.min(2, S.tutorial)];
      var tx = W / 2 - 470, ty = H - 142, tw = 940, th = 62;
      ctx.save();
      ctx.shadowColor = '#ffd94d';
      ctx.shadowBlur = 18 + 12 * Math.sin(t * 5);
      ctx.fillStyle = 'rgba(8,14,44,0.88)';
      rr(tx, ty, tw, th, 16); ctx.fill();
      ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.6;
      rr(tx, ty, tw, th, 16); ctx.stroke();
      ctx.restore();
      // bouncing pointer above the card
      var bounce = Math.abs(Math.sin(t * 4.4)) * 9;
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.moveTo(W / 2 - 13, ty - 22 - bounce);
      ctx.lineTo(W / 2 + 13, ty - 22 - bounce);
      ctx.lineTo(W / 2, ty - 6 - bounce);
      ctx.closePath(); ctx.fill();
      // step badge + key cap
      ctx.fillStyle = '#ffd94d';
      rr(tx + 18, ty + 13, 92, 36, 10); ctx.fill();
      text('STEP ' + (Math.min(2, S.tutorial) + 1) + '/3', tx + 64, ty + 32, 17, '#3a2803', 'center', 900);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      rr(tx + 122, ty + 11, 168, 40, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.8;
      rr(tx + 122, ty + 11, 168, 40, 9); ctx.stroke();
      text(step[0], tx + 206, ty + 32, 18, '#ffffff', 'center', 900, 0.5);
      text(step[1], tx + 310, ty + 32, 20.5, '#ffe9a8', 'left', 800);
      for (var dot = 0; dot < 3; dot++) {
        ctx.fillStyle = dot <= S.tutorial ? '#ffd94d' : 'rgba(255,255,255,0.3)';
        ctx.beginPath(); ctx.arc(tx + tw - 66 + dot * 24, ty + 32, dot === S.tutorial ? 7 : 5, 0, TAU); ctx.fill();
      }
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
    // darkened crown so the masthead punches through the aurora
    var crown = ctx.createLinearGradient(0, 0, 0, 360);
    crown.addColorStop(0, 'rgba(2,6,26,0.55)');
    crown.addColorStop(1, 'rgba(2,6,26,0)');
    ctx.fillStyle = crown; ctx.fillRect(0, 0, W, 360);
    // light rays fanning from behind the hero ship
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var heroX = W / 2 + Math.sin(t * 0.7) * 24, heroY = 462 + Math.sin(t * 1.6) * 9;
    var halo = ctx.createRadialGradient(heroX, heroY, 10, heroX, heroY, 300);
    halo.addColorStop(0, 'rgba(160,235,255,0.50)');
    halo.addColorStop(0.35, 'rgba(77,216,255,0.20)');
    halo.addColorStop(1, 'rgba(77,216,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(heroX, heroY, 300, 0, TAU); ctx.fill();
    ctx.translate(heroX, heroY);
    for (var ray = 0; ray < 12; ray++) {
      ctx.save();
      ctx.rotate(ray * TAU / 12 + t * 0.05);
      ctx.fillStyle = 'rgba(159,232,255,' + (0.05 + 0.03 * Math.sin(t * 2 + ray)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(330, -16); ctx.lineTo(330, 16);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    // contrails streaming off the escorts
    ctx.save();
    ctx.lineCap = 'round';
    [[-228, '#8aff6e'], [228, '#ffb84d'], [0, '#4dd8ff']].forEach(function (c, ci) {
      var cxp = W / 2 + c[0] + Math.sin(t * 0.7 + ci) * 20;
      var cyp = (ci === 2 ? heroY + 84 : 556);
      var cg2 = ctx.createLinearGradient(0, cyp, 0, cyp + 120);
      cg2.addColorStop(0, 'rgba(255,255,255,0.55)');
      cg2.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = cg2; ctx.lineWidth = ci === 2 ? 9 : 6;
      ctx.beginPath(); ctx.moveTo(cxp, cyp);
      ctx.quadraticCurveTo(cxp + Math.sin(t * 2 + ci) * 16, cyp + 62, cxp - Math.sin(t * 0.7 + ci) * 30, cyp + 122);
      ctx.stroke();
    });
    ctx.restore();
    // hero ship close-up + escorts cruising the dawn
    drawJet(W / 2 - 228 + Math.sin(t * 0.7 + 1) * 18, 508, 0.95, 0.2, '#8aff6e', '#1d5c2e', t, false);
    drawJet(W / 2 + 228 + Math.sin(t * 0.7 + 2) * 18, 508, 0.95, -0.2, '#ffb84d', '#8a5410', t, false);
    drawJet(heroX, heroY, 2.05, Math.sin(t * 0.7) * 0.26, '#4dd8ff', '#144a75', t, true);
    // masthead: layered glow, gradient face, hard shadow for punch
    text('✦  A U R O R A   S Q U A D R O N  ✦', W / 2, 86, 22, '#9fe8ff', 'center', 800, 4);
    ctx.save();
    ctx.font = '900 146px "Segoe UI", "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    try { ctx.letterSpacing = '8px'; } catch (e) {}
    ctx.shadowColor = '#4dd8ff'; ctx.shadowBlur = 46;
    ctx.fillStyle = 'rgba(77,216,255,0.85)';
    ctx.fillText('SKYLANCE', W / 2, 172);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(3,10,36,0.9)';
    ctx.fillText('SKYLANCE', W / 2 + 4, 178);
    var tg = ctx.createLinearGradient(0, 100, 0, 245);
    tg.addColorStop(0, '#ffffff');
    tg.addColorStop(0.45, '#bfe9ff');
    tg.addColorStop(0.72, '#4dd8ff');
    tg.addColorStop(1, '#ff7ad9');
    ctx.fillStyle = tg;
    ctx.fillText('SKYLANCE', W / 2, 172);
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.strokeText('SKYLANCE', W / 2, 172);
    try { ctx.letterSpacing = '0px'; } catch (e) {}
    ctx.restore();
    var ug = ctx.createLinearGradient(W / 2 - 380, 0, W / 2 + 380, 0);
    ug.addColorStop(0, 'rgba(77,216,255,0)'); ug.addColorStop(0.5, '#ffd94d'); ug.addColorStop(1, 'rgba(255,122,217,0)');
    ctx.fillStyle = ug; rr(W / 2 - 380, 250, 760, 6, 3); ctx.fill();
    glowText('Three skies. Five hunters. One lance against the storm.', W / 2, 286, 24, '#ffffff', '#2a6adf', 'center', 700);
    // feature chips — the hook, readable at thumbnail size
    var chips = [['⟳ ROLL · GRAZE · CHAIN ×8', '#4dd8ff'], ['⚔ 3 PHASE-SHIFTING BOSSES', '#ff7ad9'], ['◆ 5-LEVEL LANCE CANNON', '#ffd94d']];
    var chipW = [308, 316, 292], chipX = W / 2 - (308 + 316 + 292 + 32) / 2;
    chips.forEach(function (chip, i) {
      ctx.fillStyle = 'rgba(5,12,38,0.72)';
      rr(chipX, 312, chipW[i], 38, 19); ctx.fill();
      ctx.strokeStyle = chip[1]; ctx.lineWidth = 1.8;
      rr(chipX, 312, chipW[i], 38, 19); ctx.stroke();
      text(chip[0], chipX + chipW[i] / 2, 332, 16.5, '#ffffff', 'center', 900, 0.5);
      chipX += chipW[i] + 16;
    });
    if (S.best > 0) text('★ BEST  ' + String(S.best).padStart(8, '0'), W / 2, 372, 18, '#ffd94d', 'center', 900, 2);
    // pulsing launch call-to-action
    ctx.save();
    ctx.shadowColor = '#4dd8ff';
    ctx.shadowBlur = 26 + 16 * Math.sin(t * 4.2);
    ctx.strokeStyle = 'rgba(159,232,255,0.9)'; ctx.lineWidth = 3;
    rr(W / 2 - 196, 590, 392, 84, 20); ctx.stroke();
    ctx.restore();
    button('start', W / 2 - 190, 596, 380, 72, '▶  LAUNCH', 'Stage 1 · Dawn Coast — guns auto-fire', '#4dd8ff', hover);
    button('select', W / 2 - 392, 596, 182, 72, 'STAGES', 'pick your sky', '#8aff6e', hover);
    button('help', W / 2 + 210, 596, 182, 72, 'HOW TO FLY', 'controls & rules', '#ffb84d', hover);
    panel(W / 2 - 452, 692, 904, 40, 0.55);
    text('WASD / arrows / drag to fly · SHIFT barrel-roll · SPACE nova bomb · P pause · M mute',
      W / 2, 713, 17.5, '#eaf4ff', 'center', 700);
    text('Pure Canvas + WebAudio · no libraries · plays offline', W / 2, 756, 14, 'rgba(190,218,250,0.75)', 'center', 600);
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
    // pseudo-3D projection layer: terrain deck, faceted ranges,
    // light gates, star streaks and aircraft shadows (three.js)
    if (SKY.Three) SKY.Three.draw(ctx, W, H, t, scroll, S, stage);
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
