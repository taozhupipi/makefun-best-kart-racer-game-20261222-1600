// Boot and the one loop: fixed-step simulation, screen flow (title -> countdown -> race
// -> results, with pause and help overlays), sound cues from race events, best-time saving.
// ?seed=N fixes the race; ?shot=start|play|items|end stages a screenshot scene instead.
import { BEST_KEY, STEP } from './config.js';
import { createAudio } from './audio.js';
import {
  ACTION_CONFIRM, ACTION_HELP, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput,
} from './input.js';
import { createRace, resultsTable, stepRace } from './race.js';
import { createRandom } from './random.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { buildTrack } from './track.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = buildTrack();
const renderer = createRenderer(canvas, track);
const audio = createAudio();

function readBest() {
  try {
    const value = Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '');
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function announce(message) {
  status.textContent = message;
}

/** Turn race events into sound cues; the renderer turns the same events into particles. */
function playEventSounds(events, state) {
  for (const ev of events) {
    const mine = ev.kart === 0;
    if (ev.type === 'count') audio.countBeep();
    else if (ev.type === 'go') audio.goBeep();
    else if (ev.type === 'pickup' && mine) audio.pickup();
    else if ((ev.type === 'boost' || ev.type === 'driftBoost' || ev.type === 'perfectStart' || ev.type === 'koi') && mine) audio.boost();
    else if (ev.type === 'pad' && mine) audio.pad();
    else if (ev.type === 'shield' && mine) audio.shield();
    else if (ev.type === 'drop' && mine) audio.drop();
    else if (ev.type === 'spin' && mine) audio.spin();
    else if (ev.type === 'syrup' && mine) audio.syrup();
    else if (ev.type === 'blocked' && mine) audio.blocked();
    else if (ev.type === 'bump') audio.bump();
    else if (ev.type === 'scrape' && mine) audio.scrape();
    else if (ev.type === 'lap') audio.lap();
    else if (ev.type === 'finish' && mine) audio.finish(state.karts[0].position === 1);
  }
}

function runShot(name) {
  const state = createRace(track, createRandom(seed));
  const scene = stageShot(name, state, renderer);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, STEP, {
      snapCamera: painted === 0,
      results: scene.results,
      best: 0,
      muted: false,
      help: false,
      mouseHeld: new Set(),
    });
    painted += 1;
    if (painted < 12) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = 'title';
  let help = false;
  let best = readBest();
  let raceNumber = 0;
  let state = createRace(track, createRandom(seed));
  let accumulator = 0;
  let last = performance.now();
  let finishedAnnounced = false;

  function startRace() {
    raceNumber += 1;
    state = createRace(track, createRandom(seed + raceNumber * 7919));
    accumulator = 0;
    finishedAnnounced = false;
    screen = 'race';
    help = false;
    audio.unlock();
    announce('Lantern GP. Countdown started. Three laps, eight racers.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (!actions) return;
    audio.unlock();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (actions & ACTION_HELP) help = !help;
    if (help && (actions & (ACTION_CONFIRM | ACTION_PAUSE))) help = false;
    else if (screen === 'title' && (actions & ACTION_CONFIRM)) startRace();
    else if (screen === 'race' && (actions & ACTION_PAUSE)) {
      screen = 'paused';
      announce('Paused.');
    } else if (screen === 'paused' && (actions & (ACTION_PAUSE | ACTION_CONFIRM))) {
      screen = 'race';
      announce('Racing.');
    } else if ((screen === 'finished' || screen === 'race' || screen === 'paused')
      && (actions & ACTION_RESTART)) {
      startRace();
    } else if (screen === 'finished' && (actions & ACTION_CONFIRM)) {
      startRace();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    input.takeClick();

    if (screen === 'race' && !help) {
      accumulator += frameDt;
      let steps = 0;
      while (accumulator >= STEP && steps < 12) {
        const controls = input.controls();
        stepRace(state, controls, STEP);
        accumulator -= STEP;
        steps += 1;
        if (state.events.length) {
          renderer.consumeEvents(state.events, state);
          playEventSounds(state.events, state);
          state.events = [];
        }
        if (state.phase === 'finished' && screen === 'race') {
          screen = 'finished';
          const player = state.karts[0];
          if (!finishedAnnounced) {
            finishedAnnounced = true;
            if (!best || player.finishTime < best) {
              best = player.finishTime;
              saveBest(best);
            }
            announce(`Finished ${player.position} of 8 in ${player.finishTime.toFixed(1)} seconds.`);
          }
          break;
        }
      }
      if (steps === 12) accumulator = 0;
    } else if (screen === 'finished' && !help) {
      // Rivals keep cruising past the line behind the results panel.
      accumulator += frameDt;
      let steps = 0;
      while (accumulator >= STEP && steps < 12) {
        stepRace(state, { up: false, down: false, left: false, right: false, drift: false, item: false }, STEP);
        accumulator -= STEP;
        steps += 1;
        if (state.events.length) {
          renderer.consumeEvents(state.events, state);
          state.events = [];
        }
      }
      if (steps === 12) accumulator = 0;
    } else {
      accumulator = 0;
      input.controls();
    }

    const player = state.karts[0];
    const speedRatio = Math.min(1, Math.hypot(player.vx, player.vy) / 600);
    audio.update(frameDt, speedRatio, screen === 'race' && state.phase === 'racing');
    renderer.draw(state, screen, frameDt, {
      best,
      muted: audio.muted,
      help,
      mouseHeld: input.mouseHeld,
      results: screen === 'finished' ? resultsTable(state) : undefined,
      snapCamera: screen === 'race' && state.phase === 'countdown' && state.countdown > 3.4,
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'race') screen = 'paused';
  });
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });

  announce('Lantern GP, Night Market Kart. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
