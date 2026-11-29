// Preset scenes: the yard's furniture and the four staged shots.
// Every scene builds from the same seeded RNG, so a screenshot is reproducible.
import { makeBox, makeCircle, makePlank, makeSpring, makeRope, makeWeld, addBody, addJoint } from './physics.js';
import { materialProps } from './materials.js';

export const YARD = { w: 1280, h: 720, floor: 660 };

export function buildYard(world) {
  // Floor and walls are static stone; the floor is the yard's concrete slab.
  const stone = materialProps('stone');
  addBody(world, makeBox(640, YARD.floor + 30, 1400, 60, { static: true, color: '#6b6560', edge: '#45403c', material: 'stone', label: 'floor' }));
  addBody(world, makeBox(-30, 360, 60, 760, { static: true, color: '#6b6560', edge: '#45403c', material: 'stone', label: 'wall-left' }));
  addBody(world, makeBox(1310, 360, 60, 760, { static: true, color: '#6b6560', edge: '#45403c', material: 'stone', label: 'wall-right' }));
  // Back-wall shelf the player can rest planks on.
  addBody(world, makeBox(1180, 430, 130, 18, { static: true, color: '#8a5a24', edge: '#5f3d16', material: 'wood', label: 'shelf' }));
}

function crate(world, x, y, size, material, angle = 0) {
  const m = materialProps(material);
  return addBody(world, makeBox(x, y, size, size, {
    angle, density: m.density, restitution: m.restitution, friction: m.friction,
    color: m.color, edge: m.edge, material, label: 'crate-' + material,
  }));
}

function ball(world, x, y, r, material) {
  const m = materialProps(material);
  return addBody(world, makeCircle(x, y, r, {
    density: m.density, restitution: m.restitution, friction: m.friction,
    color: m.color, edge: m.edge, material, label: 'ball-' + material,
  }));
}

function plank(world, x, y, len, thick, material, angle = 0) {
  const m = materialProps(material);
  return addBody(world, makePlank(x, y, len, thick, {
    angle, density: m.density, restitution: m.restitution, friction: m.friction,
    color: m.color, edge: m.edge, material, label: 'plank-' + material,
  }));
}

// A stack of crates and planks on a low platform, with a wrecking ball on a
// rope swinging in from the crane arm. Built to fall apart beautifully.
export function buildTowerScene(world) {
  buildYard(world);
  const rng = world.rng;
  // Platform the tower stands on.
  const wood = materialProps('wood');
  addBody(world, makeBox(430, 600, 340, 22, { static: true, color: wood.color, edge: wood.edge, material: 'wood', label: 'platform' }));
  addBody(world, makeBox(280, 630, 20, 60, { static: true, color: wood.color, edge: wood.edge, material: 'wood', label: 'platform-leg' }));
  addBody(world, makeBox(580, 630, 20, 60, { static: true, color: wood.color, edge: wood.edge, material: 'wood', label: 'platform-leg' }));
  // Tower: three rows of crates, planks between them, a ball on top.
  const sizes = [64, 64, 64];
  let y = 600 - 11 - 32;
  const tower = [];
  for (let row = 0; row < 3; row++) {
    const count = 3 - row;
    for (let i = 0; i < count; i++) {
      const x = 430 + (i - (count - 1) / 2) * 68 + (rng() - 0.5) * 4;
      tower.push(crate(world, x, y, sizes[row], row === 2 ? 'stone' : 'wood'));
    }
    y -= 64;
    if (row < 2) {
      plank(world, 430, y + 8, 220 - row * 30, 14, 'wood', (rng() - 0.5) * 0.03);
      y -= 14;
    }
  }
  ball(world, 430, y - 18, 22, 'rubber');
  // Crane arm + wrecking ball on a rope, already swinging.
  const metal = materialProps('metal');
  addBody(world, makeBox(950, 120, 260, 20, { static: true, color: metal.color, edge: metal.edge, material: 'metal', label: 'crane-arm' }));
  addBody(world, makeBox(1070, 200, 20, 180, { static: true, color: metal.color, edge: metal.edge, material: 'metal', label: 'crane-post' }));
  const anchor = addBody(world, makeCircle(860, 132, 6, { static: true, color: '#333', edge: '#111', label: 'crane-hook' }));
  const wreck = ball(world, 700, 260, 42, 'metal');
  wreck.vx = 320; wreck.label = 'wrecking-ball';
  addJoint(world, makeRope(anchor, wreck, 0, 0, 0, 0, 190));
  // A few loose balls and a springy plank on the ground for texture.
  ball(world, 180, 620, 26, 'rubber');
  ball(world, 240, 630, 18, 'wood');
  plank(world, 1050, 630, 150, 14, 'wood', 0.12);
  return { tower, wreck, challenge: 'tower' };
}

// Two cliffs with a gap; a plank bridge welded together, a metal wheel
// rolling across it, loose planks waiting to be placed.
export function buildBridgeScene(world) {
  buildYard(world);
  const stone = materialProps('stone');
  const cliffL = addBody(world, makeBox(240, 560, 480, 200, { static: true, color: stone.color, edge: stone.edge, material: 'stone', label: 'cliff-left' }));
  const cliffR = addBody(world, makeBox(1040, 560, 480, 200, { static: true, color: stone.color, edge: stone.edge, material: 'stone', label: 'cliff-right' }));
  // The bridge: five planks welded end to end across the gap. The deck sits
  // a touch BELOW the cliff tops, so a wheel rolling in drops onto it
  // instead of smacking into a plank's end face. A stone pier in the middle
  // carries the deck, the way a real bridge is built.
  addBody(world, makeBox(640, 578, 60, 180, { static: true, color: stone.color, edge: stone.edge, material: 'stone', label: 'pier' }));
  let prev = null;
  const bridge = [];
  for (let i = 0; i < 5; i++) {
    const p = plank(world, 516 + i * 62, 476 + (i === 2 ? 5 : 0), 62, 14, 'wood', i === 2 ? 0.03 : 0);
    bridge.push(p);
    if (prev) addJoint(world, makeWeld(prev, p, 31, 0, -31, 0));
    prev = p;
  }
  // Anchor the bridge ends to the cliff edges so it holds a wheel.
  addJoint(world, makeWeld(cliffL, bridge[0], 240, -84, -36, 0));
  addJoint(world, makeWeld(cliffR, bridge[4], -240, -84, 36, 0));
  // A wheel rolls in from the left cliff toward the bridge. It is light
  // for its size, so the plank bridge holds it without sagging.
  const wheel = ball(world, 320, 420, 30, 'metal');
  wheel.vx = 520; wheel.friction = 0.1; wheel.label = 'bridge-wheel';
  wheel.mass *= 0.45; wheel.invMass = 1 / wheel.mass;
  wheel.inertia *= 0.45; wheel.invI = 1 / wheel.inertia;
  // Loose planks and a spare ball on the right cliff, clear of the wheel's
  // lane (the wheel stops well before x=1100) and of the right wall.
  plank(world, 1160, 440, 120, 14, 'wood', -0.05);
  plank(world, 1160, 425, 120, 14, 'wood', 0.04);
  ball(world, 1240, 440, 20, 'rubber');
  return { bridge, wheel, challenge: 'bridge' };
}

// A bucket on a ramp; a rubber ball drops from a funnel of planks above it.
export function buildBucketScene(world) {
  buildYard(world);
  const metal = materialProps('metal');
  // Bucket: a U of static metal walls. The mouth sits past the ramp's lower
  // end with a real drop, so a ball launched off the ramp falls in.
  addBody(world, makeBox(830, 620, 170, 16, { static: true, color: metal.color, edge: metal.edge, material: 'metal', label: 'bucket-floor' }));
  addBody(world, makeBox(752, 590, 16, 60, { static: true, color: metal.color, edge: metal.edge, material: 'metal', label: 'bucket-left' }));
  addBody(world, makeBox(908, 580, 16, 90, { static: true, color: metal.color, edge: metal.edge, material: 'metal', label: 'bucket-right' }));
  // Ramp the ball rolls down, fixed scenery held by two posts. It starts
  // high on the left and slopes down to the right, toward the bucket.
  const wood = materialProps('wood');
  addBody(world, makePlank(520, 380, 420, 16, { static: true, angle: 0.5, color: wood.color, edge: wood.edge, material: 'wood', label: 'ramp' }));
  addBody(world, makeBox(400, 380, 18, 130, { static: true, color: '#8a5a24', edge: '#5f3d16', material: 'wood', label: 'ramp-post' }));
  addBody(world, makeBox(650, 510, 18, 120, { static: true, color: '#8a5a24', edge: '#5f3d16', material: 'wood', label: 'ramp-post' }));
  // Funnel planks guiding the drop, wide enough for the ball to pass.
  addBody(world, makePlank(320, 250, 170, 14, { static: true, angle: 0.45, color: wood.color, edge: wood.edge, material: 'wood', label: 'funnel' }));
  addBody(world, makePlank(530, 230, 170, 14, { static: true, angle: -0.45, color: wood.color, edge: wood.edge, material: 'wood', label: 'funnel' }));
  const drop = ball(world, 430, 150, 24, 'rubber');
  drop.label = 'bucket-ball';
  // Domino row on the floor for motion in the foreground.
  for (let i = 0; i < 6; i++) {
    const d = plank(world, 150 + i * 46, 632, 12, 56, 'wood', i === 0 ? -0.12 : 0);
    d.label = 'domino';
  }
  return { drop, challenge: 'bucket' };
}

// Free play: a catapult, a seesaw, a spring trampoline and scattered parts.
export function buildSandboxScene(world) {
  buildYard(world);
  // Catapult: plank on a fulcrum, spring underneath, ball on the arm.
  addBody(world, makeBox(300, 630, 60, 60, { static: true, color: '#8a5a24', edge: '#5f3d16', material: 'wood', label: 'fulcrum' }));
  const arm = plank(world, 300, 596, 260, 14, 'wood', -0.18);
  arm.label = 'catapult-arm';
  const armBase = addBody(world, makeCircle(300, 612, 8, { static: true, color: '#333', edge: '#111', label: 'catapult-pin' }));
  addJoint(world, makeSpring(armBase, arm, 0, 0, -90, 0, 12, 500, 20));
  ball(world, 190, 560, 22, 'rubber').label = 'catapult-ball';
  // Seesaw on the right.
  addBody(world, makeBox(950, 630, 60, 60, { static: true, color: '#8a5a24', edge: '#5f3d16', material: 'wood', label: 'seesaw-base' }));
  const seesaw = plank(world, 950, 596, 240, 14, 'metal', 0.1);
  seesaw.label = 'seesaw';
  const seePin = addBody(world, makeCircle(950, 612, 8, { static: true, color: '#333', edge: '#111', label: 'seesaw-pin' }));
  addJoint(world, makeSpring(seePin, seesaw, 0, 0, 0, 0, 10, 800, 30));
  ball(world, 880, 560, 20, 'stone').label = 'seesaw-ball';
  // Spring trampoline in the middle.
  const tramp = plank(world, 620, 620, 170, 14, 'rubber', 0);
  tramp.label = 'trampoline';
  const t1 = addBody(world, makeCircle(550, 648, 6, { static: true, color: '#333', edge: '#111', label: 'tramp-pin' }));
  const t2 = addBody(world, makeCircle(690, 648, 6, { static: true, color: '#333', edge: '#111', label: 'tramp-pin' }));
  addJoint(world, makeSpring(t1, tramp, 0, 0, -80, 0, 26, 700, 18));
  addJoint(world, makeSpring(t2, tramp, 0, 0, 80, 0, 26, 700, 18));
  ball(world, 620, 540, 24, 'rubber').label = 'tramp-ball';
  // Scattered crates and planks.
  crate(world, 90, 620, 56, 'wood');
  crate(world, 1180, 620, 56, 'stone');
  plank(world, 1150, 600, 130, 14, 'wood', 0.2);
  ball(world, 1200, 560, 18, 'metal');
  return { challenge: 'sandbox' };
}

export const SCENES = {
  tower: buildTowerScene,
  bridge: buildBridgeScene,
  bucket: buildBucketScene,
  sandbox: buildSandboxScene,
};
