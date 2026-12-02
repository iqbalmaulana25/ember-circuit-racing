// The rival drivers. Each one chases a point ahead on the centreline, on its own line
// (its lateral offset), braking for corners it can see coming and opening up on straights.
// The same steering drives the player's autopilot in the screenshot scenes, so those frames
// are a real race, not a pose. A rival far ahead of the player eases off a little and one
// far behind pushes a little, so the field stays close for a whole race.

import { CAR } from './config.js';

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

function angleDifference(target, current) {
  return Math.atan2(Math.sin(target - current), Math.cos(target - current));
}

/**
 * The control for one rival (or the autopilot) this step. `driver` is its DRIVERS entry,
 * `body` its car, `progress` its distance along the loop, `playerProgress` the player's,
 * so the field can be kept close.
 */
export function driveRival(driver, body, progress, playerProgress, track) {
  const speed = Math.hypot(body.vx, body.vy);
  // Look ahead further the faster the car goes, and brake for the bend it can see.
  const lookAhead = 56 + speed * 0.5;
  const target = track.pointAt(progress, lookAhead, driver.offset);
  const wantedAngle = Math.atan2(target.y - body.y, target.x - body.x);
  // Full lock above the drift speed would step the tail out, so cap the steering there:
  // rivals stay grippy and hold their line instead of sliding wide into the wall.
  const steerCap = speed > CAR.driftSpeed ? 0.7 : 1;
  const steer = clamp(angleDifference(wantedAngle, body.angle) * 2.4, -steerCap, steerCap);

  // Corner speed: the sharper the bend ahead, the slower the target. Straights run flat out.
  const bend = track.curvatureAhead(progress, 260);
  const cornerSpeed = clamp(235 - bend * 5200, 105, 235);
  let topSpeed = Math.min(driver.topSpeed, cornerSpeed);
  // Rubber band: keep the field within a few car lengths of the player either way.
  const gap = progress - playerProgress;
  if (gap > 170) topSpeed *= 0.94;
  else if (gap < -170) topSpeed *= 1.05;

  const forwardSpeed = body.vx * Math.cos(body.angle) + body.vy * Math.sin(body.angle);
  const throttle = forwardSpeed < topSpeed ? 1 : 0;
  const brake = forwardSpeed > topSpeed + 12 ? 1 : 0;
  return { steer, throttle, brake };
}

/** The player's autopilot: the same rival brain, at the player's own top speed. */
export function driveAutopilot(body, progress, track) {
  const standIn = { topSpeed: CAR.topSpeed, offset: 0 };
  return driveRival(standIn, body, progress, progress, track);
}
