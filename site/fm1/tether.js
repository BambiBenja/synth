// The screen for an FM-1 running Tether (utopick's firmware; protocol: github.com/utopick/fm1-pocket,
// pocket/firmware/PROTOCOL.md, section 4). A 240 x 240 RGB565 picture goes out as SysEx in tiles of 16 x 16, each as
// one colour, runs, a small palette or raw, and only the tiles that changed since the last frame sent.
//
// The encoder is FM1.Pocket's (pocket/vendor/tether.js), under its MIT licence:
//
// MIT License
//
// Copyright (c) 2026 Joakim Eriksson
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

const TAG = [0x7d, 0x46, 0x50, 0x54], VER = 1;   // F0 7D "FPT" 01 CC <data> SS F7
export const CMD = { HELLO: 0x01, LEDS: 0x02, SCREEN: 0x03, PING: 0x04, HELLO_REPLY: 0x41, ACK: 0x42, NEED_KEY: 0x43 };
const SIDE = 240, TILE = 16, ROW = SIDE / TILE, TILES = ROW * ROW, BODY_MAX = 640;
const PAYLOAD_MAX = Math.floor(((BODY_MAX - TAG.length - 7) * 7) / 8);   // tag, VV CC FF SL SH FL, SS: 550 bytes
const OP = { SOLID: 0, RLE: 1, PALETTE: 2, RAW: 3 };

export function message(cmd, data = []) {
  let sum = VER + cmd;
  for (const x of data) sum += x;
  return Uint8Array.from([0xf0, ...TAG, VER, cmd, ...data, sum & 127, 0xf7]);
}
// 8-bit bytes as 7-bit MIDI bytes, least significant bit first
export function pack7(b) {
  const out = [];
  let acc = 0, bits = 0;
  for (const x of b) {
    acc |= x << bits; bits += 8;
    while (bits >= 7) { out.push(acc & 127); acc >>= 7; bits -= 7; }
  }
  if (bits) out.push(acc & 127);
  return out;
}
export function unpack7(m) {
  const out = [];
  let acc = 0, bits = 0;
  for (const x of m) { acc |= (x & 127) << bits; bits += 7; if (bits >= 8) { out.push(acc & 255); acc >>= 8; bits -= 8; } }
  return out;
}

function tilePixels(px, t) {
  const o = new Uint16Array(TILE * TILE), x0 = (t % ROW) * TILE, y0 = ((t / ROW) | 0) * TILE;
  for (let y = 0; y < TILE; y++) o.set(px.subarray((y0 + y) * SIDE + x0, (y0 + y) * SIDE + x0 + TILE), y * TILE);
  return o;
}
// one tile -> its shortest record (TT OP ...), 8-bit bytes; colours high byte first
function tileRecord(t, p) {
  const c2 = (c) => [c >> 8, c & 255];
  const cols = [...new Set(p)];
  if (cols.length === 1) return [t, OP.SOLID, ...c2(p[0])];
  const rle = [t, OP.RLE];
  for (let i = 0; i < 256; ) {
    let n = 1;
    while (i + n < 256 && n < 256 && p[i + n] === p[i]) n++;
    rle.push(n - 1, ...c2(p[i]));
    i += n;
  }
  let best = rle;
  if (cols.length <= 16) {
    const bpp = cols.length === 2 ? 1 : cols.length <= 4 ? 2 : 4, idx = new Map(cols.map((c, i) => [c, i]));
    const pal = [t, OP.PALETTE, cols.length, ...cols.flatMap(c2)], bits = new Array((256 * bpp) / 8).fill(0);
    for (let i = 0; i < 256; i++) {
      const at = i * bpp;
      bits[at >> 3] |= idx.get(p[i]) << (8 - bpp - (at & 7));
    }
    pal.push(...bits);
    if (pal.length < best.length) best = pal;
  }
  if (best.length > 2 + 512) best = [t, OP.RAW, ...Array.from(p).flatMap(c2)];
  return best;
}

// The screen as SysEx: keeps the last frame it encoded and sends only the tiles that differ from it.
export class Encoder {
  constructor() { this.last = null; this.id = 127; this.key = true; }
  needKey() { this.key = true; }   // after NEED KEY, a lost ACK, or a new HELLO
  // px: Uint16Array of 240 x 240 RGB565 -> the frame's SysEx messages (Uint8Array), [] when nothing changed
  encode(px, opts = {}) {
    const key = this.key || !!opts.key || !this.last, recs = [];
    for (let t = 0; t < TILES; t++) {
      const p = tilePixels(px, t);
      if (!key && p.every((v, i) => v === this.last[t][i])) continue;
      recs.push(tileRecord(t, p));
    }
    this.last = Array.from({ length: TILES }, (_, t) => tilePixels(px, t));
    if (!recs.length) return [];
    this.key = false;
    this.id = (this.id + 1) & 127;
    const bodies = [[]];
    for (const r of recs) {
      if (bodies[bodies.length - 1].length + r.length > PAYLOAD_MAX) bodies.push([]);
      bodies[bodies.length - 1].push(...r);
    }
    return bodies.map((b, seq) => {
      const fl = (seq === bodies.length - 1 ? 1 : 0) | (key && seq === 0 ? 2 : 0);
      return message(CMD.SCREEN, [this.id, seq & 127, seq >> 7, fl, ...pack7(b)]);
    });
  }
}
