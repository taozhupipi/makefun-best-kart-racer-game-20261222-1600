// Race simulation: kart physics with drifting, AI rivals, items, collisions, lap and
// position tracking. Pure logic with no DOM, so node can unit-test it (see test.mjs).
import { COUNTDOWN_SECONDS, ITEMS, RACERS, TOTAL_LAPS } from './config.js';
import { nearestSample, pointAtS, sampleAt, shortcutDistance } from './track.js';

export const MAX_SPEED = 432;
const BOOST_SPEED = 598;
const OFFROAD_SPEED = 196;
const COBBLE_SPEED = 308;
const SLOW_SPEED = 214;
const KART_RADIUS = 23;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Fresh race state: eight karts on the grid, countdown running, gift boxes armed. */
export function createRace(track, rng) {
  const karts = RACERS.map((racer, i) => {
    const slot = track.grid[i];
    const near = nearestSample(track, slot.x, slot.y, track.startIndex);
    return {
      index: i, name: racer.name, body: racer.body, trim: racer.trim, helmet: racer.helmet,
      isPlayer: i === 0, skill: racer.skill,
      x: slot.x, y: slot.y, angle: slot.angle, vx: 0, vy: 0, steerVis: 0,
      sampleIndex: near.index, relS: relS(track, near.index), prevRelS: relS(track, near.index),
      lap: 1, sectors: [false, false, false], progress: -60 - i * 30, position: i + 1,
      item: null, itemCount: 0, itemUseAt: 0,
      boostT: 0, shieldT: 0, spinT: 0, slowT: 0, koiT: 0, padCd: 0,
      drifting: false, driftCharge: 0, driftDir: 0,
      offTrack: false, onCobble: false, wrongWay: false,
      finished: false, finishTime: 0, lapStart: 0, bestLap: 0, lastLap: 0,
      aiLane: (i % 2 === 0 ? -34 : 34), aiLaneTarget: 0, aiWobble: rng.range(0, 9),
      bumpCd: 0, scrapeCd: 0,
    };
  });
  return {
    track, rng, karts,
    phase: 'countdown', countdown: COUNTDOWN_SECONDS, time: 0,
    crackers: [], events: [], banner: '', bannerUntil: 0,
    playerUpPressedAt: -99, playerWasUp: false, goAt: 0,
    itemBoxes: track.itemRows.map((b) => ({ ...b, taken: 0 })),
  };
}

function relS(track, sampleIndex) {
  const s = track.samples[sampleIndex].s;
  return ((s - track.startS) % track.length + track.length) % track.length;
}

function setBanner(state, text, seconds = 2.2) {
  state.banner = text;
  state.bannerUntil = state.time + seconds;
}

/** Weighted item draw: trailing racers get comeback items, leaders get defence. */
export function drawItem(rng, position) {
  const band = position <= 2 ? 0 : position <= 5 ? 1 : 2;
  let total = 0;
  for (const item of Object.values(ITEMS)) total += item.weightByBand[band];
  let roll = rng.next() * total;
  for (const item of Object.values(ITEMS)) {
    roll -= item.weightByBand[band];
    if (roll <= 0) return item.id;
  }
  return 'rocket';
}

/** Give a kart an item (gift box pickup or staged scene). */
export function grantItem(state, kart, itemId) {
  kart.item = itemId;
  kart.itemCount = itemId === 'triple' ? 3 : 1;
  if (!kart.isPlayer) kart.itemUseAt = state.time + state.rng.range(1.2, 4.5);
}

/** Fire the kart's held item. Returns true when something was used. */
export function useItem(state, kart) {
  if (!kart.item || kart.spinT > 0 || state.phase !== 'racing') return false;
  const id = kart.item;
  const ev = (type, extra = {}) => state.events.push({ type, kart: kart.index, x: kart.x, y: kart.y, ...extra });
  if (id === 'rocket') {
    kart.boostT = Math.max(kart.boostT, 1.6);
    ev('boost');
  } else if (id === 'triple') {
    kart.boostT = Math.max(kart.boostT, 1.15);
    kart.itemCount -= 1;
    ev('boost');
    if (kart.itemCount > 0) return true;
  } else if (id === 'shield') {
    kart.shieldT = 9;
    ev('shield');
  } else if (id === 'cracker') {
    state.crackers.push({
      x: kart.x - Math.cos(kart.angle) * 44,
      y: kart.y - Math.sin(kart.angle) * 44,
      owner: kart.index, age: 0,
    });
    ev('drop');
  } else if (id === 'syrup') {
    const target = kartAhead(state, kart, 760);
    if (target) {
      if (target.shieldT > 0) { target.shieldT = 0; ev('blocked', { target: target.index }); }
      else if (target.koiT > 0) ev('blocked', { target: target.index });
      else { target.slowT = 2.7; ev('syrup', { target: target.index, x: target.x, y: target.y }); }
    } else ev('syrupMiss');
  } else if (id === 'koi') {
    kart.koiT = 4.6;
    kart.boostT = Math.max(kart.boostT, 4.6);
    ev('koi');
  }
  kart.item = null;
  kart.itemCount = 0;
  return true;
}

/** Nearest unfinished rival ahead of `kart` within `range` progress units. */
export function kartAhead(state, kart, range) {
  let best = null;
  let bestGap = Infinity;
  for (const other of state.karts) {
    if (other === kart || other.finished) continue;
    const gap = other.progress - kart.progress;
    if (gap > 4 && gap < range && gap < bestGap) { best = other; bestGap = gap; }
  }
  return best;
}

/** AI steering: chase a point on the racing line, brake for curvature, dodge rivals. */
export function aiControls(state, kart) {
  const track = state.track;
  const speed = Math.hypot(kart.vx, kart.vy);
  kart.aiWobble += 0.016;
  if (state.rng.chance(0.004)) kart.aiLaneTarget = state.rng.range(-46, 46);
  // Swerve around a kart directly ahead instead of ramming it.
  let lane = kart.aiLaneTarget + Math.sin(kart.aiWobble * 0.7) * 10;
  for (const other of state.karts) {
    if (other === kart) continue;
    const dx = other.x - kart.x;
    const dy = other.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    const side = -dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle);
    if (ahead > 0 && ahead < 92 && Math.abs(side) < 40) lane = clamp(lane + (side > 0 ? -58 : 58), -58, 58);
  }
  kart.aiLane += (lane - kart.aiLane) * 0.05;
  const look = 120 + speed * 0.62;
  const target = pointAtS(track, track.samples[kart.sampleIndex].s + look, kart.aiLane);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = wrapAngle(want - kart.angle);
  const steer = clamp(diff * 2.4, -1, 1);
  const curveAhead = Math.max(
    sampleAt(track, kart.sampleIndex + 16).curve,
    sampleAt(track, kart.sampleIndex + 30).curve,
  );
  let targetSpeed = MAX_SPEED * kart.skill * clamp(1.12 - curveAhead * 0.62, 0.52, 1);
  // Gentle rubber-banding keeps the pack honest without deciding the race.
  const player = state.karts[0];
  const gap = kart.progress - player.progress;
  if (!kart.isPlayer) targetSpeed *= gap < -900 ? 1.045 : gap > 900 ? 0.965 : 1;
  const drift = curveAhead > 0.62 && speed > 270 && Math.abs(steer) > 0.55;
  return {
    up: speed < targetSpeed + 26,
    down: speed > targetSpeed + 74,
    left: steer < -0.08, right: steer > 0.08, steer,
    drift, item: false,
  };
}

function stepKart(state, kart, ctrl, dt) {
  const track = state.track;
  kart.boostT = Math.max(0, kart.boostT - dt);
  kart.shieldT = Math.max(0, kart.shieldT - dt);
  kart.slowT = Math.max(0, kart.slowT - dt);
  kart.koiT = Math.max(0, kart.koiT - dt);
  kart.padCd = Math.max(0, kart.padCd - dt);
  kart.bumpCd = Math.max(0, kart.bumpCd - dt);
  kart.scrapeCd = Math.max(0, kart.scrapeCd - dt);

  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  let vf = kart.vx * fx + kart.vy * fy;
  let vl = -kart.vx * fy + kart.vy * fx;
  const speed = Math.hypot(kart.vx, kart.vy);

  if (kart.spinT > 0) {
    kart.spinT -= dt;
    kart.angle += 10.5 * dt * (kart.spinT > 0.25 ? 1 : kart.spinT * 4);
    vf *= Math.exp(-2.6 * dt);
    vl *= Math.exp(-2.6 * dt);
    kart.drifting = false;
    kart.driftCharge = 0;
  } else {
    const steer = ctrl.steer ?? ((ctrl.right ? 1 : 0) - (ctrl.left ? 1 : 0));
    kart.steerVis += (steer - kart.steerVis) * Math.min(1, dt * 14);
    const wantDrift = ctrl.drift && Math.abs(steer) > 0.25 && vf > 205;
    if (wantDrift && !kart.drifting) { kart.drifting = true; kart.driftDir = Math.sign(steer); kart.driftCharge = 0; }
    if (kart.drifting) {
      if (!ctrl.drift || vf < 150) {
        // Releasing a charged drift fires the mini-turbo.
        if (kart.driftCharge > 0.62) {
          kart.boostT = Math.max(kart.boostT, Math.min(1.5, 0.65 + kart.driftCharge * 0.45));
          state.events.push({ type: 'driftBoost', kart: kart.index, x: kart.x, y: kart.y });
        }
        kart.drifting = false;
        kart.driftCharge = 0;
      } else {
        kart.driftCharge += dt;
      }
    }
    const speedFactor = clamp(Math.abs(vf) / 150, 0, 1) * (vf < -12 ? -1 : 1);
    const turnRate = kart.drifting ? 3.55 : 2.62;
    kart.angle += steer * turnRate * speedFactor * dt * (kart.drifting ? 1 : clamp(1.15 - speed / 900, 0.72, 1));

    // Surface caps: asphalt is fast, cobbles middling, festival grass/plaza slow.
    let cap = MAX_SPEED;
    if (kart.offTrack) cap = OFFROAD_SPEED;
    else if (kart.onCobble) cap = COBBLE_SPEED;
    if (kart.slowT > 0) cap = Math.min(cap, SLOW_SPEED);
    if (kart.boostT > 0) cap = Math.max(cap, kart.offTrack ? 330 : BOOST_SPEED);
    if (kart.koiT > 0) cap = Math.max(cap, 565);

    if (ctrl.up) vf += (kart.boostT > 0 ? 520 : 348) * dt;
    if (ctrl.down) vf -= (vf > 24 ? 520 : 210) * dt;
    if (!ctrl.up && !ctrl.down) vf *= Math.exp(-0.55 * dt);
    vf *= Math.exp(-0.16 * dt);
    if (vf > cap) vf += (cap - vf) * Math.min(1, dt * (kart.offTrack ? 2.4 : 1.15));
    vf = clamp(vf, -148, BOOST_SPEED + 40);
    const grip = kart.drifting ? 2.1 : kart.offTrack ? 5.2 : 8.6;
    vl *= Math.exp(-grip * dt);
    if (kart.drifting) vl += kart.driftDir * 150 * dt;
  }

  const nfx = Math.cos(kart.angle);
  const nfy = Math.sin(kart.angle);
  kart.vx = nfx * vf - nfy * vl;
  kart.vy = nfy * vf + nfx * vl;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.forwardSpeed = vf;

  // Where are we on the circuit now?
  const near = nearestSample(track, kart.x, kart.y, kart.sampleIndex);
  kart.sampleIndex = near.index;
  kart.prevRelS = kart.relS;
  kart.relS = relS(track, near.index);
  const alley = shortcutDistance(track, kart.x, kart.y);
  kart.onCobble = alley.dist <= track.shortcut.width / 2 && near.dist > track.width / 2 - 6;
  kart.offTrack = near.dist > track.width / 2 && alley.dist > track.shortcut.width / 2;

  applyBarrier(state, kart, near, alley);
  updateLapAndProgress(state, kart);

  const tangent = track.samples[kart.sampleIndex];
  kart.wrongWay = vf > 70 && (nfx * tangent.tx + nfy * tangent.ty) < -0.55 && !kart.offTrack;

  // Boost pads and gift boxes.
  if (kart.padCd <= 0) {
    for (const pad of track.boostPads) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < pad.r) {
        kart.boostT = Math.max(kart.boostT, 1.05);
        kart.padCd = 1.2;
        state.events.push({ type: 'pad', kart: kart.index, x: pad.x, y: pad.y });
        break;
      }
    }
  }
  if (!kart.item) {
    for (const box of state.itemBoxes) {
      if (box.taken > 0) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 36) {
        box.taken = 6;
        grantItem(state, kart, drawItem(state.rng, kart.position));
        state.events.push({ type: 'pickup', kart: kart.index, x: box.x, y: box.y, item: kart.item });
        break;
      }
    }
  }
}

/** The lantern fence: karts may run wide onto the plaza but never leave the circuit. */
function applyBarrier(state, kart, near, alley) {
  const track = state.track;
  const trackLimit = track.width / 2 + 52;
  const alleyLimit = track.shortcut.width / 2 + 30;
  if (near.dist <= trackLimit || alley.dist <= alleyLimit) return;
  // Push back toward whichever centreline is closer, and kill the outward velocity.
  let cx;
  let cy;
  let limit;
  if (near.dist - trackLimit <= alley.dist - alleyLimit) {
    const p = track.samples[near.index];
    cx = p.x; cy = p.y; limit = trackLimit;
  } else {
    cx = alley.x; cy = alley.y; limit = alleyLimit;
  }
  const dx = kart.x - cx;
  const dy = kart.y - cy;
  const d = Math.hypot(dx, dy) || 1;
  kart.x = cx + (dx / d) * limit;
  kart.y = cy + (dy / d) * limit;
  const outward = (kart.vx * dx + kart.vy * dy) / d;
  if (outward > 0) {
    kart.vx -= (dx / d) * outward * 1.25;
    kart.vy -= (dy / d) * outward * 1.25;
    if (kart.scrapeCd <= 0 && outward > 60) {
      kart.scrapeCd = 0.4;
      state.events.push({ type: 'scrape', kart: kart.index, x: kart.x, y: kart.y });
    }
  }
}

function updateLapAndProgress(state, kart) {
  const len = state.track.length;
  const frac = kart.relS / len;
  if (frac > 0.25 && frac < 0.45) kart.sectors[0] = true;
  if (frac > 0.5 && frac < 0.7) kart.sectors[1] = true;
  if (frac > 0.75 && frac < 0.95) kart.sectors[2] = true;
  const crossedStart = kart.prevRelS > len * 0.82 && kart.relS < len * 0.18;
  if (crossedStart && kart.sectors.every(Boolean) && state.phase === 'racing' && !kart.finished) {
    kart.sectors = [false, false, false];
    const lapTime = state.time - kart.lapStart;
    if (kart.lap >= 1 && lapTime > 5) {
      kart.lastLap = lapTime;
      if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
    }
    kart.lapStart = state.time;
    kart.lap += 1;
    if (kart.lap > TOTAL_LAPS) {
      kart.finished = true;
      kart.finishTime = state.time;
      state.events.push({ type: 'finish', kart: kart.index, x: kart.x, y: kart.y });
      if (kart.isPlayer) {
        state.phase = 'finished';
        setBanner(state, 'FINISH!', 4);
      }
    } else if (kart.isPlayer) {
      setBanner(state, kart.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${kart.lap} / ${TOTAL_LAPS}`);
      state.events.push({ type: 'lap', kart: kart.index, lap: kart.lap });
    }
  }
  let progress = (Math.min(kart.lap, TOTAL_LAPS) - 1) * len + kart.relS;
  if (kart.lap === 1 && kart.relS > len * 0.85 && !kart.sectors[2]) progress = kart.relS - len;
  if (kart.finished) progress = TOTAL_LAPS * len + (1000 - kart.finishTime);
  kart.progress = progress;
}

/** Recompute standings: finishers by time, everyone else by progress. */
export function updatePositions(state) {
  const order = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((kart, i) => { kart.position = i + 1; });
  state.standings = order;
  return order;
}

function stepCollisions(state) {
  const karts = state.karts;
  for (let i = 0; i < karts.length; i += 1) {
    for (let j = i + 1; j < karts.length; j += 1) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = KART_RADIUS * 2;
      if (d === 0 || d >= min) continue;
      const nx = dx / d;
      const ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = -rel * 0.62;
        a.vx -= nx * impulse; a.vy -= ny * impulse;
        b.vx += nx * impulse; b.vy += ny * impulse;
        // A Golden Koi kart shrugs rivals aside; a shielded kart barely notices.
        if (a.koiT > 0 && b.spinT <= 0 && b.shieldT <= 0) { b.spinT = 0.85; state.events.push({ type: 'koiHit', kart: b.index, x: b.x, y: b.y }); }
        if (b.koiT > 0 && a.spinT <= 0 && a.shieldT <= 0) { a.spinT = 0.85; state.events.push({ type: 'koiHit', kart: a.index, x: a.x, y: a.y }); }
        if ((a.isPlayer || b.isPlayer) && -rel > 90 && a.bumpCd <= 0) {
          a.bumpCd = 0.35; b.bumpCd = 0.35;
          state.events.push({ type: 'bump', kart: 0, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
  }
}

function stepCrackers(state, dt) {
  for (const cracker of state.crackers) cracker.age += dt;
  state.crackers = state.crackers.filter((cracker) => {
    if (cracker.age > 14) return false;
    for (const kart of state.karts) {
      if (kart.index === cracker.owner && cracker.age < 2.2) continue;
      if (Math.hypot(kart.x - cracker.x, kart.y - cracker.y) > 32) continue;
      if (kart.shieldT > 0) {
        kart.shieldT = 0;
        state.events.push({ type: 'blocked', kart: kart.index, x: cracker.x, y: cracker.y });
      } else if (kart.koiT > 0) {
        state.events.push({ type: 'blocked', kart: kart.index, x: cracker.x, y: cracker.y });
      } else if (kart.spinT <= 0) {
        kart.spinT = 1.15;
        kart.boostT = 0;
        state.events.push({ type: 'spin', kart: kart.index, x: cracker.x, y: cracker.y });
      }
      return false;
    }
    return true;
  });
}

/**
 * Advance the race one fixed step. `playerControls` is
 * {up, down, left, right, drift, item} where item is an edge trigger.
 */
export function stepRace(state, playerControls, dt) {
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const shown = Math.ceil(state.countdown - 0.6);
    if (shown >= 1 && shown <= 3 && shown !== state.countShown) {
      state.countShown = shown;
      state.events.push({ type: 'count', n: shown });
    }
    if (playerControls.up && !state.playerWasUp) state.playerUpPressedAt = state.time;
    state.playerWasUp = playerControls.up;
    state.time += dt;
    if (state.countdown <= 0.6) {
      state.phase = 'racing';
      state.time = 0;
      state.goAt = 0;
      for (const kart of state.karts) kart.lapStart = 0;
      // Perfect start: pressing the throttle in the last beat before GO.
      const pressAge = (COUNTDOWN_SECONDS - 0.6) - state.playerUpPressedAt;
      if (playerControls.up && pressAge >= 0 && pressAge < 0.42) {
        state.karts[0].boostT = 1.25;
        state.events.push({ type: 'perfectStart', kart: 0, x: state.karts[0].x, y: state.karts[0].y });
        setBanner(state, 'PERFECT START!', 1.6);
      } else {
        setBanner(state, 'GO!', 1.1);
      }
      state.events.push({ type: 'go' });
      for (const kart of state.karts) {
        if (!kart.isPlayer && state.rng.chance(0.35)) kart.boostT = state.rng.range(0.5, 1.0);
      }
    }
    updatePositions(state);
    return;
  }

  state.time += dt;
  for (const box of state.itemBoxes) box.taken = Math.max(0, box.taken - dt);

  if (playerControls.item) useItem(state, state.karts[0]);
  for (const kart of state.karts) {
    let ctrl;
    if (kart.isPlayer && state.phase !== 'finished') {
      ctrl = playerControls;
    } else {
      ctrl = aiControls(state, kart);
      if (!kart.isPlayer && kart.item && state.time >= kart.itemUseAt) useItem(state, kart);
    }
    stepKart(state, kart, ctrl, dt);
  }
  stepCollisions(state);
  stepCrackers(state, dt);
  updatePositions(state);
}

/** Results rows for the finish screen, with projected times for unfinished rivals. */
export function resultsTable(state) {
  return updatePositions(state).map((kart) => {
    let time = kart.finishTime;
    if (!kart.finished) {
      const remaining = Math.max(0, TOTAL_LAPS * state.track.length - kart.progress);
      time = state.time + remaining / (MAX_SPEED * 0.82);
    }
    return { kart, position: kart.position, time, projected: !kart.finished };
  });
}
