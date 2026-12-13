// Computer-keyboard and on-screen keyboard input, shared by all instruments.
// Calls noteOn(note, velocity) / noteOff(note).
// `base` is the note on the computer key A; the on-screen keyboard shows `keys` notes from `first` (default: base).
// The returned `show(note, on)` lights a key up, e.g. for notes arriving over MIDI.

const KEYMAP = 'awsedftgyhujkolp;'; // C D♭ … from the base note, piano-style on a QWERTY layout
const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = (n) => NAMES[((n % 12) + 12) % 12];

export function setupKeyboard({ container, noteOn, noteOff, base = 60, keys = 13, first = base }) {
  const down = new Set();
  const press = (note) => {
    if (down.has(note)) return;
    down.add(note);
    container?.querySelector(`[data-note="${note}"]`)?.classList.add('down');
    noteOn(note, 100);
  };
  const release = (note) => {
    if (!down.delete(note)) return;
    container?.querySelector(`[data-note="${note}"]`)?.classList.remove('down');
    noteOff(note);
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    const i = KEYMAP.indexOf(e.key.toLowerCase());
    if (i >= 0) press(base + i);
  });
  window.addEventListener('keyup', (e) => {
    const i = KEYMAP.indexOf(e.key.toLowerCase());
    if (i >= 0) release(base + i);
  });
  window.addEventListener('blur', () => [...down].forEach(release));

  if (container) {
    container.innerHTML = '';
    for (let i = 0; i < keys; i++) {
      const note = first + i;
      const black = [1, 3, 6, 8, 10].includes(note % 12);
      const el = document.createElement('button');
      el.className = 'key' + (black ? ' black' : '');
      el.dataset.note = note;
      const octave = note % 12 === 0 ? `<small>${Math.floor(note / 12) - 1}</small>` : '';
      el.innerHTML = `<span>${noteName(note)}${octave}</span><kbd>${KEYMAP[note - base] ?? ''}</kbd>`;
      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        press(note);
      });
      el.addEventListener('pointerup', () => release(note));
      el.addEventListener('pointercancel', () => release(note));
      container.appendChild(el);
    }
  }
  const show = (note, on) => container?.querySelector(`[data-note="${note}"]`)?.classList.toggle('playing', on);
  const clear = () => container?.querySelectorAll('.key.playing').forEach((el) => el.classList.remove('playing'));
  return { press, release, show, clear };
}
