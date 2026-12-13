import { PARAMS, PRESETS, FAMILY_OFFSETS } from './params.js';
import { setupMidi, parseMidi } from '../shared/midi.js';
import { setupKeyboard, noteName } from '../shared/keyboard.js';

const $ = (id) => document.getElementById(id);
const STORE = 'synth.shepard.params';
const FAMILY_COLORS = ['#7cc4ff', '#ffb35c', '#9be38a', '#e58ad9'];

// ---- state -------------------------------------------------------------
const values = Object.fromEntries(PARAMS.map((p) => [p.key, p.def]));
Object.assign(values, JSON.parse(localStorage.getItem(STORE) || '{}'));
const counts = new Map();    // note -> number of keys/pads holding it
const SETTINGS = 'synth.shepard.settings';
const settings = { listen: 'both', padRoot: 0, padVelocity: true,
  ...JSON.parse(localStorage.getItem(SETTINGS) || '{}') };
const saveSettings = () => localStorage.setItem(SETTINGS, JSON.stringify(settings));
const sustained = new Set(); // released while the pedal is down
let pedal = false;
let bend = 0;
let spinOffset = 0;
let node = null;             // AudioWorkletNode
let ctx = null;
let local = null;            // main-thread wasm instance, used only to draw the curve
let envTrack = null;         // most recent note, for the dot on the envelope plot: { note, on, off } in seconds
const releaseTracked = (note) => {
  if (envTrack && envTrack.note === note && envTrack.off === null) envTrack.off = performance.now() / 1000;
};

const send = (msg) => node?.port.postMessage(msg);

// ---- wasm --------------------------------------------------------------
const wasmBytes = fetch('shepard.wasm').then((r) => {
  if (!r.ok) throw new Error('could not load shepard.wasm');
  return r.arrayBuffer();
});
wasmBytes.then(async (bytes) => {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  local = instance.exports;
  local.init(48000);
  for (const p of PARAMS) local.set_param(p.id, values[p.key]);
}).catch((e) => setStatus(String(e), false));

async function start() {
  ctx = new AudioContext({ latencyHint: 'interactive' });
  await ctx.audioWorklet.addModule('worklet.js');
  node = new AudioWorkletNode(ctx, 'shepard', { numberOfInputs: 0, outputChannelCount: [2] });
  node.connect(ctx.destination);
  node.port.onmessage = (e) => {
    const m = e.data;
    if (m.type === 'voices') $('voices').textContent = m.count;
    if (m.type === 'ready') setStatus('Audio running. Play your MIDI keyboard, the keys below, or A W S E D F T G Y H U J K.', true);
    if (m.type === 'error') setStatus('Audio engine failed: ' + m.message, false);
  };
  const bytes = await wasmBytes;
  node.port.postMessage({ type: 'wasm', bytes: bytes.slice(0) });
  for (const p of PARAMS) send({ type: 'param', id: p.id, value: values[p.key] });
  await ctx.resume();
  $('start').textContent = 'Audio on';
  $('start').disabled = true;
}

function setStatus(text, ok) {
  $('status').textContent = text;
  $('status').className = ok ? 'ok' : 'err';
}

// ---- notes -------------------------------------------------------------
// Several sources (keys, pads) can hold the same note; it is released when the last one lets go.
let kb = null; // on-screen keyboard
async function noteOn(note, velocity) {
  counts.set(note, (counts.get(note) || 0) + 1);
  kb?.show(note, true);
  sustained.delete(note);
  envTrack = { note, on: performance.now() / 1000, off: null };
  if (!ctx) await startOnce();
  send({ type: 'noteon', note, velocity });
}
function noteOff(note) {
  const c = (counts.get(note) || 0) - 1;
  if (c > 0) { counts.set(note, c); return; }
  counts.delete(note);
  kb?.show(note, false);
  if (pedal) sustained.add(note);
  else releaseTracked(note);
  send({ type: 'noteoff', note });
}
function setPedal(down) {
  pedal = down;
  if (!down) { sustained.forEach(releaseTracked); sustained.clear(); }
  send({ type: 'sustain', down });
}
function panic() {
  counts.clear();
  kb?.clear();
  padsDown.clear();
  document.querySelectorAll('.pad.down').forEach((el) => el.classList.remove('down'));
  sustained.clear();
  pedal = false;
  envTrack = null;
  send({ type: 'panic' });
}

let starting = null;
const startOnce = () => (starting ??= start().catch((e) => setStatus('Could not start audio: ' + e.message, false)));

// ---- parameters --------------------------------------------------------
const toPos = (p, v) => (p.log ? Math.log(v / p.min) / Math.log(p.max / p.min) : (v - p.min) / (p.max - p.min));
const fromPos = (p, x) => {
  const v = p.log ? p.min * Math.pow(p.max / p.min, x) : p.min + x * (p.max - p.min);
  return p.step ? Math.round(v / p.step) * p.step : v;
};
const fmt = (p, v) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(p.min > 0 && p.min < 0.01 ? 3 : 2));

const controls = {};
const ccsOf = (p) => [p.knob, p.cc, p.cc2].filter((c) => c !== undefined);
const ccText = (p) => {
  const parts = [];
  if (p.knob !== undefined) parts.push(`Knob ${p.knob - 19} (CC ${p.knob})`);
  const other = [p.cc, p.cc2].filter((c) => c !== undefined);
  if (other.length) parts.push(`MIDI CC ${other.join(' and ')}`);
  return parts.join(' · ');
};
function setParam(key, v, { save = true } = {}) {
  const p = PARAMS.find((q) => q.key === key);
  v = Math.min(p.max, Math.max(p.min, v));
  values[key] = v;
  const c = controls[key];
  c.input.value = toPos(p, v);
  if (document.activeElement !== c.num) c.num.value = fmt(p, v);
  local?.set_param(p.id, v);
  send({ type: 'param', id: p.id, value: v });
  if (save) localStorage.setItem(STORE, JSON.stringify(values));
}

function buildControls() {
  const root = $('controls');
  let group = null;
  for (const p of PARAMS) {
    if (p.group !== group?.dataset.name) {
      group = document.createElement('fieldset');
      group.dataset.name = p.group;
      group.innerHTML = `<legend>${p.group}</legend>`;
      root.appendChild(group);
    }
    const row = document.createElement('div');
    row.className = 'param';
    row.title = (p.help ? p.help + '\n' : '') + ccText(p);
    row.innerHTML = `<span class="name">${p.label}${p.knob !== undefined ? ` <small class="knob">knob ${p.knob - 19}</small>` : p.cc !== undefined ? ` <small>CC${p.cc}</small>` : ''}</span>
      <input type="range" min="0" max="1" step="0.001" aria-label="${p.label}">
      <span class="num"><input type="text" inputmode="decimal" class="value" aria-label="${p.label} value"><small>${p.unit ?? ''}</small></span>`;
    const input = row.querySelector('input[type=range]');
    const num = row.querySelector('input.value');
    // Typed values: apply on Enter / leaving the field; clamp to the range and show the result.
    const commit = () => {
      const v = parseFloat(num.value.replace(',', '.'));
      if (Number.isFinite(v)) setParam(p.key, v);
      num.value = fmt(p, values[p.key]);
    };
    num.addEventListener('change', commit);
    num.addEventListener('keydown', (e) => { if (e.key === 'Enter') { commit(); num.blur(); } e.stopPropagation(); });
    num.addEventListener('focus', () => num.select());
    input.addEventListener('input', () => setParam(p.key, fromPos(p, +input.value)));
    input.addEventListener('dblclick', () => setParam(p.key, p.def));
    controls[p.key] = { input, num };
    group.appendChild(row);
    if (p.key === 'release') {
      const cv = document.createElement('canvas');
      cv.id = 'envelope';
      cv.title = 'The loudness envelope set by Attack, Decay, Sustain and Release. The dot follows the last note you played.';
      group.appendChild(cv);
    }
  }
  for (const p of PARAMS) setParam(p.key, values[p.key], { save: false });

  const sel = $('preset');
  for (const name of Object.keys(PRESETS)) sel.add(new Option(name, name));
  sel.onchange = () => {
    if (!sel.value) return;
    const preset = PRESETS[sel.value];
    for (const p of PARAMS) setParam(p.key, preset[p.key] ?? p.def);
    spinOffset = 0;
    sel.value = '';
  };
}

// ---- drum pads ---------------------------------------------------------
// 4×4 pads, MIDI notes 36..51 (rising to the right, then up). Pad k = column + 3·row steps of a fifth,
// so the rightmost pad of a row repeats the first pad of the next row and chord shapes keep their fingering.
const PAD_LOW = 36, PAD_COUNT = 16;
const padsDown = new Map(); // pad index -> note it sent
const padPitchClass = (i) => (7 * ((i % 4) + 3 * Math.floor(i / 4)) + settings.padRoot) % 12;
const padNote = (i) => 60 + padPitchClass(i);

function padOn(i, velocity) {
  if (padsDown.has(i)) return;
  const note = padNote(i);
  padsDown.set(i, note);
  $('pads').querySelector(`[data-pad="${i}"]`)?.classList.add('down');
  noteOn(note, settings.padVelocity ? velocity : 100);
}
function padOff(i) {
  const note = padsDown.get(i);
  if (note === undefined) return;
  padsDown.delete(i);
  $('pads').querySelector(`[data-pad="${i}"]`)?.classList.remove('down');
  noteOff(note);
}

function buildPads() {
  const grid = $('pads');
  grid.innerHTML = '';
  for (let row = 3; row >= 0; row--) {
    for (let col = 0; col < 4; col++) {
      const i = row * 4 + col;
      const el = document.createElement('button');
      el.className = 'pad';
      el.dataset.pad = i;
      el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); padOn(i, 100); });
      el.addEventListener('pointerup', () => padOff(i));
      el.addEventListener('pointercancel', () => padOff(i));
      grid.appendChild(el);
    }
  }
  labelPads();
  const root = $('pad-root');
  for (let pc = 0; pc < 12; pc++) root.add(new Option(noteName(pc), pc));
  root.value = settings.padRoot;
  root.onchange = () => {
    [...padsDown.keys()].forEach(padOff);
    settings.padRoot = +root.value;
    saveSettings();
    labelPads();
  };
  const listen = $('listen');
  listen.value = settings.listen;
  listen.onchange = () => { settings.listen = listen.value; saveSettings(); };
  const vel = $('pad-velocity');
  vel.checked = settings.padVelocity;
  vel.onchange = () => { settings.padVelocity = vel.checked; saveSettings(); };
}
function labelPads() {
  for (const el of $('pads').children) {
    const i = +el.dataset.pad;
    el.innerHTML = `<b>${noteName(padPitchClass(i))}</b><small>${PAD_LOW + i}</small>`;
  }
}

// ---- MIDI monitor ------------------------------------------------------
const monitor = [];
const seenPressure = { poly: new Set(), channel: new Set() };
function logMidi(data, ev) {
  if (data[0] >= 0xf8) return; // clock, active sensing
  const hex = Array.from(data, (b) => b.toString(16).padStart(2, '0')).join(' ');
  const ch = ev ? `ch ${ev.channel + 1}` : '';
  let text = ev ? ev.type : 'other';
  if (ev?.note !== undefined) text += ` ${ev.note}`;
  if (ev?.velocity !== undefined) text += ` vel ${ev.velocity}`;
  if (ev?.cc !== undefined) text += ` cc ${ev.cc}`;
  if (ev?.value !== undefined) text += ` = ${typeof ev.value === 'number' && !Number.isInteger(ev.value) ? ev.value.toFixed(3) : ev.value}`;
  monitor.unshift(`${hex.padEnd(9)}  ${ch.padEnd(6)} ${text}`);
  monitor.length = Math.min(monitor.length, 10);
  $('monitor').textContent = monitor.join('\n');
  if (ev?.type === 'polypressure') seenPressure.poly.add(ev.channel + 1);
  if (ev?.type === 'pressure') seenPressure.channel.add(ev.channel + 1);
  if (ev?.type === 'polypressure' || ev?.type === 'pressure') {
    const parts = [];
    if (seenPressure.poly.size) parts.push(`polyphonic aftertouch on ch ${[...seenPressure.poly].join(', ')}`);
    if (seenPressure.channel.size) parts.push(`channel pressure on ch ${[...seenPressure.channel].join(', ')}`);
    $('aftertouch').textContent = 'Aftertouch seen: ' + parts.join('; ') + '.';
    $('aftertouch').className = 'ok';
  }
}

// ---- MIDI --------------------------------------------------------------
const CC_TO_PARAM = {};
for (const p of PARAMS) for (const c of ccsOf(p)) CC_TO_PARAM[c] = p;
function onMidi(data) {
  const ev = parseMidi(data);
  logMidi(data, ev);
  if (!ev) return;
  const keys = ev.channel === 0 && settings.listen !== '10';
  const pads = ev.channel === 9 && settings.listen !== '1';
  const pad = pads && ev.note >= PAD_LOW && ev.note < PAD_LOW + PAD_COUNT ? ev.note - PAD_LOW : -1;
  if (ev.type === 'noteon') {
    if (keys) noteOn(ev.note, ev.velocity);
    else if (pad >= 0) padOn(pad, ev.velocity);
  } else if (ev.type === 'noteoff') {
    if (keys) noteOff(ev.note);
    else if (pad >= 0) padOff(pad);
  } else if (ev.type === 'polypressure') {
    if (keys) send({ type: 'polypressure', note: ev.note, value: ev.value });
    else if (pad >= 0 && padsDown.has(pad)) send({ type: 'polypressure', note: padsDown.get(pad), value: ev.value });
  } else if (ev.type === 'pressure') {
    send({ type: 'pressure', value: ev.value });
  } else if (ev.type === 'bend') {
    bend = ev.value;
    send({ type: 'bend', value: ev.value });
  } else if (ev.type === 'cc') {
    if (ev.cc === 64) setPedal(ev.value >= 64);
    else if (ev.cc === 120 || ev.cc === 123) panic();
    else if (CC_TO_PARAM[ev.cc]) {
      const p = CC_TO_PARAM[ev.cc];
      setParam(p.key, fromPos(p, ev.value / 127));
    }
  }
}

// ---- drawing -----------------------------------------------------------
const F_LO = 16, F_HI = 22000;
function draw(dt) {
  spinOffset = (spinOffset + values.spin * dt + 1200) % 12;
  const cv = $('spectrum');
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const X = (hz) => ((Math.log2(hz) - Math.log2(F_LO)) / (Math.log2(F_HI) - Math.log2(F_LO))) * w;
  const DB = 54, top = 12, bottom = h - 18;
  const Y = (amp) => {
    const db = 20 * Math.log10(Math.max(amp, 1e-9));
    return bottom - Math.max(0, (db + DB - 6) / DB) * (bottom - top);
  };
  // grid
  g.font = '11px system-ui'; g.fillStyle = '#777'; g.strokeStyle = '#2a2a2a';
  for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) {
    g.beginPath(); g.moveTo(X(f), top); g.lineTo(X(f), bottom); g.stroke();
    g.fillText(f >= 1000 ? f / 1000 + 'k' : f, X(f) + 2, h - 4);
  }
  if (!local) return;
  // curves
  for (let k = 0; k < 4; k++) {
    if (k > 0 && !(values[['', 'fifth', 'third', 'seventh'][k]] > 0)) continue;
    g.beginPath();
    g.strokeStyle = FAMILY_COLORS[k];
    g.globalAlpha = 0.6;
    for (let x = 0; x <= w; x += 2) {
      const hz = F_LO * Math.pow(F_HI / F_LO, x / w);
      const y = Y(local.curve(hz, k));
      x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
    g.globalAlpha = 1;
  }
  // partials of sounding notes
  const sounding = [...new Set([...counts.keys(), ...sustained])];
  const pcs = new Set(sounding.map((n) => (n % 12 + 12) % 12));
  for (const el of $('pads').children) el.classList.toggle('sounding', pcs.has(padPitchClass(+el.dataset.pad)));
  const offset = bend * values.bend + spinOffset;
  g.lineWidth = 2;
  for (const n of sounding) {
    for (let k = 0; k < 4; k++) {
      for (let j = -12; j <= 12; j++) {
        const hz = 440 * Math.pow(2, (n + offset + FAMILY_OFFSETS[k] - 69) / 12 + j);
        if (hz < F_LO || hz > F_HI) continue;
        const a = local.curve(hz, k);
        if (a <= 0) continue;
        g.strokeStyle = FAMILY_COLORS[k];
        g.beginPath(); g.moveTo(X(hz), bottom); g.lineTo(X(hz), Y(a)); g.stroke();
      }
    }
  }
  g.lineWidth = 1;
  drawCircle(sounding, offset);
}

function drawCircle(sounding, offset) {
  const cv = $('circle');
  const dpr = window.devicePixelRatio || 1;
  const s = cv.clientWidth;
  if (cv.width !== s * dpr) { cv.width = s * dpr; cv.height = s * dpr; }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, s, s);
  const c = s / 2, r = s / 2 - 22;
  const pos = (pc, rr = r) => {
    const a = (pc / 12) * 2 * Math.PI - Math.PI / 2;
    return [c + rr * Math.cos(a), c + rr * Math.sin(a)];
  };
  g.strokeStyle = '#333'; g.beginPath(); g.arc(c, c, r, 0, 2 * Math.PI); g.stroke();
  g.font = '12px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#888';
  for (let pc = 0; pc < 12; pc++) {
    const [x, y] = pos(pc, r + 13);
    g.fillText(noteName(pc), x, y);
  }
  const pts = sounding.map((n) => pos(n + offset));
  if (pts.length > 1) {
    g.strokeStyle = '#7cc4ff55'; g.beginPath();
    const ordered = sounding.map((n) => ((n + offset) % 12 + 12) % 12).sort((a, b) => a - b).map((p) => pos(p));
    ordered.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath(); g.stroke();
  }
  g.fillStyle = FAMILY_COLORS[0];
  for (const [x, y] of pts) { g.beginPath(); g.arc(x, y, 6, 0, 2 * Math.PI); g.fill(); }
}

// ---- envelope plot -----------------------------------------------------
// Same curve as the Rust engine: linear attack to 1, then exponential decay towards the sustain level
// and exponential release, both with time constant (time / 5), so they are ~99 % done after the set time.
function envLevelHeld(t, a, d, s) {
  if (t < a) return t / a;
  return s + (1 - s) * Math.exp(-5 * (t - a) / d);
}
function drawEnvelope() {
  const cv = $('envelope');
  if (!cv) return;
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w) return;
  if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const a = Math.max(values.attack, 0.002), d = Math.max(values.decay, 0.005);
  const s = values.sustain, r = Math.max(values.release, 0.005);
  const hold = Math.max(0.3, 0.35 * (a + d + r)); // how much "key still held" time to show
  const total = a + d + hold + r;
  const left = 6, right = w - 6, top = 30, bottom = h - 20;
  const X = (t) => left + (t / total) * (right - left);
  const Y = (lv) => bottom - lv * (bottom - top);
  const colors = { A: '#e06a7a', D: '#edae49', S: '#3fb8c8', R: '#6f9bd1' };
  const relLevel = envLevelHeld(a + d + hold, a, d, s);
  const segs = [
    ['A', 0, a, (t) => envLevelHeld(t, a, d, s)],
    ['D', a, a + d, (t) => envLevelHeld(t, a, d, s)],
    ['S', a + d, a + d + hold, (t) => envLevelHeld(t, a, d, s)],
    ['R', a + d + hold, total, (t) => relLevel * Math.exp(-5 * (t - a - d - hold) / r)],
  ];
  const fmtT = (t) => (t < 1 ? `${Math.round(t * 1000)} ms` : `${t.toFixed(t < 10 ? 2 : 1)} s`);
  const labels = { A: `Attack ${fmtT(a)}`, D: `Decay ${fmtT(d)}`, S: `Sustain ${Math.round(s * 100)} %`, R: `Release ${fmtT(r)}` };
  g.font = '11px system-ui';
  g.textAlign = 'center';
  // key-held bar
  g.fillStyle = '#2a2a2a';
  g.fillRect(X(0), bottom + 6, X(a + d + hold) - X(0), 6);
  g.fillStyle = '#777';
  g.textAlign = 'left';
  g.fillText('key held', X(0), bottom + 18 > h ? h - 1 : bottom + 18);
  g.textAlign = 'center';
  for (const [k, t0, t1, f] of segs) {
    const n = Math.max(2, Math.ceil((X(t1) - X(t0)) / 2));
    g.beginPath();
    g.moveTo(X(t0), Y(0));
    for (let i = 0; i <= n; i++) { const t = t0 + ((t1 - t0) * i) / n; g.lineTo(X(t), Y(f(t))); }
    g.lineTo(X(t1), Y(0));
    g.closePath();
    g.fillStyle = colors[k] + '30';
    g.fill();
    g.beginPath();
    for (let i = 0; i <= n; i++) { const t = t0 + ((t1 - t0) * i) / n; i ? g.lineTo(X(t), Y(f(t))) : g.moveTo(X(t), Y(f(t))); }
    g.strokeStyle = colors[k];
    g.lineWidth = 2;
    g.stroke();
  }
  // labels: stagger A and D when narrow so they don't overlap
  let lastRight = -Infinity, row = 0;
  for (const [k, t0, t1] of segs) {
    const text = labels[k];
    const tw = g.measureText(text).width;
    let cx = Math.min(Math.max((X(t0) + X(t1)) / 2, left + tw / 2), right - tw / 2);
    row = cx - tw / 2 < lastRight + 4 ? 1 - row : 0;
    g.fillStyle = colors[k];
    g.fillText(text, cx, row ? 22 : 10);
    lastRight = cx + tw / 2;
  }
  // sustain level guide
  g.setLineDash([3, 3]);
  g.strokeStyle = colors.S + '90';
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(X(0), Y(s)); g.lineTo(X(total), Y(s)); g.stroke();
  g.setLineDash([]);
  // dot following the most recent note
  if (envTrack) {
    const now = performance.now() / 1000;
    let x, lv;
    if (envTrack.off === null) {
      const t = now - envTrack.on;
      lv = envLevelHeld(t, a, d, s);
      x = X(Math.min(t, a + d + hold));
    } else {
      const held = envTrack.off - envTrack.on;
      const tr = now - envTrack.off;
      lv = envLevelHeld(held, a, d, s) * Math.exp(-5 * tr / r);
      x = X(a + d + hold + Math.min(tr, r));
      if (tr > r * 1.5) envTrack = null;
    }
    if (envTrack) {
      g.beginPath();
      g.arc(x, Y(lv), 5, 0, 2 * Math.PI);
      g.fillStyle = '#fff';
      g.fill();
    }
  }
}

let last = performance.now();
function frame(t) {
  draw(Math.min(0.1, (t - last) / 1000));
  drawEnvelope();
  last = t;
  requestAnimationFrame(frame);
}

// ---- wiring ------------------------------------------------------------
buildControls();
buildPads();
kb = setupKeyboard({ container: $('keys'), noteOn, noteOff, base: 60, first: 36, keys: 61 });
$('start').onclick = async () => {
  await startOnce();
  await setupMidi({ select: $('midi-input'), status: $('midi-status'), onMessage: onMidi });
};
$('panic').onclick = panic;
$('reset').onclick = () => { for (const p of PARAMS) setParam(p.key, p.def); spinOffset = 0; };
requestAnimationFrame(frame);
window.shepardMidi = onMidi; // for testing from the console: shepardMidi([0x99, 36, 100])
