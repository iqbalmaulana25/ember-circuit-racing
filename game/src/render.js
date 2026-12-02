// Drawing only: the race state and the current screen in, pixels out. The 1280x720 world
// is scaled to fit the window and centred, the margin filled with the backdrop colour.
// The whole circuit is always on screen: one glance shows the track's shape, every car,
// the lap counter, the speed and the finish line. Flat shapes and canvas text, no images.

import { FIELD, FONT, PALETTE, RACE, TRACK_HALF_WIDTH } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

/** The minimap's box, bottom-right. */
const MINIMAP = { x: 1052, y: 586, width: 204, height: 112 };
/** The panel's width; its height grows with its lines. */
const PANEL = { width: 620, top: 150, line: 34, bottom: 76 };

function ordinal(place) {
  return place === 1 ? '1st' : place === 2 ? '2nd' : place === 3 ? '3rd' : `${place}th`;
}

/** Deterministic trees: a fixed-seed shuffle of points, kept only well clear of the asphalt. */
function placeTrees(track) {
  let seed = 1234567;
  const next = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const trees = [];
  for (let tries = 0; tries < 400 && trees.length < 26; tries += 1) {
    const x = 36 + next() * (FIELD.width - 72);
    const y = 36 + next() * (FIELD.height - 72);
    if (x > 440 && x < 840 && y > 610) continue; // the grandstand's ground
    const where = track.locate(x, y);
    if (where.distance < TRACK_HALF_WIDTH + 46) continue;
    trees.push({ x, y, r: 9 + next() * 7 });
  }
  return trees;
}

export function createRenderer(canvas, track) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const trees = placeTrees(track);
  const path = new Path2D();
  track.samples.forEach((sample, index) => {
    if (index === 0) path.moveTo(sample.x, sample.y);
    else path.lineTo(sample.x, sample.y);
  });
  path.closePath();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight ?? 400}/${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? 400} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawGrass() {
    context.fillStyle = PALETTE.grassA;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.grassB;
    for (let x = 0; x < FIELD.width; x += 160) {
      context.fillRect(x, 0, 80, FIELD.height);
    }
    for (const tree of trees) {
      context.fillStyle = PALETTE.treeDark;
      context.beginPath();
      context.arc(tree.x + 3, tree.y + 4, tree.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.tree;
      context.beginPath();
      context.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      context.fill();
    }
    // The grandstand beside the start straight.
    context.fillStyle = PALETTE.grandstand;
    context.fillRect(460, 632, 360, 52);
    context.fillStyle = '#79818f';
    for (let row = 0; row < 3; row += 1) {
      context.fillRect(472, 640 + row * 15, 336, 9);
    }
    text('EMBER CIRCUIT', 640, 622, 20, PALETTE.text, 'center', 700);
  }

  function drawTrack() {
    // Red-white curbs: two dashed strokes of the same path, offset by half a dash.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.setLineDash([26, 26]);
    context.lineWidth = TRACK_HALF_WIDTH * 2 + 8;
    context.strokeStyle = PALETTE.curbRed;
    context.stroke(path);
    context.lineDashOffset = 26;
    context.strokeStyle = PALETTE.curbWhite;
    context.stroke(path);
    context.setLineDash([]);
    context.lineDashOffset = 0;
    // Asphalt, then its dashed centre line.
    context.lineWidth = TRACK_HALF_WIDTH * 2;
    context.strokeStyle = PALETTE.asphalt;
    context.stroke(path);
    context.setLineDash([26, 34]);
    context.lineWidth = 2;
    context.strokeStyle = 'rgba(232, 230, 218, 0.4)';
    context.stroke(path);
    context.setLineDash([]);
    drawFinishLine();
  }

  function drawFinishLine() {
    const start = track.samples[0];
    const cell = 12;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const across = (col - 4) * cell + cell / 2;
        const along = (row - 1) * cell + cell / 2;
        const x = start.x + start.nx * across + start.tx * along;
        const y = start.y + start.ny * across + start.ty * along;
        context.fillStyle = (row + col) % 2 === 0 ? '#f2f0e8' : '#14161a';
        context.fillRect(x - cell / 2, y - cell / 2, cell, cell);
      }
    }
  }

  function drawSkidsAndSmoke(state) {
    for (const mark of state.skids) {
      const alpha = (mark.life / 3.2) * 0.55;
      context.strokeStyle = `rgba(20, 20, 24, ${alpha.toFixed(3)})`;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(mark.x, mark.y);
      context.lineTo(mark.x - mark.vx * 0.03, mark.y - mark.vy * 0.03);
      context.stroke();
    }
    for (const puff of state.smoke) {
      context.fillStyle = PALETTE.smoke;
      context.beginPath();
      context.arc(puff.x, puff.y, puff.size, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawCar(racer, showTag) {
    const body = racer.body;
    const driver = racer.driver;
    context.save();
    context.translate(body.x, body.y);
    context.rotate(body.angle);
    // Shadow, then the body with a nose, a windshield and a rear wing.
    context.fillStyle = 'rgba(0, 0, 0, 0.3)';
    context.beginPath();
    context.roundRect(-15, -7, 34, 18, 5);
    context.fill();
    context.fillStyle = driver.color;
    context.beginPath();
    context.roundRect(-17, -9, 34, 18, 5);
    context.fill();
    context.fillStyle = driver.dark;
    context.fillRect(-17, -9, 7, 18); // rear wing
    context.fillStyle = '#1c2733';
    context.fillRect(-2, -7, 9, 14); // windshield
    context.fillStyle = '#ffe9a8';
    context.fillRect(14, -7, 3, 4); // headlights
    context.fillRect(14, 3, 3, 4);
    context.restore();

    // The driver's number, upright on the roof, and the name tag above the car.
    context.save();
    context.translate(body.x, body.y);
    context.rotate(body.angle);
    text(String(driver.number), 0, 5, 13, '#ffffff', 'center', 800);
    context.restore();
    if (showTag) {
      context.font = `700 13px ${FONT}`;
      const width = context.measureText(driver.name).width + 12;
      context.fillStyle = 'rgba(12, 16, 22, 0.75)';
      context.fillRect(body.x - width / 2, body.y - 34, width, 18);
      text(driver.name, body.x, body.y - 21, 13, '#ffffff', 'center', 700);
    }
  }

  function drawHud(state, race) {
    const player = state.player;
    context.textBaseline = 'top';
    // Top-left: lap and race time.
    context.fillStyle = PALETTE.panel;
    context.fillRect(16, 14, 250, 64);
    text(`LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 30, 24, 28, PALETTE.text, 'left', 800);
    text(`TIME ${race.formatTime(state.raceTime)}`, 30, 56, 16, PALETTE.muted, 'left', 600);
    // Top-right: speed and position.
    context.fillStyle = PALETTE.panel;
    context.fillRect(FIELD.width - 266, 14, 250, 64);
    text(`${race.kmh(player.body.speed)}`, FIELD.width - 88, 20, 40, PALETTE.text, 'right', 800);
    text('km/h', FIELD.width - 28, 38, 16, PALETTE.muted, 'right', 600);
    text(`POS ${ordinal(race.playerPosition())} / 4`, FIELD.width - 250, 56, 16, PALETTE.accent, 'left', 700);
    // Bottom-left: the controls, small and off the road.
    text('↑ throttle · ← → steer · ↓ brake · P pause', 20, FIELD.height - 28, 14, 'rgba(242, 244, 246, 0.75)', 'left', 600);
    drawMinimap(state);
  }

  function drawMinimap(state) {
    const scaleX = MINIMAP.width / FIELD.width;
    const scaleY = MINIMAP.height / FIELD.height;
    context.fillStyle = PALETTE.panel;
    context.fillRect(MINIMAP.x - 8, MINIMAP.y - 8, MINIMAP.width + 16, MINIMAP.height + 16);
    context.strokeStyle = '#c8ccd2';
    context.lineWidth = 3;
    context.lineJoin = 'round';
    context.beginPath();
    track.samples.forEach((sample, index) => {
      const x = MINIMAP.x + sample.x * scaleX;
      const y = MINIMAP.y + sample.y * scaleY;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
    context.stroke();
    for (const racer of state.racers) {
      context.fillStyle = racer.driver.color;
      context.beginPath();
      context.arc(MINIMAP.x + racer.body.x * scaleX, MINIMAP.y + racer.body.y * scaleY, racer.driver.player ? 6 : 4.5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#ffffff';
      context.lineWidth = 1.5;
      context.stroke();
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(8, 10, 14, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.fillStyle = PALETTE.accent;
    context.fillRect(x, y, 6, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, accent ?? PALETTE.text, 'center', 800);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center', 600);
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.accent, 'center', 700);
  }

  function drawCountdown(state) {
    const label = state.countNumber > 0 ? String(state.countNumber) : 'GO!';
    context.textBaseline = 'alphabetic';
    context.font = `800 150px ${FONT}`;
    context.textAlign = 'center';
    context.fillStyle = 'rgba(12, 16, 22, 0.6)';
    context.fillText(label, FIELD.width / 2 + 4, FIELD.height / 2 + 54);
    context.fillStyle = state.countNumber > 0 ? '#ffffff' : '#7ee787';
    context.fillText(label, FIELD.width / 2, FIELD.height / 2 + 50);
  }

  /** Paint one frame: the circuit, the cars, then the HUD or a panel for the screen. */
  function draw(state, screen, race, bestMs) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGrass();
    drawTrack();
    drawSkidsAndSmoke(state);
    for (const racer of state.racers) drawCar(racer, screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN);
    if (screen === SCREEN_TITLE) {
      const bestLine = bestMs === null ? 'No best time yet — set one.' : `Best total: ${race.formatTime(bestMs / 1000)}`;
      drawPanel('EMBER CIRCUIT', [
        '3 laps · 3 rivals · one winding circuit',
        'Brake early for the kink, drift the hairpin.',
        bestLine,
      ], 'Press Space or click to start');
      return;
    }
    drawHud(state, race);
    if (screen === SCREEN_COUNTDOWN) drawCountdown(state);
    else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The race waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_RESULTS) {
      const order = race.standings();
      const place = order.indexOf(state.player) + 1;
      const lines = order.map((racer, index) => {
        const time = racer.finished ? race.formatTime(racer.finishTime) : 'DNF';
        const best = Number.isFinite(racer.bestLap) ? `  ·  best lap ${race.formatTime(racer.bestLap)}` : '';
        return `${index + 1}. ${racer.driver.name}  —  ${time}${racer.driver.player ? best : ''}`;
      });
      drawPanel(`FINISH — ${ordinal(place)} OF 4`, lines, 'Press Space to race again', place === 1 ? '#7ee787' : PALETTE.text);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
