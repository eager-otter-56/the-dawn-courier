// Heads-up display: huge ALT / SPD / HDG numerals with scrolling tapes,
// compass strip, next-ring banner, minimap route chart, and the flight-log
// ledger panel (large readable type, not tiny clutter).

import { ISLANDS, RINGS, RUNWAY, LIGHTHOUSE } from './world.js';

const INK = '#fff6e0', AMBER = '#ffb347', GOLD = '#ffd24a';
const PANEL = 'rgba(9,13,28,0.92)', PANEL_EDGE = 'rgba(255,190,110,0.65)';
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
  const bFont = main.length > 34 ? 20.5 : 24;
  ctx.font = `bold ${bFont}px ${SERIF}`;
  const w = Math.max(ctx.measureText(main).width, 330) + 205;
  const x = W / 2 - w / 2 + (xOff || 0);
  ctx.beginPath(); ctx.roundRect(x, y, w, 52, 26);
  const g = ctx.createLinearGradient(0, y, 0, y + 52);
  g.addColorStop(0, 'rgba(84,52,14,0.88)'); g.addColorStop(1, 'rgba(40,24,10,0.88)');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, main, W / 2 - 58 + (xOff || 0), y + 27, `bold ${bFont}px ${SERIF}`, '#ffe9b0');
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
  g.addColorStop(0, 'rgba(16,18,34,0.84)'); g.addColorStop(1, 'rgba(10,12,26,0.86)');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(217,164,65,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, '✎ FLIGHT LOG · TIMES ARE ELAPSED', x + w / 2, y + 19,
       `bold 16.5px ${SERIF}`, '#ffd98a');
  ctx.strokeStyle = 'rgba(217,164,65,0.55)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x + 14, y + 34); ctx.lineTo(x + w - 14, y + 34); ctx.stroke();
  const lines = log.slice(-Math.max(3, Math.floor((h - 84) / 22)));
  lines.forEach((entry, i) => {
    const ly = y + 50 + i * 22;
    ctx.strokeStyle = 'rgba(255,217,160,0.16)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 14, ly + 11); ctx.lineTo(x + w - 14, ly + 11); ctx.stroke();
    text(ctx, entry.time, x + 16, ly, `bold 15px ${SANS}`, AMBER, 'left');
    text(ctx, entry.msg, x + 72, ly, `14.5px ${SERIF}`,
         entry.hot ? '#ffe9b0' : 'rgba(255,240,214,0.92)', 'left');
  });
  // airframe + fuel footer bars
  const canvasPct = Math.round((st.parts || {}).canvas ?? 100);
  bar(ctx, x + 16, y + h - 30, w - 32, 17, canvasPct / 100,
      canvasPct < 70 ? '#e0523a' : canvasPct < 95 ? '#ffb347' : '#7fc46a',
      'CANVAS', canvasPct < 95 ? `${canvasPct}% TORN` : `${canvasPct}%`);
}

function missionPanel(ctx, x, y, w, st) {
  const h = 258;
  panel(ctx, x, y, w, h, 12);
  ctx.fillStyle = GOLD; ctx.fillRect(x, y + 10, 4, h - 20);
  text(ctx, 'DAWN ROUND · MAIL ROUTE', x + 16, y + 20, `bold 13.5px ${SANS}`, AMBER, 'left');
  text(ctx, 'PTS', x + w - 14, y + 20, `bold 11px ${SANS}`, 'rgba(255,240,214,0.6)', 'right');
  const done = Math.min(st.ringIdx, RINGS.length);
  text(ctx, `SACK ${Math.min(done + 1, 8)} / 8`, x + 16, y + 47, `bold 27px ${SANS}`, INK, 'left');
  for (let i = 0; i < 8; i++) {
    ctx.beginPath(); ctx.arc(x + 168 + i * 15, y + 47, 5.4, 0, Math.PI * 2);
    ctx.fillStyle = i < done ? '#57d977' : i === done ? GOLD : 'rgba(255,246,224,0.28)';
    ctx.fill();
  }
  const next = done < 8 ? RINGS[done] : null;
  text(ctx, next ? `NEXT ${next.name} · ${Math.round(st.ringDist)} M`
                 : `LAND PORT AUBE · ${Math.round(st.ringDist)} M`,
       x + 16, y + 72, `bold 14.5px ${SANS}`, '#ffe9b0', 'left');
  RINGS.forEach((r, i) => {
    const ly = y + 98 + i * 20;
    const isDone = i < done, isNext = i === done;
    if (isNext) {
      ctx.beginPath(); ctx.roundRect(x + 8, ly - 10, w - 16, 20, 5);
      ctx.fillStyle = 'rgba(255,190,80,0.16)'; ctx.fill();
    }
    text(ctx, isDone ? '✓' : isNext ? '▶' : '·', x + 18, ly, `bold 15px ${SANS}`,
         isDone ? '#57d977' : isNext ? GOLD : 'rgba(255,246,224,0.5)', 'left');
    text(ctx, `${i + 1}  ${r.name}`, x + 40, ly, `${isNext ? 'bold ' : ''}14.5px ${SANS}`,
         isDone ? 'rgba(255,246,224,0.55)' : INK, 'left');
    text(ctx, isDone ? ((st.ringScores || [])[i] || 1000).toLocaleString('en-US')
               : isNext ? `${Math.round(st.ringDist)} M` : '1,000+',
         x + w - 14, ly, `bold 13.5px ${SANS}`,
         isDone ? '#57d977' : isNext ? GOLD : 'rgba(255,246,224,0.55)', 'right');
  });
  return h;
}

function sysBar(ctx, x, y, w, frac, color, label, val) {
  text(ctx, label, x, y, `bold 13px ${SANS}`, 'rgba(255,240,214,0.9)', 'left');
  text(ctx, val, x + w, y, `bold 13px ${SANS}`, INK, 'right');
  ctx.beginPath(); ctx.roundRect(x, y + 8, w, 8, 4);
  ctx.fillStyle = 'rgba(255,246,224,0.14)'; ctx.fill();
  const f = Math.min(1, Math.max(0, frac));
  if (f > 0.01) {
    ctx.beginPath(); ctx.roundRect(x, y + 8, w * f, 8, 4);
    ctx.fillStyle = color; ctx.fill();
  }
}

function systemsPanel(ctx, x, y, w, st) {
  const h = 224;
  panel(ctx, x, y, w, h, 12);
  text(ctx, 'SYSTEMS', x + 14, y + 19, `bold 15px ${SANS}`, INK, 'left');
  text(ctx, st.fuel > 0 ? 'ENGINE RUN' : 'ENGINE OUT', x + w - 14, y + 19,
       `bold 13.5px ${SANS}`, st.fuel > 0 ? '#57d977' : '#ff8a6a', 'right');
  const iw = w - 28;
  sysBar(ctx, x + 14, y + 42, iw, st.throttle, '#ffb347', 'THROTTLE',
         `${Math.round(st.throttle * 100)} %  RPM ${Math.round(st.rpm * 1450)}`);
  sysBar(ctx, x + 14, y + 72, iw, st.fuel / 100, '#57c8d9', 'FUEL',
         `${Math.round(st.fuel * 1.4)} L  ${(st.fuel / 16).toFixed(1)} MIN`);
  const chips = [['GEAR DOWN', true], [`FLAPS ${st.flaps ? '30°' : '0°'}`, !!st.flaps],
                 ['BRAKES', !!st.braking]];
  let cxp = x + 14;
  for (const [label, on] of chips) {
    ctx.font = `bold 12.5px ${SANS}`;
    const cw = ctx.measureText(label).width + 18;
    ctx.beginPath(); ctx.roundRect(cxp, y + 94, cw, 22, 6);
    ctx.fillStyle = on ? 'rgba(87,217,119,0.22)' : 'rgba(255,246,224,0.08)'; ctx.fill();
    ctx.strokeStyle = on ? '#57d977' : 'rgba(255,246,224,0.35)'; ctx.lineWidth = 1.3; ctx.stroke();
    text(ctx, label, cxp + cw / 2, y + 106, `bold 12.5px ${SANS}`, on ? '#b8ffc8' : 'rgba(255,246,224,0.6)');
    cxp += cw + 8;
  }
  text(ctx, 'DAMAGE · REPAIRS COST MINUTES', x + 14, y + 130,
       `bold 12px ${SANS}`, AMBER, 'left');
  const q = st.parts || { canvas: 100, engine: 100, gear: 100, rigging: 100 };
  const rows = [['CANVAS', q.canvas], ['ENGINE', q.engine],
                ['GEAR', q.gear], ['RIGGING', q.rigging]];
  rows.forEach(([label, cond], i) => {
    const pct = Math.max(0, Math.round(cond));
    sysBar(ctx, x + 14, y + 146 + i * 20, iw, pct / 100,
           pct >= 95 ? '#57d977' : pct > 55 ? '#ffb347' : '#e0523a',
           label, pct >= 99 ? 'OK' : label === 'CANVAS' ? `${pct}% TORN` : `${pct}%`);
  });
  return h;
}

function controlBar(ctx, W, H) {
  const h = 40, y = H - h;
  ctx.fillStyle = 'rgba(8,10,22,0.92)'; ctx.fillRect(0, y, W, h);
  ctx.strokeStyle = 'rgba(255,190,110,0.55)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  const items = [['↑↓', 'PITCH'], ['←→', 'BANK'], ['SHIFT CTRL', 'THROTTLE'],
                 ['SPACE', 'FLAPS·BRAKE'], ['C', 'VIEW'], ['R', 'RESTART'], ['H', 'HELP']];
  ctx.font = `bold 13px ${SANS}`;
  let total = 0;
  const widths = items.map(([k, l]) => {
    const kw = ctx.measureText(k).width + 16, lw = ctx.measureText(l).width;
    total += kw + 7 + lw + 30;
    return [kw, lw];
  });
  let x = (W - total + 30) / 2;
  items.forEach(([k, l], i) => {
    const [kw, lw] = widths[i];
    ctx.beginPath(); ctx.roundRect(x, y + 8, kw, 24, 6);
    ctx.fillStyle = 'rgba(255,246,224,0.12)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,246,224,0.55)'; ctx.lineWidth = 1.3; ctx.stroke();
    text(ctx, k, x + kw / 2, y + 21, `bold 13px ${SANS}`, INK);
    text(ctx, l, x + kw + 7, y + 21, `bold 13px ${SANS}`, 'rgba(255,240,214,0.88)', 'left');
    x += kw + 7 + lw + 30;
  });
}

function statChips(ctx, x, y, st) {
  const chips = [['SACKS', `${Math.min(st.ringIdx, 8)}/8`],
                 ['RINGS', `${Math.min(st.ringIdx, 8)}/8`],
                 ['SCORE', st.score.toLocaleString('en-US')],
                 ['CHAIN', st.chain ? `x${st.chain}` : 'x1']];
  let cxp = x;
  for (const [label, val] of chips) {
    ctx.font = `bold 19px ${SANS}`;
    const cw = Math.max(74, ctx.measureText(val).width + 24);
    panel(ctx, cxp, y, cw, 52, 9);
    text(ctx, label, cxp + cw / 2, y + 14, `bold 11.5px ${SANS}`, AMBER);
    text(ctx, val, cxp + cw / 2, y + 36, `bold 19px ${SANS}`, INK);
    cxp += cw + 8;
  }
  ctx.beginPath(); ctx.roundRect(x, y + 58, 362, 24, 7);
  ctx.fillStyle = 'rgba(9,13,28,0.88)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,110,0.5)'; ctx.lineWidth = 1.3; ctx.stroke();
  text(ctx, '✉ Rotary engine · canvas wings · no radio',
       x + 10, y + 71, `bold 13px ${SERIF}`, '#ffd98a', 'left');
}

// Bottom row of round brass gauges (competitor-band grammar): speed,
// attitude, altitude, climb, RPM, fuel — live values, key hints at right.
function roundGauge(ctx, x, y, r, label, value, frac, accent) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(12,14,30,0.96)'; ctx.fill();
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r - 5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,217,160,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i * Math.PI * 1.5 / 10;
    ctx.strokeStyle = i % 5 === 0 ? 'rgba(255,240,210,0.95)' : 'rgba(255,240,210,0.45)';
    ctx.lineWidth = i % 5 === 0 ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 11), y + Math.sin(a) * (r - 11));
    ctx.lineTo(x + Math.cos(a) * (r - 6), y + Math.sin(a) * (r - 6));
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + Math.min(1, Math.max(0, frac)) * Math.PI * 1.5;
  ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * (r - 13), y + Math.sin(na) * (r - 13)); ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fillStyle = GOLD; ctx.fill();
  text(ctx, value, x, y + r * 0.52, `bold ${Math.round(r * 0.52)}px ${SANS}`, INK);
  text(ctx, label, x, y - r * 0.58, `bold 10.5px ${SANS}`, AMBER);
}

function gaugeRow(ctx, W, H, st) {
  const h = 98, y = H - h;
  ctx.fillStyle = 'rgba(8,10,22,0.94)'; ctx.fillRect(0, y, W, h);
  ctx.strokeStyle = 'rgba(255,190,110,0.65)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  const cy = y + h / 2, r = 40;
  const vs = Math.round(st.vspeed * 197);
  const gauges = [
    ['SPD KT', String(Math.round(st.spdKt)), st.spdKt / 140, '#57c8d9'],
    ['ALT FT', String(Math.round(st.altFt)), st.altFt / 2000, GOLD],
    ['CLIMB', (vs > 0 ? '+' : '') + vs, 0.5 + vs / 2400, '#9fe8b0'],
    ['RPM', String(Math.round(st.rpm * 1450)), st.rpm, '#ffb347'],
    ['FUEL L', String(Math.round(st.fuel * 1.4)), st.fuel / 100,
     st.fuel < 22 ? '#ff8a6a' : '#57c8d9'],
  ];
  let gx = 64;
  roundGauge(ctx, gx, cy, r, gauges[0][0], gauges[0][1], gauges[0][2], gauges[0][3]);
  gx += 104;
  // attitude ball between speed and altitude
  horizon(ctx, gx, cy, r - 2, st);
  text(ctx, 'ATTITUDE', gx, cy - r * 0.58, 'bold 10.5px ' + SANS, AMBER);
  gx += 104;
  for (let i = 1; i < gauges.length; i++) {
    roundGauge(ctx, gx, cy, r, gauges[i][0], gauges[i][1], gauges[i][2], gauges[i][3]);
    gx += 104;
  }
  // key hints, small, right of the gauges
  const hints = ['↑↓ PITCH   ←→ BANK   SHIFT/CTRL THROTTLE',
                 'SPACE FLAPS·BRAKE   C VIEW   G GO AROUND   R RESTART'];
  hints.forEach((s, i) => {
    text(ctx, s, gx + 26, cy - 14 + i * 30, `bold 15px ${SANS}`,
         'rgba(255,240,214,0.92)', 'left');
  });
  text(ctx, '✉ PORT AUBE POST · EST. 1918', W - 24, cy + 34,
       `bold 12.5px ${SERIF}`, 'rgba(255,217,160,0.75)', 'right');
}

// Route-choice readout: direct vs via-lighthouse distance and fuel
// spare, computed live from position, target and fuel state.
function decisionStrip(ctx, W, st) {
  if (st.ringIdx >= RINGS.length || st.finalApproach || st.stall) return;
  const tp = RINGS[st.ringIdx];
  const direct = st.ringDist;
  const via = Math.hypot(LIGHTHOUSE.x - st.pos.x, LIGHTHOUSE.z - st.pos.z) +
              Math.hypot(tp.x - LIGHTHOUSE.x, tp.z - LIGHTHOUSE.z);
  const fuelL = st.fuel * 1.4;
  const spare = fuelL - direct * 0.0045;
  const extra = Math.max(0, Math.round(via - direct));
  const w = 272, x = W - 288, y = 540;
  panel(ctx, x, y, w, 76, 12);
  text(ctx, 'ROUTE CHOICE', x + 14, y + 17, `bold 13px ${SANS}`, AMBER, 'left');
  text(ctx, `① DIRECT ${Math.round(direct).toLocaleString('en-US')} m`,
       x + 14, y + 40, `bold 14.5px ${SANS}`, '#9fe8b0', 'left');
  text(ctx, spare >= 0 ? `FUEL LEFT ${spare.toFixed(0)} L` : `FUEL SHORT ${(-spare).toFixed(0)} L`,
       x + w - 14, y + 40, `bold 13px ${SANS}`, spare >= 0 ? '#9fe8b0' : '#ff8a6a', 'right');
  text(ctx, `② VIA LIGHTHOUSE +${extra} m · SAFE`,
       x + 14, y + 63, `bold 15px ${SANS}`, '#ffe9b0', 'left');
}

// Mail-train deadline economy: takeoff 06:31, train 06:39. The bar
// drains toward departure; late mail pays local rate only.
function trainPlate(ctx, x, y, w, st) {
  const left = st.trainLeft ?? 480;
  const frac = Math.max(0, Math.min(1, left / 480));
  const urgent = left < 105;
  panel(ctx, x, y, w, 76, 12);
  const mm = Math.floor(Math.abs(left) / 60), ss = Math.floor(Math.abs(left) % 60);
  const clock = `${mm}:${String(ss).padStart(2, '0')}`;
  text(ctx, '⚑ DEPARTS 06:39:00', x + 14, y + 18, `bold 14px ${SANS}`, AMBER, 'left');
  text(ctx, left >= 0 ? `${clock} LEFT` : `${clock} LATE`, x + w - 14, y + 18,
       `bold 17px ${SANS}`, left < 0 ? '#ff8a6a' : urgent ? '#ffb347' : '#9fe8b0', 'right');
  const wall = 6 * 3600 + 31 * 60 + Math.floor(st.time || 0);
  const wfmt = (v) => [3600, 60, 1].map((d) => String(Math.floor(v / d) % 60).padStart(2, '0')).join(':');
  text(ctx, `CLOCK ${wfmt(wall)} · ELAPSED ${st.timeStr || '00:00'}`, x + 14, y + 38,
       `bold 12.5px ${SANS}`, 'rgba(255,240,214,0.92)', 'left');
  const bx = x + 14, bw = w - 28;
  ctx.beginPath(); ctx.roundRect(bx, y + 46, bw, 11, 6);
  ctx.fillStyle = 'rgba(255,246,224,0.14)'; ctx.fill();
  if (frac > 0.01) {
    ctx.beginPath(); ctx.roundRect(bx + 2, y + 48, (bw - 4) * frac, 7, 4);
    ctx.fillStyle = urgent ? '#ff8a4a' : '#57d977'; ctx.fill();
  }
  for (const f of [0.25, 0.5, 0.75]) { // phase ticks
    ctx.strokeStyle = 'rgba(10,8,20,0.85)'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(bx + bw * f, y + 45); ctx.lineTo(bx + bw * f, y + 58); ctx.stroke();
  }
  text(ctx, left >= 0 ? 'land in time: full rate · late: local rate only'
                      : 'train gone — sacks at local rate',
       x + 14, y + 68, `bold 11.5px ${SANS}`, 'rgba(255,240,214,0.85)', 'left');
}

// Final-approach decision card: go around (key G, ~2 min of train
// clock) or continue with the sink you have.
function goAroundCard(ctx, W, st) {
  const w = 272, x = W - 288, y = 528;
  const sink = Math.round(Math.abs(st.vspeed) * 197);
  const left = st.trainLeft ?? 0;
  const afterGA = left - 120;
  const risky = sink > 650 || Math.abs(st.roll) > 0.3;
  panel(ctx, x, y, w, 100, 12);
  text(ctx, 'GO AROUND?', x + 14, y + 19, `bold 17px ${SANS}`,
       risky ? '#ff9a7a' : GOLD, 'left');
  text(ctx, `SINK ${sink} FPM`, x + w - 14, y + 19,
       `bold 13px ${SANS}`, INK, 'right');
  const fmt = (v) => `${v < 0 ? '−' : ''}${Math.floor(Math.abs(v) / 60)}:${String(Math.floor(Math.abs(v) % 60)).padStart(2, '0')}`;
  text(ctx, `① [G] GO AROUND +2M → ${fmt(afterGA)}${afterGA < 0 ? ' MISS' : ' LEFT'}`,
       x + 14, y + 46, `bold 13px ${SANS}`, risky ? '#9fe8b0' : '#ffe9b0', 'left');
  text(ctx, `② CONTINUE — ${risky ? 'gear at risk' : 'gear safe'} · NW 8`,
       x + 14, y + 70, `bold 13.5px ${SANS}`, risky ? '#ff9a7a' : '#9fe8b0', 'left');
  text(ctx, 'canvas torn: crosswind will push her', x + 14, y + 90,
       `bold 11.5px ${SANS}`, 'rgba(255,240,214,0.8)', 'left');
}

export function drawHUD(ctx, W, H, st, log, t) {
  const cockpit = st.view === 'cockpit';
  // logo plate
  panel(ctx, 16, 16, 300, 58, 12);
  text(ctx, '✉ THE DAWN COURIER', 166, 38, `bold 23px ${SERIF}`, '#ffe9b0');
  text(ctx, '1918 · PORT AUBE MAIL SERVICE', 166, 60, `bold 12.5px ${SANS}`, AMBER);
  // time / score plate
  panel(ctx, W - 288, 16, 272, 58, 12);
  text(ctx, `ELAPSED ${st.timeStr}`, W - 208, 38, `bold 18px ${SANS}`, INK);
  text(ctx, `SCORE ${st.score.toLocaleString('en-US')}`, W - 220, 60, `bold 15px ${SANS}`, AMBER);
  text(ctx, `✉ ${Math.min(st.ringIdx, RINGS.length)}/${RINGS.length}`, W - 62, 45,
       `bold 30px ${SANS}`, GOLD);

  compass(ctx, W, st.hdgDeg);
  banner(ctx, W, st, 0);

  if (!cockpit) {
    missionPanel(ctx, 16, 84, 300, st);
    tape(ctx, 16, 352, 104, 258, st.spdKt, 10, 'SPD', 'KT',
         (v) => String(v), st.stall ? '#ff6a4a' : '#57c8d9');
    tape(ctx, 132, 352, 104, 258, st.altFt, 200, 'ALT', 'FT',
         (v) => v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : String(v), GOLD);
    text(ctx, `WIND ${st.windLabel}`, 126, 634, `bold 15px ${SANS}`, 'rgba(255,240,214,0.95)');
    text(ctx, `STALL ${st.flaps ? 34 : 42} KT`, 126, 658, `bold 13.5px ${SANS}`, AMBER);
    trainPlate(ctx, W - 288, 84, 272, st);
    minimap(ctx, W - 288, 168, 272, 116, st, t);
    systemsPanel(ctx, W - 288, 292, 272, st);
    if (st.finalApproach) goAroundCard(ctx, W, st);
    ledger(ctx, 462, H - 276, 356, 176, st, log);
    decisionStrip(ctx, W, st);
    gaugeRow(ctx, W, H, st);
  } else {
    statChips(ctx, 16, 84, st);
    ledger(ctx, 16, 178, 362, 202, st, log);
    trainPlate(ctx, W - 288, 84, 272, st);
    if (st.finalApproach) goAroundCard(ctx, W, st);
  }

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
