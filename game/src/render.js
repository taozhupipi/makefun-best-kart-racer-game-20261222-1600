// Renderer: paints the night-market circuit once to an offscreen canvas (stalls, canal,
// lantern strings, kerbs), then each frame draws karts, particles and the HUD over it.
// Screens: title, race (countdown/racing), paused and the results podium.
import { ITEMS, TOTAL_LAPS, formatTime, ordinal } from './config.js';
import { holdButtons } from './input.js';
import { createRandom } from './random.js';
import { WORLD, pointAtS } from './track.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';
const LANTERN_COLOURS = ['#ffcf3f', '#ff6b9d', '#37c8a3', '#ff8a3d', '#b07dff', '#4da3ff'];

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.save();
  ctx.fillStyle = `rgba(16, 10, 38, ${alpha})`;
  roundedRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 207, 63, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, colour = '#fff7e0', align = 'center', weight = 800) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
  ctx.restore();
}

/** Small vector icons for the six items, drawn in the HUD slot and pickup floaters. */
export function drawItemIcon(ctx, id, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 40;
  ctx.scale(s, s);
  if (id === 'rocket') {
    ctx.fillStyle = '#e33e5a';
    ctx.beginPath(); ctx.ellipse(0, -2, 10, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffcf3f';
    ctx.fillRect(-10, 2, 20, 4);
    ctx.beginPath(); ctx.moveTo(-6, 12); ctx.lineTo(0, 24); ctx.lineTo(6, 12); ctx.closePath();
    ctx.fillStyle = '#ff8a3d'; ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(0, -6, 4, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'shield') {
    const g = ctx.createRadialGradient(-6, -8, 2, 0, 0, 20);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.45, 'rgba(120,220,255,0.55)');
    g.addColorStop(1, 'rgba(60,140,255,0.35)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(200,240,255,0.9)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(-7, -9, 5, 3, -0.7, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'cracker') {
    ctx.rotate(0.5);
    ctx.fillStyle = '#d92b2b';
    roundedRect(ctx, -8, -14, 16, 28, 4); ctx.fill();
    ctx.fillStyle = '#ffcf3f'; ctx.fillRect(-8, -4, 16, 5); ctx.fillRect(-8, 6, 16, 4);
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.quadraticCurveTo(6, -22, 12, -20); ctx.stroke();
    ctx.fillStyle = '#ffe66d';
    for (const [sx, sy] of [[14, -22], [10, -26], [17, -17]]) {
      ctx.beginPath(); ctx.arc(sx, sy, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (id === 'syrup') {
    ctx.fillStyle = '#b06a28';
    ctx.beginPath(); ctx.ellipse(0, 6, 15, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a4f1a'; ctx.fillRect(-10, -12, 20, 7);
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.ellipse(0, -6, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(7, 2, 3.4, 7, 0, 0, Math.PI * 2); ctx.fill();
    text(ctx, 'S', 0, 9, 15, '#fff3d6');
  } else if (id === 'koi') {
    ctx.rotate(-0.5);
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.ellipse(0, 0, 18, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-15, 0); ctx.lineTo(-26, -9); ctx.lineTo(-24, 0); ctx.lineTo(-26, 9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff8a3d';
    ctx.beginPath(); ctx.ellipse(2, -3, 7, 4, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2405';
    ctx.beginPath(); ctx.arc(11, -2, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'triple') {
    for (const dx of [-13, 0, 13]) {
      ctx.save(); ctx.translate(dx, dx === 0 ? -4 : 3); ctx.scale(0.72, 0.72);
      ctx.fillStyle = dx === 0 ? '#b07dff' : '#e33e5a';
      ctx.beginPath(); ctx.ellipse(0, -2, 10, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffcf3f'; ctx.fillRect(-10, 2, 20, 4);
      ctx.beginPath(); ctx.moveTo(-6, 12); ctx.lineTo(0, 24); ctx.lineTo(6, 12); ctx.closePath();
      ctx.fillStyle = '#ff8a3d'; ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Trace the circuit centreline (or an offset copy) as a canvas path. */
function trackPath(ctx, track, lateral = 0) {
  ctx.beginPath();
  for (let i = 0; i <= track.count; i += 1) {
    const p = track.samples[i % track.count];
    const x = p.x + p.nx * lateral;
    const y = p.y + p.ny * lateral;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawStall(ctx, stall) {
  ctx.save();
  ctx.translate(stall.x, stall.y);
  ctx.rotate(stall.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundedRect(ctx, -stall.w / 2 + 5, -stall.d / 2 + 8, stall.w, stall.d, 6); ctx.fill();
  ctx.fillStyle = '#5a3d24';
  roundedRect(ctx, -stall.w / 2, -stall.d / 2, stall.w, stall.d, 6); ctx.fill();
  // Striped awning.
  const stripes = 6;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 ? '#fff3d6' : stall.hue;
    const x = -stall.w / 2 + (stall.w / stripes) * i;
    ctx.fillRect(x, -stall.d / 2 - 4, stall.w / stripes, stall.d * 0.62);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(-stall.w / 2, stall.d * 0.12, stall.w, 5);
  // Goods on the counter: little coloured jars and fruit.
  const rng = createRandom(Math.floor(stall.x * 7 + stall.y * 13));
  for (let i = 0; i < 9; i += 1) {
    ctx.fillStyle = LANTERN_COLOURS[rng.int(0, LANTERN_COLOURS.length - 1)];
    ctx.beginPath();
    ctx.arc(rng.range(-stall.w / 2 + 9, stall.w / 2 - 9), rng.range(stall.d * 0.18, stall.d / 2 - 7), rng.range(3, 5.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHouse(ctx, house) {
  ctx.save();
  ctx.translate(house.x, house.y);
  ctx.rotate(house.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  roundedRect(ctx, -house.w / 2 + 7, -house.d / 2 + 10, house.w, house.d, 8); ctx.fill();
  ctx.fillStyle = house.tone > 0.5 ? '#4a2c4f' : '#3d2b57';
  roundedRect(ctx, -house.w / 2, -house.d / 2, house.w, house.d, 8); ctx.fill();
  ctx.fillStyle = house.tone > 0.5 ? '#6e3a5e' : '#54386e';
  roundedRect(ctx, -house.w / 2 + 8, -house.d / 2 + 8, house.w - 16, house.d - 16, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(255,207,63,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-house.w / 2 + 10, 0); ctx.lineTo(house.w / 2 - 10, 0); ctx.stroke();
  const rng = createRandom(Math.floor(house.x * 3 + house.y * 11));
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = rng.chance(0.8) ? '#ffd97a' : '#2a1f45';
    ctx.fillRect(rng.range(-house.w / 2 + 12, house.w / 2 - 20), rng.range(-house.d / 2 + 10, house.d / 2 - 18), 9, 7);
  }
  ctx.restore();
}

function drawPagoda(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(8, 34, 74, 22, 0, 0, Math.PI * 2); ctx.fill();
  const tiers = [
    { w: 118, y: 26, roof: '#c22e4a' }, { w: 92, y: -4, roof: '#d93a56' }, { w: 64, y: -32, roof: '#e84a68' },
  ];
  for (const tier of tiers) {
    ctx.fillStyle = '#7a4a2b';
    ctx.fillRect(-tier.w * 0.32, tier.y - 16, tier.w * 0.64, 22);
    ctx.fillStyle = '#ffd97a';
    for (let i = -1; i <= 1; i += 1) ctx.fillRect(i * tier.w * 0.2 - 5, tier.y - 12, 10, 13);
    ctx.fillStyle = tier.roof;
    ctx.beginPath();
    ctx.moveTo(-tier.w / 2, tier.y + 4);
    ctx.quadraticCurveTo(0, tier.y - 26, tier.w / 2, tier.y + 4);
    ctx.quadraticCurveTo(0, tier.y - 8, -tier.w / 2, tier.y + 4);
    ctx.fill();
    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath(); ctx.arc(-tier.w / 2, tier.y + 2, 4, 0, Math.PI * 2); ctx.arc(tier.w / 2, tier.y + 2, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#ffcf3f'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, -58); ctx.lineTo(0, -78); ctx.stroke();
  const glow = ctx.createRadialGradient(0, -84, 2, 0, -84, 30);
  glow.addColorStop(0, 'rgba(255,230,150,0.95)');
  glow.addColorStop(1, 'rgba(255,180,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, -84, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe66d';
  ctx.beginPath(); ctx.arc(0, -84, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Paint the whole static circuit once; the frame loop just blits the visible part. */
function paintWorld(track) {
  const w = WORLD.maxX - WORLD.minX;
  const h = WORLD.maxY - WORLD.minY;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.translate(-WORLD.minX, -WORLD.minY);
  const rng = createRandom(20261223);

  // Festival plaza ground.
  const ground = ctx.createLinearGradient(0, WORLD.minY, 0, WORLD.maxY);
  ground.addColorStop(0, '#1d1440');
  ground.addColorStop(0.55, '#241547');
  ground.addColorStop(1, '#2b1745');
  ctx.fillStyle = ground;
  ctx.fillRect(WORLD.minX, WORLD.minY, w, h);
  ctx.strokeStyle = 'rgba(150,130,255,0.07)';
  ctx.lineWidth = 2;
  for (let x = WORLD.minX; x < WORLD.maxX; x += 92) {
    ctx.beginPath(); ctx.moveTo(x, WORLD.minY); ctx.lineTo(x, WORLD.maxY); ctx.stroke();
  }
  for (let y = WORLD.minY; y < WORLD.maxY; y += 92) {
    ctx.beginPath(); ctx.moveTo(WORLD.minX, y); ctx.lineTo(WORLD.maxX, y); ctx.stroke();
  }
  // Coloured festival carpets scattered on the plaza.
  for (let i = 0; i < 26; i += 1) {
    ctx.fillStyle = LANTERN_COLOURS[i % LANTERN_COLOURS.length] + '22';
    ctx.beginPath();
    ctx.ellipse(rng.range(WORLD.minX + 80, WORLD.maxX - 80), rng.range(WORLD.minY + 80, WORLD.maxY - 80),
      rng.range(70, 170), rng.range(40, 90), rng.range(0, 3), 0, Math.PI * 2);
    ctx.fill();
  }

  const { pond, stalls, trees, houses } = track.decor;

  // Canal pond in the infield, with island, pagoda, lily pads and lantern boats.
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= 64; i += 1) {
    const a = (i / 64) * Math.PI * 2;
    const wobble = 1 + Math.sin(a * 3 + 1.2) * 0.045 + Math.cos(a * 5) * 0.03;
    const x = pond.x + Math.cos(a) * pond.rx * wobble;
    const y = pond.y + Math.sin(a) * pond.ry * wobble;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const water = ctx.createRadialGradient(pond.x, pond.y, 60, pond.x, pond.y, pond.rx);
  water.addColorStop(0, '#155e75');
  water.addColorStop(0.7, '#0e4a66');
  water.addColorStop(1, '#093a56');
  ctx.fillStyle = water;
  ctx.fill();
  ctx.strokeStyle = '#8a6a45';
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.clip();
  for (let i = 0; i < 46; i += 1) {
    ctx.strokeStyle = `rgba(140,230,255,${rng.range(0.08, 0.26)})`;
    ctx.lineWidth = 2.4;
    const x = pond.x + rng.range(-pond.rx + 40, pond.rx - 40);
    const y = pond.y + rng.range(-pond.ry + 30, pond.ry - 30);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rng.range(18, 52), y); ctx.stroke();
  }
  for (let i = 0; i < 22; i += 1) {
    const x = pond.x + rng.range(-pond.rx + 50, pond.rx - 50);
    const y = pond.y + rng.range(-pond.ry + 40, pond.ry - 40);
    ctx.fillStyle = '#1e7a4f';
    ctx.beginPath(); ctx.arc(x, y, rng.range(9, 17), 0.4, Math.PI * 1.85); ctx.lineTo(x, y); ctx.fill();
    if (rng.chance(0.4)) {
      ctx.fillStyle = '#ff9ec4';
      ctx.beginPath(); ctx.arc(x + 5, y - 4, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Lantern boats.
  for (const [bx, by, ang] of [[pond.x - 300, pond.y + 96, 0.4], [pond.x + 292, pond.y - 88, -0.5], [pond.x + 240, pond.y + 118, 0.2]]) {
    ctx.save(); ctx.translate(bx, by); ctx.rotate(ang);
    ctx.fillStyle = '#6e4525';
    ctx.beginPath(); ctx.ellipse(0, 0, 42, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5a30';
    ctx.beginPath(); ctx.ellipse(0, -2, 34, 10, 0, 0, Math.PI * 2); ctx.fill();
    const glow = ctx.createRadialGradient(0, -8, 2, 0, -8, 34);
    glow.addColorStop(0, 'rgba(255,214,110,0.9)');
    glow.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, -8, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath(); ctx.ellipse(0, -8, 8, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // Island + pagoda + arched bridge to the east shore.
  ctx.fillStyle = '#1d5c46';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y + 16, 168, 92, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#257354';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y + 8, 152, 80, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.strokeStyle = '#8a5a30';
  ctx.lineWidth = 30;
  ctx.beginPath();
  ctx.moveTo(pond.x + 128, pond.y + 34);
  ctx.quadraticCurveTo(pond.x + 300, pond.y - 26, pond.x + pond.rx + 26, pond.y + 6);
  ctx.stroke();
  ctx.strokeStyle = '#a8743f';
  ctx.lineWidth = 22;
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.moveTo(pond.x + 128, pond.y + 34);
  ctx.quadraticCurveTo(pond.x + 300, pond.y - 26, pond.x + pond.rx + 26, pond.y + 6);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  drawPagoda(ctx, pond.x, pond.y - 6);

  for (const house of houses) drawHouse(ctx, house);
  for (const tree of trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(tree.x + 5, tree.y + 8, tree.r, tree.r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    const blossom = tree.tone > 0.72;
    for (const [dx, dy, rr] of [[0, 0, 1], [-0.45, 0.25, 0.66], [0.45, 0.2, 0.7], [0, -0.42, 0.62]]) {
      ctx.fillStyle = blossom ? (rr === 1 ? '#c45a8a' : '#d973a3') : (rr === 1 ? '#14532d' : '#1b6b3a');
      ctx.beginPath(); ctx.arc(tree.x + dx * tree.r, tree.y + dy * tree.r, tree.r * rr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ffcf3f';
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.arc(tree.x + rng.range(-tree.r * 0.7, tree.r * 0.7), tree.y + rng.range(-tree.r * 0.5, tree.r * 0.6), 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const stall of stalls) drawStall(ctx, stall);

  // Shortcut alley: cobbles, crates and a hand-painted sign.
  const sc = track.shortcut;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#33254d';
  ctx.lineWidth = sc.width + 30;
  ctx.beginPath(); ctx.moveTo(sc.a.x, sc.a.y); ctx.lineTo(sc.b.x, sc.b.y); ctx.stroke();
  ctx.strokeStyle = '#6e4a63';
  ctx.lineWidth = sc.width;
  ctx.beginPath(); ctx.moveTo(sc.a.x, sc.a.y); ctx.lineTo(sc.b.x, sc.b.y); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sc.a.x, sc.a.y); ctx.lineTo(sc.b.x, sc.b.y);
  ctx.lineWidth = sc.width;
  ctx.clip();
  for (let i = 0; i < 260; i += 1) {
    const t = rng.next();
    const x = sc.a.x + (sc.b.x - sc.a.x) * t + rng.range(-sc.width / 2, sc.width / 2);
    const y = sc.a.y + (sc.b.y - sc.a.y) * t + rng.range(-14, 14);
    ctx.fillStyle = rng.chance(0.5) ? '#86607a' : '#5d3f57';
    ctx.beginPath(); ctx.ellipse(x, y, rng.range(7, 13), rng.range(5, 9), rng.range(0, 3), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = 'rgba(255,207,63,0.8)';
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 14]);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sc.a.x + side * sc.width / 2, sc.a.y);
    ctx.lineTo(sc.b.x + side * sc.width / 2, sc.b.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
  for (let i = 0; i < 9; i += 1) {
    const t = 0.08 + i * 0.105;
    const side = i % 2 ? 1 : -1;
    const x = sc.a.x + (sc.b.x - sc.a.x) * t + side * (sc.width / 2 + 24);
    const y = sc.a.y + (sc.b.y - sc.a.y) * t;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rng.range(-0.4, 0.4));
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(-15, -15, 30, 30);
    ctx.strokeStyle = '#5a3d24'; ctx.lineWidth = 3;
    ctx.strokeRect(-15, -15, 30, 30);
    ctx.beginPath(); ctx.moveTo(-15, -15); ctx.lineTo(15, 15); ctx.moveTo(15, -15); ctx.lineTo(-15, 15); ctx.stroke();
    ctx.restore();
  }

  // The circuit itself: shoulder, kerbs, asphalt, edge lines, centre dashes.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  trackPath(ctx, track);
  ctx.strokeStyle = '#2c2145';
  ctx.lineWidth = track.width + 44;
  ctx.stroke();
  for (const [colour, offset] of [['#e33e5a', 0], ['#fff3d6', 26]]) {
    trackPath(ctx, track);
    ctx.strokeStyle = colour;
    ctx.lineWidth = track.width + 20;
    ctx.setLineDash([26, 26]);
    ctx.lineDashOffset = offset;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  trackPath(ctx, track);
  ctx.strokeStyle = '#3b3358';
  ctx.lineWidth = track.width;
  ctx.stroke();
  // Asphalt speckle, clipped to the ribbon.
  ctx.save();
  trackPath(ctx, track);
  ctx.lineWidth = track.width;
  ctx.clip();
  // (clip uses the path fill region; instead speckle along samples directly)
  ctx.restore();
  for (let i = 0; i < 1500; i += 1) {
    const p = track.samples[rng.int(0, track.count - 1)];
    const lat = rng.range(-track.width / 2 + 8, track.width / 2 - 8);
    ctx.fillStyle = rng.chance(0.5) ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.14)';
    ctx.beginPath();
    ctx.arc(p.x + p.nx * lat, p.y + p.ny * lat, rng.range(1.5, 4), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const side of [-1, 1]) {
    trackPath(ctx, track, side * (track.width / 2 - 5));
    ctx.strokeStyle = side < 0 ? 'rgba(255,207,63,0.85)' : 'rgba(255,247,224,0.8)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  trackPath(ctx, track);
  ctx.strokeStyle = 'rgba(255,247,224,0.4)';
  ctx.lineWidth = 5;
  ctx.setLineDash([30, 42]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Lantern fence posts at the barrier line, both sides.
  for (let i = 0; i < track.count; i += 6) {
    const p = track.samples[i];
    for (const side of [-1, 1]) {
      const x = p.x + p.nx * side * (track.width / 2 + 52);
      const y = p.y + p.ny * side * (track.width / 2 + 52);
      ctx.fillStyle = LANTERN_COLOURS[(i / 6 + (side > 0 ? 3 : 0)) % LANTERN_COLOURS.length];
      ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Lantern poles flanking the track (strings are drawn live, overhead).
  for (const pair of track.decor.lanternPairs) {
    for (const [x, y] of [[pair.ax, pair.ay], [pair.bx, pair.by]]) {
      ctx.fillStyle = '#4a2f1d';
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffcf3f';
      ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Start/finish checker band and painted grid slots.
  const start = pointAtS(track, track.startS, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(Math.atan2(start.ty, start.tx));
  const half = track.width / 2;
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 12; col += 1) {
      ctx.fillStyle = (row + col) % 2 ? '#14101f' : '#fff7e0';
      ctx.fillRect(-13 + row * 13, -half + (col * track.width) / 12, 13, track.width / 12);
    }
  }
  ctx.restore();
  for (const slot of track.grid) {
    ctx.save();
    ctx.translate(slot.x, slot.y);
    ctx.rotate(slot.angle);
    ctx.strokeStyle = 'rgba(255,247,224,0.65)';
    ctx.lineWidth = 3.5;
    roundedRect(ctx, -27, -19, 54, 38, 7);
    ctx.stroke();
    ctx.restore();
  }

  // Boost pads: glowing chevrons on the asphalt (pulse added live).
  for (const pad of track.boostPads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = 'rgba(24,90,110,0.9)';
    roundedRect(ctx, -30, -27, 60, 54, 10); ctx.fill();
    ctx.strokeStyle = '#37e0c8'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#7df9e8';
    for (const dx of [-16, 2]) {
      ctx.beginPath();
      ctx.moveTo(dx, -17); ctx.lineTo(dx + 15, 0); ctx.lineTo(dx, 17); ctx.lineTo(dx + 7, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  // Crowds behind the fence near the start and the north hairpin.
  for (const frac of [0.0, 0.02, 0.46, 0.48, 0.72]) {
    for (let i = 0; i < 42; i += 1) {
      const s = track.startS + (frac + rng.range(-0.012, 0.012)) * track.length;
      const side = rng.chance(0.75) ? 1 : -1;
      const p = pointAtS(track, s, side * (track.width / 2 + rng.range(66, 104)));
      ctx.fillStyle = LANTERN_COLOURS[rng.int(0, LANTERN_COLOURS.length - 1)];
      ctx.beginPath(); ctx.arc(p.x, p.y, 5.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2c79b';
      ctx.beginPath(); ctx.arc(p.x, p.y - 4.6, 3.6, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Hand-painted signs.
  const sign = (x, y, angle, label, colour) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.fillStyle = '#4a2f1d'; ctx.fillRect(-4, 8, 8, 26);
    ctx.fillStyle = colour;
    roundedRect(ctx, -74, -24, 148, 38, 9); ctx.fill();
    ctx.strokeStyle = '#ffcf3f'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, label, 0, -5, 21, '#fff7e0');
    ctx.restore();
  };
  sign(sc.a.x - 118, sc.a.y - 78, -0.12, 'SHORTCUT >', '#7a1f4d');
  const market = pointAtS(track, track.startS + track.length * 0.365, -(track.width / 2 + 92));
  sign(market.x, market.y, 0.1, 'NIGHT MARKET', '#0d5c4a');
  const canal = pointAtS(track, track.startS + track.length * 0.62, track.width / 2 + 92);
  sign(canal.x, canal.y, -0.08, 'CANAL VIEW', '#173f7a');

  // Soft vignette baked into the world edges.
  const vig = ctx.createRadialGradient(
    (WORLD.minX + WORLD.maxX) / 2, (WORLD.minY + WORLD.maxY) / 2, 620,
    (WORLD.minX + WORLD.maxX) / 2, (WORLD.minY + WORLD.maxY) / 2, 1500,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(5,2,18,0.5)');
  ctx.fillStyle = vig;
  ctx.fillRect(WORLD.minX, WORLD.minY, w, h);

  return canvas;
}

/** Draw one kart (top-down): wheels, body, driver, spoiler, boost flames, shield, label. */
function drawKart(ctx, kart, time, isPlayer) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Ground shadow and player marker ring.
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath(); ctx.ellipse(4, 7, 30, 19, kart.angle, 0, Math.PI * 2); ctx.fill();
  if (isPlayer) {
    ctx.strokeStyle = `rgba(255,207,63,${0.65 + Math.sin(time * 6) * 0.3})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(0, 2, 37, 27, kart.angle, 0, Math.PI * 2); ctx.stroke();
  }
  if (kart.koiT > 0) {
    const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 58);
    glow.addColorStop(0, 'rgba(255,200,60,0.55)');
    glow.addColorStop(1, 'rgba(255,160,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 58, 0, Math.PI * 2); ctx.fill();
  }
  ctx.rotate(kart.angle);
  // Boost flames from the exhausts.
  if (kart.boostT > 0) {
    const flick = 0.82 + Math.sin(time * 47 + kart.index * 3) * 0.22;
    for (const side of [-9, 9]) {
      const len = 52 * flick;
      const flame = ctx.createLinearGradient(-24, side, -24 - len, side);
      flame.addColorStop(0, 'rgba(255,255,230,0.95)');
      flame.addColorStop(0.35, 'rgba(255,170,60,0.9)');
      flame.addColorStop(0.7, 'rgba(255,80,60,0.65)');
      flame.addColorStop(1, 'rgba(120,60,255,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-23, side - 6);
      ctx.quadraticCurveTo(-24 - len * 0.6, side, -24 - len, side);
      ctx.quadraticCurveTo(-24 - len * 0.6, side, -23, side + 6);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels (front pair steers).
  ctx.fillStyle = '#17121f';
  for (const [wx, wy, front] of [[16, -17, 1], [16, 17, 1], [-16, -18, 0], [-16, 18, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steerVis * 0.42);
    roundedRect(ctx, -9, -5.5, 18, 11, 4); ctx.fill();
    ctx.fillStyle = '#3d3552';
    roundedRect(ctx, -5, -3, 10, 6, 3); ctx.fill();
    ctx.fillStyle = '#17121f';
    ctx.restore();
  }
  // Body: nose cone, side pods, cockpit.
  ctx.fillStyle = kart.body;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(28, -13, 12, -15);
  ctx.lineTo(-8, -17);
  ctx.quadraticCurveTo(-24, -16, -24, -7);
  ctx.lineTo(-24, 7);
  ctx.quadraticCurveTo(-24, 16, -8, 17);
  ctx.lineTo(12, 15);
  ctx.quadraticCurveTo(28, 13, 30, 0);
  ctx.fill();
  ctx.fillStyle = kart.trim;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(24, -8, 12, -9);
  ctx.lineTo(6, 0);
  ctx.lineTo(12, 9);
  ctx.quadraticCurveTo(24, 8, 30, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(14, -8, 11, 3.4, -0.25, 0, Math.PI * 2); ctx.fill();
  // Spoiler.
  ctx.fillStyle = kart.trim;
  roundedRect(ctx, -31, -19, 8, 38, 3); ctx.fill();
  ctx.fillStyle = '#fff7e0';
  ctx.fillRect(-30, -19, 3, 38);
  // Seat and driver.
  ctx.fillStyle = '#241a38';
  ctx.beginPath(); ctx.ellipse(-6, 0, 13, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.trim;
  ctx.beginPath(); ctx.ellipse(-4, 0, 9.5, 8.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(-3, 0, 8.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.body;
  ctx.beginPath(); ctx.arc(-3, 0, 8.2, -0.65, 0.65); ctx.lineTo(-3, 0); ctx.fill();
  ctx.fillStyle = 'rgba(30,20,50,0.85)';
  ctx.beginPath(); ctx.ellipse(2.5, 0, 3.6, 5.4, 0, 0, Math.PI * 2); ctx.fill();
  // Steering wheel hint.
  ctx.strokeStyle = '#17121f'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(7, 0, 4.6, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  // Shield bubble and spin stars are screen-aligned, not kart-aligned.
  if (kart.shieldT > 0) {
    const pulse = 40 + Math.sin(time * 5 + kart.index) * 2.5;
    const bubble = ctx.createRadialGradient(kart.x - 12, kart.y - 14, 6, kart.x, kart.y, pulse);
    bubble.addColorStop(0, 'rgba(255,255,255,0.28)');
    bubble.addColorStop(0.75, 'rgba(110,210,255,0.13)');
    bubble.addColorStop(1, 'rgba(80,170,255,0.42)');
    ctx.fillStyle = bubble;
    ctx.beginPath(); ctx.arc(kart.x, kart.y, pulse, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(190,235,255,0.85)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(kart.x - 15, kart.y - 19, 9, 4.5, -0.7, 0, Math.PI * 2); ctx.fill();
  }
  if (kart.spinT > 0) {
    ctx.fillStyle = '#ffe66d';
    for (let i = 0; i < 3; i += 1) {
      const a = time * 9 + (i * Math.PI * 2) / 3;
      const sx = kart.x + Math.cos(a) * 24;
      const sy = kart.y - 26 + Math.sin(a) * 7;
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(a);
      ctx.beginPath();
      for (let k = 0; k < 5; k += 1) {
        const ang = (k * Math.PI * 4) / 5 - Math.PI / 2;
        const px = Math.cos(ang) * 7;
        const py = Math.sin(ang) * 7;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  if (kart.slowT > 0) {
    ctx.fillStyle = 'rgba(255,183,3,0.75)';
    ctx.beginPath(); ctx.ellipse(kart.x, kart.y + 14, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Name label for rivals; bouncing arrow for the player.
  if (!isPlayer) {
    ctx.save();
    ctx.font = `700 14px ${FONT}`;
    const w = ctx.measureText(kart.name).width + 16;
    ctx.fillStyle = 'rgba(14,8,34,0.66)';
    roundedRect(ctx, kart.x - w / 2, kart.y - 52, w, 20, 10); ctx.fill();
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(kart.x - w / 2 + 11, kart.y - 42, 4.6, 0, Math.PI * 2); ctx.fill();
    text(ctx, kart.name, kart.x + 5, kart.y - 41.5, 14, '#fff7e0');
    ctx.restore();
  } else {
    const bob = Math.sin(time * 5.2) * 4;
    ctx.fillStyle = '#ffcf3f';
    ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(kart.x - 11, kart.y - 58 + bob);
    ctx.lineTo(kart.x + 11, kart.y - 58 + bob);
    ctx.lineTo(kart.x, kart.y - 42 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

/** Overhead lantern strings between pole pairs near the camera. */
function drawLanternStrings(ctx, track, cam, time) {
  for (const pair of track.decor.lanternPairs) {
    const mx = (pair.ax + pair.bx) / 2;
    const my = (pair.ay + pair.by) / 2;
    if (Math.abs(mx - cam.x) > cam.viewW * 0.72 || Math.abs(my - cam.y) > cam.viewH * 0.72) continue;
    ctx.strokeStyle = 'rgba(20,12,40,0.75)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(pair.ax, pair.ay);
    ctx.quadraticCurveTo(mx, my + 26, pair.bx, pair.by);
    ctx.stroke();
    for (let i = 1; i <= 7; i += 1) {
      const t = i / 8;
      const x = (1 - t) * (1 - t) * pair.ax + 2 * (1 - t) * t * mx + t * t * pair.bx;
      const y = (1 - t) * (1 - t) * pair.ay + 2 * (1 - t) * t * (my + 26) + t * t * pair.by;
      const colour = LANTERN_COLOURS[(i + Math.floor(pair.phase * 3)) % LANTERN_COLOURS.length];
      const flick = 0.86 + Math.sin(time * 3.1 + pair.phase + i * 1.7) * 0.14;
      const glow = ctx.createRadialGradient(x, y + 7, 1, x, y + 7, 17 * flick);
      glow.addColorStop(0, colour + 'cc');
      glow.addColorStop(1, colour + '00');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y + 7, 17 * flick, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = colour;
      ctx.beginPath(); ctx.ellipse(x, y + 7, 5.6, 7.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,247,224,0.9)';
      ctx.fillRect(x - 3, y + 0.5, 6, 2.4);
    }
  }
}

/** The start/finish arch: pillars at the kerbs and a billboard banner over the line. */
function drawStartArch(ctx, track, time) {
  const start = pointAtS(track, track.startS, 0);
  const half = track.width / 2 + 34;
  const ax = start.x + start.nx * half;
  const ay = start.y + start.ny * half;
  const bx = start.x - start.nx * half;
  const by = start.y - start.ny * half;
  const bannerX = start.x;
  const bannerY = start.y - 128 + Math.sin(time * 1.6) * 2;
  ctx.strokeStyle = 'rgba(255,207,63,0.75)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(ax, ay); ctx.lineTo(bannerX - 150, bannerY + 24);
  ctx.moveTo(bx, by); ctx.lineTo(bannerX + 150, bannerY + 24);
  ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
  ctx.stroke();
  for (const [x, y] of [[ax, ay], [bx, by]]) {
    ctx.fillStyle = '#8a2b3d';
    ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c22e4a';
    ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundedRect(ctx, bannerX - 164, bannerY - 24, 336, 58, 13); ctx.fill();
  ctx.fillStyle = '#c22e4a';
  roundedRect(ctx, bannerX - 168, bannerY - 29, 336, 58, 13); ctx.fill();
  ctx.strokeStyle = '#ffcf3f'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#a81f38';
  roundedRect(ctx, bannerX - 158, bannerY - 20, 316, 40, 10); ctx.fill();
  text(ctx, 'LANTERN GP', bannerX, bannerY + 1, 33, '#ffe9a8');
  for (const dx of [-196, 196]) {
    const glow = ctx.createRadialGradient(bannerX + dx, bannerY, 2, bannerX + dx, bannerY, 34);
    glow.addColorStop(0, 'rgba(255,214,110,0.85)');
    glow.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(bannerX + dx, bannerY, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath(); ctx.ellipse(bannerX + dx, bannerY, 12, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e33e5a';
    ctx.fillRect(bannerX + dx - 12, bannerY - 3, 24, 5);
  }
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3.4 + box.x * 0.05 + box.y * 0.03) * 4;
  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 17, 19, 7, 0, 0, Math.PI * 2); ctx.fill();
  if (box.taken > 0) {
    ctx.strokeStyle = 'rgba(255,207,63,0.35)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 7]);
    ctx.beginPath(); ctx.arc(0, bob * 0.4, 18, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    return;
  }
  const glow = ctx.createRadialGradient(0, bob, 4, 0, bob, 44);
  glow.addColorStop(0, 'rgba(255,220,120,0.75)');
  glow.addColorStop(1, 'rgba(255,180,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, bob, 44, 0, Math.PI * 2); ctx.fill();
  ctx.translate(0, bob);
  ctx.rotate(Math.sin(time * 2.2 + box.x) * 0.1);
  ctx.fillStyle = '#e33e5a';
  roundedRect(ctx, -19, -19, 38, 38, 8); ctx.fill();
  ctx.fillStyle = '#ff5c7a';
  roundedRect(ctx, -19, -19, 38, 15, 8); ctx.fill();
  ctx.fillStyle = '#ffcf3f';
  ctx.fillRect(-4.5, -19, 9, 38);
  ctx.fillRect(-19, -4.5, 38, 9);
  ctx.beginPath(); ctx.ellipse(-8, -23, 8, 5, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(8, -23, 8, 5, 0.6, 0, Math.PI * 2); ctx.fill();
  text(ctx, '?', 0, 1, 27, '#fff7e0');
  ctx.restore();
}

function drawCracker(ctx, cracker, time) {
  ctx.save();
  ctx.translate(cracker.x, cracker.y);
  const pulse = 24 + Math.sin(time * 9) * 4;
  ctx.strokeStyle = 'rgba(255,90,90,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.rotate(0.6);
  ctx.fillStyle = '#d92b2b';
  roundedRect(ctx, -9, -15, 18, 30, 5); ctx.fill();
  ctx.fillStyle = '#ffcf3f';
  ctx.fillRect(-9, -4, 18, 6);
  ctx.fillStyle = '#ffe66d';
  for (let i = 0; i < 5; i += 1) {
    const a = time * 13 + i * 1.9;
    ctx.beginPath();
    ctx.arc(8 + Math.cos(a) * 6, -19 + Math.sin(a) * 5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMinimap(ctx, state, x, y, w, h) {
  const track = state.track;
  panel(ctx, x, y, w, h, 0.72);
  const sx = (wx) => x + 12 + ((wx - WORLD.minX) / (WORLD.maxX - WORLD.minX)) * (w - 24);
  const sy = (wy) => y + 12 + ((wy - WORLD.minY) / (WORLD.maxY - WORLD.minY)) * (h - 24);
  const pond = track.decor.pond;
  ctx.fillStyle = 'rgba(30,140,170,0.55)';
  ctx.beginPath();
  ctx.ellipse(sx(pond.x), sy(pond.y), (pond.rx / (WORLD.maxX - WORLD.minX)) * (w - 24),
    (pond.ry / (WORLD.maxY - WORLD.minY)) * (h - 24), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i <= track.count; i += 4) {
    const p = track.samples[i % track.count];
    if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y));
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,247,224,0.9)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#ffcf3f';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(sx(track.shortcut.a.x), sy(track.shortcut.a.y));
  ctx.lineTo(sx(track.shortcut.b.x), sy(track.shortcut.b.y));
  ctx.stroke();
  ctx.setLineDash([]);
  const start = pointAtS(track, track.startS, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(sx(start.x) - 2, sy(start.y) - 6, 4, 12);
  for (const kart of state.karts) {
    ctx.fillStyle = kart.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(10,6,26,0.8)';
    ctx.lineWidth = kart.isPlayer ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.arc(sx(kart.x), sy(kart.y), kart.isPlayer ? 6 : 4.6, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

function drawStandings(ctx, state, x, y) {
  const w = 196;
  const rowH = 27;
  panel(ctx, x, y, w, rowH * 8 + 34, 0.72);
  text(ctx, 'STANDINGS', x + w / 2, y + 17, 15, '#ffcf3f');
  const player = state.karts[0];
  state.standings.forEach((kart, i) => {
    const ry = y + 34 + i * rowH + rowH / 2;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,207,63,0.22)';
      roundedRect(ctx, x + 5, ry - rowH / 2 + 2, w - 10, rowH - 3, 7);
      ctx.fill();
    }
    text(ctx, `${i + 1}`, x + 18, ry, 16, i === 0 ? '#ffe66d' : '#cfc6ff');
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(x + 38, ry, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,6,26,0.7)'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, kart.name, x + 52, ry, 16, kart.isPlayer ? '#ffffff' : '#e8e2ff', 'left', 700);
    let gap = '';
    if (kart.finished) gap = formatTime(kart.finishTime);
    else if (i === 0) gap = 'LEADER';
    else {
      const leader = state.standings[0];
      const secs = (leader.progress - kart.progress) / 400;
      gap = secs > 0.05 ? `+${secs.toFixed(1)}s` : '';
    }
    if (kart.isPlayer && player.lap > TOTAL_LAPS) gap = 'FINISH';
    text(ctx, gap, x + w - 10, ry, 13.5, '#9fe8ff', 'right', 700);
  });
}

function drawSpeedometer(ctx, player, cx, cy) {
  const speed = Math.hypot(player.vx, player.vy);
  const kmh = Math.round(speed * 0.37);
  const ratio = Math.min(1, speed / 620);
  panel(ctx, cx - 86, cy - 64, 172, 118, 0.66);
  ctx.save();
  ctx.translate(cx, cy + 16);
  ctx.lineWidth = 13;
  ctx.strokeStyle = 'rgba(255,247,224,0.18)';
  ctx.beginPath(); ctx.arc(0, 0, 56, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
  const grad = ctx.createLinearGradient(-56, 0, 56, 0);
  grad.addColorStop(0, '#37c8a3');
  grad.addColorStop(0.6, '#ffcf3f');
  grad.addColorStop(1, '#ff5252');
  ctx.strokeStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, 56, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * ratio)); ctx.stroke();
  const ang = Math.PI * (0.85 + 1.3 * ratio);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(Math.cos(ang) * 34, Math.sin(ang) * 34);
  ctx.lineTo(Math.cos(ang) * 52, Math.sin(ang) * 52);
  ctx.stroke();
  ctx.fillStyle = '#ffcf3f';
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  text(ctx, `${kmh}`, cx, cy + 34, 30, '#ffffff');
  text(ctx, 'km/h', cx + 44, cy + 38, 14, '#cfc6ff');
  if (player.boostT > 0) text(ctx, 'BOOST!', cx, cy - 46, 17, '#7df9e8');
  else if (player.drifting) {
    const tier = player.driftCharge > 1.15 ? '#ffb703' : player.driftCharge > 0.62 ? '#7df9e8' : '#ffffff';
    text(ctx, player.driftCharge > 0.62 ? 'DRIFT READY!' : 'DRIFTING…', cx, cy - 46, 16, tier);
  }
}

function drawItemSlot(ctx, player, x, y) {
  panel(ctx, x, y, 196, 86, 0.78);
  if (player.item) {
    const item = ITEMS[player.item];
    const glow = ctx.createRadialGradient(x + 44, y + 43, 4, x + 44, y + 43, 42);
    glow.addColorStop(0, 'rgba(255,220,120,0.5)');
    glow.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x + 44, y + 43, 42, 0, Math.PI * 2); ctx.fill();
    drawItemIcon(ctx, player.item, x + 44, y + 43, 58);
    if (player.itemCount > 1) text(ctx, `x${player.itemCount}`, x + 72, y + 66, 18, '#ffe66d');
    text(ctx, item.name, x + 86, y + 30, 16.5, '#ffffff', 'left');
    text(ctx, item.blurb, x + 86, y + 50, 13.5, '#cfc6ff', 'left', 600);
    text(ctx, 'SPACE / ITEM', x + 86, y + 69, 12.5, '#ffcf3f', 'left', 800);
  } else {
    ctx.strokeStyle = 'rgba(255,247,224,0.4)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 7]);
    roundedRect(ctx, x + 14, y + 14, 60, 58, 10); ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, '?', x + 44, y + 44, 34, 'rgba(255,247,224,0.55)');
    text(ctx, 'No item', x + 86, y + 32, 16.5, '#e8e2ff', 'left');
    text(ctx, 'Grab a gift box!', x + 86, y + 54, 13.5, '#cfc6ff', 'left', 600);
  }
}

function drawHud(ctx, state, opts) {
  const player = state.karts[0];
  // Position and lap, top-left.
  panel(ctx, 18, 16, 218, 104, 0.78);
  text(ctx, ordinal(player.position), 66, 52, 52, player.position === 1 ? '#ffe66d' : '#ffffff');
  text(ctx, `of ${state.karts.length}`, 66, 92, 16, '#cfc6ff');
  text(ctx, 'LAP', 158, 38, 16, '#ffcf3f');
  text(ctx, `${Math.min(player.lap, TOTAL_LAPS)} / ${TOTAL_LAPS}`, 158, 68, 34, '#ffffff');
  if (player.bestLap) text(ctx, `best ${formatTime(player.bestLap)}`, 158, 97, 14, '#9fe8ff', 'center', 600);
  // Race clock, top-centre.
  panel(ctx, VIEW_W / 2 - 104, 16, 208, 56, 0.72);
  text(ctx, formatTime(state.phase === 'countdown' ? 0 : state.time), VIEW_W / 2, 38, 30, '#ffffff');
  text(ctx, 'LANTERN GP · 3 LAPS', VIEW_W / 2, 60, 12.5, '#ffcf3f');
  drawStandings(ctx, state, VIEW_W - 214, 16);
  drawMinimap(ctx, state, 18, VIEW_H - 264, 218, 142);
  drawItemSlot(ctx, player, 248, VIEW_H - 116);
  drawSpeedometer(ctx, player, VIEW_W - 274, VIEW_H - 104);
  // Control hints along the bottom centre.
  text(ctx, 'Arrows/WASD drive · SHIFT drift · SPACE item · P pause · H help · M mute',
    VIEW_W / 2 - 30, VIEW_H - 11, 13.5, 'rgba(232,226,255,0.85)', 'center', 600);
  if (opts.muted) text(ctx, 'MUTED', VIEW_W / 2, 92, 15, '#ff9ec4');
  // Mouse hold buttons.
  for (const b of holdButtons(VIEW_W, VIEW_H)) {
    const active = opts.mouseHeld && opts.mouseHeld.has(b.id);
    ctx.fillStyle = active ? 'rgba(255,207,63,0.55)' : 'rgba(16,10,38,0.42)';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,247,224,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, b.label, b.x, b.y + 1, b.label.length > 1 ? 13 : 22, '#fff7e0');
  }
  // Banner and warnings.
  if (state.banner && state.time < state.bannerUntil && state.phase !== 'countdown') {
    const a = Math.min(1, (state.bannerUntil - state.time) / 0.4);
    ctx.save();
    ctx.globalAlpha = a;
    text(ctx, state.banner, VIEW_W / 2, 138, 44, '#ffe66d');
    ctx.restore();
  }
  if (player.wrongWay && state.phase === 'racing') {
    if (Math.floor(state.time * 3) % 2 === 0) {
      text(ctx, 'WRONG WAY!', VIEW_W / 2, 196, 40, '#ff5252');
    }
  }
  if (player.offTrack && state.phase === 'racing' && player.boostT <= 0) {
    text(ctx, 'Off track — slow!', VIEW_W / 2, VIEW_H - 128, 19, '#ffb703');
  }
  if (player.onCobble && state.phase === 'racing') {
    text(ctx, 'Shortcut alley — cobbles!', VIEW_W / 2, VIEW_H - 128, 19, '#d9b8ff');
  }
}

function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdown - 0.6);
  ctx.fillStyle = 'rgba(10,5,28,0.13)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'LANTERN GP', VIEW_W / 2, 112, 48, '#ffe66d');
  text(ctx, 'Night Market Kart · 3 laps · 8 racers', VIEW_W / 2, 150, 21, '#e8e2ff', 'center', 600);
  if (n >= 1 && n <= 3) {
    const frac = (state.countdown - 0.6) - (n - 1);
    const scale = 1 + Math.max(0, frac - 0.72) * 1.6;
    ctx.save();
    ctx.translate(VIEW_W / 2, 308);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(16,10,38,0.9)';
    ctx.beginPath(); ctx.arc(0, 0, 84, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffcf3f'; ctx.lineWidth = 5; ctx.stroke();
    text(ctx, `${n}`, 0, 4, 104, '#ffffff');
    ctx.restore();
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < 4 - n ? '#ff5252' : 'rgba(255,247,224,0.25)';
      ctx.beginPath(); ctx.arc(VIEW_W / 2 - 52 + i * 52, 192, 15, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(10,6,26,0.6)'; ctx.lineWidth = 2.4; ctx.stroke();
    }
  }
  text(ctx, 'Hold ▲ / W just before GO for a perfect-start boost!', VIEW_W / 2 + 60, 590, 21, '#9fe8ff', 'center', 700);
}

function drawTitle(ctx, state, opts, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(12,6,34,0.62)');
  grad.addColorStop(0.55, 'rgba(12,6,34,0.34)');
  grad.addColorStop(1, 'rgba(12,6,34,0.78)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Hanging lanterns across the top.
  for (let i = 0; i < 11; i += 1) {
    const x = 70 + i * 114;
    const y = 44 + Math.sin(i * 1.3) * 12 + Math.sin(time * 1.8 + i) * 3;
    const colour = LANTERN_COLOURS[i % LANTERN_COLOURS.length];
    ctx.strokeStyle = 'rgba(255,247,224,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, y - 16); ctx.stroke();
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 40);
    glow.addColorStop(0, colour + 'bb');
    glow.addColorStop(1, colour + '00');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.ellipse(x, y, 15, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,247,224,0.85)';
    ctx.fillRect(x - 15, y - 3, 30, 5);
  }
  text(ctx, 'LANTERN GP', VIEW_W / 2, 168, 104, '#ffe66d');
  text(ctx, 'NIGHT MARKET KART', VIEW_W / 2, 232, 34, '#ff9ec4');
  text(ctx, 'Race 7 rivals around the lantern-lit canal circuit. Grab gift boxes, drift the',
    VIEW_W / 2, 282, 21, '#f2ecff', 'center', 600);
  text(ctx, 'hairpins for mini-turbos, and risk the cobbled shortcut alley. First across wins!',
    VIEW_W / 2, 310, 21, '#f2ecff', 'center', 600);
  panel(ctx, VIEW_W / 2 - 330, 342, 660, 128, 0.8);
  const lines = [
    ['Drive', 'Arrow keys / WASD  (or hold the on-screen buttons)'],
    ['Drift', 'Hold SHIFT while steering, release for a mini-turbo'],
    ['Item', 'SPACE fires your gift-box item'],
    ['Race', '3 laps · 8 karts · P pause · H help · M mute'],
  ];
  lines.forEach(([k, v], i) => {
    text(ctx, k, VIEW_W / 2 - 300, 368 + i * 28, 19, '#ffcf3f', 'left');
    text(ctx, v, VIEW_W / 2 - 196, 368 + i * 28, 19, '#ffffff', 'left', 600);
  });
  const pulse = 0.75 + Math.sin(time * 4) * 0.25;
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, 'CLICK or press ENTER to race!', VIEW_W / 2, 528, 36, '#7df9e8');
  ctx.restore();
  if (opts.best) text(ctx, `Your best race: ${formatTime(opts.best)}`, VIEW_W / 2, 572, 20, '#9fe8ff', 'center', 600);
  // The eight karts lined up along the bottom.
  state.karts.forEach((kart, i) => {
    const demo = { ...kart, x: 190 + i * 128, y: 652, angle: -Math.PI / 2, steerVis: 0, boostT: 0, shieldT: 0, spinT: 0, slowT: 0, koiT: 0 };
    drawKart(ctx, demo, time + i * 0.4, false);
  });
}

function drawResults(ctx, state, results, opts) {
  const player = state.karts[0];
  ctx.fillStyle = 'rgba(10,5,28,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 600;
  const x = 56;
  panel(ctx, x, 52, w, 588, 0.92);
  // Trophy.
  const tx = x + w / 2;
  const ty = 138;
  const glow = ctx.createRadialGradient(tx, ty, 6, tx, ty, 86);
  glow.addColorStop(0, 'rgba(255,220,110,0.65)');
  glow.addColorStop(1, 'rgba(255,180,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(tx, ty, 86, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffcf3f';
  ctx.beginPath();
  ctx.moveTo(tx - 34, ty - 40);
  ctx.lineTo(tx + 34, ty - 40);
  ctx.quadraticCurveTo(tx + 32, ty + 12, tx + 10, ty + 24);
  ctx.lineTo(tx + 8, ty + 40);
  ctx.lineTo(tx + 24, ty + 40);
  ctx.lineTo(tx + 24, ty + 52);
  ctx.lineTo(tx - 24, ty + 52);
  ctx.lineTo(tx - 24, ty + 40);
  ctx.lineTo(tx - 8, ty + 40);
  ctx.lineTo(tx - 10, ty + 24);
  ctx.quadraticCurveTo(tx - 32, ty + 12, tx - 34, ty - 40);
  ctx.fill();
  ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(tx - 40, ty - 22, 16, Math.PI * 0.5, Math.PI * 1.55); ctx.stroke();
  ctx.beginPath(); ctx.arc(tx + 40, ty - 22, 16, Math.PI * 1.45, Math.PI * 0.5); ctx.stroke();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.ellipse(tx - 14, ty - 18, 8, 16, 0.3, 0, Math.PI * 2); ctx.fill();
  text(ctx, '★', tx, ty - 12, 30, '#e33e5a');
  const headline = player.position === 1 ? 'YOU WIN THE LANTERN CUP!'
    : player.position <= 3 ? `PODIUM FINISH — ${ordinal(player.position).toUpperCase()}!`
      : `YOU FINISHED ${ordinal(player.position).toUpperCase()}`;
  text(ctx, headline, x + w / 2, 232, 38, player.position === 1 ? '#ffe66d' : '#ffffff');
  text(ctx, `Your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)}${opts.best ? ` · best race ${formatTime(opts.best)}` : ''}`,
    x + w / 2, 266, 19, '#9fe8ff', 'center', 600);
  results.forEach((row, i) => {
    const ry = 306 + i * 36;
    if (row.kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,207,63,0.24)';
      roundedRect(ctx, x + 26, ry - 16, w - 52, 33, 9);
      ctx.fill();
    }
    text(ctx, `${row.position}`, x + 58, ry, 21, i === 0 ? '#ffe66d' : '#cfc6ff');
    ctx.fillStyle = row.kart.body;
    ctx.beginPath(); ctx.arc(x + 92, ry, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,6,26,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, row.kart.name, x + 114, ry, 21, row.kart.isPlayer ? '#ffffff' : '#e8e2ff', 'left', 700);
    text(ctx, formatTime(row.time) + (row.projected ? ' *' : ''), x + w - 44, ry, 20, '#ffffff', 'right', 700);
  });
  text(ctx, '* projected from race pace', x + w / 2, 582, 14, '#9a8fd0', 'center', 600);
  text(ctx, 'Press R or CLICK to race again', x + w / 2, 614, 24, '#7df9e8');
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(10,5,28,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 760;
  const x = VIEW_W / 2 - w / 2;
  panel(ctx, x, 64, w, 592, 0.95);
  text(ctx, 'HOW TO RACE', VIEW_W / 2, 104, 38, '#ffe66d');
  const rows = [
    ['Drive', 'Arrows / WASD, or hold the on-screen buttons with the mouse'],
    ['Drift', 'SHIFT + steer: charge the sparks, release for a mini-turbo'],
    ['Item', 'SPACE uses the item from a glowing gift box'],
    ['Shortcut', 'The cobbled alley west of the infield kink — shorter, slower, risky'],
    ['Boost pads', 'Cyan chevrons fling you forward; one hides in the alley'],
    ['Perfect start', 'Press the throttle in the last beat of the countdown'],
    ['Pause / mute', 'P or Esc pauses · M mutes · R restarts · H closes this help'],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, x + 36, 148 + i * 30, 19, '#ffcf3f', 'left');
    text(ctx, v, x + 196, 148 + i * 30, 18.5, '#ffffff', 'left', 600);
  });
  text(ctx, 'GIFT-BOX ITEMS', VIEW_W / 2, 382, 24, '#ff9ec4');
  Object.values(ITEMS).forEach((item, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const ix = x + 70 + col * 380;
    const iy = 428 + row * 62;
    drawItemIcon(ctx, item.id, ix, iy, 46);
    text(ctx, item.name, ix + 40, iy - 10, 19, '#ffffff', 'left');
    text(ctx, item.blurb, ix + 40, iy + 14, 15.5, '#cfc6ff', 'left', 600);
  });
  text(ctx, 'Trailing racers draw stronger items — comebacks are always on!', VIEW_W / 2, 626, 18, '#9fe8ff', 'center', 600);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10,5,28,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 260, 238, 520, 220, 0.92);
  text(ctx, 'PAUSED', VIEW_W / 2, 300, 52, '#ffe66d');
  text(ctx, 'P / Esc / click to resume', VIEW_W / 2, 356, 22, '#ffffff', 'center', 600);
  text(ctx, 'R restarts the race · H help · M mute', VIEW_W / 2, 392, 19, '#cfc6ff', 'center', 600);
}

/**
 * Create the renderer bound to a canvas and a built track. `draw(state, screen, dt, opts)`
 * paints one frame; screen is 'title' | 'race' | 'paused' | 'finished', opts carries
 * {best, muted, help, mouseHeld, results, snapCamera}. Race events feed particles via
 * `consumeEvents`.
 */
export function createRenderer(canvas, track) {
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const ctx = canvas.getContext('2d');
  const world = paintWorld(track);
  const rng = createRandom(987654321);
  const particles = [];
  const floaters = [];
  const cam = { x: 1225, y: 735, viewW: 2270, viewH: 1277 };
  let clock = 0;
  let fireworkTimer = 0;

  function spawn(p) {
    if (particles.length > 900) particles.splice(0, particles.length - 900);
    particles.push({ life: 0, grav: 0, drag: 1.6, shape: 'dot', ...p });
  }

  function burst(x, y, colours, count, speed, size, life, grav = 0) {
    for (let i = 0; i < count; i += 1) {
      const a = rng.range(0, Math.PI * 2);
      const v = rng.range(speed * 0.25, speed);
      spawn({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        size: rng.range(size * 0.5, size), maxLife: rng.range(life * 0.6, life),
        colour: colours[rng.int(0, colours.length - 1)], grav,
        shape: grav > 0 ? 'confetti' : 'dot', rot: rng.range(0, 6),
      });
    }
  }

  function consumeEvents(events, state) {
    for (const ev of events) {
      const kart = state.karts[ev.kart];
      if (ev.type === 'pickup') {
        burst(ev.x, ev.y, ['#ffe66d', '#ff9ec4', '#7df9e8'], 22, 190, 5, 0.65);
        if (kart && kart.isPlayer && ev.item) {
          floaters.push({ x: kart.x, y: kart.y - 64, text: ITEMS[ev.item].name, item: ev.item, life: 0 });
        }
      } else if (ev.type === 'boost' || ev.type === 'driftBoost' || ev.type === 'perfectStart') {
        burst(ev.x, ev.y, ['#7df9e8', '#ffb703', '#ffffff'], 26, 260, 6, 0.6);
      } else if (ev.type === 'pad') {
        burst(ev.x, ev.y, ['#7df9e8', '#37e0c8'], 18, 220, 5, 0.5);
      } else if (ev.type === 'spin' || ev.type === 'koiHit') {
        burst(ev.x, ev.y, ['#ffe66d', '#ff8a3d', '#ff5252'], 34, 300, 6, 0.8);
        if (kart && kart.isPlayer) floaters.push({ x: kart.x, y: kart.y - 64, text: 'SPUN OUT!', life: 0 });
      } else if (ev.type === 'syrup') {
        burst(ev.x, ev.y, ['#ffb703', '#ffcf3f'], 24, 200, 7, 0.7);
      } else if (ev.type === 'blocked') {
        burst(ev.x, ev.y, ['#9fe8ff', '#ffffff'], 20, 200, 5, 0.55);
      } else if (ev.type === 'bump' || ev.type === 'scrape') {
        burst(ev.x, ev.y, ['#ffffff', '#ffe66d'], 12, 210, 4, 0.4);
      } else if (ev.type === 'shield') {
        burst(ev.x, ev.y, ['#9fe8ff', '#ffffff'], 16, 150, 5, 0.6);
      } else if (ev.type === 'koi') {
        burst(ev.x, ev.y, ['#ffb703', '#ffe66d', '#ff8a3d'], 40, 280, 7, 0.9);
      } else if (ev.type === 'finish' && kart && kart.isPlayer) {
        burst(kart.x, kart.y, LANTERN_COLOURS, 130, 430, 7, 1.7, 260);
      } else if (ev.type === 'lap') {
        burst(state.karts[0].x, state.karts[0].y, ['#ffe66d', '#7df9e8'], 26, 240, 5, 0.7);
      }
    }
  }

  function emitContinuous(state, dt) {
    for (const kart of state.karts) {
      const speed = Math.hypot(kart.vx, kart.vy);
      if (kart.drifting && speed > 170) {
        const tier = kart.driftCharge > 1.15 ? '#ffb703' : kart.driftCharge > 0.62 ? '#7df9e8' : '#e8e2ff';
        for (let i = 0; i < 3; i += 1) {
          const back = kart.angle + Math.PI + rng.range(-0.5, 0.5);
          spawn({
            x: kart.x - Math.cos(kart.angle) * 18 + rng.range(-8, 8),
            y: kart.y - Math.sin(kart.angle) * 18 + rng.range(-8, 8),
            vx: Math.cos(back) * rng.range(40, 130), vy: Math.sin(back) * rng.range(40, 130),
            size: rng.range(3, 7), maxLife: rng.range(0.3, 0.7),
            colour: rng.chance(0.55) ? tier : 'rgba(220,215,240,0.8)',
          });
        }
      }
      if (kart.boostT > 0 && speed > 120) {
        spawn({
          x: kart.x - Math.cos(kart.angle) * 30, y: kart.y - Math.sin(kart.angle) * 30,
          vx: -kart.vx * 0.35 + rng.range(-30, 30), vy: -kart.vy * 0.35 + rng.range(-30, 30),
          size: rng.range(4, 9), maxLife: 0.42,
          colour: kart.koiT > 0 ? '#ffb703' : rng.pick(['#7df9e8', '#ffb703', '#ff8a3d']),
        });
      }
      if (kart.offTrack && speed > 150 && rng.chance(0.7)) {
        spawn({
          x: kart.x + rng.range(-14, 14), y: kart.y + rng.range(-10, 10),
          vx: rng.range(-40, 40), vy: rng.range(-40, 40),
          size: rng.range(4, 9), maxLife: 0.6, colour: 'rgba(190,160,220,0.55)',
        });
      }
    }
  }

  function stepParticles(dt) {
    for (const p of particles) {
      p.life += dt;
      p.vy += (p.grav || 0) * dt;
      const drag = Math.exp(-(p.drag ?? 1.6) * dt);
      p.vx *= drag; p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.rot !== undefined) p.rot += dt * 7;
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      if (particles[i].life >= particles[i].maxLife) particles.splice(i, 1);
    }
    for (const f of floaters) { f.life += dt; f.y -= 42 * dt; }
    for (let i = floaters.length - 1; i >= 0; i -= 1) {
      if (floaters[i].life > 1.5) floaters.splice(i, 1);
    }
  }

  function drawParticles() {
    for (const p of particles) {
      const a = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = p.colour;
      if (p.shape === 'confetti') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    for (const f of floaters) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - f.life / 1.5);
      if (f.item) drawItemIcon(ctx, f.item, f.x - 62, f.y, 34);
      text(ctx, f.text, f.x + (f.item ? 12 : 0), f.y, 21, '#ffe66d');
      ctx.restore();
    }
  }

  function updateCamera(state, screen, dt, snap) {
    let tx;
    let ty;
    let viewW;
    if (state.cameraOverride) {
      ({ x: tx, y: ty, viewW } = state.cameraOverride);
    } else if (screen === 'title') {
      tx = 1225; ty = 735; viewW = 2270;
    } else {
      const player = state.karts[0];
      const lookX = clampLook(player.vx * 0.34);
      const lookY = clampLook(player.vy * 0.34);
      tx = player.x + lookX;
      ty = player.y + lookY;
      const speed = Math.hypot(player.vx, player.vy);
      viewW = state.phase === 'countdown' ? 1240 : 1130 + Math.min(190, speed * 0.3);
    }
    const viewH = viewW * (VIEW_H / VIEW_W);
    tx = clampCam(tx, WORLD.minX + viewW / 2 - 14, WORLD.maxX - viewW / 2 + 14);
    ty = clampCam(ty, WORLD.minY + viewH / 2 - 10, WORLD.maxY - viewH / 2 + 10);
    if (snap) {
      cam.x = tx; cam.y = ty; cam.viewW = viewW; cam.viewH = viewH;
    } else {
      const k = 1 - Math.exp(-dt * 5.2);
      cam.x += (tx - cam.x) * k;
      cam.y += (ty - cam.y) * k;
      cam.viewW += (viewW - cam.viewW) * k;
      cam.viewH = cam.viewW * (VIEW_H / VIEW_W);
    }
  }
  const clampLook = (v) => Math.min(150, Math.max(-150, v));
  const clampCam = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));

  function draw(state, screen, dt, opts = {}) {
    clock += dt;
    const time = state.phase === 'countdown' ? clock : state.time + clock * 0.0 + (screen === 'title' ? clock : 0);
    const animTime = screen === 'title' || state.phase === 'countdown' ? clock : state.time;
    updateCamera(state, screen, dt, opts.snapCamera);
    if (screen !== 'paused') {
      emitContinuous(state, dt);
      stepParticles(dt);
      if (screen === 'finished' || screen === 'title') {
        fireworkTimer -= dt;
        if (fireworkTimer <= 0) {
          fireworkTimer = screen === 'title' ? 1.15 : 0.55;
          burst(
            cam.x + rng.range(-cam.viewW * 0.42, cam.viewW * 0.42),
            cam.y + rng.range(-cam.viewH * 0.42, cam.viewH * 0.1),
            LANTERN_COLOURS, 42, 300, 5.5, 1.25, 150,
          );
        }
      }
    }

    const scale = VIEW_W / cam.viewW;
    ctx.save();
    ctx.fillStyle = '#221344';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.translate(VIEW_W / 2, VIEW_H / 2);
    ctx.scale(scale, scale);
    ctx.translate(-cam.x, -cam.y);
    ctx.drawImage(world, WORLD.minX, WORLD.minY);

    // Pulsing boost-pad glow over the painted chevrons.
    for (const pad of track.boostPads) {
      const pulse = 0.35 + Math.sin(animTime * 6 + pad.x) * 0.2;
      ctx.fillStyle = `rgba(55,224,200,${pulse})`;
      ctx.beginPath(); ctx.ellipse(pad.x, pad.y, 36, 30, pad.angle, 0, Math.PI * 2); ctx.fill();
    }
    for (const box of state.itemBoxes) drawItemBox(ctx, box, animTime);
    for (const cracker of state.crackers) drawCracker(ctx, cracker, animTime);
    const sorted = [...state.karts].sort((a, b) => a.y - b.y);
    for (const kart of sorted) drawKart(ctx, kart, animTime, kart.isPlayer);
    drawParticles();
    drawLanternStrings(ctx, track, cam, animTime);
    drawStartArch(ctx, track, animTime);
    ctx.restore();

    // Boost speed vignette.
    const player = state.karts[0];
    if (screen === 'race' && player.boostT > 0) {
      const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 330, VIEW_W / 2, VIEW_H / 2, 760);
      vig.addColorStop(0, 'rgba(80,220,255,0)');
      vig.addColorStop(1, 'rgba(80,180,255,0.28)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    if (screen === 'title') {
      drawTitle(ctx, state, opts, clock);
    } else if (screen === 'finished') {
      drawResults(ctx, state, opts.results || [], opts);
    } else {
      drawHud(ctx, state, opts);
      if (state.phase === 'countdown' && screen === 'race') drawCountdown(ctx, state);
      if (screen === 'paused') drawPaused(ctx);
    }
    if (opts.help) drawHelp(ctx);
  }

  return { draw, consumeEvents, burst };
}
