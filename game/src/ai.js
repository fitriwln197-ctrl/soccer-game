// The brains of the nine players the human does not control: teammates who
// hold shape and support the ball, opponents who press, attack and defend,
// and two goalkeepers who guard the line. Difficulty scales the away side.
import { difficultyAt, GOAL, MATCH_SECONDS, PITCH, PLAYER_RADIUS, SPEED } from './config.js';
import { goalCenter, goalMouthCorners, movePlayerToward } from './players.js';

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function nearestTo(players, side, x, y, exclude = null) {
  let best = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (p.side !== side || p === exclude) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) { bestDist = d; best = p; }
  }
  return best;
}

// Where a player should stand when their team has the ball: push up the
// pitch, spread wide, and stay goal-side of the ball when defending.
export function supportPosition(player, ball, attacking) {
  const attackDir = player.side === 'home' ? 1 : -1;
  const ballT = (ball.x - PITCH.x) / PITCH.width; // 0..1, left to right
  const push = attacking ? 0.16 : -0.1;
  const tx = PITCH.x + (player.homeX - PITCH.x) + attackDir * push * PITCH.width * (player.role === 'FW' ? 1.4 : 1);
  // Wingers drift toward the ball's lane; the midfield holds the middle.
  const lanePull = player.role === 'DF' ? 0.25 : 0.45;
  const ty = player.homeY + (ball.y - player.homeY) * lanePull * (attacking ? 1 : 0.6);
  return {
    x: Math.max(PITCH.x + 30, Math.min(PITCH.x + PITCH.width - 30, tx)),
    y: Math.max(PITCH.y + 30, Math.min(PITCH.y + PITCH.height - 30, ty)),
    _ballT: ballT,
  };
}

// The goalkeeper: shuffle along the line between the posts, tracking the
// ball, and dive when a shot is coming at the goal.
export function updateGoalkeeper(keeper, ball, dt) {
  const goal = goalCenter(keeper.side);
  const guardX = goal.x + (keeper.side === 'home' ? 26 : -26);
  const lineY = PITCH.y + PITCH.height / 2;
  const ballTowardGoal = keeper.side === 'home' ? ball.vx < -260 : ball.vx > 260;
  const shotComing = ballTowardGoal && Math.abs(ball.y - lineY) < GOAL.mouth && distance(ball, goal) < 480;
  let targetX = guardX;
  let targetY = lineY + (ball.y - lineY) * 0.55;
  let speed = SPEED.walk * 0.85;
  if (shotComing) {
    // Dive: sprint at the ball's line, cutting the angle.
    targetY = ball.y + (ball.vy * 0.12);
    speed = SPEED.sprint * 1.2;
  }
  movePlayerToward(keeper, targetX, targetY, speed, dt);
}

// One AI player per frame. `context` carries the world the AI reads.
export function updateAiPlayer(player, context, dt) {
  const { ball, players, elapsed, rng } = context;
  const diff = difficultyAt(elapsed);
  const isAway = player.side === 'away';
  const speedScale = isAway ? diff.speed : 1;
  const myGoal = goalCenter(player.side);
  const theirGoal = goalCenter(player.side === 'home' ? 'away' : 'home');
  const ballOwnedByMe = ball.owner && ball.owner.side === player.side;
  const ballOwnedByThem = ball.owner && ball.owner.side !== player.side;
  const ballLoose = !ball.owner;

  if (player.role === 'GK') {
    updateGoalkeeper(player, ball, dt);
    return;
  }

  // The nearest outfield player chases a loose ball; everyone else supports.
  const outfield = players.filter((p) => p.side === player.side && p.role !== 'GK');
  const nearestOutfield = outfield.reduce((best, p) => (distance(p, ball) < distance(best, ball) ? p : best), outfield[0]);

  if (ballLoose) {
    if (player === nearestOutfield) {
      movePlayerToward(player, ball.x, ball.y, SPEED.walk * 1.08 * speedScale, dt);
      return;
    }
    const spot = supportPosition(player, ball, false);
    movePlayerToward(player, spot.x, spot.y, SPEED.walk * 0.8 * speedScale, dt);
    return;
  }

  if (ballOwnedByMe) {
    if (ball.owner === player) {
      // I have it: dribble up the pitch, and shoot when the goal is close
      // and the angle is there; otherwise look for the pass. Dribbling is
      // slower than running free, so a pressing defender can catch me.
      const distToGoal = distance(player, theirGoal);
      const nearGoal = distToGoal < 280;
      if (nearGoal && player.shotCooldown <= 0 && rng() < dt * (isAway ? 0.7 * diff.aggression : 0.5)) {
        context.requestShot(player, pickShotTarget(rng, theirGoal));
        return;
      }
      if (rng() < dt * (isAway ? 0.9 : 0.35)) {
        const mate = bestPassTarget(players, player);
        if (mate && player.passCooldown <= 0) context.requestPass(player, mate);
        return;
      }
      const driveX = player.x + (theirGoal.x - player.x) * 0.25;
      const driveY = player.y + (theirGoal.y - player.y) * 0.12 + Math.sin(elapsed * 1.3 + player.index) * 30;
      movePlayerToward(player, driveX, driveY, SPEED.walk * 0.82 * (isAway ? 1.02 : 0.9) * speedScale, dt);
      return;
    }
    // Teammate has it: spread out ahead of the ball for the pass.
    const spot = supportPosition(player, ball, true);
    movePlayerToward(player, spot.x, spot.y, SPEED.walk * 0.85 * speedScale, dt);
    return;
  }

  if (ballOwnedByThem) {
    // Defending: the nearest player presses the carrier, the rest fall back
    // goal-side and mark the space.
    if (player === nearestOutfield) {
      const pressSpeed = SPEED.walk * (isAway ? 1.12 : 1.08) * speedScale * Math.max(0.85, diff.press);
      movePlayerToward(player, ball.owner.x, ball.owner.y, pressSpeed, dt);
      // A press that arrives wins the ball back on a timer the world owns.
      if (distance(player, ball.owner) < PLAYER_RADIUS + 12) {
        context.pressOn(player, ball.owner, dt);
      }
      return;
    }
    const between = {
      x: (ball.x + myGoal.x) / 2 + (player.homeX - (ball.x + myGoal.x) / 2) * 0.35,
      y: (ball.y + myGoal.y) / 2 + (player.homeY - (ball.y + myGoal.y) / 2) * 0.35,
    };
    movePlayerToward(player, between.x, between.y, SPEED.walk * 0.9 * speedScale, dt);
    return;
  }

  // Fallback: hold the formation spot.
  movePlayerToward(player, player.homeX, player.homeY, SPEED.walk * 0.7, dt);
}

function pickShotTarget(rng, goal) {
  const corners = goalMouthCorners(goal.x < PITCH.x + PITCH.width / 2 ? 'home' : 'away');
  const corner = rng() < 0.5 ? corners[0] : corners[1];
  return {
    x: corner.x,
    y: corner.y + (rng() - 0.5) * 26,
  };
}

export function bestPassTarget(players, passer) {
  const mates = players.filter((p) => p.side === passer.side && p !== passer && p.role !== 'GK');
  if (mates.length === 0) return null;
  // The best mate is the one furthest up the pitch with a lane to the goal.
  const dir = passer.side === 'home' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const forward = (mate.x - passer.x) * dir;
    const spread = Math.abs(mate.y - passer.y);
    const score = forward * 1.4 - spread * 0.4 + (mate.role === 'FW' ? 60 : 0);
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

// A press that sticks: after a short hold on the carrier, the ball changes
// feet. The world calls this while a defender is on the carrier.
export function pressStealChance(defender, carrier, dt, difficulty) {
  return dt * 0.4 * difficulty;
}
