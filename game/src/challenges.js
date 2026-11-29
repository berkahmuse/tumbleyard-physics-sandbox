// Challenges: goals beyond free play, with progress and stars.
// Each challenge watches the world and reports progress 0..1 and completion.
export const CHALLENGES = {
  tower: {
    id: 'tower',
    title: 'Topple the Tower',
    blurb: 'Knock at least 80% of the tower crates off their platform. Wrecking balls help.',
    stars: (state) => (state.progress >= 1 ? 3 : state.progress >= 0.6 ? 2 : state.progress >= 0.3 ? 1 : 0),
  },
  bridge: {
    id: 'bridge',
    title: 'Bridge the Gap',
    blurb: 'Get the wheel across the gap to the right cliff. Weld planks to hold it up.',
    stars: (state) => (state.done ? (state.partsUsed <= 6 ? 3 : state.partsUsed <= 10 ? 2 : 1) : 0),
  },
  bucket: {
    id: 'bucket',
    title: 'Bucket Drop',
    blurb: 'Land the rubber ball in the metal bucket. Aim the ramp, then let go.',
    stars: (state) => (state.done ? (state.timeSec <= 12 ? 3 : state.timeSec <= 25 ? 2 : 1) : 0),
  },
  sandbox: {
    id: 'sandbox',
    title: 'Free Play',
    blurb: 'No goal — just build. Catapult, seesaw, trampoline: break things and rebuild them better.',
    stars: () => 0,
  },
};

export function createChallengeState(id) {
  return {
    id, progress: 0, done: false, partsUsed: 0, timeSec: 0,
    message: '', startedAt: 0, towerTotal: 0, towerFallen: 0,
  };
}

// Called every step; returns a short event string when something notable happens.
export function updateChallenge(world, state, scene, dt) {
  state.timeSec += dt;
  if (state.done) return '';
  if (state.id === 'tower' && scene && scene.tower) {
    if (state.towerTotal === 0) state.towerTotal = scene.tower.length;
    let fallen = 0;
    for (const b of scene.tower) {
      if (b.y > 620 || Math.abs(b.x - 430) > 210) fallen++;
    }
    state.towerFallen = fallen;
    const p = state.towerTotal > 0 ? fallen / state.towerTotal : 0;
    state.progress = Math.min(1, p / 0.8);
    if (state.progress >= 1) {
      state.done = true;
      return 'Tower toppled! The yard is yours.';
    }
    return '';
  }
  if (state.id === 'bridge' && scene && scene.wheel) {
    const w = scene.wheel;
    state.progress = Math.max(0, Math.min(1, (w.x - 320) / (830 - 320)));
    if (w.x > 830 && w.y > 430 && w.y < 560) {
      state.done = true;
      state.progress = 1;
      return 'The wheel made it across!';
    }
    if (w.y > 640) {
      state.message = 'The wheel fell in the gap — rebuild the bridge and try again.';
    }
    return '';
  }
  if (state.id === 'bucket' && scene && scene.drop) {
    const b = scene.drop;
    state.progress = b.y > 500 ? Math.max(state.progress, 0.6) : Math.max(state.progress, b.y / 700);
    if (b.x > 760 && b.x < 900 && b.y > 560 && b.y < 625) {
      state.done = true;
      state.progress = 1;
      return 'Splash! Ball in the bucket.';
    }
    if (b.y > 640 && !(b.x > 760 && b.x < 900)) {
      state.message = 'Missed the bucket — reset the drop and aim again.';
    }
    return '';
  }
  return '';
}
