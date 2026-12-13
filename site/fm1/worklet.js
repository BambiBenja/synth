// FM-1 player: one converted FM-1 firmware (a VIBE FM .wasm made by The Firmware Hub's converter) in the audio
// thread. Each render quantum asks it for 128 frames; between quanta the page's events go in; when the page asks
// (about 15 times a second, only while the tab is visible) it draws, and the picture goes out only if it changed.
// The host side of the VIBE wasm interface (vibe_wasm_*, vibe_host_*) follows the VIBE FM SDK's vibe.h (Apache-2.0).

const W = 480, H = 320;            // the VIBE picture
const CX = 80, CW = 320;           // a converted FM-1 firmware draws its 240 x 240 screen into x 80..399, 320 x 320

class FM1 extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = options.processorOptions;
    this.store = new Map(Object.entries(o.store || {}));
    this.ok = false;
    this.sum = -1;
    this.labelKey = '';
    this.port.onmessage = (e) => this.message(e.data);
    try {
      this.boot(o.module);
    } catch (err) {
      this.port.postMessage({ t: 'crash', error: String((err && err.message) || err) });
    }
  }

  boot(module) {
    const send = (m, transfer) => this.port.postMessage(m, transfer || []);
    const store = this.store;
    let mem = null;
    const text = (p, n) => {
      let s = '';
      for (const c of new Uint8Array(mem.buffer, p, n)) s += String.fromCharCode(c);
      return s;
    };
    const host = {
      vibe_host_log: (p, n) => send({ t: 'log', text: text(p, n) }),
      vibe_host_request: () => {},
      vibe_host_store: (op, np, nl, dp, len) => {   // 0 read, 1 write, 2 size, 3 delete, 4 list, 5 read at offset
        const name = text(np, nl), f = store.get(name);
        if (op === 0) {
          if (!f) return -1;
          const n = Math.min(len, f.byteLength);
          new Uint8Array(mem.buffer, dp, n).set(new Uint8Array(f, 0, n));
          return n;
        }
        if (op === 1) {
          const copy = new Uint8Array(mem.buffer, dp, len).slice().buffer;
          store.set(name, copy);
          send({ t: 'store', name, data: copy.slice(0) });
          return 0;
        }
        if (op === 2) return f ? f.byteLength : -1;
        if (op === 3) {
          store.delete(name);
          send({ t: 'store', name, data: null });
          return f ? 0 : -1;
        }
        if (op === 4) {
          const out = new Uint8Array(mem.buffer, dp, len);
          let w = 0;
          for (const k of [...store.keys()].sort()) {
            const line = k + '\n';
            if (w + line.length > len) break;
            for (let i = 0; i < line.length; i++) out[w++] = line.charCodeAt(i) & 0x7f;
          }
          return w;
        }
        if (op === 5) {
          if (!f) return -1;
          const off = new DataView(mem.buffer).getUint32(dp, true);
          const n = Math.max(0, Math.min(len, f.byteLength - off));
          if (n) new Uint8Array(mem.buffer, dp, n).set(new Uint8Array(f, off, n));
          return n;
        }
        return -1;   // media, device info and the rest: not offered here
      },
    };
    // anything else the firmware imports: a harmless stub
    const env = new Proxy(host, { get: (t, k) => (k in t ? t[k] : () => 0) });
    const inst = new WebAssembly.Instance(module, { env });
    const x = inst.exports;
    mem = x.memory;
    this.x = x;
    const sdk = x.vibe_sdk_version();
    x.vibe_wasm_init(sampleRate);
    this.io = x.vibe_wasm_io();
    this.ok = true;
    send({ t: 'ready', sdk, sampleRate });
  }

  message(d) {
    if (!this.ok) return;
    try {
      if (d.t === 'ev') this.x.vibe_wasm_event(d.type, d.id, d.down ? 1 : 0, d.value || 0, d.midi || 0);
      else if (d.t === 'draw') this.draw(d.force);
    } catch (err) {
      this.crash(err);
    }
  }

  draw(force) {
    const x = this.x;
    const fb = new Uint16Array(x.memory.buffer, x.vibe_wasm_draw(), W * H);
    let sum = 0;
    for (let y = 0; y < H; y++) {
      const row = y * W + CX;
      for (let i = 0; i < CW; i++) sum = (Math.imul(sum, 31) + fb[row + i]) | 0;
    }
    if (sum !== this.sum || force) {
      this.sum = sum;
      const pic = new Uint16Array(CW * H);
      for (let y = 0; y < H; y++) pic.set(fb.subarray(y * W + CX, y * W + CX + CW), y * CW);
      this.port.postMessage({ t: 'pic', pic }, [pic.buffer]);
    }
    if (x.vibe_wasm_labels) {   // the soft keys' captions (25 x 8 bytes, in button order)
      const b = new Uint8Array(x.memory.buffer, x.vibe_wasm_labels(), 200);
      const labels = [];
      for (let i = 0; i < 25; i++) {
        let s = '';
        for (let j = 0; j < 8 && b[i * 8 + j]; j++) s += String.fromCharCode(b[i * 8 + j]);
        labels.push(s);
      }
      const key = labels.join('|');
      if (key !== this.labelKey) { this.labelKey = key; this.port.postMessage({ t: 'labels', labels }); }
    }
  }

  crash(err) {
    this.ok = false;
    this.port.postMessage({ t: 'crash', error: String((err && err.message) || err) });
  }

  process(inputs, outputs) {
    if (!this.ok) return true;
    const out = outputs[0], n = out[0].length;
    try {
      this.x.vibe_wasm_audio(n, 0);
      const buf = new Float32Array(this.x.memory.buffer, this.io, 768);
      out[0].set(buf.subarray(256, 256 + n));
      if (out[1]) out[1].set(buf.subarray(512, 512 + n));
    } catch (err) {
      this.crash(err);
    }
    return true;
  }
}

registerProcessor('fm1', FM1);
