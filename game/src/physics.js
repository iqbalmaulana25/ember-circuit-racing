// One car's physics: arcade, not simulation. The car has a heading and a velocity; the
// engine pushes along the heading, steering turns the heading, and grip swings the velocity
// toward the heading. Full grip and the car follows its nose; hard steering at speed drops
// the grip, the tail steps out, and the car drifts — skid marks and smoke included.
// Off the asphalt the car is capped and dragged, and the wall pushes it back in with a scrape.

import { CAR, RACE, TRACK_HALF_WIDTH } from './config.js';

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

/** A fresh car body on the grid: position, heading and zero speed. */
export function createCarBody(x, y, angle) {
  return {
    x, y,
    angle,
    vx: 0, vy: 0,
    speed: 0,
    drifting: false,
    offTrack: false,
    scraped: false,
    /** The centreline sample this car was nearest last step: the locate window's hint. */
    lastIndex: 0,
  };
}

/**
 * One fixed step for a car. `control` is { steer (-1..1), throttle (0..1), brake (0..1) };
 * `topSpeed` is the car's own limit. Returns true while the car is drifting, so the caller
 * can lay skid marks.
 */
export function stepCar(body, control, topSpeed, track, dt) {
  const forwardX = Math.cos(body.angle);
  const forwardY = Math.sin(body.angle);
  let forwardSpeed = body.vx * forwardX + body.vy * forwardY;

  // Pedals: throttle up to the car's top speed, brake down through zero into reverse.
  if (control.throttle > 0) {
    forwardSpeed += CAR.accel * control.throttle * dt;
  } else if (control.brake > 0) {
    forwardSpeed -= (forwardSpeed > 0 ? CAR.brake : CAR.accel * 0.6) * control.brake * dt;
  }
  // Drag always bleeds speed; the wall of air is the real speed limit.
  forwardSpeed -= forwardSpeed * CAR.drag * dt;

  // Where the car is on the track decides its limit: grass caps it hard and drags more.
  const where = track.locate(body.x, body.y, body.lastIndex);
  body.lastIndex = where.index;
  const offTrack = where.distance > TRACK_HALF_WIDTH;
  body.offTrack = offTrack;
  const limit = offTrack ? CAR.grassTopSpeed : topSpeed;
  if (offTrack) forwardSpeed -= forwardSpeed * CAR.grassDrag * dt;
  forwardSpeed = clamp(forwardSpeed, -CAR.reverseTopSpeed, limit);

  // Steering: full lock only bites at speed, and less of it the faster the car goes.
  const speedFactor = clamp(Math.abs(forwardSpeed) / 120, 0, 1) * (1 - 0.22 * clamp(Math.abs(forwardSpeed) / topSpeed, 0, 1));
  const turn = control.steer * CAR.steerRate * speedFactor * (forwardSpeed >= 0 ? 1 : -1);
  body.angle += turn * dt;

  // Drift: hard steering at speed drops the grip, so velocity lags the heading.
  const wantDrift = Math.abs(control.steer) > 0.75 && Math.abs(forwardSpeed) > CAR.driftSpeed;
  body.drifting = wantDrift;
  const grip = wantDrift ? CAR.driftGrip : CAR.grip;

  // Rebuild velocity: forward part from the new heading, lateral part kept, then swung
  // toward the heading by the grip. The swing is what makes a drift slide and recover.
  const newForwardX = Math.cos(body.angle);
  const newForwardY = Math.sin(body.angle);
  const lateralX = body.vx - forwardSpeed * forwardX;
  const lateralY = body.vy - forwardSpeed * forwardY;
  const keep = Math.exp(-grip * dt);
  body.vx = newForwardX * forwardSpeed + lateralX * keep;
  body.vy = newForwardY * forwardSpeed + lateralY * keep;

  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.speed = Math.hypot(body.vx, body.vy);

  // The wall: past the asphalt plus slack, push the car back inside and kill the outward speed.
  const after = track.locate(body.x, body.y, body.lastIndex);
  body.lastIndex = after.index;
  body.scraped = false;
  const maxDistance = TRACK_HALF_WIDTH + RACE.wallSlack;
  if (after.distance > maxDistance) {
    const sample = after.sample;
    const over = after.distance - maxDistance;
    body.x -= (body.x - sample.x) * (over / after.distance);
    body.y -= (body.y - sample.y) * (over / after.distance);
    const outwardX = (body.x - sample.x) / after.distance;
    const outwardY = (body.y - sample.y) / after.distance;
    const outwardSpeed = body.vx * outwardX + body.vy * outwardY;
    if (outwardSpeed > 0) {
      body.vx -= outwardX * outwardSpeed * 1.3;
      body.vy -= outwardY * outwardSpeed * 1.3;
      body.vx *= CAR.wallSpeedLoss;
      body.vy *= CAR.wallSpeedLoss;
      body.scraped = true;
    }
  }
  return body.drifting;
}
