// The ten players on the pitch: where they stand, how fast they run, how
// much sprint they have left, and who the human is controlling right now.
import { FORMATION, GOAL, PITCH, PLAYER_RADIUS, SPEED, STAMINA } from './config.js';

export function createPlayers(home, away) {
  const players = [];
  for (let i = 0; i < FORMATION.length; i += 1) {
    players.push(makePlayer(i, 'home', home, FORMATION[i]));
    players.push(makePlayer(i, 'away', away, FORMATION[i]));
  }
  return players;
}

function makePlayer(index, side, team, spot) {
  return {
    index,
    side,
    team,
    role: spot.role,
    number: index === 0 ? 1 : index + 1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: side === 'home' ? 0 : Math.PI, // radians; home faces right
    stamina: STAMINA.max,
    speedBoost: 0, // a tackle lunge briefly raises top speed
    tackleCooldown: 0,
    shotCooldown: 0, // the AI waits a beat between shots
    passCooldown: 0, // and a beat between passes, so two players cannot ping-pong the ball forever
    stumble: 0, // seconds of reduced control after a missed tackle
    homeX: 0, // formation anchor, used by the AI when play resets
    homeY: 0,
    spot,
  };
}

// Place both teams in formation for a kickoff. `kickingSide` lines its
// forward up on the ball.
export function resetFormation(players, kickingSide) {
  for (const p of players) {
    const fx = p.side === 'home' ? p.spot.x : 1 - p.spot.x;
    const fy = p.spot.y;
    p.homeX = PITCH.x + fx * PITCH.width;
    p.homeY = PITCH.y + fy * PITCH.height;
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.stamina = STAMINA.max;
    p.speedBoost = 0;
    p.tackleCooldown = 0;
    p.stumble = 0;
    p.facing = p.side === 'home' ? 0 : Math.PI;
    if (p.role === 'FW' && p.side === kickingSide) {
      p.x = PITCH.x + PITCH.width / 2 + (p.side === 'home' ? -26 : 26);
      p.y = PITCH.y + PITCH.height / 2;
    }
  }
}

// Move a player toward (tx, ty) at up to `speed`, with stamina shaping the
// sprint. Returns nothing; the player is clamped inside the pitch.
export function movePlayerToward(player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) {
    player.vx *= 0.8;
    player.vy *= 0.8;
    return;
  }
  const capped = Math.min(speed, dist / dt);
  player.vx = (dx / dist) * capped;
  player.vy = (dy / dist) * capped;
  player.facing = Math.atan2(dy, dx);
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  clampToPitch(player);
}

export function clampToPitch(player) {
  const margin = PLAYER_RADIUS + 2;
  player.x = Math.max(PITCH.x + margin, Math.min(PITCH.x + PITCH.width - margin, player.x));
  player.y = Math.max(PITCH.y + margin, Math.min(PITCH.y + PITCH.height - margin, player.y));
}

// The human's player: keyboard / joystick / click-to-move steering, with a
// sprint that drains stamina and a tackle lunge on demand. `hasBall` is true
// while this player dribbles, which slows them down a little.
export function updateControlledPlayer(player, input, dt, hasBall = false) {
  if (player.stumble > 0) player.stumble -= dt;
  if (player.tackleCooldown > 0) player.tackleCooldown -= dt;
  if (player.speedBoost > 0) player.speedBoost -= dt;

  let mx = input.moveX;
  let my = input.moveY;
  if (input.moveTarget && Math.hypot(mx, my) < 0.05) {
    const dx = input.moveTarget.x - player.x;
    const dy = input.moveTarget.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 14) {
      mx = dx / dist;
      my = dy / dist;
    } else {
      input.moveTarget = null;
    }
  }
  const moving = Math.hypot(mx, my) > 0.05;
  const wantSprint = input.sprint && player.stamina > 1 && moving;
  // Dribbling slows the carrier down, so a pressing defender can catch up.
  const topSpeed = ((wantSprint ? SPEED.sprint : SPEED.walk)
    * (player.stumble > 0 ? 0.45 : 1)
    + (player.speedBoost > 0 ? 90 : 0))
    * (hasBall ? 0.85 : 1);
  if (wantSprint) player.stamina = Math.max(0, player.stamina - STAMINA.drainPerSecond * dt);
  else player.stamina = Math.min(STAMINA.max, player.stamina + STAMINA.regenPerSecond * dt);

  if (moving) {
    const len = Math.hypot(mx, my) || 1;
    player.vx = (mx / len) * topSpeed;
    player.vy = (my / len) * topSpeed;
    player.facing = Math.atan2(my, mx);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    clampToPitch(player);
  } else {
    player.vx *= 0.86;
    player.vy *= 0.86;
  }
}

// A short burst toward the ball: the tackle. Returns true when the lunge starts.
export function tryTackle(player, ball) {
  if (player.tackleCooldown > 0 || player.stumble > 0) return false;
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 74) return false;
  player.tackleCooldown = 0.8;
  player.speedBoost = 0.28;
  player.vx = (dx / (dist || 1)) * 420;
  player.vy = (dy / (dist || 1)) * 420;
  return true;
}

// Keep players from standing inside each other: a soft push-apart.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 2;
      if (dist > 0 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        clampToPitch(a);
        clampToPitch(b);
      }
    }
  }
}

// The goal mouth, as a point, for the keeper and the shooters to aim at.
export function goalCenter(side) {
  const y = PITCH.y + PITCH.height / 2;
  return side === 'home'
    ? { x: PITCH.x, y }
    : { x: PITCH.x + PITCH.width, y };
}

export function goalMouthCorners(side) {
  const top = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
  const bottom = top + GOAL.mouth;
  const x = side === 'home' ? PITCH.x : PITCH.x + PITCH.width;
  return [{ x, y: top + 14 }, { x, y: bottom - 14 }];
}
