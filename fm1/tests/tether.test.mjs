// node --test fm1/tests/tether.test.mjs  (with BambiBenja/fm1-firmwares checked out beside this repository, or FM1_FW=<its fw/>)
// The FM-1 player's Tether screen: a converted firmware's own 240 x 240 picture, encoded by site/fm1/tether.js, ends
// up on a pretend unit pixel for pixel, as keyframes and as differences, and a lost message is mended by a keyframe.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { Encoder } from '../../site/fm1/tether.js';
import { TetherUnit } from './tether-unit.mjs';

const FW = process.env.FM1_FW || new URL('../../../fm1-firmwares/fw/', import.meta.url).pathname;
async function boot(id) {
  const mod = await WebAssembly.compile(fs.readFileSync(`${FW}${id}/firmware.wasm`));
  const x = (await WebAssembly.instantiate(mod, { env: new Proxy({}, { get: () => () => 0 }) })).exports;
  x.vibe_wasm_init(48000); x.vibe_wasm_io();
  const ls = x.vibe_wasm_link_screen();
  return {
    x,
    pic() { x.vibe_wasm_draw(); const [, at] = new Uint32Array(x.memory.buffer, ls, 2); return new Uint16Array(x.memory.buffer, at, 57600).slice(); },
    run(blocks) { for (let i = 0; i < blocks; i++) x.vibe_wasm_audio(128, 0); },
  };
}

for (const id of ['sloop', '800', '1971']) {
  test(`${id}: its screen reaches the unit as it is`, { skip: !fs.existsSync(`${FW}${id}`) && 'no firmwares here' }, async () => {
    const fw = await boot(id), enc = new Encoder(), acks = [];
    const unit = TetherUnit((m) => acks.push(m[6]));
    let pic = fw.pic();
    for (const m of enc.encode(pic)) { assert.ok(m.length <= 642); unit.take(m); }
    assert.deepStrictEqual(acks, [0x42]);
    assert.ok(unit.screen.every((v, i) => v === pic[i]), 'keyframe');
    // a few presses and some time: differences only
    for (const k of [10, 11, 12, 23, 23]) {
      fw.x.vibe_wasm_event(3, k, 1, 0, 0); fw.run(400); fw.x.vibe_wasm_event(3, k, 0, 0, 0); fw.run(400);
      pic = fw.pic();
      for (const m of enc.encode(pic)) unit.take(m);
      assert.ok(unit.screen.every((v, i) => v === pic[i]), 'difference');
    }
    // a message lost: NEED KEY, nothing half drawn, then a keyframe mends it
    const before = unit.screen.slice(), noise = pic.map((v, i) => (v ^ (i * 2654435761)) & 0xffff);
    const msgs = enc.encode(noise);
    if (msgs.length > 1) {
      acks.length = 0;
      msgs.forEach((m, i) => i !== 0 && unit.take(m));
      assert.ok(acks.includes(0x43));
      assert.ok(unit.screen.every((v, i) => v === before[i]), 'nothing shown');
      enc.needKey();
      for (const m of enc.encode(pic)) unit.take(m);
      assert.ok(unit.screen.every((v, i) => v === pic[i]), 'mended');
    }
  });
}
