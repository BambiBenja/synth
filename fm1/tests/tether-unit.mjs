// A pretend FM-1 running Tether, for tests: takes the page's SysEx, draws SCREEN frames as the unit would
// (pocket/firmware/PROTOCOL.md section 4, written from the protocol, not from the firmware) and answers ACK / NEED KEY.
export function TetherUnit(reply) {
  const SIDE = 240, screen = new Uint16Array(SIDE * SIDE);
  let work = null, open = false, id = -1, next = 0, lost = true, shown = 0;
  const unpack7 = (m) => {
    const out = []; let acc = 0, bits = 0;
    for (const x of m) { acc |= x << bits; bits += 7; if (bits >= 8) { out.push(acc & 255); acc >>= 8; bits -= 8; } }
    return out;
  };
  const msg = (cmd, data) => [0xf0, 0x7d, 0x46, 0x50, 0x54, 1, cmd, ...data, (1 + cmd + data.reduce((a, b) => a + b, 0)) & 127, 0xf7];
  function records(b, into) {
    let i = 0;
    const col = () => { const c = (b[i] << 8) | b[i + 1]; i += 2; return c; };
    while (i < b.length) {
      const t = b[i++], op = b[i++];
      if (t > 224 || op > 3) return false;
      const p = new Uint16Array(256);
      if (op === 0) p.fill(col());
      else if (op === 1) { let n = 0; while (n < 256) { const len = b[i++] + 1, c = col(); if (n + len > 256) return false; p.fill(c, n, n + len); n += len; } }
      else if (op === 2) {
        const k = b[i++], cols = []; for (let j = 0; j < k; j++) cols.push(col());
        const bpp = k === 2 ? 1 : k <= 4 ? 2 : 4;
        for (let j = 0; j < 256; j++) { const at = j * bpp, v = (b[i + (at >> 3)] >> (8 - bpp - (at & 7))) & ((1 << bpp) - 1); if (v >= k) return false; p[j] = cols[v]; }
        i += (256 * bpp) / 8;
      } else for (let j = 0; j < 256; j++) p[j] = col();
      if (i > b.length) return false;
      const x0 = (t % 15) * 16, y0 = ((t / 15) | 0) * 16;
      for (let y = 0; y < 16; y++) into.set(p.subarray(y * 16, y * 16 + 16), (y0 + y) * SIDE + x0);
    }
    return true;
  }
  function loseTrack(f) { lost = true; open = false; reply(msg(0x43, [f & 127])); }
  return {
    screen, get shown() { return shown; }, get lost() { return lost; },
    hello() { lost = true; open = false; },
    take(d) {
      d = Array.from(d);
      if (d[0] !== 0xf0 || d[1] !== 0x7d || d[2] !== 0x46 || d[3] !== 0x50 || d[4] !== 0x54) return;
      const body = d.slice(5, -2), sum = body.reduce((a, b) => a + b, 0) & 127;
      const cmd = d[6];
      if (cmd === 0x01) { this.hello(); reply(msg(0x41, [2, 0, 27, 14, 7, 0, ...Array.from('TETHER TEST', (c) => c.charCodeAt(0))])); return; }
      if (cmd !== 0x03) return;
      const [f, sl, sh, fl] = d.slice(7, 11), seq = sl + 128 * sh;
      if (sum !== d[d.length - 2] || d.length > 642) return loseTrack(f);
      if (lost) { if (seq === 0 && fl & 2) lost = false; else { if (f !== id) { id = f; reply(msg(0x43, [f])); } return; } }
      if (seq === 0) { if (open) return loseTrack(f); work = screen.slice(); open = true; id = f; next = 0; }
      if (f !== id || seq !== next) return loseTrack(f);
      const b = unpack7(d.slice(11, -2));
      if (b.length > 550 || !records(b, work)) return loseTrack(f);
      next++;
      if (fl & 1) { screen.set(work); open = false; shown++; reply(msg(0x42, [f])); }
    },
  };
}
