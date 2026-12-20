// The aeroplane itself: a big hand-drawn 1918 biplane for the chase view
// (two linen wings, struts and rigging wires, spinning prop blur, pilot's
// scarf, mail sacks) and the wood-and-brass cockpit with lit gauges.

const LINEN_HI = '#f7e8c4', LINEN = '#ecd3a0', LINEN_LO = '#c39a63';
const CRIMSON_HI = '#c8452f', CRIMSON = '#9c2b22', CRIMSON_LO = '#641a16';
const WOOD = '#6e4525', WOOD_DK = '#4a2c15', BRASS = '#d9a441';

function poly(ctx, pts, fill, stroke, lw) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
}
function line(ctx, x1, y1, x2, y2, stroke, lw) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
}
function ell(ctx, x, y, rx, ry, fill, stroke, lw) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
}
function roundel(ctx, x, y, r) {
  ell(ctx, x, y, r, r * 0.42, '#27457e');
  ell(ctx, x, y, r * 0.66, r * 0.28, '#f4ecd8');
  ell(ctx, x, y, r * 0.34, r * 0.15, '#b03028');
}

// One tapered wing half-pair with rib stitching and a warm dawn rim.
function wing(ctx, cx, cy, span, chord, dihedral, sweep, top, deflect) {
  const hs = span / 2, tipY = cy - dihedral;
  const g = ctx.createLinearGradient(0, cy - chord, 0, cy + chord);
  if (top) { g.addColorStop(0, LINEN_HI); g.addColorStop(0.55, LINEN); g.addColorStop(1, LINEN_LO); }
  else { g.addColorStop(0, '#d9b57e'); g.addColorStop(0.6, '#b98d55'); g.addColorStop(1, '#7d5a34'); }
  // left and right panels
  for (const s of [-1, 1]) {
    poly(ctx, [
      [cx + s * span * 0.035, cy - chord * 0.52],
      [cx + s * hs * 0.93, tipY - chord * 0.34 + sweep],
      [cx + s * hs, tipY - chord * 0.05 + sweep],
      [cx + s * hs * 0.965, tipY + chord * 0.34 + sweep],
      [cx + s * span * 0.035, cy + chord * 0.52],
    ], g, 'rgba(90,55,25,0.55)', 2);
    // rib stitching: sun catches each rib, shadow falls just behind it —
    // canvas-and-wire, not a flat sheet
    for (let i = 1; i <= 11; i++) {
      const f = i / 12, x = cx + s * hs * f;
      const yT = cy - chord * 0.52 + (tipY - chord * 0.3 + sweep - (cy - chord * 0.52)) * f;
      const yB = cy + chord * 0.52 + (tipY + chord * 0.32 + sweep - (cy + chord * 0.52)) * f;
      line(ctx, x, yT + 2, x, yB - 2, top ? 'rgba(255,226,170,0.42)' : 'rgba(120,82,42,0.35)', 2.1);
      line(ctx, x + s * 3.2, yT + 3, x + s * 3.2, yB - 3, 'rgba(110,74,38,0.34)', 2.4);
    }
    // panel seams along the chord
    for (const cf of [-0.18, 0.14]) {
      line(ctx, cx + s * span * 0.05, cy + chord * cf, cx + s * hs * 0.95,
           tipY + chord * (cf + 0.06) + sweep, 'rgba(120,82,42,0.30)', 1.6);
    }
    // aileron: hinge line + deflected surface in the bank
    line(ctx, cx + s * hs * 0.45, cy + chord * 0.30, cx + s * hs * 0.94,
         tipY + chord * 0.20 + sweep, 'rgba(90,55,25,0.55)', 2);
    const dfl = (deflect || 0) * s * chord * 0.34;
    poly(ctx, [
      [cx + s * hs * 0.47, cy + chord * 0.315],
      [cx + s * hs * 0.94, tipY + chord * 0.215 + sweep],
      [cx + s * hs * 0.955, tipY + chord * 0.36 + sweep + dfl],
      [cx + s * hs * 0.48, cy + chord * 0.52 + dfl * 0.8],
    ], dfl > 1 ? 'rgba(120,78,40,0.42)' : 'rgba(255,232,185,0.30)', 'rgba(90,55,25,0.45)', 1.6);
    // dawn rim light on the leading edge, brightest toward the sun side
    line(ctx, cx + s * span * 0.04, cy - chord * 0.52, cx + s * hs * 0.93,
         tipY - chord * 0.34 + sweep,
         s > 0 ? 'rgba(255,214,140,0.98)' : 'rgba(255,190,110,0.62)', s > 0 ? 4.6 : 3);
  }
}

export function drawChasePlane(ctx, W, H, st, t) {
  const u = Math.min(W, H) / 800 * (st.finalApproach ? 1.13 : 1);
  const cx = W / 2 + (st.slip || 0) * W * 0.03;
  const cy = H * 0.675 + st.pitch * H * 0.10 + Math.sin(t * 7.3) * 1.6 * u
    + (st.finalApproach ? H * 0.042 : 0); // sit lower on final: runway over the wing
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(st.roll * 0.52);
  ctx.translate(-cx, -cy);

  // soft shadow blob far below is drawn by the scene; here: the machine.
  const upperY = cy - 62 * u, lowerY = cy + 34 * u;
  const upperSpan = W * 0.615, lowerSpan = W * 0.545;
  const chordU = 74 * u, chordL = 66 * u;

  // landing gear (behind lower wing; bungee cords compressed on final)
  const gearDrop = st.finalApproach ? 84 : 96;
  for (const s of [-1, 1]) {
    line(ctx, cx + s * 42 * u, lowerY + 16 * u, cx + s * 104 * u, lowerY + gearDrop * u, WOOD_DK, 7 * u);
    line(ctx, cx + s * 16 * u, lowerY + 30 * u, cx + s * 104 * u, lowerY + gearDrop * u, WOOD_DK, 6 * u);
    if (st.finalApproach) { // bungee wrap bulging under load
      ell(ctx, cx + s * 88 * u, lowerY + (gearDrop - 14) * u, 13 * u, 8 * u, '#5d4020');
    }
  }
  line(ctx, cx - 104 * u, lowerY + gearDrop * u, cx + 104 * u, lowerY + gearDrop * u, '#3a2a1a', 6 * u);
  // streamlined axle fairing between the wheels, sun catching its top
  poly(ctx, [[cx - 96 * u, lowerY + (gearDrop - 7) * u], [cx + 96 * u, lowerY + (gearDrop - 7) * u],
             [cx + 88 * u, lowerY + (gearDrop + 7) * u], [cx - 88 * u, lowerY + (gearDrop + 7) * u]],
       '#8a6a44', 'rgba(60,38,18,0.7)', 1.6 * u);
  line(ctx, cx - 94 * u, lowerY + (gearDrop - 6) * u, cx + 94 * u, lowerY + (gearDrop - 6) * u,
       'rgba(255,214,140,0.85)', 2.4 * u);
  for (const s of [-1, 1]) {
    const wx = cx + s * 108 * u, wy = lowerY + (gearDrop + 4) * u;
    ell(ctx, wx, wy, 17 * u, 30 * u, '#241a12');
    ell(ctx, wx, wy, 11 * u, 21 * u, '#c8a165');
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + t * st.speed * 0.02;
      line(ctx, wx, wy, wx + Math.cos(a) * 10 * u, wy + Math.sin(a) * 19 * u, '#6e4f2a', 2 * u);
    }
    ell(ctx, wx, wy, 4 * u, 6 * u, BRASS);
  }

  // lower wing, offset toward the sun side and sitting in the upper
  // wing's shadow — the stagger that makes her read oblique, not flat
  wing(ctx, cx + 17 * u, lowerY + 7 * u, lowerSpan, chordL, 16 * u, 8 * u, false, st.roll * 0.9);
  ell(ctx, cx + 10 * u, lowerY - 8 * u, lowerSpan * 0.42, 26 * u, 'rgba(28,14,22,0.30)');

  // tailplane + fin (nearest the camera, foreground bottom), swung a
  // touch to the sun side so the near elevators foreshorten in perspective
  const tailY = cy + 148 * u;
  ell(ctx, cx + 18 * u, tailY + 16 * u, W * 0.14, 20 * u, 'rgba(30,16,24,0.22)');
  wing(ctx, cx + 24 * u, tailY, W * 0.30, 46 * u, 4 * u, 6 * u, false, st.roll * 0.55);
  // elevator hinge + trim tab on the near (right) half
  line(ctx, cx + 30 * u, tailY + 13 * u, cx + 24 * u + W * 0.135, tailY + 4 * u,
       'rgba(90,55,25,0.6)', 2 * u);
  // fuselage: tapering from tail (wide, near) to nose (far)
  const noseY = cy - 118 * u;
  const fg = ctx.createLinearGradient(cx - 52 * u, 0, cx + 52 * u, 0);
  fg.addColorStop(0, CRIMSON_LO); fg.addColorStop(0.38, CRIMSON);
  fg.addColorStop(0.62, CRIMSON_HI); fg.addColorStop(1, '#7c2019');
  poly(ctx, [
    [cx - 15 * u, tailY + 4 * u], [cx - 46 * u, cy + 58 * u], [cx - 50 * u, cy - 6 * u],
    [cx - 38 * u, noseY + 26 * u], [cx - 17 * u, noseY],
    [cx + 17 * u, noseY], [cx + 38 * u, noseY + 26 * u],
    [cx + 50 * u, cy - 6 * u], [cx + 46 * u, cy + 58 * u], [cx + 15 * u, tailY + 4 * u],
  ], fg, 'rgba(50,12,8,0.6)', 2);
  // shaded flanks + sunlit spine: round the fuselage out of flat top-down
  for (const s of [-1, 1]) {
    poly(ctx, [
      [cx + s * 15 * u, tailY + 4 * u], [cx + s * 46 * u, cy + 58 * u],
      [cx + s * 50 * u, cy - 6 * u], [cx + s * 38 * u, noseY + 26 * u],
      [cx + s * 30 * u, noseY + 30 * u], [cx + s * 36 * u, cy + 2 * u],
      [cx + s * 30 * u, cy + 62 * u], [cx + s * 8 * u, tailY + 2 * u],
    ], s < 0 ? 'rgba(40,8,6,0.34)' : 'rgba(255,150,90,0.16)');
  }
  poly(ctx, [
    [cx - 9 * u, tailY], [cx - 13 * u, cy + 40 * u], [cx - 11 * u, noseY + 18 * u],
    [cx + 5 * u, noseY + 14 * u], [cx + 7 * u, cy + 44 * u], [cx + 6 * u, tailY],
  ], 'rgba(255,190,130,0.20)');
  // upper-wing shadow cast across the fuselage and lower wing roots
  ell(ctx, cx, cy - 26 * u, 118 * u, 30 * u, 'rgba(30,16,24,0.20)');
  // gold cheatline + mail emblem
  for (const s of [-1, 1]) {
    line(ctx, cx + s * 47 * u, cy + 34 * u, cx + s * 20 * u, tailY - 6 * u, BRASS, 3.4 * u);
  }
  ell(ctx, cx, cy + 102 * u, 17 * u, 12 * u, '#f4ecd8', BRASS, 2.4 * u);
  ctx.fillStyle = CRIMSON; ctx.font = `bold ${15 * u}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('✉', cx, cy + 103 * u);
  // frame stations marching down the hull + a side door and registration
  // on the sunlit flank: the visible side of the machine, not a plan view
  for (let i = 0; i < 6; i++) {
    const f = i / 5, fy = cy - 34 * u + f * 168 * u;
    const fw = (47 - Math.abs(f - 0.32) * 44) * u;
    ctx.beginPath();
    ctx.ellipse(cx + 3 * u, fy, fw, 9 * u, 0, Math.PI * 0.08, Math.PI * 0.92);
    ctx.strokeStyle = 'rgba(52,10,8,0.38)'; ctx.lineWidth = 1.7 * u; ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx + 3 * u, fy - 2.4 * u, fw, 9 * u, 0, Math.PI * 0.15, Math.PI * 0.85);
    ctx.strokeStyle = 'rgba(255,170,110,0.30)'; ctx.lineWidth = 1.3 * u; ctx.stroke();
  }
  poly(ctx, [[cx + 24 * u, cy + 6 * u], [cx + 43 * u, cy + 12 * u],
             [cx + 41 * u, cy + 52 * u], [cx + 22 * u, cy + 48 * u]],
       'rgba(255,160,100,0.13)', 'rgba(52,10,8,0.55)', 1.8 * u);
  ell(ctx, cx + 38 * u, cy + 30 * u, 3 * u, 3 * u, BRASS);
  ctx.save();
  ctx.translate(cx + 31 * u, cy + 88 * u);
  ctx.rotate(Math.PI / 2 - 0.10);
  ctx.fillStyle = 'rgba(247,232,196,0.92)';
  ctx.font = `bold ${13.5 * u}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('G · DAWN', 0, 0);
  ctx.restore();

  // fin with tricolour stripes
  const finTop = tailY - 96 * u;
  poly(ctx, [[cx - 13 * u, tailY + 8 * u], [cx - 10 * u, finTop + 26 * u],
             [cx + 2 * u, finTop], [cx + 30 * u, finTop + 14 * u],
             [cx + 34 * u, tailY + 10 * u]], CRIMSON, CRIMSON_LO, 2);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 13 * u, tailY + 8 * u); ctx.lineTo(cx - 10 * u, finTop + 26 * u);
  ctx.lineTo(cx + 2 * u, finTop); ctx.lineTo(cx + 30 * u, finTop + 14 * u);
  ctx.lineTo(cx + 34 * u, tailY + 10 * u); ctx.closePath(); ctx.clip();
  ctx.fillStyle = '#f4ecd8'; ctx.fillRect(cx + 2 * u, finTop - 4 * u, 13 * u, 120 * u);
  ctx.fillStyle = '#27457e'; ctx.fillRect(cx + 15 * u, finTop - 4 * u, 22 * u, 120 * u);
  ctx.restore();
  line(ctx, cx + 14 * u, finTop + 6 * u, cx + 16 * u, tailY + 8 * u, 'rgba(60,30,15,0.6)', 2);

  // rear cockpit: mail sacks
  ell(ctx, cx, cy + 58 * u, 33 * u, 17 * u, '#2e1c10');
  for (const [dx, dy, r] of [[-14, 54, 15], [12, 52, 17], [0, 64, 14]]) {
    ell(ctx, cx + dx * u, cy + dy * u, r * u, r * 0.72 * u, '#cbb27f', '#8a6f42', 1.6 * u);
    line(ctx, cx + (dx - r * 0.5) * u, cy + (dy - 3) * u, cx + (dx + r * 0.5) * u,
         cy + (dy - 3) * u, '#8a6f42', 1.6 * u);
  }
  ctx.fillStyle = '#5d4020'; ctx.font = `bold ${10.5 * u}px Georgia, serif`;
  ctx.fillText('MAIL', cx + 12 * u, cy + 53 * u);

  // front cockpit: pilot, helmet, goggles, streaming scarf
  ell(ctx, cx, cy + 2 * u, 30 * u, 15 * u, '#2e1c10');
  const scarfWave = Math.sin(t * 11) * 7 * u, scarfWave2 = Math.sin(t * 11 + 1.6) * 10 * u;
  poly(ctx, [
    [cx + 6 * u, cy - 10 * u], [cx + 44 * u, cy - 2 * u + scarfWave],
    [cx + 88 * u, cy + 12 * u + scarfWave2], [cx + 92 * u, cy + 24 * u + scarfWave2],
    [cx + 46 * u, cy + 14 * u + scarfWave], [cx + 8 * u, cy + 4 * u],
  ], '#f2ead2', '#c9b98d', 1.6 * u);
  ell(ctx, cx, cy - 12 * u, 16.5 * u, 17 * u, '#8a5a33');            // leather helmet
  ell(ctx, cx, cy - 5 * u, 13 * u, 10 * u, '#e8b48c');              // face
  poly(ctx, [[cx - 17 * u, cy - 18 * u], [cx + 17 * u, cy - 18 * u],
             [cx + 15 * u, cy - 8 * u], [cx - 15 * u, cy - 8 * u]], '#6e4525');
  ell(ctx, cx - 6.5 * u, cy - 12 * u, 5.4 * u, 4.4 * u, '#20303e', BRASS, 1.8 * u);
  ell(ctx, cx + 6.5 * u, cy - 12 * u, 5.4 * u, 4.4 * u, '#20303e', BRASS, 1.8 * u);
  line(ctx, cx - 16 * u, cy - 13 * u, cx + 16 * u, cy - 13 * u, '#3a2a1a', 2.6 * u);
  ell(ctx, cx, cy + 1 * u, 12 * u, 6 * u, '#f2ead2');               // scarf wrap

  // cabane + interplane struts and rigging wires
  const strutXs = [0.16, 0.335];
  for (const s of [-1, 1]) {
    line(ctx, cx + s * 26 * u, cy - 44 * u, cx + s * 58 * u, upperY + 26 * u, WOOD, 6 * u);
    line(ctx, cx + s * 30 * u, cy - 8 * u, cx + s * 62 * u, upperY + 30 * u, WOOD, 5 * u);
    for (const f of strutXs) {
      const xTop = cx + s * upperSpan * f, xBot = cx + s * lowerSpan * f;
      const yTop = upperY + 30 * u - f * 26 * u, yBot = lowerY - 22 * u - f * 14 * u;
      line(ctx, xTop, yTop, xBot, yBot, WOOD, 6.5 * u);
      line(ctx, xTop + s * 14 * u, yTop - 4 * u, xBot + s * 12 * u, yBot + 2 * u, WOOD, 5 * u);
      // cross rigging
      line(ctx, xTop, yTop, xBot + s * 12 * u, yBot + 2 * u, 'rgba(40,30,25,0.75)', 1.5 * u);
      line(ctx, xTop + s * 14 * u, yTop - 4 * u, xBot, yBot, 'rgba(40,30,25,0.75)', 1.5 * u);
    }
    // incidence wires between bays
    line(ctx, cx + s * upperSpan * 0.16, upperY + 24 * u, cx + s * lowerSpan * 0.335,
         lowerY - 26 * u, 'rgba(40,30,25,0.55)', 1.3 * u);
    line(ctx, cx + s * upperSpan * 0.335, upperY + 16 * u, cx + s * lowerSpan * 0.16,
         lowerY - 24 * u, 'rgba(40,30,25,0.55)', 1.3 * u);
  }

  // upper wing over everything, roundels on top
  wing(ctx, cx, upperY, upperSpan, chordU, 20 * u, 4 * u, true, st.roll * 0.9);
  roundel(ctx, cx - upperSpan * 0.40, upperY - 8 * u, 44 * u);
  roundel(ctx, cx + upperSpan * 0.40, upperY - 8 * u, 44 * u);
  // torn canvas (rival wake / ring clip): jagged slit + stitched patch
  // on the left upper wing, loose flap fluttering in the slipstream
  if (st.parts && st.parts.canvas < 95) {
    const txp = cx - upperSpan * 0.30, typ = upperY + 2 * u;
    const sev = (95 - st.parts.canvas) / 22 + 0.75;
    poly(ctx, [
      [txp - 34 * u * sev, typ], [txp - 12 * u * sev, typ - 9 * u * sev],
      [txp + 8 * u * sev, typ - 3 * u], [txp + 36 * u * sev, typ - 11 * u * sev],
      [txp + 22 * u * sev, typ + 5 * u], [txp - 2 * u, typ + 10 * u * sev],
      [txp - 24 * u * sev, typ + 7 * u],
    ], 'rgba(46,30,18,0.92)', 'rgba(90,55,25,0.9)', 2 * u);
    const flap = Math.sin(t * 17) * 6 * u;
    poly(ctx, [
      [txp - 30 * u * sev, typ + 2 * u], [txp + 30 * u * sev, typ - 8 * u * sev],
      [txp + 38 * u * sev, typ + 12 * u + flap], [txp - 18 * u * sev, typ + 16 * u + flap],
    ], 'rgba(247,232,196,0.88)', 'rgba(120,82,42,0.8)', 1.6 * u);
    for (let i = 0; i < 6; i++) { // repair stitches along the tear
      const sx = txp + (-28 + i * 12) * u * sev;
      line(ctx, sx, typ - 8 * u, sx + 5 * u, typ + 8 * u, '#9c2b22', 2.2 * u);
    }
  }
  // centre-section cutout + fuel cap
  ell(ctx, cx, upperY + 30 * u, 34 * u, 13 * u, LINEN_LO);
  ell(ctx, cx, upperY - 16 * u, 8 * u, 4.5 * u, BRASS, WOOD_DK, 1.5 * u);

  // engine cowling + spinning prop blur at the nose
  ell(ctx, cx, noseY + 12 * u, 30 * u, 20 * u, '#54443a', '#2e241c', 2);
  ell(ctx, cx, noseY + 6 * u, 19 * u, 12 * u, '#6e5a48');
  for (let i = 0; i < 5; i++) { // cylinder heads
    const a = (i / 5) * Math.PI * 2 + 0.4;
    ell(ctx, cx + Math.cos(a) * 21 * u, noseY + 10 * u + Math.sin(a) * 11 * u, 5 * u, 4 * u, '#33291f');
  }
  const propR = 86 * u;
  ctx.save();
  ctx.translate(cx, noseY + 2 * u);
  ctx.scale(1, 0.62);
  const pg = ctx.createRadialGradient(0, 0, propR * 0.12, 0, 0, propR);
  pg.addColorStop(0, 'rgba(60,45,35,0.05)');
  pg.addColorStop(0.72, 'rgba(70,52,38,0.16)');
  pg.addColorStop(0.94, 'rgba(90,64,42,0.38)');
  pg.addColorStop(1, 'rgba(90,64,42,0)');
  ctx.beginPath(); ctx.arc(0, 0, propR, 0, Math.PI * 2);
  ctx.fillStyle = pg; ctx.fill();
  for (let i = 0; i < 2; i++) {
    const a = st.propAngle + i * Math.PI;
    ctx.save(); ctx.rotate(a);
    poly(ctx, [[-7 * u, 0], [-11 * u, -propR * 0.96], [2 * u, -propR],
               [9 * u, -propR * 0.5], [7 * u, 0]], 'rgba(96,62,34,0.55)');
    ctx.restore();
  }
  ctx.restore();
  ell(ctx, cx, noseY + 2 * u, 9 * u, 7 * u, BRASS, WOOD_DK, 2 * u);

  // exhaust stubs + a long haze trail streaming back along the fuselage,
  // lit gold where it crosses the sunrise
  for (const s of [-1, 1]) {
    line(ctx, cx + s * 30 * u, noseY + 22 * u, cx + s * 44 * u, noseY + 44 * u, '#3a2c22', 6 * u);
    for (let i = 0; i < 7; i++) {
      const ph = (t * 1.9 + i / 7 + (s > 0 ? 0.5 : 0)) % 1;
      ell(ctx, cx + s * (46 + ph * 34) * u + Math.sin(ph * 7 + s) * 5 * u,
          noseY + (46 + ph * 190) * u,
          (5 + ph * 20) * u, (4 + ph * 13) * u,
          s > 0 ? `rgba(255,214,160,${0.17 * (1 - ph)})` : `rgba(232,222,212,${0.15 * (1 - ph)})`);
    }
    // castor-oil grime streaks along the flank
    for (let i = 0; i < 3; i++) {
      line(ctx, cx + s * (40 - i * 5) * u, noseY + (40 + i * 9) * u,
           cx + s * (34 - i * 6) * u, cy + (66 + i * 16) * u,
           'rgba(38,20,12,0.30)', (3.4 - i * 0.7) * u);
    }
  }
  // dust kicked up on final: propwash worrying the threshold grass
  if (st.finalApproach) {
    for (let i = 0; i < 9; i++) {
      const ph = (t * 1.4 + i / 9) % 1;
      const dx = (i % 2 ? 1 : -1) * (170 + ph * 230) * u;
      ell(ctx, cx + dx, lowerY + (92 + ph * 52) * u,
          (16 + ph * 52) * u, (7 + ph * 18) * u,
          `rgba(226,196,150,${0.30 * (1 - ph)})`);
    }
  }
  // damage smoke
  if (st.damage > 45) {
    for (let i = 0; i < 4; i++) {
      const ph = (t * 1.7 + i / 4) % 1;
      ell(ctx, cx + Math.sin(ph * 9 + i) * 14 * u, noseY + ph * 130 * u,
          (8 + ph * 22) * u, (6 + ph * 16) * u, `rgba(45,40,42,${0.34 * (1 - ph)})`);
    }
  }
  ctx.restore();
}

// ---- cockpit ---------------------------------------------------------------
function gauge(ctx, x, y, r, label, frac, ticks, needleColor, labelAbove) {
  // brass rim + lit face
  const rg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.2, x, y, r * 1.12);
  rg.addColorStop(0, '#f0c268'); rg.addColorStop(0.75, BRASS); rg.addColorStop(1, '#7c5518');
  ell(ctx, x, y, r * 1.1, r * 1.1, rg);
  const fg = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
  fg.addColorStop(0, '#2c2118'); fg.addColorStop(0.8, '#171009'); fg.addColorStop(1, '#0d0906');
  ell(ctx, x, y, r, r, fg);
  // amber backlight halo
  ctx.save();
  ctx.shadowColor = 'rgba(255,170,60,0.85)'; ctx.shadowBlur = r * 0.55;
  ell(ctx, x, y, r * 0.97, r * 0.97, null, 'rgba(255,180,80,0.35)', 2);
  ctx.restore();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < ticks.length; i++) {
    const a = a0 + (a1 - a0) * (i / (ticks.length - 1));
    const c = Math.cos(a), s = Math.sin(a);
    line(ctx, x + c * r * 0.78, y + s * r * 0.78, x + c * r * 0.92, y + s * r * 0.92,
         '#ffcf8a', Math.max(2, r * 0.045));
    ctx.fillStyle = '#ffd9a0';
    ctx.font = `bold ${r * 0.255}px Georgia, serif`;
    ctx.fillText(ticks[i], x + c * r * 0.63, y + s * r * 0.63);
  }
  ctx.fillStyle = '#ffd98a';
  ctx.font = `bold ${Math.max(13, r * 0.24)}px Georgia, serif`;
  ctx.fillText(label, x, labelAbove ? y - r * 1.1 - 13 : y + r * 1.1 + 15);
  // needle with glow
  const na = a0 + (a1 - a0) * Math.min(1, Math.max(0, frac));
  ctx.save();
  ctx.shadowColor = needleColor || '#ffb347'; ctx.shadowBlur = 9;
  line(ctx, x - Math.cos(na) * r * 0.18, y - Math.sin(na) * r * 0.18,
       x + Math.cos(na) * r * 0.82, y + Math.sin(na) * r * 0.82,
       needleColor || '#ffd9a0', Math.max(3, r * 0.07));
  ctx.restore();
  ell(ctx, x, y, r * 0.11, r * 0.11, BRASS, WOOD_DK, 1.5);
  // glass sheen + dawn reflection streaks across the glass
  ctx.beginPath();
  ctx.ellipse(x - r * 0.34, y - r * 0.42, r * 0.42, r * 0.20, -0.7, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,240,210,0.13)'; ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r * 0.97, 0, Math.PI * 2); ctx.clip();
  poly(ctx, [[x - r * 0.75, y + r * 0.55], [x + r * 0.15, y - r * 1.05],
             [x + r * 0.48, y - r * 1.05], [x - r * 0.42, y + r * 0.55]],
       'rgba(255,206,130,0.13)');
  poly(ctx, [[x + r * 0.30, y + r * 0.75], [x + r * 0.95, y - r * 0.45],
             [x + r * 1.1, y - r * 0.3], [x + r * 0.48, y + r * 0.85]],
       'rgba(255,206,130,0.08)');
  ctx.restore();
}

export function drawCockpit(ctx, W, H, st, t) {
  const u = Math.min(W, H) / 800;
  // deep dawn-gold wash: the whole cockpit sits inside the sunrise
  const gold = ctx.createRadialGradient(W * 0.38, H * 0.30, 30, W * 0.38, H * 0.30, W * 0.78);
  gold.addColorStop(0, 'rgba(255,196,110,0.26)');
  gold.addColorStop(0.5, 'rgba(255,168,92,0.10)');
  gold.addColorStop(1, 'rgba(255,150,80,0)');
  ctx.fillStyle = gold; ctx.fillRect(0, 0, W, H);
  // sun flare spilling through the cabane struts
  for (const [fx, fy, fr, fa] of [[0.335, 0.30, 120, 0.30], [0.30, 0.36, 54, 0.34],
                                  [0.665, 0.27, 84, 0.20], [0.42, 0.22, 40, 0.26]]) {
    const fg = ctx.createRadialGradient(W * fx, H * fy, 0, W * fx, H * fy, fr * u);
    fg.addColorStop(0, `rgba(255,232,180,${fa})`);
    fg.addColorStop(1, 'rgba(255,210,140,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(W * fx, H * fy, fr * u, 0, Math.PI * 2); ctx.fill();
  }
  // flare streaks along the strut lines
  line(ctx, W * 0.295, H * 0.60, W * 0.345, H * 0.20, 'rgba(255,220,160,0.30)', 7 * u);
  line(ctx, W * 0.705, H * 0.60, W * 0.655, H * 0.20, 'rgba(255,220,160,0.20)', 6 * u);
  // upper wing overhead with centre cutout
  const wg = ctx.createLinearGradient(0, 0, 0, 92 * u);
  wg.addColorStop(0, '#8a6a42'); wg.addColorStop(1, LINEN_LO);
  poly(ctx, [[-20, -10], [W * 0.40, -10], [W * 0.455, 58 * u], [W * 0.30, 76 * u], [-20, 88 * u]], wg, 'rgba(70,45,20,0.6)', 2);
  poly(ctx, [[W + 20, -10], [W * 0.60, -10], [W * 0.545, 58 * u], [W * 0.70, 76 * u], [W + 20, 88 * u]], wg, 'rgba(70,45,20,0.6)', 2);
  for (let i = 0; i < 9; i++) {
    line(ctx, W * 0.04 * i + 10, 0, W * 0.04 * i + 4, 82 * u, 'rgba(110,78,40,0.5)', 2);
    line(ctx, W - W * 0.04 * i - 10, 0, W - W * 0.04 * i - 4, 82 * u, 'rgba(110,78,40,0.5)', 2);
  }
  // cabane struts
  for (const s of [-1, 1]) {
    line(ctx, W / 2 + s * W * 0.205, 66 * u, W / 2 + s * W * 0.165, H * 0.60, WOOD, 13 * u);
    line(ctx, W / 2 + s * W * 0.205, 66 * u, W / 2 + s * W * 0.165, H * 0.60, 'rgba(255,190,110,0.35)', 3 * u);
  }

  // prop blur arc ahead of the cowling
  ctx.save();
  ctx.translate(W / 2, H * 0.575);
  ctx.scale(1, 0.55);
  const pg = ctx.createRadialGradient(0, 0, 30 * u, 0, 0, 210 * u);
  pg.addColorStop(0, 'rgba(70,52,38,0)');
  pg.addColorStop(0.8, 'rgba(70,52,38,0.10)');
  pg.addColorStop(0.97, 'rgba(90,64,42,0.30)');
  pg.addColorStop(1, 'rgba(90,64,42,0)');
  ctx.beginPath(); ctx.arc(0, 0, 210 * u, 0, Math.PI * 2);
  ctx.fillStyle = pg; ctx.fill();
  ctx.restore();

  // cowling hump
  const cg = ctx.createLinearGradient(0, H * 0.52, 0, H * 0.66);
  cg.addColorStop(0, CRIMSON_HI); cg.addColorStop(1, CRIMSON_LO);
  poly(ctx, [[W * 0.385, H * 0.665], [W * 0.43, H * 0.555], [W * 0.57, H * 0.555],
             [W * 0.615, H * 0.665]], cg, 'rgba(50,12,8,0.55)', 2);
  line(ctx, W * 0.43, H * 0.555, W * 0.57, H * 0.555, 'rgba(255,190,110,0.8)', 3 * u);

  // windscreen frame + glass
  const wsTop = H * 0.205, wsBot = H * 0.615;
  ctx.beginPath();
  ctx.moveTo(W * 0.295, wsBot); ctx.lineTo(W * 0.345, wsTop);
  ctx.lineTo(W * 0.655, wsTop); ctx.lineTo(W * 0.705, wsBot); ctx.closePath();
  ctx.fillStyle = 'rgba(190,220,235,0.07)'; ctx.fill();
  poly(ctx, [[W * 0.40, wsBot], [W * 0.47, wsTop], [W * 0.53, wsTop], [W * 0.46, wsBot]],
       'rgba(255,235,200,0.06)');
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 9 * u; ctx.stroke();
  line(ctx, W * 0.5, wsTop, W * 0.5, wsBot, 'rgba(58,42,26,0.85)', 5 * u);
  // ring sight
  ell(ctx, W / 2, H * 0.44, 17 * u, 17 * u, null, 'rgba(40,30,20,0.9)', 3.4 * u);
  line(ctx, W / 2, H * 0.44 + 17 * u, W / 2, H * 0.60, '#3a2a1a', 4 * u);
  ell(ctx, W / 2, H * 0.44, 2.6 * u, 2.6 * u, '#2c2118');

  // instrument panel: varnished wood, curved coaming
  const pTop = H * 0.615;
  const wood = ctx.createLinearGradient(0, pTop, 0, H);
  wood.addColorStop(0, '#8a5a30'); wood.addColorStop(0.35, WOOD); wood.addColorStop(1, WOOD_DK);
  ctx.beginPath();
  ctx.moveTo(-10, H + 10); ctx.lineTo(-10, pTop + 46 * u);
  ctx.quadraticCurveTo(W * 0.5, pTop - 34 * u, W + 10, pTop + 46 * u);
  ctx.lineTo(W + 10, H + 10); ctx.closePath();
  ctx.fillStyle = wood; ctx.fill();
  // grain
  ctx.save(); ctx.clip();
  for (let i = 0; i < 26; i++) {
    const gy = pTop + 8 * u + i * 13 * u;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 42) {
      const y = gy + Math.sin(x * 0.011 + i * 2.7) * 3.2 * u;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = i % 2 ? 'rgba(40,22,8,0.30)' : 'rgba(255,205,140,0.13)';
    ctx.lineWidth = 1.6 * u; ctx.stroke();
  }
  // warm lamp wash across the panel
  const lamp = ctx.createRadialGradient(W / 2, pTop + 90 * u, 40, W / 2, pTop + 90 * u, W * 0.55);
  lamp.addColorStop(0, 'rgba(255,180,90,0.20)'); lamp.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = lamp; ctx.fillRect(0, pTop - 40 * u, W, H - pTop + 40 * u);
  ctx.restore();
  // leather coaming along the top edge
  ctx.beginPath();
  ctx.moveTo(-10, pTop + 46 * u);
  ctx.quadraticCurveTo(W * 0.5, pTop - 34 * u, W + 10, pTop + 46 * u);
  ctx.strokeStyle = '#3d2417'; ctx.lineWidth = 17 * u; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-10, pTop + 40 * u);
  ctx.quadraticCurveTo(W * 0.5, pTop - 40 * u, W + 10, pTop + 40 * u);
  ctx.strokeStyle = 'rgba(255,190,110,0.45)'; ctx.lineWidth = 3 * u; ctx.stroke();
  // brass screws
  for (const fx of [0.03, 0.25, 0.5, 0.75, 0.97]) {
    ell(ctx, W * fx, H - 18 * u, 5 * u, 5 * u, BRASS, WOOD_DK, 1.4 * u);
  }

  // gauges
  const gy = pTop + 118 * u, big = 74 * u, small = 52 * u;
  gauge(ctx, W * 0.155, gy, big, 'ALT · 100 FT', (st.altFt % 1000) / 1000,
        ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
  gauge(ctx, W * 0.335, gy, big, 'MPH', st.speed * 2.237 / 140,
        ['0', '20', '40', '60', '80', '100', '120', '140']);
  // artificial horizon ball (centre, biggest)
  {
    const x = W * 0.5, y = gy - 6 * u, r = 82 * u;
    const rg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.2, x, y, r * 1.12);
    rg.addColorStop(0, '#f0c268'); rg.addColorStop(0.75, BRASS); rg.addColorStop(1, '#7c5518');
    ell(ctx, x, y, r * 1.1, r * 1.1, rg);
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
    ctx.translate(x, y); ctx.rotate(-st.roll);
    const off = st.pitch * r * 1.15;
    ctx.fillStyle = '#7fa8c9'; ctx.fillRect(-r * 1.4, -r * 1.4 + off, r * 2.8, r * 1.4);
    ctx.fillStyle = '#8a5a30'; ctx.fillRect(-r * 1.4, off, r * 2.8, r * 1.4);
    ctx.fillStyle = '#ffd9a0'; ctx.fillRect(-r * 1.4, off - 2, r * 2.8, 4);
    for (const f of [-0.45, -0.22, 0.22, 0.45]) {
      ctx.fillStyle = 'rgba(255,240,210,0.85)';
      ctx.fillRect(-r * 0.30, off + f * r - 1.5, r * 0.60, 3);
    }
    ctx.restore();
    ctx.save();
    ctx.shadowColor = 'rgba(255,170,60,0.8)'; ctx.shadowBlur = r * 0.5;
    ell(ctx, x, y, r * 0.98, r * 0.98, null, 'rgba(255,180,80,0.4)', 2);
    ctx.restore();
    // fixed aircraft symbol
    line(ctx, x - r * 0.52, y, x - r * 0.14, y, '#ffd24a', 5 * u);
    line(ctx, x + r * 0.14, y, x + r * 0.52, y, '#ffd24a', 5 * u);
    ell(ctx, x, y, 4.5 * u, 4.5 * u, '#ffd24a');
    // label plate drawn after the stick (below) so the stick never
    // strikes through the word
  }
  gauge(ctx, W * 0.665, gy, big, 'COMPASS', ((st.hdgDeg % 360) / 360),
        ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], '#9fd8ff');
  gauge(ctx, W * 0.825, gy - 26 * u, small, 'FUEL', st.fuel / 100,
        ['0', '¼', '½', '¾', 'F'], st.fuel < 22 ? '#ff6a4a' : '#ffd9a0', true);
  gauge(ctx, W * 0.825, gy + 78 * u, small, 'RPM ×100', st.rpm * 16 / 18,
        ['0', '4', '8', '12', '16']);
  gauge(ctx, W * 0.070, gy + 84 * u, small * 0.86, 'CLIMB', 0.5 + st.vspeed * 0.045,
        ['-10', '-5', '0', '5', '10']);


  // throttle quadrant (left) + stick (centre bottom)
  const qx = W * 0.278, qy = H - 62 * u;
  ctx.strokeStyle = '#2e1c10'; ctx.lineWidth = 8 * u;
  ctx.beginPath(); ctx.arc(qx, qy, 44 * u, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  const ta = Math.PI * (1.95 - st.throttle * 0.9);
  line(ctx, qx, qy, qx + Math.cos(ta) * 52 * u, qy + Math.sin(ta) * 52 * u, '#2e1c10', 7 * u);
  ell(ctx, qx + Math.cos(ta) * 56 * u, qy + Math.sin(ta) * 56 * u, 11 * u, 11 * u, CRIMSON, CRIMSON_LO, 2);
  ctx.fillStyle = '#ffd9a0'; ctx.font = `bold ${14 * u}px Georgia, serif`;
  ctx.fillText('THROTTLE', qx, qy + 26 * u);

  const stickX = W * 0.5 + (st.stickX || 0) * 46 * u;
  const stickY = H - 118 * u - (st.stickY || 0) * 26 * u;
  line(ctx, W * 0.5, H + 6, stickX, stickY, '#2e1c10', 13 * u);
  ell(ctx, stickX, stickY, 15 * u, 19 * u, WOOD, WOOD_DK, 2);
  ell(ctx, stickX, stickY - 12 * u, 8 * u, 7 * u, '#8a5a33');

  // HORIZON label plate over the stick shaft
  ctx.fillStyle = 'rgba(23,16,9,0.92)';
  ctx.beginPath(); ctx.roundRect(W * 0.5 - 52 * u, gy + 82 * u, 104 * u, 24 * u, 6 * u); ctx.fill();
  ctx.strokeStyle = 'rgba(217,164,65,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = '#e8b96a'; ctx.font = `bold ${15 * u}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('HORIZON', W * 0.5, gy + 95 * u);

  // brass maker's plate (after stick, wide enough for its text)
  const px = W * 0.5, py = H - 30 * u;
  ctx.fillStyle = '#a87c2e';
  ctx.beginPath(); ctx.roundRect(px - 215 * u, py - 16 * u, 430 * u, 32 * u, 6 * u); ctx.fill();
  ctx.strokeStyle = '#6e4f16'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#3d2a08'; ctx.font = `bold ${17 * u}px Georgia, serif`;
  ctx.fillText('THE DAWN COURIER · No. 8 · PORT AUBE', px, py + 1);
}
