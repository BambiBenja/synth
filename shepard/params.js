// Parameter table. `id` must match `Param` in src/synth.rs.
// `knob` is the controller knob (CC 20–27 on our keyboard) that moves the parameter.
// `cc` is a further MIDI controller that moves the parameter (0..127 maps onto the slider's range).
export const PARAMS = [
  { id: 0, key: 'center', knob: 20, label: 'Centre', group: 'Spectrum', min: 60, max: 4000, def: 500, log: true, unit: 'Hz', cc: 74,
    help: 'Peak of the fixed bell over log-frequency. Low = dark, high = bright.' },
  { id: 1, key: 'width', knob: 21, label: 'Width', group: 'Spectrum', min: 2, max: 12, def: 8, step: 0.1, unit: 'oct', cc: 71,
    help: 'How many octaves the bell spans. Wide = maximally ambiguous register; narrow = closer to an ordinary note.' },
  { id: 2, key: 'aweight', label: 'Loudness comp.', group: 'Spectrum', min: 0, max: 1, def: 0, step: 0.01, cc: 82,
    help: 'Inverse A-weighting: boosts partials the ear hears less well (mostly the low end).' },
  { id: 3, key: 'fifth', knob: 22, label: 'Fifth family', group: 'Partial families', min: 0, max: 1, def: 0, step: 0.01, cc: 76,
    help: 'Octave family at a pure fifth (3rd harmonic). Saw-like: 0.33. Around 0.25 fuses into the note.' },
  { id: 4, key: 'third', knob: 23, label: 'Third family', group: 'Partial families', min: 0, max: 1, def: 0, step: 0.01, cc: 77,
    help: 'Octave family at a pure major third (5th harmonic). Saw-like: 0.20.' },
  { id: 5, key: 'seventh', knob: 24, label: 'Seventh family', group: 'Partial families', min: 0, max: 1, def: 0, step: 0.01, cc: 78,
    help: 'Octave family at the natural seventh (7th harmonic). Saw-like: 0.14.' },
  { id: 6, key: 'formant', knob: 25, label: 'Formant amount', group: 'Formants', min: 0, max: 1, def: 0, step: 0.01, cc: 1,
    help: 'Blend in fixed vowel resonances (mod wheel).' },
  { id: 7, key: 'vowel', knob: 26, label: 'Vowel a·e·i·o·u', group: 'Formants', min: 0, max: 4, def: 0, step: 0.01, cc: 79,
    help: 'Morph between the vowels a, e, i, o, u.' },
  { id: 8, key: 'attack', label: 'Attack', group: 'Articulation', min: 0.002, max: 4, def: 0.02, log: true, unit: 's', cc: 73 },
  { id: 9, key: 'decay', label: 'Decay', group: 'Articulation', min: 0.01, max: 8, def: 0.6, log: true, unit: 's', cc: 75 },
  { id: 10, key: 'sustain', label: 'Sustain', group: 'Articulation', min: 0, max: 1, def: 0.7, step: 0.01, cc: 70 },
  { id: 11, key: 'release', label: 'Release', group: 'Articulation', min: 0.01, max: 10, def: 0.8, log: true, unit: 's', cc: 72 },
  { id: 12, key: 'damping', label: 'HF damping', group: 'Articulation', min: 0, max: 10, def: 0, step: 0.01, cc: 80,
    help: 'Higher partials die away faster, like a struck string (decay rate per second at 1 kHz).' },
  { id: 15, key: 'spin', knob: 27, label: 'Spin', group: 'Motion', min: -3, max: 3, def: 0, step: 0.01, unit: 'st/s', cc: 81,
    help: 'Continuously transposes everything: the endless Risset glissando. Double-click to reset.' },
  { id: 17, key: 'aftertouch', label: 'Aftertouch depth', group: 'Motion', min: 0, max: 2, def: 1, step: 0.01,
    help: 'How much pressure (aftertouch) boosts a note: gain × (1 + depth × pressure).' },
  { id: 16, key: 'bend', label: 'Bend range', group: 'Motion', min: 0, max: 12, def: 2, step: 1, unit: 'st' },
  { id: 13, key: 'reverb', label: 'Reverb', group: 'Output', min: 0, max: 1, def: 0.25, step: 0.01, cc: 91 },
  { id: 14, key: 'volume', label: 'Volume', group: 'Output', min: 0, max: 1, def: 0.7, step: 0.01, cc: 7 },
];

export const PRESETS = {
  'Classic Shepard': {},
  'Dark and narrow': { center: 180, width: 5 },
  'Organ mixture': { fifth: 0.25, center: 700, width: 7, attack: 0.03, release: 0.4 },
  'Folded saw': { fifth: 0.33, third: 0.2, seventh: 0.14, center: 900, width: 9 },
  'Vowel choir': { fifth: 0.33, third: 0.2, seventh: 0.14, formant: 0.85, vowel: 0, attack: 0.25, release: 1.5, reverb: 0.4 },
  'Struck bell': { fifth: 0.15, third: 0.12, attack: 0.002, decay: 3, sustain: 0, release: 2, damping: 2.5, center: 1200, width: 9 },
  'Endless rise': { width: 9, spin: 0.5, attack: 0.5, release: 3, reverb: 0.4 },
};

export const FAMILY_OFFSETS = [0, 7.01955, 3.863137, 9.688259];
