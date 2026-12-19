// Heads-up display: huge ALT / SPD / HDG numerals with scrolling tapes,
// compass strip, next-ring banner, minimap route chart, and the flight-log
// ledger panel (large readable type, not tiny clutter).

import { ISLANDS, RINGS, RUNWAY } from './world.js';

const INK = '#fff6e0', AMBER = '#ffb347', GOLD = '#ffd24a';
const PANEL = 'rgba(16,12,26,0.62)', PANEL_EDGE = 'rgba(255,190,110,0.55)';
const SANS = '"Arial Narrow", Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

function panel(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r || 10);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.6; ctx.stroke();
}
function text(ctx, s, x, y, font, color, align) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}

function tape(ctx, x, y, w, h, value, step, label, unit, fmt, accent) {
  panel(ctx, x, y, w, h, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 34, w - 6, h - 40, 8); ctx.clip();
  const cy = y + h / 2 + 14, pxPer = (h - 60) / (step * 6);
  const base = Math.round(value / step) * step;
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (let i = -4; i <= 4; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const ty = cy - (v - value) * pxPer;
    if (ty < y + 38 || ty > y + h - 8) continue;
    ctx.strokeStyle = 'rgba(255,240,210,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + w - 16, ty); ctx.lineTo(x + w - 5, ty); ctx.stroke();
    ctx.font = `bold 17px ${SANS}`; ctx.fillStyle = 'rgba(255,246,224,0.9)';
    ctx.fillText(fmt(v), x + w - 21, ty);
    for (let m = 1; m < 5; m++) {
      const my = ty - m * step * pxPer / 5;
      if (my < y + 38) continue;
      ctx.strokeStyle = 'rgba(255,240,210,0.35)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x + w - 11, my); ctx.lineTo(x + w - 5, my); ctx.stroke();
    }
  }
  ctx.restore();
  // big numeral readout
  ctx.beginPath(); ctx.roundRect(x - 4, cy - 30, w + 8, 60, 9);
  ctx.fillStyle = 'rgba(10,8,20,0.88)'; ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, fmt(Math.round(value)), x + w / 2, cy + 1, `bold 41px ${SANS}`, INK);
  text(ctx, `${label} · ${unit}`, x + w / 2, y + 17, `bold 15.5px ${SANS}`, AMBER);
  // caret
  ctx.beginPath();
  ctx.moveTo(x + w + 6, cy); ctx.lineTo(x + w + 18, cy - 9); ctx.lineTo(x + w + 18, cy + 9);
  ctx.closePath(); ctx.fillStyle = accent; ctx.fill();
}

function compass(ctx, W, hdgDeg) {
  const w = 470, x = W / 2 - w / 2, y = 16, h = 52;
  panel(ctx, x, y, w, h, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 9); ctx.clip();
  const pxPerDeg = w / 110;
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -75; d <= 75; d += 5) {
    const deg = ((Math.round((hdgDeg + d) / 5) * 5) % 360 + 360) % 360;
    const rel = ((deg - hdgDeg + 540) % 360) - 180;
    const tx = W / 2 + rel * pxPerDeg;
    if (tx < x + 8 || tx > x + w - 8) continue;
    const major = deg % 45 === 0, mid = deg % 15 === 0;
    ctx.strokeStyle = major ? GOLD : 'rgba(255,240,210,0.6)';
    ctx.lineWidth = major ? 3 : 1.6;
    ctx.beginPath(); ctx.moveTo(tx, y + h - 6); ctx.lineTo(tx, y + h - (major ? 20 : mid ? 15 : 10)); ctx.stroke();
    if (major) text(ctx, names[deg], tx, y + 17, `bold 21px ${SANS}`, deg === 0 ? '#ff8a6a' : INK);
    else if (deg % 30 === 0) text(ctx, String(deg / 10), tx, y + 15, `bold 14px ${SANS}`, 'rgba(255,246,224,0.75)');
  }
  ctx.restore();
  // centre caret + heading box
  ctx.beginPath();
  ctx.moveTo(W / 2 - 11, y + h + 2); ctx.lineTo(W / 2 + 11, y + h + 2); ctx.lineTo(W / 2, y + h + 15);
  ctx.closePath(); ctx.fillStyle = GOLD; ctx.fill();
  const hdg = String(Math.round(((hdgDeg % 360) + 360) % 360)).padStart(3, '0');
  ctx.beginPath(); ctx.roundRect(W / 2 - 52, y + h + 16, 104, 40, 8);
  ctx.fillStyle = 'rgba(10,8,20,0.88)'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.2; ctx.stroke();
  text(ctx, `${hdg}°`, W / 2, y + h + 37, `bold 30px ${SANS}`, INK);
}

function banner(ctx, W, st, xOff) {
  const y = 128;
  let main, sub;
  if (st.ringIdx < RINGS.length) {
    main = `✉ RING ${st.ringIdx + 1} / ${RINGS.length} · ${RINGS[st.ringIdx].name}`;
    sub = `${Math.round(st.ringDist).toLocaleString('en-US')} m`;
  } else if (!st.landed) {
    main = '✉ ALL MAIL DELIVERED — LAND AT PORT AUBE';
    sub = `${Math.round(st.ringDist).toLocaleString('en-US')} m`;
  } else {
    main = '✉ DELIVERY COMPLETE';
    sub = '';
  }
  ctx.font = `bold 24px ${SERIF}`;
  const w = Math.max(ctx.measureText(main).width, 330) + 205;
  const x = W / 2 - w / 2 + (xOff || 0);
  ctx.beginPath(); ctx.roundRect(x, y, w, 52, 26);
  const g = ctx.createLinearGradient(0, y, 0, y + 52);
  g.addColorStop(0, 'rgba(84,52,14,0.88)'); g.addColorStop(1, 'rgba(40,24,10,0.88)');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, main, W / 2 - 58 + (xOff || 0), y + 27, `bold 24px ${SERIF}`, '#ffe9b0');
  if (sub) text(ctx, sub, x + w - 62, y + 27, `bold 25px ${SANS}`, GOLD);
  // bearing arrow
  ctx.save();
  ctx.translate(x + 34, y + 26);
  ctx.rotate(st.ringBearingRel || 0);
  ctx.beginPath();
  ctx.moveTo(0, -15); ctx.lineTo(10, 9); ctx.lineTo(0, 3); ctx.lineTo(-10, 9);
  ctx.closePath(); ctx.fillStyle = GOLD; ctx.fill();
  ctx.restore();
}

function horizon(ctx, x, y, r, st) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-st.roll);
  const off = st.pitch * r * 1.15;
  ctx.fillStyle = '#6f9ec4'; ctx.fillRect(-r * 1.5, -r * 1.5 + off, r * 3, r * 1.5);
  ctx.fillStyle = '#7c4f28'; ctx.fillRect(-r * 1.5, off, r * 3, r * 1.5);
  ctx.fillStyle = '#ffd9a0'; ctx.fillRect(-r * 1.5, off - 1.6, r * 3, 3.2);
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.15, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + r * 0.15, y); ctx.lineTo(x + r * 0.55, y); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fillStyle = GOLD; ctx.fill();
  // bank ticks
  for (const a of [-60, -30, 0, 30, 60]) {
    const rad = (a - 90) * Math.PI / 180;
    ctx.strokeStyle = 'rgba(255,240,210,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(rad) * (r + 3), y + Math.sin(rad) * (r + 3));
    ctx.lineTo(x + Math.cos(rad) * (r + 10), y + Math.sin(rad) * (r + 10));
    ctx.stroke();
  }
}

function bar(ctx, x, y, w, h, frac, color, label, valueText) {
  text(ctx, label, x, y + h / 2, `bold 14px ${SANS}`, AMBER, 'left');
  const bx = x + 88, bw = w - 88;
  ctx.beginPath(); ctx.roundRect(bx, y, bw, h, 5);
  ctx.fillStyle = 'rgba(10,8,20,0.75)'; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.4; ctx.stroke();
  const f = Math.min(1, Math.max(0, frac));
  if (f > 0.01) {
    ctx.beginPath(); ctx.roundRect(bx + 2, y + 2, (bw - 4) * f, h - 4, 4);
    ctx.fillStyle = color; ctx.fill();
  }
  if (valueText) text(ctx, valueText, bx + bw / 2, y + h / 2 + 0.5, `bold 14px ${SANS}`, INK);
}

function minimap(ctx, x, y, w, h, st, t) {
  panel(ctx, x, y, w, h, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 9); ctx.clip();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#274b6e'); g.addColorStop(1, '#17334f');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  const mx = (wx) => x + ((wx + 4700) / 9400) * w;
  const mz = (wz) => y + h - ((wz + 3900) / 7800) * h;
  for (const isl of ISLANDS) {
    ctx.beginPath();
    ctx.ellipse(mx(isl.x), mz(isl.z), isl.r / 9400 * w * 1.02, isl.r / 7800 * h * 1.02, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7d9a52'; ctx.fill();
    ctx.strokeStyle = 'rgba(240,220,170,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(mx(isl.x), mz(isl.z), isl.r / 9400 * w * 0.52, isl.r / 7800 * h * 0.52, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#5d7d3e'; ctx.fill();
  }
  // carved harbour water (western channel + bay south of the town)
  ctx.fillStyle = '#1d425f';
  for (const bay of [{ x: -1800, z: -980, rx: 680, rz: 560 },
                     { x: 700, z: -1520, rx: 950, rz: 430 }]) {
    ctx.beginPath();
    ctx.ellipse(mx(bay.x), mz(bay.z), bay.rx / 9400 * w, bay.rz / 7800 * h, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // route
  ctx.strokeStyle = 'rgba(255,210,74,0.9)'; ctx.lineWidth = 2.2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  RINGS.forEach((r, i) => { if (i === 0) ctx.moveTo(mx(r.x), mz(r.z)); else ctx.lineTo(mx(r.x), mz(r.z)); });
  ctx.lineTo(mx((RUNWAY.x1 + RUNWAY.x2) / 2), mz(RUNWAY.z));
  ctx.stroke(); ctx.setLineDash([]);
  // runway
  ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(mx(RUNWAY.x1), mz(RUNWAY.z)); ctx.lineTo(mx(RUNWAY.x2), mz(RUNWAY.z)); ctx.stroke();
  RINGS.forEach((r, i) => {
    const px = mx(r.x), py = mz(r.z);
    if (i < st.ringIdx) {
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#57d977'; ctx.fill();
    } else if (i === st.ringIdx) {
      const pulse = 8 + Math.sin(t * 5) * 2.4;
      ctx.beginPath(); ctx.arc(px, py, pulse, 0, Math.PI * 2);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = GOLD; ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(px, py, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,246,224,0.9)'; ctx.fill();
    }
  });
  // the aeroplane
  ctx.save();
  ctx.translate(mx(st.pos.x), mz(st.pos.z));
  ctx.rotate(st.hdg);
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 3.4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fillStyle = '#ffdf6b'; ctx.fill();
  ctx.strokeStyle = '#7c5518'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
  ctx.restore();
  text(ctx, 'ROUTE CHART', x + w / 2, y + 15, `bold 14px ${SERIF}`, '#ffe9b0');
  text(ctx, 'N ↑', x + w - 24, y + 15, `bold 14px ${SANS}`, INK);
  text(ctx, 'PORT AUBE', mx(-200), mz(-1250), `bold 11px ${SANS}`, 'rgba(255,246,224,0.9)');
}

function ledger(ctx, x, y, w, h, st, log) {
  // parchment-dark ledger with ruled lines
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(46,32,18,0.86)'); g.addColorStop(1, 'rgba(30,20,12,0.88)');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(217,164,65,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, '✎ FLIGHT LOG · PORT AUBE POST', x + w / 2, y + 19,
       `bold 16.5px ${SERIF}`, '#ffd98a');
  ctx.strokeStyle = 'rgba(217,164,65,0.55)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x + 14, y + 34); ctx.lineTo(x + w - 14, y + 34); ctx.stroke();
  const lines = log.slice(-6);
  lines.forEach((entry, i) => {
    const ly = y + 54 + i * 24;
    ctx.strokeStyle = 'rgba(255,217,160,0.16)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 14, ly + 11); ctx.lineTo(x + w - 14, ly + 11); ctx.stroke();
    text(ctx, entry.time, x + 16, ly, `bold 15px ${SANS}`, AMBER, 'left');
    text(ctx, entry.msg, x + 76, ly, `15.5px ${SERIF}`,
         entry.hot ? '#ffe9b0' : 'rgba(255,240,214,0.92)', 'left');
  });
  // airframe + fuel footer bars
  bar(ctx, x + 16, y + h - 30, w - 32, 17, 1 - st.damage / 100,
      st.damage > 55 ? '#e0523a' : '#7fc46a', 'AIRFRAME',
      `${Math.max(0, Math.round(100 - st.damage))}%`);
}

export function drawHUD(ctx, W, H, st, log, t) {
  const cockpit = st.view === 'cockpit';
  // logo plate
  panel(ctx, 16, 16, 272, 58, 12);
  text(ctx, '✉ THE DAWN COURIER', 152, 38, `bold 23px ${SERIF}`, '#ffe9b0');
  text(ctx, '1918 · PORT AUBE MAIL SERVICE', 152, 60, `bold 12.5px ${SANS}`, AMBER);
  // time / score plate
  panel(ctx, W - 288, 16, 272, 58, 12);
  text(ctx, `TIME ${st.timeStr}`, W - 220, 38, `bold 21px ${SANS}`, INK);
  text(ctx, `SCORE ${st.score.toLocaleString('en-US')}`, W - 220, 60, `bold 15px ${SANS}`, AMBER);
  text(ctx, `✉ ${Math.min(st.ringIdx, RINGS.length)}/${RINGS.length}`, W - 62, 45,
       `bold 30px ${SANS}`, GOLD);

  compass(ctx, W, st.hdgDeg);
  banner(ctx, W, st, cockpit ? 118 : 0);

  if (!cockpit) {
    tape(ctx, 16, 150, 104, 372, st.spdKt, 10, 'SPD', 'KT',
         (v) => String(v), st.stall ? '#ff6a4a' : '#57c8d9');
    tape(ctx, W - 120, 150, 104, 372, st.altFt, 200, 'ALT', 'FT',
         (v) => v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : String(v), GOLD);
    // vertical speed + throttle under the speed tape
    panel(ctx, 16, 532, 104, 86, 12);
    text(ctx, 'CLIMB', 68, 550, `bold 14px ${SANS}`, AMBER);
    const vs = Math.round(st.vspeed * 197);
    text(ctx, `${vs > 0 ? '+' : ''}${vs}`, 68, 578, `bold 27px ${SANS}`,
         vs < -700 ? '#ff8a6a' : INK);
    text(ctx, 'FT / MIN', 68, 602, `bold 11.5px ${SANS}`, 'rgba(255,217,160,0.85)');
    horizon(ctx, 78, H - 76, 50, st);
    bar(ctx, 144, H - 116, 188, 19, st.fuel / 100,
        st.fuel < 22 ? '#e0523a' : '#ffb347', 'FUEL', `${Math.round(st.fuel)}%`);
    bar(ctx, 144, H - 88, 188, 19, st.throttle, '#57c8d9', 'THROTTLE',
        `${Math.round(st.throttle * 100)}%`);
    text(ctx, `WIND ${st.windLabel}`, 230, H - 46, `bold 15px ${SANS}`, 'rgba(255,240,214,0.9)');
  }

  if (cockpit) ledger(ctx, 16, 86, 362, 202, st, log);
  else { ledger(ctx, 344, H - 232, 392, 216, st, log); minimap(ctx, W - 252, H - 196, 236, 180, st, t); }

  // warnings
  if (st.stall && Math.floor(t * 3) % 2 === 0) {
    ctx.beginPath(); ctx.roundRect(W / 2 - 120, 196, 240, 50, 10);
    ctx.fillStyle = 'rgba(150,24,12,0.92)'; ctx.fill();
    ctx.strokeStyle = '#ffb0a0'; ctx.lineWidth = 2.4; ctx.stroke();
    text(ctx, '⚠ STALL', W / 2, 222, `bold 32px ${SANS}`, '#fff0e8');
  } else if (st.finalApproach) {
    ctx.beginPath(); ctx.roundRect(W / 2 - 150, 196, 300, 46, 10);
    ctx.fillStyle = 'rgba(18,84,40,0.9)'; ctx.fill();
    ctx.strokeStyle = '#9fe8b0'; ctx.lineWidth = 2.2; ctx.stroke();
    text(ctx, 'FINAL APPROACH', W / 2, 220, `bold 26px ${SANS}`, '#eaffea');
  } else if (st.fuel < 22 && st.fuel > 0 && Math.floor(t * 2) % 2 === 0) {
    ctx.beginPath(); ctx.roundRect(W / 2 - 120, 196, 240, 46, 10);
    ctx.fillStyle = 'rgba(120,70,8,0.92)'; ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.2; ctx.stroke();
    text(ctx, 'LOW FUEL', W / 2, 220, `bold 27px ${SANS}`, '#fff3d0');
  }

  // decorative frame + vignette
  ctx.strokeStyle = 'rgba(255,210,130,0.5)'; ctx.lineWidth = 2;
  ctx.strokeRect(7, 7, W - 14, H - 14);
  ctx.strokeStyle = 'rgba(255,210,130,0.22)'; ctx.lineWidth = 1;
  ctx.strokeRect(12, 12, W - 24, H - 24);
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(10,6,18,0)');
  vg.addColorStop(1, 'rgba(10,6,18,0.42)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}
