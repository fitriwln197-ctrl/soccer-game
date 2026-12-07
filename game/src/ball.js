// The ball: position, velocity, and a little height (z) so a struck shot
// visibly rises off the grass and drops back down. All of the bounce and
// roll lives here; who owns the ball lives in world.js.
import { BALL_RADIUS, GOAL, PITCH, SPEED } from './config.js';

export function createBall() {
  return {
    x: PITCH.x + PITCH.width / 2,
    y: PITCH.y + PITCH.height / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null, // the player dribbling it, or null while it is loose
    lastTouch: null,
    noPickupUntil: 0, // staged shots keep the ball uncatchable until it lands
    noDeflectUntil: 0, // a fresh strike cannot be blocked point-blank
    trail: [], // recent positions, drawn as a speed streak
  };
}

export function resetBall(ball) {
  ball.x = PITCH.x + PITCH.width / 2;
  ball.y = PITCH.y + PITCH.height / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.lastTouch = null;
  ball.noPickupUntil = 0;
  ball.trail.length = 0;
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

// Strike the ball toward (tx, ty) with a 0..1 power. A hard strike also
// lifts it, so a shot rises before it drops.
export function strikeBall(ball, tx, ty, power, lift = 0) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  const speed = SPEED.shotBase * 0.55 + SPEED.shotCharge * power;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = lift * (140 + 260 * power);
  ball.owner = null;
  ball.trail.length = 0;
}

// Roll, bounce off the pitch walls and posts, and fall back to the grass.
// Returns 'home' or 'away' when the ball crosses a goal line inside the
// mouth, otherwise null. The caller owns the goal itself.
export function updateBall(ball, dt, onBounce) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const friction = Math.exp(-SPEED.ballFriction * dt);
  ball.vx *= friction;
  ball.vy *= friction;
  if (ballSpeed(ball) < 4) { ball.vx = 0; ball.vy = 0; }

  // Height: gravity pulls it down, the grass bounces it back, softer each time.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= 620 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 60) {
        ball.vz = -ball.vz * 0.42;
        if (onBounce) onBounce();
      } else {
        ball.vz = 0;
      }
    }
  }

  const goalTop = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
  const goalBottom = goalTop + GOAL.mouth;
  const inMouth = ball.y > goalTop + BALL_RADIUS && ball.y < goalBottom - BALL_RADIUS;

  // Left and right walls: open inside the goal mouth, solid everywhere else.
  if (ball.x - BALL_RADIUS < PITCH.x && !inMouth) {
    ball.x = PITCH.x + BALL_RADIUS;
    ball.vx = Math.abs(ball.vx) * 0.62;
    if (onBounce) onBounce();
  } else if (ball.x + BALL_RADIUS > PITCH.x + PITCH.width && !inMouth) {
    ball.x = PITCH.x + PITCH.width - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx) * 0.62;
    if (onBounce) onBounce();
  }
  if (ball.y - BALL_RADIUS < PITCH.y) {
    ball.y = PITCH.y + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.62;
    if (onBounce) onBounce();
  } else if (ball.y + BALL_RADIUS > PITCH.y + PITCH.height) {
    ball.y = PITCH.y + PITCH.height - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.62;
    if (onBounce) onBounce();
  }

  // The posts are solid circles; the ball ricochets off them.
  for (const px of [PITCH.x, PITCH.x + PITCH.width]) {
    for (const py of [goalTop, goalBottom]) {
      const dx = ball.x - px;
      const dy = ball.y - py;
      const d = Math.hypot(dx, dy);
      const min = BALL_RADIUS + GOAL.postRadius;
      if (d > 0 && d < min) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = px + nx * min;
        ball.y = py + ny * min;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx * 0.8;
          ball.vy -= 2 * dot * ny * 0.8;
          if (onBounce) onBounce();
        }
      }
    }
  }

  // Goal detection: past the line, inside the mouth, still low enough to count.
  if (ball.x < PITCH.x - 4 && inMouth && ball.z < 60) return 'home';
  if (ball.x > PITCH.x + PITCH.width + 4 && inMouth && ball.z < 60) return 'away';
  return null;
}

// Keep a short trail for the speed streak the renderer draws.
export function recordBallTrail(ball) {
  ball.trail.unshift({ x: ball.x, y: ball.y });
  if (ball.trail.length > 7) ball.trail.pop();
}
