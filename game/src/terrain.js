// terrain.js — the valley Cloudpost Courier flies over.
//
// One job: describe the world. A smooth heightfield with a flattened
// airfield, a river bending down the west side, a small town to the east
// and a ring of mountains far out. Everything is deterministic (seeded
// hashes), so the valley is the same on every visit and in every photo.
//
// Coordinates: x east, z south, y up, all in metres. North is -z.

'use strict';

function hash2(ix, iz) {
  let n = ix * 374761393 + iz * 668265263;
  n = (n ^ (n >> 13)) * 1274126177;
  return (((n ^ (n >> 16)) >>> 0) % 10000) / 10000;
}

function smoothstep(a, b, v) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

const World = {
  // The home strip: grass-flat, north-south, 860 m long.
  RUNWAY: { x: 0, z: 0, length: 860, width: 30, height: 6 },

  riverCenterX(z) {
    return -520 + 240 * Math.sin(z * 0.00085 + 0.4);
  },

  heightAt(x, z) {
    const r = Math.hypot(x, z);
    // Rolling country.
    let hills =
      15 * Math.sin(x * 0.0016 + 1.7) * Math.cos(z * 0.00135 + 0.3) +
      11 * Math.sin(x * 0.00062 + 0.5) * Math.sin(z * 0.00091 + 2.1) +
      5 * Math.sin(x * 0.0041 + z * 0.0031);
    // The valley floor is calm; the country roughens away from it.
    const valley = smoothstep(480, 1350, Math.max(Math.abs(x), Math.abs(z) * 0.8));
    let h = 9 + hills * (0.22 + 0.78 * valley);
    // A ring of real mountains far out.
    const rim = smoothstep(2000, 3200, r);
    h += rim * rim * 150 + rim * 40 * Math.sin(x * 0.0011 + z * 0.0016 + 2.0);
    // The river carves its bed down the west side.
    const riverDist = Math.abs(x - this.riverCenterX(z));
    if (riverDist < 95) {
      h = lerp(h, 1.4, smoothstep(95, 26, riverDist));
    }
    // The airfield plateau.
    h = this._flatten(h, x, z, 26, 470, 120, this.RUNWAY.height);
    // The town plateau.
    h = this._flatten(h, x - 750, z - 40, 265, 325, 110, 10);
    return Math.max(h, 0.8);
  },

  // Blend h toward `target` inside a box of half-extents (hx, hz),
  // feathered over `feather` metres outside the box.
  _flatten(h, x, z, hx, hz, feather, target) {
    const bx = Math.max(Math.abs(x) - hx, 0);
    const bz = Math.max(Math.abs(z) - hz, 0);
    const bd = Math.hypot(bx, bz);
    if (bd >= feather) return h;
    return lerp(h, target, smoothstep(feather, 0, bd));
  },

  // What the ground is made of at a point; the renderer colours by this.
  typeAt(x, z) {
    if (Math.abs(x - this.RUNWAY.x) <= this.RUNWAY.width / 2 && Math.abs(z) <= this.RUNWAY.length / 2) {
      return { kind: 'runway', patch: 0 };
    }
    const riverDist = Math.abs(x - this.riverCenterX(z));
    if (riverDist < 46) return { kind: 'water', patch: 0 };
    if (Math.abs(x - 750) < 265 && Math.abs(z - 40) < 325) return { kind: 'town', patch: 0 };
    const h = this.heightAt(x, z);
    if (h > 168) return { kind: 'snow', patch: 0 };
    if (h > 96) return { kind: 'rock', patch: 0 };
    const cell = hash2(Math.floor(x / 170), Math.floor(z / 170));
    if (cell > 0.58) return { kind: 'forest', patch: 0 };
    const patch = Math.floor(hash2(Math.floor(x / 230) + 40, Math.floor(z / 230) - 17) * 4);
    return { kind: 'field', patch };
  },

  // A tree in a 60 m cell, or null. The renderer asks per nearby cell.
  treeAt(cx, cz) {
    const h1 = hash2(cx * 3 + 11, cz * 3 - 7);
    if (h1 > 0.45) return null;
    const x = cx * 60 + hash2(cx, cz) * 44 + 8;
    const z = cz * 60 + hash2(cz, cx) * 44 + 8;
    if (this.typeAt(x, z).kind !== 'forest') return null;
    return { x, z, size: 0.8 + h1 * 0.9 };
  },

  buildings: [],
  clouds: [],

  _build() {
    // A small town: two streets crossing, houses and a taller hall.
    let seed = 1937;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let gx = 0; gx < 6; gx++) {
      for (let gz = 0; gz < 7; gz++) {
        if (gx === 2 || gz === 3) continue; // the two streets
        if (rnd() < 0.22) continue; // a garden plot, a yard
        const x = 545 + gx * 78 + rnd() * 22;
        const z = -215 + gz * 76 + rnd() * 20;
        this.buildings.push({
          x, z,
          w: 17 + rnd() * 15,
          d: 17 + rnd() * 15,
          h: 9 + rnd() * 16,
          tone: rnd(),
        });
      }
    }
    // The town hall, taller than everything around it.
    this.buildings.push({ x: 742, z: 30, w: 30, d: 26, h: 38, tone: 0.15 });
    // Home airfield furniture: a hangar and a cottage by the strip.
    this.buildings.push({ x: 62, z: -368, w: 34, d: 16, h: 11, tone: 0.85 });
    this.buildings.push({ x: -52, z: 398, w: 13, d: 11, h: 7, tone: 0.5 });

    for (let i = 0; i < 26; i++) {
      this.clouds.push({
        x: (rnd() * 2 - 1) * 2800,
        y: 330 + rnd() * 130,
        z: (rnd() * 2 - 1) * 2800,
        r: 60 + rnd() * 110,
        shade: rnd(),
      });
    }
  },
};

World._build();
