// Computer-keyboard and on-screen keyboard input, shared by all instruments.
// Calls noteOn(note, velocity) / noteOff(note).

const KEYMAP = 'awsedftgyhujkolp;'; // C D♭ … from the base note, piano-style on a QWERTY layout
const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = (n) => NAMES[((n % 12) + 12) % 12];

export function setupKeyboard({ container, noteOn, noteOff, base = 60, keys = 13 }) {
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
      const note = base + i;
      const black = [1, 3, 6, 8, 10].includes(note % 12);
      const el = document.createElement('button');
      el.className = 'key' + (black ? ' black' : '');
      el.dataset.note = note;
      el.innerHTML = `<span>${noteName(note)}</span><kbd>${KEYMAP[i] ?? ''}</kbd>`;
      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        press(note);
      });
      el.addEventListener('pointerup', () => release(note));
      el.addEventListener('pointercancel', () => release(note));
      container.appendChild(el);
    }
  }
  return { press, release };
}
