// The match itself: the state machine (title → countdown → play → goal →
// full-time), possession, shooting, passing, tackles, steals, the clock,
// and the difficulty ramp. The renderer only reads this state; it never
// changes it.
import {
  AWAY_TEAM, CLOCK, GOAL, HOME_TEAM, MATCH_SECONDS, PITCH, PLAYER_RADIUS,
  SPEED, TIMING, difficultyAt,
} from './config.js';
import { createRng } from './random.js';
import { ballSpeed, createBall, resetBall, strikeBall, updateBall, recordBallTrail } from './ball.js';
import { bestPassTarget, pressStealChance, updateAiPlayer } from './ai.js';
import { createPlayers, goalMouthCorners, resetFormation, separatePlayers, tryTackle, updateControlledPlayer } from './players.js';
import { addTrauma, burstGoal, burstKickDust, createEffects, updateEffects } from './particles.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_FULLTIME = 'fulltime';

export function createWorld(seed = 20261207) {
  const rng = createRng(seed);
  const players = createPlayers(HOME_TEAM, AWAY_TEAM);
  const world = {
    rng,
    players,
    ball: createBall(),
    effects: createEffects(),
    screen: SCREEN_TITLE,
    paused: false,
    elapsed: 0,
    score: [0, 0],
    shots: [0, 0],
    possessionSeconds: [0, 0],
    activeHomeIndex: 4, // the forward starts as the controlled player
    kickoffSide: 'home',
    countdown: 0,
    goalTimer: 0,
    goalScorer: null,
    goalSide: null,
    switchCooldown: 0,
    pressTime: new Map(),
    lastKicker: null,
    lastKickAt: -10,
    time: 0,
    titleBob: 0,
  };
  resetFormation(players, 'home');
  return world;
}

export function activePlayer(world) {
  return world.players[world.activeHomeIndex * 2];
}

function homePlayers(world) {
  return world.players.filter((p) => p.side === 'home');
}

function nearestHomeToBall(world) {
  let best = null;
  let bestDist = Infinity;
  for (const p of homePlayers(world)) {
    if (p.role === 'GK') continue;
    const d = Math.hypot(p.x - world.ball.x, p.y - world.ball.y);
    if (d < bestDist) { bestDist = d; best = p; }
  }
  return best;
}

// --- Match flow -----------------------------------------------------------

export function startMatch(world) {
  world.score = [0, 0];
  world.shots = [0, 0];
  world.possessionSeconds = [0, 0];
  world.elapsed = 0;
  world.kickoffSide = 'home';
  world.activeHomeIndex = 4;
  world.goalScorer = null;
  world.goalSide = null;
  resetFormation(world.players, 'home');
  resetBall(world.ball);
  world.ball.owner = world.players[8]; // home forward takes the kickoff
  world.screen = SCREEN_COUNTDOWN;
  world.countdown = TIMING.kickoffCountdown;
}

function kickoff(world, side) {
  world.kickoffSide = side;
  resetFormation(world.players, side);
  resetBall(world.ball);
  const forward = world.players[side === 'home' ? 8 : 9];
  world.ball.owner = forward;
  world.activeHomeIndex = 4;
  world.screen = SCREEN_COUNTDOWN;
  world.countdown = TIMING.kickoffCountdown;
}

function onGoal(world, goalAtSide) {
  // The ball crossed the line at `goalAtSide`'s end, so the other team scored.
  const scorerSide = goalAtSide === 'home' ? 'away' : 'home';
  const scorerIndex = scorerSide === 'home' ? 0 : 1;
  world.score[scorerIndex] += 1;
  world.goalScorer = scorerSide;
  world.goalSide = goalAtSide;
  world.screen = SCREEN_GOAL;
  world.goalTimer = TIMING.goalCelebration;
  const goalX = goalAtSide === 'home' ? PITCH.x : PITCH.x + PITCH.width;
  const goalY = PITCH.y + PITCH.height / 2;
  const colors = scorerSide === 'home'
    ? [HOME_TEAM.kit, HOME_TEAM.trim, '#ffd166', '#ffffff']
    : [AWAY_TEAM.kit, AWAY_TEAM.trim, '#b8f1ff', '#ffffff'];
  burstGoal(world.effects, goalX, goalY, colors);
  addTrauma(world.effects, 0.85);
  // The big GOOOL! banner is drawn by the renderer; the burst is the rest.
  world.onCrowdCheer?.(true);
}

function fullTime(world) {
  world.screen = SCREEN_FULLTIME;
  world.onWhistle?.(3);
}

// --- Shooting and passing -------------------------------------------------

function aimAtGoal(world, shooter) {
  const targetSide = shooter.side === 'home' ? 'away' : 'home';
  const corners = goalMouthCorners(targetSide);
  // Aim for the far corner from the shooter's lane: low shots stay on the
  // ground, charged shots rise.
  const topCorner = shooter.y < PITCH.y + PITCH.height / 2;
  const corner = topCorner ? corners[0] : corners[1];
  const jitter = (world.rng() - 0.5) * 30;
  return { x: corner.x, y: corner.y + jitter };
}

function shootBall(world, shooter, power, target = null) {
  const aim = target ?? aimAtGoal(world, shooter);
  const lift = power > 0.55 ? 0.9 : power * 0.5;
  strikeBall(world.ball, aim.x, aim.y, power, lift);
  world.ball.lastTouch = shooter;
  world.ball.noDeflectUntil = world.time + 0.18;
  world.lastKicker = shooter;
  world.lastKickAt = world.time;
  world.shots[shooter.side === 'home' ? 0 : 1] += 1;
  const dx = aim.x - shooter.x;
  const dy = aim.y - shooter.y;
  const len = Math.hypot(dx, dy) || 1;
  burstKickDust(world.effects, world.ball.x, world.ball.y, dx / len, dy / len);
  if (power > 0.6) addTrauma(world.effects, 0.22);
  world.onKick?.(power);
}

function passBall(world, passer, mate) {
  // A lead pass: aim a step ahead of the mate, in the direction they run.
  const lead = 46;
  const tx = mate.x + mate.vx * 0.12 + (mate.x - passer.x > 0 ? lead * 0.4 : -lead * 0.2);
  const ty = mate.y + mate.vy * 0.12;
  const dx = tx - world.ball.x;
  const dy = ty - world.ball.y;
  const len = Math.hypot(dx, dy) || 1;
  world.ball.vx = (dx / len) * SPEED.pass;
  world.ball.vy = (dy / len) * SPEED.pass;
  world.ball.vz = 26;
  world.ball.owner = null;
  world.ball.lastTouch = passer;
  world.ball.noDeflectUntil = world.time + 0.18;
  passer.passCooldown = 1.2;
  world.lastKicker = passer;
  world.lastKickAt = world.time;
  world.onPass?.();
}

// --- The AI's hooks into the world ----------------------------------------

export function makeAiContext(world) {
  return {
    ball: world.ball,
    players: world.players,
    elapsed: world.elapsed,
    rng: world.rng,
    requestShot(player, target) {
      if (world.ball.owner !== player || world.screen !== SCREEN_PLAY) return;
      player.shotCooldown = 1.5;
      shootBall(world, player, 0.45 + world.rng() * 0.3, target);
    },
    requestPass(player, mate) {
      if (world.ball.owner !== player || world.screen !== SCREEN_PLAY) return;
      passBall(world, player, mate);
    },
    pressOn(defender, carrier, dt) {
      const key = defender.index + defender.side;
      const held = (world.pressTime.get(key) ?? 0) + dt;
      world.pressTime.set(key, held);
      if (held > 1.0 && world.rng() < pressStealChance(defender, carrier, dt, difficultyAt(world.elapsed).aggression)) {
        stealBall(world, defender, carrier);
        world.pressTime.set(key, 0);
      }
    },
  };
}

function stealBall(world, thief, carrier) {
  world.ball.owner = thief;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  world.ball.vz = 0;
  world.lastKicker = thief;
  world.lastKickAt = world.time;
  world.pressTime.clear();
  burstKickDust(world.effects, world.ball.x, world.ball.y, 0, -1);
  world.onSteal?.();
}

// --- Possession and switching ---------------------------------------------

function updatePossession(world, dt) {
  const ball = world.ball;
  if (ball.owner) {
    // The ball rides a step ahead of its owner, in the direction they face.
    const lead = 22;
    ball.x = ball.owner.x + Math.cos(ball.owner.facing) * lead;
    ball.y = ball.owner.y + Math.sin(ball.owner.facing) * lead;
    ball.z = 0;
    ball.vx = ball.owner.vx;
    ball.vy = ball.owner.vy;
    const sideIndex = ball.owner.side === 'home' ? 0 : 1;
    world.possessionSeconds[sideIndex] += dt;
    return;
  }
  // A loose ball can be picked up by the first player who reaches it — but
  // a hard shot deflects off a player instead of being caught, so goalkeepers
  // parry shots and rebounds stay alive.
  for (const p of world.players) {
    if (p === world.lastKicker && world.time - world.lastKickAt < TIMING.pickupCooldown) continue;
    if (world.time < (ball.noPickupUntil ?? 0)) break;
    const reach = p.role === 'GK' ? PLAYER_RADIUS + 24 : PLAYER_RADIUS + 12;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < reach && ball.z < 26) {
      const speed = ballSpeed(ball);
      const fromTeammate = ball.lastTouch && ball.lastTouch.side === p.side;
      if (speed > 520 && !fromTeammate && world.time >= (ball.noDeflectUntil ?? 0)) {
        // A genuinely hard shot deflects off a player instead of being
        // caught, so goalkeepers parry shots and rebounds stay alive.
        // A teammate's pass is always trapped, however hard it comes in.
        const nx = (ball.x - p.x) / (d || 1);
        const ny = (ball.y - p.y) / (d || 1);
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx = (ball.vx - 2 * dot * nx) * 0.55;
          ball.vy = (ball.vy - 2 * dot * ny) * 0.55 + (world.rng() - 0.5) * 140;
          ball.vz = 110;
          world.lastKicker = p;
          world.lastKickAt = world.time;
          burstKickDust(world.effects, ball.x, ball.y, nx, ny);
          addTrauma(world.effects, 0.12);
          world.onBounce?.();
        }
        return;
      }
      ball.owner = p;
      ball.vx = 0;
      ball.vy = 0;
      ball.z = 0;
      ball.vz = 0;
      if (p.side === 'home') world.activeHomeIndex = p.index;
      return;
    }
  }
}

function updateActiveSwitch(world, dt) {
  world.switchCooldown -= dt;
  const ball = world.ball;
  const current = activePlayer(world);
  if (ball.owner && ball.owner.side === 'home') {
    if (ball.owner !== current) world.activeHomeIndex = ball.owner.index;
    return;
  }
  if (world.switchCooldown > 0) return;
  const nearest = nearestHomeToBall(world);
  if (nearest && nearest !== current) {
    const currentDist = Math.hypot(current.x - ball.x, current.y - ball.y);
    const nearestDist = Math.hypot(nearest.x - ball.x, nearest.y - ball.y);
    if (nearestDist < currentDist - 60) {
      world.activeHomeIndex = nearest.index;
      world.switchCooldown = 0.3;
    }
  }
}

// --- The human's actions ----------------------------------------------------

function handleHumanEdges(world, input, edges) {
  const player = activePlayer(world);
  const ball = world.ball;
  if (world.screen !== SCREEN_PLAY) return;

  if (edges.passPressed) {
    if (ball.owner === player) {
      const mate = bestPassTarget(world.players, player);
      if (mate) passBall(world, player, mate);
    } else if (ball.owner && ball.owner.side === 'away') {
      tryTackle(player, ball);
    }
    return;
  }

  if (edges.shootPressed) {
    if (ball.owner === player) {
      shootBall(world, player, 0.25 + edges.shootCharge * 0.75);
    } else if (ball.owner && ball.owner.side === 'away') {
      // A tackle lunge at the carrier.
      if (tryTackle(player, ball)) world.onTackle?.();
    } else if (!ball.owner) {
      // A first-time strike at a loose ball, if close enough.
      const d = Math.hypot(player.x - ball.x, player.y - ball.y);
      if (d < 40) shootBall(world, player, 0.35 + edges.shootCharge * 0.65);
    }
  }
}

// A tackle lunge that reaches the ball wins it; one that misses leaves the
// tackler stumbling for a beat.
function resolveTackles(world) {
  const player = activePlayer(world);
  const ball = world.ball;
  if (!ball.owner || ball.owner.side !== 'away') return;
  if (player.speedBoost <= 0) return;
  const d = Math.hypot(player.x - ball.x, player.y - ball.y);
  if (d < PLAYER_RADIUS + 14) {
    if (world.rng() < 0.72) {
      stealBall(world, player, ball.owner);
    } else {
      player.stumble = 0.55;
      player.speedBoost = 0;
    }
  }
}

// --- The frame --------------------------------------------------------------

export function stepWorld(world, input, edges, dt) {
  world.time += dt;
  updateEffects(world.effects, dt);

  if (world.screen === SCREEN_TITLE) {
    world.titleBob += dt;
    // The title scene idles: players hold formation, the ball rests centre.
    return;
  }

  if (world.screen === SCREEN_COUNTDOWN) {
    world.countdown -= dt;
    if (world.countdown <= 0) {
      world.screen = SCREEN_PLAY;
      world.onWhistle?.(1);
    }
    return;
  }

  if (world.screen === SCREEN_GOAL) {
    world.goalTimer -= dt;
    if (world.goalTimer <= 0) {
      kickoff(world, world.goalScorer === 'home' ? 'away' : 'home');
    }
    return;
  }

  if (world.screen === SCREEN_FULLTIME) return;
  if (world.paused) return;

  // --- Play ---
  world.elapsed += dt;
  handleHumanEdges(world, input, edges);

  const controlled = activePlayer(world);
  updateControlledPlayer(controlled, input, dt, world.ball.owner === controlled);
  resolveTackles(world);

  const aiContext = makeAiContext(world);
  for (const p of world.players) {
    if (p.shotCooldown > 0) p.shotCooldown -= dt;
    if (p.passCooldown > 0) p.passCooldown -= dt;
    if (p === controlled) continue;
    updateAiPlayer(p, aiContext, dt);
  }

  separatePlayers(world.players);
  updatePossession(world, dt);
  if (!world.ball.owner) {
    const goal = updateBall(world.ball, dt, () => world.onBounce?.());
    recordBallTrail(world.ball);
    if (goal) onGoal(world, goal);
  } else {
    recordBallTrail(world.ball);
  }
  updateActiveSwitch(world, dt);

  if (world.elapsed >= MATCH_SECONDS) fullTime(world);
}

export function matchClock(world) {
  return CLOCK.format(world.elapsed);
}

export function matchResult(world) {
  const [home, away] = world.score;
  if (home > away) return { label: 'SENJA FC MENANG!', tone: 'win' };
  if (away > home) return { label: 'BULAN FC MENANG', tone: 'lose' };
  return { label: 'HASIL SERI', tone: 'draw' };
}
