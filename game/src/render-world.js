// render-world.js — draws the valley from the chase camera.
//
// One job: everything that is not the aeroplane or the instruments — sky,
// sun and clouds, the patchwork ground with its river, the home runway
// with its lights, the town, the trees, and the golden rings of the
// course. A small software 3D pipeline: basis vectors, perspective
// projection, painter's algorithm. No libraries, just canvas.

'use strict';

const SKIES = {
  day: {
    top: '#2e6cb5', mid: '#7db3dd', horizon: '#d9ecf7', fog: '#d9ecf7',
    sun: '#fff2c0', sunDir: { x: -0.45, y: 0.62, z: -0.64 }, cloud: '#ffffff',
    tint: null, tintAmt: 0,
  },
  storm: {
    top: '#4c5a68', mid: '#84919d', horizon: '#c9ced1', fog: '#c9ced1',
    sun: '#e6e1cd', sunDir: { x: -0.3, y: 0.4, z: -0.86 }, cloud: '#dde2e6',
    tint: '#5a6068', tintAmt: 0.28,
  },
  dusk: {
    top: '#25315f', mid: '#71456e', horizon: '#f49a52', fog: '#cf8850',
    sun: '#ff9448', sunDir: { x: -0.88, y: 0.1, z: -0.3 }, cloud: '#f7c8a0',
    tint: '#40260f', tintAmt: 0.16,
  },
};

function hexRgb(hex) {
  // Accepts '#rrggbb' and the 'rgb(r,g,b)' strings shadeHex/mixHex return,
  // so colours can be chained through both without going invalid.
  if (hex.charAt(0) !== '#') {
    return hex
      .slice(hex.indexOf('(') + 1, hex.indexOf(')'))
      .split(',')
      .map((s) => parseInt(s, 10));
  }
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function mixHex(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

function shadeHex(hex, f) {
  const c = hexRgb(hex);
  const r = Math.max(0, Math.min(255, Math.round(c[0] * f)));
  const g = Math.max(0, Math.min(255, Math.round(c[1] * f)));
  const b = Math.max(0, Math.min(255, Math.round(c[2] * f)));
  return `rgb(${r},${g},${b})`;
}

const Camera = {
  pos: { x: 0, y: 20, z: 430 },
  yaw: 0,
  pitch: 0,
  fwd: { x: 0, y: 0, z: -1 },
  right: { x: 1, y: 0, z: 0 },
  up: { x: 0, y: 1, z: 0 },
  f: 600,
  w: 1280,
  h: 800,

  update(plane, dt, orbiting, time) {
    if (orbiting) {
      const a = time * 0.07;
      this.pos = {
        x: plane.pos.x + Math.sin(a) * 25,
        y: plane.pos.y + 6.5,
        z: plane.pos.z + Math.cos(a) * 25,
      };
      this.yaw = a + Math.PI;
      this.pitch = -0.04;
    } else {
      // Chase: settle behind and above, looking where she is going.
      let dy = plane.heading - this.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      const k = 1 - Math.exp(-dt * 4.2);
      this.yaw += dy * k;
      this.pitch += (plane.pitch * 0.72 - this.pitch) * (1 - Math.exp(-dt * 5));
      const back = {
        x: Math.sin(this.yaw) * Math.cos(this.pitch * 0.55),
        y: Math.sin(this.pitch * 0.55),
        z: -Math.cos(this.yaw) * Math.cos(this.pitch * 0.55),
      };
      const want = {
        x: plane.pos.x - back.x * 10.5,
        y: plane.pos.y - back.y * 10.5 + 2.7,
        z: plane.pos.z - back.z * 10.5,
      };
      const kp = 1 - Math.exp(-dt * 9);
      this.pos.x += (want.x - this.pos.x) * kp;
      this.pos.y += (want.y - this.pos.y) * kp;
      this.pos.z += (want.z - this.pos.z) * kp;
      // Never let the camera sink into the hillside it is chasing over.
      const minY = World.heightAt(this.pos.x, this.pos.z) + 2.2;
      if (this.pos.y < minY) this.pos.y = minY;
    }
    const cp = Math.cos(this.pitch);
    this.fwd = { x: Math.sin(this.yaw) * cp, y: Math.sin(this.pitch), z: -Math.cos(this.yaw) * cp };
    let right = { x: -this.fwd.z, y: 0, z: this.fwd.x };
    const rl = Math.hypot(right.x, right.z) || 1;
    right = { x: right.x / rl, y: 0, z: right.z / rl };
    let up = {
      x: right.y * this.fwd.z - right.z * this.fwd.y,
      y: right.z * this.fwd.x - right.x * this.fwd.z,
      z: right.x * this.fwd.y - right.y * this.fwd.x,
    };
    // Lean the horizon a little with the plane's bank, so turns feel flown.
    if (!orbiting && plane) {
      const a = -plane.roll * 0.38;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const nr = {
        x: right.x * ca + up.x * sa,
        y: right.y * ca + up.y * sa,
        z: right.z * ca + up.z * sa,
      };
      up = {
        x: up.x * ca - right.x * sa,
        y: up.y * ca - right.y * sa,
        z: up.z * ca - right.z * sa,
      };
      right = nr;
    }
    this.right = right;
    this.up = up;
  },

  project(p) {
    const dx = p.x - this.pos.x;
    const dy = p.y - this.pos.y;
    const dz = p.z - this.pos.z;
    const cz = dx * this.fwd.x + dy * this.fwd.y + dz * this.fwd.z;
    if (cz < 0.6) return null;
    const cx = dx * this.right.x + dy * this.right.y + dz * this.right.z;
    const cy = dx * this.up.x + dy * this.up.y + dz * this.up.z;
    return {
      x: this.w / 2 + (cx * this.f) / cz,
      y: this.h / 2 - (cy * this.f) / cz,
      z: cz,
      scale: this.f / cz,
    };
  },
};

const FIELD_COLORS = ['#77a24b', '#8fae4e', '#a9a254', '#679a44'];

const WorldRenderer = {
  draw(ctx, view) {
    const { plane, sky, time } = view;
    const pal = SKIES[sky];
    const W = Camera.w;
    const H = Camera.h;

    this._sky(ctx, pal, W, H, time);
    this._terrain(ctx, pal, plane);
    this._runway(ctx, pal, view);
    this._trees(ctx, pal, plane);
    this._buildings(ctx, pal, plane, sky);
    this._rings(ctx, view);
    if (view.shadow) this._planeShadow(ctx, plane);
  },

  _sky(ctx, pal, W, H, time) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, pal.top);
    g.addColorStop(0.55, pal.mid);
    g.addColorStop(0.78, pal.horizon);
    g.addColorStop(1, pal.horizon);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // The sun, far away in its direction.
    const sunP = Camera.project({
      x: Camera.pos.x + pal.sunDir.x * 4200,
      y: Camera.pos.y + pal.sunDir.y * 4200,
      z: Camera.pos.z + pal.sunDir.z * 4200,
    });
    if (sunP) {
      const r = 120;
      const rg = ctx.createRadialGradient(sunP.x, sunP.y, 4, sunP.x, sunP.y, r);
      rg.addColorStop(0, pal.sun);
      rg.addColorStop(0.25, pal.sun + 'cc');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(sunP.x, sunP.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Clouds: soft triple-ellipses drifting slowly east.
    for (const c of World.clouds) {
      const x = ((((c.x + time * 1.6 + 3000) % 6000) + 6000) % 6000) - 3000;
      const p = Camera.project({ x, y: c.y, z: c.z });
      if (!p || p.z > 4200) continue;
      const r = c.r * p.scale;
      if (r < 3) continue;
      ctx.fillStyle = pal.cloud;
      ctx.globalAlpha = 0.5 + c.shade * 0.3;
      for (const [ox, oy, s] of [[0, 0, 1], [-0.55, 0.12, 0.66], [0.55, 0.1, 0.72]]) {
        ctx.beginPath();
        ctx.ellipse(p.x + ox * r, p.y + oy * r * 0.4, r * s, r * 0.34 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  },

  _terrain(ctx, pal, plane) {
    const CELL = 100;
    const RADIUS = 25;
    const cx0 = Math.floor(plane.pos.x / CELL);
    const cz0 = Math.floor(plane.pos.z / CELL);
    const quads = [];
    for (let ix = cx0 - RADIUS; ix < cx0 + RADIUS; ix++) {
      for (let iz = cz0 - RADIUS; iz < cz0 + RADIUS; iz++) {
        const x0 = ix * CELL;
        const z0 = iz * CELL;
        const cxp = x0 + CELL / 2;
        const czp = z0 + CELL / 2;
        const dx = cxp - Camera.pos.x;
        const dz = czp - Camera.pos.z;
        const depth = Math.hypot(dx, dz);
        if (depth > 3300) continue;
        const type = World.typeAt(cxp, czp);
        quads.push({ x0, z0, type, depth, cxp, czp });
      }
    }
    quads.sort((a, b) => b.depth - a.depth);
    for (const q of quads) {
      const yBase = q.type.kind === 'water' ? 2.3 : null;
      const corners = [
        { x: q.x0, z: q.z0 },
        { x: q.x0 + CELL, z: q.z0 },
        { x: q.x0 + CELL, z: q.z0 + CELL },
        { x: q.x0, z: q.z0 + CELL },
      ].map((c) => {
        const y = yBase !== null ? yBase : World.heightAt(c.x, c.z);
        return Camera.project({ x: c.x, y, z: c.z });
      });
      if (corners.some((p) => !p)) continue;
      let base;
      switch (q.type.kind) {
        case 'water': base = '#2f6f9f'; break;
        case 'forest': base = '#3e6d34'; break;
        case 'runway': base = '#5c5f63'; break;
        case 'town': base = '#9a8a72'; break;
        case 'rock': base = '#7d7468'; break;
        case 'snow': base = '#edf1f2'; break;
        default: base = FIELD_COLORS[q.type.patch % FIELD_COLORS.length];
      }
      const hC = yBase !== null ? 2.3 : World.heightAt(q.cxp, q.czp);
      const hE = yBase !== null ? 2.3 : World.heightAt(q.cxp + 100, q.czp);
      const light = Math.max(0.88, Math.min(1.05, 0.97 + (hC - hE) * 0.005));
      let color = shadeHex(base, light);
      if (pal.tintAmt) color = mixHex(color, pal.tint, pal.tintAmt);
      const fogT = Math.max(0, Math.min(1, (q.depth - 1500) / 2200)) * 0.5;
      if (fogT > 0.02) color = mixHex(color, pal.fog, fogT);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
      ctx.closePath();
      ctx.fill();
    }
  },

  _runway(ctx, pal, view) {
    const R = World.RUNWAY;
    const y = R.height + 0.18;
    const hw = R.width / 2;
    const hl = R.length / 2;
    const corners = [
      { x: R.x - hw, y, z: R.z - hl },
      { x: R.x + hw, y, z: R.z - hl },
      { x: R.x + hw, y, z: R.z + hl },
      { x: R.x - hw, y, z: R.z + hl },
    ].map((p) => Camera.project(p));
    if (corners.some((p) => !p)) return;
    ctx.fillStyle = pal.tintAmt ? mixHex('#4a4d52', pal.tint, pal.tintAmt) : '#4a4d52';
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    ctx.fill();

    // Centreline dashes.
    ctx.fillStyle = 'rgba(240,240,235,0.85)';
    for (let z = -hl + 30; z < hl - 20; z += 62) {
      const seg = [
        { x: R.x - 0.7, y, z },
        { x: R.x + 0.7, y, z },
        { x: R.x + 0.7, y, z: z + 22 },
        { x: R.x - 0.7, y, z: z + 22 },
      ].map((p) => Camera.project(p));
      if (seg.some((p) => !p)) continue;
      ctx.beginPath();
      ctx.moveTo(seg[0].x, seg[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(seg[i].x, seg[i].y);
      ctx.closePath();
      ctx.fill();
    }

    // Edge lights and PAPI boxes at the near threshold.
    const dusk = view.sky !== 'day';
    for (let z = -hl; z <= hl; z += 62) {
      for (const sx of [-1, 1]) {
        const p = Camera.project({ x: R.x + sx * (hw + 1.6), y: y + 0.4, z });
        if (!p) continue;
        ctx.fillStyle = dusk ? 'rgba(255,196,90,0.95)' : 'rgba(255,255,255,0.5)';
        const s = Math.max(1.2, Math.min(4, p.scale * 0.55));
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    if (view.papi) {
      // Four boxes left of the threshold the plane is approaching.
      const endZ = view.papi.end === 'north' ? -hl + 30 : hl - 30;
      for (let i = 0; i < 4; i++) {
        const p = Camera.project({ x: R.x - hw - 6 - i * 3.4, y: y + 0.8, z: endZ });
        if (!p) continue;
        const white = view.papi.whites > i;
        ctx.fillStyle = white ? '#f4f6ff' : '#e33f2f';
        const s = Math.max(2, Math.min(7, p.scale * 1.1));
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    }
  },

  _trees(ctx, pal, plane) {
    const CELL = 60;
    const RADIUS = 16;
    const cx0 = Math.floor(plane.pos.x / CELL);
    const cz0 = Math.floor(plane.pos.z / CELL);
    const trees = [];
    for (let ix = cx0 - RADIUS; ix < cx0 + RADIUS; ix++) {
      for (let iz = cz0 - RADIUS; iz < cz0 + RADIUS; iz++) {
        const t = World.treeAt(ix, iz);
        if (!t) continue;
        const depth = Math.hypot(t.x - Camera.pos.x, t.z - Camera.pos.z);
        if (depth > 1050) continue;
        trees.push({ ...t, depth });
      }
    }
    trees.sort((a, b) => b.depth - a.depth);
    for (const t of trees) {
      const gy = World.heightAt(t.x, t.z);
      const base = Camera.project({ x: t.x, y: gy, z: t.z });
      if (!base) continue;
      const hgt = 8.5 * t.size;
      const top = Camera.project({ x: t.x, y: gy + hgt, z: t.z });
      const mid = Camera.project({ x: t.x, y: gy + hgt * 0.55, z: t.z });
      if (!top || !mid) continue;
      const wBase = 3.4 * t.size * base.scale;
      const wMid = 2.2 * t.size * mid.scale;
      let color = shadeHex('#2f5d2a', 0.9 + (t.size - 0.8) * 0.2);
      if (pal.tintAmt) color = mixHex(color, pal.tint, pal.tintAmt);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(base.x - wBase, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.lineTo(base.x + wBase, base.y);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(mid.x - wMid, mid.y + (base.y - mid.y) * 0.4);
      ctx.lineTo(top.x, top.y - (top.y - mid.y) * 0.2);
      ctx.lineTo(mid.x + wMid, mid.y + (base.y - mid.y) * 0.4);
      ctx.closePath();
      ctx.fill();
    }
  },

  _buildings(ctx, pal, plane, sky) {
    const sorted = World.buildings
      .map((b) => ({ b, depth: Math.hypot(b.x - Camera.pos.x, b.z - Camera.pos.z) }))
      .filter((e) => e.depth < 2400)
      .sort((a, b) => b.depth - a.depth);
    for (const { b } of sorted) {
      const gy = World.heightAt(b.x, b.z);
      const hw = b.w / 2;
      const hd = b.d / 2;
      const c = [
        { x: b.x - hw, y: gy, z: b.z - hd }, { x: b.x + hw, y: gy, z: b.z - hd },
        { x: b.x + hw, y: gy, z: b.z + hd }, { x: b.x - hw, y: gy, z: b.z + hd },
        { x: b.x - hw, y: gy + b.h, z: b.z - hd }, { x: b.x + hw, y: gy + b.h, z: b.z - hd },
        { x: b.x + hw, y: gy + b.h, z: b.z + hd }, { x: b.x - hw, y: gy + b.h, z: b.z + hd },
      ].map((p) => Camera.project(p));
      if (c.some((p) => !p)) continue;
      const wall = mixHex('#b3a186', '#7d6c58', b.tone);
      const wallDark = shadeHex(wall, 0.72);
      const roof = mixHex('#6e4a3a', '#4c463c', b.tone);
      const faces = [
        { pts: [0, 1, 5, 4], color: wallDark },   // north
        { pts: [1, 2, 6, 5], color: wall },        // east
        { pts: [2, 3, 7, 6], color: wallDark },    // south
        { pts: [3, 0, 4, 7], color: wall },        // west
      ];
      for (const f of faces) {
        let col = f.color;
        if (pal.tintAmt) col = mixHex(col, pal.tint, pal.tintAmt);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(c[f.pts[0]].x, c[f.pts[0]].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(c[f.pts[i]].x, c[f.pts[i]].y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = pal.tintAmt ? mixHex(roof, pal.tint, pal.tintAmt) : roof;
      ctx.beginPath();
      ctx.moveTo(c[4].x, c[4].y);
      for (let i = 5; i < 8; i++) ctx.lineTo(c[i].x, c[i].y);
      ctx.closePath();
      ctx.fill();

      // Lit windows after dark, on whichever face looks at us.
      if (sky === 'dusk') {
        ctx.fillStyle = 'rgba(255,196,92,0.92)';
        for (let i = 0; i < 5; i++) {
          const u = hash2(b.x | 0, i * 7 + (b.z | 0));
          const v = hash2(i * 13 + (b.x | 0), b.z | 0);
          if (u < 0.35) continue;
          const fx = c[1].x + (c[2].x - c[1].x) * u;
          const fy = c[1].y + (c[2].y - c[1].y) * u + (c[5].y - c[1].y) * v * 0.7;
          ctx.fillRect(fx, fy, 2.4, 3.2);
        }
      }
    }
  },

  _rings(ctx, view) {
    const rings = view.rings || [];
    rings.forEach((ring, i) => {
      const state = i < view.ringsDone ? 'done' : i === view.ringsDone ? 'active' : 'next';
      if (state === 'done') return;
      const R = ring.radius;
      const n = { x: Math.sin(ring.heading), z: -Math.cos(ring.heading) };
      const u = { x: Math.cos(ring.heading), z: Math.sin(ring.heading) };
      const pts = [];
      for (let s = 0; s <= 26; s++) {
        const a = (s / 26) * Math.PI * 2;
        pts.push(Camera.project({
          x: ring.x + u.x * Math.cos(a) * R,
          y: ring.y + Math.sin(a) * R,
          z: ring.z + u.z * Math.cos(a) * R,
        }));
      }
      if (pts.some((p) => !p)) return;
      // A pillar of light under the active ring, so it can be found.
      if (state === 'active') {
        const gy = World.heightAt(ring.x, ring.z);
        const bot = Camera.project({ x: ring.x, y: gy, z: ring.z });
        const top = Camera.project({ x: ring.x, y: ring.y + 26, z: ring.z });
        if (bot && top) {
          const grad = ctx.createLinearGradient(0, top.y, 0, bot.y);
          grad.addColorStop(0, 'rgba(246,212,124,0.30)');
          grad.addColorStop(1, 'rgba(246,212,124,0)');
          ctx.fillStyle = grad;
          const wdt = Math.max(4, pts[0].scale * 2.2);
          ctx.fillRect(top.x - wdt / 2, top.y, wdt, bot.y - top.y);
        }
      }
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s].x, pts[s].y);
      ctx.closePath();
      if (state === 'active') {
        const pulse = 0.75 + 0.25 * Math.sin(view.time * 4);
        ctx.strokeStyle = `rgba(246,212,124,${pulse})`;
        ctx.lineWidth = Math.max(3, Math.min(10, pts[0].scale * 0.85));
        ctx.shadowColor = 'rgba(246,212,124,0.8)';
        ctx.shadowBlur = 14;
      } else {
        ctx.strokeStyle = 'rgba(190,214,235,0.55)';
        ctx.lineWidth = Math.max(1.2, Math.min(4, pts[0].scale * 0.3));
        ctx.shadowBlur = 0;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    });
  },

  _planeShadow(ctx, plane) {
    const gy = World.heightAt(plane.pos.x, plane.pos.z);
    const p = Camera.project({ x: plane.pos.x, y: gy + 0.25, z: plane.pos.z });
    if (!p) return;
    const alt = plane.pos.y - gy;
    const alpha = Math.max(0, 0.34 - alt * 0.0016);
    if (alpha <= 0.01) return;
    const r = Math.max(4, Math.min(30, (30 - alt * 0.07) * p.scale * 0.62));
    ctx.fillStyle = `rgba(10,20,10,${alpha})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
  },
};
