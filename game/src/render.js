// TUMBLEWORKS renderer: draws the world on the canvas — sky, ground, the
// star line, every body, the placement ghost, particles and banners.
'use strict';

function drawGame(ctx, game, view) {
  const W = game.width, H = game.height, world = game.world;
  const shake = world.shake > 0 ? (game.rng() - 0.5) * world.shake : 0;
  ctx.save();
  ctx.translate(shake, 0);

  // Sky: bright daytime gradient, sun, clouds and green hills — the
  // daytime look the strongest entries share (readable at a glance).
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#6fb7ec');
  sky.addColorStop(0.55, '#a8d8f5');
  sky.addColorStop(1, '#dff2fd');
  ctx.fillStyle = sky;
  ctx.fillRect(-10, -10, W + 20, H + 20);

  // Sun with a soft halo, top right.
  ctx.save();
  ctx.fillStyle = 'rgba(255, 236, 140, 0.45)';
  ctx.beginPath();
  ctx.arc(1120, 92, 66, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffdf4d';
  ctx.beginPath();
  ctx.arc(1120, 92, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Clouds.
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  for (const [cx, cy, s] of [[180, 110, 1], [520, 70, 0.8], [830, 150, 1.1], [180, 250, 0.7], [1080, 260, 0.75]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 34 * s, cy + 8 * s, 34 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 36 * s, cy + 8 * s, 36 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Green hills on the horizon, just above the ground line.
  ctx.save();
  ctx.fillStyle = '#7cc35f';
  ctx.beginPath();
  ctx.ellipse(280, world.groundY + 42, 520, 92, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#68b356';
  ctx.beginPath();
  ctx.ellipse(1020, world.groundY + 46, 460, 76, 0, Math.PI, 0);
  ctx.fill();
  ctx.restore();

  // Faint construction grid.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y <= H; y += 80) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();

  // The golden star line: build above it to win.
  ctx.save();
  ctx.strokeStyle = '#e8a800';
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, STAR_Y);
  ctx.lineTo(W, STAR_Y);
  ctx.stroke();
  ctx.setLineDash([]);
  drawStar(ctx, 70, STAR_Y, 26, '#ffb700');
  drawStar(ctx, W - 70, STAR_Y, 26, '#ffb700');
  ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
  const label = '★ STAR LINE — BUILD ABOVE IT ★';
  const lw = ctx.measureText(label).width + 28;
  ctx.fillStyle = 'rgba(20, 26, 40, 0.6)';
  roundRect(ctx, W / 2 - lw / 2, STAR_Y - 34, lw, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.textAlign = 'center';
  ctx.fillText(label, W / 2, STAR_Y - 12);
  ctx.restore();

  // Ground: grass strip over brown dirt.
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(0, world.groundY, W, H - world.groundY);
  ctx.fillStyle = '#58b368';
  ctx.fillRect(0, world.groundY, W, 10);
  ctx.fillStyle = '#6f4525';
  for (let x = 20; x < W; x += 90) {
    ctx.fillRect(x, world.groundY + 24, 46, 6);
  }

  // Bodies.
  for (const b of world.bodies) {
    if (b.fixed && b.y > world.groundY) continue; // hide the floor body itself
    drawBody(ctx, b);
  }

  // Explosion rings.
  for (const f of game.flashes) {
    ctx.strokeStyle = 'rgba(255, 120, 40, ' + Math.max(0, f.life * 1.6) + ')';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Debris particles.
  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // Placement ghost.
  if (view && view.ghost && view.ghost.tool !== 'grab' && view.ghost.tool !== 'erase' && view.ghost.tool !== 'bomb') {
    drawGhost(ctx, view.ghost);
  }
  if (view && view.ghost && view.ghost.tool === 'bomb') {
    ctx.strokeStyle = 'rgba(255, 80, 40, 0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(view.ghost.x, view.ghost.y, 170, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();

  // Goal banner: high in the sky, above the star line, so it never
  // covers the tower that earned it.
  if (game.goalReached) {
    ctx.save();
    ctx.fillStyle = 'rgba(20, 26, 40, 0.82)';
    roundRect(ctx, W / 2 - 320, 96, 640, 110, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    roundRect(ctx, W / 2 - 320, 96, 640, 110, 16);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 44px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('★ GOAL REACHED! ★', W / 2, 144);
    ctx.fillStyle = '#e8ecf4';
    ctx.font = '20px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('Your tower touched the star line — height ' + Math.round(game.maxHeight / 50) + ' m', W / 2, 180);
    ctx.restore();
  }

  // Transient message.
  if (game.message && world.time - game.messageAt < 4) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = 'rgba(20, 26, 40, 0.8)';
    const w = ctx.measureText(game.message).width + 30;
    roundRect(ctx, W / 2 - w / 2, H - 96, w, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#7dd8ff';
    ctx.fillText(game.message, W / 2, H - 72);
    ctx.restore();
  }

  // Paused stamp (hidden in staged screenshot mode).
  if (game.paused && !game.shotMode) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 210, 62, 0.95)';
    ctx.font = 'bold 34px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('❚❚ PAUSED — press Space', W / 2, 120);
    ctx.restore();
  }
}

function drawStar(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(ang) * rad, py = y + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  if (b.shape === 'circle') {
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Hub + spoke so rolling reads clearly.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, b.r * 0.22), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(b.r * 0.8, 0);
    ctx.stroke();
    if (b.label === 'wheel') {
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.62, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = b.color;
    roundRect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 3;
    roundRect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 5);
    ctx.stroke();
    // Bolt dots so boxes read as parts, not flat color.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    const bx = Math.min(b.w / 2 - 9, 14), by = Math.min(b.h / 2 - 9, 9);
    if (b.w > 30 && b.h > 24) {
      for (const [sx, sy] of [[-bx, -by], [bx, -by], [-bx, by], [bx, by]]) {
        ctx.beginPath();
        ctx.arc(sx, sy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (b.label === 'plank' || b.label === 'domino') {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-b.w / 2 + 8, 0);
      ctx.lineTo(b.w / 2 - 8, 0);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Translucent preview of the part about to be placed.
function drawGhost(ctx, g) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(g.x, g.y);
  ctx.rotate(g.angle);
  ctx.fillStyle = '#1f7fc4';
  if (g.tool === 'ball') {
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();
  } else if (g.tool === 'plank') {
    roundRect(ctx, -65, -7, 130, 14, 4);
    ctx.fill();
  } else if (g.tool === 'wheel') {
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fill();
  } else {
    roundRect(ctx, -23, -23, 46, 46, 5);
    ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = '#1f7fc4';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(g.x, g.y, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
