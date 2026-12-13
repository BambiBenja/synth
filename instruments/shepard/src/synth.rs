//! Shepard-tone synthesizer.
//!
//! A note with pitch `p` (in semitones, MIDI numbering) is a set of sine partials at
//! `p + c_k + 12 j` for every octave `j` in the audible range and every *family* offset `c_k`.
//! Each partial's amplitude comes from a FIXED curve over absolute frequency
//! (bell × formants × loudness correction), so notes `n` and `n + 12` are the same sound and
//! transposition is a rotation of the pitch-class circle.
//!
//! The partial bank is hand-written (one complex rotator per partial, which is much cheaper than
//! calling `sin` per sample). Its mono output goes through a FunDSP graph for DC blocking,
//! stereo reverb, master gain and limiting.

use fundsp::prelude32::*;

/// Number of simultaneous voices.
pub const VOICES: usize = 16;
/// Partial families: octave (1st harmonic), pure fifth (3rd), pure major third (5th),
/// natural seventh (7th). Offsets are `12·log2(k) mod 12` semitones.
pub const FAMILIES: usize = 4;
pub const FAMILY_OFFSET: [f32; FAMILIES] = [0.0, 7.019_550, 3.863_137, 9.688_259];
/// Lowest slot frequency region is [F_FLOOR, 2·F_FLOOR). With 12 slots the top one reaches ~20 kHz.
const F_FLOOR: f32 = 10.0;
const SLOTS: usize = 12;
/// Internal block size (FunDSP's maximum block length).
pub const BLOCK: usize = MAX_BUFFER_SIZE;

/// Parameter ids, shared with the JavaScript shell (keep in sync with `web/params.js`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Param {
    Center = 0,
    Width = 1,
    AWeight = 2,
    Fifth = 3,
    Third = 4,
    Seventh = 5,
    Formant = 6,
    Vowel = 7,
    Attack = 8,
    Decay = 9,
    Sustain = 10,
    Release = 11,
    Damping = 12,
    Reverb = 13,
    Volume = 14,
    Spin = 15,
    BendRange = 16,
    Aftertouch = 17,
}
pub const PARAM_COUNT: usize = 18;

/// Default values, indexed by `Param`.
pub const DEFAULTS: [f32; PARAM_COUNT] = [
    500.0, // centre of the bell, Hz
    8.0,   // bell width, octaves (full width, zero to zero)
    0.0,   // A-weighting compensation amount 0..1
    0.0,   // fifth family level (linear, 1/3 = saw-like)
    0.0,   // third family level (1/5 = saw-like)
    0.0,   // seventh family level (1/7 = saw-like)
    0.0,   // formant amount 0..1
    0.0,   // vowel 0..4 = a e i o u (continuous morph)
    0.02,  // attack, s
    0.6,   // decay, s
    0.7,   // sustain level 0..1
    0.8,   // release, s
    0.0,   // frequency-dependent damping, 1/s at 1 kHz
    0.25,  // reverb mix 0..1
    0.7,   // master volume 0..1
    0.0,   // spin: continuous transposition, semitones per second
    2.0,   // pitch bend range, semitones
    1.0,   // aftertouch depth: gain = 1 + depth * pressure
];

/// Vowel formants (F1, F2, F3) in Hz for a, e, i, o, u.
const VOWELS: [[f32; 3]; 5] = [
    [730.0, 1090.0, 2440.0],
    [530.0, 1840.0, 2480.0],
    [270.0, 2290.0, 3010.0],
    [570.0, 840.0, 2410.0],
    [300.0, 870.0, 2240.0],
];
const FORMANT_GAIN: [f32; 3] = [1.0, 0.7, 0.45];
/// Formant bump width (standard deviation) in octaves.
const FORMANT_SIGMA: f32 = 0.22;

/// The fixed spectral curve. Depends only on absolute frequency and the parameters.
#[derive(Clone)]
pub struct Spectrum {
    center_l2: f32,
    half_width: f32,
    aweight: f32,
    formant: f32,
    formants_l2: [f32; 3],
    nyquist: f32,
    pub family_level: [f32; FAMILIES],
    /// Normalisation so that the average note has unit RMS before ADSR and velocity.
    pub norm: f32,
}

impl Spectrum {
    fn new(params: &[f32; PARAM_COUNT], sample_rate: f32) -> Self {
        let v = params[Param::Vowel as usize].clamp(0.0, 4.0);
        let i0 = Ord::min(v.floor() as usize, 3);
        let t = v - i0 as f32;
        let mut formants_l2 = [0.0; 3];
        for (i, f) in formants_l2.iter_mut().enumerate() {
            let hz = VOWELS[i0][i] * (1.0 - t) + VOWELS[i0 + 1][i] * t;
            *f = hz.log2();
        }
        let mut s = Spectrum {
            center_l2: params[Param::Center as usize].max(1.0).log2(),
            half_width: (params[Param::Width as usize] * 0.5).max(0.25),
            aweight: params[Param::AWeight as usize].clamp(0.0, 1.0),
            formant: params[Param::Formant as usize].clamp(0.0, 1.0),
            formants_l2,
            nyquist: sample_rate * 0.5,
            family_level: [
                1.0,
                params[Param::Fifth as usize].max(0.0),
                params[Param::Third as usize].max(0.0),
                params[Param::Seventh as usize].max(0.0),
            ],
            norm: 1.0,
        };
        // Average power over a dense set of pitch positions in one octave.
        let mut power = 0.0;
        const STEPS: usize = 24;
        for step in 0..STEPS {
            let p = step as f32 * 12.0 / STEPS as f32;
            for k in 0..FAMILIES {
                let lvl = s.family_level[k];
                if lvl == 0.0 {
                    continue;
                }
                let base = fold_l2(pitch_to_l2(p + FAMILY_OFFSET[k])).0;
                for j in 0..SLOTS {
                    let g = lvl * s.gain_l2(base + j as f32);
                    power += g * g;
                }
            }
        }
        power /= STEPS as f32;
        s.norm = if power > 1e-12 { 1.0 / power.sqrt() } else { 0.0 };
        s
    }

    /// Gain of a partial at log2-frequency `l2` (before family level and normalisation).
    pub fn gain_l2(&self, l2: f32) -> f32 {
        let hz = l2.exp2();
        // Hard edges of the audible range, faded smoothly so partials enter/leave without clicks.
        let edge = smooth_step(l2, 15.0f32.log2(), 25.0f32.log2())
            * (1.0 - smooth_step(hz, 16000.0f32.min(self.nyquist * 0.8), 19500.0f32.min(self.nyquist * 0.95)));
        if edge <= 0.0 {
            return 0.0;
        }
        // Raised-cosine bell over log-frequency.
        let d = (l2 - self.center_l2) / self.half_width;
        if d.abs() >= 1.0 {
            return 0.0;
        }
        let bell = 0.5 * (1.0 + (core::f32::consts::PI * d).cos());
        // Formants: fixed resonances, like vowels.
        let mut fm = 1.0;
        if self.formant > 0.0 {
            let mut bumps = 0.04;
            for i in 0..3 {
                let x = (l2 - self.formants_l2[i]) / FORMANT_SIGMA;
                bumps += FORMANT_GAIN[i] * (-0.5 * x * x).exp();
            }
            fm = 1.0 - self.formant + self.formant * bumps;
        }
        // Inverse A-weighting (louder where the ear is less sensitive), capped at +30 dB.
        let mut aw = 1.0;
        if self.aweight > 0.0 {
            let boost_db = (-a_weighting_db(hz)).clamp(-12.0, 30.0);
            aw = db_amp(self.aweight * boost_db);
        }
        edge * bell * fm * aw
    }
}

fn smooth_step(x: f32, a: f32, b: f32) -> f32 {
    if x <= a {
        0.0
    } else if x >= b {
        1.0
    } else {
        let t = (x - a) / (b - a);
        t * t * (3.0 - 2.0 * t)
    }
}

/// A-weighting in dB (0 dB at 1 kHz).
pub fn a_weighting_db(f: f32) -> f32 {
    let f2 = (f as f64) * (f as f64);
    let ra = 12194.0f64.powi(2) * f2 * f2
        / ((f2 + 20.6f64.powi(2))
            * ((f2 + 107.7f64.powi(2)) * (f2 + 737.9f64.powi(2))).sqrt()
            * (f2 + 12194.0f64.powi(2)));
    (20.0 * ra.log10() + 2.0) as f32
}

/// MIDI pitch (semitones) to log2(Hz).
#[inline]
fn pitch_to_l2(p: f32) -> f32 {
    440.0f32.log2() + (p - 69.0) / 12.0
}

/// Fold a log2-frequency into the lowest slot region. Returns (base_l2, octave index).
#[inline]
fn fold_l2(l2: f32) -> (f32, i32) {
    let floor_l2 = F_FLOOR.log2();
    let oct = (l2 - floor_l2).floor();
    (l2 - oct, oct as i32)
}

#[derive(Clone, Copy, Default)]
struct Partial {
    re: f32,
    im: f32,
    gain: f32,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Stage {
    Off,
    Attack,
    Decay,
    Release,
}

#[derive(Clone)]
struct Voice {
    note: u8,
    stage: Stage,
    level: f32,
    velocity_gain: f32,
    /// Note-off received while sustain pedal is down.
    sustained: bool,
    held: bool,
    /// Polyphonic aftertouch 0..1.
    pressure: f32,
    age: u64,
    /// Seconds since note on (for frequency-dependent damping).
    time: f32,
    oct: [i32; FAMILIES],
    partials: [[Partial; SLOTS]; FAMILIES],
}

impl Voice {
    fn new() -> Self {
        Voice {
            note: 0,
            stage: Stage::Off,
            level: 0.0,
            velocity_gain: 0.0,
            sustained: false,
            held: false,
            pressure: 0.0,
            age: 0,
            time: 0.0,
            oct: [0; FAMILIES],
            partials: [[Partial::default(); SLOTS]; FAMILIES],
        }
    }
}

/// Tiny deterministic RNG for start phases.
struct Rng(u32);
impl Rng {
    fn next(&mut self) -> f32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        self.0 as f32 / u32::MAX as f32
    }
}

pub struct Synth {
    sample_rate: f32,
    params: [f32; PARAM_COUNT],
    spectrum: Spectrum,
    voices: Vec<Voice>,
    age: u64,
    sustain_pedal: bool,
    bend: f32,
    /// Channel pressure 0..1.
    channel_pressure: f32,
    /// Global continuous transposition from `Spin`, kept in [0, 12).
    spin_offset: f32,
    rng: Rng,
    mono: Vec<f32>,
    fx: Box<dyn AudioUnit>,
    fx_in: BufferVec,
    fx_out: BufferVec,
    reverb_mix: Shared,
    volume: Shared,
}

impl Synth {
    pub fn new(sample_rate: f32) -> Self {
        let params = DEFAULTS;
        let reverb_mix = shared(params[Param::Reverb as usize]);
        let volume = shared(params[Param::Volume as usize]);
        // FunDSP master chain: DC blocker, mono -> stereo, dry + reverb, gain, limiter.
        let mut fx: Box<dyn AudioUnit> = Box::new(
            dcblock()
                >> pan(0.0)
                >> (multipass::<U2>() & (reverb_stereo(18.0, 2.8, 0.6) * (var(&reverb_mix) | var(&reverb_mix))))
                >> ((pass() * var(&volume)) | (pass() * var(&volume)))
                >> limiter_stereo(0.002, 0.25),
        );
        fx.set_sample_rate(sample_rate as f64);
        fx.allocate();
        Synth {
            sample_rate,
            spectrum: Spectrum::new(&params, sample_rate),
            params,
            voices: (0..VOICES).map(|_| Voice::new()).collect(),
            age: 0,
            sustain_pedal: false,
            bend: 0.0,
            channel_pressure: 0.0,
            spin_offset: 0.0,
            rng: Rng(0x9e37_79b9),
            mono: vec![0.0; BLOCK],
            fx,
            fx_in: BufferVec::new(1),
            fx_out: BufferVec::new(2),
            reverb_mix,
            volume,
        }
    }

    pub fn spectrum(&self) -> &Spectrum {
        &self.spectrum
    }

    pub fn param(&self, id: usize) -> f32 {
        self.params.get(id).copied().unwrap_or(0.0)
    }

    pub fn set_param(&mut self, id: usize, value: f32) {
        if id >= PARAM_COUNT || !value.is_finite() {
            return;
        }
        self.params[id] = value;
        match id {
            x if x == Param::Reverb as usize => self.reverb_mix.set_value(value.clamp(0.0, 1.0)),
            x if x == Param::Volume as usize => self.volume.set_value(value.clamp(0.0, 1.0) * 0.5),
            x if x <= Param::Vowel as usize => {
                self.spectrum = Spectrum::new(&self.params, self.sample_rate)
            }
            _ => {}
        }
    }

    pub fn active_voices(&self) -> usize {
        self.voices.iter().filter(|v| v.stage != Stage::Off).count()
    }

    pub fn note_on(&mut self, note: u8, velocity: u8) {
        if velocity == 0 {
            self.note_off(note);
            return;
        }
        // Reuse a voice already playing this note, else a free one, else steal the quietest.
        let idx = self
            .voices
            .iter()
            .position(|v| v.stage != Stage::Off && v.note == note)
            .or_else(|| self.voices.iter().position(|v| v.stage == Stage::Off))
            .unwrap_or_else(|| {
                let mut best = 0;
                let mut best_score = f32::MAX;
                for (i, v) in self.voices.iter().enumerate() {
                    let score = v.level * v.velocity_gain + if v.held { 10.0 } else { 0.0 };
                    if score < best_score {
                        best_score = score;
                        best = i;
                    }
                }
                best
            });
        self.age += 1;
        let pitch = self.voice_pitch(note);
        let fresh = self.voices[idx].stage == Stage::Off;
        let v = &mut self.voices[idx];
        v.note = note;
        v.stage = Stage::Attack;
        v.velocity_gain = (velocity as f32 / 127.0).powf(1.6);
        v.held = true;
        v.sustained = false;
        v.pressure = 0.0;
        v.age = self.age;
        v.time = 0.0;
        for k in 0..FAMILIES {
            v.oct[k] = fold_l2(pitch_to_l2(pitch + FAMILY_OFFSET[k])).1;
        }
        if fresh {
            v.level = 0.0;
            for fam in v.partials.iter_mut() {
                for p in fam.iter_mut() {
                    let phase = self.rng.next() * core::f32::consts::TAU;
                    *p = Partial { re: phase.cos(), im: phase.sin(), gain: 0.0 };
                }
            }
        }
    }

    pub fn note_off(&mut self, note: u8) {
        let pedal = self.sustain_pedal;
        for v in self.voices.iter_mut() {
            if v.stage != Stage::Off && v.note == note && v.held {
                v.held = false;
                if pedal {
                    v.sustained = true;
                } else {
                    v.stage = Stage::Release;
                }
            }
        }
    }

    pub fn sustain(&mut self, down: bool) {
        self.sustain_pedal = down;
        if !down {
            for v in self.voices.iter_mut() {
                if v.sustained {
                    v.sustained = false;
                    v.stage = Stage::Release;
                }
            }
        }
    }

    /// Polyphonic aftertouch for one note, 0..1.
    pub fn poly_pressure(&mut self, note: u8, amount: f32) {
        for v in self.voices.iter_mut() {
            if v.stage != Stage::Off && v.note == note {
                v.pressure = amount.clamp(0.0, 1.0);
            }
        }
    }

    /// Channel pressure (applies to all voices), 0..1.
    pub fn channel_pressure(&mut self, amount: f32) {
        self.channel_pressure = amount.clamp(0.0, 1.0);
    }

    /// Pitch bend in -1..1.
    pub fn pitch_bend(&mut self, amount: f32) {
        self.bend = amount.clamp(-1.0, 1.0);
    }

    pub fn all_notes_off(&mut self) {
        self.sustain_pedal = false;
        for v in self.voices.iter_mut() {
            if v.stage != Stage::Off {
                v.held = false;
                v.sustained = false;
                v.stage = Stage::Release;
            }
        }
    }

    fn voice_pitch(&self, note: u8) -> f32 {
        note as f32 + self.bend * self.params[Param::BendRange as usize] + self.spin_offset
    }

    /// Render one block of at most `BLOCK` frames into `left` and `right`.
    pub fn render_block(&mut self, left: &mut [f32], right: &mut [f32]) {
        let n = Ord::min(Ord::min(left.len(), right.len()), BLOCK);
        let dt = n as f32 / self.sample_rate;
        let spin = self.params[Param::Spin as usize];
        self.spin_offset = (self.spin_offset + spin * dt).rem_euclid(12.0);

        let attack = self.params[Param::Attack as usize].max(0.002);
        let decay = self.params[Param::Decay as usize].max(0.005);
        let sustain = self.params[Param::Sustain as usize].clamp(0.0, 1.0);
        let release = self.params[Param::Release as usize].max(0.005);
        let damping = self.params[Param::Damping as usize].max(0.0);
        let two_pi_over_sr = core::f32::consts::TAU / self.sample_rate;
        let inv_n = 1.0 / n as f32;
        let at_depth = self.params[Param::Aftertouch as usize].max(0.0);
        let channel_pressure = self.channel_pressure;
        let pitch_offset = self.voice_pitch(0);

        let mono = &mut self.mono[..n];
        mono.fill(0.0);

        for vi in 0..self.voices.len() {
            if self.voices[vi].stage == Stage::Off {
                continue;
            }
            let pitch = self.voices[vi].note as f32 + pitch_offset;
            let spectrum = &self.spectrum;
            let v = &mut self.voices[vi];

            // ADSR, advanced once per block (gains are ramped linearly inside the block).
            match v.stage {
                Stage::Attack => {
                    v.level += dt / attack;
                    if v.level >= 1.0 {
                        v.level = 1.0;
                        v.stage = Stage::Decay;
                    }
                }
                Stage::Decay => {
                    v.level = sustain + (v.level - sustain) * (-dt * 5.0 / decay).exp();
                }
                Stage::Release => {
                    v.level *= (-dt * 5.0 / release).exp();
                }
                Stage::Off => {}
            }
            v.time += dt;
            let pressure = v.pressure.max(channel_pressure);
            let amp = v.level * v.velocity_gain * spectrum.norm * (1.0 + at_depth * pressure);
            let mut loudest = 0.0f32;

            for k in 0..FAMILIES {
                let (base, oct) = fold_l2(pitch_to_l2(pitch + FAMILY_OFFSET[k]));
                // Keep partial state continuous when the pitch crosses a slot boundary.
                let shift = oct - v.oct[k];
                if shift != 0 {
                    let fam = &mut v.partials[k];
                    if shift.unsigned_abs() as usize >= SLOTS {
                        fam.iter_mut().for_each(|p| p.gain = 0.0);
                    } else if shift > 0 {
                        let s = shift as usize;
                        fam.copy_within(0..SLOTS - s, s);
                        fam[..s].iter_mut().for_each(|p| p.gain = 0.0);
                    } else {
                        let s = (-shift) as usize;
                        fam.copy_within(s..SLOTS, 0);
                        fam[SLOTS - s..].iter_mut().for_each(|p| p.gain = 0.0);
                    }
                    v.oct[k] = oct;
                }
                let lvl = spectrum.family_level[k];
                for j in 0..SLOTS {
                    let l2 = base + j as f32;
                    let hz = l2.exp2();
                    let mut target = if lvl > 0.0 { amp * lvl * spectrum.gain_l2(l2) } else { 0.0 };
                    if damping > 0.0 && target > 0.0 {
                        target *= (-damping * hz * 0.001 * v.time).exp();
                    }
                    let p = &mut v.partials[k][j];
                    if target == 0.0 && p.gain == 0.0 {
                        continue;
                    }
                    loudest = loudest.max(target);
                    let w = hz * two_pi_over_sr;
                    let (s, c) = w.sin_cos();
                    let (mut re, mut im) = (p.re, p.im);
                    let mut g = p.gain;
                    let dg = (target - g) * inv_n;
                    for out in mono.iter_mut() {
                        let r = re * c - im * s;
                        im = re * s + im * c;
                        re = r;
                        g += dg;
                        *out += g * im;
                    }
                    // Renormalise the rotator to stop amplitude drift.
                    let m = 1.0 / (re * re + im * im).sqrt();
                    p.re = re * m;
                    p.im = im * m;
                    p.gain = target;
                }
            }
            if v.stage == Stage::Release && (v.level < 1e-4 || loudest < 1e-5) {
                v.stage = Stage::Off;
                v.level = 0.0;
                for fam in v.partials.iter_mut() {
                    fam.iter_mut().for_each(|p| p.gain = 0.0);
                }
            }
        }

        // FunDSP master chain.
        let input = self.fx_in.channel_f32_mut(0);
        input[..n].copy_from_slice(&self.mono[..n]);
        self.fx.process(n, &self.fx_in.buffer_ref(), &mut self.fx_out.buffer_mut());
        left[..n].copy_from_slice(&self.fx_out.channel_f32(0)[..n]);
        right[..n].copy_from_slice(&self.fx_out.channel_f32(1)[..n]);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn render(s: &mut Synth, blocks: usize) -> Vec<f32> {
        let mut out = Vec::new();
        let mut l = [0.0; BLOCK];
        let mut r = [0.0; BLOCK];
        for _ in 0..blocks {
            s.render_block(&mut l, &mut r);
            out.extend_from_slice(&l);
        }
        out
    }

    #[test]
    fn octave_equivalence_is_exact_in_the_spectrum() {
        let s = Synth::new(48000.0);
        // The set of (frequency, gain) for note n and n+12 must coincide.
        let gains = |note: f32| {
            let mut v: Vec<(i32, i32)> = Vec::new();
            for k in 0..FAMILIES {
                let (base, _) = fold_l2(pitch_to_l2(note + FAMILY_OFFSET[k]));
                for j in 0..SLOTS {
                    let l2 = base + j as f32;
                    v.push(((l2 * 1000.0).round() as i32, (s.spectrum.gain_l2(l2) * 1e5).round() as i32));
                }
            }
            v
        };
        assert_eq!(gains(60.0), gains(72.0));
        assert_eq!(gains(61.5), gains(37.5));
    }

    #[test]
    fn plays_and_releases() {
        let mut s = Synth::new(48000.0);
        s.set_param(Param::Fifth as usize, 0.3);
        s.note_on(60, 100);
        s.note_on(64, 100);
        let out = render(&mut s, 200);
        let peak = out.iter().fold(0.0f32, |m, x| m.max(x.abs()));
        assert!(peak > 0.05 && peak <= 1.0, "peak {peak}");
        s.note_off(60);
        s.note_off(64);
        render(&mut s, 2000);
        assert_eq!(s.active_voices(), 0);
    }

    #[test]
    fn spin_wraps_without_nan() {
        let mut s = Synth::new(44100.0);
        s.set_param(Param::Spin as usize, 3.0);
        for n in 0..16 {
            s.note_on(48 + n * 3, 90);
        }
        let out = render(&mut s, 3000);
        assert!(out.iter().all(|x| x.is_finite()));
    }
}
