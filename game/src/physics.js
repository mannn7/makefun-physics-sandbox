// TUMBLEWORKS physics engine: small, deterministic 2D rigid-body engine.
// Bodies are circles or oriented boxes (OBB). Collisions use SAT, resolved
// with sequential impulses (normal + Coulomb friction) and Baumgarte
// positional correction. Fixed timestep, seeded randomness only, so a
// recorded run replays byte for byte.
'use strict';

const PHYS = {
  gravity: 1200,      // px / s^2, down
  wind: 0,            // px / s^2, sideways
  substeps: 4,
  iterations: 40,
  slop: 0.5,          // allowed penetration (px) before correction
  correction: 0.2,    // Baumgarte factor
  linearDamping: 0.999,
  angularDamping: 0.995,
  sleepSpeed: 8,      // px/s under which a body may fall asleep
  sleepSpin: 0.05,    // rad/s under which a body may fall asleep
  sleepFrames: 20,
};

let BODY_ID = 1;

// Create a dynamic body. opts: shape 'box'|'circle', x, y, w, h, r, angle,
// density, restitution, friction, color, label, fixed (static).
function makeBody(opts) {
  const b = {
    id: BODY_ID++,
    shape: opts.shape || 'box',
    x: opts.x, y: opts.y,
    vx: 0, vy: 0,
    angle: opts.angle || 0, av: 0,
    w: opts.w || 40, h: opts.h || 40, r: opts.r || 20,
    restitution: opts.restitution !== undefined ? opts.restitution : 0.15,
    friction: opts.friction !== undefined ? opts.friction : 0.5,
    color: opts.color || '#7dd8ff',
    label: opts.label || '',
    fixed: !!opts.fixed,
    sleep: 0, sleeping: false,
  };
  const density = opts.density !== undefined ? opts.density : 0.0012;
  if (b.shape === 'circle') {
    b.mass = density * Math.PI * b.r * b.r;
    b.inertia = 0.5 * b.mass * b.r * b.r;
  } else {
    b.mass = density * b.w * b.h;
    b.inertia = (b.mass * (b.w * b.w + b.h * b.h)) / 12;
  }
  if (b.fixed) { b.mass = 0; b.inertia = 0; }
  b.invMass = b.mass > 0 ? 1 / b.mass : 0;
  b.invInertia = b.inertia > 0 ? 1 / b.inertia : 0;
  return b;
}

// Corners of an oriented box in world space.
function boxCorners(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return pts.map(([px, py]) => [b.x + px * c - py * s, b.y + px * s + py * c]);
}

// Axes of an oriented box (unit vectors).
function boxAxes(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return [[c, s], [-s, c]];
}

// Project a set of points on an axis, return [min, max].
function project(pts, ax) {
  let lo = Infinity, hi = -Infinity;
  for (const [x, y] of pts) {
    const d = x * ax[0] + y * ax[1];
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  return [lo, hi];
}

// Closest point on an OBB to a point.
function closestOnBox(b, px, py) {
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  const dx = px - b.x, dy = py - b.y;
  let lx = dx * c - dy * s, ly = dx * s + dy * c;
  lx = Math.max(-b.w / 2, Math.min(b.w / 2, lx));
  ly = Math.max(-b.h / 2, Math.min(b.h / 2, ly));
  const c2 = Math.cos(b.angle), s2 = Math.sin(b.angle);
  return [b.x + lx * c2 - ly * s2, b.y + lx * s2 + ly * c2];
}

// Narrow-phase: return an array of contacts {nx, ny, pen, px, py}
// (box-vs-box face contacts give two points, which is what keeps tall
// stacks from tipping over on their own).
function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') return collideCircleBox(a, b, false);
  if (a.shape === 'box' && b.shape === 'circle') return collideCircleBox(b, a, true);
  return collideBoxBox(a, b);
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const pen = a.r + b.r - dist;
  if (pen <= 0) return [];
  const n = dist > 0.0001 ? [dx / dist, dy / dist] : [1, 0];
  return [{ nx: n[0], ny: n[1], pen, px: a.x + n[0] * a.r, py: a.y + n[1] * a.r }];
}

function collideCircleBox(circle, box, flip) {
  const [cx, cy] = closestOnBox(box, circle.x, circle.y);
  let dx = circle.x - cx, dy = circle.y - cy;
  let dist = Math.hypot(dx, dy);
  if (dist > circle.r) return [];
  // Circle center inside the box: push out along the smallest exit axis.
  if (dist < 0.0001) {
    const axes = boxAxes(box);
    const local = [circle.x - box.x, circle.y - box.y];
    const d0 = Math.abs(local[0] * axes[0][0] + local[1] * axes[0][1]);
    const d1 = Math.abs(local[0] * axes[1][0] + local[1] * axes[1][1]);
    const k = d0 / (box.w / 2) > d1 / (box.h / 2) ? 0 : 1;
    const sgn = (local[0] * axes[k][0] + local[1] * axes[k][1]) >= 0 ? 1 : -1;
    dx = axes[k][0] * sgn; dy = axes[k][1] * sgn;
    dist = 1;
    return [{
      nx: flip ? -dx : dx, ny: flip ? -dy : dy,
      pen: circle.r + (k === 0 ? box.w / 2 - d0 : box.h / 2 - d1),
      px: cx, py: cy,
    }];
  }
  const nx = dx / dist, ny = dy / dist;
  return [{
    nx: flip ? -nx : nx, ny: flip ? -ny : ny,
    pen: circle.r - dist, px: cx, py: cy,
  }];
}

// Is point (px, py) inside box b (with a 1px tolerance)?
function pointInBox(b, px, py) {
  const lx = (px - b.x) * Math.cos(-b.angle) - (py - b.y) * Math.sin(-b.angle);
  const ly = (px - b.x) * Math.sin(-b.angle) + (py - b.y) * Math.cos(-b.angle);
  return Math.abs(lx) <= b.w / 2 + 1 && Math.abs(ly) <= b.h / 2 + 1;
}

function collideBoxBox(a, b) {
  const axes = boxAxes(a).concat(boxAxes(b));
  const ca = boxCorners(a), cb = boxCorners(b);
  let bestPen = Infinity, bestAxis = null;
  for (const ax of axes) {
    const [amin, amax] = project(ca, ax);
    const [bmin, bmax] = project(cb, ax);
    const pen = Math.min(amax, bmax) - Math.max(amin, bmin);
    if (pen <= 0) return [];
    if (pen < bestPen) { bestPen = pen; bestAxis = ax; }
  }
  // Normal must point from a toward b.
  let nx = bestAxis[0], ny = bestAxis[1];
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  // Contact points: every vertex of each box that lies inside the other.
  // For a face-to-face rest that is two corners, which is what stops a box
  // from slowly rotating off the one below it.
  const pts = [];
  for (const [x, y] of cb) if (pointInBox(a, x, y)) pts.push([x, y]);
  for (const [x, y] of ca) if (pointInBox(b, x, y)) pts.push([x, y]);
  if (pts.length === 0) {
    return [{ nx, ny, pen: bestPen, px: (a.x + b.x) / 2, py: (a.y + b.y) / 2 }];
  }
  if (pts.length === 1) {
    return [{ nx, ny, pen: bestPen, px: pts[0][0], py: pts[0][1] }];
  }
  // Two points farthest apart along the tangent: the contact face ends.
  const tx = -ny, ty = nx;
  let p1 = pts[0], p2 = pts[0], lo = Infinity, hi = -Infinity;
  for (const [x, y] of pts) {
    const d = x * tx + y * ty;
    if (d < lo) { lo = d; p1 = [x, y]; }
    if (d > hi) { hi = d; p2 = [x, y]; }
  }
  return [
    { nx, ny, pen: bestPen, px: p1[0], py: p1[1] },
    { nx, ny, pen: bestPen, px: p2[0], py: p2[1] },
  ];
}

// Velocity of a body at a world point (linear + angular).
function pointVelocity(b, px, py) {
  const rx = px - b.x, ry = py - b.y;
  return [b.vx - b.av * ry, b.vy + b.av * rx];
}

// Effective inverse mass/inertia: a fixed or sleeping body is immovable
// for the solver (it still wakes on a hard impact, see stepWorld).
function effInvMass(b) { return (b.fixed || b.sleeping) ? 0 : b.invMass; }
function effInvInertia(b) { return (b.fixed || b.sleeping) ? 0 : b.invInertia; }

// Wake every dynamic body (erase, quake and bomb call this so a stack
// whose support vanished falls instead of floating).
function wakeAll(world) {
  for (const b of world.bodies) { b.sleeping = false; b.sleep = 0; }
}

// Wake bodies near a point (a freshly spawned part disturbs its neighbours).
function wakeNear(world, x, y, radius) {
  for (const b of world.bodies) {
    if (!b.fixed && Math.hypot(b.x - x, b.y - y) < radius) {
      b.sleeping = false; b.sleep = 0;
    }
  }
}

// Apply an impulse at a world point.
function applyImpulse(b, jx, jy, px, py) {
  const im = effInvMass(b);
  if (im === 0) return;
  b.vx += jx * im;
  b.vy += jy * im;
  const rx = px - b.x, ry = py - b.y;
  b.av += effInvInertia(b) * (rx * jy - ry * jx);
}

// One solver pass over a contact: normal impulse, friction, correction.
function solveContact(c, dt) {
  const a = c.a, b = c.b;
  const aIM = effInvMass(a), bIM = effInvMass(b);
  const aII = effInvInertia(a), bII = effInvInertia(b);
  const rv = pointVelocity(b, c.px, c.py);
  const lv = pointVelocity(a, c.px, c.py);
  let rvn = (rv[0] - lv[0]) * c.nx + (rv[1] - lv[1]) * c.ny;
  const ra = [c.px - a.x, c.py - a.y], rb = [c.px - b.x, c.py - b.y];
  const raCn = ra[0] * c.ny - ra[1] * c.nx;
  const rbCn = rb[0] * c.ny - rb[1] * c.nx;
  const massN = aIM + bIM + aII * raCn * raCn + bII * rbCn * rbCn;
  if (massN <= 0) return;
  // Restitution only when bodies approach fast enough to bounce.
  const rest = rvn < -120 ? Math.max(a.restitution, b.restitution) : 0;
  let jn = -(rvn * (1 + rest)) / massN;
  const oldJn = c.jn;
  c.jn = Math.max(0, oldJn + jn);
  jn = c.jn - oldJn;
  applyImpulse(a, -jn * c.nx, -jn * c.ny, c.px, c.py);
  applyImpulse(b, jn * c.nx, jn * c.ny, c.px, c.py);
  // Friction (Coulomb, mu = average of the two).
  const tx = -c.ny, ty = c.nx;
  const rv2 = pointVelocity(b, c.px, c.py);
  const lv2 = pointVelocity(a, c.px, c.py);
  const rvt = (rv2[0] - lv2[0]) * tx + (rv2[1] - lv2[1]) * ty;
  const raCt = ra[0] * ty - ra[1] * tx;
  const rbCt = rb[0] * ty - rb[1] * tx;
  const massT = aIM + bIM + aII * raCt * raCt + bII * rbCt * rbCt;
  if (massT > 0) {
    const mu = (a.friction + b.friction) / 2;
    let jt = -rvt / massT;
    const maxJt = mu * c.jn;
    const oldJt = c.jt;
    c.jt = Math.max(-maxJt, Math.min(maxJt, oldJt + jt));
    jt = c.jt - oldJt;
    applyImpulse(a, -jt * tx, -jt * ty, c.px, c.py);
    applyImpulse(b, jt * tx, jt * ty, c.px, c.py);
  }
  // Baumgarte positional correction (once per step, on first iteration).
  if (c.first) {
    const corr = Math.max(0, c.pen - PHYS.slop) * PHYS.correction;
    const totalInv = aIM + bIM;
    if (totalInv > 0) {
      const push = corr / totalInv;
      a.x -= c.nx * push * aIM; a.y -= c.ny * push * aIM;
      b.x += c.nx * push * bIM; b.y += c.ny * push * bIM;
    }
    c.first = false;
  }
}

// Advance the world one fixed step (dt seconds).
function stepWorld(world, dt) {
  const h = dt / PHYS.substeps;
  for (let s = 0; s < PHYS.substeps; s++) {
    for (const b of world.bodies) {
      if (b.fixed || b.sleeping) continue;
      b.vy += (PHYS.gravity * world.gravityScale + world.gravityExtra) * h;
      b.vx += (PHYS.wind + world.wind) * h;
      b.vx *= PHYS.linearDamping;
      b.vy *= PHYS.linearDamping;
      b.av *= PHYS.angularDamping;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.angle += b.av * h;
    }
    // Collect contacts (a pair can yield two contact points).
    const contacts = [];
    const bodies = world.bodies;
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        if (a.fixed && b.fixed) continue;
        if (a.sleeping && b.sleeping) continue;
        const hits = collide(a, b);
        for (const hit of hits) {
          hit.a = a; hit.b = b; hit.jn = 0; hit.jt = 0; hit.first = true;
          contacts.push(hit);
          // Wake only on a hard impact, or when a fast awake body
          // touches a sleeper — resting contacts must not wake a stack.
          const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
          const rvn = rvx * hit.nx + rvy * hit.ny;
          const fastA = !a.sleeping && !a.fixed && Math.hypot(a.vx, a.vy) > 150;
          const fastB = !b.sleeping && !b.fixed && Math.hypot(b.vx, b.vy) > 150;
          if (rvn < -80 || fastA || fastB) {
            if (!a.fixed) a.sleeping = false, a.sleep = 0;
            if (!b.fixed) b.sleeping = false, b.sleep = 0;
          }
        }
      }
    }
    // Solver iterations, alternating direction: contacts are always
    // ordered the same way (left corner first), and solving in one
    // direction only leaves a small systematic torque that slowly tips
    // tall stacks. Alternating cancels that bias.
    for (let it = 0; it < PHYS.iterations; it++) {
      if (it % 2 === 0) {
        for (const c of contacts) solveContact(c, h);
      } else {
        for (let k = contacts.length - 1; k >= 0; k--) solveContact(contacts[k], h);
      }
    }
    // Sleep bookkeeping: slow bodies rest, which steadies tall stacks.
    for (const b of bodies) {
      if (b.fixed) continue;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed < PHYS.sleepSpeed && Math.abs(b.av) < PHYS.sleepSpin) {
        if (++b.sleep > PHYS.sleepFrames) b.sleeping = true;
      } else {
        b.sleep = 0; b.sleeping = false;
      }
    }
  }
  world.time += dt;
}

// Radial explosion: push every body away from (x, y). `power` is the peak
// velocity change (px/s) for a body of mass 1 at the centre; the resulting
// speed is clamped so nothing tunnels through the floor or walls.
function explode(world, x, y, radius, power) {
  for (const b of world.bodies) {
    if (b.fixed) continue;
    const dx = b.x - x, dy = b.y - y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > radius) continue;
    const fall = 1 - d / radius;
    const dv = (power * fall) / Math.max(b.mass, 1);
    b.vx += (dx / d) * dv;
    b.vy += (dy / d) * dv - dv * 0.12;
    b.av += (dx > 0 ? 1 : -1) * fall * 2;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 1600) { b.vx *= 1600 / sp; b.vy *= 1600 / sp; }
    b.sleeping = false; b.sleep = 0;
  }
}

// Point-in-body test (for grab / erase).
function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.fixed) continue;
    if (b.shape === 'circle') {
      if (Math.hypot(x - b.x, y - b.y) <= b.r) return b;
    } else {
      const lx = (x - b.x) * Math.cos(-b.angle) - (y - b.y) * Math.sin(-b.angle);
      const ly = (x - b.x) * Math.sin(-b.angle) + (y - b.y) * Math.cos(-b.angle);
      if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return b;
    }
  }
  return null;
}

// Make a fresh world with floor and walls.
function makeWorld(width, height) {
  const groundY = height - 60;
  const world = {
    width, height, groundY,
    bodies: [],
    time: 0,
    gravityScale: 1,
    gravityExtra: 0,
    wind: 0,
    shake: 0,
  };
  world.bodies.push(makeBody({ shape: 'box', x: width / 2, y: groundY + 25, w: width + 400, h: 50, fixed: true, color: '#3a4a6b' }));
  world.bodies.push(makeBody({ shape: 'box', x: -25, y: height / 2, w: 50, h: height + 400, fixed: true }));
  world.bodies.push(makeBody({ shape: 'box', x: width + 25, y: height / 2, w: 50, h: height + 400, fixed: true }));
  return world;
}
