# Rick Wright

Rick Wright, by Arctecto.  
Originally forked from [OberVave](https://github.com/zvenson/obervave) 3.6.1 by zvenson.

**An open firmware for the M-VAVE FM-1 after the keyboards of Richard Wright.** A non-commercial tribute,
GPL-3.0-only.

Status: **0.15.** The instrument - voices, effects, mixer, loops, storage, pages - is Rick
Wright's own code; it runs on the platform it was forked with (hardware layer, loader, USB, MIDI, display driver,
updater, build tools, host simulator), credited in [LICENSING.md](LICENSING.md).

## The instrument

- **Four tracks, one engine each**, sharing eight voices: `POLY` (a two-oscillator polyphonic voice: saw / pulse,
  sync, cross-modulation, a 24 dB ladder or a 12 dB multimode filter, two envelopes, an LFO; `firmware/src/rw_poly.h`
  on `rw_dsp.h`), `LEAD` (three oscillators, the ladder, glide, feedback; `rw_lead.h`), `STRINGS` (a divide-down
  string ensemble, every held key sounds, with an ensemble chorus, a tone filter, brightness, drive and two
  registers that can be detuned; `rw_strings.h`) and `DRUMS` (five kits of sixteen
  synthesized drums, no samples; `rw_drums.h`).
- **A sound is 68 values** in their units (`rw_params.h`): dB, ms, Hz, semitones, percent. The factory bank is a
  text file, `firmware/bank/factory.txt`: 48 programs named after Pink Floyd songs and ten drum kits (1-24 BANK 1 /
  DAWN, 25-48 BANK 2 / PRISM, 49-58 BANK 3 / BEAT, 59-99 BANK 4 / USER).
- **Effects per program** (`rw_fx.h`): chorus, a tape echo, a room reverb; a drive send in the mixer; a look-ahead
  limiter at the output; the master's filter, drive and compressor.
- **A mixer** (`rw_mix.h`): level, pan and four sends per track.
- **Loops, not steps** (`rw_seq.h`): each track holds one loop of 1 - 16 bars, recorded as played and stacked pass
  over pass, with undo, a quantize amount applied when a pass is merged, a note fixer and a library of eight entries
  per track. A MIDI clock is followed.
- **Scale, chords and tunings** (`rw_scale.h`), an arpeggiator per track, MIDI in and out over USB, MIDI in on the TRS jack, and USB audio to the computer.
- **The screen** (`rw_ui.h`, `rw_curves.h`, `rw_scene.h`): black, cream values, one colour per engine; the play page
  with a prism whose rays follow the output; edit pages with the sound's actual curves - envelope, filter response,
  LFO, glide, waves, echo repeats, reverb tail - drawn large; a preset browser that previews under the keys.
- **A render meter** on the GLOBAL page: the audio interrupt's time as a share of its 5,804 us block.

## The panel

One page to print: [docs/cheatsheet.pdf](docs/cheatsheet.pdf) (A4 landscape; the source is docs/cheatsheet.html).

| Control | What it does |
|---|---|
| **HOME** | the play page; again: the mixer (SELECT: its row). Held, with a black key: OP1 the track's HOLD, OP2 / OP3 mute / solo the loop's selected layer, OP6 the click, MONO / POLY the play mode; no key sounds meanwhile |
| **SELECT** | the track under the keys, A - D |
| **ALGORITHM** | play page: the four sets of knobs (PLAY and three more, per engine); edit pages: the next / previous page |
| **PRESETS** | the browser: the sound is heard at once; SEL keeps it, HOME takes it back, SELECT changes bank |
| **KNOB 1 - 4** | the page's four values |
| **EDIT / ENV / LFO / FX** | the sound's pages: ENGINE, OSC 1, OSC 2, VOICE, OSC MOD, FILTER, FILTER + / FILTER ENV, AMP ENV / LFO, LFO DEST, LFO + / ECHO, REVERB, CHORUS |
| **ARP** | the arpeggiator's page; there ARP switches it, SEL holds the keys |
| **GLO** | OUTPUT, GLOBAL, CLOCK, SCALE, DRIVE |
| **SAVE** | store the sound in the user's bank (a place, a name; SAVE again) |
| **SEQ** | the loops: PHRASE, again PLAY OVER |
| **PLAY / REC** | start and stop; arm a pass on the live track, end it. REC held 1 s: the last pass taken back; PLAY + REC held 1.5 s: every loop and the tempo cleared |
| **OCT** | the keys an octave down / up |

On the loops' pages: KNOB 1 - 4 mute the four loops, SEL opens the loop picker (a library entry starts on the next
bar line), EDIT is LOOP SET (length, count-in), again FEEL (grid, quantize amount), held LOOP TOOLS (UNDO PASS,
LAYERS, CLEAR LOOP, FIX NOTES, LOOP LIBRARY), GLO the tempo, SAVE the library. Every pass is a layer of its loop
(16 at most): LAYERS mutes (K1), solos (K2) or deletes (SEL) one.

LOOP SET's first length is FREE, and it is where a new loop starts: the first loop of a session then begins on the first note and ends at REC, with
no click and no count, and the tempo becomes the loop's (1, 2, 4, 8 or 16 bars, whichever puts it between 77.5 and
155 BPM). Later FREE loops begin on a bar line and end, at REC, on the nearest one.

The buttons glow dim so their names read in the dark, the one in use bright. The black keys printed OP1, OP2, OP3, OP6,
MONO and POLY glow for the track's HOLD, the selected layer muted or soloed, the click on, and how the sound is
played; held HOME shows only these.

## Storage and updates

Its own package identity (`FM-1_43XY`; this build `FM-1_4313`) and its own storage formats. Programs, patterns and
settings of Rick Wright 0.2 - 0.7 are converted the first time 0.8 or later starts (a pattern's steps become a loop of notes).
Data saved by other firmwares is not read: each region starts empty and is overwritten at the first save.

**Backup over USB**: open `tools/rw_backup.html` in Chrome or Edge with the FM-1 on USB (the page uses Web MIDI and
talks to nothing but the instrument and a file). SAVE A BACKUP reads the settings, the user's programs, the session
and the loop library into one `.rwbackup` file; WRITE A BACKUP BACK puts such a file on the instrument, which shows
RESTORING and starts again by itself. Stop the transport first. The protocol is in `firmware/src/rw_backup.h`.

## Build and run

```
tests/run_host.sh                                   # the instrument on a computer: sound as WAV, screens as PNG
tools/build.py --release 0.15 --sdk <AC79 SDK>       # the device package: build/rick-wright-0.15.fwsc
```

The toolchain is JieLi's pi32v2 clang (`tools/get_toolchain.sh`); the package needs three files of the AC79 SDK
(`tools/fm1pkg_make.py` says which). The tables and the bank are generated: `tools/rw_tables.py`, `tools/rw_bank.py`,
`tools/rw_migrate.py`. The backup's tests: `tests/rw_backup_test.c` (the firmware's side against a pretend flash)
and `node tests/rw_backup_page_test.mjs` (the page's side against a pretend instrument).

## Credits and licence

GPL-3.0-only: `LICENSE`, and [LICENSING.md](LICENSING.md) for who made what. This is a fan's tribute; it is not
affiliated with Pink Floyd, the estate of Richard Wright, M-VAVE or any maker of the instruments it is inspired by,
and their names are used only to say what a sound is after.
