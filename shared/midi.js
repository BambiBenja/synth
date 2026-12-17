// Shared WebMIDI helper for all instruments.
// Usage: const midi = await setupMidi({ select, status, onMessage, sysex });   (sysex: ask for SysEx too)
// `onMessage(bytes, input)` receives raw MIDI bytes (Uint8Array) from the chosen input(s), and the MIDIInput they came from.

export async function setupMidi({ select, status, onMessage, sysex = false }) {
  const say = (text, ok) => {
    if (!status) return;
    status.textContent = text;
    status.className = ok ? 'ok' : 'err';
  };
  if (!navigator.requestMIDIAccess) {
    say('No WebMIDI in this browser (try Chrome, Edge or Firefox). The on-screen and computer keyboard still work.', false);
    return null;
  }
  let access;
  try {
    access = await navigator.requestMIDIAccess({ sysex });
  } catch (err) {
    say('MIDI access refused: ' + err.message, false);
    return null;
  }
  const stored = localStorage.getItem('synth.midi.input') || 'all';

  const refresh = () => {
    const inputs = [...access.inputs.values()];
    const current = select ? select.value || stored : 'all';
    if (select) {
      select.innerHTML = '';
      const all = new Option(`All inputs (${inputs.length})`, 'all');
      select.add(all);
      for (const input of inputs) select.add(new Option(input.name, input.id));
      select.value = [...select.options].some((o) => o.value === current) ? current : 'all';
    }
    const chosen = select ? select.value : 'all';
    for (const input of inputs) {
      input.onmidimessage = chosen === 'all' || chosen === input.id ? (e) => onMessage(e.data, input) : null;
    }
    say(inputs.length ? `MIDI ready: ${inputs.length} input${inputs.length > 1 ? 's' : ''}.` : 'MIDI ready, but no inputs are connected yet.', inputs.length > 0);
  };
  if (select) {
    select.onchange = () => {
      localStorage.setItem('synth.midi.input', select.value);
      refresh();
    };
  }
  access.onstatechange = refresh;
  refresh();
  return access;
}

// Parse raw MIDI bytes into a small event object, or null for messages we ignore.
export function parseMidi(data) {
  const [status, d1 = 0, d2 = 0] = data;
  const type = status & 0xf0;
  const channel = status & 0x0f;
  switch (type) {
    case 0x90:
      return d2 > 0 ? { type: 'noteon', channel, note: d1, velocity: d2 } : { type: 'noteoff', channel, note: d1 };
    case 0x80:
      return { type: 'noteoff', channel, note: d1 };
    case 0xb0:
      return { type: 'cc', channel, cc: d1, value: d2 };
    case 0xa0:
      return { type: 'polypressure', channel, note: d1, value: d2 };
    case 0xd0:
      return { type: 'pressure', channel, value: d1 };
    case 0xe0:
      return { type: 'bend', channel, value: ((d2 << 7) | d1) / 8192 - 1 };
    default:
      return null;
  }
}
