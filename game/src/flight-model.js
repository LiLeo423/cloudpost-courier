// flight-model.js — how the little mail plane flies.
//
// One job: the aeroplane. A forgiving but honest kinematic model: throttle
// discipline matters because drag and climb eat speed, speed matters
// because below the stall the wing gives up and the nose drops, banks
// turn you in proportion to how brave they are, and every arrival is
// judged by how hard it meets the ground. Fuel burns faster the harder
// the engine works; damage is remembered.

'use strict';

const STALL_SPEED = 15;      // m/s, below this the wing stops holding
const ROTATE_SPEED = 16.5;   // m/s, she will fly if the nose is up
const GEAR_HEIGHT = 1.1;     // metres from plane origin to the wheels

function createPlane() {
  return {
    pos: { x: 0, y: 0, z: 0 },
    heading: 0,        // radians, 0 = north, + = turning right
    pitch: 0,          // radians, + = nose up
    roll: 0,           // radians, + = banked right
    speed: 0,          // m/s along the flight path
    verticalSpeed: 0,  // m/s, + = climbing
    throttle: 0,       // 0..1
    fuel: 100,
    damage: 0,         // 0..100
    onGround: true,
    stalled: false,
    engineOut: false,
    crashed: false,
    shake: 0,
    _extraVy: 0,       // leftover bounce velocity after a firm arrival
    _stopReported: false,
    events: [],        // game.js drains these: liftoff, touchdown, stopped, crash

    reset(fuel) {
      this.pos = { x: 0, y: World.RUNWAY.height + GEAR_HEIGHT, z: 395 };
      this.heading = 0;
      this.pitch = 0;
      this.roll = 0;
      this.speed = 0;
      this.verticalSpeed = 0;
      this.throttle = 0;
      this.fuel = fuel;
      this.damage = 0;
      this.onGround = true;
      this.stalled = false;
      this.engineOut = false;
      this.crashed = false;
      this.shake = 0;
      this._extraVy = 0;
      this._smPitch = 0;
      this._smRoll = 0;
      this._stopReported = false;
      this.events = [];
    },

    forward() {
      const cp = Math.cos(this.pitch);
      return {
        x: Math.sin(this.heading) * cp,
        y: Math.sin(this.pitch),
        z: -Math.cos(this.heading) * cp,
      };
    },

    altitudeAGL() {
      return this.pos.y - World.heightAt(this.pos.x, this.pos.z);
    },

    update(dt, ctl, env) {
      if (this.crashed) return;
      const ev = this.events;

      // --- throttle and engine -------------------------------------------
      if (ctl.throttleUp) this.throttle += 0.55 * dt;
      if (ctl.throttleDown) this.throttle -= 0.75 * dt;
      this.throttle = Math.max(0, Math.min(1, this.throttle));
      this.engineOut = this.fuel <= 0;
      let throttleEff = this.engineOut ? 0 : this.throttle;
      if (this.damage > 70) throttleEff *= 1 - (this.damage - 70) / 90;
      if (!this.engineOut) {
        this.fuel = Math.max(0, this.fuel - dt * (0.13 + this.throttle * 0.75));
      }

      // --- attitude --------------------------------------------------------
      // Shape the stick before it reaches the airframe: a fast attack and
      // a slower release, plus a little expo, so a full-deflection key tap
      // does not snap the nose and wings around (standard sim practice).
      const kAtk = 1 - Math.exp(-dt / 0.07);
      const kRel = 1 - Math.exp(-dt / 0.11);
      this._smPitch += (ctl.pitch - this._smPitch) *
        (Math.abs(ctl.pitch) > Math.abs(this._smPitch) ? kAtk : kRel);
      this._smRoll += (ctl.roll - this._smRoll) *
        (Math.abs(ctl.roll) > Math.abs(this._smRoll) ? kAtk : kRel);
      const cmdPitch = this._smPitch * (0.8 + 0.2 * Math.abs(this._smPitch));
      const cmdRoll = this._smRoll * (0.8 + 0.2 * Math.abs(this._smRoll));

      const authority = Math.max(0.25, Math.min(1, this.speed / 18));
      if (this.onGround && this.speed < 12) {
        this.pitch = Math.max(0, this.pitch - 1.4 * dt); // the nose rests
      } else {
        this.pitch += cmdPitch * 0.85 * dt * authority;
        // Trimmed for a gentle cruise: hands off, she settles near level.
        if (Math.abs(cmdPitch) < 0.05 && !this.onGround) {
          this.pitch += (0.05 - this.pitch) * 0.4 * dt;
        }
      }
      this.pitch = Math.max(-0.5, Math.min(0.55, this.pitch));

      if (this.onGround) {
        // On the gear the wings stay level: roll input does nothing here,
        // any bank is damped straight back out.
        this.roll -= this.roll * Math.min(1, 10 * dt);
      } else {
        this.roll += cmdRoll * 1.7 * dt;
        // Dihedral stability: a light plane's wings gently level
        // themselves, always — strongly hands-off, weakly against a held
        // input — so in level flight she settles straight instead of
        // rocking from bank to bank, and a leftover bank bleeds away
        // instead of winding into a turn.
        const levelRate = Math.abs(cmdRoll) < 0.05 ? 1.15 : 0.3;
        this.roll -= this.roll * levelRate * dt;
      }
      this.roll = Math.max(-1.15, Math.min(1.15, this.roll));

      const lift = Math.max(0, Math.min(1.1, (this.speed - 5) / (STALL_SPEED - 5)));
      const turnRate =
        (9.81 * Math.tan(this.roll) / Math.max(this.speed, 11)) * Math.min(lift, 1) +
        ctl.rudder * 0.16 * authority;
      if (!this.onGround) this.heading += turnRate * dt;
      else this.heading += (ctl.rudder * 0.5) * dt * Math.min(1, this.speed / 9); // ground steering is rudder only

      // --- speed -----------------------------------------------------------
      const drag = 0.0016 * this.speed * this.speed + 0.85;
      let accel = throttleEff * 8.6 - drag - Math.sin(this.pitch) * 8.2 * Math.min(lift + 0.25, 1);
      if (this.onGround) accel -= this.speed * 0.06 + (ctl.brake ? 5.2 : 0.35);
      this.speed = Math.max(0, Math.min(64, this.speed + accel * dt));
      if (this.onGround && throttleEff === 0 && this.speed < 0.35) this.speed = 0;

      // --- flight path -------------------------------------------------------
      this.stalled = !this.onGround && this.speed < STALL_SPEED;
      if (this.stalled) {
        this.pitch -= 0.5 * dt * (1 - this.speed / STALL_SPEED); // the nose gives up
        this.shake = Math.min(1, this.shake + 3 * dt);
      } else {
        this.shake = Math.max(0, this.shake - 2.2 * dt);
      }
      const effPitch = this.pitch - (1 - Math.min(lift, 1)) * 0.38;
      let vy = Math.sin(effPitch) * this.speed;
      if (this.stalled) vy -= (STALL_SPEED - this.speed) * 0.55;
      vy += env.gustY || 0;
      if (!this.onGround && this._extraVy > 0) {
        vy += this._extraVy;
        this._extraVy = Math.max(0, this._extraVy - 6.5 * dt);
      }
      this.verticalSpeed = vy;

      const fwd = this.forward();
      this.pos.x += (fwd.x * this.speed + (env.windX || 0)) * dt;
      this.pos.z += (fwd.z * this.speed + (env.windZ || 0)) * dt;
      if (!this.onGround) this.pos.y += vy * dt;

      // --- the ground --------------------------------------------------------
      const groundHere = World.heightAt(this.pos.x, this.pos.z);
      const floorY = groundHere + GEAR_HEIGHT;
      if (this.onGround) {
        this.pos.y = floorY;
        if (this.speed > 0.5) this._stopReported = false;
        if (this.speed >= ROTATE_SPEED && this.pitch >= 0.1) {
          this.onGround = false;
          ev.push({ type: 'liftoff' });
        } else if (this.speed === 0 && !this._stopReported) {
          this._stopReported = true;
          ev.push({ type: 'stopped', onRunway: this._onRunway() });
        }
      } else if (this.pos.y <= floorY) {
        this.pos.y = floorY;
        this._touchDown(vy, groundHere);
      }
    },

    _onRunway() {
      return (
        Math.abs(this.pos.x - World.RUNWAY.x) <= World.RUNWAY.width / 2 + 5 &&
        Math.abs(this.pos.z) <= World.RUNWAY.length / 2
      );
    },

    _touchDown(vy, groundHere) {
      const ev = this.events;
      const descent = Math.max(0, -vy);
      const onRunway = this._onRunway();
      const inRiver = World.typeAt(this.pos.x, this.pos.z).kind === 'water';
      // Flying into a rising hillside is not a landing.
      const fwd = this.forward();
      const ahead = World.heightAt(this.pos.x + fwd.x * 9, this.pos.z + fwd.z * 9);
      const slope = (ahead - groundHere) / 9;

      if (inRiver) {
        this.crashed = true;
        ev.push({ type: 'crash', reason: 'Ditched in the river. The post is soggy, the plane is soggier.' });
        return;
      }
      if (slope > 0.4 && this.speed > 12) {
        this.crashed = true;
        ev.push({ type: 'crash', reason: 'Flew into the hillside. The valley keeps that aeroplane.' });
        return;
      }
      if (descent > 8 || (!onRunway && descent > 5.4)) {
        this.crashed = true;
        this.damage = 100;
        ev.push({ type: 'crash', reason: 'Came down far too hard. That airframe is done.' });
        return;
      }
      if (onRunway && descent > 3.6) {
        // A bounce: firm arrival, back into the air, pride and parts bent.
        this.damage = Math.min(100, this.damage + (descent - 3) * 8);
        this.pos.y += 0.4;
        this._extraVy = descent * 0.3;
        this.pitch = Math.max(this.pitch, 0.06);
        ev.push({ type: 'touchdown', quality: 'bounced', descent, onRunway: true });
        return;
      }
      let quality = 'smooth';
      if (descent > 2.3) {
        quality = 'firm';
        this.damage = Math.min(100, this.damage + (descent - 2.3) * 7);
      }
      if (!onRunway) {
        quality = 'field';
        this.damage = Math.min(100, this.damage + 9);
      }
      this.onGround = true;
      this.pitch = 0;
      this.roll = 0;
      ev.push({ type: 'touchdown', quality, descent, onRunway });
    },
  };
}
