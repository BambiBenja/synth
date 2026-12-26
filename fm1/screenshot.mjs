#!/usr/bin/env node
// Screenshots of a converted FM-1 firmware from the command line: see USAGE.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { BUTTON_NAMES, FM1, KNOB_NAMES, PALETTES, SIZE, hex, isKnob, mapPalette, png } from './runner.mjs';

const USAGE = `Usage: fm1/screenshot.mjs <firmware> [options] [step ...]

<firmware>  an id from the FM-1 player (sloop, felucca, ...; "list" shows them all) or a path to a .wasm

Steps, in order (each its own argument, or one per line in a --script file; # starts a comment):
  tap A           press and let go; "tap SAVE+KEY5" holds SAVE while it taps KEY5
  tap A 800       the same, held for 800 ms
  hold A [ms]     press and keep holding (then wait, default 700 ms, so that a hold shows on the screen)
  release [A]     let go (without a name: everything that is held)
  turn KNOB1 -3   turn an encoder by detents, + is clockwise; "turn SAVE+KNOB1 2" holds SAVE meanwhile
  wait 500        let the firmware run for 500 ms
  midi 90 3c 64   send a MIDI message (hex bytes) to the firmware's MIDI input
  shot name       save the screen as <out>/name.png
  colors          print the colours on the screen, most frequent first

Controls (upper or lower case)
  buttons  ${BUTTON_NAMES.join(' ')}
  knobs    ${KNOB_NAMES.join(' ')}
  keys     KEY1-KEY16 (white, from the lowest), BLACK1-BLACK10, or notes F3 to G5 (F3 = KEY1)

Options
  -o, --out DIR        where the pictures go (default: .)
  -s, --script FILE    read the steps from a file ("-": standard input); steps given as arguments come after it
  -p, --palette P      color (default), print (greys on white), invert, or a .json file {"#rrggbb": "#rrggbb"}
                       from the screen's colours to new ones; colours it does not list are drawn as in print
  -x, --scale N        enlarge every pixel to N x N (default: 1, a 240 x 240 picture)
      --raw            also save name.rgb565 (240 x 240 16-bit little-endian pixels)
      --sheet NAME     also save all shots of this run side by side as <out>/NAME.png
      --state FILE     start with what the firmware saved to its flash in an earlier run, and keep what it saves now
      --boot MS        time to let it start before the first step (default: 3000)
      --fw-dir DIR     where the firmwares are (default: $FM1_FW, else ../fm1-firmwares/fw beside this repository,
                       else downloaded to .cache/fm1/fw)
  -v, --verbose        print the firmware's log and each step

Example
  fm1/screenshot.mjs sloop -o shots -p print -x 2 "shot tracks" "tap ENV" "shot env" "hold SAVE" "shot save-layer"
`;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PAGES = 'https://bambibenja.github.io/fm1-firmwares/fw/';

function firmwareFile(name, dir) {   // a file of the firmware library, downloaded once if there is no local copy
  dir ??= process.env.FM1_FW ?? join(ROOT, '../fm1-firmwares/fw');
  if (existsSync(join(dir, 'index.json'))) return join(dir, name);
  const file = join(ROOT, '.cache/fm1/fw', name);
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    execFileSync('curl', ['-fsSL', '--create-dirs', '-o', file, PAGES + name], { stdio: ['ignore', 'ignore', 'inherit'] });
  }
  return file;
}

function loadFirmware(id, dir) {
  if (id.endsWith('.wasm')) return { wasm: readFileSync(id) };
  const library = JSON.parse(readFileSync(firmwareFile('index.json', dir), 'utf8'));
  if (id === 'list') {
    for (const f of library) console.log(`${f.id.padEnd(20)} ${f.name} ${f.version} by ${f.author}`);
    process.exit(0);
  }
  const f = library.find((e) => e.id === id);
  if (!f) throw new Error(`no firmware "${id}" ("list" shows them all)`);
  return { wasm: readFileSync(firmwareFile(`${id}/firmware.wasm`, dir)), family: f.family };
}

const loadState = (file) => new Map(Object.entries(file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {})
  .map(([k, v]) => [k, new Uint8Array(Buffer.from(v, 'base64'))]));
const saveState = (file, store) => writeFileSync(file, JSON.stringify(
  Object.fromEntries([...store].map(([k, v]) => [k, Buffer.from(v).toString('base64')])), null, 1));

function number(text, fallback) {
  if (text === undefined && fallback !== undefined) return fallback;
  if (!/^[+-]?\d+$/.test(text ?? '')) throw new Error(`expected a whole number, got "${text ?? ''}"`);
  return +text;
}
function duration(text, fallback) {
  const ms = number(text, fallback);
  if (ms < 0) throw new Error('a time cannot be negative');
  return ms;
}

// "SAVE+KEY5" -> ['SAVE', 'KEY5']; the + of OCT+ belongs to its name
const chord = (text) => {
  const names = (text ?? '').toUpperCase().match(/OCT[+-]|[^+]+/g);
  if (!names) throw new Error('which control?');
  return names;
};

function step(fm1, line, shoot) {
  const [verb, ...a] = line.split(/\s+/);
  const most = { tap: 2, hold: 2, release: 1, turn: 2, wait: 1, midi: 3, shot: 1, colors: 0 }[verb];
  if (most === undefined) throw new Error('unknown step');
  if (a.length > most) throw new Error(`too many words after "${verb}"`);
  const held = (names, act) => {   // act while these are held; those the script already holds stay held
    const mine = names.filter((n) => !fm1.held.has(n));
    for (const n of mine) { fm1.press(n); fm1.wait(60); }
    act();
    for (const n of mine.reverse()) { fm1.release(n); fm1.wait(40); }
  };
  if (verb === 'tap') {
    const names = chord(a[0]), last = names.pop(), ms = duration(a[1], 60);
    held(names, () => { fm1.press(last); fm1.wait(ms); fm1.release(last); fm1.wait(60); });
    fm1.wait(200);
  } else if (verb === 'hold') {
    const ms = duration(a[1], 700);
    for (const n of chord(a[0])) { fm1.press(n); fm1.wait(60); }
    fm1.wait(ms);
  } else if (verb === 'release') {
    for (const n of a[0] ? chord(a[0]) : [...fm1.held.keys()].reverse()) { fm1.release(n); fm1.wait(40); }
    fm1.wait(200);
  } else if (verb === 'turn') {
    const names = chord(a[0]), knob = names.pop(), n = number(a[1]);
    if (!isKnob(knob)) throw new Error(`unknown knob "${knob}" (knobs: ${KNOB_NAMES.join(' ')})`);
    held(names, () => fm1.turn(knob, n));
    fm1.wait(200);
  } else if (verb === 'wait') fm1.wait(duration(a[0]));
  else if (verb === 'midi') {
    if (!a.length || a.some((b) => !/^[0-9a-f]{1,2}$/i.test(b))) throw new Error('expected 1 to 3 hex bytes');
    fm1.midi(...a.map((b) => parseInt(b, 16)));
    fm1.wait(20);
  } else if (verb === 'shot') {
    if (!a[0]) throw new Error('a shot needs a name');
    shoot(a[0]);
  } else {
    const count = new Map();
    for (const v of fm1.screen()) count.set(v, (count.get(v) ?? 0) + 1);
    for (const [v, n] of [...count].sort((p, q) => q[1] - p[1])) console.log(`${hex(v)} ${n}`);
  }
}

function sheet(shots) {   // the pictures in rows, 8 pixels apart
  const cols = Math.min(shots.length, Math.max(4, Math.ceil(Math.sqrt(shots.length)))), gap = 8, cell = SIZE + gap;
  const width = cols * cell - gap, out = new Uint16Array(width * (Math.ceil(shots.length / cols) * cell - gap)).fill(0x8410);
  shots.forEach((px, i) => {
    const at = Math.floor(i / cols) * cell * width + (i % cols) * cell;
    for (let y = 0; y < SIZE; y++) out.set(px.subarray(y * SIZE, (y + 1) * SIZE), at + y * width);
  });
  return { px: out, width };
}

function main() {
  const { values: o, positionals: [id, ...steps] } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string', short: 'o', default: '.' }, script: { type: 'string', short: 's' },
      palette: { type: 'string', short: 'p', default: 'color' }, scale: { type: 'string', short: 'x', default: '1' },
      raw: { type: 'boolean' }, sheet: { type: 'string' }, state: { type: 'string' },
      boot: { type: 'string', default: '3000' }, 'fw-dir': { type: 'string' },
      verbose: { type: 'boolean', short: 'v' }, help: { type: 'boolean', short: 'h' },
    },
  });
  if (o.help || !id) { console.log(USAGE); process.exit(o.help ? 0 : 2); }
  const palette = o.palette.endsWith('.json') ? mapPalette(JSON.parse(readFileSync(o.palette, 'utf8'))) : PALETTES[o.palette];
  if (!palette) throw new Error(`unknown palette "${o.palette}" (${Object.keys(PALETTES).join(', ')} or a .json file)`);
  const scale = number(o.scale), boot = duration(o.boot);
  if (scale < 1) throw new Error('--scale must be at least 1');
  const lines = o.script ? readFileSync(o.script === '-' ? 0 : o.script, 'utf8').split('\n') : [];
  const todo = [...lines.map((text, i) => ({ text, where: `${o.script}:${i + 1}` })), ...steps.map((text) => ({ text, where: 'step' }))]
    .map((s) => ({ ...s, text: s.text.replace(/(^|\s)#.*/, '').trim() })).filter((s) => s.text);   // (F#3 is a note, not a comment)

  const { wasm, family } = loadFirmware(id, o['fw-dir']);
  const store = loadState(o.state);
  const fm1 = new FM1(wasm, { family, store, log: o.verbose ? (t) => console.log(`  log: ${t}`) : undefined });
  fm1.wait(boot);

  const shots = [];
  const save = (name, data) => {
    const file = join(o.out, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
    console.log(file);
  };
  const shoot = (name) => {
    const px = fm1.screen();
    shots.push(px);
    save(`${name}.png`, png(px, { palette, scale }));
    if (o.raw) save(`${name}.rgb565`, Buffer.from(px.buffer));
  };
  for (const s of todo) {
    if (o.verbose) console.log(`${(fm1.ms / 1000).toFixed(2)} s  ${s.text}`);
    try { step(fm1, s.text, shoot); } catch (e) { throw new Error(`${s.where}: "${s.text}": ${e.message}`); }
  }
  if (o.sheet && shots.length) { const s = sheet(shots); save(`${o.sheet}.png`, png(s.px, { width: s.width, palette, scale })); }
  if (o.state) { fm1.wait(3000); saveState(o.state, store); }   // (it saves about 1.5 s after its last write)
}

try { main(); } catch (e) { console.error(`screenshot: ${e.message}`); process.exit(1); }
