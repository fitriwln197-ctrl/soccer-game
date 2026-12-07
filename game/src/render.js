// Everything the eye sees: the sunset stadium, the striped pitch, the two
// goals with nets, the players and the ball, the scoreboard and clock, and
// the title, goal and full-time screens. All art is drawn here — no images.
import { AWAY_TEAM, GOAL, HOME_TEAM, MATCH_SECONDS, PITCH, PLAYER_RADIUS, VIEW } from './config.js';
import { createRng } from './random.js';
import { SCREEN_COUNTDOWN, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE, activePlayer, matchClock, matchResult } from './world.js';
import { drawEffects, shakeOffset } from './particles.js';
import { ballSpeed } from './ball.js';

let crowdCanvas = null;

// The stands: a pre-rendered ring of crowd dots around the pitch, drawn
// once from a fixed seed so every screenshot shares the same crowd.
function buildCrowd() {
  if (crowdCanvas) return crowdCanvas;
  const rng = createRng(77);
  const c = document.createElement('canvas');
  c.width = VIEW.width;
  c.height = VIEW.height;
  const g = c.getContext('2d');
  const palette = ['#ffd166', '#ff8c42', '#7bdff2', '#f7f7ff', '#ff5d8f', '#b8f1ff', '#ffe9a8'];
  const dots = 2600;
  for (let i = 0; i < dots; i += 1) {
    // Dots fill the band around the pitch, denser at the top and bottom.
    const edge = rng();
    let x;
    let y;
    if (edge < 0.42) {
      x = rng() * VIEW.width;
      y = rng() < 0.5 ? 78 + rng() * 14 : PITCH.y + PITCH.height + 8 + rng() * 44;
    } else {
      x = rng() < 0.5 ? 6 + rng() * 52 : PITCH.x + PITCH.width + 6 + rng() * 52;
      y = PITCH.y + rng() * PITCH.height;
    }
    g.globalAlpha = 0.25 + rng() * 0.6;
    g.fillStyle = palette[Math.floor(rng() * palette.length)];
    const r = 1.6 + rng() * 2.2;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  crowdCanvas = c;
  return c;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStadium(ctx, time) {
  // Sunset sky above the stands, fading into the dark bowl.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#1b1035');
  sky.addColorStop(0.35, '#4b1d52');
  sky.addColorStop(0.62, '#a03d2d');
  sky.addColorStop(1, '#140a24');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Floodlight glow cones from the four corners.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [lx, ly, flip] of [[70, 60, 1], [VIEW.width - 70, 60, -1], [70, VIEW.height - 40, 1], [VIEW.width - 70, VIEW.height - 40, -1]]) {
    const glow = ctx.createRadialGradient(lx, ly, 4, lx, ly, 260);
    glow.addColorStop(0, 'rgba(255, 236, 180, 0.5)');
    glow.addColorStop(1, 'rgba(255, 236, 180, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly, 260, 0, Math.PI * 2);
    ctx.fill();
    void flip;
  }
  ctx.restore();

  // The crowd, pre-rendered.
  ctx.drawImage(buildCrowd(), 0, 0);

  // A subtle animated shimmer over the stands, like flags waving.
  ctx.save();
  ctx.globalAlpha = 0.05 + 0.03 * Math.sin(time * 0.9);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, PITCH.y + PITCH.height + 8, VIEW.width, 44);
  ctx.restore();
}

function drawPitch(ctx) {
  const { x, y, width: w, height: h } = PITCH;
  // Mowed stripes, warm under the floodlights.
  const stripes = 12;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(x + (w / stripes) * i, y, w / stripes + 1, h);
  }
  // A warm sunset wash across the grass.
  const wash = ctx.createLinearGradient(x, y, x + w, y + h);
  wash.addColorStop(0, 'rgba(255, 122, 26, 0.10)');
  wash.addColorStop(0.5, 'rgba(255, 122, 26, 0)');
  wash.addColorStop(1, 'rgba(23, 182, 212, 0.10)');
  ctx.fillStyle = wash;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and arcs, both ends.
  for (const side of [0, 1]) {
    const bx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(bx, bx + dir * 150), y + 120, 150, h - 240);
    ctx.strokeRect(Math.min(bx, bx + dir * 62), y + 190, 62, h - 380);
    ctx.beginPath();
    ctx.arc(bx + dir * 150, y + h / 2, 78, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, a0, a1] of [
    [x, y, 0, Math.PI / 2], [x + w, y, Math.PI / 2, Math.PI],
    [x + w, y + h, Math.PI, Math.PI * 1.5], [x, y + h, Math.PI * 1.5, Math.PI * 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 16, a0, a1);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  const goalTop = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
  const goalBottom = goalTop + GOAL.mouth;
  for (const side of ['left', 'right']) {
    const gx = side === 'left' ? PITCH.x : PITCH.x + PITCH.width;
    const dir = side === 'left' ? -1 : 1;
    // Net: a translucent box with a grid, stretching out from the line.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(Math.min(gx, gx + dir * GOAL.depth), goalTop, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      const ny = goalTop + (GOAL.mouth / 4) * i;
      ctx.beginPath();
      ctx.moveTo(gx, ny);
      ctx.lineTo(gx + dir * GOAL.depth, ny);
      ctx.stroke();
    }
    for (let i = 1; i < 3; i += 1) {
      const nx = gx + dir * (GOAL.depth / 3) * i;
      ctx.beginPath();
      ctx.moveTo(nx, goalTop);
      ctx.lineTo(nx, goalBottom);
      ctx.stroke();
    }
    // Posts and crossbar, glowing white.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(gx, goalTop);
    ctx.lineTo(gx, goalBottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(gx, goalTop);
    ctx.lineTo(gx + dir * GOAL.depth, goalTop);
    ctx.moveTo(gx, goalBottom);
    ctx.lineTo(gx + dir * GOAL.depth, goalBottom);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}

function drawBall(ctx, ball) {
  // Shadow stays on the grass; the ball rises with its height.
  const groundY = ball.y;
  const lift = ball.z * 0.9;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, groundY + 6, 12 - Math.min(6, ball.z * 0.02), 5 - Math.min(2.5, ball.z * 0.008), 0, 0, Math.PI * 2);
  ctx.fill();
  // Speed streak from the trail.
  const speed = ballSpeed(ball);
  if (speed > 260 && ball.trail.length > 1) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ball.trail[ball.trail.length - 1].x, ball.trail[ball.trail.length - 1].y - lift);
    ctx.lineTo(ball.x, ball.y - lift);
    ctx.stroke();
  }
  const scale = 1 + Math.min(0.25, ball.z * 0.0012);
  ctx.save();
  ctx.translate(ball.x, ball.y - lift);
  ctx.scale(scale, scale);
  // A soft glow so the ball reads at speed, even shrunk to a thumbnail.
  ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1c1c22';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1c1c22';
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-5, -4, 1.8, 0, Math.PI * 2);
  ctx.arc(5, -4, 1.8, 0, Math.PI * 2);
  ctx.arc(0, 6, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, player, isActive, time) {
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 12, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isActive) {
    // The controlled player: a pulsing ring and a marker above.
    const pulse = 1 + 0.08 * Math.sin(time * 5);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, (PLAYER_RADIUS + 7) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - PLAYER_RADIUS - 22);
    ctx.lineTo(player.x - 7, player.y - PLAYER_RADIUS - 32);
    ctx.lineTo(player.x + 7, player.y - PLAYER_RADIUS - 32);
    ctx.closePath();
    ctx.fill();
  }

  // Body: kit colour with a dark rim and a trim stripe.
  ctx.fillStyle = player.team.kit;
  ctx.strokeStyle = player.team.kitDark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = player.team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS - 5, -0.6, 0.6);
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(player.x + Math.cos(player.facing) * 8, player.y + Math.sin(player.facing) * 8);
  ctx.lineTo(player.x + Math.cos(player.facing) * 14, player.y + Math.sin(player.facing) * 14);
  ctx.stroke();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + 0.5);
}

// --- HUD -------------------------------------------------------------------

function drawScoreboard(ctx, world) {
  const cx = VIEW.width / 2;
  const barW = 520;
  const barH = 62;
  const x = cx - barW / 2;
  const y = 8;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = 'rgba(12, 8, 26, 0.88)';
  roundRect(ctx, x, y, barW, barH, 12);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, barW, barH, 12);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = HOME_TEAM.trim;
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText(HOME_TEAM.name, x + 92, y + 24);
  ctx.fillStyle = AWAY_TEAM.trim;
  ctx.fillText(AWAY_TEAM.name, x + barW - 92, y + 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(`${world.score[0]}  –  ${world.score[1]}`, cx, y + 26);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('SENJA CUP  •  LAGA 90 DETIK', cx, y + 50);

  // The clock gets its own pill on the right of the board, big and readable.
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(matchClock(world), x + barW + 16, y + 32);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText('WAKTU', x + barW + 16, y + 52);
}

function drawMuteButton(ctx, muted) {
  const x = VIEW.width - 44;
  const y = 36;
  ctx.fillStyle = 'rgba(12, 8, 26, 0.88)';
  ctx.beginPath();
  ctx.arc(x, y, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 4);
  ctx.lineTo(x - 4, y - 4);
  ctx.lineTo(x + 1, y - 9);
  ctx.lineTo(x + 1, y + 9);
  ctx.lineTo(x - 4, y + 4);
  ctx.lineTo(x - 10, y + 4);
  ctx.closePath();
  ctx.fill();
  if (muted) {
    ctx.strokeStyle = '#ff5d5d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 5, y - 7);
    ctx.lineTo(x + 13, y + 7);
    ctx.moveTo(x + 13, y - 7);
    ctx.lineTo(x + 5, y + 7);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + 2, y, 7, -Math.PI / 3, Math.PI / 3);
    ctx.stroke();
  }
}

function drawStamina(ctx, world) {
  const player = activePlayer(world);
  const x = 24;
  const y = VIEW.height - 34;
  ctx.fillStyle = 'rgba(12, 8, 26, 0.7)';
  roundRect(ctx, x - 8, y - 8, 216, 26, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPRINT', x, y + 5);
  const bw = 130;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  roundRect(ctx, x + 62, y - 2, bw, 10, 5);
  ctx.fill();
  const frac = player.stamina / 100;
  ctx.fillStyle = frac > 0.5 ? '#7ee787' : frac > 0.25 ? '#ffd166' : '#ff5d5d';
  roundRect(ctx, x + 62, y - 2, bw * frac, 10, 5);
  ctx.fill();
}

function drawControlsHint(ctx, world) {
  if (world.screen !== SCREEN_PLAY || world.elapsed > 12) return;
  ctx.fillStyle = 'rgba(12, 8, 26, 0.65)';
  const text = 'WASD / PANAH gerak  •  SHIFT sprint  •  SPASI tahan lalu lepas = TEMBAK  •  X = OPER  •  klik = arahkan';
  ctx.font = '700 13px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 28;
  roundRect(ctx, VIEW.width / 2 - w / 2, VIEW.height - 40, w, 28, 14);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, VIEW.width / 2, VIEW.height - 25);
}

function drawTouchControls(ctx, input) {
  if (!input.touchMode) return;
  // Virtual joystick base.
  if (input.joystick.active) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(input.joystick.baseX, input.joystick.baseY, 64, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(input.joystick.baseX + input.joystick.dx, input.joystick.baseY + input.joystick.dy, 28, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const [kind, label] of [['shoot', 'TEMBAK'], ['pass', 'OPER']]) {
    const b = input.touchButtonRect(kind);
    ctx.fillStyle = kind === 'shoot' ? 'rgba(255, 122, 26, 0.85)' : 'rgba(23, 182, 212, 0.85)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, b.x, b.y);
  }
}

// --- Screens ---------------------------------------------------------------

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(10, 5, 22, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  const bob = Math.sin(world.titleBob * 1.6) * 6;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // The title, set in a sunset gradient.
  const grad = ctx.createLinearGradient(cx - 260, 0, cx + 260, 0);
  grad.addColorStop(0, '#ffd166');
  grad.addColorStop(0.5, '#ff7a1a');
  grad.addColorStop(1, '#ff5d8f');
  ctx.fillStyle = grad;
  ctx.font = '900 96px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(255, 122, 26, 0.6)';
  ctx.shadowBlur = 34;
  ctx.fillText('SENJA CUP', cx, 168 + bob);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText('Laga 90 detik di bawah lampu senja — 5 lawan 5', cx, 232 + bob);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(`${HOME_TEAM.name}  vs  ${AWAY_TEAM.name}`, cx, 292);
  // Controls card.
  const cardW = 560;
  const cardH = 132;
  ctx.fillStyle = 'rgba(12, 8, 26, 0.85)';
  roundRect(ctx, cx - cardW / 2, 330, cardW, cardH, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, cx - cardW / 2, 330, cardW, cardH, 16);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const lines = [
    'WASD / panah — gerak    •    SHIFT — sprint',
    'SPASI tahan, lepas — tembak (makin lama makin keras)',
    'X — oper ke rekan    •    klik mouse — arahkan pemain',
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx - cardW / 2 + 28, 362 + i * 32));
  // The pulsing call to action.
  const pulse = 0.65 + 0.35 * Math.sin(world.titleBob * 4);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TEKAN ENTER ATAU KLIK UNTUK KICK-OFF', cx, 520);
  ctx.globalAlpha = 1;
}

function drawCountdown(ctx, world) {
  const n = Math.ceil(world.countdown);
  ctx.fillStyle = 'rgba(10, 5, 22, 0.35)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 110px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(255, 209, 102, 0.8)';
  ctx.shadowBlur = 30;
  ctx.fillText(world.countdown > 0.35 ? String(n) : 'KICK-OFF!', VIEW.width / 2, VIEW.height / 2 - 40);
  ctx.shadowBlur = 0;
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillText(`${world.kickoffSide === 'home' ? HOME_TEAM.name : AWAY_TEAM.name} memulai laga`, VIEW.width / 2, VIEW.height / 2 + 60);
}

function drawGoalBanner(ctx, world) {
  const cx = VIEW.width / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10, 5, 22, 0.45)';
  ctx.fillRect(0, 210, VIEW.width, 190);
  ctx.fillStyle = world.goalScorer === 'home' ? HOME_TEAM.trim : AWAY_TEAM.trim;
  ctx.font = '900 92px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(255, 255, 255, 0.5)';
  ctx.shadowBlur = 26;
  ctx.fillText('GOOOL!', cx, 280);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(
    `${world.goalScorer === 'home' ? HOME_TEAM.name : AWAY_TEAM.name}  ${world.score[0]} – ${world.score[1]}`,
    cx, 352,
  );
}

function drawFulltime(ctx, world) {
  ctx.fillStyle = 'rgba(10, 5, 22, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const result = matchResult(world);
  const cx = VIEW.width / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText('FULL TIME', cx, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.fillText(`${world.score[0]}  –  ${world.score[1]}`, cx, 232);
  ctx.fillStyle = result.tone === 'win' ? '#7ee787' : result.tone === 'lose' ? '#ff8c8c' : '#ffd166';
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.fillText(result.label, cx, 312);
  // Match stats.
  const totalPoss = Math.max(1, world.possessionSeconds[0] + world.possessionSeconds[1]);
  const possHome = Math.round((world.possessionSeconds[0] / totalPoss) * 100);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText(`Tembakan   ${world.shots[0]} – ${world.shots[1]}      •      Penguasaan bola   ${possHome}% – ${100 - possHome}%`, cx, 372);
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 24px system-ui, sans-serif';
  const pulse = 0.65 + 0.35 * Math.sin(world.time * 4);
  ctx.globalAlpha = pulse;
  ctx.fillText('TEKAN ENTER UNTUK MAIN LAGI', cx, 452);
  ctx.globalAlpha = 1;
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10, 5, 22, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 48px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('JEDA — tekan P untuk lanjut', VIEW.width / 2, VIEW.height / 2);
}

// --- The frame ---------------------------------------------------------------

export function render(ctx, world, input) {
  ctx.save();
  const shake = shakeOffset(world.effects);
  ctx.translate(shake.x, shake.y);
  drawStadium(ctx, world.time);
  drawPitch(ctx);
  drawGoals(ctx);
  // Players, sorted so lower ones draw over higher ones.
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  const controlled = activePlayer(world);
  for (const p of sorted) drawPlayer(ctx, p, p === controlled && world.screen !== SCREEN_TITLE, world.time);
  drawBall(ctx, world.ball);
  drawEffects(ctx, world.effects);
  ctx.restore();

  drawScoreboard(ctx, world);
  drawMuteButton(ctx, input.muted ?? false);
  if (world.screen === SCREEN_PLAY) {
    drawStamina(ctx, world);
    drawControlsHint(ctx, world);
  }
  drawTouchControls(ctx, input);

  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world);
  else if (world.screen === SCREEN_COUNTDOWN) drawCountdown(ctx, world);
  else if (world.screen === SCREEN_GOAL) drawGoalBanner(ctx, world);
  else if (world.screen === SCREEN_FULLTIME) drawFulltime(ctx, world);
  if (world.paused && world.screen === SCREEN_PLAY) drawPaused(ctx);
}
