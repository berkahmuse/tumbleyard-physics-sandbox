// Materials: what a part is made of changes how it behaves and looks.
// Density is mass per 1000 px^2, restitution is bounciness, friction is grip.
export const MATERIALS = {
  wood: {
    name: 'Wood', density: 0.9, restitution: 0.12, friction: 0.65,
    color: '#d8a05a', edge: '#8a5a24', dark: '#a97a3a',
    blurb: 'Light, grippy planks and crates. The builder’s best friend.',
  },
  metal: {
    name: 'Metal', density: 2.4, restitution: 0.2, friction: 0.35,
    color: '#9fb4c4', edge: '#4d6478', dark: '#6d8598',
    blurb: 'Heavy and slick. Great for wrecking balls and anchors.',
  },
  rubber: {
    name: 'Rubber', density: 1.1, restitution: 0.82, friction: 0.9,
    color: '#e4574d', edge: '#8f2b24', dark: '#b03a32',
    blurb: 'Super bouncy. Balls that never sit still.',
  },
  stone: {
    name: 'Stone', density: 3.2, restitution: 0.05, friction: 0.85,
    color: '#a9a49b', edge: '#5f5a52', dark: '#7d776d',
    blurb: 'Dense and dead. Holds a tower down — or crushes it.',
  },
};

export function materialProps(name) {
  return MATERIALS[name] ?? MATERIALS.wood;
}

export function materialNames() { return Object.keys(MATERIALS); }
