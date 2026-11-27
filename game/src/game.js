// game.js — Cloudpost Courier, tied together.
//
// One job: the loop and the states. Title (the plane parked on her
// strip, the camera wandering around her), flying (physics substeps,
// wind and gusts, ring checks, the events the flight model reports),
// paused, and the two ways a sortie ends — a results card, or a wreck
// and a reason. Everything else lives in its own file; this one just
// introduces them to each other.

'use strict';

const Game = {
  canvas: null,
  ctx: null,
  state: 'title', // title | flying | paused | over
  plane: null,
  mission: null,
  selectedMission: 0,
  time: 0,
  lastTs: 0,
  msgTimer: 0,

  init() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    Camera.w = this.canvas.width;
    Camera.h = this.canvas.height;
    Camera.f = (Camera.h / 2) / Math.tan((31 * Math.PI) / 180);
    Input.attach(this.canvas);
    this.plane = createPlane();
    this.plane.reset(100);

    const buttons = document.querySelectorAll('.mission-btn');
    buttons.forEach((b) => {
      b.addEventListener('click', () => {
        buttons.forEach((x) => x.classList.remove('selected'));
        b.classList.add('selected');
        this.selectedMission = Number(b.dataset.mission);
      });
    });
    document.getElementById('start-btn').addEventListener('click', () => {
      SoundEngine.ensure();
      this.startMission(this.selectedMission);
    });
    window.addEventListener('blur', () => {
      if (this.state === 'flying') this.state = 'paused';
    });

    window.Cloudpost = {
      start: (i) => this.startMission(i),
      teleport: (s) => this._teleport(s),
      state: () => ({
        gameState: this.state,
        plane: {
          pos: { ...this.plane.pos },
          heading: this.plane.heading,
          pitch: this.plane.pitch,
          roll: this.plane.roll,
          speed: this.plane.speed,
          throttle: this.plane.throttle,
          fuel: this.plane.fuel,
          damage: this.plane.damage,
          onGround: this.plane.onGround,
        },
        ringsDone: this.mission ? this.mission.ringsDone : 0,
        finished: this.mission ? this.mission.finished : false,
      }),
    };

    requestAnimationFrame((ts) => this._frame(ts));
  },

  startMission(index) {
    this.mission = Mission.create(index);
    this.plane.reset(this.mission.def.fuel);
    this.state = 'flying';
    document.getElementById('title-screen').style.display = 'none';
    this.showMessage(this.mission.def.name, 2400);
  },

  backToTitle() {
    this.state = 'title';
    this.mission = null;
    this.plane.reset(100);
    document.getElementById('title-screen').style.display = 'flex';
  },

  _teleport(s) {
    const p = this.plane;
    if (s.x !== undefined) p.pos.x = s.x;
    if (s.y !== undefined) p.pos.y = s.y;
    if (s.z !== undefined) p.pos.z = s.z;
    if (s.heading !== undefined) p.heading = (s.heading * Math.PI) / 180;
    if (s.pitch !== undefined) p.pitch = (s.pitch * Math.PI) / 180;
    if (s.roll !== undefined) p.roll = (s.roll * Math.PI) / 180;
    if (s.speed !== undefined) p.speed = s.speed;
    if (s.throttle !== undefined) p.throttle = s.throttle;
    p.onGround = false;
    Camera.yaw = p.heading;
    Camera.pitch = p.pitch * 0.72;
    Camera.pos = {
      x: p.pos.x - Math.sin(p.heading) * 10.5,
      y: p.pos.y + 3.1,
      z: p.pos.z + Math.cos(p.heading) * 10.5,
    };
  },

  showMessage(text, ms) {
    const el = document.getElementById('flight-message');
    el.textContent = text;
    el.style.opacity = '1';
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => {
      el.style.opacity = '0';
    }, ms || 2600);
  },

  _frame(ts) {
    requestAnimationFrame((t) => this._frame(t));
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000 || 0.016);
    this.lastTs = ts;
    if (this.state !== 'paused') this.time += dt;

    if (Input.mutePressed) {
      Input.mutePressed = false;
      SoundEngine.setMuted(!SoundEngine.muted);
    }
    if (Input.pausePressed) {
      Input.pausePressed = false;
      if (this.state === 'flying') this.state = 'paused';
      else if (this.state === 'paused') this.state = 'flying';
    }
    if (Input.restartPressed) {
      Input.restartPressed = false;
      if (this.state === 'over' || this.state === 'paused') {
        SoundEngine.ensure();
        this.startMission(this.mission ? this.mission.defIndex : this.selectedMission);
      }
    }
    if (this.state === 'over' && this._enterPressed()) this.backToTitle();

    if (this.state === 'flying') this._fly(dt);

    this._render();
    SoundEngine.update(
      this.plane.throttle,
      this.plane.speed,
      this.state === 'flying' && !this.plane.engineOut && !this.plane.crashed,
    );
  },

  _enterPressed() {
    // Enter returns to the title after a sortie; tracked via a key latch.
    return !!Input._keys.Enter;
  },

  _fly(dt) {
    const plane = this.plane;
    const mission = this.mission;
    const def = mission.def;
    const t = this.time;
    const env = {
      windX: def.wind.x + Math.sin(t * 0.43) * def.wind.gust * 0.5,
      windZ: def.wind.z + Math.cos(t * 0.31) * def.wind.gust * 0.4,
      gustY: (Math.sin(t * 1.7) + Math.sin(t * 2.9) * 0.6) * def.wind.gust * 0.32,
    };
    const ctl = {
      ...Input.stick(),
      throttleUp: Input.throttleUp,
      throttleDown: Input.throttleDown,
      brake: Input.brake,
    };
    const prevPos = { ...plane.pos };
    const sub = 2;
    for (let i = 0; i < sub; i++) plane.update(dt / sub, ctl, env);

    if (mission.startedAt !== null && !mission.finished) {
      mission.elapsed += dt;
    }

    if (Mission.checkRing(mission, prevPos, plane.pos)) {
      Mission.onRingPassed(mission);
      SoundEngine.chime();
      if (Mission.allRingsDone(mission)) {
        this.showMessage('All rings flown — bring her home', 3000);
      } else {
        this.showMessage(`Ring ${mission.ringsDone} of ${def.rings.length}`, 1500);
      }
    }

    for (const ev of plane.events.splice(0)) {
      const note = Mission.onPlaneEvent(mission, ev, plane, t);
      if (ev.type === 'liftoff') {
        this.showMessage('Airborne — the post is away!', 2200);
      } else if (ev.type === 'touchdown') {
        SoundEngine.thud(ev.quality === 'smooth' ? 1 : ev.quality === 'firm' ? 2.4 : 3.6);
        if (ev.quality === 'smooth') this.showMessage('Greased it on. Lovely.', 2400);
        else if (ev.quality === 'firm') this.showMessage('Firm arrival — she felt that one.', 2400);
        else if (ev.quality === 'bounced') this.showMessage('Bounced! Settle her down gently.', 2400);
        else if (ev.quality === 'field') this.showMessage('Down in a field. Rough, but down.', 2400);
      } else if (note === 'not-finished') {
        this.showMessage("The post isn't delivered yet — take off again when ready.", 3200);
      } else if (note === 'complete') {
        this.state = 'over';
        SoundEngine.fanfare();
      } else if (note === 'crash') {
        this.state = 'over';
        SoundEngine.thud(5);
      }
    }
    if (plane.crashed && !mission.finished) {
      Mission.onPlaneEvent(mission, { type: 'crash', reason: 'The aeroplane is broken.' }, plane, t);
      this.state = 'over';
    }
  },

  _targetInfo() {
    if (!this.mission) return null;
    const ring = Mission.currentRing(this.mission);
    if (ring) {
      return {
        x: ring.x, y: ring.y, z: ring.z,
        label: `RING ${this.mission.nextRing + 1}`,
        ring,
      };
    }
    return { x: World.RUNWAY.x, y: World.RUNWAY.height, z: 0, label: 'RUNWAY', ring: null };
  },

  _papiInfo() {
    const plane = this.plane;
    if (plane.onGround || !this.mission || !Mission.allRingsDone(this.mission)) return null;
    const R = World.RUNWAY;
    if (Math.abs(plane.pos.x - R.x) > 300) return null;
    let end = null;
    let dist = 0;
    const hdgDeg = ((plane.heading * 180) / Math.PI % 360 + 360) % 360;
    if (plane.pos.z < -R.length / 2 && Math.abs(hdgDeg - 180) < 45) {
      end = 'north';
      dist = -R.length / 2 - plane.pos.z;
    } else if (plane.pos.z > R.length / 2 && (hdgDeg < 45 || hdgDeg > 315)) {
      end = 'south';
      dist = plane.pos.z - R.length / 2;
    }
    if (!end || dist > 1600) return null;
    const glideY = R.height + Math.tan((3 * Math.PI) / 180) * dist;
    const dy = plane.pos.y - glideY;
    const whites = dy > 25 ? 4 : dy > 8 ? 3 : dy > -8 ? 2 : dy > -25 ? 1 : 0;
    return { end, whites };
  },

  _render() {
    const ctx = this.ctx;
    const plane = this.plane;
    const orbiting = this.state === 'title';
    const sky = this.mission ? this.mission.def.sky : 'day';
    Camera.update(plane, 0.016, orbiting, this.time);

    const target = this._targetInfo();
    WorldRenderer.draw(ctx, {
      plane,
      sky,
      time: this.time,
      rings: this.mission ? this.mission.def.rings : [],
      ringsDone: this.mission ? this.mission.ringsDone : 0,
      papi: this._papiInfo(),
      shadow: true,
    });
    PlaneRenderer.draw(ctx, plane, sky, this.time);

    if (this.state === 'flying' || this.state === 'paused') {
      let onCourse = false;
      if (target) {
        const bearing = Math.atan2(target.x - plane.pos.x, -(target.z - plane.pos.z));
        let rel = bearing - plane.heading;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        onCourse = Math.abs(rel) < 0.21;
      }
      HUD.draw(ctx, Camera.w, Camera.h, {
        plane,
        mission: this.mission,
        target,
        elapsed: this.mission.elapsed,
        time: this.time,
        onCourse,
      });
    }
    if (this.state === 'paused') {
      ctx.fillStyle = 'rgba(5,10,18,0.45)';
      ctx.fillRect(0, 0, Camera.w, Camera.h);
      ctx.fillStyle = '#f6d47c';
      ctx.font = '44px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', Camera.w / 2, Camera.h / 2);
      ctx.font = '17px Georgia, serif';
      ctx.fillStyle = '#e8ddc0';
      ctx.fillText('P to fly on · R to start the sortie over', Camera.w / 2, Camera.h / 2 + 36);
      ctx.textAlign = 'left';
    }
    if (this.state === 'over') this._resultsCard(ctx);
  },

  _resultsCard(ctx) {
    const m = this.mission;
    const r = m.result;
    const W = Camera.w;
    const H = Camera.h;
    ctx.fillStyle = 'rgba(5,10,18,0.55)';
    ctx.fillRect(0, 0, W, H);
    const cw = 520;
    const ch = r.crashed ? 250 : 330;
    const x = (W - cw) / 2;
    const y = (H - ch) / 2 - 30;
    ctx.fillStyle = 'rgba(10,22,36,0.92)';
    ctx.strokeStyle = '#c8a24a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, cw, ch, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    if (r.crashed) {
      ctx.fillStyle = '#ff5a4e';
      ctx.font = '30px Georgia, serif';
      ctx.fillText('The post did not get through', W / 2, y + 52);
      ctx.fillStyle = '#e8ddc0';
      ctx.font = '16.5px Georgia, serif';
      ctx.fillText(r.reason, W / 2, y + 92, cw - 60);
      ctx.fillStyle = '#9fb6cc';
      ctx.font = '15px Georgia, serif';
      ctx.fillText(`Rings flown: ${m.ringsDone} of ${m.def.rings.length} · Score so far: ${m.score}`, W / 2, y + 132);
    } else {
      ctx.fillStyle = '#f6d47c';
      ctx.font = '30px Georgia, serif';
      ctx.fillText('Post delivered', W / 2, y + 50);
      ctx.font = '26px Georgia, serif';
      ctx.fillStyle = '#f6c453';
      ctx.fillText('★'.repeat(r.stars) + '☆'.repeat(3 - r.stars), W / 2, y + 86);
      ctx.font = '16px Georgia, serif';
      ctx.fillStyle = '#e8ddc0';
      const lines = [
        `Rings: ${m.ringsDone} × 100`,
        `Landing (${r.quality}${r.onRunway ? '' : ', in a field'}): ${r.landingPoints}`,
        `Fuel left in the tank: +${r.fuelBonus}`,
        `Under par: +${r.timeBonus}`,
        `Damage taken: −${Math.round(this.plane.damage) * 3}`,
        `Time: ${Math.floor(m.elapsed / 60)}:${String(Math.floor(m.elapsed % 60)).padStart(2, '0')}`,
      ];
      lines.forEach((line, i) => ctx.fillText(line, W / 2, y + 124 + i * 26));
      ctx.fillStyle = '#f6d47c';
      ctx.font = '21px Georgia, serif';
      ctx.fillText(`Total: ${r.score} points`, W / 2, y + 124 + lines.length * 26 + 8);
    }
    ctx.fillStyle = '#9fb6cc';
    ctx.font = '14.5px Georgia, serif';
    ctx.fillText('R — fly it again · Enter — back to the title', W / 2, y + ch - 18);
    ctx.textAlign = 'left';
  },
};

window.addEventListener('DOMContentLoaded', () => Game.init());
