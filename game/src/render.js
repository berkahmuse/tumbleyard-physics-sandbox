// Rendering: canvas drawing for the yard, the parts, the joints and the
// impact effects. Materials get a drawn texture (grain, rivets, rings) so
// the scene reads as built, not dumped.
import { worldVerts } from './physics.js';

export function createParticles() {
  return { list: [] };
}

export function burst(particles, x, y, speed, color, count = 10) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 40 + Math.random() * Math.min(320, speed * 0.5);
    particles.list.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      life: 0.5 + Math.random() * 0.4, age: 0, size: 2 + Math.random() * 4, color,
    });
  }
  if (particles.list.length > 400) particles.list.splice(0, particles.list.length - 400);
}

export function stepParticles(particles, dt) {
  for (const p of particles.list) {
    p.age += dt;
    p.vy += 700 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  particles.list = particles.list.filter((p) => p.age < p.life && p.y < 720);
}

function drawSky(ctx, w, h, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#2b3a55');
  sky.addColorStop(0.55, '#4a5a75');
  sky.addColorStop(1, '#7a6a58');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Low sun and drifting clouds.
  ctx.fillStyle = 'rgba(255, 214, 130, 0.9)';
  ctx.beginPath(); ctx.arc(1120, 110, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  for (let i = 0; i < 4; i++) {
    const cx = ((time * 6 + i * 340) % (w + 260)) - 130;
    const cy = 70 + i * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 40, cy + 6, 50, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant junkyard silhouette: cranes, containers, a water tower.
  ctx.fillStyle = 'rgba(20, 26, 38, 0.55)';
  ctx.fillRect(60, 560, 120, 100);
  ctx.fillRect(200, 580, 90, 80);
  ctx.fillRect(1080, 540, 140, 120);
  ctx.beginPath(); ctx.arc(1150, 520, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(1144, 540, 12, 40);
  ctx.fillStyle = 'rgba(20, 26, 38, 0.4)';
  ctx.fillRect(700, 600, 8, 60);
  ctx.fillRect(700, 600, 90, 8);
  // Ground grid so motion reads.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 80) {
    ctx.beginPath(); ctx.moveTo(x, 660); ctx.lineTo(x, h); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(0, 660, w, h - 660);
}

function woodGrain(ctx, body, verts) {
  ctx.strokeStyle = 'rgba(90, 55, 15, 0.35)';
  ctx.lineWidth = 1.5;
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  // Grain lines run along the body's long axis in local space.
  const len = Math.max(...verts.map((v) => Math.abs(v.x)));
  const half = Math.max(...verts.map((v) => Math.abs(v.y)));
  for (let off = -half + 6; off < half; off += 9) {
    ctx.beginPath();
    ctx.moveTo(body.x + (-len + 6) * c - off * s, body.y + (-len + 6) * s + off * c);
    ctx.lineTo(body.x + (len - 6) * c - off * s, body.y + (len - 6) * s + off * c);
    ctx.stroke();
  }
}

function drawBody(ctx, body) {
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  ctx.fillStyle = body.color;
  ctx.strokeStyle = body.edge;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (body.kind === 'circle') {
    ctx.arc(0, 0, body.r, 0, Math.PI * 2);
  } else {
    ctx.moveTo(body.verts[0].x, body.verts[0].y);
    for (let i = 1; i < body.verts.length; i++) ctx.lineTo(body.verts[i].x, body.verts[i].y);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  // Material texture.
  if (body.material === 'wood' && body.kind === 'poly') {
    ctx.restore();
    ctx.save();
    woodGrain(ctx, body, body.verts);
    ctx.restore();
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);
  }
  if (body.material === 'metal') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    if (body.kind === 'circle') ctx.arc(-body.r * 0.3, -body.r * 0.3, body.r * 0.35, 0, Math.PI * 2);
    else ctx.ellipse(0, -Math.abs(body.verts[0]?.y ?? 10) * 0.4, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Rivets on metal boxes.
    if (body.kind === 'poly') {
      ctx.fillStyle = body.edge;
      for (const v of body.verts) {
        ctx.beginPath(); ctx.arc(v.x * 0.82, v.y * 0.82, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (body.material === 'rubber' && body.kind === 'circle') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, body.r * 0.55, 0, Math.PI * 2); ctx.stroke();
    // Spokes so rolling reads.
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(body.r * 0.8, 0);
    ctx.moveTo(0, 0); ctx.lineTo(-body.r * 0.8, 0);
    ctx.stroke();
  }
  if (body.material === 'stone') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.beginPath();
    if (body.kind === 'circle') ctx.arc(body.r * 0.25, body.r * 0.3, body.r * 0.4, 0, Math.PI * 2);
    else ctx.ellipse(0, 0, 14, 8, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sleeping bodies look settled.
  if (body.sleeping) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    ctx.beginPath();
    if (body.kind === 'circle') ctx.arc(0, 0, body.r, 0, Math.PI * 2);
    else {
      ctx.moveTo(body.verts[0].x, body.verts[0].y);
      for (let i = 1; i < body.verts.length; i++) ctx.lineTo(body.verts[i].x, body.verts[i].y);
      ctx.closePath();
    }
    ctx.fill();
  }
  ctx.restore();
}

function anchorWorld(body, lx, ly) {
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function drawJoints(ctx, world) {
  for (const j of world.joints) {
    const a = anchorWorld(j.a, j.ax, j.ay);
    const b = anchorWorld(j.b, j.bx, j.by);
    if (j.type === 'spring') {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist, ny = dy / dist;
      const px = -ny, py = nx;
      const coils = 7;
      ctx.moveTo(a.x, a.y);
      for (let i = 1; i < coils; i++) {
        const t = i / coils;
        const off = (i % 2 === 0 ? 1 : -1) * 7;
        ctx.lineTo(a.x + dx * t + px * off, a.y + dy * t + py * off);
      }
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    } else if (j.type === 'rope') {
      ctx.strokeStyle = '#e8d8a8';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    } else if (j.type === 'weld') {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8a5a24';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

export function render(ctx, world, view, ui) {
  const { w, h } = view;
  ctx.clearRect(0, 0, w, h);
  // Screen shake decays on its own.
  const shake = ui.shake ?? 0;
  ctx.save();
  if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  drawSky(ctx, w, h, world.time);
  // Gravity wells glow.
  for (const well of world.wells) {
    const g = ctx.createRadialGradient(well.x, well.y, 4, well.x, well.y, well.radius);
    g.addColorStop(0, 'rgba(150, 110, 255, 0.5)');
    g.addColorStop(1, 'rgba(150, 110, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(well.x, well.y, well.radius, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b79cff';
    ctx.beginPath(); ctx.arc(well.x, well.y, 8, 0, Math.PI * 2); ctx.fill();
  }
  drawJoints(ctx, world);
  for (const b of world.bodies) drawBody(ctx, b);
  // Particles and impact flashes.
  for (const p of ui.particles.list) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Ghost preview of the part about to be placed.
  if (ui.ghost) {
    const gh = ui.ghost;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.translate(gh.x, gh.y);
    ctx.rotate(gh.angle ?? 0);
    ctx.fillStyle = gh.color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    if (gh.kind === 'circle') ctx.arc(0, 0, gh.r, 0, Math.PI * 2);
    else {
      ctx.moveTo(gh.verts[0].x, gh.verts[0].y);
      for (let i = 1; i < gh.verts.length; i++) ctx.lineTo(gh.verts[i].x, gh.verts[i].y);
      ctx.closePath();
    }
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // Grab line from the pointer to the grabbed body.
  if (ui.grab) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ui.grab.px, ui.grab.py);
    ctx.lineTo(ui.grab.bx, ui.grab.by);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(ui.grab.px, ui.grab.py, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
