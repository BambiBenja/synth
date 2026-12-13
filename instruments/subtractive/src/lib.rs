//! Subtractive synth, compiled to WebAssembly for an AudioWorklet.
//!
//! The exported C ABI is deliberately tiny (no wasm-bindgen): the worklet calls `init`,
//! sends events through `note_on` / `note_off` / `set_param` / …, and calls `render`,
//! which fills two static channel buffers it can read through `out_ptr`.

pub mod synth;

use synth::{BLOCK, Synth};

/// Largest render request (Web Audio's render quantum is 128 frames).
const MAX_FRAMES: usize = 1024;

static mut SYNTH: *mut Synth = core::ptr::null_mut();
static mut OUT: [f32; 2 * MAX_FRAMES] = [0.0; 2 * MAX_FRAMES];

fn synth() -> Option<&'static mut Synth> {
    // SAFETY: wasm audio runs on a single thread; SYNTH is set once by `init`.
    unsafe { SYNTH.as_mut() }
}

#[unsafe(no_mangle)]
pub extern "C" fn init(sample_rate: f32) {
    let s = Box::new(Synth::new(sample_rate));
    unsafe {
        if !SYNTH.is_null() {
            drop(Box::from_raw(SYNTH));
        }
        SYNTH = Box::into_raw(s);
    }
}

/// Pointer to the output buffer: `MAX_FRAMES` left samples followed by `MAX_FRAMES` right samples.
#[unsafe(no_mangle)]
pub extern "C" fn out_ptr() -> *const f32 {
    core::ptr::addr_of!(OUT) as *const f32
}

#[unsafe(no_mangle)]
pub extern "C" fn max_frames() -> u32 {
    MAX_FRAMES as u32
}

/// Render `frames` frames into the output buffer.
#[unsafe(no_mangle)]
pub extern "C" fn render(frames: u32) {
    let Some(s) = synth() else { return };
    let frames = (frames as usize).min(MAX_FRAMES);
    // SAFETY: single-threaded; no other reference to OUT exists during this call.
    let out = unsafe { &mut *core::ptr::addr_of_mut!(OUT) };
    let (left, right) = out.split_at_mut(MAX_FRAMES);
    let mut i = 0;
    while i < frames {
        let n = (frames - i).min(BLOCK);
        s.render_block(&mut left[i..i + n], &mut right[i..i + n]);
        i += n;
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn note_on(note: u32, velocity: u32) {
    if let Some(s) = synth() {
        s.note_on(note.min(127) as u8, velocity.min(127) as u8);
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn note_off(note: u32) {
    if let Some(s) = synth() {
        s.note_off(note.min(127) as u8);
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn sustain(down: u32) {
    if let Some(s) = synth() {
        s.sustain(down != 0);
    }
}

/// Polyphonic aftertouch, `amount` 0..127.
#[unsafe(no_mangle)]
pub extern "C" fn poly_pressure(note: u32, amount: u32) {
    if let Some(s) = synth() {
        s.poly_pressure(note.min(127) as u8, amount.min(127) as f32 / 127.0);
    }
}

/// Channel pressure, `amount` 0..127.
#[unsafe(no_mangle)]
pub extern "C" fn channel_pressure(amount: u32) {
    if let Some(s) = synth() {
        s.channel_pressure(amount.min(127) as f32 / 127.0);
    }
}

/// Pitch bend in -1..1.
#[unsafe(no_mangle)]
pub extern "C" fn pitch_bend(amount: f32) {
    if let Some(s) = synth() {
        s.pitch_bend(amount);
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn all_notes_off() {
    if let Some(s) = synth() {
        s.all_notes_off();
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn set_param(id: u32, value: f32) {
    if let Some(s) = synth() {
        s.set_param(id as usize, value);
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn active_voices() -> u32 {
    synth().map_or(0, |s| s.active_voices() as u32)
}

/// Current cutoff in Hz of the most recently started voice that is still sounding
/// (or the resting cutoff when nothing plays). Used by the page to animate the filter curve.
#[unsafe(no_mangle)]
pub extern "C" fn display_cutoff() -> f32 {
    synth().map_or(0.0, |s| s.display_cutoff())
}

/// Filter envelope level (0..1) of that same voice, for the page's envelope plot.
#[unsafe(no_mangle)]
pub extern "C" fn display_filter_env() -> f32 {
    synth().map_or(0.0, |s| s.display_filter_env())
}

/// Amplitude envelope level (0..1) of that same voice.
#[unsafe(no_mangle)]
pub extern "C" fn display_amp_env() -> f32 {
    synth().map_or(0.0, |s| s.display_amp_env())
}

/// Note number of that voice, or -1 when nothing plays.
#[unsafe(no_mangle)]
pub extern "C" fn display_note() -> i32 {
    synth().map_or(-1, |s| s.display_note())
}
