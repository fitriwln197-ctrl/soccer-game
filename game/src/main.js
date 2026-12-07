// Senja Cup — entry point. Owns the canvas, the fixed-timestep loop, the
// wiring between input, sound and the world, and the ?shot= staging used
// for screenshots. The game itself lives in world.js and its modules.
import { VIEW } from './config.js';
import { SoundEngine } from './audio.js';
import { InputState } from './input.js';
import { createWorld, startMatch, stepWorld } from './world.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE } from './world.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed') || '20261207');

const world = createWorld(Number.isFinite(seedParam) ? seedParam : 20261207);
const input = new InputState(canvas);
const sound = new SoundEngine();
input.attach();

// Sound hooks: the world calls these on the moments that deserve noise.
world.onKick = (power) => sound.playKick(power);
world.onPass = () => sound.playPass();
world.onBounce = () => sound.playBounce();
world.onSteal = () => sound.playKick(0.3);
world.onTackle = () => sound.playKick(0.6);
world.onCrowdCheer = (big) => sound.playCrowdCheer(big);
world.onWhistle = (times) => sound.playWhistle(times);

// A crisp canvas on retina screens: scale the buffer, keep CSS size fluid.
function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

function announceStatus() {
  if (!statusEl) return;
  const screen = world.screen;
  if (screen === SCREEN_TITLE) statusEl.textContent = 'Senja Cup. Tekan Enter untuk kick-off.';
  else if (screen === SCREEN_PLAY) statusEl.textContent = `Skor ${world.score[0]} lawan ${world.score[1]}.`;
  else if (screen === SCREEN_GOAL) statusEl.textContent = `Gol! Skor ${world.score[0]} lawan ${world.score[1]}.`;
  else if (screen === SCREEN_FULLTIME) statusEl.textContent = `Full time. Skor akhir ${world.score[0]} lawan ${world.score[1]}.`;
}

// Staged screenshots render one frozen frame and stop: the shot is the game,
// not a video of it.
if (shotName) {
  const seedForShot = { cover: 11, play: 7, goal: 3, fulltime: 3 }[shotName] ?? seedParam;
  world.rng = (await import('./random.js')).createRng(seedForShot);
  stageShot(shotName, world);
  render(ctx, world, input);
  announceStatus();
  window.__senjaShot = { name: shotName, screen: world.screen, score: [...world.score], elapsed: world.elapsed };
} else {
  // Live play: a fixed 60 Hz simulation, rendered every animation frame.
  let last = performance.now();
  let accumulator = 0;
  const STEP = 1000 / 60;
  let lastScreen = world.screen;

  function frame(now) {
    const frameTime = Math.min(now - last, 250);
    last = now;
    accumulator += frameTime;
    input.poll();
    const edges = input.consumeEdges();

    if (edges.mutePressed) {
      sound.setMuted(!sound.muted);
      input.muted = sound.muted;
    }
    if (edges.confirmPressed) {
      sound.unlock();
      sound.startCrowdBed();
      sound.playClick();
      if (world.screen === SCREEN_TITLE) startMatch(world);
      else if (world.screen === SCREEN_FULLTIME) startMatch(world);
    }
    if (edges.pausePressed && world.screen === SCREEN_PLAY) {
      world.paused = !world.paused;
    }
    // A mouse click on the mute button toggles sound without starting play.
    if (input.pointer.active && input.pointer.x > VIEW.width - 64 && input.pointer.y < 64) {
      sound.unlock();
      sound.setMuted(!sound.muted);
      input.muted = sound.muted;
      input.pointer.active = false;
    }

    while (accumulator >= STEP) {
      stepWorld(world, input, edges, STEP / 1000);
      accumulator -= STEP;
    }
    render(ctx, world, input);
    if (world.screen !== lastScreen) {
      lastScreen = world.screen;
      announceStatus();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
