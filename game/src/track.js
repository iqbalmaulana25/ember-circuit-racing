// The track's geometry: a closed Catmull-Rom spline through TRACK_POINTS, sampled into a
// centreline with a tangent, a normal and a distance along the loop at every sample.
// Everything else in the game asks the track three questions: where am I on it (nearest
// sample), how far along it is that, and which way does it point there.

import { TRACK_HALF_WIDTH, TRACK_POINTS } from './config.js';

/** Samples per spline segment: 11 segments at 28 samples gives a smooth, cheap centreline. */
const SAMPLES_PER_SEGMENT = 28;

/** Catmull-Rom point between p1 and p2, with p0 and p3 as neighbours, at t in [0, 1]. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function createTrack() {
  const count = TRACK_POINTS.length;
  const raw = [];
  for (let seg = 0; seg < count; seg += 1) {
    const p0 = TRACK_POINTS[(seg - 1 + count) % count];
    const p1 = TRACK_POINTS[seg];
    const p2 = TRACK_POINTS[(seg + 1) % count];
    const p3 = TRACK_POINTS[(seg + 2) % count];
    for (let step = 0; step < SAMPLES_PER_SEGMENT; step += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, step / SAMPLES_PER_SEGMENT));
    }
  }

  // Tangents, normals and distance along the loop, then rotate so sample 0 is the
  // start/finish line: the sample nearest the middle of the bottom straight (640, 580).
  const n = raw.length;
  const samples = raw.map((point, index) => {
    const next = raw[(index + 1) % n];
    const prev = raw[(index - 1 + n) % n];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: point.x, y: point.y, tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len, s: 0 };
  });
  let total = 0;
  for (let index = 0; index < n; index += 1) {
    const next = samples[(index + 1) % n];
    total += Math.hypot(next.x - samples[index].x, next.y - samples[index].y);
    samples[index].s = total;
  }
  let startIndex = 0;
  let startDistance = Infinity;
  for (let index = 0; index < n; index += 1) {
    const d = Math.hypot(samples[index].x - 640, samples[index].y - 580);
    if (d < startDistance) {
      startDistance = d;
      startIndex = index;
    }
  }
  const ordered = [];
  for (let index = 0; index < n; index += 1) {
    const sample = samples[(startIndex + index) % n];
    ordered.push({ ...sample, s: sample.s - samples[startIndex].s });
  }
  // Distances after the wrap went negative: lift them by the loop's length.
  for (let index = 1; index < n; index += 1) {
    if (ordered[index].s < ordered[index - 1].s) ordered[index].s += total;
  }
  const length = total;

  /** Index of the centreline sample nearest (x, y); the loop is short, so a scan is cheapest. */
  function nearestIndex(x, y) {
    let best = 0;
    let bestDistance = Infinity;
    for (let index = 0; index < n; index += 1) {
      const dx = ordered[index].x - x;
      const dy = ordered[index].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestDistance) {
        bestDistance = d;
        best = index;
      }
    }
    return best;
  }

  /**
   * Where (x, y) sits on the loop: distance along it, signed distance from the centreline
   * (positive to the left of travel) and the straight-line gap to the centreline.
   * With `hintIndex` (the car's last sample) the search stays in a window around it: the
   * kink and the hairpin bring two arms of the loop close together, and a whole-loop scan
   * there can snap to the wrong arm and flip the car's progress back and forth.
   */
  function locate(x, y, hintIndex) {
    let index;
    if (hintIndex === undefined) {
      index = nearestIndex(x, y);
    } else {
      index = hintIndex;
      let bestDistance = Infinity;
      for (let offset = -14; offset <= 14; offset += 1) {
        const candidate = (hintIndex + offset + n) % n;
        const dx = ordered[candidate].x - x;
        const dy = ordered[candidate].y - y;
        const d = dx * dx + dy * dy;
        if (d < bestDistance) {
          bestDistance = d;
          index = candidate;
        }
      }
    }
    const sample = ordered[index];
    const dx = x - sample.x;
    const dy = y - sample.y;
    return {
      index,
      s: sample.s,
      lateral: dx * sample.nx + dy * sample.ny,
      distance: Math.hypot(dx, dy),
      sample,
    };
  }

  /** A point `ahead` px along the loop from distance `s`, pushed `lateral` px off centre. */
  function pointAt(s, ahead, lateral) {
    let target = s + ahead;
    while (target >= length) target -= length;
    while (target < 0) target += length;
    // The samples' distances increase with their index, so binary-search for the target.
    let low = 0;
    let high = n - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (ordered[mid].s < target) low = mid + 1;
      else high = mid;
    }
    const sample = ordered[low];
    return { x: sample.x + sample.nx * lateral, y: sample.y + sample.ny * lateral, tx: sample.tx, ty: sample.ty };
  }

  /** Curvature ahead: the heading change over the next `ahead` px, radians per px. */
  function curvatureAhead(s, ahead) {
    const a = pointAt(s, 0, 0);
    const b = pointAt(s, ahead, 0);
    const turn = Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx);
    const wrapped = Math.atan2(Math.sin(turn), Math.cos(turn));
    return Math.abs(wrapped) / Math.max(ahead, 1);
  }

  return {
    samples: ordered,
    length,
    halfWidth: TRACK_HALF_WIDTH,
    nearestIndex,
    locate,
    pointAt,
    curvatureAhead,
  };
}
