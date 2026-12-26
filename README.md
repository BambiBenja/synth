# synth

Browser instruments written in Rust with [FunDSP](https://github.com/SamiPerttu/fundsp), compiled to
WebAssembly, run in an AudioWorklet and played over WebMIDI. Live at <https://synth.benja.at>.

## Layout

```
Cargo.toml              workspace: every crate in instruments/* is a member
instruments/<name>/     one crate per instrument
  src/                  Rust DSP, exported to wasm through a tiny C ABI (no wasm-bindgen)
  web/                  page, AudioWorklet processor and UI for that instrument
shared/web/             JS shared by all instruments (WebMIDI, computer/on-screen keyboard)
site/                   root index page, the WebMIDI test page and the FM-1 player (site/fm1/)
fm1/                    list of converted FM-1 firmwares for the player, the script that fetches them, and a
                        command-line runner that takes screenshots of them
build.sh                builds all instruments and assembles dist/
deploy.sh               builds from a clean main and pushes dist/ to the gh-pages branch
```

The `gh-pages` branch only holds built output (plus `CNAME` and `.nojekyll`, and `<name>-beta/` folders that a
branch publishes for testing with its own `deploy-beta.sh`; `deploy.sh` leaves those alone). Each instrument is served from
its own folder, e.g. `/shepard/`. Every gh-pages commit names the main commit it was built from.

## Building

Needs Rust with the `wasm32-unknown-unknown` target (`rustup target add wasm32-unknown-unknown`).

```sh
cargo test --workspace     # native unit tests
./build.sh                 # -> dist/
python3 -m http.server -d dist 8000   # then open http://localhost:8000/shepard/
./deploy.sh                # publish to gh-pages (main must be committed)
```

## Adding an instrument

Create `instruments/<name>/` with a `cdylib` crate named `<name>` and a `web/` folder whose `index.html`
loads `<name>.wasm`; `build.sh` picks it up automatically. Add a link to `site/index.html`.

## FM-1 screenshots from the command line

`fm1/screenshot.mjs` runs a converted FM-1 firmware in Node (22 or later, no packages, no browser), works its controls
from a list of steps and saves its 240 x 240 screen as PNG. Time is simulated, so it runs much faster than the real
thing and the same steps always give the same pictures.

```sh
fm1/screenshot.mjs --help      # all steps, controls and options
fm1/screenshot.mjs sloop -o shots -p print -x 2 \
  "shot tracks" "tap ENV" "shot env" "hold SAVE" "shot save-layer" release "tap SAVE+KEY5" "turn KNOB1 3"
fm1/screenshot.mjs sloop -s steps.txt -o shots --sheet overview   # steps from a file, plus one picture of all shots
```

`-p print` draws greys on white paper for black-and-white printing; a `.json` palette maps single colours (the step
`colors` lists those on the screen), and `--raw` saves the plain RGB565 pixels. `--state file.json` keeps what the
firmware saves from one run to the next. `fm1/runner.mjs` is the same as a module, for scripts that need more.

The firmwares come from a checkout of [fm1-firmwares](https://github.com/BambiBenja/fm1-firmwares) next to this
repository, or are downloaded when first used. The converted firmwares have no USB or battery, and the FM-1's top black
key (F#5) and MASTER volume cannot be reached.

## Instruments

- **shepard**: Shepard-tone instrument. Each note is a set of sine partials in every audible octave, with
  amplitudes from a fixed curve over log-frequency, so a note and its octave are the same sound and transposition
  is cyclic. Extra octave families at the pure fifth, major third and natural seventh, vowel formants,
  loudness compensation, ADSR, frequency-dependent damping and continuous "spin" (Risset glissando).
  Controls are on the page and on MIDI CCs (shown next to each control).
- **subtractive**: classic subtractive synth for learning how it works. Band-limited saw, pulse (variable width),
  sub-octave square and noise, with detune and drive, into a resonant state-variable filter (low/band/high-pass,
  12 or 24 dB/oct) moved by its own ADSR, key tracking, velocity and aftertouch, then an amplitude ADSR. The page
  is laid out as the signal path, with animated pictures: the raw waveform, the harmonics before and after the
  filter under the live filter curve, both envelopes with a dot following the last note, and a live oscilloscope.
- **fm1** (`site/fm1/`, no Rust): plays open-source FM-1 firmwares converted to VIBE FM `.wasm` by
  [The Firmware Hub](https://thefirmwarehub.com/convert/). The firmware runs in an AudioWorklet, its screen is sent
  only when it changes, and MIDI from a controller presses the FM-1's own keys, buttons and encoders (mapping with
  learn, kept in the browser) or goes to the firmware's MIDI input. `fm1/fetch.sh` (run by `build.sh`) downloads the
  firmwares listed in `fm1/firmwares.txt` and serves each one's LICENSE and complete source next to it.
  `fm1/local/<id>/` holds firmwares converted here with the hub's converter (MANIFOLD; see its
  SOURCE.tar.gz's CONVERTED-HERE.md).
  `coi-serviceworker.js` (MIT) makes the page cross-origin isolated, which the shared wasm memory needs.
