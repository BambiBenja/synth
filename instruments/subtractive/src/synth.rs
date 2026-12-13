//! Subtractive synthesizer.
//!
//! Each voice mixes oscillators (a pure sine, and harmonically rich band-limited saw and pulse, a square one octave
//! down, white noise), optionally drives the mix into soft saturation, and sends it through a
//! resonant state-variable filter (low-, band- or high-pass, 12 or 24 dB/octave). The filter cutoff
//! is moved by its own ADSR envelope, key tracking, velocity and aftertouch; a second ADSR shapes
//! the loudness. The voices' mono sum goes through a FunDSP chain for reverb, gain and limiting.

use fundsp::prelude32::*;

/// Number of simultaneous voices.
pub const VOICES: usize = 12;
/// Internal block size (FunDSP's maximum block length). Envelopes and the cutoff are updated once
/// per block and interpolated inside it.
pub const BLOCK: usize = MAX_BUFFER_SIZE;

/// Parameter ids, shared with the JavaScript shell (keep in sync with `web/params.js`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Param {
    Saw = 0,
    Pulse = 1,
    Width = 2,
    Sub = 3,
    Noise = 4,
    Detune = 5,
    Drive = 6,
    FilterType = 7,
    Slope = 8,
    Cutoff = 9,
    Resonance = 10,
    EnvAmount = 11,
    KeyTrack = 12,
    VelToCutoff = 13,
    FAttack = 14,
    FDecay = 15,
    FSustain = 16,
    FRelease = 17,
    Attack = 18,
    Decay = 19,
    Sustain = 20,
    Release = 21,
    Aftertouch = 22,
    BendRange = 23,
    Reverb = 24,
    Volume = 25,
    Sine = 26,
    FilterOn = 27,
    FilterEnvOn = 28,
    AmpEnvOn = 29,
}
pub const PARAM_COUNT: usize = 30;

/// Default values, indexed by `Param`.
pub const DEFAULTS: [f32; PARAM_COUNT] = [
    1.0,   // saw level
    0.0,   // pulse level
    0.5,   // pulse width (0.5 = square)
    0.0,   // sub-octave square level
    0.0,   // noise level
    0.0,   // detune of the second oscillator copy, cents
    0.0,   // drive 0..1
    0.0,   // filter type: 0 low-pass, 1 band-pass, 2 high-pass
    0.0,   // slope: 0 = 12 dB/oct, 1 = 24 dB/oct
    800.0, // cutoff, Hz
    0.3,   // resonance 0..1
    3.0,   // filter envelope amount, octaves (may be negative)
    0.5,   // key tracking 0..1 (1 = cutoff follows the note exactly)
    1.0,   // velocity to cutoff, octaves
    0.005, // filter attack, s
    0.4,   // filter decay, s
    0.2,   // filter sustain 0..1
    0.5,   // filter release, s
    0.005, // amp attack, s
    0.3,   // amp decay, s
    0.8,   // amp sustain 0..1
    0.4,   // amp release, s
    1.5,   // aftertouch to cutoff, octaves
    2.0,   // pitch bend range, semitones
    0.15,  // reverb mix 0..1
    0.7,   // master volume 0..1
    0.0,   // sine level
    1.0,   // filter on (0 = bypassed: the raw mix goes straight through)
    1.0,   // filter envelope on (0 = cutoff does not move)
    1.0,   // amp envelope on (0 = plain on/off gate)
];

const MAX_CUTOFF_RATIO: f32 = 0.45; // of the sample rate

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Stage {
    Off,
    Attack,
    Decay,
    Release,
}

/// ADSR with a linear attack and exponential decay and release (time constant = time / 5, so a
/// segment is ~99 % complete after its set time). The page draws exactly this curve.
#[derive(Clone, Copy)]
struct Env {
    stage: Stage,
    level: f32,
}

impl Env {
    const fn new() -> Self {
        Env { stage: Stage::Off, level: 0.0 }
    }
    fn advance(&mut self, dt: f32, a: f32, d: f32, s: f32, r: f32) {
        match self.stage {
            Stage::Attack => {
                self.level += dt / a;
                if self.level >= 1.0 {
                    self.level = 1.0;
                    self.stage = Stage::Decay;
                }
            }
            Stage::Decay => self.level = s + (self.level - s) * (-dt * 5.0 / d).exp(),
            Stage::Release => self.level *= (-dt * 5.0 / r).exp(),
            Stage::Off => {}
        }
    }
}

/// Topology-preserving state-variable filter (Simper / Zavalishin). Its frequency response is the
/// bilinear transform of the analog prototype 1 / (s² + k s + 1) with a prewarped cutoff, which is
/// what the page plots.
#[derive(Clone, Copy, Default)]
struct Svf {
    ic1: f32,
    ic2: f32,
}

impl Svf {
    #[inline]
    fn tick(&mut self, x: f32, g: f32, k: f32, kind: u32) -> f32 {
        let a1 = 1.0 / (1.0 + g * (g + k));
        let a2 = g * a1;
        let a3 = g * a2;
        let v3 = x - self.ic2;
        let v1 = a1 * self.ic1 + a2 * v3;
        let v2 = self.ic2 + a2 * self.ic1 + a3 * v3;
        self.ic1 = 2.0 * v1 - self.ic1;
        self.ic2 = 2.0 * v2 - self.ic2;
        match kind {
            0 => v2,
            // Normalised band-pass: unity gain at the centre, resonance only narrows it.
            1 => k * v1,
            _ => x - k * v1 - v2,
        }
    }
}

/// Damping of the first stage in 24 dB mode (Butterworth-like), so only the second one resonates.
pub const K_FIRST_STAGE: f32 = core::f32::consts::SQRT_2;

/// Filter damping `k` from the resonance control 0..1: 2 (no peak) down to 0.05 (Q = 20).
pub fn resonance_k(res: f32) -> f32 {
    let r = res.clamp(0.0, 1.0);
    2.0 * (0.025f32).powf(r)
}

/// PolyBLEP residual for a discontinuity at phase 0 (t in 0..1, dt = phase increment).
#[inline]
fn blep(t: f32, dt: f32) -> f32 {
    if t < dt {
        let x = t / dt;
        x + x - x * x - 1.0
    } else if t > 1.0 - dt {
        let x = (t - 1.0) / dt;
        x * x + x + x + 1.0
    } else {
        0.0
    }
}

#[inline]
fn saw(t: f32, dt: f32) -> f32 {
    2.0 * t - 1.0 - blep(t, dt)
}

#[inline]
fn pulse(t: f32, dt: f32, width: f32) -> f32 {
    let mut t2 = t + 1.0 - width;
    if t2 >= 1.0 {
        t2 -= 1.0;
    }
    let naive = if t < width { 1.0 } else { -1.0 };
    naive + blep(t, dt) - blep(t2, dt)
}

#[inline]
fn soft_clip(x: f32) -> f32 {
    // tanh-like, cheap and smooth.
    let x = x.clamp(-3.0, 3.0);
    x * (27.0 + x * x) / (27.0 + 9.0 * x * x)
}

#[derive(Clone)]
struct Voice {
    note: u8,
    amp: Env,
    filt: Env,
    velocity: f32,
    held: bool,
    sustained: bool,
    pressure: f32,
    age: u64,
    /// Oscillator phases 0..1: two copies (for detune) and the sub oscillator.
    phase: [f32; 2],
    sub_phase: f32,
    svf: [Svf; 2],
    /// Gain and cutoff coefficient at the end of the previous block, for interpolation.
    gain: f32,
    g: f32,
    cutoff: f32,
}

impl Voice {
    fn new() -> Self {
        Voice {
            note: 0,
            amp: Env::new(),
            filt: Env::new(),
            velocity: 0.0,
            held: false,
            sustained: false,
            pressure: 0.0,
            age: 0,
            phase: [0.0; 2],
            sub_phase: 0.0,
            svf: [Svf::default(); 2],
            gain: 0.0,
            g: 0.0,
            cutoff: 0.0,
        }
    }
    fn active(&self) -> bool {
        self.amp.stage != Stage::Off
    }
}

struct Rng(u32);
impl Rng {
    #[inline]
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
    voices: Vec<Voice>,
    age: u64,
    sustain_pedal: bool,
    bend: f32,
    channel_pressure: f32,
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
        let volume = shared(params[Param::Volume as usize] * 0.5);
        let mut fx: Box<dyn AudioUnit> = Box::new(
            dcblock()
                >> pan(0.0)
                >> (multipass::<U2>() & (reverb_stereo(16.0, 2.2, 0.6) * (var(&reverb_mix) | var(&reverb_mix))))
                >> ((pass() * var(&volume)) | (pass() * var(&volume)))
                >> limiter_stereo(0.002, 0.25),
        );
        fx.set_sample_rate(sample_rate as f64);
        fx.allocate();
        Synth {
            sample_rate,
            params,
            voices: (0..VOICES).map(|_| Voice::new()).collect(),
            age: 0,
            sustain_pedal: false,
            bend: 0.0,
            channel_pressure: 0.0,
            rng: Rng(0x2545_f491),
            mono: vec![0.0; BLOCK],
            fx,
            fx_in: BufferVec::new(1),
            fx_out: BufferVec::new(2),
            reverb_mix,
            volume,
        }
    }

    fn p(&self, p: Param) -> f32 {
        self.params[p as usize]
    }

    pub fn set_param(&mut self, id: usize, value: f32) {
        if id >= PARAM_COUNT || !value.is_finite() {
            return;
        }
        self.params[id] = value;
        if id == Param::Reverb as usize {
            self.reverb_mix.set_value(value.clamp(0.0, 1.0));
        } else if id == Param::Volume as usize {
            self.volume.set_value(value.clamp(0.0, 1.0) * 0.5);
        }
    }

    pub fn active_voices(&self) -> usize {
        self.voices.iter().filter(|v| v.active()).count()
    }

    fn newest(&self) -> Option<&Voice> {
        self.voices.iter().filter(|v| v.active()).max_by_key(|v| v.age)
    }

    /// Cutoff the filter rests at (no envelope, note C4, full velocity, no pressure).
    fn resting_cutoff(&self) -> f32 {
        self.p(Param::Cutoff).clamp(20.0, self.sample_rate * MAX_CUTOFF_RATIO)
    }

    pub fn display_cutoff(&self) -> f32 {
        self.newest().map_or_else(|| self.resting_cutoff(), |v| v.cutoff)
    }
    pub fn display_filter_env(&self) -> f32 {
        self.newest().map_or(0.0, |v| v.filt.level)
    }
    pub fn display_amp_env(&self) -> f32 {
        self.newest().map_or(0.0, |v| v.amp.level)
    }
    pub fn display_note(&self) -> i32 {
        self.newest().map_or(-1, |v| v.note as i32)
    }

    pub fn note_on(&mut self, note: u8, velocity: u8) {
        if velocity == 0 {
            self.note_off(note);
            return;
        }
        let idx = self
            .voices
            .iter()
            .position(|v| v.active() && v.note == note)
            .or_else(|| self.voices.iter().position(|v| !v.active()))
            .unwrap_or_else(|| {
                // Steal the quietest voice, preferring released ones.
                let mut best = 0;
                let mut best_score = f32::MAX;
                for (i, v) in self.voices.iter().enumerate() {
                    let score = v.amp.level * v.velocity + if v.held { 10.0 } else { 0.0 };
                    if score < best_score {
                        best_score = score;
                        best = i;
                    }
                }
                best
            });
        self.age += 1;
        let fresh = !self.voices[idx].active();
        let start = self.rng.next();
        let v = &mut self.voices[idx];
        v.note = note;
        v.velocity = velocity as f32 / 127.0;
        v.held = true;
        v.sustained = false;
        v.pressure = 0.0;
        v.age = self.age;
        // Retrigger both envelopes from where they are (no click on a stolen or repeated voice).
        v.amp.stage = Stage::Attack;
        v.filt.stage = Stage::Attack;
        if fresh {
            v.amp.level = 0.0;
            v.filt.level = 0.0;
            v.phase = [start, start];
            v.sub_phase = start * 0.5;
            v.svf = [Svf::default(); 2];
            v.gain = 0.0;
            v.g = 0.0;
        }
    }

    pub fn note_off(&mut self, note: u8) {
        let pedal = self.sustain_pedal;
        for v in self.voices.iter_mut() {
            if v.active() && v.note == note && v.held {
                v.held = false;
                if pedal {
                    v.sustained = true;
                } else {
                    v.amp.stage = Stage::Release;
                    v.filt.stage = Stage::Release;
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
                    v.amp.stage = Stage::Release;
                    v.filt.stage = Stage::Release;
                }
            }
        }
    }

    pub fn poly_pressure(&mut self, note: u8, amount: f32) {
        for v in self.voices.iter_mut() {
            if v.active() && v.note == note {
                v.pressure = amount.clamp(0.0, 1.0);
            }
        }
    }

    pub fn channel_pressure(&mut self, amount: f32) {
        self.channel_pressure = amount.clamp(0.0, 1.0);
    }

    pub fn pitch_bend(&mut self, amount: f32) {
        self.bend = amount.clamp(-1.0, 1.0);
    }

    pub fn all_notes_off(&mut self) {
        self.sustain_pedal = false;
        for v in self.voices.iter_mut() {
            if v.active() {
                v.held = false;
                v.sustained = false;
                v.amp.stage = Stage::Release;
                v.filt.stage = Stage::Release;
            }
        }
    }

    pub fn render_block(&mut self, left: &mut [f32], right: &mut [f32]) {
        let n = Ord::min(Ord::min(left.len(), right.len()), BLOCK);
        let sr = self.sample_rate;
        let dt = n as f32 / sr;
        let inv_n = 1.0 / n as f32;

        let saw_lvl = self.p(Param::Saw).max(0.0);
        let sine_lvl = self.p(Param::Sine).max(0.0);
        let pulse_lvl = self.p(Param::Pulse).max(0.0);
        let width = self.p(Param::Width).clamp(0.05, 0.95);
        let sub_lvl = self.p(Param::Sub).max(0.0);
        let noise_lvl = self.p(Param::Noise).max(0.0);
        let detune = self.p(Param::Detune).max(0.0);
        let drive = self.p(Param::Drive).clamp(0.0, 1.0);
        let kind = self.p(Param::FilterType).round().clamp(0.0, 2.0) as u32;
        let four_pole = self.p(Param::Slope) >= 0.5;
        let k = resonance_k(self.p(Param::Resonance));
        let base_cutoff = self.p(Param::Cutoff).max(20.0);
        let filter_on = self.p(Param::FilterOn) >= 0.5;
        let env_amt = if self.p(Param::FilterEnvOn) >= 0.5 { self.p(Param::EnvAmount) } else { 0.0 };
        let key_track = self.p(Param::KeyTrack);
        let vel_amt = self.p(Param::VelToCutoff);
        let at_amt = self.p(Param::Aftertouch);
        let (fa, fd, fs, fr) = (
            self.p(Param::FAttack).max(0.001),
            self.p(Param::FDecay).max(0.005),
            self.p(Param::FSustain).clamp(0.0, 1.0),
            self.p(Param::FRelease).max(0.005),
        );
        let (aa, ad, as_, ar) = if self.p(Param::AmpEnvOn) >= 0.5 {
            (
                self.p(Param::Attack).max(0.001),
                self.p(Param::Decay).max(0.005),
                self.p(Param::Sustain).clamp(0.0, 1.0),
                self.p(Param::Release).max(0.005),
            )
        } else {
            // Plain gate: full level while the key is held (with a few ms of fade to avoid clicks).
            (0.002, 0.005, 1.0, 0.01)
        };
        let bend = self.bend * self.p(Param::BendRange);
        let channel_pressure = self.channel_pressure;
        // Keep the mix level roughly constant whatever the source levels are.
        let src_sum = sine_lvl + saw_lvl + pulse_lvl + sub_lvl + noise_lvl * 0.7;
        let mix_norm = 0.6 / src_sum.max(1.0);
        let drive_gain = 1.0 + 6.0 * drive;
        let drive_comp = 1.0 / (1.0 + 2.0 * drive);
        let max_fc = sr * MAX_CUTOFF_RATIO;
        let det = (detune / 2400.0).exp2();

        let mono = &mut self.mono[..n];
        mono.fill(0.0);

        for v in self.voices.iter_mut() {
            if !v.active() {
                continue;
            }
            v.amp.advance(dt, aa, ad, as_, ar);
            v.filt.advance(dt, fa, fd, fs, fr);

            let pitch = v.note as f32 + bend;
            let hz = 440.0 * ((pitch - 69.0) / 12.0).exp2();
            let pressure = v.pressure.max(channel_pressure);
            let octaves = env_amt * v.filt.level
                + key_track * (pitch - 60.0) / 12.0
                + vel_amt * (v.velocity - 1.0)
                + at_amt * pressure;
            let cutoff = (base_cutoff * octaves.exp2()).clamp(20.0, max_fc);
            v.cutoff = cutoff;
            let g_target = (core::f32::consts::PI * cutoff / sr).tan();
            if v.g == 0.0 {
                v.g = g_target;
            }
            let dg = (g_target - v.g) * inv_n;
            let gain_target = v.amp.level * (0.25 + 0.75 * v.velocity * v.velocity) * mix_norm;
            let dgain = (gain_target - v.gain) * inv_n;

            let inc = [hz * det / sr, hz / det / sr];
            let sub_inc = hz * 0.5 / sr;
            let copies = if detune > 0.0 { 2 } else { 1 };
            let copy_norm = 1.0 / copies as f32;
            let (mut g, mut gain) = (v.g, v.gain);

            for out in mono.iter_mut() {
                let mut x = 0.0;
                for c in 0..copies {
                    let t = v.phase[c];
                    let d = inc[c];
                    let sine = if sine_lvl > 0.0 { sine_lvl * (core::f32::consts::TAU * t).sin() } else { 0.0 };
                    x += (sine + saw_lvl * saw(t, d) + pulse_lvl * pulse(t, d, width)) * copy_norm;
                    let mut t = t + d;
                    if t >= 1.0 {
                        t -= 1.0;
                    }
                    v.phase[c] = t;
                }
                if sub_lvl > 0.0 {
                    x += sub_lvl * pulse(v.sub_phase, sub_inc, 0.5);
                }
                let mut sp = v.sub_phase + sub_inc;
                if sp >= 1.0 {
                    sp -= 1.0;
                }
                v.sub_phase = sp;
                if noise_lvl > 0.0 {
                    x += noise_lvl * (self.rng.next() * 2.0 - 1.0);
                }
                if drive > 0.0 {
                    x = soft_clip(x * drive_gain) * drive_comp * 1.5;
                }
                g += dg;
                let y = if !filter_on {
                    x
                } else if four_pole {
                    let y1 = v.svf[0].tick(x, g, K_FIRST_STAGE, kind);
                    v.svf[1].tick(y1, g, k, kind)
                } else {
                    v.svf[0].tick(x, g, k, kind)
                };
                gain += dgain;
                *out += y * gain;
            }
            if detune == 0.0 {
                v.phase[1] = v.phase[0];
            }
            v.g = g_target;
            v.gain = gain_target;

            if v.amp.stage == Stage::Release && v.amp.level < 1e-4 {
                v.amp = Env::new();
                v.filt = Env::new();
                v.gain = 0.0;
            }
        }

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

    fn rms(x: &[f32]) -> f32 {
        (x.iter().map(|v| v * v).sum::<f32>() / x.len() as f32).sqrt()
    }

    #[test]
    fn plays_and_releases() {
        let mut s = Synth::new(48000.0);
        s.note_on(48, 100);
        s.note_on(55, 100);
        let out = render(&mut s, 300);
        let peak = out.iter().fold(0.0f32, |m, x| m.max(x.abs()));
        assert!(peak > 0.05 && peak <= 1.0, "peak {peak}");
        assert!(out.iter().all(|x| x.is_finite()));
        s.note_off(48);
        s.note_off(55);
        render(&mut s, 2000);
        assert_eq!(s.active_voices(), 0);
    }

    #[test]
    fn lower_cutoff_is_quieter_for_a_saw() {
        let level = |cutoff: f32| {
            let mut s = Synth::new(48000.0);
            s.set_param(Param::Reverb as usize, 0.0);
            s.set_param(Param::EnvAmount as usize, 0.0);
            s.set_param(Param::Resonance as usize, 0.0);
            s.set_param(Param::Cutoff as usize, cutoff);
            s.note_on(45, 127);
            let out = render(&mut s, 400);
            rms(&out[out.len() / 2..])
        };
        let bright = level(10000.0);
        let dark = level(150.0);
        assert!(dark < bright * 0.6, "dark {dark} bright {bright}");
    }

    #[test]
    fn stable_at_full_resonance_and_extremes() {
        for kind in 0..3 {
            for slope in 0..2 {
                let mut s = Synth::new(44100.0);
                s.set_param(Param::FilterType as usize, kind as f32);
                s.set_param(Param::Slope as usize, slope as f32);
                s.set_param(Param::Resonance as usize, 1.0);
                s.set_param(Param::Drive as usize, 1.0);
                s.set_param(Param::Noise as usize, 1.0);
                s.set_param(Param::Sub as usize, 1.0);
                s.set_param(Param::EnvAmount as usize, 8.0);
                s.set_param(Param::Detune as usize, 30.0);
                for n in [24u8, 60, 108] {
                    s.note_on(n, 127);
                }
                let out = render(&mut s, 500);
                assert!(out.iter().all(|x| x.is_finite() && x.abs() <= 1.0), "kind {kind} slope {slope}");
            }
        }
    }
}
