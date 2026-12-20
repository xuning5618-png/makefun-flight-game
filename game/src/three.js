// SKYLANCE 3D — a real-time pseudo-3D projection layer for the
// Aurora Squadron shooter. Everything here is computed from a simple
// pinhole camera: world points (x, y, z) are projected with
// screen = centre + focal * (x, y) / z, so the terrain grid, mountain
// ranges, light gates and star streaks all rush toward the viewer
// with true perspective foreshortening, FOV speed feel and depth fog.
// Pure Canvas 2D, no libraries, no assets. Drawn between the sky and
// the aircraft so gameplay stays perfectly readable on top.
'use strict';
var SKY = window.SKY || (window.SKY = {});

SKY.Three = (function () {
  var TAU = Math.PI * 2;

  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  // Pinhole projection. Camera sits at height CAM_H above the terrain
  // plane, looking slightly down; horizon lands at H * 0.40.
  function projector(W, H, sway) {
    var cx = W / 2 + sway, horizon = H * 0.40, focal = H * 0.98, camH = 2.35;
    return {
      cx: cx, horizon: horizon,
      // world: x right, y up from ground, z away from camera (>0)
      p: function (x, y, z) {
        var s = focal / Math.max(0.35, z);
        return { x: cx + x * s, y: horizon + (camH - y) * s, s: s };
      }
    };
  }

  // Translucent perspective terrain: longitudinal rails converging to
  // the vanishing point plus transverse rungs that accelerate as they
  // approach — the classic synthwave flight deck, tinted per stage.
  function drawTerrain(ctx, W, H, P, scroll, stage) {
    var zNear = 1.15, zFar = 26;
    ctx.save();
    // ground wash below the horizon, fading into depth fog
    var g = ctx.createLinearGradient(0, P.horizon, 0, H);
    g.addColorStop(0, 'rgba(10,16,48,0.05)');
    g.addColorStop(0.45, 'rgba(8,20,58,0.34)');
    g.addColorStop(1, 'rgba(4,10,38,0.62)');
    ctx.fillStyle = g;
    ctx.fillRect(0, P.horizon, W, H - P.horizon);
    ctx.globalCompositeOperation = 'lighter';
    // longitudinal rails
    for (var i = -9; i <= 9; i++) {
      var a = P.p(i * 1.35, 0, zFar), b = P.p(i * 1.35, 0, zNear);
      var centre = i === 0;
      ctx.strokeStyle = centre ? 'rgba(255,214,120,0.55)'
        : 'rgba(77,216,255,' + (0.34 - Math.abs(i) * 0.024).toFixed(3) + ')';
      ctx.lineWidth = centre ? 3 : 1.6;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // transverse rungs, phase driven by scroll so the deck streams by
    var phase = (scroll * 0.016) % 1;
    for (var r = 0; r < 22; r++) {
      var z = zNear + Math.pow((r + phase) / 22, 1.65) * (zFar - zNear);
      var l = P.p(-12.2, 0, z), rr2 = P.p(12.2, 0, z);
      var fade = Math.max(0, 1 - z / zFar);
      ctx.strokeStyle = 'rgba(120,240,255,' + (0.10 + fade * 0.42).toFixed(3) + ')';
      ctx.lineWidth = 1 + fade * 2.6;
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(rr2.x, rr2.y); ctx.stroke();
      // runway edge lights riding the outer rails
      [-8.1, 8.1].forEach(function (ex) {
        var e = P.p(ex, 0, z);
        ctx.fillStyle = 'rgba(255,180,90,' + (0.25 + fade * 0.7).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(e.x, e.y, 1.2 + fade * 3.4, 0, TAU); ctx.fill();
      });
    }
    ctx.restore();
  }

  // Faceted 3D mountain ranges flanking the flight corridor. Each
  // ridge row is a strip of projected peaks with two-tone shading
  // (lit face / shadow face) and snow caps, scrolling toward camera.
  function drawMountains(ctx, W, H, P, scroll, t) {
    var rows = 9, phase = (scroll * 0.008) % 1;
    for (var side = -1; side <= 1; side += 2) {
      for (var r = rows - 1; r >= 0; r--) {
        var z = 2.2 + Math.pow((r + phase) / rows, 1.5) * 24;
        var seed = Math.floor(scroll * 0.008) + r;
        var baseX = side * (7.4 + hash(seed * 3 + side) * 2.4);
        var peakH = 1.5 + hash(seed * 7 + side * 13) * 2.6;
        var peak = P.p(baseX, peakH, z);
        var footL = P.p(baseX - side * 2.6, 0, z);
        var footR = P.p(baseX + side * 3.4, 0, z);
        var fog = Math.min(1, z / 26);
        // shadow face
        ctx.fillStyle = 'rgba(' + Math.round(16 + fog * 40) + ',' +
          Math.round(26 + fog * 44) + ',' + Math.round(66 + fog * 60) + ',0.92)';
        ctx.beginPath();
        ctx.moveTo(footL.x, footL.y); ctx.lineTo(peak.x, peak.y);
        ctx.lineTo(footR.x, footR.y); ctx.closePath(); ctx.fill();
        // lit face toward the corridor
        var mid = P.p(baseX - side * 0.4, peakH * 0.42, z);
        ctx.fillStyle = 'rgba(' + Math.round(52 + fog * 50) + ',' +
          Math.round(96 + fog * 60) + ',' + Math.round(150 + fog * 60) + ',0.88)';
        ctx.beginPath();
        ctx.moveTo(peak.x, peak.y); ctx.lineTo(mid.x, mid.y);
        ctx.lineTo(footL.x, footL.y); ctx.closePath(); ctx.fill();
        // snow cap + aurora rim light on the peak
        var capL = P.p(baseX - side * 0.55, peakH * 0.80, z);
        var capR = P.p(baseX + side * 0.7, peakH * 0.78, z);
        ctx.fillStyle = 'rgba(235,250,255,' + (0.95 - fog * 0.55).toFixed(3) + ')';
        ctx.beginPath();
        ctx.moveTo(peak.x, peak.y); ctx.lineTo(capL.x, capL.y);
        ctx.lineTo(capR.x, capR.y); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(110,255,205,' + (0.5 - fog * 0.38).toFixed(3) + ')';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(peak.x, peak.y); ctx.lineTo(footL.x, footL.y); ctx.stroke();
      }
    }
  }

  // Glowing light gates the squadron threads through: projected
  // ellipses that swell as they pass the camera, banking with sway.
  function drawGates(ctx, W, H, P, scroll, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 4; i++) {
      var cyc = ((scroll * 0.0045 + i * 0.25) % 1);
      var z = 3 + Math.pow(1 - cyc, 1.7) * 23;
      var gx = Math.sin(i * 2.1 + Math.floor(scroll * 0.0045)) * 2.6;
      var c = P.p(gx, 2.35, z);
      var rad = 2.05 * c.s;
      var fade = Math.sin(Math.min(1, cyc * 1.15) * Math.PI);
      var cols = ['77,216,255', '255,122,217', '110,255,205', '255,214,120'];
      ctx.strokeStyle = 'rgba(' + cols[i] + ',' + (fade * 0.75).toFixed(3) + ')';
      ctx.lineWidth = 2 + fade * 5;
      ctx.shadowColor = 'rgba(' + cols[i] + ',0.9)';
      ctx.shadowBlur = 18 * fade;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rad, rad * 0.82, 0, 0, TAU);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,' + (fade * 0.5).toFixed(3) + ')';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rad * 0.94, rad * 0.77, 0, 0, TAU);
      ctx.stroke();
      // orbiting beacon dots on the ring
      for (var d = 0; d < 6; d++) {
        var ang = t * 1.6 + d * TAU / 6 + i;
        var bx = c.x + Math.cos(ang) * rad, by = c.y + Math.sin(ang) * rad * 0.82;
        ctx.fillStyle = 'rgba(255,255,255,' + (fade * 0.9).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(bx, by, 1.6 + fade * 2.6, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  // Radial star streaks: particles in a 3D shell streaming past the
  // camera, stretched along their velocity — pure FOV speed feel.
  function drawStarStreaks(ctx, W, H, P, scroll, t, speedMul) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var i = 0; i < 90; i++) {
      var cyc = (hash(i * 3 + 1) + scroll * 0.0016 * speedMul) % 1;
      var z = 1.4 + Math.pow(1 - cyc, 2.1) * 30;
      var x = (hash(i * 5 + 2) - 0.5) * 26;
      var y = hash(i * 7 + 3) * 7.5;
      var a = P.p(x, y, z), b = P.p(x, y, z + 0.55 + speedMul * 0.5);
      if (a.x < -60 || a.x > W + 60 || a.y < -60 || a.y > H + 60) continue;
      var fade = Math.sin(Math.min(1, cyc * 1.2) * Math.PI);
      ctx.strokeStyle = 'rgba(190,235,255,' + (fade * 0.75).toFixed(3) + ')';
      ctx.lineWidth = 0.8 + fade * 2.0;
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(a.x, a.y); ctx.stroke();
    }
    ctx.restore();
  }

  // Soft projected shadows + altitude tethers under every aircraft,
  // anchoring the 2D sprites into the 3D space below them.
  function drawShadows(ctx, W, H, P, S) {
    function shadow(x, y, r, alpha) {
      var gy = Math.min(H - 26, y + 120 + (y / H) * 90);
      var g = ctx.createRadialGradient(x, gy, 2, x, gy, r);
      g.addColorStop(0, 'rgba(2,6,26,' + alpha + ')');
      g.addColorStop(1, 'rgba(2,6,26,0)');
      ctx.fillStyle = g;
      ctx.save(); ctx.translate(x, gy); ctx.scale(1, 0.30); ctx.translate(-x, -gy);
      ctx.beginPath(); ctx.arc(x, gy, r, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(120,220,255,0.16)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 7]);
      ctx.beginPath(); ctx.moveTo(x, y + r * 0.5); ctx.lineTo(x, gy); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (S.enemies) S.enemies.forEach(function (e) { shadow(e.x, e.y, 34, 0.42); });
    if (S.boss) shadow(S.boss.x, S.boss.y, 120, 0.5);
    if (S.player && !S.player.dead &&
        (S.screen === 'playing' || S.screen === 'paused' || S.screen === 'upgrade'))
      shadow(S.player.x, S.player.y, 46, 0.55);
  }

  // Title-screen 3D badge so the upgrade is visible in screenshot one.
  function drawBadge(ctx, W, H, t) {
    var label = '◆ 3D AURORA OVERDRIVE ◆';
    ctx.save();
    ctx.font = '800 21px "Segoe UI", Arial, sans-serif';
    var w = ctx.measureText(label).width + 44, x = W / 2 - w / 2, y = 34;
    var pulse = 0.72 + 0.28 * Math.sin(t * 3.2);
    ctx.fillStyle = 'rgba(6,14,44,0.78)';
    ctx.strokeStyle = 'rgba(110,255,205,' + pulse.toFixed(3) + ')';
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(77,216,255,0.9)'; ctx.shadowBlur = 16 * pulse;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y - 19, w, 38, 19); else ctx.rect(x, y - 19, w, 38);
    ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#c9fff0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, W / 2, y + 1);
    ctx.restore();
  }

  // Entry point called by the renderer right after the sky.
  function draw(ctx, W, H, t, scroll, S, stage) {
    var playing = S.screen === 'playing';
    var speedMul = playing ? 1 : 0.35;
    var sway = S.player ? (S.player.x - W / 2) * -0.055 : Math.sin(t * 0.3) * 16;
    var P = projector(W, H, sway);
    drawMountains(ctx, W, H, P, scroll, t);
    drawTerrain(ctx, W, H, P, scroll, stage);
    drawGates(ctx, W, H, P, scroll, t);
    drawStarStreaks(ctx, W, H, P, scroll, t, speedMul);
    if (S.screen !== 'title') drawShadows(ctx, W, H, P, S);
    if (S.screen === 'title') drawBadge(ctx, W, H, t);
  }

  return { draw: draw, projector: projector };
})();
