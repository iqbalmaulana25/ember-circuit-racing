// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, countdown, play, paused and results.
//
// ?seed=N fixes the race. ?shot=start|play|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createRace, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(createRandom(seed));
const renderer = createRenderer(canvas, race.state.track);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '', 10) || null;
  } catch {
    return null;
  }
}

function saveBest(valueMs) {
  try {
    window.localStorage.setItem(BEST_KEY, String(valueMs));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race.state, scene.screen, race, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let bestMs = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    race.reset();
    race.startCountdown();
    screen = SCREEN_COUNTDOWN;
    accumulator = 0;
    announce('Countdown. Three, two, one, go.');
  }

  function finishRace() {
    screen = SCREEN_RESULTS;
    const player = race.state.player;
    const totalMs = Math.round(player.finishTime * 1000);
    if (bestMs === null || totalMs < bestMs) {
      bestMs = totalMs;
      saveBest(totalMs);
    }
    const place = race.playerPosition();
    announce(`Finished ${place === 1 ? 'first' : place === 2 ? 'second' : place === 3 ? 'third' : 'fourth'} in ${race.formatTime(player.finishTime)}.`);
  }

  /** The player's control this step: keys, or steering toward a held pointer. */
  function playerControl() {
    const pointer = input.pointerHeld();
    if (pointer !== null) {
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / 1280, rect.height / 720);
      const worldX = (pointer.x - rect.left - (rect.width - 1280 * scale) / 2) / scale;
      const worldY = (pointer.y - rect.top - (rect.height - 720 * scale) / 2) / scale;
      const body = race.state.player.body;
      const wanted = Math.atan2(worldY - body.y, worldX - body.x);
      const diff = Math.atan2(Math.sin(wanted - body.angle), Math.cos(wanted - body.angle));
      return { steer: Math.max(-1, Math.min(1, diff * 2)), throttle: 1, brake: 0 };
    }
    return {
      steer: input.steer(),
      throttle: input.throttle() ? 1 : 0,
      brake: input.brake() ? 1 : 0,
    };
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_RESULTS)) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    const events = race.step(STEP, playerControl());
    if (events & EVENT_LAP) announce(`Lap ${race.state.player.lap} of 3.`);
    if (events & EVENT_FINISH && race.state.player.finished) finishRace();
    if (race.state.phase === 'racing' && screen === SCREEN_COUNTDOWN) screen = SCREEN_PLAY;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(race.state, screen, race, bestMs);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Circuit. Press Space or click to start the race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
