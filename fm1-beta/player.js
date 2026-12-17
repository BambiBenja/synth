// FM-1 player: page side. Loads a converted FM-1 firmware into worklet.js, shows its screen, and turns MIDI from a
// controller into presses of the FM-1's own keys, buttons and encoders (or hands it to the firmware as MIDI).
import { setupMidi } from '../shared/midi.js?v=beta-06fef19';
import { renderMarkdown } from './help.js?v=beta-06fef19';
import { Encoder as TetherEncoder } from './tether.js?v=beta-06fef19';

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
// in the order of the panel: left knobs and OCT, the four knobs, the two button rows, then the VIBE-only keys
const TARGETS = ['VOLUME', 'SELECT', 'PRESETS', 'ALGORITHM', 'OCT −', 'OCT +', 'KNOB 1', 'KNOB 2', 'KNOB 3', 'KNOB 4',
  'FX', 'SEL', 'ENV', 'LFO', 'EDIT', 'GLO', 'HOME', 'SAVE', 'ARP', 'SEQ', 'PLAY', 'REC', 'STOP', 'F4', 'F5', 'F6'];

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
  modeByFw: {}, outChByFw: {}, keysCh: 1, keyMode: 'pitch', transpose: 0, padsCh: 10, padsNote: 36, padsKey: 0, knobSpeed: 1,
  map: {
    'KNOB 1': { k: 'cc', ch: -1, n: 20 }, 'KNOB 2': { k: 'cc', ch: -1, n: 21 }, 'KNOB 3': { k: 'cc', ch: -1, n: 22 },
    'KNOB 4': { k: 'cc', ch: -1, n: 23 }, SELECT: { k: 'cc', ch: -1, n: 24 }, ALGORITHM: { k: 'cc', ch: -1, n: 25 },
    PRESETS: { k: 'cc', ch: -1, n: 26 }, VOLUME: { k: 'cc', ch: -1, n: 27 },
    'OCT −': { k: 'cc', ch: -1, n: 48 }, 'OCT +': { k: 'cc', ch: -1, n: 49 },
    FX: { k: 'cc', ch: -1, n: 50 }, SEL: { k: 'cc', ch: -1, n: 51 }, ENV: { k: 'cc', ch: -1, n: 52 },
    LFO: { k: 'cc', ch: -1, n: 53 }, EDIT: { k: 'cc', ch: -1, n: 54 }, GLO: { k: 'cc', ch: -1, n: 55 },
    STOP: { k: 'cc', ch: -1, n: 64 }, F4: { k: 'cc', ch: -1, n: 65 },
    HOME: { k: 'cc', ch: -1, n: 66 }, SAVE: { k: 'cc', ch: -1, n: 67 }, ARP: { k: 'cc', ch: -1, n: 68 },
    SEQ: { k: 'cc', ch: -1, n: 69 }, PLAY: { k: 'cc', ch: -1, n: 70 }, REC: { k: 'cc', ch: -1, n: 71 },
    F5: { k: 'cc', ch: -1, n: 80 }, F6: { k: 'cc', ch: -1, n: 81 },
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
// the firmwares live in their own repository's Pages site (BambiBenja/fm1-firmwares, published by fm1/deploy-firmwares.sh),
// so that deploying this site stays quick; ?fw-base=<url> points elsewhere (e.g. fw/ for a local build with FM1_LOCAL=1)
const FW = new URLSearchParams(location.search).get('fw-base') || 'https://bambibenja.github.io/fm1-firmwares/fw/';
const library = await (await fetch(FW + 'index.json')).json();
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
    await ctx.audioWorklet.addModule('worklet.js?v=beta-06fef19');
    gain = ctx.createGain();
    gain.gain.value = +$('vol').value;
    gain.connect(ctx.destination);
    startMidi();
  }
  await ctx.resume();
  if (node) { node.disconnect(); node.port.onmessage = null; node = null; }
  status(`Loading ${fw.name} …`);
  const [module, store] = await Promise.all([WebAssembly.compileStreaming(fetch(`${FW}${id}/firmware.wasm`)), storeLoad(id)]);
  current = fw; labels = [];
  keyEls.forEach((el, k) => el.classList.toggle('off', !dinghy() && !FM1_KEY_EVENT[k]));
  const n = new AudioWorkletNode(ctx, 'fm1', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { module, store } });
  n.port.onmessage = (e) => fromWorklet(e.data);
  n.connect(gain);
  node = n;
  $('start').textContent = 'Restart';
  wake();
  $('credit').innerHTML = '';
  $('credit').append(`${fw.name} ${fw.version} by ${fw.author} · ${fw.licence} · `,
    link(fw.source, 'source'), ' · ', link(`${FW}${id}/LICENSE`, 'licence'), ' · ', link(`${FW}${id}/SOURCE.tar.gz`, 'complete source of this build'));
}
function link(href, text) { const a = document.createElement('a'); a.href = href; a.textContent = text; return a; }

function fromWorklet(d) {
  if (d.t === 'pic') paint(d.pic, d.side || 320);
  else if (d.t === 'labels') { labels = d.labels; drawButtons(); }
  else if (d.t === 'ready') { autoDraw(); status(`${current.name} is on. ${ctx.sampleRate} Hz, output latency about ${Math.round((ctx.baseLatency + (ctx.outputLatency || 0)) * 1000)} ms.`); post({ t: 'draw', force: true }); }
  else if (d.t === 'store') storePut(current.id, d.name, d.data);
  else if (d.t === 'log') log(d.text);
  else if (d.t === 'crash') status(`The firmware stopped: ${d.error}`, true);
}
function post(m) { if (node) node.port.postMessage(m); }
function send(type, id, down, value = 0, midi = 0) { post({ t: 'ev', type, id, down, value, midi }); }

// the screen: the firmware's own 240 x 240 (or, from a firmware without it, the 320 x 320 the converter scaled up),
// scaled once here: blown up by whole pixels to at least the canvas's size on the display, which the browser then
// shrinks smoothly, so the pixels stay crisp and even at any size. The worklet sends a picture only when it changed;
// it is asked for one while the tab is visible, and draws by itself while a real FM-1 shows the screen from a hidden tab.
const screenEl = $('screen'), screen = screenEl.getContext('2d');
const src = document.createElement('canvas'), srcCtx = src.getContext('2d');
let srcImg = null, srcPx = null;
function paint(pic, side) {
  if (!srcImg || src.width !== side) {
    src.width = src.height = side;
    srcImg = srcCtx.createImageData(side, side); srcPx = new Uint32Array(srcImg.data.buffer);
  }
  for (let i = 0; i < pic.length; i++) {
    const v = pic[i];
    srcPx[i] = 0xff000000 | ((v << 3) & 0xf8) << 16 | ((v >> 3) & 0xfc) << 8 | ((v >> 8) & 0xf8);
  }
  srcCtx.putImageData(srcImg, 0, 0);
  blit();
  tetherFrame(side === 240 ? pic : null);
}
function blit() {
  if (!srcImg) return;
  const side = src.width, size = Math.max(1, Math.ceil((screenEl.clientWidth * devicePixelRatio) / side)) * side;
  if (screenEl.width !== size) screenEl.width = screenEl.height = size;
  screen.imageSmoothingEnabled = false;
  screen.drawImage(src, 0, 0, size, size);
}
new ResizeObserver(blit).observe(screenEl);
setInterval(() => { if (node && !document.hidden) post({ t: 'draw' }); }, 66);
function autoDraw() { post({ t: 'auto', on: !!(document.hidden && tetherIn && tetherScreen) }); }
document.addEventListener('visibilitychange', autoDraw);
$('vol').oninput = () => { if (gain) gain.gain.value = +$('vol').value; showVolume(); };
$('start').onclick = () => start().catch((e) => status(String(e.message || e), true));
$('fw').onchange = () => { $('pickname').textContent = library.find((f) => f.id === fwId()).name; drawSettings(); loadHelp(); if (node) $('start').click(); };

// ---------------------------------------------------------------- firmware picker: search, kinds, sorting
const KINDS = ['all', ...[...new Set(library.map((f) => f.kind || 'other'))].sort()];
let kind = 'all', shown = [], sel = 0;
const norm = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function pickerList() {
  const words = norm($('q').value).split(/\s+/).filter(Boolean);
  shown = library.filter((f) => (kind === 'all' || f.kind === kind)
    && words.every((w) => norm(`${f.name} ${f.author} ${f.description} ${f.kind}`).includes(w)));
  const by = $('sort').value;
  shown.sort(by === 'az' ? (a, b) => a.name.localeCompare(b.name) : by === 'new' ? (a, b) => (b.added || '').localeCompare(a.added || '')
    : (a, b) => (b.installs || 0) - (a.installs || 0));
  if (words.length) {   // a name match first
    const q = words.join(' ');
    shown.sort((a, b) => (norm(b.name).startsWith(q) - norm(a.name).startsWith(q)) || (norm(b.name).includes(q) - norm(a.name).includes(q)));
  }
  sel = Math.min(sel, Math.max(0, shown.length - 1));
  $('pcount').textContent = `${shown.length} of ${library.length} firmwares · Enter starts the highlighted one`;
  const list = $('plist'); list.innerHTML = '';
  shown.forEach((f, i) => {
    const t = document.createElement('button');
    t.className = 'tile' + (i === sel ? ' sel' : '') + (f.id === fwId() ? ' cur' : '');
    t.innerHTML = '<b></b><span class="by"></span><div class="d"></div>';
    t.children[0].textContent = f.name;
    t.children[1].textContent = `${f.author} · ${f.kind}${f.installs ? ` · ${f.installs} installs` : ''}`;
    t.children[2].textContent = f.description || '';
    t.onclick = () => choose(f.id);
    list.append(t);
  });
}
function drawKinds() {
  const box = $('kinds'); box.innerHTML = '';
  for (const k of KINDS) {
    const b = document.createElement('button');
    b.textContent = k; b.className = k === kind ? 'on' : '';
    b.onclick = () => { kind = k; sel = 0; drawKinds(); pickerList(); };
    box.append(b);
  }
}
function openPicker() { $('picker').showModal(); $('q').select(); drawKinds(); pickerList(); }
function choose(id) {
  $('picker').close();
  $('fw').value = id; localStorage.setItem('fm1.fw', id);
  $('fw').onchange();
  if (!node) $('start').click();
}
$('pick').onclick = openPicker;
$('pclose').onclick = () => $('picker').close();
$('q').oninput = () => { sel = 0; pickerList(); };
$('sort').onchange = pickerList;
$('q').onkeydown = (e) => {
  const cols = Math.max(1, Math.round($('plist').clientWidth / 240));
  const mv = { ArrowDown: cols, ArrowUp: -cols, ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (mv && (e.key.startsWith('ArrowU') || e.key.startsWith('ArrowD') || !$('q').value)) {
    e.preventDefault(); sel = Math.max(0, Math.min(shown.length - 1, sel + mv)); pickerList();
    $('plist').children[sel]?.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter' && shown[sel]) choose(shown[sel].id);
};
$('picker').onclick = (e) => { if (e.target === $('picker')) $('picker').close(); };   // a click on the backdrop
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && !$('picker').open && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); openPicker(); }
});
$('pickname').textContent = library.find((f) => f.id === fwId()).name;
async function loadHelp() {   // the firmware's own README, from its source
  const f = library.find((x) => x.id === fwId());
  const r = await fetch(`${FW}${f.id}/help.md`).catch(() => null);
  const base = f.source && f.commit ? `${f.source.replace(/\/$/, '')}/blob/${f.commit}/` : '';
  $('help').innerHTML = r && r.ok ? renderMarkdown(await r.text(), base) : '<p class="dim">No README came with this firmware.</p>';
}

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
  if (e && steps) { send(EV.ENCODER, e.id, 0, steps); spin(name, steps); }
}
const keyHeld = new Map();   // source key -> event sent
// Dinghy-family firmwares (the converter's fm1_dinghy.c) take the VIBE keys as MIDI notes (key j = note 48 + j), not as
// FM-1 keys by colour: there, FM-1 key k is sent as MIDI note 53 + k, over the whole MIDI range
const dinghy = () => (current || library.find((f) => f.id === fwId()) || {}).family === 'dinghy';
function fm1Key(k, vel, srcKey) {
  if (vel > 0) {
    const n = FM1_LOW + k;
    const ev = dinghy() ? (n >= 0 && n < 128 ? { type: EV.MIDI, id: 0, midi: (on) => (on ? 0x90 : 0x80) | n << 8 | (on ? Math.max(1, Math.round(vel * 127)) : 0) << 16 } : null)
      : k >= 0 && k < FM1_KEYS ? FM1_KEY_EVENT[k] : null;
    if (!ev) return;
    keyHeld.set(srcKey, { ev, k });
    if (ev.midi) send(EV.MIDI, 0, 0, 0, ev.midi(true)); else send(ev.type, ev.id, 1, vel);
    keyEls[k] && keyEls[k].classList.add('down');
  } else {
    const h = keyHeld.get(srcKey);
    if (!h) return;
    keyHeld.delete(srcKey);
    if (h.ev.midi) send(EV.MIDI, 0, 0, 0, h.ev.midi(false)); else send(h.ev.type, h.ev.id, 0, 0);
    keyEls[h.k] && keyEls[h.k].classList.remove('down');
  }
}
function vibeKey(j, vel, srcKey) {   // colour mode: VIBE key j as the adapter maps it
  if (vel > 0) { if (j < 0 || j >= VIBE_KEYS) return; keyHeld.set(srcKey, { ev: { type: EV.KEY, id: j }, k: -1 }); send(EV.KEY, j, 1, vel); }
  else { const h = keyHeld.get(srcKey); if (!h) return; keyHeld.delete(srcKey); send(h.ev.type, h.ev.id, 0, 0); }
}

// ---------------------------------------------------------------- MIDI
let learning = null;
const lastCC = new Map(), knobAcc = new Map();
const srcText = (s) => (s ? `${s.k === 'cc' ? 'CC' : 'Note'} ${s.n}${s.ch < 0 ? '' : ` ch ${s.ch + 1}`}` : '–');
function targetFor(k, ch, n) {
  for (const [t, s] of Object.entries(S.map)) if (s && s.k === k && s.n === n && (s.ch < 0 || s.ch === ch)) return t;
  return null;
}
function onMidi(data, port) {
  const st = data[0] & 0xf0, ch = data[0] & 0x0f, n = data[1] || 0, v = data[2] || 0;
  if (data[0] === 0xf0) { tetherSysex(data, port); return; }
  if (data[0] >= 0xf0) return;
  const isNote = st === 0x90 || st === 0x80, down = st === 0x90 && v > 0;
  const tether = ctrl === 'tether' && tetherIn && port && port.id === tetherIn.id;
  if (tether) { $('monitor').textContent = `Last MIDI message (Tether): ${Array.from(data, (b) => b.toString(16).padStart(2, '0')).join(' ')}`; tetherMidi(data, st, ch, n, v, isNote, down); return; }
  const link = ctrl === 'link' || (ctrl === 'auto' && isLinkPort(port));
  if (link && port) seeLink(port);
  $('monitor').textContent = `Last MIDI message${link ? ' (VIBE FM Link)' : ''}: ${isNote ? (down ? 'Note on' : 'Note off') : st === 0xb0 ? 'CC' : 'status 0x' + st.toString(16)} ${n}${st === 0xb0 || isNote ? ` value ${v}` : ''} · channel ${ch + 1}`;
  if (link) { linkMidi(data, st, ch, n, v, isNote, down); return; }   // never learned into, nor read with, your own mapping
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
    if (last !== undefined) {   // the knob speed: fractions add up until they make a whole detent
      const acc = (knobAcc.get(t) || 0) + (v - last) * (S.knobSpeed || 1), whole = Math.trunc(acc);
      knobAcc.set(t, acc - whole);
      turn(t, whole);
    }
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
    else if (S.keyMode === 'shift') fm1Key(n - 48 + S.transpose, vel, 'k' + n);   // C3 = the FM-1's first key (F), every semitone one key up
    else fm1Key(n + S.transpose - FM1_LOW, vel, 'k' + n);
  }
}
let midiAccess = null, midiSysex = false;
async function startMidi() {
  const sysex = ctrl === 'tether';
  const access = await setupMidi({ select: $('midiin'), status: $('midistatus'), onMessage: onMidi, sysex });
  if (!access) { if (sysex) { tetherNote = 'Tether needs MIDI with SysEx; the browser did not allow it.'; drawCtrl(); } return; }
  midiAccess = access; midiSysex = sysex;
  const look = () => {
    for (const i of access.inputs.values()) if (isLinkPort(i) && i.state !== 'disconnected') seeLink(i);
    if (tetherIn && tetherIn.state === 'disconnected') tetherLost();
    if (ctrl === 'tether' && !tetherIn) tetherHello();
  };
  access.addEventListener('statechange', look); look();
}

// ---------------------------------------------------------------- VIBE FM Link (zvenson's FM-1 firmware that makes
// a real FM-1 a MIDI controller): a fixed layout, kept apart from your own mapping, which it never reads or changes.
// Channel 1: keys as notes (key 0 = F3 at OCT 0), encoders relative (two's complement), MASTER CC 7, buttons CC 40 + id
// (127 down / 0 up). SAVE held is its SHIFT (CC 49, still SAVE here, so SAVE + PLAY / OCT arrive as SAVE held + 54 / 56 /
// 57). GLO is not sent while held: GLO + EDIT ENV LFO ARP FX SEQ come as CC 60-65, GLO tapped alone as CC 47 127 + 0.
const LINK_URL = 'https://github.com/zvenson/vibe-link';
const CKEY = 'fm1.controller';
// ?controller=auto|mine|link|tether chooses it (and keeps it), e.g. from a QR code; your mapping stays as it is
{ const c = new URLSearchParams(location.search).get('controller'); if (['auto', 'mine', 'link', 'tether'].includes(c)) localStorage.setItem(CKEY, c); }
let ctrl = ['auto', 'mine', 'link', 'tether'].includes(localStorage.getItem(CKEY)) ? localStorage.getItem(CKEY) : 'auto';
const isLinkPort = (p) => !!p && /vibe\s*fm\s*link/i.test(p.name || '');
let linkSeen = '';
function seeLink(port) { if (linkSeen !== port.name) { linkSeen = port.name; drawCtrl(); unitFound(); } }
const LINK_ENC = { 20: 'KNOB 1', 21: 'KNOB 2', 22: 'KNOB 3', 23: 'KNOB 4', 24: 'SELECT', 25: 'ALGORITHM', 26: 'PRESETS' };
const LINK_BTN = { 42: 'FX', 43: 'SEL', 44: 'ENV', 45: 'LFO', 46: 'EDIT', 48: 'HOME', 49: 'SAVE', 50: 'ARP', 51: 'SEQ',
  52: 'PLAY', 53: 'REC', 54: 'PLAY', 56: 'OCT −', 57: 'OCT +' };
const LINK_GLO = { 60: 'EDIT', 61: 'ENV', 62: 'LFO', 63: 'ARP', 64: 'FX', 65: 'SEQ' };
// presses that the link folds into one message are pressed one after the other, a little apart, so that the firmware
// sees GLO held before the button (and a tap as a press and a release)
let qT = 0;
function later(fn, gap) { const now = performance.now(), t = Math.max(now, qT + gap); qT = t; setTimeout(fn, t - now); }
function linkMidi(data, st, ch, n, v, isNote, down) {
  if (ch !== 0) return;
  if (st === 0xb0) {
    if (LINK_ENC[n]) { later(() => turn(LINK_ENC[n], v < 64 ? v : v - 128), 0); return; }
    if (n === 7) { $('vol').value = v / 127; $('vol').oninput(); return; }
    if (LINK_BTN[n]) { const b = LINK_BTN[n]; later(() => pressButton(b, v > 0), 0); return; }
    if (LINK_GLO[n]) {
      const b = LINK_GLO[n];
      if (v > 0) { later(() => pressButton('GLO', true), 0); later(() => pressButton(b, true), 25); }
      else { later(() => pressButton(b, false), 0); later(() => pressButton('GLO', false), 25); }
      return;
    }
    if (n === 47) { later(() => pressButton('GLO', v > 0), v > 0 ? 0 : 40); return; }
  }
  unitKeys(data, st, n, v, isNote, down, 'L');
}
// the keys of a real FM-1 (VIBE FM Link, Tether): at their own pitch (key 0 = F3 = note 53), without the transpose and
// key mapping of your other controller
function unitKeys(data, st, n, v, isNote, down, tag) {
  if (!isNote && st !== 0xa0 && st !== 0xd0 && st !== 0xe0) return;
  const mode = midiMode();
  if (mode === 'raw') { send(EV.MIDI, 0, 0, 0, data[0] | n << 8 | v << 16); return; }
  if (mode === 'keys') { send(EV.MIDI, 0, 0, 0, (st | (outCh() - 1)) | n << 8 | v << 16); return; }
  if (isNote) fm1Key(n - FM1_LOW, down ? Math.max(0.05, v / 127) : 0, tag + n);
}

// ---------------------------------------------------------------- Tether (utopick's FM-1 firmware, made for FM1.Pocket;
// protocol: github.com/utopick/fm1-pocket, pocket/firmware/PROTOCOL.md). The page sends HELLO to every output and takes
// the input that answers as the unit (the port name plays no part). While the page sends it something (a PING a second)
// the unit is a plain panel: keys = notes 53 + key on channel 1 whatever OCT does; the 14 buttons, OCT included, each
// press and release as notes 0..13 on channel 16 (so every combination comes through); encoders relative CC 20..26 on
// channel 16 (64 + detents); MASTER CC 27, absolute. Three seconds without a message: it is a plain MIDI controller.
const TETHER_URL = 'https://github.com/utopick/fm1-pocket';
const TETHER_BTN = ['OCT −', 'OCT +', 'FX', 'SEL', 'ENV', 'LFO', 'EDIT', 'GLO', 'HOME', 'SAVE', 'ARP', 'SEQ', 'PLAY', 'REC'];
const TETHER_ENC = ['SELECT', 'ALGORITHM', 'KNOB 1', 'KNOB 2', 'KNOB 3', 'KNOB 4', 'PRESETS'];
const tetherMsg = (cmd, data = []) => [0xf0, 0x7d, 0x46, 0x50, 0x54, 0x01, cmd, ...data, (1 + cmd + data.reduce((a, b) => a + b, 0)) & 0x7f, 0xf7];
let tetherIn = null, tetherOuts = [], tetherNote = '', tetherTimer = null;
// the screen on the unit (PROTOCOL.md section 4): one frame in flight; the next waits for its ACK (or NEED KEY, after
// which a keyframe goes); no answer in 500 ms: a keyframe. Frames drawn meanwhile are skipped: the next one sent is the
// difference from the last one sent. Off: the unit shows its own screen again (a HELLO makes it wait for a keyframe).
const TSKEY = 'fm1.tetherScreen';
let tetherScreen = localStorage.getItem(TSKEY) !== '0';
const tscr = { enc: new TetherEncoder(), pic: null, has: null, inflight: false, timer: 0 };
function tetherFrame(pic) {
  const was = tscr.has;
  tscr.pic = pic; tscr.has = !!pic;
  if (was !== tscr.has && ctrl === 'tether') drawCtrl();   // (a firmware without a 240 x 240 picture: said there)
  tetherFlush();
}
function tetherFlush() {
  if (!tetherIn || !tetherScreen || tscr.inflight || !tscr.pic) return;
  const msgs = tscr.enc.encode(tscr.pic);
  if (!msgs.length) return;
  tscr.inflight = true;
  for (const m of msgs) tetherSend(m, tetherOuts);
  tscr.timer = setTimeout(() => { tscr.inflight = false; tscr.enc.needKey(); tetherFlush(); }, 500);
}
function tetherReset() { clearTimeout(tscr.timer); tscr.inflight = false; tscr.enc.needKey(); }
function tetherSend(m, outs) { for (const o of outs) try { o.send(m); } catch (e) { /* no SysEx allowed, or gone */ } }
function tetherHello() {
  if (!midiAccess || !midiSysex) return;
  tetherSend(tetherMsg(0x01), [...midiAccess.outputs.values()]);
}
function tetherSysex(d, port) {
  if (ctrl !== 'tether' || !port || d.length < 9 || d[1] !== 0x7d || d[2] !== 0x46 || d[3] !== 0x50 || d[4] !== 0x54) return;
  if (d[6] === 0x42 || d[6] === 0x43) {   // ACK / NEED KEY: the next frame may go
    if (!tetherIn || port.id !== tetherIn.id) return;
    clearTimeout(tscr.timer); tscr.inflight = false;
    if (d[6] === 0x43) tscr.enc.needKey();
    tetherFlush();
    return;
  }
  if (d[6] !== 0x41) return;
  const a = Array.from(d.slice(7, -2)), name = String.fromCharCode(...a.slice(a[0] >= 2 ? 6 : 5)).trim();
  tetherIn = port;
  // its output: the one by the same name (else every output, which ignores a SysEx that is not its own)
  const outs = [...midiAccess.outputs.values()];
  tetherOuts = outs.filter((o) => o.name === port.name);
  if (!tetherOuts.length) tetherOuts = outs;
  tetherSend(tetherMsg(0x04), tetherOuts);
  clearInterval(tetherTimer);
  tetherTimer = setInterval(() => tetherSend(tetherMsg(0x04), tetherOuts), 1000);
  tetherNote = `Linked: ${name || 'Tether'} on ${port.name}.`;
  tetherReset();   // (after a HELLO the unit waits for a keyframe)
  drawCtrl(); unitFound(); autoDraw();
  if (tscr.pic) tetherFlush(); else post({ t: 'draw', force: true });
}
function tetherLost() {
  clearInterval(tetherTimer); tetherTimer = null; tetherIn = null; tetherOuts = [];
  tetherReset(); autoDraw();
  tetherNote = ctrl === 'tether' ? 'The FM-1 went away; plug it in again and it links by itself.' : '';
  drawCtrl();
}
function tetherMidi(data, st, ch, n, v, isNote, down) {
  if (ch === 15 && isNote) { if (TETHER_BTN[n]) { const b = TETHER_BTN[n]; later(() => pressButton(b, down), 0); } return; }
  if (ch === 15 && st === 0xb0) {
    if (n >= 20 && n <= 26) { const e = TETHER_ENC[n - 20]; later(() => turn(e, v - 64), 0); }
    else if (n === 27) { $('vol').value = v / 127; $('vol').oninput(); }
    return;
  }
  if (ch === 0 && st === 0xb0 && n === 7) { $('vol').value = v / 127; $('vol').oninput(); return; }   // (standalone)
  if (ch === 0) unitKeys(data, st, n, v, isNote, down, 'T');
}
function drawCtrl() {
  $('ctrl').value = ctrl;
  $('tscrwrap').hidden = true;
  $('mine').hidden = ctrl === 'link';
  const info = $('linkinfo');
  info.hidden = ctrl === 'mine';
  if (ctrl === 'tether') {
    const esc = (t) => t.replace(/[<&>]/g, '');
    info.innerHTML = `An FM-1 running the <a href="${TETHER_URL}" target="_blank" rel="noopener">Tether</a> firmware (by utopick, made for FM1.Pocket; install it from <a href="https://thefirmwarehub.com" target="_blank" rel="noopener">the FM-1 Firmware Hub</a>) is found by asking every MIDI port (the browser asks you to allow SysEx for that), then kept linked with a message a second. Every key, knob and button of it is the FM-1's own, OCT and every GLO / SAVE combination included; other inputs keep your mapping. Its screen shows this one (the firmware's own 240 × 240 picture, only what changed), unless you switch that off below.`
      + (tetherNote ? ` <b class="${tetherIn ? 'ok' : 'err'}">${esc(tetherNote)}</b>` : midiAccess ? ' <b>Looking for it …</b>' : ' Switch on to look for it.')
      + (tetherScreen && tscr.has === false ? ' <b class="err">This firmware has no 240 × 240 picture to show on the FM-1.</b>' : '');
    $('tscrwrap').hidden = false; $('tscreen').checked = tetherScreen;
    return;
  }
  const fw = `<a href="${LINK_URL}" target="_blank" rel="noopener">VIBE FM Link</a>`;
  info.innerHTML = (ctrl === 'link'
    ? `Every input is read as an FM-1 running the ${fw} firmware (by zvenson; install it from <a href="https://thefirmwarehub.com" target="_blank" rel="noopener">the FM-1 Firmware Hub</a>). Your own mapping is kept as it is for when you switch back.`
    : `An FM-1 running the ${fw} firmware (by zvenson; install it from <a href="https://thefirmwarehub.com" target="_blank" rel="noopener">the FM-1 Firmware Hub</a>) is recognised by its port name and read with its own layout; every other input keeps your mapping.`)
    + (linkSeen ? ` <b class="ok">Found: ${linkSeen.replace(/[<&>]/g, '')}.</b>` : '')
    + ` <br>Its keys, knobs, MASTER and buttons are the FM-1's own; SAVE + PLAY / OCT and GLO + EDIT … SEQ arrive as those combinations. Keep its OCT at 0 when notes go to the FM-1's keys. GLO with SEL, HOME, SAVE, PLAY or REC can't come through (the firmware doesn't send GLO while it is held).`;
}
$('tscreen').onchange = () => {
  tetherScreen = $('tscreen').checked; localStorage.setItem(TSKEY, tetherScreen ? '1' : '0');
  if (tetherIn) {
    if (tetherScreen) { tetherReset(); tetherFlush(); }
    else { tetherReset(); tetherSend(tetherMsg(0x01), tetherOuts); }   // its own screen again, until a keyframe
  }
  autoDraw(); drawCtrl();
};
$('ctrl').onchange = () => {
  ctrl = $('ctrl').value; localStorage.setItem(CKEY, ctrl); learning = null;
  if (ctrl !== 'tether' && tetherIn) tetherLost();   // (the unit is a plain controller again 3 s later)
  tetherNote = '';
  if (ctrl === 'tether' && ctx) { if (midiSysex) tetherHello(); else startMidi(); }
  drawCtrl(); drawMap();
};

// ---------------------------------------------------------------- the screen view: with a real FM-1 as the panel (on a
// phone above all) only the screen, big; the on-screen panel and the settings one tap away
const VKEY = 'fm1.view';
function setView(screenOnly, keep) {
  document.body.classList.toggle('screenview', screenOnly);
  $('view').textContent = screenOnly ? 'Show the panel' : 'Screen only';
  if (keep) localStorage.setItem(VKEY, screenOnly ? 'screen' : 'full');
  wake();
}
$('view').onclick = () => setView(!document.body.classList.contains('screenview'), true);
// a real FM-1 linked on a small screen: the screen view, unless you chose a view yourself
function unitFound() { if (!localStorage.getItem(VKEY) && matchMedia('(max-width: 760px)').matches) setView(true, false); }
let wakeLock = null;   // the phone's display stays on while the screen view plays
async function wake() {
  const want = document.body.classList.contains('screenview') && node && !document.hidden;
  if (want && !wakeLock && navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen').catch(() => null);
  if (!want && wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  if (wakeLock) wakeLock.onrelease = () => { wakeLock = null; };
}
document.addEventListener('visibilitychange', wake);
{ const v = new URLSearchParams(location.search).get('view'); if (v === 'screen' || v === 'full') localStorage.setItem(VKEY, v); }   // ?view=screen|full
setView(localStorage.getItem(VKEY) === 'screen', false);

// ---------------------------------------------------------------- on-screen device, laid out like the FM-1
// (positions in a 1000 x 640 box, after the FM-1 drawing in Charles Vestal's MONK-1 emulator)
const panel = $('fm1');
function place(el, x, y, w, h) {
  el.style.left = x / 10 + '%'; el.style.top = y / 6.4 + '%';
  if (w !== undefined) { el.style.width = w / 10 + '%'; el.style.height = h / 6.4 + '%'; }
  panel.append(el); return el;
}
function box(cls, x, y, w, h) { const d = document.createElement('div'); d.className = cls; return place(d, x, y, w, h); }
function caption(text, x, y) { const d = box('cap', x, y); d.textContent = text; return d; }
const btnEls = new Map(), knobEls = new Map(), knobTurn = new Map();
function buttonEl(name, x, y, w, h, parent) {
  const el = document.createElement('button');
  el.className = parent ? '' : 'fbtn';
  el.onpointerdown = (e) => { el.setPointerCapture(e.pointerId); pressButton(name, true); };
  el.onpointerup = el.onpointercancel = () => pressButton(name, false);
  btnEls.set(name, el);
  if (parent) parent.append(el, ' '); else place(el, x, y, w, h);
  return el;
}
function knobEl(name, x, y, r, onTurn) {
  const el = box('knob', x - r, y - r, 2 * r, 2 * r);
  el.append(document.createElement('i'));
  caption(name === 'MASTER' ? 'MASTER' : name, x, y + r + 12);
  const step = (d) => { if (!d) return; onTurn(d); };
  el.onwheel = (ev) => { ev.preventDefault(); step(ev.deltaY < 0 ? 1 : -1); };
  let y0 = null;
  el.onpointerdown = (ev) => { y0 = ev.clientY; el.setPointerCapture(ev.pointerId); el.classList.add('down'); };
  el.onpointermove = (ev) => { if (y0 === null) return; const d = Math.trunc((y0 - ev.clientY) / 6); if (d) { step(d); y0 -= d * 6; } };
  el.onpointerup = el.onpointercancel = () => { y0 = null; el.classList.remove('down'); };
  knobEls.set(name, el); knobTurn.set(name, 0);
  return el;
}
function spin(name, steps) {   // the knob's pointer follows its turns (the FM-1's encoders are endless)
  const el = knobEls.get(name); if (!el) return;
  const a = knobTurn.get(name) + steps * 12; knobTurn.set(name, a);
  el.firstChild.style.transform = `rotate(${a}deg)`;
}
function showVolume() { const el = knobEls.get('MASTER'); if (el) el.firstChild.style.transform = `rotate(${-135 + 270 * +$('vol').value}deg)`; }
function drawButtons() {
  if (!btnEls.size) {
    knobEl('MASTER', 105, 100, 24, (d) => { $('vol').value = Math.min(1, Math.max(0, +$('vol').value + d / 50)); $('vol').oninput(); });
    knobEl('SELECT', 215, 100, 24, (d) => turn('SELECT', d));
    knobEl('PRESETS', 105, 205, 24, (d) => turn('PRESETS', d));
    knobEl('ALGORITHM', 215, 205, 24, (d) => turn('ALGORITHM', d));
    for (let i = 0; i < 4; i++) knobEl(`KNOB ${i + 1}`, 610 + i * 104, 100, 22, (d) => turn(`KNOB ${i + 1}`, d));
    box('tray', 58, 258, 210, 58);
    buttonEl('OCT −', 72, 268, 82, 38); buttonEl('OCT +', 170, 268, 82, 38);
    place($('screen'), 300, 44, 236, 236);
    box('tray', 568, 160, 400, 140);
    const ROW1 = ['FX', 'SEL', 'ENV', 'LFO', 'EDIT', 'GLO'], ROW2 = ['HOME', 'SAVE', 'ARP', 'SEQ', 'PLAY', 'REC'];
    for (let i = 0; i < 6; i++) { buttonEl(ROW1[i], 582 + i * 63, 174, 54, 48); buttonEl(ROW2[i], 582 + i * 63, 236, 54, 48); }
    for (const n of ['STOP', 'F4', 'F5', 'F6']) buttonEl(n, 0, 0, 0, 0, $('extra'));
    showVolume();
  }
  for (const b of BUTTONS) {
    const el = btnEls.get(b.name); if (!el) continue;
    el.textContent = b.soft !== undefined && labels[b.soft] ? `${b.name} ${labels[b.soft]}` : b.name.replace(' ', '');
    el.title = b.note || '';
  }
}
const keyEls = [];
function drawKeys() {   // the FM-1's key bed: 16 white keys, the black ones above them, all round
  const x0 = 36, y0 = 340, w = 928, h = 270, pitch = (w - 24) / 16, kw = pitch * 0.78;
  box('tray', x0, y0, w, h);
  let wi = 0;
  for (let k = 0; k < FM1_KEYS; k++) {
    const black = isBlack(FM1_LOW + k);
    const el = black ? box('fkey b', x0 + 12 + wi * pitch - kw / 2, y0 + h * 0.06, kw, h * 0.33)
      : box('fkey w', x0 + 12 + wi * pitch + (pitch - kw) / 2, y0 + h * 0.43, kw, h * 0.52);
    if (!black) wi++;
    if (!FM1_KEY_EVENT[k]) { el.classList.add('off'); el.title = 'out of reach through the VIBE interface'; }
    el.onpointerdown = (e) => { el.setPointerCapture(e.pointerId); fm1Key(k, 0.8, 'm' + k); };
    el.onpointerup = el.onpointercancel = () => fm1Key(k, 0, 'm' + k);
    keyEls[k] = el;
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
    tr.innerHTML = `<td>${t === 'VOLUME' ? 'MASTER (volume)' : t}${cap}</td><td class="src">${learning === t ? 'press or turn something …' : srcText(S.map[t])}</td><td></td>`;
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
  $('transpose').value = S.transpose; $('knobspeed').value = S.knobSpeed || 1; $('padsch').value = S.padsCh; $('padsnote').value = S.padsNote; $('padskey').value = S.padsKey;
}
$('knobspeed').onchange = () => { S.knobSpeed = +$('knobspeed').value; knobAcc.clear(); save(); };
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

drawButtons(); drawKeys(); drawSettings(); drawMap(); drawCtrl(); loadHelp();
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
