// Deterministic screenshot scenes behind ?shot=start|play|items|end. Each one arranges a
// real race state (grid, mid-race pack, shortcut item chaos, finish) and lets the normal
// renderer paint it, so the screenshots are honest renders of the game's own code.
import { grantItem, resultsTable, updatePositions } from './race.js';
import { nearestSample, pointAtS } from './track.js';

/** Place a kart at an arc-length offset from the start line, at racing speed. */
function placeKart(state, kart, offsetFromStart, lateral, lap, speed) {
  const track = state.track;
  const p = pointAtS(track, track.startS + offsetFromStart, lateral);
  kart.x = p.x;
  kart.y = p.y;
  kart.angle = Math.atan2(p.ty, p.tx);
  kart.vx = p.tx * speed;
  kart.vy = p.ty * speed;
  kart.forwardSpeed = speed;
  const near = nearestSample(track, kart.x, kart.y, p.index);
  kart.sampleIndex = near.index;
  kart.relS = ((track.samples[near.index].s - track.startS) % track.length + track.length) % track.length;
  kart.prevRelS = kart.relS;
  kart.lap = lap;
  kart.sectors = [kart.relS > track.length * 0.3, kart.relS > track.length * 0.55, kart.relS > track.length * 0.8];
  kart.progress = (lap - 1) * track.length + kart.relS;
  kart.lapStart = 0;
  return kart;
}

function stageStart(state, renderer) {
  state.phase = 'countdown';
  state.countdown = 3.35;
  state.time = 0;
  const start = pointAtS(state.track, state.track.startS, 0);
  state.cameraOverride = { x: start.x + 66, y: start.y - 30, viewW: 1340 };
  updatePositions(state);
  renderer.burst(start.x, start.y - 90, ['#ffe66d', '#ff9ec4', '#7df9e8'], 36, 240, 5, 1.1, 120);
  return { screen: 'race' };
}

function stagePlay(state, renderer) {
  const len = state.track.length;
  state.phase = 'racing';
  state.time = 34.6;
  const base = len * 0.272;
  // A tight pack on the canal-side sweep, gift boxes just ahead, player third and boosting.
  const layout = [
    [0, -6], [122, 30], [60, -38], [-72, 34], [-148, -30], [-232, 26], [-324, -24], [-420, 30],
  ];
  state.karts.forEach((kart, i) => {
    const [off, lat] = layout[i];
    placeKart(state, kart, base + off, lat, 2, 392 - Math.abs(off) * 0.05);
    kart.bestLap = 17.4 + i * 0.22;
  });
  const player = state.karts[0];
  player.bestLap = 17.8;
  player.boostT = 1.25;
  player.drifting = true;
  player.driftDir = -1;
  player.driftCharge = 0.92;
  player.steerVis = -0.85;
  player.angle -= 0.34;
  grantItem(state, player, 'rocket');
  state.karts[1].shieldT = 6;
  grantItem(state, state.karts[3], 'cracker');
  state.crackers.push({
    x: player.x + 128, y: player.y + 118, owner: 3, age: 1.4,
  });
  state.banner = 'LAP 2 / 3';
  state.bannerUntil = state.time + 2;
  const focus = pointAtS(state.track, state.track.startS + base, 0);
  state.cameraOverride = { x: focus.x - 150, y: focus.y - 30, viewW: 1240 };
  updatePositions(state);
  renderer.burst(player.x - 30, player.y + 26, ['#7df9e8', '#ffffff', '#ffb703'], 42, 210, 5.5, 0.8);
  return { screen: 'race' };
}

function stageItems(state, renderer) {
  const len = state.track.length;
  state.phase = 'racing';
  state.time = 47.9;
  // Final lap in the shortcut alley: player shielded, a rival spinning on a firecracker.
  const others = [
    null,
    [len * 0.845, -20], [len * 0.815, 36], [len * 0.798, -34],
    [len * 0.778, 28], [len * 0.758, -26], [len * 0.748, 38], [len * 0.71, -30],
  ];
  state.karts.forEach((kart, i) => {
    if (others[i]) placeKart(state, kart, others[i][0], others[i][1], 3, 368);
    kart.bestLap = 16.9 + i * 0.2;
  });
  const player = state.karts[0];
  player.x = 472;
  player.y = 742;
  player.angle = Math.PI / 2 - 0.06;
  player.vx = 18;
  player.vy = 318;
  player.forwardSpeed = 318;
  player.lap = 3;
  player.sectors = [true, true, false];
  player.progress = 2 * len + len * 0.832;
  player.shieldT = 7;
  player.onCobble = true;
  player.steerVis = 0.3;
  grantItem(state, player, 'triple');
  const spinner = state.karts[2];
  spinner.x = 496;
  spinner.y = 928;
  spinner.angle = 2.4;
  spinner.vx = 30;
  spinner.vy = 60;
  spinner.spinT = 0.9;
  spinner.progress = 2 * len + len * 0.824;
  state.crackers.push({ x: 512, y: 892, owner: 0, age: 2.6 });
  state.banner = 'FINAL LAP!';
  state.bannerUntil = state.time + 2;
  state.cameraOverride = { x: 600, y: 758, viewW: 1180 };
  updatePositions(state);
  renderer.burst(512, 892, ['#ffe66d', '#ff8a3d', '#ff5252'], 46, 310, 6, 0.9);
  renderer.burst(player.x, player.y, ['#9fe8ff', '#ffffff'], 22, 170, 5, 0.7);
  return { screen: 'race' };
}

function stageEnd(state, renderer) {
  state.phase = 'finished';
  state.time = 52.4;
  const layout = [
    [432, -18], [262, 34], [112, -40], [-432, 30], [-562, -28], [-692, 26], [-822, -22], [-952, 30],
  ];
  state.karts.forEach((kart, i) => {
    const [off, lat] = layout[i];
    placeKart(state, kart, off, lat, 3, 402 - i * 9);
    kart.bestLap = 16.8 + i * 0.24;
  });
  const player = state.karts[0];
  player.lap = 4;
  player.finished = true;
  player.finishTime = 52.4;
  player.bestLap = 16.9;
  player.boostT = 0.9;
  player.progress = 3 * state.track.length + 700;
  state.karts[1].shieldT = 5;
  state.karts[1].lap = 4;
  state.karts[1].finished = true;
  state.karts[1].finishTime = 52.9;
  state.karts[2].lap = 4;
  state.karts[2].finished = true;
  state.karts[2].finishTime = 53.4;
  const start = pointAtS(state.track, state.track.startS, 0);
  state.cameraOverride = { x: start.x + 215, y: start.y - 34, viewW: 1360 };
  updatePositions(state);
  renderer.burst(player.x, player.y - 30, ['#ffcf3f', '#ff6b9d', '#37c8a3', '#4da3ff', '#b07dff'], 150, 460, 7, 1.9, 240);
  renderer.burst(start.x + 60, start.y - 260, ['#ffe66d', '#ff9ec4', '#7df9e8'], 70, 330, 5.5, 1.4, 150);
  return { screen: 'finished', results: resultsTable(state) };
}

/** Arrange `state` into the named screenshot scene; returns what the renderer should show. */
export function stageShot(name, state, renderer) {
  if (name === 'play') return stagePlay(state, renderer);
  if (name === 'items') return stageItems(state, renderer);
  if (name === 'end') return stageEnd(state, renderer);
  return stageStart(state, renderer);
}
