// AudioWorklet processor hosting the subtractive synth's Rust/FunDSP wasm module.
// Receives the compiled wasm bytes and events from the page through `port`.

class SubtractiveProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ex = null;
    this.pending = [];
    this.frame = 0;
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'wasm') {
        WebAssembly.instantiate(m.bytes, {}).then(({ instance }) => {
          const ex = instance.exports;
          ex.init(sampleRate);
          this.max = ex.max_frames();
          this.ex = ex;
          this.pending.forEach((ev) => this.apply(ev));
          this.pending = [];
          this.port.postMessage({ type: 'ready' });
        }, (err) => this.port.postMessage({ type: 'error', message: String(err) }));
      } else if (this.ex) {
        this.apply(m);
      } else {
        this.pending.push(m);
      }
    };
  }

  apply(m) {
    const ex = this.ex;
    switch (m.type) {
      case 'noteon': ex.note_on(m.note, m.velocity); break;
      case 'noteoff': ex.note_off(m.note); break;
      case 'param': ex.set_param(m.id, m.value); break;
      case 'polypressure': ex.poly_pressure(m.note, m.value); break;
      case 'pressure': ex.channel_pressure(m.value); break;
      case 'bend': ex.pitch_bend(m.value); break;
      case 'sustain': ex.sustain(m.down ? 1 : 0); break;
      case 'panic': ex.all_notes_off(); break;
    }
  }

  process(_inputs, outputs) {
    const ex = this.ex;
    if (!ex) return true;
    const out = outputs[0];
    const n = out[0].length;
    ex.render(n);
    const buf = new Float32Array(ex.memory.buffer, ex.out_ptr(), 2 * this.max);
    out[0].set(buf.subarray(0, n));
    if (out[1]) out[1].set(buf.subarray(this.max, this.max + n));
    // About 60 times a second: tell the page what the newest voice is doing, for the pictures.
    if ((this.frame += n) >= sampleRate / 60) {
      this.frame = 0;
      this.port.postMessage({
        type: 'state',
        voices: ex.active_voices(),
        note: ex.display_note(),
        cutoff: ex.display_cutoff(),
        fenv: ex.display_filter_env(),
        aenv: ex.display_amp_env(),
      });
    }
    return true;
  }
}

registerProcessor('subtractive', SubtractiveProcessor);
