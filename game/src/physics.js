// TUMBLEYARD physics core: a small from-scratch 2D rigid-body engine.
// Circles and convex polygons, SAT collision, sequential-impulse solver,
// spring / rope / weld joints, gravity wells and wind. No dependencies.
import { mulberry32 } from './random.js';

export function makeVec(x = 0, y = 0) { return { x, y }; }

// ---- bodies ---------------------------------------------------------------

let nextBodyId = 1;

export function makeCircle(x, y, r, opts = {}) {
  const density = opts.density ?? 1;
  const mass = opts.static ? 0 : density * Math.PI * r * r / 1000;
  const body = {
    id: nextBodyId++, kind: 'circle', x, y, r, angle: 0,
    vx: 0, vy: 0, av: 0,
    mass, invMass: mass > 0 ? 1 / mass : 0,
    inertia: mass > 0 ? 0.5 * mass * r * r : 0,
    invI: 0, restitution: opts.restitution ?? 0.25, friction: opts.friction ?? 0.5,
    color: opts.color ?? '#c96f3b', edge: opts.edge ?? '#7a3f1e',
    material: opts.material ?? 'wood', label: opts.label ?? '',
    isStatic: !!opts.static, sleeping: false, sleepTimer: 0,
    userData: opts.userData ?? {},
  };
  body.invI = body.inertia > 0 ? 1 / body.inertia : 0;
  return body;
}

export function makePoly(x, y, verts, opts = {}) {
  // verts: local-space convex polygon vertices, wound counter-clockwise.
  const density = opts.density ?? 1;
  let area = 0, cx = 0, cy = 0, inertia = 0;
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i], b = verts[(i + 1) % verts.length];
    const cross = a.x * b.y - b.x * a.y;
    area += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
    inertia += cross * (a.x * a.x + a.x * b.x + b.x * b.x + a.y * a.y + a.y * b.y + b.y * b.y);
  }
  area *= 0.5;
  const mass = opts.static ? 0 : Math.abs(density * area / 1000);
  const body = {
    id: nextBodyId++, kind: 'poly', x, y, angle: opts.angle ?? 0,
    verts: verts.map((v) => ({ x: v.x, y: v.y })),
    vx: 0, vy: 0, av: 0,
    mass, invMass: mass > 0 ? 1 / mass : 0,
    inertia: mass > 0 ? (density / 1000) * Math.abs(inertia) / 12 : 0,
    invI: 0, restitution: opts.restitution ?? 0.15, friction: opts.friction ?? 0.6,
    color: opts.color ?? '#d8a05a', edge: opts.edge ?? '#8a5a24',
    material: opts.material ?? 'wood', label: opts.label ?? '',
    isStatic: !!opts.static, sleeping: false, sleepTimer: 0,
    userData: opts.userData ?? {},
  };
  body.invI = body.inertia > 0 ? 1 / body.inertia : 0;
  return body;
}

export function makeBox(x, y, w, h, opts = {}) {
  const hw = w / 2, hh = h / 2;
  return makePoly(x, y, [
    { x: -hw, y: -hh }, { x: hw, y: -hh }, { x: hw, y: hh }, { x: -hw, y: hh },
  ], opts);
}

export function makePlank(x, y, len, thick, opts = {}) {
  return makeBox(x, y, len, thick, { angle: opts.angle ?? 0, ...opts });
}

// ---- world ----------------------------------------------------------------

export function createWorld(opts = {}) {
  return {
    gravity: opts.gravity ?? 980, // px / s^2, downward
    bodies: [],
    joints: [],
    wells: [], // {x, y, strength, radius}
    wind: 0, // px / s^2 horizontal push while held
    time: 0,
    contacts: [],
    impacts: [], // {x, y, speed} drained by the game each frame for sfx/particles
    rng: mulberry32(opts.seed ?? 1337),
    bounds: opts.bounds ?? { x: 0, y: 0, w: 1280, h: 720, floor: 660 },
    maxBodies: opts.maxBodies ?? 240,
  };
}

export function addBody(world, body) {
  if (world.bodies.length >= world.maxBodies) return null;
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body) {
  const i = world.bodies.indexOf(body);
  if (i >= 0) world.bodies.splice(i, 1);
  world.joints = world.joints.filter((j) => j.a !== body && j.b !== body);
}

export function addJoint(world, joint) {
  world.joints.push(joint);
  return joint;
}

// Joint kinds:
//  spring: {type:'spring', a, b, ax, ay, bx, by, rest, k, d}
//  rope:   {type:'rope', a, b, ax, ay, bx, by, rest}
//  weld:   {type:'weld', a, b, ax, ay, bx, by, angle0, k}
export function makeSpring(a, b, ax, ay, bx, by, rest, k = 220, d = 14) {
  return { type: 'spring', a, b, ax, ay, bx, by, rest, k, d };
}
export function makeRope(a, b, ax, ay, bx, by, rest) {
  return { type: 'rope', a, b, ax, ay, bx, by, rest };
}
export function makeWeld(a, b, ax, ay, bx, by) {
  return { type: 'weld', a, b, ax, ay, bx, by, angle0: b.angle - a.angle, k: 900 };
}

// ---- geometry helpers -----------------------------------------------------

export function worldVerts(body) {
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return body.verts.map((v) => ({ x: body.x + v.x * c - v.y * s, y: body.y + v.x * s + v.y * c }));
}

function bodyRadius(body) {
  if (body.kind === 'circle') return body.r;
  let m = 0;
  for (const v of body.verts) m = Math.max(m, Math.hypot(v.x, v.y));
  return m;
}

function bodyAABB(body) {
  if (body.kind === 'circle') return { x: body.x - body.r, y: body.y - body.r, w: body.r * 2, h: body.r * 2 };
  const vs = worldVerts(body);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const v of vs) { minX = Math.min(minX, v.x); minY = Math.min(minY, v.y); maxX = Math.max(maxX, v.x); maxY = Math.max(maxY, v.y); }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function pointInPoly(px, py, verts) {
  let inside = false;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const xi = verts[i].x, yi = verts[i].y, xj = verts[j].x, yj = verts[j].y;
    if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

export function bodyContainsPoint(body, px, py) {
  if (body.kind === 'circle') return Math.hypot(px - body.x, py - body.y) <= body.r;
  return pointInPoly(px, py, worldVerts(body));
}

function anchorWorld(body, lx, ly) {
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function applyImpulseAt(body, ix, iy, px, py) {
  if (body.invMass === 0) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x, ry = py - body.y;
  body.av += body.invI * (rx * iy - ry * ix);
}

// ---- collision ------------------------------------------------------------

function collideCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy), min = a.r + b.r;
  if (dist >= min || dist === 0) return [];
  const nx = dx / dist, ny = dy / dist;
  return [{ a, b, nx, ny, pen: min - dist, px: a.x + nx * (a.r - (min - dist) / 2), py: a.y + ny * (a.r - (min - dist) / 2) }];
}

function closestOnSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return { x: ax + dx * t, y: ay + dy * t };
}

function collideCirclePoly(circle, poly) {
  const vs = worldVerts(poly);
  if (pointInPoly(circle.x, circle.y, vs)) {
    // Center inside: push out along the least-penetrating edge normal.
    // The contact normal points from the circle (a) toward the poly (b),
    // which is the edge's inward normal: the solver moves a by -n.
    let best = null;
    for (let i = 0; i < vs.length; i++) {
      const a = vs[i], b = vs[(i + 1) % vs.length];
      const ex = b.x - a.x, ey = b.y - a.y;
      const len = Math.hypot(ex, ey);
      const nx = -ey / len, ny = ex / len;
      const d = (circle.x - a.x) * nx + (circle.y - a.y) * ny;
      const pen = circle.r - d;
      if (best === null || pen > best.pen) best = { pen, nx, ny, px: circle.x, py: circle.y };
    }
    return best ? [{ a: circle, b: poly, nx: best.nx, ny: best.ny, pen: best.pen, px: best.px, py: best.py }] : [];
  }
  let best = null;
  for (let i = 0; i < vs.length; i++) {
    const a = vs[i], b = vs[(i + 1) % vs.length];
    const c = closestOnSegment(circle.x, circle.y, a.x, a.y, b.x, b.y);
    const dx = circle.x - c.x, dy = circle.y - c.y;
    const dist = Math.hypot(dx, dy);
    if (dist < circle.r) {
      const pen = circle.r - dist;
      if (!best || pen > best.pen) {
        // Normal points from the circle toward the poly (into the edge).
        const nx = dist > 0.001 ? -dx / dist : 0, ny = dist > 0.001 ? -dy / dist : -1;
        best = { a: circle, b: poly, nx, ny, pen, px: c.x, py: c.y };
      }
    }
  }
  return best ? [best] : [];
}

function projectPoly(verts, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const v of verts) {
    const d = v.x * ax + v.y * ay;
    min = Math.min(min, d); max = Math.max(max, d);
  }
  return { min, max };
}

function vertexDepth(px, py, verts) {
  // How far a point inside a convex polygon is from its nearest edge.
  let depth = Infinity;
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i], b = verts[(i + 1) % verts.length];
    const ex = b.x - a.x, ey = b.y - a.y;
    const len = Math.hypot(ex, ey);
    if (len < 0.001) continue;
    const nx = -ey / len, ny = ex / len; // inward normal (CCW winding)
    depth = Math.min(depth, (px - a.x) * nx + (py - a.y) * ny);
  }
  return depth;
}

function collidePolyPoly(a, b) {
  const va = worldVerts(a), vb = worldVerts(b);
  let minPen = Infinity, bestNx = 0, bestNy = 0;
  const axes = [];
  for (const vs of [va, vb]) {
    for (let i = 0; i < vs.length; i++) {
      const p = vs[i], q = vs[(i + 1) % vs.length];
      const ex = q.x - p.x, ey = q.y - p.y;
      const len = Math.hypot(ex, ey);
      if (len < 0.001) continue;
      axes.push({ x: -ey / len, y: ex / len });
    }
  }
  for (const ax of axes) {
    const pa = projectPoly(va, ax.x, ax.y), pb = projectPoly(vb, ax.x, ax.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return [];
    if (overlap < minPen) {
      minPen = overlap;
      // Normal should point from a toward b.
      const dcx = b.x - a.x, dcy = b.y - a.y;
      const sign = (dcx * ax.x + dcy * ax.y) < 0 ? -1 : 1;
      bestNx = ax.x * sign; bestNy = ax.y * sign;
    }
  }
  // Two contact points keep a flat box from rocking on one corner: take the
  // deepest vertices of each polygon inside the other, up to two, apart.
  const candidates = [];
  for (const v of vb) {
    if (pointInPoly(v.x, v.y, va)) candidates.push({ x: v.x, y: v.y, d: vertexDepth(v.x, v.y, va) });
  }
  for (const v of va) {
    if (pointInPoly(v.x, v.y, vb)) candidates.push({ x: v.x, y: v.y, d: vertexDepth(v.x, v.y, vb) });
  }
  candidates.sort((p, q) => q.d - p.d);
  const points = [];
  for (const c of candidates) {
    if (points.length >= 2) break;
    if (points.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 8)) continue;
    points.push(c);
  }
  if (points.length === 0) points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: minPen });
  return points.map((p) => ({ a, b, nx: bestNx, ny: bestNy, pen: minPen, px: p.x, py: p.y }));
}

function collide(a, b) {
  if (a.kind === 'circle' && b.kind === 'circle') return collideCircleCircle(a, b);
  if (a.kind === 'circle' && b.kind === 'poly') return collideCirclePoly(a, b);
  if (a.kind === 'poly' && b.kind === 'circle') {
    return collideCirclePoly(b, a).map((c) => ({ a, b, nx: -c.nx, ny: -c.ny, pen: c.pen, px: c.px, py: c.py }));
  }
  return collidePolyPoly(a, b);
}

// ---- solver ---------------------------------------------------------------

function solveContact(c, dt) {
  const { a, b } = c;
  if (a.invMass === 0 && b.invMass === 0) return;
  const rx1 = c.px - a.x, ry1 = c.py - a.y;
  const rx2 = c.px - b.x, ry2 = c.py - b.y;
  // Relative velocity at the contact point.
  const rvx = (b.vx - b.av * ry2) - (a.vx - a.av * ry1);
  const rvy = (b.vy + b.av * rx2) - (a.vy + a.av * rx1);
  const vn = rvx * c.nx + rvy * c.ny;
  const rn1 = rx1 * c.ny - ry1 * c.nx;
  const rn2 = rx2 * c.ny - ry2 * c.nx;
  const kn = a.invMass + b.invMass + a.invI * rn1 * rn1 + b.invI * rn2 * rn2;
  if (kn === 0) return;
  // Restitution only on a real impact, so resting piles stay calm.
  const restitution = Math.min(a.restitution, b.restitution);
  const bias = vn < -60 ? -restitution * vn : 0;
  let jn = (-vn + bias) / kn;
  if (jn < 0) jn = 0;
  const ix = jn * c.nx, iy = jn * c.ny;
  applyImpulseAt(a, -ix, -iy, c.px, c.py);
  applyImpulseAt(b, ix, iy, c.px, c.py);
  // Friction.
  const tx = -c.ny, ty = c.nx;
  const rvx2 = (b.vx - b.av * ry2) - (a.vx - a.av * ry1);
  const rvy2 = (b.vy + b.av * rx2) - (a.vy + a.av * rx1);
  const vt = rvx2 * tx + rvy2 * ty;
  const rt1 = rx1 * ty - ry1 * tx;
  const rt2 = rx2 * ty - ry2 * tx;
  const kt = a.invMass + b.invMass + a.invI * rt1 * rt1 + b.invI * rt2 * rt2;
  if (kt > 0) {
    const mu = Math.sqrt(a.friction * b.friction);
    let jt = -vt / kt;
    jt = Math.max(-mu * jn, Math.min(mu * jn, jt));
    applyImpulseAt(a, -jt * tx, -jt * ty, c.px, c.py);
    applyImpulseAt(b, jt * tx, jt * ty, c.px, c.py);
  }
  // Positional correction (split by inverse mass), capped per iteration so
  // a deep penetration can never shove a body across the yard at once.
  const percent = 0.6, slop = 0.5;
  const corr = Math.min(6, Math.max(c.pen - slop, 0) * percent / (a.invMass + b.invMass || 1));
  a.x -= c.nx * corr * a.invMass; a.y -= c.ny * corr * a.invMass;
  b.x += c.nx * corr * b.invMass; b.y += c.ny * corr * b.invMass;
}

function solveJoint(world, j, dt) {
  const { a, b } = j;
  const pa = anchorWorld(a, j.ax, j.ay);
  const pb = anchorWorld(b, j.bx, j.by);
  if (j.type === 'spring') {
    // A spring is a force: applied once per step by the caller, never here
    // in the iteration loop (applying it per iteration multiplies the force).
    const dx = pb.x - pa.x, dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy);
    const nx = dist > 0.001 ? dx / dist : 0, ny = dist > 0.001 ? dy / dist : 0;
    const stretch = dist - j.rest;
    const rvx = (b.vx - b.av * (pb.y - b.y)) - (a.vx - a.av * (pa.y - a.y));
    const rvy = (b.vy + b.av * (pb.x - b.x)) - (a.vy + a.av * (pa.x - a.x));
    const vn = rvx * nx + rvy * ny;
    const f = -j.k * stretch - j.d * vn;
    const fx = f * nx * dt, fy = f * ny * dt;
    applyImpulseAt(a, -fx, -fy, pa.x, pa.y);
    applyImpulseAt(b, fx, fy, pb.x, pb.y);
  } else if (j.type === 'weld') {
    // A weld is a point-to-point constraint solved by sequential impulses,
    // like a contact: stable at any stiffness, no spring explosion. The
    // velocity part runs every iteration; a small Baumgarte bias that pulls
    // drifting anchors back together runs every iteration too — it must, or
    // the later iterations cancel the correction velocity the first one set.
    const r1x = pa.x - a.x, r1y = pa.y - a.y;
    const r2x = pb.x - b.x, r2y = pb.y - b.y;
    const v1x = a.vx - a.av * r1y, v1y = a.vy + a.av * r1x;
    const v2x = b.vx - b.av * r2y, v2y = b.vy + b.av * r2x;
    const rvx = v2x - v1x, rvy = v2y - v1y;
    const ex = pb.x - pa.x, ey = pb.y - pa.y;
    const bias = 0.2 / dt;
    const k11 = a.invMass + b.invMass + a.invI * r1y * r1y + b.invI * r2y * r2y;
    const k12 = -a.invI * r1x * r1y - b.invI * r2x * r2y;
    const k22 = a.invMass + b.invMass + a.invI * r1x * r1x + b.invI * r2x * r2x;
    const desX = -(rvx + bias * ex), desY = -(rvy + bias * ey);
    const det = k11 * k22 - k12 * k12;
    if (Math.abs(det) > 1e-9) {
      const jx = (desX * k22 - desY * k12) / det;
      const jy = (k11 * desY - k12 * desX) / det;
      applyImpulseAt(a, -jx, -jy, pa.x, pa.y);
      applyImpulseAt(b, jx, jy, pb.x, pb.y);
    }
    // Match the relative angular velocity; the angle itself is eased back
    // by the same first-iteration bias.
    let rel = (b.angle - a.angle) - j.angle0;
    while (rel > Math.PI) rel -= 2 * Math.PI;
    while (rel < -Math.PI) rel += 2 * Math.PI;
    const relVel = b.av - a.av;
    const invSum = a.invI + b.invI;
    if (invSum > 0) {
      const lambda = Math.max(-5000, Math.min(5000, -(relVel + bias * rel) / invSum));
      if (a.invI > 0) a.av -= lambda * a.invI;
      if (b.invI > 0) b.av += lambda * b.invI;
    }
  } else if (j.type === 'rope') {
    const dx = pb.x - pa.x, dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= j.rest) return;
    const nx = dx / dist, ny = dy / dist;
    const rvx = (b.vx - b.av * (pb.y - b.y)) - (a.vx - a.av * (pa.y - a.y));
    const rvy = (b.vy + b.av * (pb.x - b.x)) - (a.vy + a.av * (pa.x - a.x));
    const vn = rvx * nx + rvy * ny;
    const rn1 = (pa.x - a.x) * ny - (pa.y - a.y) * nx;
    const rn2 = (pb.x - b.x) * ny - (pb.y - b.y) * nx;
    const kn = a.invMass + b.invMass + a.invI * rn1 * rn1 + b.invI * rn2 * rn2;
    if (kn === 0) return;
    const jn = Math.max(0, (-vn + (dist - j.rest) * 8) / kn);
    applyImpulseAt(a, -jn * nx, -jn * ny, pa.x, pa.y);
    applyImpulseAt(b, jn * nx, jn * ny, pb.x, pb.y);
  }
}

// ---- stepping -------------------------------------------------------------

export function step(world, dt) {
  world.time += dt;
  const g = world.gravity;
  const bodies = world.bodies;
  for (const b of bodies) {
    if (b.isStatic || b.sleeping) continue;
    b.vy += g * dt;
    if (world.wind !== 0) b.vx += world.wind * dt * (b.invMass > 0 ? 1 : 0);
    for (const w of world.wells) {
      const dx = w.x - b.x, dy = w.y - b.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < w.radius * w.radius && d2 > 100) {
        const d = Math.sqrt(d2);
        const f = w.strength / d;
        b.vx += (dx / d) * f * dt;
        b.vy += (dy / d) * f * dt;
      }
    }
    // Safety caps: a runaway body must never poison the broadphase or the
    // solver with huge coordinates or velocities.
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 4000) { b.vx *= 4000 / sp; b.vy *= 4000 / sp; }
    if (b.av > 30) b.av = 30; else if (b.av < -30) b.av = -30;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.av * dt;
    // Gentle damping so piles settle instead of jittering forever.
    b.vx *= 0.999; b.vy *= 0.999; b.av *= 0.99;
  }
  // Springs are forces: apply once per step, before the contact iterations.
  // Welds and ropes are constraints: solved inside the iterations below.
  for (const j of world.joints) {
    if (j.type === 'spring') solveJoint(world, j, dt);
  }
  // Broadphase: uniform grid. AABB cell spans are clamped so a stray body
  // can never make the grid loop over millions of cells.
  const cell = 90;
  const grid = new Map();
  const key = (cx, cy) => cx + ':' + cy;
  for (const b of bodies) {
    const bb = bodyAABB(b);
    let x0 = Math.floor(bb.x / cell), x1 = Math.floor((bb.x + bb.w) / cell);
    let y0 = Math.floor(bb.y / cell), y1 = Math.floor((bb.y + bb.h) / cell);
    if (x1 - x0 > 40) { const c = Math.floor((bb.x + bb.w / 2) / cell); x0 = c; x1 = c; }
    if (y1 - y0 > 40) { const c = Math.floor((bb.y + bb.h / 2) / cell); y0 = c; y1 = c; }
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const k = key(cx, cy);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(b);
    }
  }
  const seen = new Set();
  const contacts = [];
  for (const cellBodies of grid.values()) {
    for (let i = 0; i < cellBodies.length; i++) {
      for (let j = i + 1; j < cellBodies.length; j++) {
        const a = cellBodies[i], b = cellBodies[j];
        const pair = a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id;
        if (seen.has(pair)) continue;
        seen.add(pair);
        if (a.invMass === 0 && b.invMass === 0) continue;
        const cs = collide(a, b);
        for (const c of cs) contacts.push(c);
        if (cs.length > 0) {
          if (a.sleeping) wake(a);
          if (b.sleeping) wake(b);
        }
      }
    }
  }
  for (let iter = 0; iter < 7; iter++) {
    for (const c of contacts) solveContact(c, dt);
    for (const j of world.joints) {
      if (j.type === 'rope' || j.type === 'weld') solveJoint(world, j, dt);
    }
  }
  // Record hard impacts for sound and particles.
  for (const c of contacts) {
    const rvx = b_vx(c) , rvy = b_vy(c);
    const speed = Math.hypot(rvx, rvy);
    if (speed > 260) world.impacts.push({ x: c.px, y: c.py, speed });
  }
  world.contacts = contacts;
  // Sleep slow bodies so big piles stay calm and cheap.
  for (const b of bodies) {
    if (b.isStatic) continue;
    const speed = Math.hypot(b.vx, b.vy) + Math.abs(b.av) * 20;
    if (speed < 6 && contacts.some((c) => c.a === b || c.b === b)) {
      b.sleepTimer++;
      if (b.sleepTimer > 50) { b.sleeping = true; b.vx = 0; b.vy = 0; b.av = 0; }
    } else {
      b.sleepTimer = 0;
    }
  }
  // Safety: never let a body fall forever or drift to absurd coordinates.
  for (const b of bodies) {
    if (!Number.isFinite(b.x) || !Number.isFinite(b.y) || Math.abs(b.x) > 5000 || Math.abs(b.y) > 5000) {
      b.x = 640; b.y = 100; b.vx = 0; b.vy = 0; b.av = 0; b.angle = 0;
    }
    if (b.y > world.bounds.h + 400) { b.y = -80; b.vy = 0; b.x = 80 + world.rng() * 400; }
  }
}

function b_vx(c) {
  return (c.b.vx - c.b.av * (c.py - c.b.y)) - (c.a.vx - c.a.av * (c.py - c.a.y));
}
function b_vy(c) {
  return (c.b.vy + c.b.av * (c.px - c.b.x)) - (c.a.vy + c.a.av * (c.px - c.a.x));
}

function wake(b) { b.sleeping = false; b.sleepTimer = 0; }

export function bodyAt(world, px, py) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (!b.isStatic && bodyContainsPoint(b, px, py)) return b;
  }
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.isStatic && bodyContainsPoint(b, px, py)) return b;
  }
  return null;
}

export function explode(world, x, y, radius, power) {
  for (const b of world.bodies) {
    if (b.isStatic) continue;
    const dx = b.x - x, dy = b.y - y;
    const d = Math.hypot(dx, dy);
    if (d < radius && d > 1) {
      const f = power * (1 - d / radius);
      b.vx += (dx / d) * f;
      b.vy += (dy / d) * f - power * 0.25;
      b.av += (world.rng() - 0.5) * 8;
      wake(b);
    }
  }
  world.impacts.push({ x, y, speed: 900, boom: true });
}
