// hud.js — the instruments.
//
// One job: everything the pilot reads. A compass strip and honest
// digital readouts up top (altitude, speed, heading — the three the
// valley demands), the mission's state beside them, and along the
// bottom a lit panel: artificial horizon, airspeed and altimeter
// gauges, throttle, fuel and damage, warning lamps, and a pointer
// toward whatever the post needs next — a ring, or home.

'use strict';

const HUD = {
  draw(ctx, w, h, view) {
    const { plane, mission } = view;
    const knots = plane.speed * 1.944;
    const altFt = Math.max(0, Math.round(plane.pos.y * 3.281));
    const aglFt = Math.max(0, Math.round(plane.altitudeAGL() * 3.281));
    const hdg = ((Math.round((plane.heading * 180) / Math.PI) % 360) + 360) % 360;
    const vsFpm = Math.round(plane.verticalSpeed * 196.85);

    this._compass(ctx, w / 2, 26, hdg);
    this._dataBlock(ctx, 18, 16, [
      ['ALT', `${altFt} ft`],
      ['AGL', `${aglFt} ft`],
      ['SPD', `${Math.round(knots)} kt`],
      ['VS', `${vsFpm > 0 ? '+' : ''}${vsFpm}`],
      ['HDG', `${String(hdg).padStart(3, '0')}°`],
    ]);
    this._missionBlock(ctx, w - 18, 16, mission, view.elapsed);
    this._panel(ctx, w, h, view, { knots, altFt, hdg });
    if (!plane.onGround && !plane.crashed) this._flightPathMarker(ctx, plane);
  },

  _box(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(8,14,22,0.66)';
    ctx.strokeStyle = 'rgba(246,212,124,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 7);
    ctx.fill();
    ctx.stroke();
  },

  _compass(ctx, cx, y, hdg) {
    this._box(ctx, cx - 180, y - 14, 360, 40);
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 172, y - 12, 344, 36);
    ctx.clip();
    ctx.fillStyle = '#e8ddc0';
    ctx.font = '12px "Courier New", monospace';
    ctx.textAlign = 'center';
    for (let off = -75; off <= 75; off += 5) {
      const x = cx + (off / 75) * 168;
      ctx.fillRect(x - 0.5, y - 8, 1, 4);
    }
    // Labels sit on true 30-degree marks, wherever the heading falls.
    for (let D = Math.ceil((hdg - 75) / 30) * 30; D <= hdg + 75; D += 30) {
      const d = ((D % 360) + 360) % 360;
      const x = cx + ((D - hdg) / 75) * 168;
      const label = d === 0 ? 'N' : d === 90 ? 'E' : d === 180 ? 'S' : d === 270 ? 'W' : String(d / 10).padStart(2, '0');
      ctx.fillText(label, x, y + 13);
      ctx.fillRect(x - 0.5, y - 11, 1, 6);
    }
    ctx.restore();
    ctx.fillStyle = '#f6c453';
    ctx.beginPath();
    ctx.moveTo(cx - 6, y - 16);
    ctx.lineTo(cx + 6, y - 16);
    ctx.lineTo(cx, y - 8);
    ctx.closePath();
    ctx.fill();
  },

  _dataBlock(ctx, x, y, rows) {
    this._box(ctx, x, y, 148, rows.length * 21 + 12);
    ctx.font = '14px "Courier New", monospace';
    rows.forEach(([label, value], i) => {
      const yy = y + 21 + i * 21;
      ctx.fillStyle = '#9fb6cc';
      ctx.textAlign = 'left';
      ctx.fillText(label, x + 12, yy);
      ctx.fillStyle = '#f6c453';
      ctx.textAlign = 'right';
      ctx.fillText(value, x + 136, yy);
    });
    ctx.textAlign = 'left';
  },

  _missionBlock(ctx, right, y, mission, elapsed) {
    const wdt = 252;
    const x = right - wdt;
    this._box(ctx, x, y, wdt, 110);
    ctx.fillStyle = '#f6d47c';
    ctx.font = '15px Georgia, serif';
    ctx.fillText(mission.def.name, x + 12, y + 21);
    ctx.fillStyle = '#e8ddc0';
    ctx.font = '12.5px Georgia, serif';
    const obj = Mission.objectiveText(mission);
    ctx.fillText(obj, x + 12, y + 41, wdt - 24);
    // Ring pips.
    for (let i = 0; i < mission.def.rings.length; i++) {
      const cxp = x + 20 + i * 21;
      const cyp = y + 62;
      ctx.beginPath();
      ctx.arc(cxp, cyp, 6, 0, Math.PI * 2);
      if (i < mission.ringsDone) {
        ctx.fillStyle = '#7ee787';
        ctx.fill();
      } else if (i === mission.nextRing) {
        ctx.strokeStyle = '#f6c453';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(190,214,235,0.5)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
    const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const ss = String(Math.floor(elapsed % 60)).padStart(2, '0');
    ctx.fillStyle = '#9fb6cc';
    ctx.font = '13px "Courier New", monospace';
    ctx.fillText(`TIME ${mm}:${ss}`, x + 12, y + 88);
    ctx.textAlign = 'right';
    ctx.fillText(`${mission.score} pts`, x + wdt - 12, y + 88);
    ctx.textAlign = 'left';
  },

  _panel(ctx, w, h, view, vals) {
    const { plane, mission } = view;
    const ph = 158;
    const y = h - ph;
    ctx.fillStyle = 'rgba(8,13,20,0.78)';
    ctx.fillRect(0, y, w, ph);
    ctx.fillStyle = 'rgba(246,212,124,0.4)';
    ctx.fillRect(0, y, w, 1.5);
    // A riveted wooden dash line, because she is that kind of aeroplane.
    ctx.fillStyle = 'rgba(120,84,50,0.5)';
    ctx.fillRect(0, y + 3, w, 3);

    this._horizon(ctx, 108, y + ph / 2, 50, plane);
    this._gauge(ctx, 252, y + ph / 2, 48, 'AIRSPEED', `${Math.round(vals.knots)}`, 'kt',
      vals.knots / 130, (a) => a);
    this._gauge(ctx, 388, y + ph / 2, 48, 'ALTIMETER', `${vals.altFt}`, 'ft',
      (vals.altFt % 1000) / 1000, (a) => a);

    // Throttle, fuel, damage as honest vertical bars.
    this._bar(ctx, 486, y + 26, 20, 104, plane.throttle, '#f6c453', 'THR');
    const fuelFrac = plane.fuel / mission.def.fuel;
    this._bar(ctx, 540, y + 26, 20, 104, fuelFrac, fuelFrac < 0.22 ? '#ff5a4e' : '#7ee787', 'FUEL');
    this._bar(ctx, 594, y + 26, 20, 104, plane.damage / 100, '#ff5a4e', 'DMG');

    // Warning lamps.
    const lampX = 664;
    this._lamp(ctx, lampX, y + 34, 'STALL', plane.stalled && Math.floor(view.time * 3) % 2 === 0, '#ff5a4e');
    this._lamp(ctx, lampX, y + 66, 'LOW FUEL', fuelFrac < 0.22, '#f6c453');
    this._lamp(ctx, lampX, y + 98, 'ENGINE OUT', plane.engineOut, '#ff5a4e');
    this._lamp(ctx, lampX + 118, y + 34, 'AIRBORNE', !plane.onGround, '#7ee787');
    this._lamp(ctx, lampX + 118, y + 66, 'DAMAGE', plane.damage > 45, '#f6c453');
    this._lamp(ctx, lampX + 118, y + 98, 'ON COURSE', !!view.onCourse, '#7ee787');

    // The pointer to whatever is next.
    if (view.target) this._targetPointer(ctx, w - 128, y + ph / 2 + 4, 52, view, plane);
  },

  _horizon(ctx, cx, cy, r, plane) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-plane.roll);
    const pitchPx = plane.pitch * 130;
    ctx.fillStyle = '#3a7bd5';
    ctx.fillRect(-r * 1.5, -r * 1.5 + pitchPx, r * 3, r * 1.5);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 1.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.4;
    for (const lad of [-20, -10, 10, 20]) {
      const ly = pitchPx - (lad * Math.PI / 180) * 130;
      const lw = lad % 20 === 0 ? 20 : 13;
      ctx.beginPath();
      ctx.moveTo(-lw, ly);
      ctx.lineTo(lw, ly);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 1.5, pitchPx);
    ctx.lineTo(r * 1.5, pitchPx);
    ctx.stroke();
    ctx.restore();
    // Fixed symbol and bezel.
    ctx.strokeStyle = '#d8dee6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#f6c453';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 30, cy);
    ctx.lineTo(cx - 9, cy);
    ctx.lineTo(cx, cy + 6);
    ctx.lineTo(cx + 9, cy);
    ctx.lineTo(cx + 30, cy);
    ctx.stroke();
    ctx.fillStyle = '#f6c453';
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - r - 1);
    ctx.lineTo(cx + 5, cy - r - 1);
    ctx.lineTo(cx, cy - r + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#9fb6cc';
    ctx.font = '10.5px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('ATTITUDE', cx, cy + r + 16);
    ctx.textAlign = 'left';
  },

  _gauge(ctx, cx, cy, r, label, value, unit, frac) {
    ctx.fillStyle = '#0d1622';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d8dee6';
    ctx.lineWidth = 2;
    ctx.stroke();
    const a0 = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(232,221,192,0.75)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i <= 10; i++) {
      const a = a0 + (i / 10) * sweep;
      const x1 = cx + Math.cos(a) * (r - 7);
      const y1 = cy + Math.sin(a) * (r - 7);
      const x2 = cx + Math.cos(a) * (r - 2);
      const y2 = cy + Math.sin(a) * (r - 2);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    const a = a0 + Math.max(0, Math.min(1, frac)) * sweep;
    ctx.strokeStyle = '#f6c453';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10));
    ctx.stroke();
    ctx.fillStyle = '#e8ddc0';
    ctx.font = '13px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(value, cx, cy + r * 0.52);
    ctx.fillStyle = '#9fb6cc';
    ctx.font = '9.5px Georgia, serif';
    ctx.fillText(`${label} ${unit}`, cx, cy + r + 15);
    ctx.textAlign = 'left';
  },

  _bar(ctx, x, y, w, h, frac, color, label) {
    ctx.fillStyle = '#0d1622';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(216,222,230,0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    const fh = Math.max(0, Math.min(1, frac)) * (h - 4);
    ctx.fillStyle = color;
    ctx.fillRect(x + 2, y + h - 2 - fh, w - 4, fh);
    ctx.fillStyle = '#9fb6cc';
    ctx.font = '10.5px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + h + 15);
    ctx.textAlign = 'left';
  },

  _lamp(ctx, x, y, label, on, color) {
    ctx.fillStyle = on ? color : 'rgba(60,66,74,0.6)';
    ctx.beginPath();
    ctx.roundRect(x, y, 104, 24, 4);
    ctx.fill();
    ctx.fillStyle = on ? '#14100a' : 'rgba(190,200,210,0.5)';
    ctx.font = '11.5px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + 52, y + 16);
    ctx.textAlign = 'left';
  },

  _targetPointer(ctx, cx, cy, r, view, plane) {
    const t = view.target;
    const dx = t.x - plane.pos.x;
    const dz = t.z - plane.pos.z;
    const dist = Math.hypot(dx, dz, (t.y || 0) - plane.pos.y);
    const bearing = Math.atan2(dx, -dz);
    let rel = bearing - plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    ctx.strokeStyle = 'rgba(216,222,230,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rel);
    ctx.fillStyle = '#f6c453';
    ctx.beginPath();
    ctx.moveTo(0, -r + 9);
    ctx.lineTo(8, 6);
    ctx.lineTo(0, 1);
    ctx.lineTo(-8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#e8ddc0';
    ctx.font = '12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(t.label, cx, cy + r + 16);
    ctx.fillStyle = '#f6c453';
    ctx.font = '13px "Courier New", monospace';
    ctx.fillText(dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`, cx, cy + r + 33);
    ctx.textAlign = 'left';
  },

  _flightPathMarker(ctx, plane) {
    const fwd = plane.forward();
    const p = Camera.project({
      x: plane.pos.x + fwd.x * plane.speed * 2.5,
      y: plane.pos.y + fwd.y * plane.speed * 2.5,
      z: plane.pos.z + fwd.z * plane.speed * 2.5,
    });
    if (!p) return;
    ctx.strokeStyle = 'rgba(126,231,135,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - 15, p.y);
    ctx.lineTo(p.x - 8, p.y);
    ctx.moveTo(p.x + 8, p.y);
    ctx.lineTo(p.x + 15, p.y);
    ctx.moveTo(p.x, p.y + 8);
    ctx.lineTo(p.x, p.y + 13);
    ctx.stroke();
  },
};
