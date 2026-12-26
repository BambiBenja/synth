// Runs a converted FM-1 firmware (a VIBE FM .wasm, see fm1/fetch.sh) in Node, without a browser or sound card: press
// its controls, let its time pass, read its screen. Time is simulated, so the same steps always give the same pictures.
// The host side of the wasm interface is the same as in site/fm1/worklet.js, the controls as in site/fm1/player.js.
// The command-line tool is fm1/screenshot.mjs.
import { deflateSync } from 'node:zlib';

export const SIZE = 240;                 // the FM-1's screen
const RATE = 44100, BLOCK = 64;          // frames per step (about 1.5 ms)
const EV = { PAD: 1, KEY: 2, BUTTON: 3, ENCODER: 4, MIDI: 5 };

// caption: the firmware's own layout may put the button on another VIBE key, which then carries this caption
const BUTTONS = {
  FX: { id: 10, caption: true }, SEL: { id: 11, caption: true }, ENV: { id: 12, caption: true },
  LFO: { id: 13, caption: true }, ARP: { id: 14, caption: true }, EDIT: { id: 15, caption: true },
  GLO: { id: 1, caption: true }, SAVE: { id: 2, caption: true }, SEQ: { id: 19 }, HOME: { id: 16 },
  PLAY: { id: 23 }, REC: { id: 21 }, 'OCT-': { id: 7 }, 'OCT+': { id: 8 },
};
const KNOBS = { KNOB1: 0, KNOB2: 1, KNOB3: 2, KNOB4: 3, SELECT: 4, ALGORITHM: 5, PRESETS: 6 };
export const BUTTON_NAMES = Object.keys(BUTTONS), KNOB_NAMES = Object.keys(KNOBS);

// The FM-1's 27 keys are F3 (MIDI 53) to G5; white keys are counted 1 to 16 from the lowest, black ones 1 to 11.
const LOW = 53, KEYS = 27;
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const isBlack = (n) => [1, 3, 6, 8, 10].includes(n % 12);
const ofColour = (black, base, count) => Array.from({ length: count }, (_, i) => i).filter((i) => isBlack(base + i) === black);
const WHITE = ofColour(false, LOW, KEYS), BLACK = ofColour(true, LOW, KEYS);
const VIBE_BLACK = ofColour(true, 48, 25);   // the VIBE's 10 black keys press the FM-1's first 10

function keyIndex(name) {   // KEY5, BLACK2 or a note name such as F#3 -> 0..26, or -1
  let m = /^KEY(\d+)$/.exec(name);
  if (m) return WHITE[m[1] - 1] ?? -1;
  m = /^BLACK(\d+)$/.exec(name);
  if (m) return BLACK[m[1] - 1] ?? -1;
  m = /^([A-G]#?)(\d)$/.exec(name);
  if (!m || !NOTES.includes(m[1])) return -1;
  const k = NOTES.indexOf(m[1]) + 12 * (+m[2] + 1) - LOW;
  return k >= 0 && k < KEYS ? k : -1;
}
export const isKnob = (name) => name.toUpperCase() in KNOBS;

export class FM1 {
  // wasm: the firmware's bytes; family: from index.json; store: Map name -> Uint8Array, what it saved earlier
  constructor(wasm, { family = '', store = new Map(), log = () => {} } = {}) {
    this.family = family;
    this.store = store;
    this.held = new Map();
    this.ms = 0;
    this.nextDraw = 0;
    let mem = null;
    const bytes = (p, n) => new Uint8Array(mem.buffer, p, n);
    const text = (p, n) => Buffer.from(bytes(p, n)).toString('latin1');
    const host = {
      vibe_host_log: (p, n) => log(text(p, n)),
      vibe_host_store: (op, np, nl, dp, len) => {   // 0 read, 1 write, 2 size, 3 delete, 4 list, 5 read at offset
        const name = text(np, nl), f = store.get(name);
        if (op === 1) { store.set(name, bytes(dp, len).slice()); return 0; }
        if (op === 4) {
          let list = '';
          for (const k of [...store.keys()].sort()) { if (list.length + k.length + 1 > len) break; list += k + '\n'; }
          bytes(dp, len).set(Buffer.from(list, 'latin1'));
          return list.length;
        }
        if (!f) return -1;
        if (op === 2) return f.length;
        if (op === 3) { store.delete(name); return 0; }
        if (op === 0 || op === 5) {
          const off = op === 5 ? new DataView(mem.buffer).getUint32(dp, true) : 0;
          const part = f.subarray(off, off + len);
          bytes(dp, part.length).set(part);
          return part.length;
        }
        return -1;
      },
    };
    const env = new Proxy(host, { get: (t, k) => t[k] ?? (() => 0) });   // other imports: a harmless stub
    const x = this.x = new WebAssembly.Instance(new WebAssembly.Module(wasm), { env }).exports;
    mem = x.memory;
    x.vibe_wasm_init(RATE);
    this.wait(50);
  }

  // Let the firmware run for this many milliseconds.
  wait(ms) {
    const end = this.ms + ms;
    while (this.ms < end) {
      this.x.vibe_wasm_audio(BLOCK, 0);
      this.ms += BLOCK * 1000 / RATE;
      if (this.ms >= this.nextDraw) { this.x.vibe_wasm_draw(); this.nextDraw = this.ms + 33; }   // saving happens while drawing
    }
  }

  #event(type, id, down, value = 0, midi = 0) { this.x.vibe_wasm_event(type, id, down, value, midi); }

  #labels() {   // the captions of the VIBE's buttons, 25 x 8 characters
    if (!this.x.vibe_wasm_labels) return [];
    const b = Buffer.from(this.x.memory.buffer, this.x.vibe_wasm_labels(), 200);
    return Array.from({ length: 25 }, (_, i) => b.toString('latin1', i * 8, i * 8 + 8).split('\0')[0].trim().toUpperCase());
  }

  #resolve(name) {   // a control's name -> the function that presses (1) or releases (0) it
    const b = BUTTONS[name];
    if (b) {
      const labels = b.caption ? this.#labels() : [];
      const id = [10, 11, 12, 13, 14, 15, 0, 1, 2, 3, 4, 5].find((i) => labels[i] === name) ?? b.id;
      return (down) => this.#event(EV.BUTTON, id, down);
    }
    const k = keyIndex(name);
    if (k < 0) throw new Error(`unknown button or key "${name}" (buttons: ${BUTTON_NAMES.join(' ')}; keys: KEY1-KEY16, BLACK1-BLACK10, F3-G5)`);
    if (this.family === 'dinghy') return (down) => this.#event(EV.MIDI, 0, 0, 0, (down ? 0x90 : 0x80) | (LOW + k) << 8 | (down ? 100 : 0) << 16);
    if (!isBlack(LOW + k)) return (down) => this.#event(EV.PAD, WHITE.indexOf(k), down, down ? 0.8 : 0);
    const id = VIBE_BLACK[BLACK.indexOf(k)];
    if (id === undefined) throw new Error(`the converted firmware cannot be sent the top black key (${name})`);
    return (down) => this.#event(EV.KEY, id, down, down ? 0.8 : 0);
  }

  press(name) {
    name = name.toUpperCase();
    if (this.held.has(name)) throw new Error(`${name} is already held`);
    const set = this.#resolve(name);
    set(1);
    this.held.set(name, set);
  }

  release(name) {
    name = name.toUpperCase();
    const set = this.held.get(name);
    if (!set) throw new Error(`${name} is not held`);
    this.held.delete(name);
    set(0);
  }

  // Turn an encoder by detents (+ is clockwise), one at a time like a hand does.
  turn(name, steps, gap = 25) {
    const id = KNOBS[name.toUpperCase()];
    if (id === undefined) throw new Error(`unknown knob "${name}" (knobs: ${KNOB_NAMES.join(' ')})`);
    for (let i = 0; i < Math.abs(steps); i++) { this.#event(EV.ENCODER, id, 0, Math.sign(steps)); this.wait(gap); }
  }

  midi(status, d1 = 0, d2 = 0) { this.#event(EV.MIDI, 0, 0, 0, status | d1 << 8 | d2 << 16); }

  // The screen as the firmware drew it: 240 x 240 RGB565.
  screen() {
    const x = this.x;
    const out = x.vibe_wasm_draw();
    if (x.vibe_wasm_link_screen) {   // {serial, pointer to the firmware's own picture}
      const px = new DataView(x.memory.buffer).getUint32(x.vibe_wasm_link_screen() + 4, true);
      if (px) return new Uint16Array(x.memory.buffer, px, SIZE * SIZE).slice();
    }
    return shrink(new Uint16Array(x.memory.buffer, out, 480 * 320));   // builds from an older SDK
  }
}

// The converter enlarges the 240 x 240 picture to 320 x 320 (in the middle of 480 x 320): of every 4 pixels, the first
// is source pixel 0, the last source pixel 2, and the second is source pixels 0 and 1 mixed 86 : 170. This undoes it
// (the middle pixels to within a rounding step).
function shrink(fb) {
  const undo = (a, m) => {
    const part = (shift, max) => {
      const p = a >> shift & max, q = m >> shift & max;
      return Math.min(max, Math.max(0, Math.round((q * 256 + 128 - p * 86) / 170))) << shift;
    };
    return a === m ? a : part(11, 31) | part(5, 63) | part(0, 31);
  };
  const third = (get, i) => {
    const o = Math.floor(i / 3) * 4;
    return i % 3 === 0 ? get(o) : i % 3 === 2 ? get(o + 3) : undo(get(o), get(o + 1));
  };
  const out = new Uint16Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) out[y * SIZE + x] = third((oy) => third((ox) => fb[oy * 480 + 80 + ox], x), y);
  }
  return out;
}

// ---------------------------------------------------------------- pictures
export const rgb = (v) => {   // RGB565 -> [r, g, b], full range
  const r = v >> 11, g = v >> 5 & 63, b = v & 31;
  return [r << 3 | r >> 2, g << 2 | g >> 4, b << 3 | b >> 2];
};
export const hex = (v) => '#' + rgb(v).map((c) => c.toString(16).padStart(2, '0')).join('');

// Palettes turn an RGB565 pixel into [r, g, b].
//   color   as on the FM-1
//   invert  every channel inverted
//   print   greys on white paper: the brighter the pixel on the FM-1, the darker the ink, whatever its hue
export const PALETTES = {
  color: rgb,
  invert: (v) => rgb(v).map((c) => 255 - c),
  print: (v) => {
    const g = Math.round(255 * (1 - Math.max(...rgb(v)) / 255) ** 1.3);
    return [g, g, g];
  },
};

// A palette from a map {"#rrggbb": "#rrggbb"}: colours as `hex` names them; the others go through `base`.
export function mapPalette(map, base = PALETTES.print) {
  const parse = (h) => {
    if (!/^#[0-9a-f]{6}$/i.test(h)) throw new Error(`not a #rrggbb colour: ${h}`);
    return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  };
  const m = new Map(Object.entries(map).map(([from, to]) => { parse(from); return [from.toLowerCase(), parse(to)]; }));
  return (v) => m.get(hex(v)) ?? base(v);
}

const CRC = Int32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1;
  return n;
});
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(body.length + 8);
  let c = -1;
  for (const b of body) c = CRC[(c ^ b) & 255] ^ c >>> 8;
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(~c >>> 0, out.length - 4);
  return out;
}

// RGB565 pixels -> PNG, every pixel enlarged to scale x scale without smoothing.
export function png(px, { width = SIZE, palette = PALETTES.color, scale = 1 } = {}) {
  const height = px.length / width, stride = width * scale * 3 + 1;
  const raw = Buffer.alloc(stride * height * scale), cache = new Map();
  for (let y = 0; y < height; y++) {
    const at = y * scale * stride;
    let p = at + 1;   // (after the row's filter byte, 0)
    for (let x = 0; x < width; x++) {
      const v = px[y * width + x];
      let c = cache.get(v);
      if (!c) cache.set(v, c = palette(v));
      for (let i = 0; i < scale; i++) { raw[p++] = c[0]; raw[p++] = c[1]; raw[p++] = c[2]; }
    }
    for (let i = 1; i < scale; i++) raw.copy(raw, at + i * stride, at, at + stride);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width * scale, 0);
  head.writeUInt32BE(height * scale, 4);
  head.set([8, 2, 0, 0, 0], 8);   // 8 bits, RGB
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
