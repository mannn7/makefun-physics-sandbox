// TUMBLEWORKS world: spawning, preset scenes, the star-line goal and score.
// Everything deterministic: presets build from a seeded rng, never Math.random.
'use strict';

const STAR_Y = 320;          // the golden star line: build above it to win
const COLORS = {
  box: ['#ff9f43', '#e17055', '#fdcb6e', '#e84393', '#00b894'],
  ball: ['#74b9ff', '#a29bfe', '#fd79a8', '#55efc4', '#ffeaa7'],
  plank: ['#d63031', '#6c5ce7', '#00cec9', '#fdcb6e', '#0984e3'],
  wheel: ['#2d3436', '#636e72', '#b2bec3', '#d63031'],
};

const PRESETS = ['Tower', 'Bridge', 'Dominoes', 'Pyramid'];

// The game state object shared by render/input/main.
function makeGame(width, height) {
  return {
    width, height,
    world: makeWorld(width, height),
    rng: makeRng(20261129),
    paused: false,
    goalReached: false,
    goalAt: 0,
    goalHold: 0,
    maxHeight: 0,        // px above the ground, best so far
    toppled: 0,          // bodies that fell off the ground line
    partsPlaced: 0,
    quakes: 0,
    bombs: 0,
    particles: [],       // visual debris {x,y,vx,vy,life,color,size}
    flashes: [],         // explosion rings {x,y,r,life}
    presetIndex: 0,
    message: '',
    messageAt: 0,
  };
}

function spawnBox(game, x, y, angle) {
  const rng = game.rng;
  const w = 34 + rng() * 26, h = 34 + rng() * 26;
  const b = makeBody({
    shape: 'box', x, y, w, h, angle: angle || 0,
    color: pick(rng, COLORS.box), label: 'box',
    restitution: 0.1, friction: 0.6,
  });
  game.world.bodies.push(b);
  wakeNear(game.world, x, y, 160);
  game.partsPlaced++;
  return b;
}

function spawnBall(game, x, y) {
  const rng = game.rng;
  const r = 14 + rng() * 14;
  const b = makeBody({
    shape: 'circle', x, y, r,
    color: pick(rng, COLORS.ball), label: 'ball',
    restitution: 0.45, friction: 0.35,
  });
  game.world.bodies.push(b);
  wakeNear(game.world, x, y, 160);
  game.partsPlaced++;
  return b;
}

function spawnPlank(game, x, y, angle) {
  const rng = game.rng;
  const b = makeBody({
    shape: 'box', x, y, w: 110 + rng() * 40, h: 14,
    angle: angle || 0,
    color: pick(rng, COLORS.plank), label: 'plank',
    restitution: 0.1, friction: 0.7,
  });
  game.world.bodies.push(b);
  wakeNear(game.world, x, y, 200);
  game.partsPlaced++;
  return b;
}

function spawnWheel(game, x, y) {
  const rng = game.rng;
  const b = makeBody({
    shape: 'circle', x, y, r: 26 + rng() * 8,
    color: pick(rng, COLORS.wheel), label: 'wheel',
    restitution: 0.3, friction: 0.12,
  });
  game.world.bodies.push(b);
  wakeNear(game.world, x, y, 160);
  game.partsPlaced++;
  return b;
}

// Remove every dynamic body and start over.
function clearWorld(game) {
  const keep = game.world.bodies.filter((b) => b.fixed);
  game.world.bodies = keep;
  game.partsPlaced = 0;
  game.maxHeight = 0;
  game.toppled = 0;
  game.goalReached = false;
  game.goalAt = 0;
  game.particles = [];
  game.flashes = [];
  game.message = '';
}

// Preset 1: a tall box tower in the middle, ready to topple.
function presetTower(game) {
  const cx = game.width / 2, gy = game.world.groundY;
  const rng = game.rng;
  // Seven levels: tall and satisfying, but deliberately short of the star
  // line — the player must add their own parts to win.
  let y = gy;
  for (let level = 0; level < 7; level++) {
    const n = level % 2 === 0 ? 3 : 2;
    const w = 52;
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * (w + 2) + (rng() - 0.5) * 3;
      const b = makeBody({
        shape: 'box', x, y: y - 21, w, h: 42,
        color: pick(rng, COLORS.box), label: 'box', restitution: 0.1, friction: 0.6,
      });
      game.world.bodies.push(b);
    }
    y -= 42;
    if (level % 2 === 0) {
      const p = makeBody({
        shape: 'box', x: cx, y: y - 7, w: 190, h: 14,
        color: pick(rng, COLORS.plank), label: 'plank', restitution: 0.1, friction: 0.7,
      });
      game.world.bodies.push(p);
      y -= 14;
    }
  }
  spawnBall(game, cx - 260, gy - 120);
  spawnBall(game, cx + 280, gy - 90);
  spawnWheel(game, cx + 380, gy - 30);
}

// Preset 2: a bridge across a gap of two pillars.
function presetBridge(game) {
  const gy = game.world.groundY, rng = game.rng;
  for (const px of [340, 940]) {
    let y = gy;
    for (let i = 0; i < 5; i++) {
      game.world.bodies.push(makeBody({
        shape: 'box', x: px, y: y - 21, w: 56, h: 42,
        color: pick(rng, COLORS.box), label: 'box', restitution: 0.1, friction: 0.6,
      }));
      y -= 42;
    }
  }
  for (let i = 0; i < 5; i++) {
    const b = makeBody({
      shape: 'box', x: 430 + i * 100, y: gy - 218, w: 104, h: 14,
      color: pick(rng, COLORS.plank), label: 'plank', restitution: 0.1, friction: 0.7,
    });
    game.world.bodies.push(b);
  }
  spawnWheel(game, 300, gy - 300);
  spawnBall(game, 980, gy - 300);
  spawnBall(game, 640, gy - 320);
}

// Preset 3: a domino run that falls left to right.
function presetDominoes(game) {
  const gy = game.world.groundY, rng = game.rng;
  for (let i = 0; i < 14; i++) {
    const x = 180 + i * 62;
    const b = makeBody({
      shape: 'box', x, y: gy - 45, w: 16, h: 90, angle: (rng() - 0.5) * 0.04,
      color: pick(rng, COLORS.plank), label: 'domino', restitution: 0.1, friction: 0.4,
    });
    game.world.bodies.push(b);
  }
  const pusher = makeBody({
    shape: 'circle', x: 120, y: gy - 60, r: 30,
    color: '#ff6b6b', label: 'ball', restitution: 0.4, friction: 0.3,
  });
  pusher.vx = 420;
  game.world.bodies.push(pusher);
  spawnBox(game, 1080, gy - 100, 0);
  spawnBox(game, 1080, gy - 150, 0);
}

// Preset 4: a pyramid of balls and boxes.
function presetPyramid(game) {
  const cx = game.width / 2, gy = game.world.groundY, rng = game.rng;
  for (let row = 0; row < 5; row++) {
    const n = 5 - row;
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * 62;
      if ((row + i) % 2 === 0) {
        spawnBall(game, x, gy - 30 - row * 56);
        const last = game.world.bodies[game.world.bodies.length - 1];
        last.y = gy - 30 - row * 56;
      } else {
        game.world.bodies.push(makeBody({
          shape: 'box', x, y: gy - 28 - row * 56, w: 56, h: 56,
          color: pick(rng, COLORS.box), label: 'box', restitution: 0.1, friction: 0.6,
        }));
      }
    }
  }
  spawnWheel(game, cx - 330, gy - 30);
  spawnWheel(game, cx + 330, gy - 30);
}

function buildPreset(game, name) {
  clearWorld(game);
  if (name === 'Tower') presetTower(game);
  else if (name === 'Bridge') presetBridge(game);
  else if (name === 'Dominoes') presetDominoes(game);
  else if (name === 'Pyramid') presetPyramid(game);
  game.message = 'Preset: ' + name + ' — build on it, or knock it down!';
  game.messageAt = game.world.time;
}

// Score: highest body top above the ground, in whole metres (50px = 1m).
// The top of a box is its highest corner — never the bounding-circle
// radius, which for a long plank sits ~90px above its real top edge and
// would trigger the goal for a tower that never reached the line.
// The goal counts only for a real structure: the highest box or plank
// (never a ball or wheel) must sit above the line, nearly at rest, for
// half a second — a tower touching the line wins, flying debris does not.
function topEdge(b) {
  if (b.shape === 'circle') return b.y - b.r;
  const s = Math.sin(b.angle), c = Math.cos(b.angle);
  return b.y - (Math.abs(b.w / 2 * s) + Math.abs(b.h / 2 * c));
}

function updateScore(game) {
  let topStruct = game.world.groundY;
  let topStructSpeed = 0;
  for (const b of game.world.bodies) {
    if (b.fixed) continue;
    const edge = topEdge(b);
    if (b.shape === 'box' && edge < topStruct) {
      topStruct = edge;
      topStructSpeed = Math.hypot(b.vx, b.vy);
    }
  }
  const heightPx = Math.max(0, game.world.groundY - topStruct);
  if (heightPx > game.maxHeight) game.maxHeight = heightPx;
  if (!game.goalReached && topStruct <= STAR_Y && topStructSpeed < 80) {
    game.goalHold = (game.goalHold || 0) + 1;
    if (game.goalHold >= 30) {
      game.goalReached = true;
      game.goalAt = game.world.time;
      game.message = 'GOAL REACHED! Your tower touched the star line!';
      game.messageAt = game.world.time;
    }
  } else {
    game.goalHold = 0;
  }
}

// Burst of visual debris (not simulated bodies).
function burstParticles(game, x, y, color, count, speed) {
  const rng = game.rng;
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const v = (0.3 + rng() * 0.7) * speed;
    game.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3,
      life: 0.5 + rng() * 0.7, max: 1.2, color, size: 2 + rng() * 4,
    });
  }
}

function updateParticles(game, dt) {
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 900 * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const f of game.flashes) { f.r += 900 * dt; f.life -= dt; }
  game.flashes = game.flashes.filter((f) => f.life > 0);
}
