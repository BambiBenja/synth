// FM-1 player: page side. Loads a converted FM-1 firmware into worklet.js, shows its screen, and turns MIDI from a
// controller into presses of the FM-1's own keys, buttons and encoders (or hands it to the firmware as MIDI).
import { setupMidi } from '../shared/midi.js';

const $ = (id) => document.getElementById(id);
const EV = { PAD: 1, KEY: 2, BUTTON: 3, ENCODER: 4, MIDI: 5 };
// VIBE button ids (vibe.h enum vibe_button) and what the converter's adapter (tools/fm1/fm1_vibe.c) makes of them
const VB = { F1: 0, F2: 1, F3: 2, F4: 3, F5: 4, F6: 5, SHIFT: 6, OCT_DOWN: 7, OCT_UP: 8, ENTER: 9, K1: 10, K6: 15,
  RETURN: 16, HOME: 17, LEFT: 18, MENU: 19, RIGHT: 20, REC: 21, STOP: 22, PLAY: 23 };
const VE = { K1: 0, K2: 1, K3: 2, K4: 3, A: 4, B: 5, DATA: 6 };

// The FM-1's controls. `find`: a caption the firmware shows on a VIBE soft key / free key (its own mapping wins);
// `id`: the VIBE button the adapter turns into it by default.
const BUTTONS = [
  { name: 'FX', find: 'FX', id: VB.K1 }, { name: 'SEL', find: 'SEL', id: VB.K1 + 1 },
  { name: 'ENV', find: 'ENV', id: VB.K1 + 2 }, { name: 'LFO', find: 'LFO', id: VB.K1 + 3 },
  { name: 'ARP', find: 'ARP', id: VB.K1 + 4 }, { name: 'EDIT', find: 'EDIT', id: VB.K1 + 5 },
  { name: 'SEQ', id: VB.MENU }, { name: 'GLO', find: 'GLO', id: VB.F2 },
  { name: 'SAVE', find: 'SAVE', id: VB.F3 }, { name: 'HOME', id: VB.RETURN },
  { name: 'PLAY', id: VB.PLAY }, { name: 'REC', id: VB.REC },
  { name: 'OCT −', id: VB.OCT_DOWN }, { name: 'OCT +', id: VB.OCT_UP },
  { name: 'STOP', id: VB.STOP, note: 'stops if playing' },
  { name: 'F4', id: VB.F4, soft: 3 }, { name: 'F5', id: VB.F5, soft: 4 }, { name: 'F6', id: VB.F6, soft: 5 },
];
const ENCODERS = [
  { name: 'KNOB 1', id: VE.K1 }, { name: 'KNOB 2', id: VE.K2 }, { name: 'KNOB 3', id: VE.K3 }, { name: 'KNOB 4', id: VE.K4 },
  { name: 'SELECT', id: VE.A }, { name: 'ALGORITHM', id: VE.B }, { name: 'PRESETS', id: VE.DATA },
];
const TARGETS = [...BUTTONS.map((b) => b.name), ...ENCODERS.map((e) => e.name), 'VOLUME'];

// ---------------------------------------------------------------- keys
// FM-1: 27 keys, F3 (MIDI 53) .. G5. VIBE: 25 keys from C (id 0) and 16 pads; the adapter presses FM-1 keys by
// colour order (the VIBE's n-th white key = the FM-1's n-th white key, pad n = its n-th white key).
const FM1_LOW = 53, FM1_KEYS = 27, VIBE_KEYS = 25;
const isBlack = (n) => [1, 3, 6, 8, 10].includes(n % 12);
function rankOf(base, i) { let r = 0; for (let j = 0; j < i; j++) if (isBlack(base + j) === isBlack(base + i)) r++; return r; }
// the VIBE event that presses FM-1 key k (null: out of reach – the FM-1's top F#)
const FM1_KEY_EVENT = Array.from({ length: FM1_KEYS }, (_, k) => {
  const black = isBlack(FM1_LOW + k), r = rankOf(FM1_LOW, k);
  for (let j = 0; j < VIBE_KEYS; j++) if (isBlack(48 + j) === black && rankOf(48, j) === r) return { type: EV.KEY, id: j };
  return black ? null : { type: EV.PAD, id: r };
});

// ---------------------------------------------------------------- settings
const DEFAULT = {
  modeByFw: {}, outChByFw: {}, keysCh: 1, keyMode: 'pitch', transpose: 0, padsCh: 10, padsNote: 36, padsKey: 0,
  map: {
    'KNOB 1': { k: 'cc', ch: -1, n: 20 }, 'KNOB 2': { k: 'cc', ch: -1, n: 21 }, 'KNOB 3': { k: 'cc', ch: -1, n: 22 },
    'KNOB 4': { k: 'cc', ch: -1, n: 23 }, SELECT: { k: 'cc', ch: -1, n: 24 }, ALGORITHM: { k: 'cc', ch: -1, n: 25 },
    PRESETS: { k: 'cc', ch: -1, n: 26 }, VOLUME: { k: 'cc', ch: -1, n: 27 },
    FX: { k: 'cc', ch: -1, n: 48 }, SEL: { k: 'cc', ch: -1, n: 49 }, ENV: { k: 'cc', ch: -1, n: 50 }, LFO: { k: 'cc', ch: -1, n: 51 },
    ARP: { k: 'cc', ch: -1, n: 52 }, EDIT: { k: 'cc', ch: -1, n: 53 }, SEQ: { k: 'cc', ch: -1, n: 54 }, GLO: { k: 'cc', ch: -1, n: 55 },
    SAVE: { k: 'cc', ch: -1, n: 64 }, HOME: { k: 'cc', ch: -1, n: 65 }, 'OCT −': { k: 'cc', ch: -1, n: 66 }, 'OCT +': { k: 'cc', ch: -1, n: 67 },
    F4: { k: 'cc', ch: -1, n: 68 }, F5: { k: 'cc', ch: -1, n: 69 }, F6: { k: 'cc', ch: -1, n: 70 }, STOP: { k: 'cc', ch: -1, n: 71 },
    PLAY: { k: 'cc', ch: -1, n: 80 }, REC: { k: 'cc', ch: -1, n: 81 },
  },
};
const SKEY = 'fm1.settings';
let S = load();
function load() {
  try { const s = JSON.parse(localStorage.getItem(SKEY)); if (s && s.map) return { ...DEFAULT, ...s }; } catch (e) { /* none */ }
  return structuredClone(DEFAULT);
}
// Per firmware: where notes go ('fm1': the FM-1's keys; 'keys': the keys channel as MIDI, pads and controls as FM-1
// controls; 'raw': all MIDI to the firmware) and which MIDI channel the keys are sent on.
// MONK-1 sings only from MIDI notes or real key pressure (the converter's FM-1 keys have none).
// Channels (from each firmware's README / source): SLOOP 1-3 its synths, 10 drums, 4-16 the selected track (like
// its own keys); B3 ORGAN 1 upper, 2 lower, 3 pedal; Felucca, FMini 1-4 parts 1-4 (or every channel the selected
// track, set in the firmware: MENU > MIDI > MIDI IN); MONK-1, FMLarynx any channel.
const MODE_FIRST = { monk: 'keys' };
const OUTCH_FIRST = { sloop: 4 };
const fwId = () => $('fw').value;
const midiMode = () => S.modeByFw[fwId()] || MODE_FIRST[fwId()] || 'fm1';
const outCh = () => S.outChByFw[fwId()] || OUTCH_FIRST[fwId()] || 1;
function save() { localStorage.setItem(SKEY, JSON.stringify(S)); }

// ---------------------------------------------------------------- firmware storage (its saved presets): IndexedDB
const db = new Promise((res, rej) => {
  const r = indexedDB.open('fm1-player', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function storeLoad(fw) {
  const d = await db, out = {};
  return new Promise((res) => {
    const range = IDBKeyRange.bound(fw + '\u0000', fw + '\u0001');
    const req = d.transaction('files').objectStore('files').openCursor(range);
    req.onsuccess = () => { const c = req.result; if (!c) return res(out); out[c.key.slice(fw.length + 1)] = c.value; c.continue(); };
    req.onerror = () => res(out);
  });
}
async function storePut(fw, name, data) {
  const st = (await db).transaction('files', 'readwrite').objectStore('files');
  if (data) st.put(data, fw + '\u0000' + name); else st.delete(fw + '\u0000' + name);
}

// ---------------------------------------------------------------- audio
let ctx = null, gain = null, node = null, current = null, labels = [];
const library = await (await fetch('fw/index.json')).json();
const params = new URLSearchParams(location.search);
for (const f of library) $('fw').add(new Option(`${f.name} – ${f.author}`, f.id));
$('fw').value = library.some((f) => f.id === params.get('fw')) ? params.get('fw')
  : library.some((f) => f.id === localStorage.getItem('fm1.fw')) ? localStorage.getItem('fm1.fw') : library[0].id;

function status(text, bad) { $('status').textContent = text; $('status').className = bad ? 'err' : 'dim'; }
function log(text) { const l = $('log'); l.textContent = (text + '\n' + l.textContent).slice(0, 4000); }

async function start() {
  if (!self.crossOriginIsolated) { status('This page is not cross-origin isolated yet: reload it once (the helper needs a reload to start).', true); return; }
  const id = $('fw').value, fw = library.find((f) => f.id === id);
  localStorage.setItem('fm1.fw', id);
  const u = new URL(location.href); u.searchParams.set('fw', id); history.replaceState(null, '', u);
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    await ctx.audioWorklet.addModule('worklet.js');
    gain = ctx.createGain();
    gain.gain.value = +$('vol').value;
    gain.connect(ctx.destination);
    startMidi();
  }
  await ctx.resume();
  if (node) { node.disconnect(); node.port.onmessage = null; node = null; }
  status(`Loading ${fw.name} …`);
  const [module, store] = await Promise.all([WebAssembly.compileStreaming(fetch(`fw/${id}/firmware.wasm`)), storeLoad(id)]);
  current = fw; labels = [];
  const n = new AudioWorkletNode(ctx, 'fm1', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { module, store } });
  n.port.onmessage = (e) => fromWorklet(e.data);
  n.connect(gain);
  node = n;
  $('start').textContent = 'Restart';
  $('credit').innerHTML = '';
  $('credit').append(`${fw.name} ${fw.version} by ${fw.author} · ${fw.licence} · `,
    link(fw.source, 'source'), ' · ', link(`fw/${id}/LICENSE`, 'licence'), ' · ', link(`fw/${id}/SOURCE.tar.gz`, 'complete source of this build'));
}
function link(href, text) { const a = document.createElement('a'); a.href = href; a.textContent = text; return a; }

function fromWorklet(d) {
  if (d.t === 'pic') paint(d.pic);
  else if (d.t === 'labels') { labels = d.labels; drawButtons(); }
  else if (d.t === 'ready') { status(`${current.name} is on. ${ctx.sampleRate} Hz, output latency about ${Math.round((ctx.baseLatency + (ctx.outputLatency || 0)) * 1000)} ms.`); post({ t: 'draw', force: true }); }
  else if (d.t === 'store') storePut(current.id, d.name, d.data);
  else if (d.t === 'log') log(d.text);
  else if (d.t === 'crash') status(`The firmware stopped: ${d.error}`, true);
}
function post(m) { if (node) node.port.postMessage(m); }
function send(type, id, down, value = 0, midi = 0) { post({ t: 'ev', type, id, down, value, midi }); }

// the screen: redrawn only while the tab is visible, and the worklet sends a picture only when it changed
const screen = $('screen').getContext('2d'), img = screen.createImageData(320, 320), px = new Uint32Array(img.data.buffer);
function paint(pic) {
  for (let i = 0; i < pic.length; i++) {
    const v = pic[i];
    px[i] = 0xff000000 | ((v << 3) & 0xf8) << 16 | ((v >> 3) & 0xfc) << 8 | ((v >> 8) & 0xf8);
  }
  screen.putImageData(img, 0, 0);
}
setInterval(() => { if (node && !document.hidden) post({ t: 'draw' }); }, 66);
$('vol').oninput = () => { if (gain) gain.gain.value = +$('vol').value; };
$('start').onclick = () => start().catch((e) => status(String(e.message || e), true));
$('fw').onchange = () => { drawSettings(); if (node) $('start').click(); };

// ---------------------------------------------------------------- pressing FM-1 controls
function buttonId(b) {
  if (b.find) {   // the firmware's own layout: the key whose caption is this button's name
    const want = b.find.toUpperCase();
    for (const i of [10, 11, 12, 13, 14, 15, 0, 1, 2, 3, 4, 5]) if ((labels[i] || '').trim().toUpperCase() === want) return i;
  }
  return b.id;
}
const held = new Map();   // target name -> the VIBE button pressed for it (released on the same one)
function pressButton(name, down) {
  const b = BUTTONS.find((x) => x.name === name);
  if (!b) return;
  if (down) { const id = buttonId(b); held.set(name, id); send(EV.BUTTON, id, 1); }
  else { const id = held.has(name) ? held.get(name) : buttonId(b); held.delete(name); send(EV.BUTTON, id, 0); }
  const el = btnEls.get(name); if (el) el.classList.toggle('down', down);
}
function turn(name, steps) {
  if (name === 'VOLUME') { const v = Math.min(1, Math.max(0, +$('vol').value + steps / 127)); $('vol').value = v; $('vol').oninput(); return; }
  const e = ENCODERS.find((x) => x.name === name);
  if (e && steps) send(EV.ENCODER, e.id, 0, steps);
}
const keyHeld = new Map();   // source key -> event sent
function fm1Key(k, vel, srcKey) {
  if (vel > 0) {
    const ev = k >= 0 && k < FM1_KEYS ? FM1_KEY_EVENT[k] : null;
    if (!ev) return;
    keyHeld.set(srcKey, { ev, k });
    send(ev.type, ev.id, 1, vel);
    keyEls[k] && keyEls[k].classList.add('down');
  } else {
    const h = keyHeld.get(srcKey);
    if (!h) return;
    keyHeld.delete(srcKey);
    send(h.ev.type, h.ev.id, 0, 0);
    keyEls[h.k] && keyEls[h.k].classList.remove('down');
  }
}
function vibeKey(j, vel, srcKey) {   // colour mode: VIBE key j as the adapter maps it
  if (vel > 0) { if (j < 0 || j >= VIBE_KEYS) return; keyHeld.set(srcKey, { ev: { type: EV.KEY, id: j }, k: -1 }); send(EV.KEY, j, 1, vel); }
  else { const h = keyHeld.get(srcKey); if (!h) return; keyHeld.delete(srcKey); send(h.ev.type, h.ev.id, 0, 0); }
}

// ---------------------------------------------------------------- MIDI
let learning = null;
const lastCC = new Map();
const srcText = (s) => (s ? `${s.k === 'cc' ? 'CC' : 'Note'} ${s.n}${s.ch < 0 ? '' : ` ch ${s.ch + 1}`}` : '–');
function targetFor(k, ch, n) {
  for (const [t, s] of Object.entries(S.map)) if (s && s.k === k && s.n === n && (s.ch < 0 || s.ch === ch)) return t;
  return null;
}
function onMidi(data) {
  const st = data[0] & 0xf0, ch = data[0] & 0x0f, n = data[1] || 0, v = data[2] || 0;
  if (data[0] >= 0xf0) return;
  const isNote = st === 0x90 || st === 0x80, down = st === 0x90 && v > 0;
  $('monitor').textContent = `Last MIDI message: ${isNote ? (down ? 'Note on' : 'Note off') : st === 0xb0 ? 'CC' : 'status 0x' + st.toString(16)} ${n}${st === 0xb0 || isNote ? ` value ${v}` : ''} · channel ${ch + 1}`;
  if (learning && ((isNote && down) || st === 0xb0)) {
    for (const t of Object.keys(S.map)) if (S.map[t] && S.map[t].k === (isNote ? 'note' : 'cc') && S.map[t].n === n && (S.map[t].ch < 0 || S.map[t].ch === ch)) S.map[t] = null;
    S.map[learning] = { k: isNote ? 'note' : 'cc', ch, n };
    learning = null; save(); drawMap(); return;
  }
  const t = isNote || st === 0xb0 ? targetFor(isNote ? 'note' : 'cc', ch, n) : null;
  if (t) {
    if (BUTTONS.some((b) => b.name === t)) { if (isNote) pressButton(t, down); else pressButton(t, v > 0); return; }
    if (isNote) { if (down) turn(t, 1); return; }
    const key = ch + ':' + n, last = lastCC.get(key);
    lastCC.set(key, v);
    if (t === 'VOLUME') { $('vol').value = v / 127; $('vol').oninput(); return; }
    if (last !== undefined) turn(t, v - last);
    return;
  }
  const keysCh = !S.keysCh || ch === S.keysCh - 1, padsCh = S.padsCh && ch === S.padsCh - 1;
  const mode = midiMode();
  if (mode === 'raw') { if (keysCh || padsCh || !isNote) send(EV.MIDI, 0, 0, 0, data[0] | n << 8 | v << 16); return; }
  if (mode === 'keys' && keysCh && !(isNote && padsCh)) {   // the keys (and their bend, aftertouch, CCs) as MIDI on the chosen channel
    const nn = isNote ? Math.min(127, Math.max(0, n + S.transpose)) : n;
    send(EV.MIDI, 0, 0, 0, (st | (outCh() - 1)) | nn << 8 | v << 16); return;
  }
  if (isNote && S.padsCh && ch === S.padsCh - 1 && n >= S.padsNote && n < S.padsNote + 16) {
    fm1Key(S.padsKey + n - S.padsNote, down ? v / 127 : 0, 'p' + n); return;
  }
  if (isNote && keysCh) {
    const vel = down ? Math.max(0.05, v / 127) : 0;
    if (S.keyMode === 'colour') vibeKey(n - 48 + S.transpose, vel, 'k' + n);
    else fm1Key(n + S.transpose - FM1_LOW, vel, 'k' + n);
  }
}
async function startMidi() {
  const access = await setupMidi({ select: $('midiin'), status: $('midistatus'), onMessage: onMidi });
  if (!access) return;
}

// ---------------------------------------------------------------- on-screen device
const btnEls = new Map();
function drawButtons() {
  const box = $('btns');
  if (!box.childElementCount) {
    for (const b of BUTTONS) {
      const el = document.createElement('button');
      el.onpointerdown = (e) => { el.setPointerCapture(e.pointerId); pressButton(b.name, true); };
      el.onpointerup = el.onpointercancel = () => pressButton(b.name, false);
      btnEls.set(b.name, el); box.append(el);
    }
  }
  for (const b of BUTTONS) {
    const cap = b.soft !== undefined && labels[b.soft] ? `${b.name} ${labels[b.soft]}` : b.name;
    btnEls.get(b.name).textContent = cap;
    btnEls.get(b.name).title = b.note || '';
  }
}
function drawEncoders() {
  for (const e of ENCODERS) {
    const el = document.createElement('div');
    el.className = 'enc';
    el.innerHTML = `<div>${e.name}</div><div class="row"><button>−</button><button>+</button></div>`;
    const [minus, plus] = el.querySelectorAll('button');
    minus.onclick = () => turn(e.name, -1);
    plus.onclick = () => turn(e.name, 1);
    el.onwheel = (ev) => { ev.preventDefault(); turn(e.name, ev.deltaY < 0 ? 1 : -1); };
    let y0 = null;
    el.onpointerdown = (ev) => { if (ev.target.tagName === 'BUTTON') return; y0 = ev.clientY; el.setPointerCapture(ev.pointerId); };
    el.onpointermove = (ev) => { if (y0 === null) return; const d = Math.trunc((y0 - ev.clientY) / 6); if (d) { turn(e.name, d); y0 -= d * 6; } };
    el.onpointerup = el.onpointercancel = () => { y0 = null; };
    $('encs').append(el);
  }
}
const keyEls = [];
function drawKeys() {
  const box = $('keys'), whites = 16, w = 100 / whites;
  let wi = 0;
  for (let k = 0; k < FM1_KEYS; k++) {
    const el = document.createElement('div'), black = isBlack(FM1_LOW + k);
    el.className = 'key ' + (black ? 'b' : 'w');
    if (black) { el.style.left = `calc(${wi * w}% - ${w * 0.3}%)`; el.style.width = `${w * 0.6}%`; }
    else { el.style.left = `${wi * w}%`; el.style.width = `${w}%`; wi++; }
    if (!FM1_KEY_EVENT[k]) { el.style.opacity = 0.3; el.title = 'out of reach through the VIBE interface'; }
    el.onpointerdown = (e) => { el.setPointerCapture(e.pointerId); fm1Key(k, 0.8, 'm' + k); };
    el.onpointerup = el.onpointercancel = () => fm1Key(k, 0, 'm' + k);
    keyEls[k] = el; box.append(el);
  }
}

// ---------------------------------------------------------------- mapping table and settings
function drawMap() {
  const body = $('map');
  body.innerHTML = '';
  for (const t of TARGETS) {
    const tr = document.createElement('tr');
    if (learning === t) tr.className = 'learning';
    const b = BUTTONS.find((x) => x.name === t);
    const cap = b && b.soft !== undefined && labels[b.soft] ? ` (${labels[b.soft]})` : '';
    tr.innerHTML = `<td>${t}${cap}</td><td class="src">${learning === t ? 'press or turn something …' : srcText(S.map[t])}</td><td></td>`;
    const learn = document.createElement('button'), clear = document.createElement('button');
    learn.textContent = learning === t ? 'Cancel' : 'Learn';
    learn.onclick = () => { learning = learning === t ? null : t; drawMap(); };
    clear.textContent = 'Clear';
    clear.onclick = () => { S.map[t] = null; save(); drawMap(); };
    tr.lastChild.append(learn, ' ', clear);
    body.append(tr);
  }
}
function chOptions(sel, withAll) {
  if (withAll) sel.add(new Option('all', 0)); else sel.add(new Option('off', 0));
  for (let c = 1; c <= 16; c++) sel.add(new Option(String(c), c));
}
chOptions($('keysch'), true); chOptions($('padsch'), false);
function drawSettings() {
  $('midimode').value = midiMode(); $('outch').value = outCh(); $('outchwrap').hidden = midiMode() === 'fm1'; $('keysch').value = S.keysCh; $('keymode').value = S.keyMode;
  $('transpose').value = S.transpose; $('padsch').value = S.padsCh; $('padsnote').value = S.padsNote; $('padskey').value = S.padsKey;
}
$('midimode').onchange = () => { S.modeByFw[fwId()] = $('midimode').value; save(); drawSettings(); };
$('outch').onchange = () => { S.outChByFw[fwId()] = +$('outch').value; save(); };
for (let c = 1; c <= 16; c++) $('outch').add(new Option(String(c), c));
for (const [id, key, num] of [['keysch', 'keysCh', 1], ['keymode', 'keyMode'], ['transpose', 'transpose', 1],
  ['padsch', 'padsCh', 1], ['padsnote', 'padsNote', 1], ['padskey', 'padsKey', 1]]) {
  $(id).onchange = () => { S[key] = num ? +$(id).value || 0 : $(id).value; save(); };
}
$('export').onclick = () => {
  const a = link(URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' })), '');
  a.download = 'fm1-mapping.json'; a.click();
};
$('import').onclick = () => $('importfile').click();
$('importfile').onchange = async () => {
  try { const s = JSON.parse(await $('importfile').files[0].text()); if (!s.map) throw new Error('no "map" in it'); S = { ...DEFAULT, ...s }; save(); drawSettings(); drawMap(); }
  catch (e) { status('Not a mapping file: ' + e.message, true); }
};
$('reset').onclick = () => { S = structuredClone(DEFAULT); save(); drawSettings(); drawMap(); };

drawButtons(); drawEncoders(); drawKeys(); drawSettings(); drawMap();
window.fm1 = { onMidi, settings: () => S }; // (for testing from the console)
if (!self.crossOriginIsolated) {
  status('Preparing the page (one reload) …');
  // the helper reloads once at once; on a slow first visit its service worker is not active yet by then: reload again
  // when it is (at most twice)
  if ('serviceWorker' in navigator) navigator.serviceWorker.ready.then(() => {
    const n = +sessionStorage.getItem('fm1.reloads') || 0;
    if (n < 2) { sessionStorage.setItem('fm1.reloads', n + 1); location.reload(); }
    else status('This page could not be made cross-origin isolated (needed for the firmwares). Try reloading it.', true);
  });
} else sessionStorage.removeItem('fm1.reloads');
