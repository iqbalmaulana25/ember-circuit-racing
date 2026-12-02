// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh race for a fixed time, the player steered by the same autopilot the rivals
// use, so every frame is what a real race looks like and the same seed always gives the
// same frame. Start shows the grid under the countdown; play shows lap 2 at speed; end
// shows the results after the player finishes all 3 laps.

import { RACE, STEP } from './config.js';
import { driveAutopilot } from './opponents.js';
import { SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_RESULTS } from './render.js';

const PLAY_SECONDS = 20;
const END_LIMIT_SECONDS = 240;

/** The player's control this step, from the autopilot, given the race's own state. */
function autopilotControl(race) {
  const player = race.state.player;
  return driveAutopilot(player.body, player.progress, race.state.track);
}

/** Run the race forward `seconds`, the player on autopilot, rivals on their own brains. */
function runForward(race, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    race.step(STEP, autopilotControl(race));
    if (race.state.phase === 'results') break;
  }
}

/**
 * Set `race` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it.
 */
export function stageShot(name, race) {
  race.reset();
  if (name !== 'play' && name !== 'end') {
    // Start: the grid, the countdown on 3, the HUD already showing LAP 1/3 and 0 km/h.
    race.state.player.autopilot = true;
    race.startCountdown();
    return { screen: SCREEN_COUNTDOWN };
  }
  race.state.player.autopilot = true;
  race.startCountdown();
  runForward(race, RACE.countSeconds * 3 + 0.1);
  if (name === 'play') {
    runForward(race, PLAY_SECONDS);
    return { screen: race.state.phase === 'results' ? SCREEN_RESULTS : SCREEN_PLAY };
  }
  runForward(race, END_LIMIT_SECONDS);
  return { screen: SCREEN_RESULTS };
}
