// TUMBLEWORKS input: mouse + keyboard + toolbar. Click to spawn, drag to
// grab, wheel to rotate the ghost, keys 1-7 to switch tools.
'use strict';

function makeInput(game, canvas) {
  const view = {
    tool: 'box',
    ghost: { x: -100, y: -100, angle: 0, tool: 'box' },
    mouseDown: false,
    grabbed: null,
    grabX: 0, grabY: 0,
    mouseX: 0, mouseY: 0,
  };

  function canvasPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * game.width,
      y: ((ev.clientY - rect.top) / rect.height) * game.height,
    };
  }

  function setTool(name) {
    view.tool = name;
    view.ghost.tool = name;
    view.grabbed = null;
    document.querySelectorAll('#toolbar .tool[data-tool]').forEach((el) => {
      el.classList.toggle('active', el.dataset.tool === name);
    });
  }

  function spawnAt(tool, x, y) {
    const angle = view.ghost.angle;
    if (tool === 'box') spawnBox(game, x, y, angle);
    else if (tool === 'ball') spawnBall(game, x, y);
    else if (tool === 'plank') spawnPlank(game, x, y, angle);
    else if (tool === 'wheel') spawnWheel(game, x, y);
    else if (tool === 'bomb') {
      explode(game.world, x, y, 200, 2600);
      game.flashes.push({ x, y, r: 12, life: 0.6 });
      burstParticles(game, x, y, '#ff7830', 46, 520);
      burstParticles(game, x, y, '#ffd23e', 26, 380);
      game.bombs++;
      game.message = 'BOOM! ' + game.bombs + (game.bombs === 1 ? ' bomb' : ' bombs') + ' detonated.';
      game.messageAt = game.world.time;
    }
  }

  canvas.addEventListener('mousemove', (ev) => {
    const p = canvasPos(ev);
    view.mouseX = p.x; view.mouseY = p.y;
    view.ghost.x = p.x; view.ghost.y = p.y;
  });

  canvas.addEventListener('mousedown', (ev) => {
    const p = canvasPos(ev);
    view.mouseDown = true;
    if (view.tool === 'grab') {
      const b = bodyAt(game.world, p.x, p.y);
      if (b) {
        view.grabbed = b;
        view.grabX = p.x - b.x; view.grabY = p.y - b.y;
        b.sleeping = false; b.sleep = 0;
      }
    } else if (view.tool === 'erase') {
      const b = bodyAt(game.world, p.x, p.y);
      if (b) {
        game.world.bodies = game.world.bodies.filter((o) => o !== b);
        wakeAll(game.world); // the stack above a removed part must fall
        burstParticles(game, p.x, p.y, '#c7d3e8', 14, 200);
      }
    } else {
      spawnAt(view.tool, p.x, p.y);
    }
  });

  window.addEventListener('mouseup', () => {
    view.mouseDown = false;
    view.grabbed = null;
  });

  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    view.ghost.angle += (ev.deltaY > 0 ? 1 : -1) * Math.PI / 12;
  }, { passive: false });

  canvas.addEventListener('mouseleave', () => {
    view.ghost.x = -100; view.ghost.y = -100;
  });

  // The grab spring: pull the grabbed body toward the mouse each step.
  function applyGrab(dt) {
    const b = view.grabbed;
    if (!b) return;
    const tx = view.mouseX - view.grabX, ty = view.mouseY - view.grabY;
    const k = 60, damp = 8;
    const fx = (tx - b.x) * k - b.vx * damp;
    const fy = (ty - b.y) * k - b.vy * damp;
    b.vx += fx * b.invMass * dt;
    b.vy += fy * b.invMass * dt;
    // Clamp so a grabbed body cannot tunnel through the floor.
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 1400) { b.vx *= 1400 / sp; b.vy *= 1400 / sp; }
    b.sleeping = false; b.sleep = 0;
  }

  // Toolbar buttons.
  document.querySelectorAll('#toolbar .tool[data-tool]').forEach((el) => {
    el.addEventListener('click', () => setTool(el.dataset.tool));
  });
  document.getElementById('btn-preset').addEventListener('click', () => cyclePreset(game));
  document.getElementById('btn-quake').addEventListener('click', () => doQuake(game));
  document.getElementById('btn-pause').addEventListener('click', () => togglePause(game));
  document.getElementById('btn-reset').addEventListener('click', () => {
    clearWorld(game);
    buildPreset(game, PRESETS[game.presetIndex]);
  });

  // Sliders.
  const grav = document.getElementById('gravity');
  grav.addEventListener('input', () => {
    game.world.gravityScale = Number(grav.value) / 1200;
    document.getElementById('gravity-val').textContent = grav.value;
  });
  const wind = document.getElementById('wind');
  wind.addEventListener('input', () => {
    game.world.wind = Number(wind.value);
    document.getElementById('wind-val').textContent = wind.value;
  });

  // Keyboard.
  window.addEventListener('keydown', (ev) => {
    const tools = { 1: 'box', 2: 'ball', 3: 'plank', 4: 'wheel', 5: 'bomb', 6: 'grab', 7: 'erase' };
    if (tools[ev.key]) setTool(tools[ev.key]);
    else if (ev.key === ' ') { ev.preventDefault(); togglePause(game); }
    else if (ev.key === 'q' || ev.key === 'Q') doQuake(game);
    else if (ev.key === 'r' || ev.key === 'R') {
      clearWorld(game);
      buildPreset(game, PRESETS[game.presetIndex]);
    } else if (ev.key === 'p' || ev.key === 'P') cyclePreset(game);
  });

  return { view, setTool, applyGrab };
}

function togglePause(game) {
  game.paused = !game.paused;
  document.getElementById('btn-pause').innerHTML = game.paused ? '▶ Resume' : '❚❚ Pause';
}

function doQuake(game) {
  const world = game.world;
  world.shake = 14;
  game.quakes++;
  for (const b of world.bodies) {
    if (b.fixed) continue;
    b.vx += (game.rng() - 0.5) * 500;
    b.vy -= game.rng() * 160;
    b.av += (game.rng() - 0.5) * 3;
    b.sleeping = false; b.sleep = 0;
  }
  game.message = 'QUAKE! The ground shakes...';
  game.messageAt = world.time;
}

function cyclePreset(game) {
  game.presetIndex = (game.presetIndex + 1) % PRESETS.length;
  document.getElementById('preset-name').textContent = PRESETS[game.presetIndex];
  buildPreset(game, PRESETS[game.presetIndex]);
}
