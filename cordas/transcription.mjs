import { detectPitch, midiOf, strings } from './music.mjs';

function guitarPosition(midi) {
  const positions = strings.flatMap((string, i) => {
    const fret = midi - string.midi;
    return fret >= 0 && fret <= 24 ? [{ string: i + 1, fret }] : [];
  });
  return positions.sort((a, b) => a.fret - b.fret)[0];
}

export function transcribe(input, sampleRate) {
  const stride = Math.max(1, Math.floor(sampleRate / 12000));
  const rate = sampleRate / stride;
  const samples = new Float32Array(Math.floor(input.length / stride));
  for (let i = 0; i < samples.length; i++) {
    for (let j = 0; j < stride; j++) samples[i] += input[i * stride + j] / stride;
  }
  const size = Math.round(.08 * rate), hop = Math.round(.025 * rate);
  const notes = [];
  let candidate = null, count = 0, active = null;
  for (let start = 0; start + size <= samples.length; start += hop) {
    const hz = detectPitch(samples.subarray(start, start + size), rate);
    const value = hz ? midiOf(hz) : NaN;
    const round = Math.round(value);
    const midi = Math.abs(round - value) <= .35 ? round : null;
    if (candidate !== midi) {
      candidate = midi;
      count = 1;
    } else {
      count++;
    }
    if (count < 2 || midi === active) continue;
    active = midi;
    const position = midi == null ? null : guitarPosition(midi);
    if (position) {
      const seconds = (start - hop + size * .35) / rate;
      notes.push({ time: Number(Math.max(0, seconds).toFixed(3)), ...position });
    }
    if (notes.length === 3000) break;
  }
  return notes;
}
