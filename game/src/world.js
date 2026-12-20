// The archipelago: seeded terrain heightfield, the mail route, and every
// placed object (harbour town, lighthouse, trees, clouds, boats).
// World axes: x = east, z = north, y = up, all in metres. Sea level y = 0.

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic 2D value noise with smooth interpolation.
function hash2(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
export function fbm(x, z) {
  return noise2(x, z) * 0.55 + noise2(x * 2.3 + 7, z * 2.3 + 3) * 0.3 +
         noise2(x * 5.1 + 13, z * 5.1 + 9) * 0.15;
}
export { hash2 };

// Islands: centre, radius, peak height. The big one carries the harbour,
// the town and the runway; the route loops clockwise around the rest.
export const ISLANDS = [
  { x: -200, z: 200, r: 1550, h: 215, name: 'Port Aube' },
  { x: 2700, z: 1900, r: 950, h: 155, name: 'Ile Brume' },
  { x: 3500, z: -600, r: 1150, h: 195, name: 'Cap Lumiere' },
  { x: 1900, z: -2700, r: 1050, h: 135, name: 'Ile Moisson' },
  { x: -600, z: -3100, r: 1250, h: 165, name: 'Ile du Sud' },
  { x: -3300, z: -900, r: 950, h: 145, name: 'Ile Ouest' },
  { x: -2700, z: 2300, r: 1050, h: 175, name: 'Ile du Nord' },
  { x: 900, z: 3300, r: 700, h: 110, name: 'Rocher' },
  { x: 4300, z: 900, r: 620, h: 120, name: 'Ilot' },
  { x: -1500, z: -1900, r: 520, h: 70, name: 'Sable' },
  { x: 1300, z: -1500, r: 460, h: 60, name: 'Recif' },
  { x: -3900, z: 900, r: 560, h: 90, name: 'Lointain' },
];

// Runway on the south shore of Port Aube, threshold west, landing east
// into the sunrise. Flattened into the terrain below.
export const RUNWAY = { x1: -420, z: -760, x2: 620, y: 17, halfWidth: 34 };
export const TOWN = { x: 430, z: -1010, r: 430 };
export const LIGHTHOUSE = { x: 1020, z: -830 };
export const START = { x: -2750, y: 275, z: -720, hdg: Math.PI / 2 };

// The eight mail rings, in delivery order, then home to the runway.
export const RINGS = [
  { x: -950, y: 250, z: -700, name: 'WESTERN APPROACH' },
  { x: 750, y: 315, z: -330, name: 'HARBOUR TOWN' },
  { x: 2150, y: 400, z: 550, name: 'THE CHANNEL' },
  { x: 3250, y: 345, z: 1600, name: 'ILE BRUME' },
  { x: 3650, y: 310, z: -480, name: 'CAP LUMIERE' },
  { x: 2150, y: 270, z: -2350, name: 'ILE MOISSON' },
  { x: -50, y: 315, z: -2950, name: 'ILE DU SUD' },
  { x: -1550, y: 235, z: -1650, name: 'HOMEWARD' },
];
export const RING_R = 58;

// River from the Port Aube hills down to the harbour.
export const RIVER = [
  [-620, 780], [-430, 420], [-300, 60], [-120, -300],
  [90, -580], [300, -820], [470, -1030], [560, -1180],
];

function smoothstep(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function heightAt(x, z) {
  let h = -26; // sea floor
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d2 = (dx * dx + dz * dz) / (isl.r * isl.r);
    if (d2 > 2.6) continue;
    const bump = isl.h * Math.exp(-d2 * 1.55);
    if (bump > h) h = bump - 14;
  }
  if (h > -8) {
    // Rolling detail, stronger inland, gentle at the shore.
    const mask = smoothstep(-4, 60, h);
    h += (fbm(x / 420, z / 420) - 0.5) * 74 * mask;
    h += (fbm(x / 130 + 31, z / 130 + 17) - 0.5) * 17 * mask;
  }
  // Carve the harbour water the gaussian islands otherwise bridge over:
  // the western channel on the approach, the bay south of the town, and
  // the harbour inlet east of the lighthouse, under the second ring —
  // the water the mail route actually flies over.
  for (const bay of [{ x: -1800, z: -980, rx: 680, rz: 560 },
                     { x: 700, z: -1450, rx: 950, rz: 520 },
                     { x: 1150, z: -380, rx: 560, rz: 430 }]) {
    const bd = Math.hypot((x - bay.x) / bay.rx, (z - bay.z) / bay.rz);
    if (bd < 1.12) {
      const t = smoothstep(1.12, 0.60, bd);
      h = h * (1 - t) + (-19) * t;
    }
  }
  // Flatten the airfield strip and its approaches.
  const rx = Math.max(RUNWAY.x1 - 260 - x, 0, x - (RUNWAY.x2 + 200));
  const rz = Math.abs(z - RUNWAY.z) - 120;
  const rd = Math.hypot(rx, Math.max(rz, 0));
  if (rd < 340) {
    const t = smoothstep(340, 60, rd);
    h = h * (1 - t) + RUNWAY.y * t;
  }
  // Town terrace: ease the harbour slope so houses sit level.
  const td = Math.hypot(x - TOWN.x, z - TOWN.z);
  if (td < TOWN.r + 160 && h > 0) {
    const t = smoothstep(TOWN.r + 160, TOWN.r * 0.45, td) * 0.72;
    h = h * (1 - t) + 13 * t;
  }
  return h;
}

// ---- placed objects (all seeded, identical every load) -------------------
const rng = mulberry(19181111);

export const HOUSES = [];
{
  // Harbour town: rows along the shore road and up the terrace.
  for (let i = 0; i < 340 && HOUSES.length < 120; i++) {
    const x = TOWN.x + (rng() - 0.5) * 880;
    const z = TOWN.z + (rng() - 0.5) * 520;
    const h = heightAt(x, z);
    if (h < 2.5 || h > 46) continue;
    if (Math.abs(z - RUNWAY.z) < 72 && x > RUNWAY.x1 - 60 && x < RUNWAY.x2 + 60) continue;
    const slope = Math.abs(heightAt(x + 14, z) - h) + Math.abs(heightAt(x, z + 14) - h);
    if (slope > 7) continue;
    HOUSES.push({
      x, z, y: h - 0.5,
      w: 15 + rng() * 15, d: 13 + rng() * 12, ht: 9 + rng() * 10,
      rot: (rng() - 0.5) * 0.7 + (z > TOWN.z ? 0.12 : -0.08),
      wall: ['#f3e2c2', '#eecfa8', '#f7ecd4', '#e8b98d', '#dfe4e2', '#f0d7b0'][Math.floor(rng() * 6)],
      roof: ['#9c3d2e', '#7e3226', '#b0512f', '#5d4a52', '#8a4632'][Math.floor(rng() * 5)],
      church: false,
    });
  }
  // The church with its spire, town centre.
  HOUSES.push({ x: TOWN.x + 40, z: TOWN.z + 60, y: heightAt(TOWN.x + 40, TOWN.z + 60) - 0.5,
    w: 26, d: 40, ht: 30, rot: 0.1, wall: '#f7ecd4', roof: '#4c4458', church: true });
  // Farmsteads scattered on the lowlands of every island.
  for (let i = 0; i < 260; i++) {
    const isl = ISLANDS[Math.floor(rng() * 7)];
    const a = rng() * Math.PI * 2, rr = isl.r * (0.45 + rng() * 0.45);
    const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
    const h = heightAt(x, z);
    if (h < 4 || h > 55) continue;
    if (Math.abs(z - RUNWAY.z) < 72 && x > RUNWAY.x1 - 60 && x < RUNWAY.x2 + 60) continue;
    HOUSES.push({ x, z, y: h - 0.5, w: 14 + rng() * 10, d: 12 + rng() * 9,
      ht: 8 + rng() * 6, rot: rng() * Math.PI, wall: '#f3e2c2', roof: '#9c3d2e', church: false });
  }
}

export const TREES = [];
for (let i = 0; i < 2600 && TREES.length < 900; i++) {
  const isl = ISLANDS[Math.floor(rng() * ISLANDS.length)];
  const a = rng() * Math.PI * 2, rr = isl.r * Math.sqrt(rng()) * 0.98;
  const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
  const h = heightAt(x, z);
  if (h < 6 || h > 135) continue;
  if (Math.abs(z - RUNWAY.z) < 150 && x > RUNWAY.x1 - 320 && x < RUNWAY.x2 + 260) continue;
  if (Math.hypot(x - TOWN.x, z - TOWN.z) < 330) continue;
  TREES.push({ x, z, y: h, s: 0.75 + rng() * 0.9, pine: rng() < 0.55 });
}

export const CLOUDS = [];
for (let i = 0; i < 86; i++) {
  CLOUDS.push({
    x: (rng() - 0.5) * 11500, z: (rng() - 0.5) * 11500,
    y: 430 + rng() * 330, s: 150 + rng() * 330, seed: rng() * 100,
  });
}

export const BOATS = [];
for (let i = 0; i < 90 && BOATS.length < 16; i++) {
  const x = (rng() - 0.5) * 9000, z = (rng() - 0.5) * 9000;
  if (heightAt(x, z) > -6) continue;
  BOATS.push({ x, z, rot: rng() * Math.PI * 2, s: 0.8 + rng() * 0.7 });
}

// Hangars beside the runway.
export const HANGARS = [
  { x: -180, z: RUNWAY.z + 105, rot: 0 },
  { x: 60, z: RUNWAY.z + 112, rot: 0 },
  { x: 330, z: RUNWAY.z + 100, rot: 0 },
];
