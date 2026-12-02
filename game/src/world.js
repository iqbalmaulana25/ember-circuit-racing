// The race itself, with no drawing and no browser in it: the four cars, the countdown, the
// laps, the timer, the finish order and the skid marks. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world knowing
// about screens. Nothing here allocates after createRace returns, except the fading marks.

import { DRIVERS, KMH_PER_PX, RACE, STEP } from './config.js';
import { createTrack } from './track.js';
import { createCarBody, stepCar } from './physics.js';
import { driveRival } from './opponents.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_COUNTDOWN = 4;

const MAX_SKIDS = 420;
const MAX_SMOKE = 160;

/** Seconds a skid mark stays on the asphalt before it fades out. */
const SKID_LIFE = 3.2;

function formatTime(totalSeconds) {
  if (!Number.isFinite(totalSeconds)) return '--:--.--';
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds - minutes * 60;
  return `${minutes}:${seconds.toFixed(2).padStart(5, '0')}`;
}

export function createRace(random) {
  const track = createTrack();
  const racers = DRIVERS.map((driver) => ({
    driver,
    body: createCarBody(0, 0, 0),
    progress: 0,
    lastFraction: 0,
    lap: 1,
    passedHalf: false,
    finished: false,
    finishTime: Infinity,
    lapStart: 0,
    bestLap: Infinity,
    lastLap: null,
    autopilot: false,
  }));
  const state = {
    track,
    racers,
    player: racers[0],
    phase: 'grid',
    countLeft: RACE.countSeconds * 3,
    countNumber: 3,
    raceTime: 0,
    finishOrder: [],
    skids: [],
    smoke: [],
    bestTotal: null,
  };

  /** Line the cars up behind the finish line, staggered two by two, player last. */
  function placeOnGrid() {
    racers.forEach((racer, index) => {
      // The player (index 0) starts furthest back; the fastest rival sits on pole.
      const back = (DRIVERS.length - 1 - index) * 52;
      const side = index % 2 === 0 ? -1 : 1;
      const spot = track.pointAt(track.length - 46 - back, 0, side * 22);
      racer.body = createCarBody(spot.x, spot.y, Math.atan2(spot.ty, spot.tx));
      racer.body.lastIndex = track.nearestIndex(spot.x, spot.y);
      racer.progress = track.length - 46 - back;
      racer.lastFraction = racer.progress / track.length;
      racer.lap = 1;
      racer.passedHalf = false;
      racer.finished = false;
      racer.finishTime = Infinity;
      racer.lapStart = 0;
      racer.bestLap = Infinity;
      racer.lastLap = null;
      racer.autopilot = false;
    });
    state.skids.length = 0;
    state.smoke.length = 0;
    state.finishOrder.length = 0;
    state.raceTime = 0;
  }

  function reset() {
    placeOnGrid();
    state.phase = 'grid';
    state.countLeft = RACE.countSeconds * 3;
    state.countNumber = 3;
  }

  function startCountdown() {
    state.phase = 'countdown';
    state.countLeft = RACE.countSeconds * 3;
    state.countNumber = 3;
  }

  /** Lay two skid marks behind a drifting car's rear wheels, and a puff of smoke. */
  function markSkid(racer) {
    if (state.skids.length >= MAX_SKIDS) state.skids.shift();
    const body = racer.body;
    const backX = body.x - Math.cos(body.angle) * 13;
    const backY = body.y - Math.sin(body.angle) * 13;
    const sideX = -Math.sin(body.angle);
    const sideY = Math.cos(body.angle);
    for (const side of [-7, 7]) {
      state.skids.push({
        x: backX + sideX * side,
        y: backY + sideY * side,
        vx: body.vx, vy: body.vy,
        life: SKID_LIFE,
      });
    }
    if (state.smoke.length < MAX_SMOKE && random() < 0.5) {
      state.smoke.push({ x: backX, y: backY, vx: -body.vx * 0.1, vy: -body.vy * 0.1, life: 0.7, size: 5 + random() * 6 });
    }
  }

  function crossLine(racer) {
    if (racer.lap >= RACE.laps) {
      racer.finished = true;
      racer.finishTime = state.raceTime;
      state.finishOrder.push(racer);
      return EVENT_FINISH;
    }
    racer.lap += 1;
    const lapTime = state.raceTime - racer.lapStart;
    racer.lastLap = lapTime;
    if (lapTime < racer.bestLap) racer.bestLap = lapTime;
    racer.lapStart = state.raceTime;
    return EVENT_LAP;
  }

  /** One fixed step. `control` is the player's input; rivals steer themselves. */
  function step(dt, control) {
    let events = 0;
    if (state.phase === 'countdown') {
      state.countLeft -= dt;
      const number = Math.ceil(state.countLeft / RACE.countSeconds);
      if (number !== state.countNumber && number >= 1) {
        state.countNumber = number;
        events |= EVENT_COUNTDOWN;
      }
      if (state.countLeft <= 0) {
        state.phase = 'racing';
        state.countNumber = 0;
        events |= EVENT_COUNTDOWN;
      }
      return events;
    }
    if (state.phase !== 'racing') return events;

    state.raceTime += dt;
    const playerProgress = state.player.progress;
    for (const racer of racers) {
      if (racer.finished) continue;
      const driver = racer.driver;
      const controlFor = racer.autopilot || !driver.player
        ? driveRival(driver, racer.body, racer.progress, playerProgress, track)
        : control;
      const drifting = stepCar(racer.body, controlFor, driver.topSpeed, track, dt);
      if (drifting) markSkid(racer);

      // Progress along the loop, from the nearest centreline sample near the last one.
      const where = track.locate(racer.body.x, racer.body.y, racer.body.lastIndex);
      racer.body.lastIndex = where.index;
      const fraction = where.s / track.length;
      // The halfway checkpoint only counts when the car drives through it forward: the
      // grid sits just behind the line at fraction ~0.98, so starting there must not arm it.
      if (racer.lastFraction < 0.5 && fraction >= 0.5) racer.passedHalf = true;
      // Crossing the line forward (fraction wraps high to low) counts a lap, once the
      // halfway checkpoint has been passed, so reversing over the line does not count.
      if (racer.lastFraction > 0.8 && fraction < 0.2 && racer.passedHalf) {
        racer.passedHalf = false;
        events |= crossLine(racer);
      }
      racer.lastFraction = fraction;
      racer.progress = where.s;
    }

    // Fade the marks and the smoke.
    for (let index = state.skids.length - 1; index >= 0; index -= 1) {
      state.skids[index].life -= dt;
      if (state.skids[index].life <= 0) state.skids.splice(index, 1);
    }
    for (let index = state.smoke.length - 1; index >= 0; index -= 1) {
      const puff = state.smoke[index];
      puff.life -= dt;
      puff.x += puff.vx * dt;
      puff.y += puff.vy * dt;
      puff.size += 14 * dt;
      if (puff.life <= 0) state.smoke.splice(index, 1);
    }

    if (state.player.finished) state.phase = 'results';
    return events;
  }

  /** Live standings: finished cars first by time, the rest by lap, then by progress. */
  function standings() {
    return [...racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      if (a.lap !== b.lap) return b.lap - a.lap;
      return b.progress - a.progress;
    });
  }

  function playerPosition() {
    return standings().indexOf(state.player) + 1;
  }

  reset();
  return {
    state,
    reset,
    startCountdown,
    step,
    standings,
    playerPosition,
    formatTime,
    kmh: (speed) => Math.round(Math.abs(speed) * KMH_PER_PX),
    STEP,
  };
}
