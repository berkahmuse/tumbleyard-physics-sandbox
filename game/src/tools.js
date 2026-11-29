// Tools: the build toolbar and pointer interaction.
// Grab, spawn parts, weld planks, spring, rope, pin, bomb, wind, erase.
import { makeBox, makeCircle, makePlank, makeSpring, makeRope, makeWeld, addBody, addJoint, removeBody, bodyAt, explode } from './physics.js';
import { materialProps } from './materials.js';

export const TOOLS = [
  { id: 'grab', key: '1', name: 'Grab', hint: 'Drag parts around. Hold a part still to pin it in place.' },
  { id: 'ball', key: '2', name: 'Ball', hint: 'Click to drop a ball. Drag to set its size.' },
  { id: 'crate', key: '3', name: 'Crate', hint: 'Click to drop a crate. Drag to set its size.' },
  { id: 'plank', key: '4', name: 'Plank', hint: 'Click and drag to lay a plank between two points.' },
  { id: 'wheel', key: '5', name: 'Wheel', hint: 'A heavy metal wheel. It rolls — give it a slope.' },
  { id: 'spring', key: '6', name: 'Spring', hint: 'Click a part, then another part: a spring joins them.' },
  { id: 'rope', key: '7', name: 'Rope', hint: 'Click a part, then another: a rope hangs between them.' },
  { id: 'weld', key: '8', name: 'Weld', hint: 'Click two overlapping planks to weld them solid.' },
  { id: 'pin', key: '9', name: 'Pin', hint: 'Click a part to freeze it in the air. Click again to free it.' },
  { id: 'bomb', key: '0', name: 'Bomb', hint: 'Click to blast everything nearby. Use responsibly.' },
  { id: 'well', key: 'g', name: 'Gravity well', hint: 'Click to drop a gravity well that pulls parts in.' },
  { id: 'erase', key: 'x', name: 'Erase', hint: 'Click a part to remove it. Static yard pieces stay.' },
];

export function createToolState() {
  return {
    active: 'grab',
    material: 'wood',
    mouse: { x: 0, y: 0, down: false, startX: 0, startY: 0 },
    grabbed: null, // {body, lx, ly, px, py}
    jointFrom: null, // body picked as the first end of a spring/rope/weld
    ghost: null,
    windDir: 1,
    windHeld: false,
  };
}

function spawnProps(tool, material) {
  const m = materialProps(material);
  return { density: m.density, restitution: m.restitution, friction: m.friction, color: m.color, edge: m.edge, material };
}

export function ghostFor(tool, state) {
  const m = materialProps(state.material);
  if (tool === 'ball') return { kind: 'circle', r: 24, color: m.color, x: state.mouse.x, y: state.mouse.y };
  if (tool === 'wheel') return { kind: 'circle', r: 30, color: materialProps('metal').color, x: state.mouse.x, y: state.mouse.y };
  if (tool === 'crate') return { kind: 'poly', verts: [{ x: -28, y: -28 }, { x: 28, y: -28 }, { x: 28, y: 28 }, { x: -28, y: 28 }], color: m.color, x: state.mouse.x, y: state.mouse.y };
  if (tool === 'plank') {
    const dx = state.mouse.x - state.mouse.startX, dy = state.mouse.y - state.mouse.startY;
    const len = Math.max(30, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);
    const hw = len / 2;
    return {
      kind: 'poly', angle: ang, color: m.color, x: (state.mouse.x + state.mouse.startX) / 2, y: (state.mouse.y + state.mouse.startY) / 2,
      verts: [{ x: -hw, y: -7 }, { x: hw, y: -7 }, { x: hw, y: 7 }, { x: -hw, y: 7 }],
    };
  }
  return null;
}

function localAnchor(body, px, py) {
  const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
  const dx = px - body.x, dy = py - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

// Returns an event string for the HUD, or ''.
export function pointerDown(world, state, x, y, fx) {
  const tool = state.active;
  state.mouse.down = true;
  state.mouse.startX = x; state.mouse.startY = y;
  if (tool === 'grab') {
    const b = bodyAt(world, x, y);
    if (b) {
      const a = localAnchor(b, x, y);
      state.grabbed = { body: b, lx: a.x, ly: a.y, px: x, py: y };
      b.sleeping = false; b.sleepTimer = 0;
    }
    return '';
  }
  if (tool === 'ball' || tool === 'wheel') {
    // Size comes from the drag; spawn on pointer up. Show the ghost meanwhile.
    return '';
  }
  if (tool === 'crate') return '';
  if (tool === 'plank') return '';
  if (tool === 'spring' || tool === 'rope' || tool === 'weld') {
    const b = bodyAt(world, x, y);
    if (b) {
      if (!state.jointFrom) {
        state.jointFrom = { body: b, x, y };
        return 'First part picked — now click the second part.';
      }
      const a = state.jointFrom.body;
      const la = localAnchor(a, state.jointFrom.x, state.jointFrom.y);
      const lb = localAnchor(b, x, y);
      if (tool === 'spring') {
        const rest = Math.hypot(x - state.jointFrom.x, y - state.jointFrom.y) * 0.8;
        addJoint(world, makeSpring(a, b, la.x, la.y, lb.x, lb.y, Math.max(20, rest), 300, 16));
        fx.pop();
        state.jointFrom = null;
        return 'Spring joined.';
      }
      if (tool === 'rope') {
        const rest = Math.hypot(x - state.jointFrom.x, y - state.jointFrom.y);
        addJoint(world, makeRope(a, b, la.x, la.y, lb.x, lb.y, Math.max(30, rest)));
        fx.pop();
        state.jointFrom = null;
        return 'Rope tied.';
      }
      // weld
      addJoint(world, makeWeld(a, b, la.x, la.y, lb.x, lb.y));
      fx.pop();
      state.jointFrom = null;
      return 'Welded solid.';
    }
    state.jointFrom = null;
    return '';
  }
  if (tool === 'pin') {
    const b = bodyAt(world, x, y);
    if (b && !b.label.startsWith('floor') && !b.label.startsWith('wall')) {
      b.isStatic = !b.isStatic;
      b.invMass = b.isStatic ? 0 : 1 / b.mass;
      b.invI = b.isStatic ? 0 : 1 / b.inertia;
      b.vx = 0; b.vy = 0; b.av = 0;
      fx.click();
      return b.isStatic ? 'Pinned in place.' : 'Set free.';
    }
    return '';
  }
  if (tool === 'bomb') {
    explode(world, x, y, 260, 900);
    fx.thud(900);
    return 'Boom.';
  }
  if (tool === 'well') {
    world.wells.push({ x, y, strength: 260000, radius: 220 });
    if (world.wells.length > 3) world.wells.shift();
    fx.pop();
    return 'Gravity well dropped.';
  }
  if (tool === 'erase') {
    const b = bodyAt(world, x, y);
    if (b && !b.isStatic) {
      removeBody(world, b);
      fx.click();
      return 'Removed.';
    }
    return '';
  }
  return '';
}

export function pointerUp(world, state, x, y, fx, onPartsUsed) {
  const tool = state.active;
  state.mouse.down = false;
  if (state.grabbed) { state.grabbed = null; return ''; }
  if (tool === 'ball' || tool === 'wheel' || tool === 'crate') {
    const drag = Math.hypot(x - state.mouse.startX, y - state.mouse.startY);
    const cx = (x + state.mouse.startX) / 2, cy = (y + state.mouse.startY) / 2;
    let body = null;
    if (tool === 'ball') {
      const r = Math.max(12, Math.min(60, 14 + drag * 0.25));
      body = addBody(world, makeCircle(cx, cy, r, spawnProps('ball', state.material)));
    } else if (tool === 'wheel') {
      const r = Math.max(16, Math.min(55, 22 + drag * 0.2));
      body = addBody(world, makeCircle(cx, cy, r, spawnProps('wheel', 'metal')));
      if (body) body.label = 'wheel';
    } else {
      const s = Math.max(24, Math.min(110, 40 + drag * 0.35));
      body = addBody(world, makeBox(cx, cy, s, s, spawnProps('crate', state.material)));
    }
    if (body) { fx.pop(); if (onPartsUsed) onPartsUsed(); return ''; }
    return 'Too many parts — erase some first.';
  }
  if (tool === 'plank') {
    const dx = x - state.mouse.startX, dy = y - state.mouse.startY;
    const len = Math.hypot(dx, dy);
    if (len < 30) return 'Drag further to lay a plank.';
    const cx = (x + state.mouse.startX) / 2, cy = (y + state.mouse.startY) / 2;
    const body = addBody(world, makePlank(cx, cy, len, 14, { ...spawnProps('plank', state.material), angle: Math.atan2(dy, dx) }));
    if (body) { fx.pop(); if (onPartsUsed) onPartsUsed(); return ''; }
    return 'Too many parts — erase some first.';
  }
  return '';
}

// Called every frame while the pointer is down with grab: spring the body to the pointer.
export function updateGrab(world, state, dt) {
  const g = state.grabbed;
  if (!g) return;
  const b = g.body;
  // Anchor point in world space.
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const ax = b.x + g.lx * c - g.ly * s;
  const ay = b.y + g.lx * s + g.ly * c;
  const dx = g.px - ax, dy = g.py - ay;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return;
  // Spring the anchor point toward the pointer, with damping.
  const avx = b.vx - b.av * (ay - b.y);
  const avy = b.vy + b.av * (ax - b.x);
  const stiffness = 42, damping = 7;
  const fx = (dx * stiffness - avx * damping) * b.mass;
  const fy = (dy * stiffness - avy * damping) * b.mass;
  b.vx += fx * b.invMass * dt;
  b.vy += fy * b.invMass * dt;
  const torque = (ax - b.x) * fy - (ay - b.y) * fx;
  b.av += torque * b.invI * dt;
  b.sleeping = false;
}

export function setGrabTarget(state, x, y) {
  if (state.grabbed) { state.grabbed.px = x; state.grabbed.py = y; }
}
