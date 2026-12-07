// Staged scenes for the screenshots (?shot=cover|play|goal|fulltime). Each one
// plays the real rules forward from a fresh world with a seeded autopilot
// steering the home team, so every frame is a real render of the game's own
// code — and the same seed always gives the same frame.
import { MATCH_SECONDS } from './config.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, activePlayer, startMatch, stepWorld } from './world.js';
import { goalCenter, goalMouthCorners } from './players.js';

const STEP = 1 / 60;
const BLANK_EDGES = () => ({
  shootPressed: false, shootCharge: 0, passPressed: false,
  confirmPressed: false, mutePressed: false, pausePressed: false,
});
const BLANK_INPUT = () => ({ moveX: 0, moveY: 0, sprint: false, moveTarget: null });

// The autopilot: chase the ball, dribble at the goal, shoot when close,
// pass when an opponent closes in. Good enough to score within a minute.
// The shot fires once per possession, like a human pressing a button.
let shotFiredFor = null;

function autopilotInput(world) {
  const input = BLANK_INPUT();
  const edges = BLANK_EDGES();
  const player = activePlayer(world);
  const ball = world.ball;
  if (!player || world.screen !== SCREEN_PLAY) return { input, edges };
  if (ball.owner !== player) shotFiredFor = null;

  if (ball.owner === player) {
    const goal = goalCenter('away');
    const distToGoal = Math.hypot(player.x - goal.x, player.y - goal.y);
    const nearestFoe = world.players
      .filter((p) => p.side === 'away')
      .reduce((best, p) => (Math.hypot(p.x - player.x, p.y - player.y) < Math.hypot(best.x - player.x, best.y - player.y) ? p : best));
    const foeDist = Math.hypot(nearestFoe.x - player.x, nearestFoe.y - player.y);
    if (distToGoal < 320 && shotFiredFor !== player) {
      shotFiredFor = player;
      edges.shootPressed = true;
      edges.shootCharge = 0.85;
      return { input, edges };
    }
    if (foeDist < 90 && player.passCooldown <= 0) {
      edges.passPressed = true;
      return { input, edges };
    }
    const dx = goal.x - player.x;
    const dy = (goal.y - player.y) * 0.4 + (ball.y - player.y) * 0.2;
    const len = Math.hypot(dx, dy) || 1;
    input.moveX = dx / len;
    input.moveY = dy / len;
    input.sprint = true;
    return { input, edges };
  }

  // Chase the ball, cutting off where it is going.
  const tx = ball.x + ball.vx * 0.25;
  const ty = ball.y + ball.vy * 0.25;
  const dx = tx - player.x;
  const dy = ty - player.y;
  const len = Math.hypot(dx, dy) || 1;
  input.moveX = dx / len;
  input.moveY = dy / len;
  input.sprint = len > 180 && player.stamina > 25;
  return { input, edges };
}

function simulate(world, seconds, stopWhen = null) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const { input, edges } = autopilotInput(world);
    stepWorld(world, input, edges, STEP);
    if (stopWhen && stopWhen(world)) return true;
  }
  return false;
}

// When the autopilot has not scored yet, place a real shot on goal: the ball
// is struck hard from the edge of the box, rising too high to be picked up
// until it has crossed the line, and the physics does the rest.
function forceGoal(world, side) {
  const targetSide = side === 'home' ? 'away' : 'home';
  const corners = goalMouthCorners(targetSide);
  const corner = corners[world.rng() < 0.5 ? 0 : 1];
  world.ball.owner = null;
  world.ball.x = corner.x + (side === 'home' ? -150 : 150);
  world.ball.y = corner.y + (world.rng() - 0.5) * 60;
  world.ball.z = 0;
  world.ball.vx = (corner.x - world.ball.x) * 4.5;
  world.ball.vy = (corner.y - world.ball.y) * 4.5;
  world.ball.vz = 300;
  world.ball.noPickupUntil = world.time + 0.3;
  world.ball.lastTouch = activePlayer(world);
  return simulate(world, 2, (w) => w.screen === SCREEN_GOAL);
}

export function stageShot(name, world) {
  if (name === 'cover') {
    startMatch(world);
    const scored = simulate(world, 55, (w) => w.screen === SCREEN_GOAL && w.goalScorer === 'home');
    if (!scored) forceGoal(world, 'home');
    // Let the celebration bloom: confetti mid-air, banner up.
    simulate(world, 0.55);
    return { screen: SCREEN_GOAL };
  }

  if (name === 'play') {
    startMatch(world);
    simulate(world, 47);
    // Make sure the frame is live play, not a celebration or kickoff.
    if (world.screen !== SCREEN_PLAY) simulate(world, 6, (w) => w.screen === SCREEN_PLAY);
    return { screen: SCREEN_PLAY };
  }

  if (name === 'goal') {
    startMatch(world);
    const scored = simulate(world, 70, (w) => w.screen === SCREEN_GOAL);
    if (!scored) forceGoal(world, 'away');
    simulate(world, 0.35);
    return { screen: SCREEN_GOAL };
  }

  if (name === 'fulltime') {
    startMatch(world);
    simulate(world, MATCH_SECONDS + 4, (w) => w.screen === SCREEN_FULLTIME);
    if (world.screen !== SCREEN_FULLTIME) {
      world.elapsed = MATCH_SECONDS;
      simulate(world, 1, (w) => w.screen === SCREEN_FULLTIME);
    }
    return { screen: SCREEN_FULLTIME };
  }

  // Unknown name: the title screen over the live pitch.
  return { screen: 'title' };
}

export { SCREEN_FULLTIME, SCREEN_PLAY };
