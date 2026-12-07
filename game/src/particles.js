// Juice: a pooled particle burst for goals and kicks, floating score text,
// and trauma-based screen shake. Nothing allocates in the hot loop — the
// pool is fixed and particles are reused.
import { VIEW } from './config.js';

const MAX_PARTICLES = 420;
const MAX_FLOATERS = 12;

export function createEffects() {
  const particles = [];
  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#ffffff', gravity: 0, drag: 1 });
  }
  const floaters = [];
  for (let i = 0; i < MAX_FLOATERS; i += 1) {
    floaters.push({ active: false, x: 0, y: 0, text: '', life: 0, maxLife: 1, color: '#ffffff', size: 28 });
  }
  return { particles, floaters, trauma: 0, time: 0 };
}

function spawnParticle(effects, x, y, vx, vy, life, size, color, gravity = 0, drag = 0.98) {
  for (const p of effects.particles) {
    if (p.active) continue;
    p.active = true;
    p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.life = life; p.maxLife = life;
    p.size = size; p.color = color;
    p.gravity = gravity; p.drag = drag;
    return;
  }
}

// A goal explodes: confetti in both kits' colours, gold sparks, and a ring.
export function burstGoal(effects, x, y, colors) {
  for (let i = 0; i < 90; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 120 + Math.random() * 420;
    spawnParticle(
      effects, x, y,
      Math.cos(angle) * speed, Math.sin(angle) * speed - 120,
      0.7 + Math.random() * 0.9, 3 + Math.random() * 5,
      colors[i % colors.length], 520, 0.985,
    );
  }
  for (let i = 0; i < 26; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 160;
    spawnParticle(effects, x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.5 + Math.random() * 0.5, 2 + Math.random() * 3, '#ffd166', 0, 0.96);
  }
}

// Dust where a boot meets the ball, and a puff when a player sprints.
export function burstKickDust(effects, x, y, dirX, dirY) {
  for (let i = 0; i < 8; i += 1) {
    spawnParticle(
      effects, x, y,
      dirX * (40 + Math.random() * 90) + (Math.random() - 0.5) * 60,
      dirY * (40 + Math.random() * 90) + (Math.random() - 0.5) * 60,
      0.3 + Math.random() * 0.25, 2 + Math.random() * 3, '#d8c9a3', 0, 0.92,
    );
  }
}

export function addFloater(effects, x, y, text, color, size = 30) {
  for (const f of effects.floaters) {
    if (f.active) continue;
    f.active = true;
    f.x = x; f.y = y; f.text = text;
    f.life = 1.4; f.maxLife = 1.4;
    f.color = color; f.size = size;
    return;
  }
}

// Trauma shakes the camera: add a lot on a goal, a little on a hard shot.
export function addTrauma(effects, amount) {
  effects.trauma = Math.min(1, effects.trauma + amount);
}

export function shakeOffset(effects) {
  const t = effects.trauma * effects.trauma;
  return {
    x: (Math.random() * 2 - 1) * 14 * t,
    y: (Math.random() * 2 - 1) * 14 * t,
  };
}

export function updateEffects(effects, dt) {
  effects.time += dt;
  effects.trauma = Math.max(0, effects.trauma - dt * 1.6);
  for (const p of effects.particles) {
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) { p.active = false; continue; }
    p.vy += p.gravity * dt;
    p.vx *= p.drag;
    p.vy *= p.drag;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.y > VIEW.height + 20) p.active = false;
  }
  for (const f of effects.floaters) {
    if (!f.active) continue;
    f.life -= dt;
    if (f.life <= 0) { f.active = false; continue; }
    f.y -= 42 * dt;
  }
}

export function drawEffects(ctx, effects) {
  for (const p of effects.particles) {
    if (!p.active) continue;
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + alpha * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of effects.floaters) {
    if (!f.active) continue;
    const alpha = Math.min(1, (f.life / f.maxLife) * 1.6);
    const pop = 1 + Math.max(0, (f.life / f.maxLife - 0.8)) * 0.6;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(f.x, f.y);
    ctx.scale(pop, pop);
    ctx.font = `900 ${f.size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(20, 8, 32, 0.85)';
    ctx.strokeText(f.text, 0, 0);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
