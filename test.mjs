// Self-test for Lantern GP's pure logic (track + race simulation). Run: node test.mjs
// Exercises lap counting, item grants and use, AI progress, drift boost and finishing.
import assert from 'node:assert/strict';
import { createRandom } from './game/src/random.js';
import {
  aiControls, createRace, drawItem, grantItem, resultsTable, stepRace, useItem,
} from './game/src/race.js';
import { buildTrack, nearestSampleGlobal, pointAtS, shortcutDistance } from './game/src/track.js';

const track = buildTrack();
let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

check('track is a closed loop of sane length with a grid behind the line', () => {
  assert.ok(track.length > 4500 && track.length < 7000, `length ${track.length}`);
  assert.equal(track.grid.length, 8);
  assert.equal(track.itemRows.length, 15);
  assert.ok(track.boostPads.length >= 4);
  const start = pointAtS(track, track.startS, 0);
  assert.ok(Math.hypot(track.grid[0].x - start.x, track.grid[0].y - start.y) < 120);
});

check('shortcut alley connects two circuit points and is shorter than the kink', () => {
  const sc = track.shortcut;
  const alleyLen = Math.hypot(sc.b.x - sc.a.x, sc.b.y - sc.a.y);
  const arcLen = sc.toS - sc.fromS;
  assert.ok(alleyLen < arcLen, `alley ${alleyLen} vs arc ${arcLen}`);
  assert.ok(shortcutDistance(track, (sc.a.x + sc.b.x) / 2, (sc.a.y + sc.b.y) / 2).dist < 4);
  assert.ok(nearestSampleGlobal(track, sc.a.x, sc.a.y).dist < track.width);
});

check('item draw favours comeback items for trailing racers', () => {
  const rng = createRandom(7);
  const counts = { leader: {}, trailer: {} };
  for (let i = 0; i < 4000; i += 1) {
    const a = drawItem(rng, 1);
    const b = drawItem(rng, 8);
    counts.leader[a] = (counts.leader[a] || 0) + 1;
    counts.trailer[b] = (counts.trailer[b] || 0) + 1;
  }
  assert.equal(counts.leader.koi || 0, 0);
  assert.equal(counts.leader.syrup || 0, 0);
  assert.ok((counts.trailer.koi || 0) > 200);
  assert.ok((counts.leader.shield || 0) > (counts.trailer.shield || 0));
});

function racingState(seed = 42) {
  const state = createRace(track, createRandom(seed));
  // Run the countdown out with no throttle.
  for (let i = 0; i < 60 * 4 && state.phase === 'countdown'; i += 1) {
    stepRace(state, { up: false, down: false, left: false, right: false, drift: false, item: false }, 1 / 60);
  }
  assert.equal(state.phase, 'racing');
  state.events = [];
  return state;
}

check('countdown reaches GO and a timed throttle press earns the perfect start', () => {
  const state = createRace(track, createRandom(3));
  for (let i = 0; i < 60 * 4 && state.phase === 'countdown'; i += 1) {
    // Press up only in the final beat before GO.
    const up = state.countdown < 0.95;
    stepRace(state, { up, down: false, left: false, right: false, drift: false, item: false }, 1 / 60);
  }
  assert.equal(state.phase, 'racing');
  assert.ok(state.karts[0].boostT > 0, 'perfect-start boost applied');
});

check('items: rocket boosts, shield blocks syrup, cracker spins a rival', () => {
  const state = racingState();
  const [player, rival] = state.karts;
  grantItem(state, player, 'rocket');
  assert.ok(useItem(state, player));
  assert.ok(player.boostT > 1);
  assert.equal(player.item, null);

  rival.progress = player.progress + 200;
  grantItem(state, rival, 'shield');
  useItem(state, rival);
  assert.ok(rival.shieldT > 0);
  grantItem(state, player, 'syrup');
  useItem(state, player);
  assert.equal(rival.shieldT, 0, 'shield consumed by syrup');
  assert.equal(rival.slowT, 0, 'rival not slowed through shield');

  grantItem(state, player, 'cracker');
  useItem(state, player);
  assert.equal(state.crackers.length, 1);
  const cracker = state.crackers[0];
  cracker.age = 3;
  rival.x = cracker.x;
  rival.y = cracker.y;
  stepRace(state, { up: false, down: false, left: false, right: false, drift: false, item: false }, 1 / 60);
  assert.ok(rival.spinT > 0, 'rival spun out on the firecracker');
});

check('gift boxes grant items when driven over', () => {
  const state = racingState();
  const player = state.karts[0];
  const box = state.itemBoxes[0];
  player.x = box.x;
  player.y = box.y;
  player.item = null;
  stepRace(state, { up: false, down: false, left: false, right: false, drift: false, item: false }, 1 / 60);
  assert.ok(player.item, `granted ${player.item}`);
  assert.ok(box.taken > 0, 'box on respawn timer');
});

check('AI rivals make progress and the player can finish three laps', () => {
  const state = racingState(99);
  let steps = 0;
  while (state.phase !== 'finished' && steps < 60 * 150) {
    const ctrl = { ...aiControls(state, state.karts[0]), item: Boolean(state.karts[0].item) && steps % 100 === 0 };
    stepRace(state, ctrl, 1 / 60);
    state.events = [];
    steps += 1;
  }
  assert.equal(state.phase, 'finished', `finished after ${state.time.toFixed(1)}s`);
  const player = state.karts[0];
  assert.ok(player.finished && player.lap > 3);
  assert.ok(player.bestLap > 8 && player.bestLap < 30, `best lap ${player.bestLap}`);
  for (const kart of state.karts) {
    assert.ok(kart.lap >= 3, `${kart.name} reached lap ${kart.lap}`);
    assert.ok(kart.progress > track.length * 2.4, `${kart.name} progress ${Math.round(kart.progress)}`);
  }
  const table = resultsTable(state);
  assert.equal(table.length, 8);
  assert.equal(table[0].position, 1);
  assert.ok(table.every((row) => Number.isFinite(row.time) && row.time > 0));
});

check('same seed reproduces the same race (determinism)', () => {
  const run = () => {
    const state = racingState(1234);
    for (let i = 0; i < 60 * 20; i += 1) {
      stepRace(state, { ...aiControls(state, state.karts[0]), item: false }, 1 / 60);
      state.events = [];
    }
    return state.karts.map((k) => `${k.x.toFixed(3)},${k.y.toFixed(3)},${k.lap}`).join('|');
  };
  assert.equal(run(), run());
});

console.log(`\nAll ${passed} Lantern GP self-tests passed.`);
