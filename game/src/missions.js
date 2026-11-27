// missions.js — the post runs.
//
// One job: what a sortie asks of the pilot. Three missions over the same
// valley — a calm circuit to learn it, a crosswind run against the fuel
// gauge, and a dusk delivery that ends with a landing worth judging.
// A mission is a line of golden rings to fly through, in order, and then
// a landing back on the home strip. Rings, wind, fuel and scoring all
// live here; the aeroplane and the valley live elsewhere.

'use strict';

function deg(d) {
  return (d * Math.PI) / 180;
}

function ring(x, y, z, headingDeg) {
  return { x, y, z, heading: deg(headingDeg), radius: 9.5 };
}

const MISSION_DEFS = [
  {
    name: 'Valley Circuit',
    sub: 'Six rings, calm air, then bring her home.',
    sky: 'day',
    wind: { x: 0.6, z: 0.2, gust: 0.25 },
    fuel: 100,
    parSeconds: 300,
    rings: [
      ring(300, 140, -620, 350),
      ring(-520, 175, -1150, 285),
      ring(-1020, 150, -300, 195),
      ring(-620, 125, 620, 130),
      ring(430, 165, 860, 55),
      ring(90, 120, 60, 175),
    ],
  },
  {
    name: 'Storm Post',
    sub: 'Eight rings in a crosswind, and the fuel gauge is not joking.',
    sky: 'storm',
    wind: { x: -6.5, z: 1.5, gust: 2.3 },
    fuel: 74,
    parSeconds: 380,
    rings: [
      ring(520, 190, -780, 20),
      ring(-150, 235, -1420, 300),
      ring(-1180, 205, -780, 230),
      ring(-980, 150, 420, 160),
      ring(-250, 185, 1180, 95),
      ring(700, 215, 980, 40),
      ring(980, 160, -60, 300),
      ring(120, 130, -260, 185),
    ],
  },
  {
    name: 'Dusk Delivery',
    sub: 'Five rings at last light, one of them low over the river.',
    sky: 'dusk',
    wind: { x: 1.5, z: 0.5, gust: 0.6 },
    fuel: 88,
    parSeconds: 300,
    rings: [
      ring(-567, 60, -700, 355),
      ring(350, 150, -1050, 65),
      ring(880, 185, -350, 130),
      ring(620, 120, 560, 215),
      ring(-60, 105, 240, 180),
    ],
  },
];

const Mission = {
  create(defIndex) {
    const def = MISSION_DEFS[defIndex];
    return {
      def,
      defIndex,
      nextRing: 0,
      ringsDone: 0,
      score: 0,
      startedAt: null,
      elapsed: 0,
      airborneOnce: false,
      lastTouchdown: null,
      finished: false,
      result: null,
    };
  },

  allRingsDone(state) {
    return state.nextRing >= state.def.rings.length;
  },

  currentRing(state) {
    return this.allRingsDone(state) ? null : state.def.rings[state.nextRing];
  },

  objectiveText(state) {
    if (state.finished) return 'Post delivered.';
    if (!this.allRingsDone(state)) {
      return `Fly the golden rings — ${state.ringsDone} of ${state.def.rings.length}`;
    }
    return 'All rings flown — land on the home runway';
  },

  // Crossing test: did the plane pass through the active ring this step?
  checkRing(state, prevPos, pos) {
    const r = this.currentRing(state);
    if (!r || state.finished) return false;
    const nx = Math.sin(r.heading);
    const nz = -Math.cos(r.heading);
    const d0 = (prevPos.x - r.x) * nx + (prevPos.z - r.z) * nz;
    const d1 = (pos.x - r.x) * nx + (pos.z - r.z) * nz;
    if (d0 === d1 || Math.sign(d0) === Math.sign(d1)) return false;
    const px = pos.x - r.x - nx * d1;
    const py = pos.y - r.y;
    const pz = pos.z - r.z - nz * d1;
    return Math.hypot(px, py, pz) <= r.radius + 1.5;
  },

  onRingPassed(state) {
    state.ringsDone += 1;
    state.nextRing += 1;
    state.score += 100;
  },

  // Fold a flight-model event into the mission. Returns a note for the
  // pilot ('smooth', 'firm', ...) or null.
  onPlaneEvent(state, ev, plane, now) {
    if (state.startedAt === null && ev.type === 'liftoff') {
      state.startedAt = now;
    }
    if (ev.type === 'liftoff') {
      state.airborneOnce = true;
      return null;
    }
    if (ev.type === 'touchdown') {
      state.lastTouchdown = ev;
      return ev.quality;
    }
    if (ev.type === 'crash') {
      state.finished = true;
      state.result = { crashed: true, reason: ev.reason, stars: 0 };
      return 'crash';
    }
    if (ev.type === 'stopped' && state.airborneOnce && !state.finished) {
      if (!this.allRingsDone(state)) return 'not-finished';
      state.finished = true;
      const q = state.lastTouchdown ? state.lastTouchdown.quality : 'firm';
      let landingPoints = 40;
      if (ev.onRunway) {
        landingPoints = q === 'smooth' ? 300 : q === 'firm' ? 180 : q === 'bounced' ? 90 : 120;
      }
      const fuelBonus = Math.round(plane.fuel) * 2;
      const timeBonus = Math.max(0, Math.min(150, Math.round(state.def.parSeconds - state.elapsed)));
      state.score += landingPoints + fuelBonus + timeBonus - Math.round(plane.damage) * 3;
      const max =
        state.def.rings.length * 100 + 300 + state.def.fuel * 2 + 150;
      const ratio = state.score / max;
      const stars = ratio >= 0.72 ? 3 : ratio >= 0.48 ? 2 : 1;
      state.result = {
        crashed: false,
        onRunway: ev.onRunway,
        quality: q,
        landingPoints,
        fuelBonus,
        timeBonus,
        stars,
        score: state.score,
      };
      return 'complete';
    }
    return null;
  },
};
