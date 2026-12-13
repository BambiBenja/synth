<picture><source media="(prefers-color-scheme: dark)" srcset="web/img/dubplate-logo-light.svg"><img src="assets/branding/dubplate-wrong-count.svg" width="420" alt="DUBPLATE"></picture>

# DUBPLATE

**Bass music firmware for the M-VAVE FM-1: a fork of [DARK-1](https://github.com/sparky480v/Dark-1) by Polystellarflow (GPL-3.0-only).**

DUBPLATE turns the FM-1 into a bass music groovebox. Eleven styles, each with ten factory pieces, in the order of a night
from dusk to dawn: ROOTS, GHOST, MINIMAL, GRIME, DRILL, HEAVY, FOOTWORK, BATTLE, ATMOS, UPDRAFT and DAYBREAK. Each style has its own drums, sub and bass, lead, plucks,
pads and percussion, its own phrasing, drops and breakdowns, and its own scene on the screen. The auto-DJ plays a set
by itself. FLIP and CHANGE move every part inside the style's range, so a piece keeps moving without leaving its
style. Each power-on presses a new record: the same piece grows its own way each time, and a saved piece replays
exactly. Play along on the keys and record into any part, the chords included, while the composer makes room for
you; or turn the composer off and build a piece from nothing while the auto-DJ arranges it.

The instrument underneath is DARK-1's, which is PERF-1's: the pages, buttons and knobs, the sequencer and tracks, the
effects and the project saves. DUBPLATE rewrites the music, the sounds, the screens and the controls on the Play and
Perform pages.

* **Play it in your browser:** <https://kylewerle.github.io/DUBPLATE/emu/>. It is the real engine compiled to
  WebAssembly.
* **Install it on an FM-1:** download `DUBPLATE-X.Y.fwsc` from the
  [latest release](https://github.com/KyleWerle/DUBPLATE/releases/latest) and flash it with the
  [installer page](https://kylewerle.github.io/DUBPLATE/install/). The package carries its own update loader, so you
  can go back to another firmware. Back up your saved pieces first: the installer page asks you to. DUBPLATE has been
  tested on one FM-1.
* **First ten minutes:** [docs/START-HERE.md](docs/START-HERE.md), one page.
* **Read the manual:** [docs/MANUAL.md](docs/MANUAL.md).
* **Build and test:** `tools/release.sh VERSION` makes the hardware package (the JieLi toolchain and SDK, see
  [BUILDING.md](BUILDING.md)). `web/emu/build_clang.sh` makes the browser version (clang with the wasm32 target).
  `tests/run_tests.sh` runs the tests.

## What is in the repository

* `firmware/` the FM-1 firmware: the engine (`src/dsp/`, DUBPLATE's own sections in `src/dsp/dubplate/`), the app
  and screens (`src/app/`), the platform layer.
* `web/` the browser version, the installer page and the editor.
* `docs/` the manual (its screenshots come from the firmware itself, in the simulator) and the changelog.
* `tests/` the automated tests and the scenarios in `tests/scenarios/`.
* `tools/` the build, package and install tools; `tools/measure`, `tools/sounds`, `tools/art` and `tools/dev` hold the
  tools the recipes in the `justfile` run: the mix measures, the sound pools, the screens' art and the A/B renders.
* `BUILDING.md` how to build the hardware package (JieLi's toolchain and SDK, on Linux or WSL).

## Licence

DUBPLATE is a fork of DARK-1 by Polystellarflow. DARK-1 is a fork of PERF-1 by deamonSLINKY, a fork of HYP-1 by
RedtailWorks, itself a fork of AMB-1 by Charles Vestal. The FM engine comes from Melodee by Kerem Kilic, and the
platform from Felucca by Leo Kuroshita (Hügelton Instruments). FM synthesis itself was invented by John Chowning.

GPL-3.0-only. See `LICENSE`, and `LICENSING.md` for every credit and notice.
