# BAP-1: boom bap for the M-VAVE FM-1

BAP-1 turns the M-VAVE FM-1 into an old-school hip-hop beat machine. It plays from the moment it is
switched on: sampled drums, a keys loop recorded into memory and chopped like a phrase off a record, an
upright bass, a horn hook. You shape it, write your own drum, bass and chop patterns, and arrange a song.

Made by **s1nka** ([s1nka.com](https://s1nka.com)).

![BAP-1 home screen](docs/img/bap1-home.png)

![BAP-1 screens: boot card, home, keys, bass line, drums, song, drum sequencer, bass sequencer, chop sequencer, FX](docs/img/bap1-screens.png)

*Screenshots from the simulator. Top row: boot card, home, Keys, Bass line, Drums. Bottom row: Song, drum
sequencer, bass sequencer, chop sequencer, FX menu.*

## Manual

**[Read the full manual](docs/MANUAL.md)**: every page and knob, the drum, bass and chop sequencers, song mode,
the FX menu, and all the holds and two-button shortcuts.

| Shortcut | What |
|---|---|
| Hold SEQ / ARP / ENV | Drum / bass / chop step sequencer |
| HOME + SELECT | Tempo from any page |
| SEL + ALGORITHM | Next sound of the part on screen (drum pages: the kit) |
| SEL + PRESETS | Change piece on the next bar |
| SEL + white key 1 to 6 | Drum pattern 1 to 6 |
| SEL + ENV | Play the part on screen by hand |
| SAVE tap / tap again / hold | Breakdown / build and drop / drop |
| GLO then SAVE (hold 1.5 s) | Store the piece (factory reset) |
| FX, then keys; SAVE + key | Effects while held; lock an effect |
| FX, then OCT- / OCT+ | Which instrument the effects hit |

## What it is a fork of

BAP-1 is a fork of [HYP-1](https://github.com/RustyPawz/fm1-HYP1) by RedtailWorks (RustyPawz), the
hypnotic techno firmware for the FM-1. HYP-1 is itself a fork of
[AMB-1](https://github.com/charlesvestal/fm1-amb) by Charles Vestal. The platform code (`base/`), the
update loader, the web installer, the browser emulator and the whole user interface framework are theirs.
HYP-1's original README is kept at [docs/HYP-1_README.md](docs/HYP-1_README.md).

BAP-1 is free and open source under the same licence, GPL-3.0-only (see [LICENSE](LICENSE) and
[LICENSING.md](LICENSING.md)).

## Status: read this before installing

| Item | State |
|---|---|
| Browser emulator | Works. All automated tests pass. |
| Real FM-1 hardware | **Not tested yet.** Nobody has run this build on a device. |
| Flash and memory fit | The GitHub build passes: the device image links and fits flash and RAM (the reverb was moved to 16-bit memory to make room for the 48 KB record). Not run on hardware. |
| Sound | Tuned by measurement only, not by ear on the device. |

## Install

Every push is built by GitHub Actions into the device package (`bap1-VERSION.fwsc`)
and a web installer: <https://sinka48.github.io/BAP-1/install/> (Chrome or Edge, FM-1 on USB).
The emulator runs in the browser: <https://sinka48.github.io/BAP-1/emu/>.

Install at your own risk. The web installer can put M-VAVE's own firmware back, and an FM-1 that fails to
start twice comes up in a safe mode the installer can reach.

## What BAP-1 adds to HYP-1

| Area | What |
|---|---|
| Pieces | 20 starting pieces (01 to 20), each with its own tempo, key, sounds, feel and six drum patterns; each can be saved over and reset |
| Drums | Real sampled kit (8 kits), per-part swing, fixed "Dilla" shifts per part, group compression, kick sub, clap layer |
| Sample | The keys loop is played once into RAM (8-bit, pitched up), then slowed and struck in 8 slices; reverse, octave and alternate-pitch chops |
| Instruments | Keys: Wurlitzer, piano, guitar, strings, marimba. Hook: trumpet, flute, trombone, pizzicato. Bass: upright, filtered from the sample, sine |
| Feel | Producer presets (Dilla, Premier, Pete Rock, RZA, Madlib) that set swing, lag, bass and sampler |
| Editing | Drum sequencer (hold SEQ), bass step sequencer (hold ARP), chop step sequencer (hold ENV) |
| Song mode | Eight slots: Intro, Verse, Hook, Break, Drop, Outro, each with its drum pattern and length (HOME twice) |
| Dust | Sampler character: SP-1200, S950, MPC60 or clean |
| FX | Punch-in effects on the whole mix or on one instrument (drums, keys, bass or hook) |
| Look | The "Pads" theme: a pad machine face with sixteen pads for the bar's steps; HYP-1's five themes are still there |

## Pages

| Button | Pages |
|---|---|
| HOME | Tempo, Song |
| ENV | Keys, Chords, Sample (hold: Chop seq) |
| LFO | Hook, Hook env |
| ARP | Bass, Bass line, Bass tone (hold: Bass seq) |
| SEQ | Drums, Kit, Drum drift, Drum mix (hold: drum sequencer) |
| GLO | Global, Dust, Feel, Tricks |
| FX | Punch-in effects on the keys |

## Samples and credits

All samples are free to redistribute. Full lists are in [assets/drums/README.md](assets/drums/README.md)
and [assets/insts/README.md](assets/insts/README.md).

| Sound | Source | Licence |
|---|---|---|
| Wurlitzer electric piano | Greg Sullivan E-Pianos | CC BY 3.0 |
| Piano, trumpet, flute, trombone, cello section, marimba, violin | VSCO 2 Community Edition, Versilian Studios | CC0 1.0 |
| Drums, guitar, upright bass | Karoryfer Samples | CC0 1.0 |

## Building

See [BUILDING.md](BUILDING.md). `./build.sh --host` builds the simulator, `./build.sh --web` the browser
emulator, `tests/run_tests.sh` runs the tests. The device firmware (`.fwsc`) needs JieLi's toolchain; the
GitHub Actions workflow in this repository builds it on every push to `main`.

The other folders (`lof1/`, `eco1/`, `grav1/`, `cty1/`, `bit1/`, `acd1/`, `rtm8/`, `open1/`) are
RedtailWorks' other firmwares, unchanged from upstream.
