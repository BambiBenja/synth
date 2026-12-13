<p align="center"><img src="docs/cover.jpg" width="420" alt="ABYSS, experimental noise synth for the M-VAVE FM-1"></p>

<h3 align="center">Experimental noise synthesizer firmware for the M-VAVE FM-1</h3>

<p align="center">Inspired by the APTBS x Death By Audio Synthesizer · built on <a href="https://github.com/hugelton/felucca-bsp">felucca-bsp</a></p>

<p align="center">
  <a href="https://tentacletunes.github.io/abyss/emu/">Play in your browser</a> ·
  <a href="docs/INSTALL.md">Install</a> ·
  <a href="https://tentacletunes.github.io/abyss/docs/cheatsheet.html">Cheat sheet</a> ·
  <a href="#controls">Controls</a> ·
  <a href="#midi">MIDI</a> ·
  <a href="#presets">Presets</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="https://thefirmwarehub.com">The Firmware Hub</a>
</p>

<p align="center"><img src="docs/screens.png" width="100%" alt="ABYSS screens: OSC 2, CROSS, a value turned, the DARK AMBIENT scene, FILTER"></p>

## About

**Version 1.3** — TEXTURE, a second noise source with eight types (FEEDBACK, SHRED, HOWL, HUM, CABLE, STATIC, SCRAPE, MOTOR); LOOP, the output fed back into its own input like a no-input mixer; MASTER TAPE at the very end (saturate, wobble, wear, damage); a MIX page; nine new presets. Since 1.2: a blank INIT preset; new neon screens (a live picture on every page, a living scene for every preset), a big REVERB with FREEZE and SHIMMER, the effects in any order, every parameter on its own MIDI CC with CC OUT; up to four voices with spread and glide, MIDI clock sync for the LFOs and delays, TRS and USB
MIDI (CCs, pitch bend, program change, sustain, velocity), stereo WIDTH, the envelope as a modulator, the last sound
remembered over a power-off; three oscillators with FM, cross mod, ring mod, hard sync and CHAOS; six noise types;
filter (LP/BP/HP), envelope, two LFOs and a random sample-and-hold; six drive types; two PT2399-style feedback
delays. 30 factory sounds and 10 user slots.

## Controls

Every page is one topic: its live picture on the left, its four values on **K1–K4** on the right (each with a bar).
Turning a value shows it big over the picture for a moment. The left knobs do the same job on every page.

| Control | Does |
|---|---|
| K1–K4 | the page's four parameters (turning one shows it big) |
| SELECT | turn through the pages |
| ALGORITHM | filter cutoff, on every page |
| PRESETS | turn through the sounds: 30 factory presets, then your saved ones (each loads as you land on it, with its own living scene) |
| MASTER | output level |
| HOME | next page, round all twenty-two |
| EDIT | FILTER → MIDI (the settings page, outside the round) |
| ENV | ENVELOPE |
| LFO | LFO 1 → LFO 2 → RANDOM → ENV MOD |
| SAVE | PRESETS page (SAVE breathes): K1 picks USER 1–10, press SAVE again to store the current sound |
| FX | DRIVE → DELAY 1 → DELAY 2 → DELAYS → REVERB → FX CHAIN → TAPE |
| GLO | performance mode: the value last turned stays big over its picture |
| PLAY | DRONE on/off (lit while on). In DRONE the keys toggle: tap a key to turn its note on (its key stays lit), tap it again to turn it off; with VOICES 2–4 every voice can hold a note, and when all are taken turn one off before adding another |
| REC | TAP: held, plays the current note |
| OCT− / OCT+ | octave (both: reset) |
| Keys | MONO: last note priority; VOICES 2–4: chords; MIDI from the TRS jack and USB (see below) |

Buttons with a job glow; the one whose pages are shown is lit. Held while switching on: **OCT− + OCT+** update mode
after a 3 s countdown · **SAVE** erase the memory (user sounds, the last sound, the MIDI settings; press SAVE again
to erase, any other button keeps everything) · **REC** the boot log.

| # | Page | K1 | K2 | K3 | K4 |
|---|---|---|---|---|---|
| 1 | OSC 1 | FREQUENCY | WAVE | LEVEL | SUB OSC |
| 2 | OSC 2 | TUNE | WAVE | LEVEL | DETUNE 2/3 |
| 3 | OSC 3 | TUNE | WAVE | LEVEL | PULSE WIDTH |
| 4 | NOISE | LEVEL | TYPE | CHAOS | – |
| 5 | TEXTURE | TYPE (8) | MOTION | TONE | LEVEL |
| 6 | CROSS | FM 2 > 1 | X-MOD 1 <> 3 | RING 1 x 2 | SYNC |
| 7 | FILTER | CUTOFF | RESONANCE | ENV AMOUNT | TYPE (LP/BP/HP) |
| 8 | ENVELOPE | ATTACK | DECAY | SUSTAIN | RELEASE |
| 9 | DRIVE | TYPE | DRIVE | TONE | MIX |
| 10 | DELAY 1 | TIME | FEEDBACK | WOBBLE | PAN |
| 11 | DELAY 2 | TIME | FEEDBACK | WOBBLE | PAN |
| 12 | DELAYS | WET/DRY | X-FEEDBACK | TONE | ROUTING |
| 13 | REVERB | SIZE (0.8 s … 60 s, FREEZE) | TONE | MOD | MIX |
| 14 | FX CHAIN | ORDER (any of 6) | SHIMMER | – | – |
| 15 | TAPE | SATURATE | WOBBLE | WEAR | DAMAGE |
| 16 | LFO 1 | RATE | DEPTH | WAVE | TARGET |
| 17 | LFO 2 | RATE | DEPTH | WAVE | TARGET |
| 18 | RANDOM | RATE | DEPTH | SMOOTH | TARGET |
| 19 | ENV MOD | TARGET | AMOUNT (±) | VELOCITY | – |
| 20 | VOICE | VOICES (MONO, 2–4) | SPREAD | GLIDE | – |
| 21 | MIX | OSC | NOISE | TEXTURE | LOOP |
| 22 | OUTPUT | STEREO WIDTH | – | – | – |
| EDIT ×2 | MIDI | MIDI CH | BEND | CLOCK (sync on/off) | CC OUT |

TEXTURE: a second sound beside the oscillators, stereo, running without a key (FEEDBACK and MOTOR follow the
note while one is held). MOTION: how restless it is; TONE: dark … bright.

| Type | What it is |
|---|---|
| FEEDBACK | a guitar amp howling: a distorted bed, two or three feedback tones that bloom, hold, jump to another harmonic and now and then swoop |
| SHRED | a harsh wall cut into random slices: white, rumble, crushed, buzz, scream, gaps |
| HOWL | a mic too near its speaker: one piercing tone that swells till it clips, jumps, beats, breaks off |
| HUM | a 50 Hz ground fault (TONE: round hum … spiky buzz); a loose jack touched now and then (MOTION) |
| CABLE | a bad lead: crackle, pops, a scratchy pot, and the whole sound cutting out (LEVEL: how deep) |
| STATIC | a radio between stations: fading hiss, whistles, tuning sweeps, almost-voices, crashes |
| SCRAPE | metal on metal: stick-slip strokes ringing a steel plate, sometimes a screech |
| MOTOR | a drill or grinder: whine, brushes, gear, rattle; bogs down and grinds, spins down and up |

LOOP (MIX page): the output, after the tape, fed back into the input through its own copy of the filter, like an
output patched into its own input. CUTOFF and RESONANCE choose where it howls; from about 60 it sustains on its
own, with no key held; a limiter in the loop keeps it loud but bounded. MIX: OSC is all three oscillators and the
sub (not the noise), NOISE the noise, TEXTURE the texture, LOOP the loop.

TAPE (FX, after FX CHAIN): always the very last thing, so the reverb tails and the loop go through it too.
SATURATE: tape compression; WOBBLE: wow and flutter; WEAR: an old tape losing its highs; DAMAGE: hiss, crinkle and
dropouts. Each at 0 is a straight wire. TEXTURE, LOOP and TAPE are saved with the sound.

REVERB (from NYMA): a big modulated space after the voice; SIZE all the way up FREEZEs it (what is in it rings on);
SHIMMER feeds its tail back an octave up. FX CHAIN ORDER puts DRIVE, the DELAYS and the REVERB in any of the six
orders (DRV>DLY>REV is 1.0's sound). REVERB MIX is also an LFO / RANDOM / ENV MOD target.

STEREO WIDTH: 0 % mono, 50 % as the delay pans place it, 100 % wider (the sides boosted plus a 10 ms Haas
offset). ENV MOD sends the envelope to any modulation target, positive or inverted; VELOCITY 0 % = every note
full level, 100 % = level follows how hard you play.

VOICES: MONO plays one note (last note wins, legato); 2–4 play chords, a new note taking a free voice or the
oldest. Each voice has its own oscillators, filter and envelope; noise, LFOs, drive and delays are shared. SPREAD
detunes the voices against each other (up to ±1 semitone); GLIDE slides each voice from its last note.

CLOCK ON + a MIDI clock coming in: LFO 1, LFO 2 and RANDOM rates become note divisions (8 BARS … 1/32, dotted and
triplets) and the delay times too (1/32 … 1/1); START restarts the LFOs on the beat. With no clock for 0.6 s they
go back to Hz and ms.

## MIDI

TRS MIDI IN (type A) and USB-MIDI, both at once. MIDI CH: OMNI or 1–16.

| Message | Does |
|---|---|
| Note on / off | plays (velocity per the VELOCITY setting) |
| Pitch bend | ± BEND semitones (0–24, default 2) |
| Program change 0–29 | factory preset 1–30; 30+ your saved sounds in list order |
| Clock, START | tempo for CLOCK sync; START restarts the LFOs |
| CC 16–19 | the current page's K1–K4 |
| CC 64 | sustain |
| CC 120, 123 | all sound / notes off |

Every parameter also has its own CC. With **CC OUT** on (MIDI page) turning a knob sends it (on MIDI CH, OMNI: 1),
so a DAW can record the moves.

| CC | Parameter | CC | Parameter | CC | Parameter |
|---|---|---|---|---|---|
| 1 | LFO 1 depth | 46–48 | LFO 1 rate, wave, target | 83 | ENV > filter |
| 5 | glide | 49–52 | LFO 2 rate, depth, wave, target | 84 | filter type |
| 20–23 | OSC 1 freq, wave, level, sub | 53–56 | RANDOM rate, depth, smooth, target | 85, 86 | decay, sustain |
| 24–27 | OSC 2 tune, wave, level, detune | 57–59 | ENV MOD target, amount, velocity | 87–89 | drive type, tone, mix |
| 28–31 | OSC 3 tune, wave, level, PW | 60–62 | voices, spread, width | 91 | delay wet/dry |
| 70–74 | drive, resonance, release, attack, cutoff | 75–78 | noise level, type, chaos, mix | 102–105 | DELAY 1 time, feedback, wobble, pan |
| 79–82 | FM, X-mod, ring, sync | 110–112 | X-feedback, delay tone, routing | 106–109 | DELAY 2 time, feedback, wobble, pan |
| 113–118 | REVERB size, tone, mod, mix, shimmer, FX order | 35–40 | MIX OSC; TEXTURE type, motion, tone, level; LOOP | 41–44 | TAPE saturate, wobble, wear, damage |

## Presets

Factory: 1 INDUSTRIAL DRONE · 2 METALLIC MACHINE · 3 BROKEN OSC · 4 FEEDBACK STORM · 5 DARK AMBIENT ·
6 DIGITAL COLLAPSE · 7 NOISE BURST · 8 RADIO INT · 9 SUBHARMONIC · 10 CHAOTIC MACHINE · 11 GHOST CHOIR ·
12 ACID TUNNEL (glide) · 13 BROKEN CHORDS · 14 FM BELLS ·
harsh noise: 15 STATIC WALL · 16 SHORTWAVE · 17 CIRCUIT BENT · 18 BUZZ GATE · 19 FEEDBACK WHISTLE · 20 HARSH WALL ·
texture, loop and tape: 21 AMP FEEDBACK · 22 NO INPUT · 23 DEAD RADIO · 24 GROUND LOOP · 25 DYING CABLE ·
26 STEEL SCRAPE · 27 POWER DRILL (keys set its speed) · 28 SHRED WALL · 29 HOWLROUND ·
blank start, the last one: 30 INIT (three oscillators on the note, 4 voices, filter open; no noise, modulation,
texture, loop, effects or tape).
They play up to four notes (chords, and four drone notes with PLAY), except the four where one voice belongs:
ACID TUNNEL (a gliding line), NOISE BURST, NO INPUT and POWER DRILL (MONO).
Power-on brings back the sound last chosen (the preset as stored, not unsaved edits) and the MIDI CH / BEND / CLOCK /
CC OUT settings (records appended to a sector at 0xF3000, written 3 s after a change). A sound changed since it loaded shows EDITED. User slots live in flash (two alternating
4 KiB sectors at 0xF0000, so a power cut during a save loses only that save); a save silences the audio for
~20 ms while the sector erases. The factory sounds use the drive and delays.

## Try it without hardware

Open <https://joakimeriksson.github.io/fm1-emu/>, choose to open a local package and pick `abyss.fwsc`.

## Build (macOS, Apple silicon)

Needs Python 3 with Pillow (`pip3 install Pillow`), Docker Desktop (the JieLi compiler is Linux x86-64), the
JieLi toolchain and three files of the AC79 SDK (see `build_mac.sh`). Then:

```
./build_mac.sh            # -> build/abyss.fwsc
```

Host DSP test (any C compiler): `cc -O2 -Ibuild/gen -Ifirmware/dsp host/render.c -o build/render && build/render build/wav`

## Your data and other firmwares

ABYSS keeps its user sounds, settings and boot log in flash 0xF0000–0xF3FFF (Felucca's area for a firmware's own
data). It does not read other firmwares' saved projects, and a firmware installed after it may use the same area,
so **back up first** (the rescue tool in `docs/INSTALL.md` saves the whole flash). If ABYSS finds data that is
not its own there, it starts its areas afresh.

## Install / recovery

See [docs/INSTALL.md](docs/INSTALL.md): installing, updating, going back to the official firmware, recovery, and
the boot log.

## Licence

GPL-3.0-only (it uses Felucca's build tools and update loader). felucca-bsp files keep MPL-2.0; the fonts (Rajdhani, Inter Tight) are OFL.
