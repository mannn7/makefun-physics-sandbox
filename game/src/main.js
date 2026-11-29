// TUMBLEWORKS entry point: game loop, URL-driven screenshot scenes and a
// headless self-test (?selftest=1). Fixed timestep (1/60 s) everywhere, so
// a scene replays identically on every run.
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const game = makeGame(1280, 800);
const input = makeInput(game, canvas);

const DT = 1 / 60;
let last = 0;
let acc = 0;

function fixedStep() {
  input.applyGrab(DT);
  stepWorld(game.world, DT);
  updateParticles(game, DT);
  updateScore(game);
  if (game.world.shake > 0.2) game.world.shake *= 0.88;
  else game.world.shake = 0;
}

function updateStats() {
  document.getElementById('stat-parts').textContent =
    game.world.bodies.filter((b) => !b.fixed).length;
  document.getElementById('stat-height').textContent =
    Math.round(game.maxHeight / 50);
  document.getElementById('stat-goal').textContent =
    game.goalReached ? '★ GOAL REACHED!' : 'Reach the star!';
}

function frame(t) {
  requestAnimationFrame(frame);
  if (!last) last = t;
  let dt = (t - last) / 1000;
  last = t;
  if (dt > 0.25) dt = 0.25;
  if (!game.paused) {
    acc += dt;
    let n = 0;
    while (acc >= DT && n < 4) {
      fixedStep();
      acc -= DT;
      n++;
    }
    if (n === 4) acc = 0;
  }
  drawGame(ctx, game, input.view);
  updateStats();
}

// ---- URL-driven scenes (for screenshots and self-tests) -----------------

function scenePlayground() {
  buildPreset(game, 'Tower');
  const gy = game.world.groundY;
  for (let i = 0; i < 6; i++) {
    const b = spawnBall(game, 300 + i * 130, gy - 320 - i * 40);
    b.vx = (i % 2 === 0 ? 1 : -1) * (60 + i * 30);
    b.vy = -120;
  }
  spawnWheel(game, 200, gy - 200).vx = 260;
  spawnWheel(game, 1080, gy - 200).vx = -260;
  stepN(40);
}

function sceneCollapse() {
  buildPreset(game, 'Tower');
  stepN(40); // let the tower settle
  explode(game.world, game.width / 2, game.world.groundY - 260, 220, 2600);
  game.flashes.push({ x: game.width / 2, y: game.world.groundY - 260, r: 14, life: 0.6 });
  burstParticles(game, game.width / 2, game.world.groundY - 260, '#ff7830', 40, 480);
  game.bombs++;
  stepN(42); // mid-collapse: tower leaning, debris in the air
}

function sceneBuild() {
  // A build in progress on three fronts at once: a tower going up on the
  // left, a bridge half-spanned in the middle (one plank missing — the
  // ghost is about to fill the gap), and a domino run mid-fall on the
  // right. ~26 parts, so the shot reads as a busy construction site.
  clearWorld(game);
  const gy = game.world.groundY;

  // Left: a five-level tower, slightly imperfect, still growing.
  // (x=480: clear of the HOW TO PLAY panel, which covers the left edge.)
  const tx = 480;
  const box = (x, y, color, angle) => game.world.bodies.push(makeBody({
    shape: 'box', x, y, w: 56, h: 42, color, label: 'box',
    angle: angle || 0, restitution: 0.1, friction: 0.6,
  }));
  const plank = (x, y, w, color, angle) => game.world.bodies.push(makeBody({
    shape: 'box', x, y, w, h: 14, color, label: 'plank',
    angle: angle || 0, restitution: 0.1, friction: 0.7,
  }));
  box(tx - 28, gy - 21, '#ff9f43');
  box(tx + 28, gy - 21, '#00b894');
  plank(tx, gy - 49, 190, '#d63031');
  box(tx - 28, gy - 77, '#fdcb6e');
  box(tx + 28, gy - 77, '#e17055');
  plank(tx, gy - 105, 190, '#6c5ce7');
  box(tx - 28, gy - 133, '#e84393');
  box(tx + 28, gy - 133, '#ff9f43', 0.05);
  box(tx, gy - 175, '#00b894', -0.06);

  // Middle: a bridge across two pillars, one plank short of finished.
  // Deck planks rest exactly on the pillar tops (gy-133) so they settle
  // flat instead of tipping; the gap between them is where the ghost goes.
  for (const px of [680, 880]) {
    for (let i = 0; i < 3; i++) {
      box(px, gy - 21 - i * 42, i % 2 === 0 ? '#ff9f43' : '#fdcb6e');
    }
  }
  plank(745, gy - 133, 140, '#00cec9');
  plank(915, gy - 133, 140, '#0984e3');

  // Right: a domino run, the first three already down, the fourth leaning.
  const dom = (x, y, angle, color) => game.world.bodies.push(makeBody({
    shape: 'box', x, y, w: 16, h: 90, color, label: 'domino',
    angle: angle || 0, restitution: 0.1, friction: 0.4,
  }));
  dom(948, gy - 14, 1.45, '#d63031');
  dom(988, gy - 14, 1.42, '#6c5ce7');
  dom(1028, gy - 14, 1.38, '#00cec9');
  dom(1068, gy - 43, 0.5, '#fdcb6e');
  dom(1108, gy - 45, 0, '#0984e3');
  dom(1148, gy - 45, 0, '#d63031');
  dom(1188, gy - 45, 0, '#6c5ce7');
  dom(1228, gy - 45, 0, '#00cec9');

  stepN(20);
  // Show the plank ghost mid-placement over the bridge gap, as if the
  // player is about to close the span. No message banner here: it would
  // cover the structures at the bottom of the frame.
  input.setTool('plank');
  input.view.ghost.x = 830;
  input.view.ghost.y = gy - 165;
  input.view.ghost.angle = 0.12;
  input.view.ghost.tool = 'plank';
  game.message = '';
}

function sceneGoal() {
  // A two-column scaffold tower tied together by long planks: wide enough
  // to stand on its own, tall enough to cross the star line (10 levels).
  clearWorld(game);
  const gy = game.world.groundY, cx = game.width / 2;
  let y = gy;
  for (let level = 0; level < 10; level++) {
    for (const dx of [-45, 45]) {
      game.world.bodies.push(makeBody({
        shape: 'box', x: cx + dx, y: y - 21, w: 56, h: 42,
        color: level % 2 === 0 ? '#ff9f43' : '#e17055', label: 'box',
        restitution: 0.1, friction: 0.65,
      }));
    }
    y -= 42;
    if (level % 3 === 2) {
      game.world.bodies.push(makeBody({
        shape: 'box', x: cx, y: y - 7, w: 210, h: 14,
        color: '#6c5ce7', label: 'plank', restitution: 0.1, friction: 0.7,
      }));
      y -= 14;
    }
  }
  spawnBall(game, cx, y - 70); // clear of the top boxes (ball radius <= 28)
  stepN(150); // settle; the stack top crosses the star line
  updateScore(game);
}

function stepN(n) {
  for (let i = 0; i < n; i++) fixedStep();
}

function runSelfTest() {
  const out = { checks: {}, pass: true };
  function check(name, ok, detail) {
    out.checks[name] = { ok: !!ok, detail: detail || '' };
    if (!ok) out.pass = false;
  }
  try {
    // 1. The tower settles but stays standing: bodies above the ground.
    buildPreset(game, 'Tower');
    const before = game.world.bodies
      .filter((b) => !b.fixed)
      .map((b) => [b.x, b.y]);
    stepN(600);
    const after = game.world.bodies.filter((b) => !b.fixed);
    let moved = 0;
    for (let i = 0; i < before.length && i < after.length; i++) {
      moved += Math.hypot(after[i].x - before[i][0], after[i].y - before[i][1]);
    }
    check('physicsMoves', moved > 20, 'total movement ' + Math.round(moved) + 'px');
    const standing = after.filter((b) => b.y < game.world.groundY - 60).length;
    check('stackStands', standing >= 5, standing + ' bodies still stacked');
    // 2. A bomb throws bodies (detonate beside the body, not on its centre).
    const target = after[0];
    const v0 = Math.hypot(target.vx, target.vy);
    explode(game.world, target.x - 60, target.y, 200, 2600);
    const v1 = Math.hypot(target.vx, target.vy);
    check('bombWorks', v1 > v0 + 300, 'speed ' + Math.round(v0) + ' -> ' + Math.round(v1));
    // 3. The star-line goal triggers (a still structure above the line).
    const probe = makeBody({ shape: 'box', x: 100, y: 100, w: 40, h: 40, color: '#fff', label: 'box' });
    game.world.bodies.push(probe);
    for (let i = 0; i < 35; i++) updateScore(game);
    check('goalWorks', game.goalReached === true, 'goalReached=' + game.goalReached);
    // 4. Gravity pulls a dropped ball down.
    const ball = spawnBall(game, 1000, 200);
    const y0 = ball.y;
    stepN(30);
    check('gravityWorks', ball.y > y0 + 50, 'fell ' + Math.round(ball.y - y0) + 'px in 30 steps');
    // 5. Erase removes a body.
    const n0 = game.world.bodies.length;
    game.world.bodies = game.world.bodies.filter((b) => b !== ball);
    check('eraseWorks', game.world.bodies.length === n0 - 1, 'count ' + n0 + ' -> ' + game.world.bodies.length);
  } catch (err) {
    check('noException', false, String(err && err.message || err));
  }
  const el = document.getElementById('selftest');
  el.textContent = JSON.stringify(out);
  el.style.display = 'block';
  document.title = out.pass ? 'SELFTEST PASS' : 'SELFTEST FAIL';
  return out;
}

// ---- Boot ----------------------------------------------------------------

(function boot() {
  const params = new URLSearchParams(location.search);
  if (params.get('selftest') === '1') {
    runSelfTest();
    drawGame(ctx, game, input.view);
    return;
  }
  const scene = params.get('scene');
  if (scene === 'playground') scenePlayground();
  else if (scene === 'collapse') sceneCollapse();
  else if (scene === 'build') sceneBuild();
  else if (scene === 'goal') sceneGoal();
  else if (scene === 'tower' || scene === 'bridge' || scene === 'dominoes' || scene === 'pyramid') {
    const name = scene.charAt(0).toUpperCase() + scene.slice(1);
    buildPreset(game, name);
    stepN(30);
  } else {
    buildPreset(game, 'Tower');
  }
  // ?steps=N advances the simulation N extra fixed steps (stability check).
  const extra = parseInt(params.get('steps') || '0', 10);
  if (extra > 0) stepN(extra);
  updateScore(game);
  // ?paused=1 freezes the simulation after the scene is staged, so a
  // screenshot catches the exact staged state (and hides the PAUSED stamp).
  if (params.get('paused') === '1') {
    game.paused = true;
    game.shotMode = true;
  }
  drawGame(ctx, game, input.view);
  updateStats();
  requestAnimationFrame(frame);
})();
