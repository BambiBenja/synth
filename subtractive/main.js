import { PARAMS, PRESETS } from './params.js';
import { setupMidi, parseMidi } from '../shared/midi.js';
import { setupKeyboard, noteName } from '../shared/keyboard.js';

const $ = (id) => document.getElementById(id);
const STORE = 'synth.subtractive.params';
const SETTINGS = 'synth.subtractive.settings';

// ---- state -------------------------------------------------------------
const values = Object.fromEntries(PARAMS.map((p) => [p.key, p.def]));
Object.assign(values, JSON.parse(localStorage.getItem(STORE) || '{}'));
const settings = { listen: 'both', padBase: 36, ...JSON.parse(localStorage.getItem(SETTINGS) || '{}') };
const saveSettings = () => localStorage.setItem(SETTINGS, JSON.stringify(settings));
const counts = new Map();    // note -> number of keys/pads holding it
const sustained = new Set(); // released while the pedal is down
let pedal = false;
let node = null, ctx = null, analyser = null, scopeBuf = null, specBuf = null;
// What the engine reports about its newest voice (about 60 times a second).
const engine = { voices: 0, note: -1, cutoff: 0, fenv: 0, aenv: 0 };
// Most recent note, for the dots on the envelope plots: { note, on, off } in seconds.
let envTrack = null;
let shownNote = 48; // note used for the pictures when nothing plays
const now = () => performance.now() / 1000;
const releaseTracked = (note) => {
  if (envTrack && envTrack.note === note && envTrack.off === null) envTrack.off = now();
};

const send = (msg) => node?.port.postMessage(msg);

// ---- audio -------------------------------------------------------------
const wasmBytes = fetch('subtractive.wasm').then((r) => {
  if (!r.ok) throw new Error('could not load subtractive.wasm');
  return r.arrayBuffer();
});
wasmBytes.catch((e) => setStatus(String(e), false));

async function start() {
  ctx = new AudioContext({ latencyHint: 'interactive' });
  await ctx.audioWorklet.addModule('worklet.js');
  node = new AudioWorkletNode(ctx, 'subtractive', { numberOfInputs: 0, outputChannelCount: [2] });
  node.connect(ctx.destination);
  analyser = ctx.createAnalyser();
  analyser.fftSize = 8192;
  analyser.smoothingTimeConstant = 0.6;
  scopeBuf = new Float32Array(analyser.fftSize);
  specBuf = new Float32Array(analyser.frequencyBinCount);
  node.connect(analyser);
  node.port.onmessage = (e) => {
    const m = e.data;
    if (m.type === 'state') {
      Object.assign(engine, m);
      $('voices').textContent = m.voices;
    }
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
let starting = null;
const startOnce = () => (starting ??= start().catch((e) => setStatus('Could not start audio: ' + e.message, false)));

function setStatus(text, ok) {
  $('status').textContent = text;
  $('status').className = ok ? 'ok' : 'err';
}

// ---- notes -------------------------------------------------------------
let kb = null; // on-screen keyboard
async function noteOn(note, velocity) {
  counts.set(note, (counts.get(note) || 0) + 1);
  kb?.show(note, true);
  sustained.delete(note);
  envTrack = { note, on: now(), off: null };
  shownNote = note;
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
  sustained.clear();
  pedal = false;
  envTrack = null;
  send({ type: 'panic' });
}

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
  if (p.options) v = Math.round(v);
  values[key] = v;
  controls[key]?.show(v);
  send({ type: 'param', id: p.id, value: v });
  if (save) localStorage.setItem(STORE, JSON.stringify(values));
}

function buildControls() {
  for (const p of PARAMS) {
    const root = $('ctl-' + p.group);
    const row = document.createElement('div');
    row.title = (p.help ? p.help + '\n' : '') + ccText(p);
    if (p.options) {
      row.className = 'choice';
      row.innerHTML = `<span class="name">${p.label}</span><span class="opts"></span>`;
      const buttons = p.options.map((label, i) => {
        const b = document.createElement('button');
        b.textContent = label;
        b.onclick = () => setParam(p.key, i);
        row.querySelector('.opts').appendChild(b);
        return b;
      });
      controls[p.key] = { show: (v) => buttons.forEach((b, i) => b.classList.toggle('on', i === v)) };
    } else {
      row.className = 'param';
      row.innerHTML = `<span class="name">${p.label}${p.knob !== undefined ? ` <small class="knob">knob ${p.knob - 19}</small>` : p.cc !== undefined ? ` <small>CC${p.cc}</small>` : ''}</span>
        <input type="range" min="0" max="1" step="0.001" aria-label="${p.label}">
        <span class="num"><input type="text" inputmode="decimal" class="value" aria-label="${p.label} value"><small>${p.unit ?? ''}</small></span>`;
      const input = row.querySelector('input[type=range]');
      const num = row.querySelector('input.value');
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
      controls[p.key] = {
        show: (v) => {
          input.value = toPos(p, v);
          if (document.activeElement !== num) num.value = fmt(p, v);
        },
      };
    }
    root.appendChild(row);
  }
  for (const p of PARAMS) setParam(p.key, values[p.key], { save: false });

  const sel = $('preset');
  for (const name of Object.keys(PRESETS)) sel.add(new Option(name, name));
  sel.onchange = () => {
    if (!sel.value) return;
    const preset = PRESETS[sel.value];
    for (const p of PARAMS) if (p.group !== 'out' || preset[p.key] !== undefined) setParam(p.key, preset[p.key] ?? p.def);
    sel.value = '';
  };
}

// ---- pads and MIDI -----------------------------------------------------
const PAD_LOW = 36, PAD_COUNT = 16;
const padsDown = new Map(); // MIDI pad note -> note it plays
function buildPadOptions() {
  const sel = $('pad-octave');
  for (const base of [24, 36, 48, 60, 72]) {
    sel.add(new Option(`${noteName(base)}${base / 12 - 1} to ${noteName(base + 15)}${Math.floor((base + 15) / 12) - 1}`, base));
  }
  sel.value = settings.padBase;
  sel.onchange = () => {
    [...padsDown.keys()].forEach((k) => { noteOff(padsDown.get(k)); padsDown.delete(k); });
    settings.padBase = +sel.value;
    saveSettings();
  };
  const listen = $('listen');
  listen.value = settings.listen;
  listen.onchange = () => { settings.listen = listen.value; saveSettings(); };
}

const CC_TO_PARAM = {};
for (const p of PARAMS) for (const c of ccsOf(p)) CC_TO_PARAM[c] = p;
function onMidi(data) {
  const ev = parseMidi(data);
  if (!ev) return;
  const keys = ev.channel === 0 && settings.listen !== '10';
  const pads = ev.channel === 9 && settings.listen !== '1' && ev.note >= PAD_LOW && ev.note < PAD_LOW + PAD_COUNT;
  if (ev.type === 'noteon') {
    if (keys) noteOn(ev.note, ev.velocity);
    else if (pads && !padsDown.has(ev.note)) {
      const note = settings.padBase + ev.note - PAD_LOW;
      padsDown.set(ev.note, note);
      noteOn(note, ev.velocity);
    }
  } else if (ev.type === 'noteoff') {
    if (keys) noteOff(ev.note);
    else if (pads && padsDown.has(ev.note)) {
      noteOff(padsDown.get(ev.note));
      padsDown.delete(ev.note);
    }
  } else if (ev.type === 'polypressure') {
    if (keys) send({ type: 'polypressure', note: ev.note, value: ev.value });
    else if (pads && padsDown.has(ev.note)) send({ type: 'polypressure', note: padsDown.get(ev.note), value: ev.value });
  } else if (ev.type === 'pressure') {
    send({ type: 'pressure', value: ev.value });
  } else if (ev.type === 'bend') {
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

// ---- the raw oscillator wave (same shapes as the engine, without band-limiting) ----
const softClip = (x) => { x = Math.max(-3, Math.min(3, x)); return (x * (27 + x * x)) / (27 + 9 * x * x); };
const sawAt = (t) => 2 * (t - Math.floor(t)) - 1;
const pulseAt = (t, w) => ((t - Math.floor(t)) < w ? 1 : -1);
// t in note cycles; `drift` is the phase offset between the two detuned copies (in cycles).
function rawSample(t, drift, noise) {
  const v = values;
  const copies = v.detune > 0 ? [drift / 2, -drift / 2] : [0];
  let x = 0;
  for (const o of copies) x += (v.sine * Math.sin(2 * Math.PI * (t + o)) + v.saw * sawAt(t + o) + v.pulse * pulseAt(t + o, v.width)) / copies.length;
  x += v.sub * pulseAt(t / 2, 0.5);
  x += v.noise * noise;
  if (v.drive > 0) x = (softClip(x * (1 + 6 * v.drive)) / (1 + 2 * v.drive)) * 1.5;
  const sum = v.sine + v.saw + v.pulse + v.sub + v.noise * 0.7;
  return x / Math.max(sum, 1);
}

// Harmonic amplitudes of the raw wave, recomputed when an oscillator control changes.
// Returns { step, amps } where harmonic m sits at m·step·f0 (step = 0.5 with the sub octave).
let harmCache = { key: '', step: 1, amps: [] };
function harmonics() {
  const v = values;
  const key = [v.sine, v.saw, v.pulse, v.width, v.sub, v.drive].join();
  if (key === harmCache.key) return harmCache;
  const cycles = v.sub > 0 ? 2 : 1;
  const N = 2048, M = 400;
  const xs = new Float32Array(N);
  for (let i = 0; i < N; i++) xs[i] = rawSample((i / N) * cycles, 0, 0);
  const amps = new Float32Array(M + 1);
  for (let m = 1; m <= M; m++) {
    let re = 0, im = 0;
    const w = (2 * Math.PI * m) / N;
    for (let i = 0; i < N; i++) { re += xs[i] * Math.cos(w * i); im += xs[i] * Math.sin(w * i); }
    amps[m] = (2 * Math.hypot(re, im)) / N;
  }
  harmCache = { key, step: 1 / cycles, amps };
  return harmCache;
}

// ---- the filter's frequency response (same as the engine's state-variable filter) ----
const SR = 48000;
const resonanceK = (r) => 2 * Math.pow(0.025, Math.max(0, Math.min(1, r)));
function filterGain(hz, cutoff) {
  if (!values.filteron) return 1;
  const sr = ctx?.sampleRate ?? SR;
  if (hz >= sr / 2) return 0;
  const W = Math.tan((Math.PI * hz) / sr) / Math.tan((Math.PI * Math.min(cutoff, sr * 0.45)) / sr);
  const stage = (k) => {
    const d = Math.hypot(1 - W * W, k * W);
    return values.ftype === 0 ? 1 / d : values.ftype === 1 ? (k * W) / d : (W * W) / d;
  };
  const k = resonanceK(values.resonance);
  return values.slope >= 1 ? stage(Math.SQRT2) * stage(k) : stage(k);
}

// Where the cutoff is right now: the engine's value while a note sounds, else the resting value for the shown note.
const noteHz = (n) => 440 * Math.pow(2, (n - 69) / 12);
function currentCutoff() {
  if (node && engine.note >= 0) return engine.cutoff;
  const oct = values.keytrack * (shownNote - 60) / 12;
  return Math.max(20, Math.min(SR * 0.45, values.cutoff * Math.pow(2, oct)));
}

// ---- drawing helpers ---------------------------------------------------
function canvas2d(id) {
  const cv = $(id);
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.font = '11px system-ui';
  return { g, w, h };
}
const ACCENT = '#7cc4ff', RAW = '#8a8a8a', FILTER = '#ffd166';

// 1 · raw waveform
const t0 = now();
function drawWave() {
  const { g, w, h } = canvas2d('wave');
  const mid = h / 2, amp = h * 0.4;
  g.strokeStyle = '#2a2a2a';
  g.beginPath(); g.moveTo(0, mid); g.lineTo(w, mid); g.stroke();
  // Detune: the copies drift apart at the beat rate of the shown note.
  const hz = noteHz(shownNote);
  const beat = hz * (Math.pow(2, values.detune / 2400) - Math.pow(2, -values.detune / 2400));
  const drift = ((now() - t0) * beat) % 1;
  g.beginPath();
  for (let i = 0; i <= w; i++) {
    const t = (i / w) * 2;
    const y = mid - amp * 1.6 * rawSample(t, drift, Math.random() * 2 - 1);
    i ? g.lineTo(i, y) : g.moveTo(i, y);
  }
  g.strokeStyle = ACCENT;
  g.lineWidth = 2;
  g.stroke();
  g.lineWidth = 1;
  g.fillStyle = '#777';
  g.fillText('cycle 1', w * 0.25 - 15, h - 6);
  g.fillText('cycle 2', w * 0.75 - 15, h - 6);
  g.strokeStyle = '#333';
  g.setLineDash([3, 4]);
  g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
  g.setLineDash([]);
}

// 2 · spectrum before/after the filter, and the filter curve
const F_LO = 20, F_HI = 20000, DB_TOP = 30, DB_BOT = -60;
function drawSpectrum() {
  const { g, w, h } = canvas2d('spectrum');
  const left = 34, right = w - 8, top = 8, bottom = h - 18;
  const X = (hz) => left + ((Math.log2(hz) - Math.log2(F_LO)) / (Math.log2(F_HI) - Math.log2(F_LO))) * (right - left);
  const Y = (db) => top + ((DB_TOP - Math.max(DB_BOT, Math.min(DB_TOP, db))) / (DB_TOP - DB_BOT)) * (bottom - top);
  const dB = (a) => 20 * Math.log10(Math.max(a, 1e-9));
  // grid
  g.strokeStyle = '#252525'; g.fillStyle = '#666'; g.textAlign = 'center';
  for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) {
    g.beginPath(); g.moveTo(X(f), top); g.lineTo(X(f), bottom); g.stroke();
    g.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, X(f), h - 5);
  }
  g.textAlign = 'right';
  for (const db of [20, 0, -20, -40, -60]) {
    g.beginPath(); g.moveTo(left, Y(db)); g.lineTo(right, Y(db)); g.stroke();
    g.fillText(`${db}`, left - 4, Y(db) + 4);
  }
  g.textAlign = 'left';
  g.fillText('Hz', right - 14, h - 5);
  g.save(); g.translate(10, top + 4); g.rotate(Math.PI / 2); g.fillText('dB', 0, 0); g.restore();

  const note = node && engine.note >= 0 ? engine.note : shownNote;
  const f0 = noteHz(note);
  const cutoff = currentCutoff();
  const { step, amps } = harmonics();
  // Level as heard: the amplifier envelope scales everything while a note plays.
  const level = node && engine.note >= 0 ? Math.max(engine.aenv, 1e-4) : 1;
  const lvl = dB(level);

  // noise floor
  if (values.noise > 0) {
    const sum = values.sine + values.saw + values.pulse + values.sub + values.noise * 0.7;
    const nDb = dB(values.noise / Math.max(sum, 1)) - 22 + lvl;
    g.fillStyle = 'rgba(140,140,140,0.18)';
    g.fillRect(left, Y(nDb), right - left, bottom - Y(nDb));
    g.beginPath();
    g.moveTo(left, bottom);
    for (let x = left; x <= right; x += 2) {
      const hz = Math.pow(2, Math.log2(F_LO) + ((x - left) / (right - left)) * (Math.log2(F_HI) - Math.log2(F_LO)));
      g.lineTo(x, Y(nDb + dB(filterGain(hz, cutoff))));
    }
    g.lineTo(right, bottom);
    g.fillStyle = 'rgba(124,196,255,0.25)';
    g.fill();
  }
  // harmonics: grey (before) and blue (after)
  g.lineWidth = 2;
  for (let m = 1; m < amps.length; m++) {
    const hz = m * step * f0;
    if (hz > F_HI) break;
    if (amps[m] < 1e-4) continue;
    const x = X(hz);
    const before = dB(amps[m]) + lvl;
    const after = before + dB(filterGain(hz, cutoff));
    g.strokeStyle = 'rgba(150,150,150,0.55)';
    g.beginPath(); g.moveTo(x, bottom); g.lineTo(x, Y(before)); g.stroke();
    g.strokeStyle = ACCENT;
    g.beginPath(); g.moveTo(x, bottom); g.lineTo(x, Y(after)); g.stroke();
  }
  // filter curve
  g.beginPath();
  for (let x = left; x <= right; x++) {
    const hz = Math.pow(2, Math.log2(F_LO) + ((x - left) / (right - left)) * (Math.log2(F_HI) - Math.log2(F_LO)));
    const y = Y(dB(filterGain(hz, cutoff)));
    x === left ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.strokeStyle = FILTER;
  g.lineWidth = 2.5;
  g.stroke();
  g.lineWidth = 1;
  // cutoff marker
  if (!values.filteron) {
    g.fillStyle = FILTER;
    g.fillText('filter off: everything passes', X(1000), Y(0) - 6);
  } else {
  g.setLineDash([4, 4]);
  g.strokeStyle = FILTER + 'aa';
  g.beginPath(); g.moveTo(X(cutoff), top); g.lineTo(X(cutoff), bottom); g.stroke();
  g.setLineDash([]);
  g.fillStyle = FILTER;
  const label = `cutoff ${cutoff >= 1000 ? (cutoff / 1000).toFixed(2) + ' kHz' : Math.round(cutoff) + ' Hz'}`;
  g.textAlign = X(cutoff) > right - 90 ? 'right' : 'left';
  g.fillText(label, X(cutoff) + (g.textAlign === 'left' ? 5 : -5), top + 12);
  }
  g.textAlign = 'left';
  g.fillStyle = '#aaa';
  g.fillText(`note ${noteName(note)}${Math.floor(note / 12) - 1} = ${f0.toFixed(1)} Hz`, left + 6, top + 12);
}

// 2 and 3 · envelopes. Linear attack, exponential decay and release with time constant (time / 5),
// exactly as in the engine; the dot follows the most recent note.
const envHeld = (t, a, d, s) => (t < a ? t / a : s + (1 - s) * Math.exp((-5 * (t - a)) / d));
function drawEnvelope(id, a, d, s, r, title, topNote) {
  const { g, w, h } = canvas2d(id);
  a = Math.max(a, 0.001); d = Math.max(d, 0.005); r = Math.max(r, 0.005);
  const hold = Math.max(0.3, 0.35 * (a + d + r));
  const total = a + d + hold + r;
  const left = 6, right = w - 6, top = 46, bottom = h - 20;
  const X = (t) => left + (t / total) * (right - left);
  const Y = (lv) => bottom - lv * (bottom - top);
  const colors = { A: '#e06a7a', D: '#edae49', S: '#3fb8c8', R: '#6f9bd1' };
  const relLevel = envHeld(a + d + hold, a, d, s);
  const segs = [
    ['A', 0, a, (t) => envHeld(t, a, d, s)],
    ['D', a, a + d, (t) => envHeld(t, a, d, s)],
    ['S', a + d, a + d + hold, (t) => envHeld(t, a, d, s)],
    ['R', a + d + hold, total, (t) => relLevel * Math.exp((-5 * (t - a - d - hold)) / r)],
  ];
  const fmtT = (t) => (t < 1 ? `${Math.round(t * 1000)} ms` : `${t.toFixed(t < 10 ? 2 : 1)} s`);
  const labels = { A: `A ${fmtT(a)}`, D: `D ${fmtT(d)}`, S: `S ${Math.round(s * 100)} %`, R: `R ${fmtT(r)}` };
  g.fillStyle = '#2a2a2a';
  g.fillRect(X(0), bottom + 6, X(a + d + hold) - X(0), 6);
  g.fillStyle = '#777';
  g.fillText('key held', X(0), h - 1);
  g.fillStyle = '#999';
  g.fillText(title, left, 12);
  if (topNote) { g.textAlign = 'right'; g.fillText(topNote, right, 12); g.textAlign = 'left'; }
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
    g.lineWidth = 1;
  }
  g.textAlign = 'center';
  let lastRight = -Infinity, row = 0;
  for (const [k, t0, t1] of segs) {
    const tw = g.measureText(labels[k]).width;
    const cx = Math.min(Math.max((X(t0) + X(t1)) / 2, left + tw / 2), right - tw / 2);
    row = cx - tw / 2 < lastRight + 4 ? 1 - row : 0;
    g.fillStyle = colors[k];
    g.fillText(labels[k], cx, row ? 40 : 28);
    lastRight = cx + tw / 2;
  }
  g.textAlign = 'left';
  g.setLineDash([3, 3]);
  g.strokeStyle = colors.S + '90';
  g.beginPath(); g.moveTo(X(0), Y(s)); g.lineTo(X(total), Y(s)); g.stroke();
  g.setLineDash([]);
  if (envTrack) {
    const tNow = now();
    let x, lv;
    if (envTrack.off === null) {
      const t = tNow - envTrack.on;
      lv = envHeld(t, a, d, s);
      x = X(Math.min(t, a + d + hold));
    } else {
      const tr = tNow - envTrack.off;
      lv = envHeld(envTrack.off - envTrack.on, a, d, s) * Math.exp((-5 * tr) / r);
      x = X(a + d + hold + Math.min(tr, r));
    }
    g.beginPath();
    g.arc(x, Y(lv), 5, 0, 2 * Math.PI);
    g.fillStyle = '#fff';
    g.fill();
  }
}

// 4 · scope: live output (blue) over the raw wave (grey)
function drawScope() {
  const { g, w, h } = canvas2d('scope');
  const mid = h / 2, amp = h * 0.42;
  g.strokeStyle = '#2a2a2a';
  g.beginPath(); g.moveTo(0, mid); g.lineTo(w, mid); g.stroke();
  const playing = node && engine.note >= 0;
  const note = playing ? engine.note : shownNote;
  const hz = noteHz(note);
  // raw wave, two cycles
  g.beginPath();
  for (let i = 0; i <= w; i++) {
    const y = mid - amp * rawSample((i / w) * 2, 0, 0);
    i ? g.lineTo(i, y) : g.moveTo(i, y);
  }
  g.strokeStyle = 'rgba(150,150,150,0.5)';
  g.lineWidth = 1.5;
  g.stroke();
  if (!playing || !analyser) {
    g.fillStyle = '#777';
    g.fillText(node ? 'play a note to see the real output' : 'press Start (or play a note) to see the real output', 8, 14);
    return;
  }
  analyser.getFloatTimeDomainData(scopeBuf);
  const sr = ctx.sampleRate;
  const span = Math.min(Math.round((2 * sr) / hz), scopeBuf.length / 2);
  // trigger on a rising zero crossing so the picture stands still
  let start = 0;
  for (let i = 1; i < scopeBuf.length - span; i++) {
    if (scopeBuf[i - 1] < 0 && scopeBuf[i] >= 0) { start = i; break; }
  }
  let peak = 0;
  for (let i = 0; i < span; i++) peak = Math.max(peak, Math.abs(scopeBuf[start + i]));
  const scale = 1 / Math.max(peak, 0.02);
  g.beginPath();
  for (let i = 0; i <= w; i++) {
    const y = mid - amp * scale * scopeBuf[start + Math.floor((i / w) * span)];
    i ? g.lineTo(i, y) : g.moveTo(i, y);
  }
  g.strokeStyle = ACCENT;
  g.lineWidth = 2;
  g.stroke();
  g.lineWidth = 1;
  g.fillStyle = '#777';
  g.fillText(`zoomed to fit (×${scale.toFixed(1)})`, 8, 14);
}

// 4 · live spectrum of the output. The analyser's dB are shifted so a full-scale sine reads 0 dB
// (Web Audio uses a Blackman window: a sine of amplitude A shows up at about 20·log10(A) − 13.5 dB).
const OUT_TOP = 0, OUT_BOT = -100, WINDOW_DB = 13.5;
function drawOutSpectrum() {
  const { g, w, h } = canvas2d('outspec');
  const left = 34, right = w - 8, top = 8, bottom = h - 18;
  const X = (hz) => left + ((Math.log2(hz) - Math.log2(F_LO)) / (Math.log2(F_HI) - Math.log2(F_LO))) * (right - left);
  const Y = (db) => top + ((OUT_TOP - Math.max(OUT_BOT, Math.min(OUT_TOP, db))) / (OUT_TOP - OUT_BOT)) * (bottom - top);
  g.strokeStyle = '#252525'; g.fillStyle = '#666'; g.textAlign = 'center';
  for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) {
    g.beginPath(); g.moveTo(X(f), top); g.lineTo(X(f), bottom); g.stroke();
    g.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, X(f), h - 5);
  }
  g.textAlign = 'right';
  for (const db of [0, -20, -40, -60, -80, -100]) {
    g.beginPath(); g.moveTo(left, Y(db)); g.lineTo(right, Y(db)); g.stroke();
    g.fillText(`${db}`, left - 4, Y(db) + 4);
  }
  g.textAlign = 'left';
  g.fillText('Hz', right - 14, h - 5);
  g.save(); g.translate(10, top + 4); g.rotate(Math.PI / 2); g.fillText('dB', 0, 0); g.restore();
  if (!analyser) {
    g.fillStyle = '#777';
    g.fillText('press Start (or play a note) to see the real output', left + 6, top + 12);
    return;
  }
  analyser.getFloatFrequencyData(specBuf);
  const binHz = ctx.sampleRate / analyser.fftSize;
  const db = (i) => specBuf[i] + WINDOW_DB;
  // full spectrum as a grey line (max over the bins that share a pixel column)
  g.beginPath();
  let started = false;
  for (let x = left; x <= right; x++) {
    const f1 = Math.pow(2, Math.log2(F_LO) + ((x - left) / (right - left)) * (Math.log2(F_HI) - Math.log2(F_LO)));
    const f2 = Math.pow(2, Math.log2(F_LO) + ((x + 1 - left) / (right - left)) * (Math.log2(F_HI) - Math.log2(F_LO)));
    const i1 = Math.max(1, Math.floor(f1 / binHz)), i2 = Math.max(i1, Math.min(specBuf.length - 1, Math.floor(f2 / binHz)));
    let v = -Infinity;
    for (let i = i1; i <= i2; i++) v = Math.max(v, db(i));
    const y = Y(v);
    started ? g.lineTo(x, y) : g.moveTo(x, y);
    started = true;
  }
  g.strokeStyle = 'rgba(150,150,150,0.6)';
  g.lineWidth = 1;
  g.stroke();
  // harmonics of the newest note: the strongest bin near each multiple of its frequency
  const playing = engine.note >= 0;
  if (playing) {
    const f0 = noteHz(engine.note) * (values.sub > 0 ? 0.5 : 1);
    g.lineWidth = 2;
    g.strokeStyle = ACCENT;
    for (let m = 1; m * f0 < Math.min(F_HI, ctx.sampleRate / 2); m++) {
      const c = Math.round((m * f0) / binHz);
      let v = -Infinity;
      for (let i = Math.max(1, c - 2); i <= Math.min(specBuf.length - 1, c + 2); i++) v = Math.max(v, db(i));
      if (v < OUT_BOT + 3) continue;
      const x = X(m * f0);
      g.beginPath(); g.moveTo(x, bottom); g.lineTo(x, Y(v)); g.stroke();
    }
    g.lineWidth = 1;
  }
  g.fillStyle = '#aaa';
  g.fillText(playing ? `note ${noteName(engine.note)}${Math.floor(engine.note / 12) - 1}, measured live` : 'play a note', left + 6, top + 12);
}

function showBypass() {
  const off = { spectrum: false, fenv: !values.filteron || !values.fenvon, aenv: !values.ampenvon };
  for (const [id, o] of Object.entries(off)) $(id).classList.toggle('off', o);
  document.querySelector('[data-stage=filter]').classList.toggle('bypassed', !values.filteron);
  document.querySelector('[data-stage=amp]').classList.toggle('bypassed', !values.ampenvon);
}

function frame() {
  showBypass();
  drawWave();
  drawSpectrum();
  if (values.filteron && values.fenvon) drawEnvelope('fenv', values.fattack, values.fdecay, values.fsustain, values.frelease, 'cutoff over time',
    `peak: cutoff ${values.envamt >= 0 ? '+' : ''}${values.envamt.toFixed(1)} oct`);
  else { const { g } = canvas2d('fenv'); g.fillStyle = '#777'; g.fillText(values.filteron ? 'filter envelope off: the cutoff stays put' : 'filter off', 8, 16); }
  if (values.ampenvon) drawEnvelope('aenv', values.attack, values.decay, values.sustain, values.release, 'loudness over time');
  else drawEnvelope('aenv', 0.002, 0.005, 1, 0.01, 'envelope off: on while the key is held, then silence');
  drawScope();
  drawOutSpectrum();
  requestAnimationFrame(frame);
}

// ---- wiring ------------------------------------------------------------
buildControls();
buildPadOptions();
kb = setupKeyboard({ container: $('keys'), noteOn, noteOff, base: 48, first: 36, keys: 61 });
$('start').onclick = async () => {
  await startOnce();
  await setupMidi({ select: $('midi-input'), status: $('midi-status'), onMessage: onMidi });
};
$('panic').onclick = panic;
$('reset').onclick = () => { for (const p of PARAMS) setParam(p.key, p.def); };
requestAnimationFrame(frame);
window.subtractiveMidi = onMidi; // for testing from the console: subtractiveMidi([0x90, 48, 100])
