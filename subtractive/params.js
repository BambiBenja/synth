// Parameter table. `id` must match `Param` in src/synth.rs.
// `knob` is the controller knob (CC 20–27 on our keyboard) that moves the parameter.
// `cc` is a further MIDI controller that moves the parameter (0..127 maps onto the slider's range); `cc2` is a second one.
// `options` makes the control a set of buttons instead of a slider.
export const PARAMS = [
  // 1 · Oscillators
  { id: 26, key: 'sine', label: 'Sine', group: 'osc', min: 0, max: 1, def: 0, step: 0.01,
    help: 'A pure sine: only the fundamental, no harmonics at all. A filter has nothing to remove here, so the filter barely changes it.' },
  { id: 0, key: 'saw', label: 'Saw', group: 'osc', min: 0, max: 1, def: 1, step: 0.01,
    help: 'Sawtooth: every harmonic, the n-th at 1/n. Bright and buzzy.' },
  { id: 1, key: 'pulse', label: 'Pulse', group: 'osc', min: 0, max: 1, def: 0, step: 0.01,
    help: 'Pulse wave. At width 50 % it is a square: only odd harmonics, hollow like a clarinet.' },
  { id: 2, key: 'width', label: 'Pulse width', group: 'osc', min: 0.05, max: 0.95, def: 0.5, step: 0.01, unit: '',
    help: 'How long the pulse stays up. Away from 50 % the even harmonics come back and it gets thinner and nasal.' },
  { id: 3, key: 'sub', label: 'Sub octave', group: 'osc', min: 0, max: 1, def: 0, step: 0.01,
    help: 'A square one octave below the note. Adds weight underneath.' },
  { id: 4, key: 'noise', label: 'Noise', group: 'osc', min: 0, max: 1, def: 0, step: 0.01,
    help: 'White noise: every frequency at once, no pitch. Breath, wind, hi-hats.' },
  { id: 5, key: 'detune', knob: 25, label: 'Detune', group: 'osc', min: 0, max: 50, def: 0, step: 0.1, unit: 'ct',
    help: 'Plays saw and pulse twice, one copy slightly sharp and one slightly flat. The copies drift in and out of phase: a slow beating that makes the sound wide and alive.' },
  { id: 6, key: 'drive', knob: 24, label: 'Drive', group: 'osc', min: 0, max: 1, def: 0, step: 0.01, cc: 77,
    help: 'Pushes the mix into soft clipping before the filter. Rounds off the peaks, which adds new harmonics.' },
  // 2 · Filter
  { id: 7, key: 'ftype', label: 'Type', group: 'filter', min: 0, max: 2, def: 0, step: 1, options: ['Low-pass', 'Band-pass', 'High-pass'],
    help: 'Low-pass keeps what is below the cutoff, high-pass what is above, band-pass a band around it.' },
  { id: 8, key: 'slope', label: 'Slope', group: 'filter', min: 0, max: 1, def: 0, step: 1, options: ['12 dB/oct', '24 dB/oct'],
    help: 'How steeply the filter cuts beyond the cutoff: 24 dB per octave is twice as steep (two filters in a row).' },
  { id: 9, key: 'cutoff', knob: 20, label: 'Cutoff', group: 'filter', min: 20, max: 18000, def: 800, log: true, unit: 'Hz', cc: 74, cc2: 1,
    help: 'Where the filter starts cutting (for C4 at full velocity, before the envelope). Also on the mod wheel.' },
  { id: 10, key: 'resonance', knob: 21, label: 'Resonance', group: 'filter', min: 0, max: 1, def: 0.3, step: 0.01, cc: 71,
    help: 'Boosts a narrow band right at the cutoff. High values whistle and "sing".' },
  { id: 11, key: 'envamt', knob: 22, label: 'Env amount', group: 'filter', min: -6, max: 8, def: 3, step: 0.1, unit: 'oct', cc: 76,
    help: 'How many octaves the filter envelope moves the cutoff up (negative: down) at its peak.' },
  { id: 12, key: 'keytrack', label: 'Key tracking', group: 'filter', min: 0, max: 1, def: 0.5, step: 0.01,
    help: 'How much the cutoff follows the note. 1 = moves exactly with the pitch, so high notes are as bright as low ones.' },
  { id: 13, key: 'velcut', label: 'Velocity → cutoff', group: 'filter', min: 0, max: 4, def: 1, step: 0.1, unit: 'oct',
    help: 'Softly played notes get a lower cutoff (darker) by up to this many octaves.' },
  { id: 14, key: 'fattack', label: 'Attack', group: 'fenv', min: 0.001, max: 4, def: 0.005, log: true, unit: 's', cc: 78 },
  { id: 15, key: 'fdecay', knob: 23, label: 'Decay', group: 'fenv', min: 0.01, max: 8, def: 0.4, log: true, unit: 's', cc: 80 },
  { id: 16, key: 'fsustain', label: 'Sustain', group: 'fenv', min: 0, max: 1, def: 0.2, step: 0.01, cc: 81 },
  { id: 17, key: 'frelease', label: 'Release', group: 'fenv', min: 0.01, max: 10, def: 0.5, log: true, unit: 's', cc: 82 },
  // 3 · Amplifier
  { id: 18, key: 'attack', knob: 26, label: 'Attack', group: 'amp', min: 0.001, max: 4, def: 0.005, log: true, unit: 's', cc: 73 },
  { id: 19, key: 'decay', label: 'Decay', group: 'amp', min: 0.01, max: 8, def: 0.3, log: true, unit: 's', cc: 75 },
  { id: 20, key: 'sustain', label: 'Sustain', group: 'amp', min: 0, max: 1, def: 0.8, step: 0.01, cc: 70 },
  { id: 21, key: 'release', knob: 27, label: 'Release', group: 'amp', min: 0.01, max: 10, def: 0.4, log: true, unit: 's', cc: 72 },
  // 4 · Output and playing
  { id: 22, key: 'aftertouch', label: 'Aftertouch → cutoff', group: 'out', min: 0, max: 4, def: 1.5, step: 0.1, unit: 'oct',
    help: 'Pressing harder on a held key opens the filter by up to this many octaves.' },
  { id: 23, key: 'bend', label: 'Bend range', group: 'out', min: 0, max: 12, def: 2, step: 1, unit: 'st' },
  { id: 24, key: 'reverb', label: 'Reverb', group: 'out', min: 0, max: 1, def: 0.15, step: 0.01, cc: 91 },
  { id: 25, key: 'volume', label: 'Volume', group: 'out', min: 0, max: 1, def: 0.7, step: 0.01, cc: 7 },
];

export const PRESETS = {
  'Pure sine': { saw: 0, sine: 1, envamt: 0, cutoff: 18000, resonance: 0, keytrack: 0, velcut: 0 },
  'Plain saw (start here)': { envamt: 0, cutoff: 18000, resonance: 0, keytrack: 0, velcut: 0 },
  'Basic filtered saw': {},
  'Pluck': { pulse: 0.5, width: 0.3, cutoff: 250, resonance: 0.2, envamt: 5, fdecay: 0.25, fsustain: 0, decay: 0.8, sustain: 0, release: 0.5, reverb: 0.25 },
  'Acid bass': { cutoff: 180, resonance: 0.85, envamt: 4.5, fdecay: 0.22, fsustain: 0, drive: 0.5, keytrack: 0.3, sustain: 0.9, release: 0.1, slope: 1, reverb: 0.05 },
  'Brass': { cutoff: 350, resonance: 0.1, envamt: 3, fattack: 0.08, fdecay: 0.6, fsustain: 0.45, attack: 0.04, sustain: 0.9, release: 0.25, detune: 6 },
  'Warm pad': { pulse: 0.6, width: 0.35, detune: 14, cutoff: 500, resonance: 0.15, envamt: 1.5, fattack: 1.5, fdecay: 2.5, fsustain: 0.5, frelease: 2, attack: 0.9, decay: 1, sustain: 0.9, release: 2.5, reverb: 0.45 },
  'Hollow square': { saw: 0, pulse: 1, width: 0.5, cutoff: 2500, resonance: 0.1, envamt: 0.5 },
  'Sub bass': { saw: 0.2, sub: 1, pulse: 0.3, cutoff: 220, resonance: 0.1, envamt: 1, fsustain: 0.3, keytrack: 0.2, slope: 1, reverb: 0 },
  'Singing wind': { saw: 0, noise: 1, ftype: 1, slope: 1, resonance: 0.92, keytrack: 1, cutoff: 262, envamt: 0, velcut: 0, attack: 0.4, release: 1.5, reverb: 0.5 },
  'Resonance sweep': { cutoff: 120, resonance: 0.9, envamt: 6, fattack: 1.5, fdecay: 2.5, fsustain: 0, attack: 0.01, sustain: 1, release: 1, slope: 1 },
};
