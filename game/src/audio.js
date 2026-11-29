// Synthesised sound effects with WebAudio: no audio files, nothing to load.
// Thuds scale with impact speed; pops mark spawns; a soft click marks UI.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let lastThud = 0;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function thud(speed, pan = 0) {
    if (muted) return;
    const c = ensure();
    if (!c || c.state === 'suspended') return;
    const now = performance.now();
    if (now - lastThud < 70) return; // impacts come in bursts; thin them out
    lastThud = now;
    const t = c.currentTime;
    const vol = Math.min(0.5, (speed / 900) * 0.5);
    // Low sine drop for the body of the hit.
    const osc = c.createOscillator();
    const og = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(60, 180 - speed * 0.08), t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    og.gain.setValueAtTime(vol, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(og).connect(c.destination);
    osc.start(t); osc.stop(t + 0.18);
    // Filtered noise burst for the crack.
    const len = Math.floor(c.sampleRate * 0.06);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const ng = c.createGain();
    ng.gain.setValueAtTime(vol * 0.7, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    src.connect(filter).connect(ng).connect(c.destination);
    src.start(t);
  }

  function pop() {
    if (muted) return;
    const c = ensure();
    if (!c || c.state === 'suspended') return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.07);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g).connect(c.destination);
    osc.start(t); osc.stop(t + 0.1);
  }

  function click() {
    if (muted) return;
    const c = ensure();
    if (!c || c.state === 'suspended') return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'square';
    osc.frequency.value = 1200;
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(g).connect(c.destination);
    osc.start(t); osc.stop(t + 0.05);
  }

  function fanfare() {
    if (muted) return;
    const c = ensure();
    if (!c || c.state === 'suspended') return;
    const t0 = c.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const t = t0 + i * 0.09;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(g).connect(c.destination);
      osc.start(t); osc.stop(t + 0.32);
    });
  }

  return {
    thud, pop, click, fanfare,
    resume() { const c = ensure(); if (c && c.state === 'suspended') c.resume(); },
    setMuted(m) { muted = m; },
    isMuted() { return muted; },
  };
}
