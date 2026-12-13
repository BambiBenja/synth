# Analog Summer — FM-1 firmware

A fork of [SPAMPY](https://github.com/Spampy-Droid/SPAMPY-0.0-r949) (custom M-VAVE FM-1 firmware, itself
based on Felucca/Sloop) that shows the **Analog Summer** logo on startup. Everything else — engines,
presets, scenes, effects, games — is SPAMPY as of upstream `main` (`36200a3`).

![Boot splash as drawn on the FM-1 LCD](assets/boot/analog_summer_lcd_preview.png)

## What changed

| File | Change |
| --- | --- |
| `assets/boot/analog_summer.jpg` | the source artwork |
| `tools/gen_analog_summer_splash.py` | converts any image into the 240×240, 16-colour RLE boot splash (fits a byte budget), plus the hand-traced car outline the visualiser rocks |
| `firmware/src/analog_summer.h` | the generated splash, included straight from the source tree so every build (including the VIBE FM converter) gets it (12,986 B — the same flash cost as SPAMPY's 12,967 B artwork) |
| `tools/build.py` | package identity `FM-1_975` (release builds `FM-1_976`) so it installs over SPAMPY r949 (`FM-1_949`) |
| `firmware/src/ui_vis.c` | the OSCILLOSCOPE visualiser (the VST's first screen) shows the artwork instead of SPAMPY's Miami scene, animated to the music: the floor grid scrolls a line a beat, the neon lifts on the kick, the sun drifts with the mix, the car rocks once every two beats, and while playing a white shimmer crosses the wordmark once every 4 bars |
| `firmware/src/splash.c`, `main.c` | a white shimmer crosses the wordmark during the 0.9 s boot hold; no "SPAMPY 0.0" signature over the picture; the text fallback (used only if the flash overflows) reads ANALOG / SUMMER |

To change the logo, replace the image and regenerate:

```sh
python3 tools/gen_analog_summer_splash.py assets/boot/analog_summer.jpg firmware/src/analog_summer.h \
    --preview assets/boot/analog_summer_lcd_preview.png
```

## Build and install

See [BUILDING.md](BUILDING.md): `./build.sh` (JieLi toolchain, AC79 SDK, Docker on macOS) makes
`build/felucca.fwsc`; install with `python3 tools/fm1_install.py build/felucca.fwsc` or the web installer.
Installing firmware is at your own risk; recovery needs
[FM-1-transporter](https://github.com/kurogedelic/FM-1-transporter).

## Credits and licence

GPL-3.0-only, as upstream. Based on SPAMPY by Spampy-Droid and Felucca/Sloop by Hügelton Instruments and
contributors — see `LICENSE`, `LICENSING.md` and `LICENSES/`.
