<img width="1456" height="720" alt="artihive-logo-640x320-byKHAV" src="https://github.com/user-attachments/assets/35a2a57f-775d-4690-bc15-717b30609ded" />


ARTIHIVE is user firmware for the M-Vave FM-1 and compatible SMK-37 family devices.

The firmware uses eight digital voices arranged into four pairs. Each pair has separate waveform and modulation-routing parameters.

The instrument supports two performance modes:

- DRONE — control of eight voices with individual pitch;
- POLY — chromatic polyphonic performance using the device keyboard.

ARTIHIVE includes:

- per-voice pitch control;
- per-voice fine tuning;
- waveform shaping;
- per-pair waveform symmetry control;
- six FM modulation structures;
- per-pair modulation source selection;
- four FM signal-shaping modes;
- two linked low-frequency oscillators;
- six HYPER LFO combination modes;
- stereo voice-position control;
- a dual-line modulation delay;
- self and cross delay modulation;
- delay modulation phase control;
- FREEZE;
- an arpeggiator;
- a step sequencer;
- ten STEP banks;
- MIDI Clock synchronisation;
- an internal tempo range of 30–300 BPM;
- DRIVE;
- BIT ROT;
- an output compressor;
- 13 factory presets;
- 24 user slots;
- morphing between user and factory presets;
- SMOOTH and SPLIT morphing modes;
- MIDI CC parameter control;
- USB MIDI and TRS MIDI Type-A;
- 12 interface colour themes;
- on-screen system information.

## Package identity

- Firmware version: `2.0.7`
- Package identity: `FM-1_9620`
- Target: M-VAVE FM-1 / JieLi AC791N
- License: GPL-3.0-only

## Verification

The release passed host integration tests, DSP tests, POLY allocation and envelope tests, MIDI and arpeggiator tests, update-loader and package checks, ASan/UBSan runs, target resource checks and a clean reproducible firmware rebuild.

Verify downloaded files with:

```sh
sha256sum -c SHA256SUMS
```
## Acknowledgements

ARTIHIVE was created by KHAV with development, documentation, testing, and release-preparation assistance from Arena.ai Agent Mode.

Artistically inspired by the experimental sound philosophy and hands-on approach of the SOMA Laboratory LYRA-8. ARTIHIVE is an independent project and is not affiliated with or endorsed by SOMA Laboratory. No SOMA software, firmware, schematics, branding, or other proprietary materials are used.

## License

ARTIHIVE is distributed under the **GNU General Public License v3.0 only**. See `LICENSE` for the full terms.

