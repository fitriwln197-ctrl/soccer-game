// Senja Cup — every number that shapes the match lives here, so tuning the game
// never means hunting through the physics or the renderer.
export const VIEW = { width: 1280, height: 720 };

// The pitch sits under a slim HUD bar; the goals open on the left and right edges.
export const PITCH = { x: 64, y: 96, width: 1152, height: 560 };
export const GOAL = { mouth: 150, depth: 26, postRadius: 7 };
export const MATCH_SECONDS = 90;
export const PLAYER_RADIUS = 15;
export const BALL_RADIUS = 9;

// Team identities: original names, original kits. Senja FC attacks right.
export const HOME_TEAM = {
  name: 'SENJA FC',
  short: 'SEN',
  kit: '#ff7a1a',
  kitDark: '#c24e00',
  trim: '#ffd166',
  sock: '#fff3e0',
};
export const AWAY_TEAM = {
  name: 'BULAN FC',
  short: 'BUL',
  kit: '#17b6d4',
  kitDark: '#0a5d74',
  trim: '#b8f1ff',
  sock: '#eafcff',
};

// Base speeds in pixels per second; difficulty scales the away team's numbers.
export const SPEED = {
  walk: 205,
  sprint: 305,
  ballFriction: 1.05,
  shotBase: 560,
  shotCharge: 420,
  pass: 470,
};

// Stamina: sprint drains it, walking and standing refill it.
export const STAMINA = { max: 100, drainPerSecond: 24, regenPerSecond: 14 };

// How long each beat of the match lasts, in seconds.
export const TIMING = {
  kickoffCountdown: 1.1,
  goalCelebration: 2.6,
  fulltimeWhistle: 1.4,
  tackleCooldown: 0.8,
  pickupCooldown: 0.25,
  chargeMax: 0.7,
};

// Difficulty ramps with the clock: the away team gets faster and bolder.
export function difficultyAt(elapsedSeconds) {
  const t = Math.min(1, Math.max(0, elapsedSeconds / MATCH_SECONDS));
  return {
    speed: 1 + 0.24 * t,
    aggression: 0.55 + 0.45 * t,
    press: 0.6 + 0.4 * t,
  };
}

// 5-a-side formations, as fractions of the pitch (home attacks right).
// Roles: GK, DF, DF, MF, FW — the same shape, mirrored, for the away team.
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.22, y: 0.26 },
  { role: 'DF', x: 0.22, y: 0.74 },
  { role: 'MF', x: 0.45, y: 0.5 },
  { role: 'FW', x: 0.66, y: 0.5 },
];

export const CLOCK = {
  // The clock counts up like a real match clock, 00:00 to 01:30.
  format(elapsedSeconds) {
    const total = Math.min(MATCH_SECONDS, Math.floor(elapsedSeconds));
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  },
};
