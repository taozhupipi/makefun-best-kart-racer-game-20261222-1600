// Lantern GP — Night Market Kart: shared constants, the racer roster and the item catalogue.
// Everything here is original: names, colours and items were invented for this game.

export const STEP = 1 / 60;
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 8;
export const COUNTDOWN_SECONDS = 3.6;

/** The eight racers. Index 0 is always the human player ("You"). */
export const RACERS = [
  { name: 'You',      body: '#ffcf3f', trim: '#e33e5a', helmet: '#fff3d6', skill: 1.0 },
  { name: 'Momo',     body: '#ff6b9d', trim: '#7a1f4d', helmet: '#ffe3ee', skill: 0.985 },
  { name: 'Bao',      body: '#37c8a3', trim: '#0d5c4a', helmet: '#e2fff5', skill: 0.995 },
  { name: 'Pip',      body: '#4da3ff', trim: '#173f7a', helmet: '#e3f0ff', skill: 0.97 },
  { name: 'Suki',     body: '#b07dff', trim: '#46207a', helmet: '#f0e6ff', skill: 1.0 },
  { name: 'Taro',     body: '#ff8a3d', trim: '#7a3a10', helmet: '#ffe9d6', skill: 0.98 },
  { name: 'Nori',     body: '#59d95e', trim: '#1d5c22', helmet: '#eaffea', skill: 0.965 },
  { name: 'Zaza',     body: '#ff5252', trim: '#6e1414', helmet: '#ffe1e1', skill: 0.99 },
];

/**
 * Items granted by the glowing gift boxes. `weightByBand` is indexed by race band:
 * 0 = leading (1st-2nd), 1 = midfield (3rd-5th), 2 = trailing (6th-8th), so trailing
 * racers draw stronger comeback items and leaders mostly draw defence.
 */
export const ITEMS = {
  rocket:   { id: 'rocket',   name: 'Rocket Lantern', icon: 'rocket', blurb: 'Boost!',            weightByBand: [2, 4, 4] },
  shield:   { id: 'shield',   name: 'Bubble Shield',  icon: 'bubble', blurb: 'Blocks one hit',    weightByBand: [5, 3, 1] },
  cracker:  { id: 'cracker',  name: 'Firecracker',    icon: 'cracker', blurb: 'Drop behind you',   weightByBand: [4, 3, 2] },
  syrup:    { id: 'syrup',    name: 'Sticky Syrup',   icon: 'syrup', blurb: 'Slows kart ahead',  weightByBand: [0, 3, 4] },
  koi:      { id: 'koi',      name: 'Golden Koi',     icon: 'koi', blurb: 'Fast + untouchable', weightByBand: [0, 1, 3] },
  triple:   { id: 'triple',   name: 'Triple Rockets', icon: 'triple', blurb: 'Three boosts',      weightByBand: [0, 2, 4] },
};

export const BEST_KEY = 'lantern-gp-best-time';

/** Format seconds as m:ss.t for HUD timers and results. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

/** 1 -> "1st", 2 -> "2nd", ... for position readouts. */
export function ordinal(n) {
  const suffix = n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th';
  return `${n}${suffix}`;
}
