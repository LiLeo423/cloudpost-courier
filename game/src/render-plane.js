// render-plane.js — the aeroplane herself, drawn in the chase view.
//
// One job: turn the plane's position and attitude into a little 3D model
// on the screen — cream fuselage with a red mail cheatline, red wings, a
// glasshouse, fixed gear, and a propeller that blurs when the engine
// works. The model is a handful of vertices and faces, transformed by
// the plane's own basis vectors and projected through the same camera
// as the world, so she banks, pitches and yaws with the flight model.

'use strict';

const PLANE_VERTICES = [
  [0, 0.02, -2.9],     // 0 nose
  [0, 0.4, -1.1],      // 1 A top
  [0.42, 0.03, -1.1],  // 2 A right
  [0, -0.34, -1.1],    // 3 A bottom
  [-0.42, 0.03, -1.1], // 4 A left
  [0, 0.55, 0.45],     // 5 B top (cabin)
  [0.47, 0.05, 0.45],  // 6 B right
  [0, -0.36, 0.45],    // 7 B bottom
  [-0.47, 0.05, 0.45], // 8 B left
  [0, 0.3, 1.9],       // 9 C top
  [0.26, 0.02, 1.9],   // 10 C right
  [0, -0.22, 1.9],     // 11 C bottom
  [-0.26, 0.02, 1.9],  // 12 C left
  [0, 0.16, 2.75],     // 13 tail tip
  [0.3, 0.06, -0.72],  // 14 wing root R front
  [3.6, 0.24, -0.55],  // 15 wing tip R front
  [3.6, 0.24, 0.35],   // 16 wing tip R back
  [0.3, 0.06, 0.42],   // 17 wing root R back
  [-0.3, 0.06, -0.72], // 18 wing root L front
  [-3.6, 0.24, -0.55], // 19 wing tip L front
  [-3.6, 0.24, 0.35],  // 20 wing tip L back
  [-0.3, 0.06, 0.42],  // 21 wing root L back
  [1.45, 0.16, 2.8],   // 22 tailplane R back
  [1.45, 0.16, 2.3],   // 23 tailplane R front
  [-1.45, 0.16, 2.3],  // 24 tailplane L front
  [-1.45, 0.16, 2.8],  // 25 tailplane L back
  [0, 0.12, 1.95],     // 26 fin front low
  [0, 1.02, 2.42],     // 27 fin top front
  [0, 1.04, 2.86],     // 28 fin top back
  [0, 0.18, 2.82],     // 29 fin back low
  [-0.3, 0.47, -0.5],  // 30 glass L front
  [0.3, 0.47, -0.5],   // 31 glass R front
  [0.33, 0.58, 0.32],  // 32 glass R back
  [-0.33, 0.58, 0.32], // 33 glass L back
];

const CREAM = '#ece2c8';
const CREAM_DARK = '#cfc2a2';
const MAIL_RED = '#b3392e';
const MAIL_RED_DARK = '#8e2b23';

const PLANE_FACES = [
  { v: [0, 1, 2], c: CREAM }, { v: [0, 2, 3], c: MAIL_RED },
  { v: [0, 3, 4], c: CREAM_DARK }, { v: [0, 4, 1], c: CREAM },
  { v: [1, 5, 6, 2], c: CREAM }, { v: [2, 6, 7, 3], c: MAIL_RED },
  { v: [3, 7, 8, 4], c: CREAM_DARK }, { v: [4, 8, 5, 1], c: CREAM },
  { v: [5, 9, 10, 6], c: CREAM }, { v: [6, 10, 11, 7], c: MAIL_RED },
  { v: [7, 11, 12, 8], c: CREAM_DARK }, { v: [8, 12, 9, 5], c: CREAM },
  { v: [9, 13, 10], c: CREAM }, { v: [10, 13, 11], c: MAIL_RED },
  { v: [11, 13, 12], c: MAIL_RED }, { v: [12, 13, 9], c: CREAM },
  { v: [14, 15, 16, 17], c: MAIL_RED }, { v: [18, 21, 20, 19], c: MAIL_RED },
  { v: [23, 22, 25, 24], c: CREAM },
  { v: [26, 27, 28, 29], c: MAIL_RED },
  { v: [30, 31, 32, 33], c: '#223140' },
];

const PlaneRenderer = {
  draw(ctx, plane, sky, time) {
    const fwd = plane.forward();
    // Plane basis in world space: right and up, rolled by the bank angle.
    let right = { x: -fwd.z, y: 0, z: fwd.x };
    const rl = Math.hypot(right.x, right.z) || 1;
    right = { x: right.x / rl, y: 0, z: right.z / rl };
    let up = {
      x: right.y * fwd.z - right.z * fwd.y,
      y: right.z * fwd.x - right.x * fwd.z,
      z: right.x * fwd.y - right.y * fwd.x,
    };
    const cr = Math.cos(plane.roll);
    const sr = Math.sin(plane.roll);
    const r2 = {
      x: right.x * cr - up.x * sr,
      y: right.y * cr - up.y * sr,
      z: right.z * cr - up.z * sr,
    };
    const u2 = {
      x: right.x * sr + up.x * cr,
      y: right.y * sr + up.y * cr,
      z: right.z * sr + up.z * cr,
    };
    right = r2;
    up = u2;

    // Buffet shake from a stall or damage, straight into the model.
    const sh = plane.shake * 0.05;
    const ox = plane.pos.x + (Math.random() - 0.5) * sh;
    const oy = plane.pos.y + (Math.random() - 0.5) * sh;
    const oz = plane.pos.z + (Math.random() - 0.5) * sh;

    const toWorld = (v) => ({
      x: ox + right.x * v[0] + up.x * v[1] - fwd.x * v[2],
      y: oy + right.y * v[0] + up.y * v[1] - fwd.y * v[2],
      z: oz + right.z * v[0] + up.z * v[1] - fwd.z * v[2],
    });
    const world = PLANE_VERTICES.map(toWorld);
    const proj = world.map((p) => Camera.project(p));
    if (proj.some((p) => !p)) return;

    const sun = SKIES[sky].sunDir;
    const faces = PLANE_FACES.map((f) => {
      const pts = f.v.map((i) => world[i]);
      const ux = pts[1].x - pts[0].x, uy = pts[1].y - pts[0].y, uz = pts[1].z - pts[0].z;
      const vx = pts[2].x - pts[0].x, vy = pts[2].y - pts[0].y, vz = pts[2].z - pts[0].z;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const light = 0.6 + 0.4 * Math.max(0, nx * sun.x + ny * sun.y + nz * sun.z);
      const depth = f.v.reduce((s, i) => s + proj[i].z, 0) / f.v.length;
      return { f, light, depth };
    }).sort((a, b) => b.depth - a.depth);

    for (const { f, light } of faces) {
      ctx.fillStyle = shadeHex(f.c, light);
      ctx.beginPath();
      ctx.moveTo(proj[f.v[0]].x, proj[f.v[0]].y);
      for (let i = 1; i < f.v.length; i++) ctx.lineTo(proj[f.v[i]].x, proj[f.v[i]].y);
      ctx.closePath();
      ctx.fill();
    }

    // Gear legs and wheels.
    ctx.strokeStyle = '#2c2c30';
    for (const s of [1, -1]) {
      const hip = Camera.project(toWorld([0.5 * s, -0.3, -0.5]));
      const wheel = Camera.project(toWorld([0.62 * s, -0.84, -0.5]));
      if (!hip || !wheel) continue;
      ctx.lineWidth = Math.max(1.4, wheel.scale * 0.09);
      ctx.beginPath();
      ctx.moveTo(hip.x, hip.y);
      ctx.lineTo(wheel.x, wheel.y);
      ctx.stroke();
      ctx.fillStyle = '#17181a';
      ctx.beginPath();
      ctx.arc(wheel.x, wheel.y, Math.max(1.6, wheel.scale * 0.27), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8f96a0';
      ctx.beginPath();
      ctx.arc(wheel.x, wheel.y, Math.max(0.7, wheel.scale * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }

    // Wingtip lamps: port red, starboard green, brighter after dark.
    const lampAlpha = sky === 'day' ? 0.55 : 0.95;
    const lampL = proj[19];
    const lampR = proj[15];
    ctx.fillStyle = `rgba(255,70,50,${lampAlpha})`;
    ctx.beginPath(); ctx.arc(lampL.x, lampL.y, Math.max(1.4, lampL.scale * 0.07), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(70,255,120,${lampAlpha})`;
    ctx.beginPath(); ctx.arc(lampR.x, lampR.y, Math.max(1.4, lampR.scale * 0.07), 0, Math.PI * 2); ctx.fill();

    // The propeller, on the nose: two blade streaks and the faintest
    // hint of a disc. From behind, a real propeller is nearly invisible;
    // a solid disc reads as a bubble, so it is not drawn.
    const noseC = toWorld([0, 0.02, -3.02]);
    const spinning = plane.throttle > 0.02 || plane.speed > 3;
    const bladeAngle = spinning ? time * (6 + plane.throttle * 55) : 0.6;
    const c0 = Camera.project(noseC);
    if (c0) {
      ctx.strokeStyle = spinning ? 'rgba(24,24,28,0.32)' : '#242428';
      for (const s of [0, Math.PI]) {
        const tip = Camera.project(toWorld([
          Math.cos(bladeAngle + s) * 1.0,
          0.02 + Math.sin(bladeAngle + s) * 1.0,
          -3.02,
        ]));
        if (!tip) continue;
        ctx.lineWidth = Math.max(1.4, tip.scale * 0.11);
        ctx.beginPath();
        ctx.moveTo(c0.x, c0.y);
        ctx.lineTo(tip.x, tip.y);
        ctx.stroke();
      }
    }
  },
};
