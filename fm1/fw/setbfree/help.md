# B3 ORGAN for the M-VAVE FM-1

**A Hammond B3 tonewheel organ for the M-VAVE FM-1, modelled on [setBfree](https://github.com/pantherb/setBfree).**
91 tonewheels, nine drawbars, key click, vibrato and chorus, percussion, overdrive, reverb and a Leslie with
horn and drum, all in integer arithmetic on the FM-1's JieLi AC791N (no FPU, no 64-bit division).

<p align="center"><img src="docs/screens.png" width="720" alt="The three screens: upper, lower and pedal manual (the pedal screen also shows the load and the MIDI input)"></p>

The organ follows setBfree wherever that is practical: its tonewheel gear ratios, the tapering and the crosstalk
between wheels from its compiled play matrix, key click and key compression, the vibrato scanner, the reverb, the
Leslie, its factory programs (`default.pgm`) and its MIDI controller numbers. Where a number could be measured against
the real thing (setBfree on a computer, or a recording of its LV2 plug-in), it was; the host tests check them on every
build.

**Try it in the browser:** [r-jeb.github.io/setBfree-fm1/play](https://r-jeb.github.io/setBfree-fm1/play/), the same engine as WebAssembly (`web/`, rebuilt with `web/build.sh`; `docs/play/index.html` is a copy of `web/index.html`).

**Install it from the browser:** [r-jeb.github.io/setBfree-fm1](https://r-jeb.github.io/setBfree-fm1/) (Chrome or Edge, the FM-1 on USB), with the screens and the controls explained.

**Edit it from the browser:** [r-jeb.github.io/setBfree-fm1/editor](https://r-jeb.github.io/setBfree-fm1/editor/) (Chrome or Edge, the FM-1 on USB): drawbars, vibrato, percussion, overdrive with its character, Leslie, reverb, and your own programs 112 to 127. Reading the FM-1, storing programs, the extended parameters and the backup need firmware 0.5.

> **Status:** 0.7.2, tested on an FM-1 (0.4 on one with the older flash chip, Puya P25Q80, and on one with the newer one, UC25HQ80). What changed in each release: [CHANGELOG.md](CHANGELOG.md). Please report what sounds different from setBfree.

> **Also for the M-Vave SMK-37 (Pro, Elite, MKE-P37), experimental:** the same organ on the 37-key keyboard, with its
> pads as drawbars, its faders, wheels and knobs, MIDI out. Tested on an SMK-37 Elite by a user and in an emulator: see
> [README_SMK37.md](README_SMK37.md), and please report how it goes if you try it.

## What you get

| | |
| --- | --- |
| **Tonewheels** | 91 wheels with setBfree's 60 Hz gear ratios, nine drawbars, setBfree's tapering (-10 to +7 dB per key and drawbar) and wheel-to-wheel leakage down to -60 dB. Only the wheels that sound are computed (about 27 µs each). |
| **Key click, key compression** | setBfree's attack click (eight random envelopes) and the gain drop when many keys are held (1.2 dB for 2 keys, to 9 dB for 61). |
| **Vibrato and chorus** | V1 to V3 and C1 to C3 as setBfree's scanner (a sine-swinging delay at 7.25 Hz); matches a setBfree recording in pitch swing (14.8 cents) and to within half a dB in ripple. |
| **Percussion** | 2nd or 3rd harmonic, slow or fast decay, soft or normal, level and decay as setBfree's tone generator (within 0.4 dB), and its key click: setBfree differentiates the percussion bus with the key's attack envelope, so the bouncing attack comes out as a click. |
| **Overdrive** | setBfree's own preamp model: biased transfer curve between two bass filters, feedback, sag; a drive control (setBfree's `overdrive.inputgain`, 21 steps of 1.5 dB, 12 sounds like setBfree's default, measured against setBfree on a Raspberry Pi) with a fixed soft character (`overdrive.character` 16); the output follows the drive, so on and off are about equally loud. |
| **Two cores, limiter** | The tonewheels run on both processor cores of the FM-1 (even and odd wheels, identical to one core bit for bit); a gain limiter keeps the wheels' sum and the output below full scale (distortion -62 dB), so many keys at full swell do not clip. See [docs/DUAL_CORE.md](docs/DUAL_CORE.md). |
| **Battery** | A four-bar cell at the bottom right of the screen; a bolt instead when a USB host has the FM-1. |
| **Reverb** | setBfree's reverb (combs and all-passes), amount on KNOB 4 or CC 91; impulse response within -45 dB of setBfree's. |
| **Leslie** | setBfree's rotary model: horn and drum with Doppler, horn directivity, reflections, stop / slow / fast with acceleration and braking; the stopped state matches setBfree's to about -40 dB. |
| **Equalizer** | After the Leslie: bass shelf 20 to 200 Hz, middle peak 250 Hz to 3.1 kHz, treble shelf 4 to 8 kHz, each ±9 dB. The levels on the pedal screen (SELECT past the pedal drawbars, ALGORITHM) or in the web editor (Tone & Reverb), the frequencies in the web editor; kept with the settings. Flat costs nothing. |
| **Programs** | All 110 programs of setBfree's `default.pgm` (registrations and switch settings), by the PRESETS knob or MIDI program change; 16 of your own (112 to 127), stored with the web editor. |
| **Manuals** | Upper (MIDI channel 1, with percussion), lower (channel 2, its own drawbars and vibrato switch) and pedal (channel 3, 16' and 8' only, no vibrato or percussion); setBfree's wiring and tapering for all three. |
| **MIDI** | USB and the TRS jack, channels 1 to 3 as above (other channels play the upper manual), setBfree's default controller numbers (drawbars 70 to 78 follow the channel, swell 7 / 11, Leslie 1 / 64, vibrato 31 / 92, percussion 66 / 80 to 83, overdrive 65 / 93, reverb 91). |
| **USB audio, updates, rescue** | The platform underneath (Felucca, SLOOP, Dinghy): updates over USB through the [FM-1 Firmware Hub](https://fm1.designburgapps.com), a USB rescue (hold **OCT-** while switching on), a crash screen, and the FM-1 as a stereo USB audio input for recording. |

## Measured against a Raspberry Pi running setBfree

The sound was compared with recordings of the same notes on a Raspberry Pi (setBfree LV2, 48 kHz): one drawbar at 8, Leslie stopped, the
rest off, and every effect on its own. Where the two differed the engine was changed until they agreed:

| | Raspberry Pi | This firmware |
| --- | --- | --- |
| Chorus C3, pitch swing (F4, C5, F5) | 14.8 cents | 14.8 cents (13.1 before: the delay is a sine and the mix 1/sqrt(2), as setBfree's) |
| Chorus C3, level ripple (F4, C5, F5) | 0.9 / 2.5 / 3.8 dB | 0.9 / 2.3 / 3.8 dB |
| Percussion decay (3rd, slow) | -42 dB per second | -41 dB per second (the plug-in's 0.9999 per sample, at 44.1 kHz: it is scaled) |
| Percussion level, 3rd and 2nd, soft and normal | | within 0.4 dB of setBfree's tone generator |
| Percussion click (2 to 8 kHz, first 10 ms, 3rd) | 15 dB above the tone after it | 16 dB (6 dB before: the key's attack was not differentiated) |
| Overdrive until 0.3 (nine character steps), level of each step against overdrive off (F4 and F4/A4/C5, 0 / 16 / 32 / 48 / 64 / 79 / 95 / 111 / 127) | -2.7 / -12.5 / -17 / -10 / -2.3 / -0.2 / +1.7 / +4.1 / +6.5 dB | within 0.6 dB on F4, 1.4 dB on the chord (a soft clip before: the steps rose evenly and character 0 was not quieter than off) |
| Reverb tails, mix 7 / 15 / 31 / 63 | | within 1 dB; the dip and the jump when a held F4 is released are setBfree's own (comb cancellation) |
| Leslie, stop to slow to stop to fast | slow 0.5 to 0.9 Hz, fast 5.5 Hz after 10 s | slow 0.5 to 0.8 Hz, fast 5.4 Hz after 10 s, the same acceleration |

What stays different: the stopped Leslie has a random angle after each stop (as setBfree's), so levels of single notes differ from
recording to recording by up to 10 dB or more, and the Raspberry Pi has more energy above 2 kHz in a held note (the 12th harmonic at
4190 Hz is 8 dB louder there). The details and the scripts' results are in [README_ORGAN.md](README_ORGAN.md).

## Controls

| Control | What it does |
| --- | --- |
| Keys F3 to G5, **OCT-** / **OCT+** | Play the manual **REC** chose; shift the octave |
| **REC** | The FM-1's own keys play the upper manual, the lower manual or the pedal (shown as `KEYS UPPER` and so on on every screen) |
| **KNOB 1** | Screen: 1 upper, 2 lower, 3 pedal, 4 test values (load of each stage, level of the wheels, limiter, output, MIDI) |
| **SELECT** knob / **ALGORITHM** knob | Choose a drawbar / set its level 0 to 8, on the manual of the screen (the pedal has two: 16' and 8') |
| **PRESETS** knob | Step through setBfree's registrations (e.g. 5 Standard B, 11 Brian Auger 3rd, 15 Booker T, 104 Jimmy Smith; they set the upper manual), then your own 112 to 127 (all three manuals and the effects) |
| **KNOB 2** | Vibrato / chorus type V1, C1, V2, C2, V3, C3 |
| **KNOB 3** | Overdrive drive (0 to 20; 12 sounds like setBfree) |
| **KNOB 4** | Reverb amount (0 to 127), in doubling steps: 0, 1, 2, 4, 8, 16, 32, 64, 127 |
| **FX** | Vibrato / chorus on or off for the manual of the screen (upper on screen 1, lower on screen 2) |
| **LFO** | Leslie: stop, slow, fast |
| **SEL** | Overdrive on / off |
| **ENV**, **ARP**, **SEQ**, **PLAY** | Percussion on / off, 2nd / 3rd, fast / slow, soft / normal (screen 1: percussion belongs to the upper manual) |
| **SAVE** | Store the sound in one of your programs 112 .. 127: SAVE, PRESETS picks the slot (it starts on the program playing if it is one of yours, else on the first free one), SAVE again stores; any other button, or 5 s, cancels. A slot keeps its name, a free one is called USER 112 ..; rename in the editor. The equalizer is not part of a program |
| **EDIT** | Free |

The screen has three pages, each with the drawbars of its manual as bars and the other two manuals' values above and below; the switches, the
knob values, the program and the battery are on all three. Page 4 has the test values: the load of the audio block and of each stage, the
cores, the limiters, MIDI. After switching on, and after a minute without input, the logo shows (a screen saver: the first knob or button
only brings back page 1); during an install it shows the progress under the logo. Vibrato / chorus is on the upper manual, the lower manual or both, through one scanner as in setBfree; the
pedal and the percussion never go through it.

**Battery:** the cell at the bottom right of the screen has four bars (the factory firmware's three steps, 531 / 561 / 591 on the 10-bit
reading of the battery divider, and a fourth at 621; about 3.4 / 3.6 / 3.8 / 4.0 V). One bar is red, an empty cell has a red outline. A bolt in its
place means a USB host has the FM-1 (a charger alone cannot be told from the battery: the FM-1 has no charger line). It is read every 2 s
and smoothed over about 8 s; a bar comes back only 3 counts above its step.

Page 4 shows the load of the audio block: it must stay under 5800 µs; with everything on it is around 4000 µs on an FM-1. The whole list of MIDI controllers, programs and the details
of each part are in **[README_ORGAN.md](README_ORGAN.md)**.

## Install

1. Get `b3organ-<version>.fwsc` from the **Releases** page (or, for a development build, from the Actions tab: the
   run, **Artifacts**, `firmware`).
2. Install it over USB with `python3 tools/fm1_install.py b3organ-<version>.fwsc`, or with the
   [FM-1 Firmware Hub](https://fm1.designburgapps.com) in Chrome or Edge. Back to the official firmware or to another
   one from the hub at any time.
3. The version shows top left (`B3 ORGAN v0.5.1`; builds that are not releases show `d` and four digits of the commit).

Installing firmware is at your own risk. If something goes wrong, hold **OCT-** while switching on: the USB rescue.

## Try it without an FM-1

- **Web emulator:** [web/index.html](web/index.html) is the same organ engine compiled to WebAssembly: open it in a
  browser (Chrome, Edge, Firefox) and play with the keyboard or a MIDI keyboard. Drawbars, Leslie, reverb and the rest are on the page.
- **Host mode:** `tests/run_host.sh` runs the firmware on your computer and writes a WAV and screenshots.
- **Tests:** `cc -O1 -Ifirmware/src -Itests -o build/organ_test tests/organ_test.c -lm && build/organ_test` compares
  the levels of every key and drawbar, key click, key compression, reverb and Leslie with setBfree.

## Build it yourself

You need Linux on x86-64 (or macOS / Windows with Docker or WSL), Python 3 with Pillow, the JieLi toolchain and three
files of the JieLi AC79 SDK:

```sh
pip3 install Pillow mido python-rtmidi
tools/get_toolchain.sh                      # JieLi's clang for the chip, to ~/.jieli/toolchain
git clone --depth 1 --branch AC79NN_SDK_V1.2.1_2023-12-13 \
    https://gitee.com/Jieli-Tech/fw-AC79_AIoT_SDK.git ~/fw-AC79_AIoT_SDK
./build.sh                                  # -> build/b3organ.fwsc (fails on what would brick the FM-1)
python3 tools/fm1_install.py build/b3organ.fwsc
```

A push to GitHub also builds it (Actions). A tag `vX.Y` makes the release: the FM-1 Firmware Hub's shared workflow
([zvenson/fm1-build](https://github.com/zvenson/fm1-build)) builds the package from that commit, runs the tests, signs a
build attestation and attaches the package and `SHA256SUMS`. Check a package with
`gh attestation verify b3organ-X.Y.fwsc --repo R-Jeb/setBfree-fm1 --signer-workflow zvenson/fm1-build/.github/workflows/build.yml`.

## How it is built

```
firmware/src/organ_core.h     the engine: wheels, key click, vibrato, overdrive, programs, MIDI controllers
firmware/src/organ_fx.h       reverb and Leslie
firmware/src/dinghy.c         the screen, the panel, the settings
firmware/src/organ_*.h        tables generated from setBfree's data (tools/gen_*.py, data/)
firmware/src/platform.c, hal/ the plumbing (boot, USB, updates, audio): Felucca's platform, as SLOOP carries it
tests/                        host tests against setBfree's own numbers
web/                          the engine as WebAssembly, with a page to play it
```

The numbers come from setBfree itself: `tools/dump_contrib.c` and `tools/dump_whirl.c` dump its play matrix and its
Leslie tables from its source, the Python scripts turn them into the headers. [docs/](docs/) has the platform's notes
(the chip's rules, the API, how to make a release).

## Credits and license

GPL-3.0-only. The organ's behaviour, tables and programs are derived from **[setBfree](https://github.com/pantherb/setBfree)**
(Fredrik Kilander, Will Panther, Robin Gareus and contributors, GPL-2.0-or-later). The platform is **[Felucca](https://github.com/hugelton/Felucca)**
by Leo Kuroshita (Hügelton Instruments) with the changes of **[SLOOP](https://github.com/isod89/sloop-fm1)** (isod89),
brought into this project through **[Dinghy](https://github.com/zvenson/dinghy)** by zvenson, the smallest firmware to start from.
Details and third-party parts in [LICENSING.md](LICENSING.md).

M-VAVE and FM-1 are trademarks of their owners; this project is not affiliated with them.
