# SEBASTIAN — Bradbury Apartments Instruments

Firmware pour le **M-VAVE FM-1** : un polysynthé hybride binaural, portage embarqué du plugin Sebastian.

- 6 voix binaurales (12 moteurs) ou 12 voix mono ; Poly, Mono legato, Unisson 2 / 4 / 6
- DDS 1 : 16 tables d'onde à mips (sans repliement), morphing, pile **Super** de 7 oscillateurs
- DDS 2 : PolyBLEP (dent de scie, impulsion PWM, triangle, bruit), sync, modulation croisée et en anneau
- passe-haut 12 dB, ladder 24 dB à rétroaction sans délai (TPT) avec saturation
- 2 enveloppes, LFO 1 par voix (délai, fondu, déphasage entre les oreilles), LFO 2 global, dérive, glide
- drive, chorus I / II / I+II, délai stéréo 600 ms ping-pong, limiteur doux
- les deux cœurs du FM-1 se partagent les voix ; les voix suivent la charge du processeur
- 20 sons d'usine (RBATTY, RACHAEL, GAFF, PRIS, TYRELL, KOWALSKI, CHEW, BRADBURY…), 64 emplacements utilisateur ;
  MIDI USB, TRS et Bluetooth (réception sur tous les canaux ou sur un seul : VOICE > SYSTEM > MIDI IN)
- accord et arpège par son : 14 voicings dont VANGELIS et VANGEL 2, ton accord appris (USER), strum
- arpégiateur (5 modes), séquenceur 16 pas avec enregistrement pas à pas, horloge interne ou MIDI
- intro animée, thème sombre ou clair, processeur 360 ou 396 MHz au choix

**Installer** : <https://choom-engineering.github.io/JFM-SEBASTIAN/install/> (Chrome ou Edge, FM-1 en USB),
une fois la première version publiée. Le [manuel](app/docs/MANUAL.md).

## Construire

Chaque push sur `main` est testé et compilé par GitHub Actions ; le `.fwsc` est dans les artefacts du run.
Changer le fichier `VERSION` sur `main` publie la version : tag, release avec le `.fwsc`, et le site (installateur, émulateur navigateur, manuel).

En local :

```sh
git clone --recursive https://github.com/Choom-engineering/JFM-SEBASTIAN && cd JFM-SEBASTIAN
pip3 install Pillow fonttools
sh tools/engine_test.sh                                  # le moteur seul : WAV, niveaux, clics, coût
python3 base/tools/build.py app --host                   # le simulateur de fm1-base, puis son scénario :
app/build/host/sebastian_host app/tests/basic.txt app/build/host
sh base/tools/setup_toolchain.sh --only jieli,ac79-sdk   # la chaîne JieLi (Docker sur macOS)
python3 base/tools/build.py app                          # app/build/sebastian.fwsc
```

## Organisation

```
app/app.c, app.h        le panneau, l'écran, les presets, le MIDI (build unitaire de fm1-base)
app/dsp/                le moteur (C99, float) : seb_engine, seb_params, seb_presets
app/fm1.toml            la configuration du build
app/tests/basic.txt     le scénario du simulateur
tools/engine_test.*     le test du moteur seul
tools/make_logo.py      le logo (Syncopate) -> app/logo.h
base/                   fm1-base (sous-module, MPL-2.0), avec felucca-bsp
```

## Données enregistrées

Sebastian garde ses réglages et le son courant dans l'objet de réglages de Felucca (0xFC000) et ses 64 sons
utilisateur dans la zone de données (0xD0000–0xD5FFF et 0xD8000–0xD9FFF). Il ne lit pas les projets d'autres
firmwares ; un autre firmware qui écrit à ces adresses peut effacer les sons utilisateur de Sebastian, et
inversement. Les sons des versions 0.1 à 0.3 sont repris automatiquement.

*Saved data: settings in Felucca's settings object (0xFC000), the 64 user sounds at 0xD0000–0xD5FFF and
0xD8000–0xD9FFF. Sebastian does not read other firmwares' projects; one writing there may overwrite its user sounds,
and the other way round.*

## Licences

Le code de Sebastian est sous licence MIT. fm1-base et felucca-bsp sont sous MPL-2.0 (non modifiés, en
sous-module). Syncopate est sous licence Apache 2.0 (`tools/assets`). M-VAVE et FM-1 sont des marques de leurs
propriétaires ; Sebastian n'est pas affilié à M-VAVE.
