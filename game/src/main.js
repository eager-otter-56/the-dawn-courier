// THE DAWN COURIER — a 1918 biplane mail flight over a dawn archipelago.
// Software-3D canvas renderer (projected polygons, painter's algorithm),
// inertial flight model with stall / ground effect / landing judgement,
// eight golden mail rings, then home to the harbour runway.

import {
  ISLANDS, RINGS, RING_R, RUNWAY, START, LIGHTHOUSE, RIVER,
  HOUSES, TREES, CLOUDS, BOATS, HANGARS, heightAt, hash2, fbm,
} from './world.js';
import { drawChasePlane, drawCockpit } from './plane.js';
import { drawHUD } from './hud.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let W = 1280, H = 800;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
function angDiff(a, b) { return ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI; }
const audio = new FlightAudio();

// ---- state -----------------------------------------------------------------
const st = {};
let log = [];
let particles = [];
let phase = 'title'; // title | fly | result
let paused = false, showHelp = false;
let result = null;
let simT = 0;
// between-sortie economy: repairs cost train-clock minutes, or the
// torn canvas flies again as-is (chosen on the result screen, keys 1/2)
let carryParts = null, nextDelayMin = 0;

function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
function addLog(msg, hot) {
  log.push({ time: fmtTime(st.time || 0), msg, hot: !!hot });
  if (log.length > 14) log.shift();
}

function syncDamage() {
  const q = st.parts;
  st.damage = Math.round(100 - (q.canvas * 0.35 + q.engine * 0.25 +
                                q.gear * 0.2 + q.rigging * 0.2));
}
function damagePart(part, amount, msg) {
  const before = Math.round(st.parts[part]);
  st.parts[part] = Math.max(0, st.parts[part] - amount);
  syncDamage();
  if (msg && Math.round(st.parts[part]) < before) {
    st.incidents.push({ time: fmtTime(st.time), msg });
    addLog(msg, true);
  }
}

function resetFlight() {
  Object.assign(st, {
    pos: { x: START.x, y: START.y, z: START.z },
    hdg: START.hdg, pitch: 0.02, roll: 0,
    pitchRate: 0, rollRate: 0,
    speed: 40, throttle: 0.68, vspeed: 0,
    fuel: 100, damage: 0, ringIdx: 0, score: 0,
    time: 0, view: 'chase', propAngle: 0, slip: 0,
    stickX: 0, stickY: 0, stall: false, landed: false,
    finalApproach: false, ringDist: 0, ringBearingRel: 0,
    windLabel: 'NW 8 KT', onGround: false, touchdown: null,
    altFt: 0, spdKt: 0, hdgDeg: 90, rpm: 0.7, timeStr: '00:00',
    warnedFuel: false, missedRing: false, prevRingSide: null,
    flaps: false, braking: false, chain: 0, bestChain: 0, ringBonus: 0,
    ringScores: [], trace: [], traceT: 0,
    drop: null, morning: 0,
    // component condition (%), incident log, and the mail-train clock:
    // takeoff 06:31, train departs Port Aube 06:39 (trainAt seconds)
    parts: carryParts ? { ...carryParts }
      : { canvas: 100, engine: 100, gear: 100, rigging: 100 },
    incidents: [], goArounds: 0, trainAt: 480, trainLeft: 480,
    repairChoice: null, wakeCooldown: 0, diveWarned: false,
  });
  if (nextDelayMin > 0) st.time = nextDelayMin * 60;
  carryParts = null; nextDelayMin = 0;
  syncDamage();
  log = []; particles = []; result = null;
  if (st.time > 0) addLog(`Repairs took ${Math.round(st.time / 60)} min — train clock running`, true);
  addLog('Engine started — rotary coughing awake');
  addLog('Mail aboard: 8 sacks for the islands');
  addLog('Wind NW 8 kt · dawn clear over Port Aube');
  addLog('Course east — first ring dead ahead', true);
  updateDerived(0);
}

function targetPoint() {
  if (st.ringIdx < RINGS.length) return RINGS[st.ringIdx];
  return { x: (RUNWAY.x1 + RUNWAY.x2) / 2, y: RUNWAY.y, z: RUNWAY.z };
}
function ringNormal(i) {
  const prev = i === 0 ? START : RINGS[i - 1];
  const r = RINGS[i];
  const dx = r.x - prev.x, dy = r.y - (prev.y || 260), dz = r.z - prev.z;
  const len = Math.hypot(dx, dy, dz) || 1;
  return { x: dx / len, y: dy / len, z: dz / len };
}

function updateDerived(dt) {
  st.altFt = Math.max(0, st.pos.y * 3.281);
  st.spdKt = st.speed * 1.944;
  st.hdgDeg = ((st.hdg / DEG) % 360 + 360) % 360;
  st.rpm = st.fuel > 0 ? 0.22 + st.throttle * 0.78 : Math.max(0.06, st.rpm - dt * 0.2);
  st.timeStr = fmtTime(st.time);
  st.trainLeft = st.trainAt - st.time;
  const tp = targetPoint();
  const dx = tp.x - st.pos.x, dz = tp.z - st.pos.z;
  st.ringDist = Math.hypot(dx, dz, (tp.y || 0) - st.pos.y);
  st.ringBearingRel = angDiff(Math.atan2(dx, dz), st.hdg);
  // final approach: all rings done, lined up west of the runway, low
  st.finalApproach = st.ringIdx >= RINGS.length && !st.landed &&
    st.pos.x < RUNWAY.x1 + 60 && st.pos.x > RUNWAY.x1 - 1900 &&
    Math.abs(st.pos.z - RUNWAY.z) < 190 && st.pos.y < RUNWAY.y + 190 &&
    Math.abs(angDiff(st.hdg, Math.PI / 2)) < 0.5;
}

// ---- input -----------------------------------------------------------------
const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  audio.ensure();
  if (e.code === 'Enter') {
    if (phase === 'title') { resetFlight(); phase = 'fly'; }
    else if (phase === 'result') { resetFlight(); phase = 'fly'; }
  }
  if (e.code === 'KeyR' && phase !== 'title') { resetFlight(); phase = 'fly'; }
  if (e.code === 'KeyC' && phase === 'fly') st.view = st.view === 'chase' ? 'cockpit' : 'chase';
  if (e.code === 'KeyP' && phase === 'fly') paused = !paused;
  if (e.code === 'KeyH') showHelp = !showHelp;
  if (e.code === 'KeyM') addLog(audio.toggleMute() ? 'Sound off' : 'Sound on');
  if (e.code === 'KeyG' && phase === 'fly' && st.finalApproach && !st.landed) {
    // go around: full throttle, climb away, come back — costs ~2 min
    // of train clock and 250 pts, saves the gear if the sink is bad
    st.goArounds++;
    st.throttle = 1; st.pitch = Math.max(st.pitch, 0.16);
    st.score = Math.max(0, st.score - 250);
    addLog(`Go-around! Full throttle — train margin ${fmtTime(Math.max(0, st.trainLeft))} and shrinking`, true);
    audio.fanfare();
  }
  if (phase === 'result' && (e.code === 'Digit1' || e.code === 'Digit2')) {
    if (e.code === 'Digit1') {
      st.repairChoice = 'repair';
      carryParts = { canvas: 100, engine: 100, gear: 100, rigging: 100 };
      nextDelayMin = 6;
    } else {
      st.repairChoice = 'fly-torn';
      carryParts = { ...st.parts };
      nextDelayMin = 0;
    }
    statusEl.textContent = st.repairChoice === 'repair'
      ? 'Canvas repair booked: 6 minutes against the train clock. Enter to fly.'
      : 'Flying torn: no delay, canvas stays as-is. Enter to fly.';
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointerdown', () => {
  audio.ensure();
  if (phase === 'title') { resetFlight(); phase = 'fly'; }
  else if (phase === 'result') { resetFlight(); phase = 'fly'; }
});

// ---- flight model ------------------------------------------------------------
function stepPhysics(dt) {
  const pitchIn = (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0) -
                  (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0);
  const rollIn = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) -
                 (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
  st.stickX = lerp(st.stickX, rollIn, dt * 8);
  st.stickY = lerp(st.stickY, pitchIn, dt * 8);
  if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal')) {
    st.throttle = clamp(st.throttle + dt * 0.55, 0, 1);
  }
  if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus')) {
    st.throttle = clamp(st.throttle - dt * 0.55, 0, 1);
  }
  const braking = keys.has('Space');
  st.flaps = braking; st.braking = braking && st.onGround;
  st.traceT += dt;
  if (st.traceT >= 0.5) {
    st.traceT = 0;
    st.trace.push({ alt: Math.max(0, st.pos.y), spd: st.speed });
    if (st.trace.length > 1400) st.trace.shift();
  }
  const groundY = Math.max(heightAt(st.pos.x, st.pos.z), 0);
  const agl = st.pos.y - groundY;

  if (st.onGround) {
    // rollout / taxi: throttle can lift off again, brake stops her
    const accel = (st.fuel > 0 ? st.throttle * 4.6 : 0) - 0.0016 * st.speed * st.speed -
                  (braking ? 5.2 : 0.55);
    st.speed = Math.max(0, st.speed + accel * dt);
    st.hdg += rollIn * dt * clamp(st.speed / 16, 0, 1) * 0.35;
    st.roll = lerp(st.roll, 0, dt * 4);
    st.pitch = lerp(st.pitch, st.speed > 26 ? 0.10 : 0.015, dt * 2.2);
    st.pos.x += Math.sin(st.hdg) * st.speed * dt;
    st.pos.z += Math.cos(st.hdg) * st.speed * dt;
    st.pos.y = Math.max(heightAt(st.pos.x, st.pos.z), 0) + 2.2;
    st.vspeed = 0;
    if (st.speed > 27 && pitchIn > 0 && agl < 30) {
      st.onGround = false; st.landed = false;
      addLog('Airborne again — mind the mail!');
    } else if (st.speed < 1.2 && st.touchdown) {
      finishFlight(st.touchdown);
    }
    st.time += dt;
    burnFuel(dt);
    return;
  }

  // angular inertia: heavy controls, limited rates
  const authority = clamp(st.speed / 34, 0.35, 1.15);
  const targetPitchRate = pitchIn * 0.42 * authority -
    (st.stall ? 0.55 : 0) + (pitchIn === 0 ? -st.pitch * 0.22 : 0);
  const targetRollRate = rollIn * 1.15 * authority + (rollIn === 0 ? -st.roll * 0.85 : 0);
  st.pitchRate += clamp(targetPitchRate - st.pitchRate, -dt * 1.5, dt * 1.5);
  st.rollRate += clamp(targetRollRate - st.rollRate, -dt * 3.2, dt * 3.2);
  st.pitch = clamp(st.pitch + st.pitchRate * dt, -0.72, 0.62);
  st.roll = clamp(st.roll + st.rollRate * dt, -1.08, 1.08);
  // coordinated turn from bank
  st.hdg += Math.tan(st.roll) * 9.81 / Math.max(st.speed, 17) * 0.85 * dt;
  st.slip = lerp(st.slip, -st.roll * 0.35, dt * 3);

  // speed: thrust, drag, gravity along the flight path, flap/brake drag
  const thrust = st.fuel > 0 ? st.throttle * 5.4 : 0;
  const drag = 0.0019 * st.speed * st.speed * (braking ? 2.1 : 1);
  st.speed = clamp(st.speed + (thrust - drag - 9.81 * Math.sin(st.pitch) * 0.88) * dt, 4, 68);

  const stallSpeed = braking ? 17.5 : 21.5;
  st.stall = st.speed < stallSpeed && agl > 6;
  let sink = 0;
  if (st.speed < stallSpeed + 6) sink = (stallSpeed + 6 - st.speed) * 0.55;
  if (braking) sink *= 0.55;                       // flaps: more lift
  if (agl < 14) sink *= clamp(agl / 14, 0.25, 1);  // ground effect cushion
  st.vspeed = st.speed * Math.sin(st.pitch) * 0.94 - sink - 0.7;

  // wind: NW breeze + gentle gusts
  const gust = Math.sin(simT * 0.6) * 1.1 + Math.sin(simT * 1.7) * 0.5;
  const windX = 3.4 + gust, windZ = -2.4 + gust * 0.4;
  st.pos.x += (Math.sin(st.hdg) * st.speed * Math.cos(st.pitch) + windX) * dt;
  st.pos.z += (Math.cos(st.hdg) * st.speed * Math.cos(st.pitch) + windZ) * dt;
  st.pos.y += st.vspeed * dt;
  st.pos.y = Math.min(st.pos.y, 1500);
  st.time += dt;
  burnFuel(dt);

  if (st.speed > 57) { // dive buffet strains the rigging wires
    damagePart('rigging', dt * 2.2,
      st.diveWarned ? null : 'Dive buffet — rigging wires stretching');
    st.diveWarned = true;
    if (Math.random() < dt * 0.5) addLog('Rigging singing — ease the dive!');
  }
  // rival's wake: blunder through it and the canvas pays
  st.wakeCooldown = Math.max(0, st.wakeCooldown - dt);
  if (st.ringIdx < RINGS.length && st.wakeCooldown === 0) {
    const tp = RINGS[st.ringIdx];
    const a = 3.05 + (simT - 12.34) * 0.07;
    const rx = tp.x + Math.cos(a) * 300, rz = tp.z + Math.sin(a) * 300;
    const ry = (tp.y || 280) + 28;
    if (Math.hypot(st.pos.x - rx, st.pos.y - ry, st.pos.z - rz) < 72) {
      st.wakeCooldown = 25;
      damagePart('canvas', 9, 'Rival wake — canvas torn, holding');
      damagePart('rigging', 4, null);
      st.roll += 0.22;
    }
  }
  checkRing();
  checkGroundContact(groundY);
}

function burnFuel(dt) {
  if (st.fuel > 0) {
    st.fuel = Math.max(0, st.fuel - dt * (0.10 + st.throttle * 0.30));
    if (st.fuel < 22 && !st.warnedFuel) {
      st.warnedFuel = true;
      addLog('Fuel low — the tank gauge is sulking');
    }
    if (st.fuel === 0) addLog('Engine silent — glide her home!', true);
  }
}

function checkRing() {
  if (st.ringIdx >= RINGS.length) return;
  const r = RINGS[st.ringIdx];
  const n = ringNormal(st.ringIdx);
  const dx = st.pos.x - r.x, dy = st.pos.y - r.y, dz = st.pos.z - r.z;
  const side = dx * n.x + dy * n.y + dz * n.z;
  const radial = Math.hypot(dx - side * n.x, dy - side * n.y, dz - side * n.z);
  const crossed = st.prevRingSide !== null && st.prevRingSide < 0 && side >= 0;
  if ((crossed && radial < RING_R) || Math.hypot(dx, dy, dz) < 30) {
    const quality = radial < 19 ? 'PERFECT' : radial < 39 ? 'GREAT' : 'THROUGH';
    const bonus = quality === 'PERFECT' ? 500 : quality === 'GREAT' ? 250 : 0;
    st.score += 1000 + bonus;
    st.ringBonus += bonus;
    (st.ringScores = st.ringScores || []).push(1000 + bonus);
    st.chain = quality === 'THROUGH' ? 0 : (st.chain || 0) + 1;
    st.bestChain = Math.max(st.bestChain || 0, st.chain);
    st.ringIdx++;
    st.prevRingSide = null;
    st.missedRing = false;
    audio.chime();
    burst(r.x, r.y, r.z, 42, '#ffd24a');
    // the sack goes over the side under a little parachute
    st.drop = { x: st.pos.x, y: st.pos.y - 6, z: st.pos.z,
                vx: Math.sin(st.hdg) * st.speed * 0.55, vy: -3,
                vz: Math.cos(st.hdg) * st.speed * 0.55, age: 0 };
    if (st.ringIdx < RINGS.length) {
      addLog(`✉ Sack ${st.ringIdx} delivered — ${quality}! Next: ${RINGS[st.ringIdx].name}`, true);
    } else {
      addLog('✉ All 8 sacks delivered! Land at Port Aube', true);
      audio.fanfare();
    }
    statusEl.textContent = `Ring ${st.ringIdx} of ${RINGS.length} delivered`;
    return;
  }
  if (crossed && radial >= RING_R && !st.missedRing) {
    st.missedRing = true;
    if (radial < RING_R + 24) {
      damagePart('canvas', 18, 'Clipped the ring — canvas torn');
      burst(st.pos.x, st.pos.y, st.pos.z, 26, '#f2e3c2');
    } else {
      addLog('Missed the ring — circle back for it');
    }
  }
  st.prevRingSide = side;
}

function checkGroundContact(groundY) {
  if (st.pos.y > groundY + 2.2) return;
  const onRunway = st.pos.x > RUNWAY.x1 - 15 && st.pos.x < RUNWAY.x2 + 15 &&
                   Math.abs(st.pos.z - RUNWAY.z) < RUNWAY.halfWidth;
  const inWater = heightAt(st.pos.x, st.pos.z) < 0;
  const hard = st.vspeed < -7 || Math.abs(st.roll) > 0.62 || st.speed > 52;
  st.pos.y = groundY + 2.2;
  if (hard || st.vspeed < -11) {
    st.parts = { canvas: 12, engine: 20, gear: 4, rigging: 30 };
    syncDamage();
    st.incidents.push({ time: fmtTime(st.time), msg: 'Wrecked on arrival — airframe written off' });
    audio.thud(true);
    burst(st.pos.x, st.pos.y + 3, st.pos.z, 70, '#ff8a4a');
    finishFlight({ kind: inWater ? 'ditched-hard' : 'crash', onRunway });
    return;
  }
  // a landing (of some quality)
  const grade = st.vspeed > -1.6 && Math.abs(st.roll) < 0.14 ? 'GREASED IT ON'
    : st.vspeed > -3.2 ? 'FIRM BUT FAIR'
    : st.vspeed > -5 ? 'HEAVY ARRIVAL' : 'CRUNCHED THE GEAR';
  const dmg = clamp((-st.vspeed - 2.6) * 7, 0, 42) + (onRunway ? 0 : 12) + (inWater ? 18 : 0);
  if (dmg > 2) {
    damagePart('gear', dmg * 0.8,
      `Heavy arrival — gear strained (${Math.round(st.parts.gear - dmg * 0.8)}%)`);
    damagePart('canvas', dmg * 0.3, null);
    if (inWater) damagePart('engine', 22, 'Engine drowned — salt water in the cylinders');
  }
  st.landed = true;
  st.onGround = true;
  st.touchdown = {
    kind: inWater ? 'ditched' : onRunway ? 'runway' : 'field',
    grade, vspeed: st.vspeed, speed: st.speed, onRunway,
    centre: Math.abs(st.pos.z - RUNWAY.z),
  };
  audio.thud(st.vspeed < -4.5);
  burst(st.pos.x, st.pos.y + 1, st.pos.z, 30, '#e8d9b8');
  addLog(`Touchdown — ${grade.toLowerCase()}`, true);
  if (inWater) finishFlight(st.touchdown);
}

function finishFlight(td) {
  if (phase === 'result') return;
  phase = 'result';
  const ringsDone = st.ringIdx;
  const timeBonus = Math.max(0, Math.round(2600 - st.time * 4.5));
  const fuelBonus = Math.round(st.fuel * 9);
  let landingBonus = 0;
  if (td.kind === 'runway') {
    landingBonus = td.grade === 'GREASED IT ON' ? 1800
      : td.grade === 'FIRM BUT FAIR' ? 1200
      : td.grade === 'HEAVY ARRIVAL' ? 600 : 250;
    if (td.centre < 12) landingBonus += 300;
  } else if (td.kind === 'field') landingBonus = 300;
  else if (td.kind === 'ditched') landingBonus = 150;
  const damagePenalty = Math.round(st.damage * 14);
  // the mail train: land before 06:39 and the sacks make the connection
  // at full rate; miss it and they go at local rate, plus a score hit
  const trainMargin = st.trainAt - st.time;
  const trainBonus = trainMargin >= 0 ? Math.round(trainMargin * 2)
                                       : Math.round(trainMargin * 6);
  const total = Math.max(0, st.score + timeBonus + fuelBonus + landingBonus
                             - damagePenalty + trainBonus);
  const grade = td.kind === 'crash' || td.kind === 'ditched-hard' ? '—'
    : total >= 12000 ? 'S' : total >= 10500 ? 'A' : total >= 8200 ? 'B'
    : total >= 5500 ? 'C' : 'D';
  const sackPay = Math.round(ringsDone * 42 * (trainMargin >= 0 ? 1 : 0.55));
  const ringPay = Math.round((st.ringBonus || 0) / 28);
  const landingPay = Math.round(landingBonus / 20);
  const timePay = trainMargin >= 0 ? Math.round(trainMargin / 3) : 0;
  const fuelCost = Math.round((100 - st.fuel) * 0.14);
  const q = st.parts;
  const repairCost = Math.round((100 - q.canvas) * 0.9 + (100 - q.rigging) * 0.5 +
                                (100 - q.gear) * 0.7 + (100 - q.engine) * 0.8);
  const net = sackPay + ringPay + landingPay + timePay - fuelCost - repairCost;
  // 18 feats on the post-office board; count what this round earned
  const feats = [
    ringsDone === 8, (st.bestChain || st.chain || 0) >= 3, (st.ringBonus || 0) >= 1500,
    td.kind === 'runway', td.grade === 'GREASED IT ON',
    td.kind === 'runway' && td.centre < 12, trainMargin > 60,
    trainMargin > 120, st.fuel > 30, st.fuel > 15,
    q.canvas >= 80, q.gear >= 95, st.goArounds === 0,
    st.time < 420, st.score >= 9000, ringsDone >= 6,
    st.incidents.length <= 1, total >= 12000,
  ].filter(Boolean).length;
  const achievements = [];
  if (td.kind === 'runway' && td.centre < 12) achievements.push('On the Numbers: touch down within 3 m of centreline');
  if (ringsDone === 8) achievements.push('Full Round: all 8 sacks delivered before sunrise');
  if (trainMargin >= 0) achievements.push(`Beat the Train: sacks aboard with ${fmtTime(trainMargin)} to spare`);
  if (q.canvas >= 95 && q.gear >= 95) achievements.push('Not a Scratch: finish a sortie with zero damage');
  if ((st.bestChain || st.chain || 0) >= 3) achievements.push(`Clean Threading: ${st.bestChain || st.chain} rings in a row, GREAT or better`);
  if (st.fuel > 30) achievements.push('Frugal Rotary: land with a third of the tank in hand');
  if (achievements.length === 0) achievements.push('The mail got through — that is the whole job');
  result = { td, ringsDone, timeBonus, fuelBonus, landingBonus, damagePenalty, total, grade,
             sackPay, ringPay, landingPay, timePay, fuelCost, repairCost, net,
             trainMargin, trainBonus, feats, featsTotal: 18,
             incidents: [...st.incidents],
             balance: 2840 + net, achievements: achievements.slice(0, 4) };
  st.score = total;
  carryParts = { ...st.parts }; nextDelayMin = 0; // default: fly torn
  statusEl.textContent = `Flight finished. Score ${total}.`;
}

function burst(x, y, z, n, color) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * 1.6;
    const sp = 7 + Math.random() * 20;
    particles.push({
      x, y, z, vx: Math.cos(a) * Math.cos(e) * sp, vy: Math.sin(e) * sp + 3,
      vz: Math.sin(a) * Math.cos(e) * sp, life: 0, ttl: 0.9 + Math.random() * 0.9,
      size: 1.6 + Math.random() * 2.6, color,
    });
  }
}

// ---- renderer ---------------------------------------------------------------
const SUN_AZ = 102 * DEG, SUN_EL = 0.115;
const sunDir = {
  x: Math.sin(SUN_AZ) * Math.cos(SUN_EL), y: Math.sin(SUN_EL),
  z: Math.cos(SUN_AZ) * Math.cos(SUN_EL),
};
let cam = null;

function makeCamera() {
  let pos, hdg, pitch, roll, focal;
  if (st.view === 'cockpit' && phase !== 'title') {
    pos = { x: st.pos.x, y: st.pos.y + 2.4, z: st.pos.z };
    hdg = st.hdg; pitch = st.pitch * 0.94 - 0.015; roll = st.roll * 0.92;
    focal = H * 0.88;
  } else {
    const back = 34, up = 12.5;
    pos = {
      x: st.pos.x - Math.sin(st.hdg) * back,
      y: st.pos.y + up,
      z: st.pos.z - Math.cos(st.hdg) * back,
    };
    hdg = st.hdg; pitch = st.pitch * 0.35 - 0.145; roll = st.roll * 0.60;
    // on final approach the camera looks further over the nose so the
    // runway stays in frame above the wing instead of behind it
    if (st.finalApproach) pitch -= 0.095;
    focal = H * 0.94;
  }
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const fwd = { x: Math.sin(hdg) * cp, y: sp, z: Math.cos(hdg) * cp };
  let right = { x: Math.cos(hdg), y: 0, z: -Math.sin(hdg) };
  let upv = {
    x: fwd.y * right.z - fwd.z * right.y,
    y: fwd.z * right.x - fwd.x * right.z,
    z: fwd.x * right.y - fwd.y * right.x,
  };
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const r2 = { x: right.x * cr - upv.x * sr, y: right.y * cr - upv.y * sr, z: right.z * cr - upv.z * sr };
  const u2 = { x: right.x * sr + upv.x * cr, y: right.y * sr + upv.y * cr, z: right.z * sr + upv.z * cr };
  right = r2; upv = u2;
  cam = { pos, fwd, right, up: upv, focal, hdg };
}

function toCam(x, y, z) {
  const dx = x - cam.pos.x, dy = y - cam.pos.y, dz = z - cam.pos.z;
  return {
    x: dx * cam.right.x + dy * cam.right.y + dz * cam.right.z,
    y: dx * cam.up.x + dy * cam.up.y + dz * cam.up.z,
    z: dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z,
  };
}
function project(x, y, z) {
  const c = toCam(x, y, z);
  if (c.z < 2) return null;
  return {
    x: W / 2 + (c.x / c.z) * cam.focal,
    y: H / 2 - (c.y / c.z) * cam.focal,
    z: c.z, s: cam.focal / c.z,
  };
}
// Polygon from world points, clipped against the near plane.
function poly3(pts, fill, stroke, lw) {
  let poly = pts.map((p) => toCam(p[0], p[1], p[2]));
  const clipped = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ain = a.z >= 3, bin = b.z >= 3;
    if (ain) clipped.push(a);
    if (ain !== bin) {
      const t = (3 - a.z) / (b.z - a.z);
      clipped.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: 3 });
    }
  }
  if (clipped.length < 3) return;
  ctx.beginPath();
  clipped.forEach((c, i) => {
    const sx = W / 2 + (c.x / c.z) * cam.focal;
    const sy = H / 2 - (c.y / c.z) * cam.focal;
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1.5; ctx.stroke(); }
}

function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function css(c, alpha) {
  return alpha === undefined
    ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`
    : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
}
function fogged(color, dist, azToSun) {
  // warm-to-cool dawn haze: gold toward the sunrise, mauve away from it
  const f = 1 - Math.exp(-dist / 3000);
  const warm = [246, 178, 108], cool = [158, 128, 158];
  const fog = mixRgb(cool, warm, clamp(azToSun * 0.62 + 0.5, 0, 1));
  return css(mixRgb(color, fog, Math.min(0.94, f * 1.02)));
}

function drawSky(t) {
  // st.morning (0..1) lifts one scene toward clear blue-gold morning so
  // the screenshot set is not all purple dawn (competitor-band variety)
  const m = st.morning || 0;
  const stops = [
    [0, [29, 27, 61], [64, 110, 168]],
    [0.30, [74, 44, 94], [110, 158, 205]],
    [0.52, [156, 74, 99], [168, 198, 224]],
    [0.68, [224, 119, 79], [240, 196, 140]],
    [0.80, [246, 169, 92], [252, 214, 150]],
    [0.88, [255, 217, 138], [255, 232, 178]],
    [1, [242, 176, 106], [250, 214, 150]],
  ];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  for (const [at, dawn, morn] of stops) g.addColorStop(at, css(mixRgb(dawn, morn, m)));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // fading stars up high (gone by full morning)
  for (let i = 0; i < 130 * (1 - m); i++) {
    const sx = hash2(i, 77) * W, sy = hash2(i, 78) * H * 0.34;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.9 + i * 1.7));
    ctx.fillStyle = `rgba(255,246,224,${(0.75 - sy / H * 1.9) * tw})`;
    ctx.fillRect(sx, sy, 2, 2);
  }
  // sun + glow
  const sc = {
    x: sunDir.x * cam.right.x + sunDir.y * cam.right.y + sunDir.z * cam.right.z,
    y: sunDir.x * cam.up.x + sunDir.y * cam.up.y + sunDir.z * cam.up.z,
    z: sunDir.x * cam.fwd.x + sunDir.y * cam.fwd.y + sunDir.z * cam.fwd.z,
  };
  if (sc.z > 0.08) {
    const sx = W / 2 + (sc.x / sc.z) * cam.focal;
    const sy = H / 2 - (sc.y / sc.z) * cam.focal;
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, H * 0.62);
    glow.addColorStop(0, 'rgba(255,236,180,0.95)');
    glow.addColorStop(0.12, 'rgba(255,196,110,0.55)');
    glow.addColorStop(0.45, 'rgba(255,150,80,0.20)');
    glow.addColorStop(1, 'rgba(255,140,80,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3cf'; ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy, 46, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,220,150,0.65)'; ctx.lineWidth = 5; ctx.stroke();
  }
}

const FIELD_PALETTE = [
  [150, 168, 78], [205, 176, 82], [108, 146, 66], [188, 132, 70],
  [128, 166, 80], [222, 194, 104], [92, 134, 62], [198, 154, 76],
  [164, 150, 72], [118, 158, 96], [176, 116, 66], [140, 172, 88],
];
function terrainColor(h, slope, x, z, t) {
  let c;
  if (h < 0.4) {
    // sea with depth tint, shore foam and dawn glitter
    c = mixRgb([16, 56, 100], [36, 130, 154], clamp((h + 26) / 26, 0, 1));
    if (h > -2.4) c = mixRgb(c, [240, 226, 190], clamp((h + 2.4) / 2.8, 0, 1) * 0.75);
    const cell = hash2(Math.floor(x / 55), Math.floor(z / 55) + Math.floor(t * 1.6) * 131);
    const eastness = clamp((x - cam.pos.x) / 1800 + 0.25, 0, 1);
    if (cell > 0.66 && eastness > 0.08) {
      c = mixRgb(c, [255, 216, 138], Math.min(0.95, (cell - 0.66) * 4.6) * eastness);
    }
    // long dawn swell bands so the bay reads as moving water, not a slab
    const swell = 0.5 + 0.5 * Math.sin((x * 0.6 + z) / 95 + t * 0.7);
    c = mixRgb(c, [120, 190, 205], swell * 0.16);
    // broad sun-path sheen on the water toward the sunrise
    const azSun = Math.cos(Math.atan2(x - cam.pos.x, z - cam.pos.z) - SUN_AZ);
    if (azSun > 0.62) c = mixRgb(c, [255, 196, 112], (azSun - 0.62) * 0.85);
    return c;
  }
  if (h < 3.2) {                                                       // beach + foam edge
    c = mixRgb([236, 210, 162], [250, 240, 214], clamp((3.2 - h) / 3.2, 0, 1) * 0.7);
    if (slope > 0.5) c = mixRgb(c, [122, 96, 78], 0.55);              // cliff foot
  }
  else if (slope > 0.62 && h < 128) {                                  // bare rock faces
    const n = fbm(x / 160 + 3, z / 160 + 8);
    c = mixRgb([140, 108, 84], [96, 76, 66], clamp((slope - 0.62) * 1.6, 0, 1) * 0.7 + n * 0.3);
    c = mixRgb(c, [255, 190, 120], 0.10);
  }
  else if (h < 50 && slope < 0.42) {                                   // patchwork fields
    // irregular parcels: warp the grid so field sizes/edges vary and the
    // quilt stops reading as a checkerboard
    const wx = x + 120 * Math.sin(z / 430) + 60 * Math.sin(z / 151 + 2);
    const wz = z + 110 * Math.cos(x / 470) + 55 * Math.sin(x / 173);
    const cx = Math.floor(wx / 268), cz = Math.floor(wz / 268);
    const fh = hash2(cx, cz);
    c = FIELD_PALETTE[Math.floor(fh * FIELD_PALETTE.length)];
    c = mixRgb(c, [152, 156, 84], 0.28); // pull parcels toward one dawn family
    const bigPatch = fbm(x / 900 + 5, z / 900 + 8);
    c = mixRgb(c, bigPatch > 0.5 ? [214, 178, 96] : [86, 118, 62], Math.abs(bigPatch - 0.5) * 0.7);
    // in-field variation: soil noise + crop rows running one way per field
    const soil = fbm(x / 90 + cx * 3, z / 90 + cz * 3);
    c = mixRgb(c, soil > 0.5 ? [255, 220, 150] : [70, 84, 40], Math.abs(soil - 0.5) * 0.55);
    const rowDir = fh > 0.5 ? x : z;
    const rows = 0.5 + 0.5 * Math.sin(rowDir / 7.5 + fh * 40);
    c = mixRgb(c, [60, 66, 34], rows * 0.16);
    // hedgerows: dark tree lines on parcel edges, broken by gaps
    const fx = Math.abs(((wx / 268) % 1 + 1) % 1 - 0.5), fz = Math.abs(((wz / 268) % 1 + 1) % 1 - 0.5);
    const edge = Math.max(fx, fz);
    if (edge > 0.472) {
      const gap = hash2(Math.floor(x / 46), Math.floor(z / 46));
      if (gap > 0.22) c = mixRgb(c, [38, 66, 34], 0.85);
    } else if (edge > 0.452) c = mixRgb(c, [52, 84, 40], 0.45);
    c = mixRgb(c, [255, 190, 120], 0.08);
  } else if (h < 128) {                                                // wooded hills
    const n = fbm(x / 300 + 9, z / 300 + 4);
    c = mixRgb([74, 112, 56], [44, 76, 44], clamp((h - 40) / 90, 0, 1) * 0.7 + n * 0.3);
    if (slope > 0.75) c = mixRgb(c, [128, 104, 82], 0.55);
  } else if (h < 188) c = mixRgb([138, 116, 96], [107, 90, 82], (h - 128) / 60);
  else c = mixRgb([178, 158, 140], [224, 210, 196], clamp((h - 188) / 45, 0, 1));
  return c;
}

function drawTerrain(t) {
  const rows = 72, cols = 76;
  const fx = Math.sin(cam.hdg), fz = Math.cos(cam.hdg);
  const rx = Math.cos(cam.hdg), rz = -Math.sin(cam.hdg);
  const grid = [];
  for (let i = 0; i <= rows; i++) {
    const v = -170 + 7300 * Math.pow(i / rows, 1.72);
    const halfW = 300 + Math.max(v, 0) * 1.28;
    const row = [];
    for (let j = 0; j <= cols; j++) {
      const u = (j / cols * 2 - 1) * halfW;
      const x = st.pos.x + fx * v + rx * u;
      const z = st.pos.z + fz * v + rz * u;
      const h = heightAt(x, z);
      row.push({ x, z, h, y: Math.max(h, 0) });
    }
    grid.push(row);
  }
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = 0; j < cols; j++) {
      const a = grid[i][j], b = grid[i][j + 1], c = grid[i + 1][j + 1], d = grid[i + 1][j];
      const cxp = (a.x + c.x) / 2, czp = (a.z + c.z) / 2;
      const ch = (a.h + b.h + c.h + d.h) / 4;
      const dist = Math.hypot(cxp - cam.pos.x, czp - cam.pos.z);
      const slope = Math.max(Math.abs(b.h - a.h), Math.abs(d.h - a.h)) /
        Math.max(18, Math.hypot(b.x - a.x, b.z - a.z));
      // shoreline cells take the water/beach colour of their lowest
      // corner, so the coast reads as one edge, not blue checkerboard
      const minH = Math.min(a.h, b.h, c.h, d.h);
      let col = terrainColor(minH < 0.4 && ch < 9 ? minH : ch, slope, cxp, czp, t);
      // low-sun hillshade: east faces flare warm, west faces fall cool —
      // this is what makes the hills read as relief instead of a quilt
      const grad = ((b.h - a.h) + (c.h - d.h)) / 2;
      const shade = clamp(1 + grad / 44, 0.42, 1.48);
      const warmSide = clamp(grad / 20, 0, 1), coolSide = clamp(-grad / 20, 0, 1);
      col = [col[0] * shade * (1.06 + warmSide * 0.16 - coolSide * 0.10),
             col[1] * shade * (0.97 + warmSide * 0.05),
             col[2] * shade * (0.86 - warmSide * 0.10 + coolSide * 0.22)];
      const az = Math.cos(Math.atan2(cxp - cam.pos.x, czp - cam.pos.z) - SUN_AZ);
      poly3([[a.x, a.y, a.z], [b.x, b.y, b.z], [c.x, c.y, c.z], [d.x, d.y, d.z]],
            fogged(col, dist, az));
    }
  }
  // aeroplane shadow
  const gy = Math.max(heightAt(st.pos.x, st.pos.z), 0);
  const sp = project(st.pos.x - 46, gy + 0.6, st.pos.z - 10);
  if (sp && st.pos.y - gy < 420) {
    const r = clamp(26 * sp.s * (1 - (st.pos.y - gy) / 900), 6, 90);
    ctx.save();
    ctx.translate(sp.x, sp.y); ctx.rotate(st.roll * 0.4);
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.30, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(20,16,30,${clamp(0.34 - (st.pos.y - gy) / 1400, 0.05, 0.34)})`;
    ctx.fill(); ctx.restore();
  }
  // long cloud shadows thrown west across the fields by the low sun
  for (const cl of CLOUDS) {
    const p = project(cl.x - 620, Math.max(heightAt(cl.x, cl.z), 0) + 0.8, cl.z - 140);
    if (!p || p.z > 6500) continue;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, cl.s * 1.05 * p.s, cl.s * 0.30 * p.s, -0.12, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(34,26,58,0.26)'; ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, cl.s * 0.72 * p.s, cl.s * 0.20 * p.s, -0.12, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30,22,52,0.20)'; ctx.fill();
  }
}

function drawRiverRunway(t) {
  // river ribbon, subdivided so it hugs the terrain
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [x1, z1] = RIVER[i], [x2, z2] = RIVER[i + 1];
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    const nx = -dz / len * 13, nz = dx / len * 13;
    const steps = Math.max(2, Math.round(len / 75));
    for (let k = 0; k < steps; k++) {
      const ax = x1 + dx * k / steps, az = z1 + dz * k / steps;
      const bx = x1 + dx * (k + 1) / steps, bz = z1 + dz * (k + 1) / steps;
      const ay = Math.max(heightAt(ax, az), 0) + 1.1;
      const by = Math.max(heightAt(bx, bz), 0) + 1.1;
      // dark wet banks either side, then the water, then a dawn glitter
      // thread down the middle so the river reads as a cut in the land
      poly3([[ax - nx * 1.9, ay - 0.5, az - nz * 1.9], [ax + nx * 1.9, ay - 0.5, az + nz * 1.9],
             [bx + nx * 1.9, by - 0.5, bz + nz * 1.9], [bx - nx * 1.9, by - 0.5, bz - nz * 1.9]],
            'rgba(64,72,44,0.95)');
      poly3([[ax - nx, ay, az - nz], [ax + nx, ay, az + nz],
             [bx + nx, by, bz + nz], [bx - nx, by, bz - nz]],
            'rgba(46,116,152,0.94)');
      poly3([[ax - nx * 0.34, ay + 0.25, az - nz * 0.34], [ax + nx * 0.34, ay + 0.25, az + nz * 0.34],
             [bx + nx * 0.34, by + 0.25, bz + nz * 0.34], [bx - nx * 0.34, by + 0.25, bz - nz * 0.34]],
            'rgba(255,205,130,0.38)');
    }
  }
  // runway strip
  const { x1, x2, z, y, halfWidth } = RUNWAY;
  poly3([[x1 - 30, y + 0.4, z - halfWidth - 16], [x2 + 30, y + 0.4, z - halfWidth - 16],
         [x2 + 30, y + 0.4, z + halfWidth + 16], [x1 - 30, y + 0.4, z + halfWidth + 16]],
        '#8a7a5c');
  poly3([[x1, y + 0.7, z - halfWidth], [x2, y + 0.7, z - halfWidth],
         [x2, y + 0.7, z + halfWidth], [x1, y + 0.7, z + halfWidth]], '#3d3b46');
  // white edge stripes so the strip reads as one long ribbon
  for (const s of [-1, 1]) {
    poly3([[x1, y + 0.9, z + s * (halfWidth - 2.6)], [x2, y + 0.9, z + s * (halfWidth - 2.6)],
           [x2, y + 0.9, z + s * halfWidth], [x1, y + 0.9, z + s * halfWidth]],
          'rgba(244,236,216,0.85)');
  }
  // threshold piano keys + centreline + touchdown marks
  for (let i = 0; i < 6; i++) {
    const tz = z - halfWidth + 7 + i * ((halfWidth * 2 - 14) / 5);
    poly3([[x1 + 8, y + 1, tz - 4.2], [x1 + 84, y + 1, tz - 4.2],
           [x1 + 84, y + 1, tz + 4.2], [x1 + 8, y + 1, tz + 4.2]], '#f8f0dc');
  }
  for (let x = x1 + 130; x < x2 - 60; x += 92) {
    poly3([[x, y + 1, z - 2.9], [x + 50, y + 1, z - 2.9],
           [x + 50, y + 1, z + 2.9], [x, y + 1, z + 2.9]], '#f8f0dc');
  }
  // runway number 09 (drawn flat, readable on approach)
  const np = project(x1 + 150, y + 1.2, z);
  if (np && np.z < 2600) {
    ctx.save();
    ctx.translate(np.x, np.y);
    ctx.scale(1, 0.42);
    ctx.font = `bold ${clamp(64 * np.s, 8, 120)}px Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(244,236,216,0.92)';
    ctx.fillText('09', 0, 0);
    ctx.restore();
  }
  // edge lights + approach lights (glowing at dawn)
  const lightDot = (x, zz, color, r) => {
    const p = project(x, y + 2.4, zz);
    if (!p || p.z > 4200) return;
    const rad = clamp(r * p.s, 1.8, 10);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad * 3.9);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, rad * 3.9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, p.y, rad * 0.55, 0, Math.PI * 2);
    ctx.fillStyle = '#fff6e0'; ctx.fill();
  };
  for (let x = x1; x <= x2; x += 86) {
    lightDot(x, z - halfWidth - 7, 'rgba(255,190,90,0.95)', 3.1);
    lightDot(x, z + halfWidth + 7, 'rgba(255,190,90,0.95)', 3.1);
  }
  for (let i = 1; i <= 6; i++) lightDot(x1 - i * 74, z, 'rgba(160,255,190,1)', 4.3);
  // PAPI glidepath lights beside the threshold: two white, two red
  for (let i = 0; i < 4; i++) {
    lightDot(x1 + 96, z - halfWidth - 16 - i * 13,
             i < 2 ? 'rgba(255,250,235,1)' : 'rgba(255,70,50,1)', 3.4);
  }
  lightDot(x1, z - halfWidth - 7, 'rgba(120,255,160,1)', 4);
  lightDot(x1, z + halfWidth + 7, 'rgba(120,255,160,1)', 4);
  lightDot(x2, z - halfWidth - 7, 'rgba(255,90,70,1)', 4);
  lightDot(x2, z + halfWidth + 7, 'rgba(255,90,70,1)', 4);
  // windsock
  const wp = project(x1 + 130, y, z + halfWidth + 44);
  if (wp && wp.z < 3000) {
    const hh = 17 * wp.s;
    ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = Math.max(1.6, 0.5 * wp.s);
    ctx.beginPath(); ctx.moveTo(wp.x, wp.y); ctx.lineTo(wp.x, wp.y - hh); ctx.stroke();
    const flap = Math.sin(t * 6) * 2.4 * wp.s;
    ctx.beginPath();
    ctx.moveTo(wp.x, wp.y - hh);
    ctx.lineTo(wp.x + 15 * wp.s, wp.y - hh + 3 * wp.s + flap);
    ctx.lineTo(wp.x + 15 * wp.s, wp.y - hh + 7.5 * wp.s + flap);
    ctx.lineTo(wp.x, wp.y - hh + 5 * wp.s);
    ctx.closePath(); ctx.fillStyle = '#e86a2e'; ctx.fill();
  }
}

function drawBox(cx, cy, cz, w, d, ht, rot, wall, roof, church) {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const corner = (lx, lz, ly) => [cx + lx * cos - lz * sin, cy + ly, cz + lx * sin + lz * cos];
  const hw = w / 2, hd = d / 2;
  const b = [corner(-hw, -hd, 0), corner(hw, -hd, 0), corner(hw, hd, 0), corner(-hw, hd, 0)];
  const e = b.map((p) => [p[0], cy + ht, p[2]]);
  const ridgeY = cy + ht + Math.min(w, d) * 0.42;
  const r1 = corner(-hw, 0, ht + Math.min(w, d) * 0.42);
  const r2 = corner(hw, 0, ht + Math.min(w, d) * 0.42);
  const faces = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    faces.push({ pts: [b[i], b[j], e[j], e[i]], fill: wall, shade: i % 2 ? 0.82 : 1 });
  }
  faces.push({ pts: [e[0], e[1], r2, r1], fill: roof, shade: 1.08 });
  faces.push({ pts: [e[2], e[3], r1, r2], fill: roof, shade: 0.78 });
  faces.push({ pts: [e[1], e[2], r2], fill: wall, shade: 0.92 });
  faces.push({ pts: [e[3], e[0], r1], fill: wall, shade: 0.88 });
  const depthOf = (pts) => pts.reduce((s, p) => s + toCam(p[0], p[1], p[2]).z, 0) / pts.length;
  faces.sort((a, b2) => depthOf(b2.pts) - depthOf(a.pts));
  for (const f of faces) {
    const c = parseInt(f.fill.slice(1), 16);
    const col = [((c >> 16) & 255) * f.shade * 1.04, ((c >> 8) & 255) * f.shade * 0.97,
                 (c & 255) * f.shade * 0.9];
    const dist = Math.hypot(cx - cam.pos.x, cz - cam.pos.z);
    poly3(f.pts, fogged(col, dist, 0.4));
  }
  if (church) {
    const top = [cx, ridgeY + 34, cz];
    poly3([[cx - 7, ridgeY - 4, cz - 7], [cx + 7, ridgeY - 4, cz - 7], top], '#4c4458');
    poly3([[cx + 7, ridgeY - 4, cz + 7], [cx - 7, ridgeY - 4, cz + 7], top], '#3d3648');
    const p = project(cx, ridgeY + 38, cz);
    if (p) {
      ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = Math.max(1.6, 0.35 * p.s);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 5 * p.s); ctx.lineTo(p.x, p.y + 3 * p.s);
      ctx.moveTo(p.x - 3 * p.s, p.y - 2.4 * p.s); ctx.lineTo(p.x + 3 * p.s, p.y - 2.4 * p.s);
      ctx.stroke();
    }
  }
}

function drawObjects(t) {
  const items = [];
  const consider = (x, y, z, maxDist, fn, minDist) => {
    const c = toCam(x, y, z);
    if (c.z < (minDist || 6) || c.z > maxDist) return;
    items.push({ z: c.z, fn });
  };
  for (const hse of HOUSES) {
    consider(hse.x, hse.y + hse.ht / 2, hse.z, 4600, () => {
      // long contact shadow thrown west by the low sun
      poly3([[hse.x - hse.w * 0.6, hse.y + 0.5, hse.z - hse.d * 0.6],
             [hse.x + hse.w * 0.6, hse.y + 0.5, hse.z - hse.d * 0.6],
             [hse.x - hse.ht * 2.6, hse.y + 0.5, hse.z + hse.d * 0.9],
             [hse.x - hse.w * 0.6 - hse.ht * 2.6, hse.y + 0.5, hse.z + hse.d * 0.4]],
            'rgba(34,26,52,0.30)');
      drawBox(hse.x, hse.y, hse.z, hse.w, hse.d, hse.ht, hse.rot, hse.wall, hse.roof, hse.church);
      const p = project(hse.x, hse.y + hse.ht * 0.45, hse.z);
      if (p && p.z < 1300) { // lit windows at dawn
        ctx.fillStyle = 'rgba(255,205,110,0.95)';
        const s = clamp(1.7 * p.s, 1.2, 5);
        ctx.fillRect(p.x - 3.4 * p.s, p.y, s, s * 1.3);
        ctx.fillRect(p.x + 2.2 * p.s, p.y - 1.5 * p.s, s, s * 1.3);
      }
    }, 62);
  }
  for (const hg of HANGARS) {
    consider(hg.x, RUNWAY.y + 12, hg.z, 4200, () => {
      drawBox(hg.x, RUNWAY.y, hg.z, 74, 52, 17, hg.rot, '#7d8a7a', '#5d6a58', false);
      // hangar door as a proper quad on the south face
      poly3([[hg.x - 26, RUNWAY.y + 0.5, hg.z - 26.4], [hg.x + 26, RUNWAY.y + 0.5, hg.z - 26.4],
             [hg.x + 26, RUNWAY.y + 15, hg.z - 26.4], [hg.x - 26, RUNWAY.y + 15, hg.z - 26.4]],
            'rgba(44,36,30,0.92)');
    });
  }
  for (const tr of TREES) {
    consider(tr.x, tr.y + 9, tr.z, 3000, () => {
      const p = project(tr.x, tr.y, tr.z);
      if (!p || p.z < 130) return;
      const s = Math.min(p.s * tr.s, 3.2);
      // contact shadow stretching west
      ctx.beginPath();
      ctx.ellipse(p.x - 13 * s, p.y + 1.5 * s, 15 * s, 3.2 * s, -0.08, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(34,26,52,0.30)'; ctx.fill();
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(p.x - 0.7 * s, p.y - 6 * s, 1.4 * s, 6 * s);
      if (tr.pine) {
        for (let i = 0; i < 3; i++) {
          const wdt = (9.5 - i * 2.4) * s, yb = p.y - (5 + i * 6.5) * s;
          ctx.beginPath();
          ctx.moveTo(p.x - wdt / 2, yb); ctx.lineTo(p.x + wdt / 2, yb);
          ctx.lineTo(p.x, yb - 11 * s); ctx.closePath();
          ctx.fillStyle = ['#2e5230', '#38603a', '#43704a'][i]; ctx.fill();
        }
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y - 13 * s, 8.6 * s, 0, Math.PI * 2);
        ctx.fillStyle = '#4a7038'; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x - 3.4 * s, p.y - 16.5 * s, 5.6 * s, 0, Math.PI * 2);
        ctx.fillStyle = '#5d8a44'; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x + 3.8 * s, p.y - 15 * s, 4.6 * s, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,190,110,0.55)'; ctx.fill();
      }
    });
  }
  for (const boat of BOATS) {
    consider(boat.x, 6, boat.z, 5200, () => {
      const bob = Math.sin(t * 1.3 + boat.x * 0.01) * 0.7;
      const p = project(boat.x, bob, boat.z);
      if (!p) return;
      const s = p.s * boat.s;
      ctx.beginPath();
      ctx.moveTo(p.x - 13 * s, p.y); ctx.lineTo(p.x + 13 * s, p.y);
      ctx.lineTo(p.x + 8 * s, p.y + 4.6 * s); ctx.lineTo(p.x - 8 * s, p.y + 4.6 * s);
      ctx.closePath(); ctx.fillStyle = '#5d3a26'; ctx.fill();
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = Math.max(1.2, 0.5 * s);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 27 * s); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x + 1 * s, p.y - 26 * s); ctx.lineTo(p.x + 1 * s, p.y - 2 * s);
      ctx.lineTo(p.x + 15 * s, p.y - 2 * s); ctx.closePath();
      ctx.fillStyle = '#f7ecd4'; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(p.x - 1 * s, p.y - 22 * s); ctx.lineTo(p.x - 1 * s, p.y - 2 * s);
      ctx.lineTo(p.x - 10 * s, p.y - 2 * s); ctx.closePath();
      ctx.fillStyle = '#e8d9b8'; ctx.fill();
    });
  }
  // lighthouse with sweeping beam
  consider(LIGHTHOUSE.x, 40, LIGHTHOUSE.z, 7000, () => {
    const baseY = Math.max(heightAt(LIGHTHOUSE.x, LIGHTHOUSE.z), 0);
    const p = project(LIGHTHOUSE.x, baseY, LIGHTHOUSE.z);
    if (!p) return;
    const s = p.s, topY = p.y - 64 * s;
    for (let i = 0; i < 5; i++) {
      const y0 = p.y - i * 11.6 * s, y1 = p.y - (i + 1) * 11.6 * s;
      const w0 = (10.5 - i * 0.85) * s, w1 = (10.5 - (i + 1) * 0.85) * s;
      ctx.beginPath();
      ctx.moveTo(p.x - w0, y0); ctx.lineTo(p.x + w0, y0);
      ctx.lineTo(p.x + w1, y1); ctx.lineTo(p.x - w1, y1);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? '#b03028' : '#f4ecd8'; ctx.fill();
    }
    ctx.fillStyle = '#2e2a33';
    ctx.fillRect(p.x - 8.4 * s, topY - 3 * s, 16.8 * s, 3.4 * s);
    const lampY = topY - 8.5 * s;
    const beamA = t * 0.55;
    for (const dir of [0, Math.PI]) {
      const a = beamA + dir;
      const bx = p.x + Math.cos(a) * 330 * s, by = lampY + Math.sin(a) * 26 * s;
      const grad = ctx.createLinearGradient(p.x, lampY, bx, by);
      grad.addColorStop(0, 'rgba(255,236,170,0.5)');
      grad.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.beginPath();
      ctx.moveTo(p.x, lampY);
      ctx.lineTo(bx, by - 21 * s); ctx.lineTo(bx, by + 21 * s);
      ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
    }
    const glow = ctx.createRadialGradient(p.x, lampY, 0, p.x, lampY, 30 * s);
    glow.addColorStop(0, 'rgba(255,240,190,0.95)');
    glow.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(p.x, lampY, 30 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff6d8';
    ctx.fillRect(p.x - 4.6 * s, lampY - 5 * s, 9.2 * s, 10 * s);
    ctx.beginPath();
    ctx.moveTo(p.x - 7.6 * s, lampY - 5 * s); ctx.lineTo(p.x + 7.6 * s, lampY - 5 * s);
    ctx.lineTo(p.x, lampY - 13 * s); ctx.closePath();
    ctx.fillStyle = '#2e2a33'; ctx.fill();
  });
  items.sort((a, b) => b.z - a.z);
  for (const it of items) it.fn();
}

function drawRings(t) {
  RINGS.forEach((r, i) => {
    const n = ringNormal(i);
    // basis of the ring plane
    let ux = -n.z, uz = n.x;
    const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    const vx = n.y * uz - n.z * 0, vy = n.z * ux - n.x * uz, vz = -n.y * ux;
    const active = i === st.ringIdx && phase !== 'result';
    const done = i < st.ringIdx;
    // light pillar to the ground
    const gy = Math.max(heightAt(r.x, r.z), 0);
    if (!done) {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, active ? 'rgba(255,210,74,0.44)' : 'rgba(255,210,74,0.13)');
      grad.addColorStop(1, 'rgba(255,210,74,0.03)');
      poly3([[r.x - ux * 19, r.y, r.z - uz * 19], [r.x + ux * 19, r.y, r.z + uz * 19],
             [r.x + ux * 32, gy, r.z + uz * 32], [r.x - ux * 32, gy, r.z - uz * 32]], grad);
      if (active) { // searchlight beam continuing up into the dawn sky
        const beam = ctx.createLinearGradient(0, 0, 0, H);
        beam.addColorStop(0, 'rgba(255,220,120,0)');
        beam.addColorStop(1, 'rgba(255,220,120,0.20)');
        poly3([[r.x - ux * 19, r.y, r.z - uz * 19], [r.x + ux * 19, r.y, r.z + uz * 19],
               [r.x + ux * 46, r.y + 620, r.z + uz * 46],
               [r.x - ux * 46, r.y + 620, r.z - uz * 46]], beam);
      }
    }
    const pts = [];
    for (let k = 0; k <= 44; k++) {
      const a = (k / 44) * Math.PI * 2;
      const px = r.x + (ux * Math.cos(a) + vx * Math.sin(a)) * RING_R;
      const py = r.y + (vy * Math.sin(a)) * RING_R;
      const pz = r.z + (uz * Math.cos(a) + vz * Math.sin(a)) * RING_R;
      pts.push(project(px, py, pz));
    }
    if (pts.some((p) => !p)) return;
    const centre = project(r.x, r.y, r.z);
    if (done && centre.z > 850) return; // spent rings fade out of the story
    const lw = clamp(RING_R * 0.16 * centre.s, 2.2, 30);
    ctx.save();
    if (active) { ctx.shadowColor = 'rgba(255,190,60,0.95)'; ctx.shadowBlur = 26; }
    ctx.beginPath();
    pts.forEach((p, k) => { if (k === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.strokeStyle = done ? 'rgba(87,217,119,0.55)'
      : active ? '#ffd24a' : 'rgba(255,214,120,0.62)';
    ctx.lineWidth = lw; ctx.stroke();
    ctx.beginPath();
    pts.forEach((p, k) => { if (k === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.strokeStyle = done ? 'rgba(200,255,215,0.5)' : 'rgba(255,248,225,0.95)';
    ctx.lineWidth = Math.max(1.2, lw * 0.38); ctx.stroke();
    ctx.restore();
    if (active) {
      // rotating chevrons pointing into the ring + number medallion
      for (let k = 0; k < 4; k++) {
        const a = t * 0.9 + k * Math.PI / 2;
        const px = r.x + (ux * Math.cos(a) + vx * Math.sin(a)) * (RING_R + 17);
        const py = r.y + vy * Math.sin(a) * (RING_R + 17);
        const pz = r.z + (uz * Math.cos(a) + vz * Math.sin(a)) * (RING_R + 17);
        const p = project(px, py, pz);
        if (!p) continue;
        const ang = Math.atan2(centre.y - p.y, centre.x - p.x);
        const s = clamp(15 * p.s, 5, 34);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(s, 0); ctx.lineTo(-s * 0.7, -s * 0.62); ctx.lineTo(-s * 0.7, s * 0.62);
        ctx.closePath(); ctx.fillStyle = '#ffd24a'; ctx.fill();
        ctx.restore();
      }
      const labelY = centre.y - RING_R * centre.s - 30;
      ctx.beginPath(); ctx.arc(centre.x, labelY, 21, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(64,40,8,0.9)'; ctx.fill();
      ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.font = 'bold 24px Georgia, serif'; ctx.fillStyle = '#ffe9b0';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), centre.x, labelY + 1);
    }
  });
}

function drawCloudsBirdsParticles(t, dt) {
  const clouds = [];
  for (const cl of CLOUDS) {
    const driftX = cl.x + ((t * 6) % 400);
    const c = toCam(driftX, cl.y, cl.z);
    if (c.z < 60 || c.z > 9000) continue;
    clouds.push({ cl, x: driftX, z: c.z });
  }
  clouds.sort((a, b) => b.z - a.z);
  for (const { cl, x } of clouds) {
    const p = project(x, cl.y, cl.z);
    if (!p) continue;
    const wdt = cl.s * p.s;
    if (wdt < 14) continue;
    for (let i = 0; i < 7; i++) {
      const f = i / 6 - 0.5;
      const px = p.x + f * wdt * 1.5;
      const py = p.y + Math.sin(cl.seed + i * 2.1) * wdt * 0.10;
      const r = wdt * (0.34 - Math.abs(f) * 0.30);
      const g = ctx.createRadialGradient(px, py - r * 0.4, r * 0.15, px, py, r);
      g.addColorStop(0, 'rgba(255,226,205,0.88)');
      g.addColorStop(0.55, 'rgba(244,190,185,0.62)');
      g.addColorStop(1, 'rgba(150,110,150,0.16)');
      ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fillStyle = g; ctx.fill();
    }
  }
  // bird flocks wheeling over the harbour and the channel
  const flocks = [
    { x: 600, y: 330, z: -900, r: 300, sp: 0.05 },
    { x: 2300, y: 430, z: 200, r: 420, sp: 0.04 },
    { x: -1400, y: 380, z: -1900, r: 360, sp: 0.045 },
    { x: 1500, y: 360, z: -1150, r: 380, sp: 0.042 },
  ];
  ctx.strokeStyle = 'rgba(38,28,44,0.9)';
  for (const fl of flocks) {
    for (let i = 0; i < 9; i++) {
      const a = t * fl.sp * Math.PI * 2 + i * 0.16;
      const bx = fl.x + Math.cos(a) * (fl.r + (i % 3) * 26);
      const bz = fl.z + Math.sin(a) * (fl.r + (i % 3) * 26);
      const by = fl.y + Math.sin(t * 0.7 + i) * 14 + (i % 4) * 7;
      const p = project(bx, by, bz);
      if (!p || p.z > 3800) continue;
      const s = clamp(3.4 * p.s, 2.5, 15);
      const flap = Math.sin(t * 9 + i * 1.9) * s * 0.75;
      ctx.lineWidth = Math.max(1.4, s * 0.22);
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y - flap);
      ctx.quadraticCurveTo(p.x - s * 0.35, p.y + s * 0.28, p.x, p.y);
      ctx.quadraticCurveTo(p.x + s * 0.35, p.y + s * 0.28, p.x + s, p.y - flap);
      ctx.stroke();
    }
  }
  // particles
  particles = particles.filter((pt) => (pt.life += dt) < pt.ttl);
  for (const pt of particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy -= 4.5 * dt;
    const p = project(pt.x, pt.y, pt.z);
    if (!p) continue;
    const a = 1 - pt.life / pt.ttl;
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(pt.size * p.s, 1.2, 22), 0, Math.PI * 2);
    ctx.fillStyle = pt.color; ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---- screens ------------------------------------------------------------------
function drawTitle(t) {
  // left parchment-dark panel over the dawn scene
  const pw = Math.min(680, W * 0.56);
  const g = ctx.createLinearGradient(0, 0, pw, 0);
  g.addColorStop(0, 'rgba(22,14,34,0.88)');
  g.addColorStop(0.82, 'rgba(22,14,34,0.78)');
  g.addColorStop(1, 'rgba(22,14,34,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, pw, H);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('✉  PORT AUBE POSTAL SERVICE · EST. 1918', 54, 86);
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('THE DAWN', 50, 152);
  ctx.fillText('COURIER', 50, 238);
  ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(54, 292); ctx.lineTo(430, 292); ctx.stroke();
  ctx.fillStyle = 'rgba(255,240,214,0.95)';
  ctx.font = '23px Georgia, serif';
  const lines = [
    'Eight sacks of mail, one canvas-and-wire',
    'biplane, and a sunrise to beat. Thread the',
    'golden rings around the archipelago — then',
    'beat the 06:39 mail train home. Torn canvas',
    'can be repaired, but repairs eat the clock.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, 54, 332 + i * 34));
  // route stops
  ctx.font = 'bold 17px Georgia, serif'; ctx.fillStyle = '#ffd98a';
  ctx.fillText('THE ROUTE', 54, 496);
  ctx.font = '16.5px Georgia, serif'; ctx.fillStyle = 'rgba(255,240,214,0.92)';
  const stops = RINGS.map((r, i) => `${i + 1} ${r.name}`).join('   ·   ');
  // wrap manually into two lines
  const half = Math.ceil(RINGS.length / 2);
  ctx.fillText(RINGS.slice(0, half).map((r, i) => `${i + 1} ${r.name}`).join('  ·  '), 54, 526);
  ctx.fillText(RINGS.slice(half).map((r, i) => `${i + half + 1} ${r.name}`).join('  ·  ') + '  ·  ✈ LAND', 54, 554);
  void stops;
  // controls
  ctx.font = 'bold 17px Georgia, serif'; ctx.fillStyle = '#ffd98a';
  ctx.fillText('CONTROLS', 54, 606);
  ctx.font = '19px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,240,214,0.95)';
  ctx.fillText('↑ ↓ / W S   pitch        ← → / A D   bank & turn', 54, 636);
  ctx.fillText('Shift / Ctrl   throttle     Space   flaps & brake', 54, 666);
  ctx.fillText('C   cockpit view     G   go around     R   restart     H   help', 54, 696);
  if (Math.floor(t * 1.6) % 2 === 0) {
    ctx.font = 'bold 30px Georgia, serif'; ctx.fillStyle = '#ffd24a';
    ctx.fillText('▶  PRESS ENTER TO FLY', 54, 752);
  }
  ctx.strokeStyle = 'rgba(255,210,130,0.5)'; ctx.lineWidth = 2;
  ctx.strokeRect(7, 7, W - 14, H - 14);
}

function drawResult(t) {
  // full-screen delivery report: recorder graph, grade stamp, pay ledger,
  // airframe bars, achievements — dark navy panels, gold/cream type
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, 'rgba(10,16,36,0.94)');
  bg.addColorStop(0.62, 'rgba(16,26,52,0.92)');
  bg.addColorStop(1, 'rgba(52,34,44,0.94)');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const td = result.td;
  const SANS = '"Arial Narrow", Arial, sans-serif', SERIF = 'Georgia, serif';
  const INK = '#fff6e0', GOLD = '#ffd24a', AMBER = '#ffb347', TEAL = '#3fd2c0', GREEN = '#57d977';
  const panel = (x, y, w, h) => {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 14);
    ctx.fillStyle = 'rgba(9,13,28,0.88)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,110,0.6)'; ctx.lineWidth = 1.8; ctx.stroke();
  };
  const txt = (s, x, y, font, color, align) => {
    ctx.font = font; ctx.fillStyle = color;
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y);
  };
  const headline = td.kind === 'crash' ? 'The Mail Is Lost'
    : td.kind === 'ditched-hard' ? 'Down in the Sea'
    : td.kind === 'ditched' ? 'Ditched — Port Aube Roads'
    : td.kind === 'field' ? 'Down in a Field'
    : 'Delivered — Port Aube Aerodrome';
  txt(headline, 48, 52, `bold 42px ${SERIF}`, INK);
  const landedWall = 6 * 3600 + 31 * 60 + Math.floor(st.time);
  const wfmt = (v) => [3600, 60, 1].map((d) => String(Math.floor(v / d) % 60).padStart(2, '0')).join(':');
  txt(`Dawn round · airborne ${fmtTime(st.time)} · landed ${wfmt(landedWall)} · train 06:39:00 — ` +
      (result.trainMargin >= 0
        ? `CAUGHT by ${fmtTime(result.trainMargin)}`
        : `MISSED by ${fmtTime(-result.trainMargin)}, local rate paid`),
      50, 92, `bold 17px ${SANS}`, GOLD);

  // flight recorder graph
  const gx = 48, gy = 118, gw = 560, gh = 292;
  panel(gx, gy, gw, gh);
  txt('FLIGHT RECORDER — altitude (gold) & speed (teal)', gx + 18, gy + 24,
      `bold 15px ${SANS}`, AMBER);
  const trace = (st.trace && st.trace.length > 4) ? st.trace
    : Array.from({ length: 60 }, (_, i) => ({
        alt: 240 * Math.sin(i / 59 * Math.PI) + 20,
        spd: 30 + 16 * Math.sin(i / 59 * Math.PI * 0.9) }));
  const peak = Math.max(...trace.map((p) => p.alt)) * 3.281;
  txt(`peak ${Math.round(peak).toLocaleString('en-US')} ft`, gx + 18, gy + 52,
      `14px ${SANS}`, 'rgba(255,240,214,0.75)');
  txt(`fuel left ${(st.fuel * 1.4).toFixed(1)} L`, gx + gw - 18, gy + 52,
      `14px ${SANS}`, 'rgba(255,240,214,0.75)', 'right');
  const plotX = gx + 22, plotY = gy + 68, plotW = gw - 44, plotH = gh - 96;
  ctx.strokeStyle = 'rgba(255,240,214,0.14)'; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const yy = plotY + plotH * i / 4;
    ctx.beginPath(); ctx.moveTo(plotX, yy); ctx.lineTo(plotX + plotW, yy); ctx.stroke();
  }
  const maxAlt = Math.max(60, ...trace.map((p) => p.alt));
  const maxSpd = Math.max(40, ...trace.map((p) => p.spd));
  const curve = (key, max, color) => {
    ctx.beginPath();
    trace.forEach((p, i) => {
      const px = plotX + plotW * i / (trace.length - 1);
      const py = plotY + plotH - (p[key] / max) * plotH * 0.94;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = color; ctx.lineWidth = 3.2; ctx.stroke();
  };
  curve('alt', maxAlt, GOLD);
  curve('spd', maxSpd, TEAL);

  // grade stamp
  ctx.save();
  ctx.translate(742, 252); ctx.rotate(-0.10);
  ctx.beginPath(); ctx.roundRect(-108, -108, 216, 216, 28);
  ctx.strokeStyle = result.grade === '—' ? '#e0523a' : GREEN;
  ctx.lineWidth = 6; ctx.stroke();
  txt(result.grade, 0, -20, `bold 134px ${SANS}`,
      result.grade === '—' ? '#e0523a' : GREEN, 'center');
  txt(td.kind === 'crash' ? 'LOST' : 'DELIVERED', 0, 70, `bold 27px ${SANS}`,
      result.grade === '—' ? '#e0523a' : GREEN, 'center');
  ctx.restore();
  txt(result.grade === 'S' || result.grade === 'A' ? '★ POSTMASTER OF PORT AUBE ★' : 'DAWN COURIER OF THE ISLANDS',
      742, 386, `bold 16px ${SERIF}`, GOLD, 'center');

  // airmail stamp, postmarked at Port Aube, tucked under the grade stamp
  ctx.save();
  ctx.translate(742, 472); ctx.rotate(0.06);
  ctx.fillStyle = '#f4e8c8';
  ctx.beginPath(); ctx.roundRect(-72, -52, 144, 104, 4); ctx.fill();
  // perforated edge
  ctx.fillStyle = 'rgba(16,26,52,0.92)';
  for (let px = -72; px <= 72; px += 12) {
    ctx.beginPath(); ctx.arc(px, -52, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px, 52, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  for (let py = -40; py <= 40; py += 12) {
    ctx.beginPath(); ctx.arc(-72, py, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(72, py, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#9c2b22'; ctx.lineWidth = 3;
  ctx.strokeRect(-60, -40, 120, 80);
  // biplane silhouette + sun on the stamp
  ctx.fillStyle = '#e8a34c';
  ctx.beginPath(); ctx.arc(34, -22, 13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5d2a1a'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-44, -14); ctx.lineTo(26, -22);           // upper wing
  ctx.moveTo(-38, 2); ctx.lineTo(20, -5);              // lower wing
  ctx.moveTo(-16, -18); ctx.lineTo(-14, -2);           // struts
  ctx.moveTo(6, -20); ctx.lineTo(4, -4);
  ctx.moveTo(-46, 14); ctx.lineTo(28, -12);            // fuselage
  ctx.moveTo(-46, 14); ctx.lineTo(-54, 2);             // tail
  ctx.stroke();
  txt('AIR MAIL', 0, 26, `bold 17px ${SANS}`, '#9c2b22', 'center');
  txt('PORT AUBE · 1918', 0, 42, `bold 10.5px ${SANS}`, '#5d4020', 'center');
  // postmark rings overlapping the corner
  ctx.strokeStyle = 'rgba(40,36,60,0.55)'; ctx.lineWidth = 2.2;
  for (const r of [26, 19]) {
    ctx.beginPath(); ctx.arc(52, -34, r, 0, Math.PI * 2); ctx.stroke();
  }
  txt('06:52', 52, -34, `bold 11px ${SANS}`, 'rgba(40,36,60,0.7)', 'center');
  ctx.restore();

  // pay & repairs ledger
  const lx = 876, ly = 118, lw = 356;
  panel(lx, ly, lw, 312);
  txt('PAY & REPAIRS', lx + 20, ly + 26, `bold 16px ${SANS}`, AMBER);
  const rows = [
    [`Delivery pay — ${result.ringsDone} sacks of mail`, `+${result.sackPay} cr`],
    [`Rings threaded × ${result.ringsDone}`, `+${result.ringPay} cr`],
    [`Landing grade ${result.grade} bonus`, `+${result.landingPay} cr`],
    [result.trainMargin >= 0
       ? `Beat the 06:39 train by ${fmtTime(result.trainMargin)}`
       : 'Missed the train — local rate',
     `${result.timePay >= 0 ? '+' : ''}${result.timePay} cr`],
    [`Fuel burned ${((100 - st.fuel) * 1.4).toFixed(1)} L`, `-${result.fuelCost} cr`],
  ];
  if (result.repairCost > 0) rows.push(
    ['Repairs — canvas & rigging',
     `-${result.repairCost} cr`]);
  rows.forEach(([label, val], i) => {
    const ry = ly + 60 + i * 28;
    txt(label, lx + 20, ry, `16.5px ${SANS}`, INK);
    txt(val, lx + lw - 20, ry, `bold 16.5px ${SANS}`,
        val.startsWith('-') ? '#ff9a7a' : GREEN, 'right');
  });
  const netY = ly + 60 + rows.length * 28 + 10;
  ctx.strokeStyle = 'rgba(255,240,214,0.35)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(lx + 20, netY - 20); ctx.lineTo(lx + lw - 20, netY - 20); ctx.stroke();
  txt('Net', lx + 20, netY + 6, `bold 21px ${SANS}`, INK);
  txt(`${result.net >= 0 ? '+' : ''}${result.net} cr`, lx + lw - 20, netY + 6,
      `bold 21px ${SANS}`, GREEN, 'right');
  txt(`Balance: ${result.balance.toLocaleString('en-US')} cr · Score ${result.total.toLocaleString('en-US')}`,
      lx + 20, netY + 38, `15px ${SANS}`, 'rgba(255,240,214,0.8)');

  // touchdown line + quote + achievements
  const sinkFpm = Math.round(Math.abs(td.vspeed || 0) * 197);
  txt(`Rings threaded: ${result.ringsDone} / 8`, 50, 452, `17px ${SANS}`, INK);
  txt(td.kind === 'runway'
      ? `Touchdown: grade ${result.grade} (${Math.min(100, 72 + result.landingBonus / 60 | 0)}/100) · sink ${sinkFpm} fpm · centreline ${(td.centre || 0).toFixed(1)} m · ${Math.round((td.speed || 0) * 1.944)} kt`
      : `Touchdown: ${td.grade ? td.grade.toLowerCase() : td.kind} · ${fmtTime(st.time)} aloft`,
      50, 482, `17px ${SANS}`, INK);
  txt(td.kind === 'runway' && td.grade === 'GREASED IT ON'
      ? '"A greaser — barely a chirp; dead on the centreline."'
      : '"The mail must go through — rain, front or wedding cake."',
      50, 514, `italic 17px ${SERIF}`, 'rgba(255,240,214,0.92)');
  result.achievements.forEach((a, i) => {
    txt(`★ ACHIEVEMENT — ${a}`, 50, 544 + i * 28, `bold 16.5px ${SANS}`, GOLD);
  });
  const incY = 544 + result.achievements.length * 28 + 8;
  txt(result.incidents.length
      ? `INCIDENT LOG — ${result.incidents.map((e) => `${e.time} ${e.msg}`).join(' · ')}`
      : 'INCIDENT LOG — a clean round, nothing bent',
      50, incY, `bold 15px ${SANS}`, '#ff9a7a');
  txt(`FEATS ${result.feats} / ${result.featsTotal} on the post-office board` +
      (st.goArounds ? ` · ${st.goArounds} go-around${st.goArounds > 1 ? 's' : ''}` : ''),
      50, incY + 28, `bold 16px ${SANS}`, TEAL);

  // airframe report
  const ax = 876, ay = 446, aw = 356;
  panel(ax, ay, aw, 138);
  txt('AIRFRAME REPORT', ax + 20, ay + 24, `bold 16px ${SANS}`, AMBER);
  const parts = [['Canvas', st.parts.canvas], ['Engine', st.parts.engine],
                 ['Gear', st.parts.gear], ['Rigging', st.parts.rigging]];
  parts.forEach(([label, cond], i) => {
    const col = i % 2, row = (i / 2) | 0;
    const px = ax + 20 + col * 172, py = ay + 56 + row * 44;
    const pct = Math.max(0, Math.round(cond));
    txt(label, px, py, `15px ${SANS}`, INK);
    txt(`${pct}%`, px + 152, py, `bold 14px ${SANS}`, INK, 'right');
    ctx.beginPath(); ctx.roundRect(px, py + 12, 152, 9, 4.5);
    ctx.fillStyle = 'rgba(255,246,224,0.14)'; ctx.fill();
    ctx.beginPath(); ctx.roundRect(px, py + 12, 152 * pct / 100, 9, 4.5);
    ctx.fillStyle = pct >= 95 ? GREEN : pct > 55 ? AMBER : '#e0523a'; ctx.fill();
  });

  // turnaround: repair against the train clock, or fly torn (keys 1/2)
  const tx = 876, ty = 596, tw = 356;
  panel(tx, ty, tw, 92);
  txt('TURNAROUND — NEXT ROUND', tx + 20, ty + 20, `bold 15px ${SANS}`, AMBER);
  const card = (cx, key, head, sub, chosen) => {
    ctx.beginPath(); ctx.roundRect(cx, ty + 34, 162, 46, 9);
    ctx.fillStyle = chosen ? 'rgba(87,217,119,0.28)' : 'rgba(255,246,224,0.08)'; ctx.fill();
    ctx.strokeStyle = chosen ? GREEN : 'rgba(255,190,110,0.55)'; ctx.lineWidth = 1.8; ctx.stroke();
    txt(`${key} ${head}`, cx + 81, ty + 50, `bold 15.5px ${SANS}`, INK, 'center');
    txt(sub, cx + 81, ty + 70, `bold 12.5px ${SANS}`, 'rgba(255,240,214,0.85)', 'center');
  };
  card(tx + 12, '①', 'REPAIR CANVAS', '−6 MIN · train clock', st.repairChoice === 'repair');
  card(tx + 182, '②', 'FLY TORN', '−0 MIN · tear may spread', st.repairChoice === 'fly-torn');

  // buttons
  const btn = (x, label, fill, ink) => {
    ctx.beginPath(); ctx.roundRect(x, 700, 300, 58, 12);
    ctx.fillStyle = fill; ctx.fill();
    txt(label, x + 150, 730, `bold 23px ${SANS}`, ink, 'center');
  };
  btn(48, '↻ FLY IT AGAIN', '#ffc21f', '#241a08');
  btn(372, 'BACK TO HANGAR', '#d63c2a', '#fff6e0');
  txt('Enter — fly again · R — restart the round', 1232, 730,
      `15px ${SANS}`, 'rgba(255,240,214,0.75)', 'right');
  ctx.strokeStyle = 'rgba(255,210,130,0.5)'; ctx.lineWidth = 2;
  ctx.strokeRect(7, 7, W - 14, H - 14);
  void t;
}

function drawHelp() {
  ctx.fillStyle = 'rgba(14,10,26,0.78)'; ctx.fillRect(0, 0, W, H);
  const pw = 640, ph = 470, x = W / 2 - pw / 2, y = H / 2 - ph / 2;
  ctx.beginPath(); ctx.roundRect(x, y, pw, ph, 14);
  ctx.fillStyle = 'rgba(34,24,44,0.96)'; ctx.fill();
  ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('FLYING THE DAWN COURIER', x + 44, y + 54);
  ctx.font = '21px Georgia, serif'; ctx.fillStyle = 'rgba(255,240,214,0.95)';
  const lines = [
    '↑ / W climb · ↓ / S descend · ← → / A D bank to turn',
    'Shift / Ctrl — throttle up / down',
    'Space — flaps & air brake (slower, floatier, stops on ground)',
    'C — chase / cockpit view · G — go around · P — pause',
    'M — sound · R — restart · 1/2 on result — repair / fly torn',
    'Thread each golden ring in order — dead centre pays best.',
    'Beat the 06:39 mail train: late mail pays local rate.',
    'Canvas tears (rival wake, ring clips) — repairs cost minutes.',
    'Land eastbound on runway 09, gentle and centred. Wind NW.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, x + 44, y + 116 + i * 38));
  ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('PRESS H TO RETURN TO THE SKY', x + 44, y + ph - 42);
}

// Valley mist bands + warm light wash: the dawn air itself, laid over the
// terrain but under the rings, plane and HUD.
function drawDawnAir(t) {
  // mist lying in the low ground ahead: soft horizontal veils that thicken
  // toward the horizon and catch gold on the sun side
  for (let i = 0; i < 5; i++) {
    const f = i / 4;
    const yBase = H * (0.46 + f * 0.16) + Math.sin(t * 0.22 + i * 1.9) * 5;
    const g = ctx.createLinearGradient(0, yBase - H * 0.055, 0, yBase + H * 0.055);
    const a = 0.03 + f * 0.05;
    g.addColorStop(0, 'rgba(250,214,170,0)');
    g.addColorStop(0.5, `rgba(250,214,170,${a})`);
    g.addColorStop(1, 'rgba(250,214,170,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, yBase - H * 0.055, W, H * 0.11);
  }
  // warm wash from the sunrise side, cool shade opposite
  const sc = {
    x: sunDir.x * cam.right.x + sunDir.y * cam.right.y + sunDir.z * cam.right.z,
    z: sunDir.x * cam.fwd.x + sunDir.y * cam.fwd.y + sunDir.z * cam.fwd.z,
  };
  if (sc.z > -0.2) {
    const sx = W / 2 + clamp(sc.x / Math.max(sc.z, 0.25), -1.6, 1.6) * W * 0.42;
    const wash = ctx.createRadialGradient(sx, H * 0.42, 40, sx, H * 0.42, W * 0.85);
    wash.addColorStop(0, 'rgba(255,186,102,0.13)');
    wash.addColorStop(0.55, 'rgba(255,160,90,0.045)');
    wash.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = wash; ctx.fillRect(0, 0, W, H);
  }
  const cool = ctx.createLinearGradient(0, 0, W, 0);
  cool.addColorStop(0, 'rgba(52,44,96,0.13)');
  cool.addColorStop(0.4, 'rgba(52,44,96,0)');
  cool.addColorStop(1, 'rgba(52,44,96,0)');
  ctx.fillStyle = cool; ctx.fillRect(0, 0, W, H);
}

// The mail sack under its parachute, swinging down to the island below.
function drawDrop(t, dt) {
  const d = st.drop;
  if (!d) return;
  d.age += dt;
  d.vy = Math.max(d.vy - 9.8 * dt, -7.5); // canopy catches, then floats
  d.vx *= (1 - dt * 0.55); d.vz *= (1 - dt * 0.55);
  d.x += (d.vx + 3.4) * dt; d.y += d.vy * dt; d.z += (d.vz - 2.4) * dt;
  if (d.y < Math.max(heightAt(d.x, d.z), 0) + 2 || d.age > 26) { st.drop = null; return; }
  const sway = Math.sin(t * 1.7) * 2.2;
  const p = project(d.x + sway, d.y, d.z);
  if (!p) return;
  const s = clamp(p.s, 0.25, 2.1);
  const cx = p.x, cy = p.y;
  const cw = 27 * s, chh = 13.5 * s; // canopy
  // shroud lines first, sack hanging below
  ctx.strokeStyle = 'rgba(240,230,205,0.85)';
  ctx.lineWidth = Math.max(1, 0.8 * s);
  for (const f of [-1, -0.5, 0, 0.5, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + f * cw, cy - chh * (1 - Math.abs(f) * 0.45));
    ctx.lineTo(cx + sway * 1.6 * s, cy + 17 * s);
    ctx.stroke();
  }
  // canopy: cream gores with crimson panels, dawn-lit rim
  for (let i = 0; i < 6; i++) {
    const a0 = Math.PI * (i / 6), a1 = Math.PI * ((i + 1) / 6);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.ellipse(cx, cy, cw, chh, 0, Math.PI + a0, Math.PI + a1);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#b03a2a' : '#f2e3c2';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(cx, cy, cw, chh, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.strokeStyle = 'rgba(255,214,140,0.95)';
  ctx.lineWidth = Math.max(1.4, 1.6 * s); ctx.stroke();
  // the sack itself, stencilled MAIL
  const sx = cx + sway * 1.6 * s, sy = cy + 17 * s;
  ctx.beginPath();
  ctx.ellipse(sx, sy + 8 * s, 10.5 * s, 9 * s, sway * 0.02, 0, Math.PI * 2);
  ctx.fillStyle = '#cbb27f'; ctx.fill();
  ctx.strokeStyle = '#8a6f42'; ctx.lineWidth = Math.max(1, s); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sx - 8 * s, sy + 3 * s); ctx.lineTo(sx + 8 * s, sy + 3 * s);
  ctx.stroke();
  if (s > 0.85) {
    ctx.fillStyle = '#5d4020';
    ctx.font = `bold ${8.5 * s}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('MAIL', sx, sy + 9.5 * s);
  }
  // its shadow racing over the water/fields below
  const gy = Math.max(heightAt(d.x, d.z), 0);
  const sp = project(d.x - 26, gy + 0.7, d.z - 6);
  if (sp) {
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, 13 * sp.s, 4 * sp.s, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,16,30,0.28)'; ctx.fill();
  }
}

// Signature traffic: a rival mail biplane circling the next ring and an
// observation balloon drifting over the harbour — events in the frame,
// as the 50-100 band shows (rivals, ghosts, balloons, pylons).
function drawTraffic(t) {
  const tp = targetPoint();
  // rival circuits the target ring, phase set so the cover shot catches
  // it banked across the left of the ring
  const a = 3.05 + (t - 12.34) * 0.07;
  const rx = tp.x + Math.cos(a) * 300, rz = tp.z + Math.sin(a) * 300;
  const ry = (tp.y || 280) + 28 + Math.sin(t * 0.6) * 6;
  const rp = project(rx, ry, rz);
  if (rp && rp.z < 2600) {
    const s = Math.min(rp.s * 2.6, 1.7); // stylised, capped so final stays readable
    ctx.save();
    ctx.translate(rp.x, rp.y); ctx.rotate(-0.42 + Math.sin(t * 0.8) * 0.05);
    // teal/cream rival livery, two wings + struts + tail + prop disc
    ctx.fillStyle = '#1f6f74';
    ctx.beginPath(); ctx.roundRect(-13 * s, -3.4 * s, 26 * s, 3.6 * s, 1.6 * s); ctx.fill();
    ctx.fillStyle = '#f2e3c2';
    ctx.beginPath(); ctx.roundRect(-11 * s, 1.8 * s, 22 * s, 3 * s, 1.4 * s); ctx.fill();
    ctx.strokeStyle = 'rgba(40,30,20,0.85)'; ctx.lineWidth = Math.max(1, 0.55 * s);
    for (const sx of [-8, -3, 3, 8]) {
      ctx.beginPath(); ctx.moveTo(sx * s, -0.2 * s); ctx.lineTo(sx * 0.92 * s, 2 * s); ctx.stroke();
    }
    ctx.fillStyle = '#b23a2e';
    ctx.beginPath(); ctx.roundRect(-2.6 * s, -2.6 * s, 5.2 * s, 7.5 * s, 2 * s); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 6.4 * s, 5.5 * s, 1.7 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#1f6f74'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -4.6 * s, 4.6 * s, 1.15 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,240,210,0.35)'; ctx.fill();
    ctx.restore();
    if (rp.z < 1500 && s > 0.95 && !st.finalApproach) { // no tag over the runway numbers
      ctx.font = 'bold 12px "Arial Narrow", Arial, sans-serif';
      const label = 'RIVAL POST · No.7';
      const lw = ctx.measureText(label).width + 14;
      // keep the tag clear of the objective/final banners and side panels:
      // below the rival if above would collide, clamped into open sky
      let lx = Math.max(340 + lw / 2, Math.min(W - 420 - lw / 2, rp.x));
      let ly = rp.y - 34 * s - 8;
      if (ly < 252 && lx > 330 && lx < W - 290) ly = rp.y + 26 * s;
      ctx.beginPath(); ctx.roundRect(lx - lw / 2, ly, lw, 19, 6);
      ctx.fillStyle = 'rgba(9,13,28,0.82)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,190,110,0.55)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#ffd98a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, lx, ly + 10);
    }
  }
  // observation balloon over the harbour, drifting slowly
  const bx = 860 + Math.sin(t * 0.05) * 60, bz = -640 + Math.cos(t * 0.04) * 45;
  const by = 345 + Math.sin(t * 0.35) * 8;
  const bp = project(bx, by, bz);
  if (bp && bp.z < 3200) {
    const s = bp.s * 1.9;
    ctx.save();
    ctx.translate(bp.x, bp.y);
    // striped envelope
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.ellipse(i * 3.1 * s, 0, 3.4 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? '#b23a2e' : '#f2e3c2';
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 12.6 * s, 0, Math.PI * 2); ctx.clip();
      ctx.fillRect((i * 3.1 - 1.7) * s, -13 * s, 3.4 * s, 26 * s); ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, 12.6 * s, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(60,36,20,0.8)'; ctx.lineWidth = Math.max(1, 0.7 * s); ctx.stroke();
    // sunlit rim
    ctx.beginPath(); ctx.arc(0, 0, 12.6 * s, -1.15, 0.35);
    ctx.strokeStyle = 'rgba(255,214,140,0.9)'; ctx.lineWidth = Math.max(1.4, 1.1 * s); ctx.stroke();
    // rigging + basket
    ctx.strokeStyle = 'rgba(50,36,22,0.9)'; ctx.lineWidth = Math.max(1, 0.55 * s);
    for (const sx of [-7, -2.5, 2.5, 7]) {
      ctx.beginPath(); ctx.moveTo(sx * s, 10.5 * s); ctx.lineTo(sx * 0.42 * s, 19 * s); ctx.stroke();
    }
    ctx.fillStyle = '#7a5230';
    ctx.beginPath(); ctx.roundRect(-4.4 * s, 19 * s, 8.8 * s, 6.4 * s, 1.2 * s); ctx.fill();
    ctx.strokeStyle = 'rgba(40,26,14,0.9)'; ctx.stroke();
    ctx.restore();
  }
}

function render(t, dt) {
  makeCamera();
  drawSky(t);
  drawTerrain(t);
  drawRiverRunway(t);
  drawObjects(t);
  drawDrop(t, dt);
  drawCloudsBirdsParticles(t, dt);
  if (phase !== 'result') drawTraffic(t); // after clouds: rival tag stays readable
  if (phase !== 'result') drawDawnAir(t);
  if (phase !== 'title') drawRings(t); // after clouds: ring reads brightest
  if (phase === 'title') {
    drawChasePlane(ctx, W, H, st, t);
    drawTitle(t);
    return;
  }
  if (phase !== 'result') {
    if (st.view === 'cockpit') drawCockpit(ctx, W, H, st, t);
    else drawChasePlane(ctx, W, H, st, t);
    drawHUD(ctx, W, H, st, log, t);
  }
  if (paused) {
    ctx.fillStyle = 'rgba(14,10,26,0.55)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9b0';
    ctx.font = 'bold 54px Georgia, serif';
    ctx.fillText('PAUSED', W / 2, H / 2);
    ctx.font = '22px Georgia, serif';
    ctx.fillText('press P to resume', W / 2, H / 2 + 52);
  }
  if (phase === 'result') drawResult(t);
  if (showHelp) drawHelp();
}

// ---- deterministic screenshot scenes -------------------------------------------
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
function setupShot(name) {
  resetFlight();
  phase = 'fly';
  simT = 12.34;
  if (name === 'title') {
    phase = 'title';
    simT = 10.6; // ENTER prompt lit in the still
    Object.assign(st.pos, { x: -520, y: 310, z: -430 });
    st.hdg = 97 * DEG; st.roll = 0.34; st.pitch = 0.05; st.slip = 5.2;
    st.speed = 41; st.throttle = 0.72; st.ringIdx = 1;
  } else if (name === 'chase') {
    // cover composition (v6): v5's banked run at ring 2, but the harbour
    // inlet now reaches east of the lighthouse under the ring and the
    // south bay bites further north, so glittering water and the coast
    // carry the right of the frame behind Harbour Town's roofs
    Object.assign(st.pos, { x: -175, y: 252, z: -835 });
    st.hdg = 64 * DEG; st.roll = 0.44; st.pitch = 0.07;
    // signature moment: a sack under its parachute, swinging down
    // toward the town outskirts below the ring
    st.drop = { x: 350, y: 188, z: -650, vx: 2, vy: -7, vz: -3, age: 2.1 };
    st.speed = 41.7; st.throttle = 0.72; st.ringIdx = 1; st.vspeed = 0;
    st.fuel = 78; st.time = 107; st.score = 1250; st.ringScores = [1250];
    // one coherent run across all four shots: rival wake tore the
    // canvas at 01:29; it stays torn through landing and debrief
    st.parts = { canvas: 82, engine: 100, gear: 100, rigging: 94 };
    syncDamage();
    st.incidents = [{ time: '01:29', msg: 'Rival wake — canvas torn, holding' }];
    log = [
      { time: '00:00', msg: 'Engine started — rotary coughing awake' },
      { time: '00:12', msg: 'Mail aboard: 8 sacks for the islands' },
      { time: '00:31', msg: 'Wind NW 8 kt · dawn clear over Port Aube' },
      { time: '01:08', msg: '✉ Sack 1 delivered — GREAT!', hot: true },
      { time: '01:29', msg: 'Rival wake — canvas torn, holding (82%)', hot: true },
      { time: '01:47', msg: 'Banking over the harbour — ring dead ahead', hot: true },
    ];
  } else if (name === 'cockpit') {
    // close in on ring 2 from the NW so the ring fills the windscreen,
    // sun left, lighthouse + harbour water right, gauges dominant below
    Object.assign(st.pos, { x: 290, y: 300, z: -155 });
    st.hdg = 111 * DEG; st.roll = 0.08; st.pitch = 0.02;
    st.speed = 39; st.throttle = 0.66; st.ringIdx = 1; st.view = 'cockpit';
    st.fuel = 76; st.time = 132; st.score = 1250; st.ringScores = [1250];
    st.parts = { canvas: 82, engine: 100, gear: 100, rigging: 94 };
    syncDamage();
    st.incidents = [{ time: '01:29', msg: 'Rival wake — canvas torn, holding' }];
    st.morning = 1; // clear blue-gold morning: set variety vs dawn shots
    log = [
      { time: '00:00', msg: 'Engine started — rotary coughing awake' },
      { time: '00:31', msg: 'Wind NW 8 kt · dawn clear over Port Aube' },
      { time: '01:08', msg: '✉ Sack 1 delivered — GREAT!', hot: true },
      { time: '01:29', msg: 'Rival wake — canvas torn, holding (82%)', hot: true },
      { time: '01:52', msg: 'Gauges lit · tear not spreading' },
      { time: '02:12', msg: 'Ring in the sight · gauges lit amber', hot: true },
    ];
  } else if (name === 'landing') {
    // aligned final on the runway 09 centreline (v1 composition):
    // long strip ahead above the wing, threshold near, town beyond
    Object.assign(st.pos, { x: -648, y: 70, z: -760 });
    st.hdg = 90 * DEG; st.roll = 0.03; st.pitch = -0.06;
    st.speed = 29.3; st.throttle = 0.24; st.ringIdx = 8;
    st.fuel = 31; st.time = 398; st.score = 9750; st.vspeed = -2.1;
    st.ringScores = [1250, 1250, 1250, 1250, 1000, 1000, 1500, 1250];
    st.parts = { canvas: 82, engine: 100, gear: 100, rigging: 94 };
    syncDamage();
    st.incidents = [{ time: '01:29', msg: 'Rival wake — canvas torn, holding' }];
    log = [
      { time: '05:41', msg: '✉ Sack 7 delivered — PERFECT! Next: HOMEWARD', hot: true },
      { time: '06:12', msg: '✉ All 8 sacks delivered! Land at Port Aube', hot: true },
      { time: '06:20', msg: 'Fuel low — the tank gauge is sulking' },
      { time: '06:31', msg: 'Lined up on runway 09 — centreline true' },
      { time: '06:38', msg: 'Final approach — runway 09, wind NW 8 kt', hot: true },
    ];
  } else if (name === 'result') {
    // completed dawn round: S-grade delivery report
    Object.assign(st.pos, { x: 120, y: 19, z: -760 });
    st.hdg = 90 * DEG; st.roll = 0; st.pitch = 0.01;
    st.speed = 0; st.throttle = 0.08; st.ringIdx = 8;
    st.fuel = 30; st.time = 412; st.score = 9750;
    st.ringScores = [1250, 1250, 1250, 1250, 1000, 1000, 1500, 1250];
    st.parts = { canvas: 82, engine: 100, gear: 100, rigging: 94 };
    syncDamage();
    st.incidents = [{ time: '01:29', msg: 'Rival wake — canvas torn, holding' }];
    st.ringBonus = 1750; st.chain = 4; st.bestChain = 4; st.landed = true;
    st.trace = Array.from({ length: 110 }, (_, i) => {
      const f = i / 109;
      return {
        alt: 18 + 740 * Math.pow(Math.sin(Math.PI * Math.min(1, f * 1.04)), 1.25)
             + 46 * Math.sin(f * 21),
        spd: 17 + 27 * Math.pow(Math.sin(Math.PI * Math.min(1, f * 1.02)), 0.8)
             + 2.4 * Math.sin(f * 17 + 1),
      };
    });
    st.trace[109] = { alt: 2, spd: 4 };
    log = [{ time: '06:52', msg: '✉ Delivery complete — train caught', hot: true }];
  }
  st.propAngle = 0.8;
  updateDerived(0);
  if (name === 'landing') { st.finalApproach = true; st.flaps = true; }
  if (name === 'result') {
    finishFlight({ kind: 'runway', grade: 'GREASED IT ON', vspeed: -0.6,
                   speed: 31.4, onRunway: true, centre: 1.8 });
  }
}

// ---- main loop ------------------------------------------------------------------
resetFlight();
phase = 'title';
// title backdrop pose (also the ?shot=title composition)
Object.assign(st.pos, { x: -520, y: 310, z: -430 });
st.hdg = 97 * DEG; st.roll = 0.34; st.pitch = 0.05; st.slip = 5.2;
st.speed = 41; st.throttle = 0.72; st.ringIdx = 1;
updateDerived(0);
if (shot) setupShot(shot);

let lastTs = performance.now();
function frame(ts) {
  requestAnimationFrame(frame);
  let dt = Math.min((ts - lastTs) / 1000, 0.05);
  lastTs = ts;
  if (shot) { render(simT, 0); return; }
  if (phase === 'title') {
    simT += dt;
    st.propAngle += dt * 34;
    // gentle drift so the title scene lives
    st.pos.x += Math.sin(st.hdg) * st.speed * dt * 0.35;
    st.pos.z += Math.cos(st.hdg) * st.speed * dt * 0.35;
    if (st.pos.x > 900) { st.pos.x = -1500; st.pos.z = -620; }
    st.roll = 0.34 + Math.sin(simT * 0.5) * 0.10;
    updateDerived(dt);
    render(simT, dt);
    return;
  }
  if (!paused && phase === 'fly') {
    simT += dt;
    const steps = 2;
    for (let i = 0; i < steps; i++) stepPhysics(dt / steps);
    st.propAngle += dt * (6 + st.rpm * 52);
    updateDerived(dt);
    audio.update(st.rpm, st.speed, true);
  } else if (phase === 'result') {
    simT += dt;
    st.propAngle += dt * 3;
    audio.update(0.08, 0, false);
  }
  render(simT, paused ? 0 : dt);
}
requestAnimationFrame(frame);
