import assert from 'node:assert/strict';
import test from 'node:test';
import {
  adapt, detectPitch, frequency, lessons, midiOf, noteWindow, recommendation, strings, targetMidi, validateChart
} from '../music.mjs';
import { transcribe } from '../transcription.mjs';

const rate = 48000;
function pluck(t, hz) {
  return .2 * Math.exp(-4 * t) * (Math.sin(2 * Math.PI * hz * t) + .3 * Math.sin(4 * Math.PI * hz * t));
}

test('detects the six open strings and rejects silence', () => {
  for (const { midi } of strings) {
    const data = Float32Array.from({ length: 4096 }, (_, i) => pluck(i / rate, frequency(midi)));
    const found = detectPitch(data, rate);
    assert.ok(found);
    assert.ok(Math.abs(midiOf(found) - midi) < .1, 'within ten cents');
  }
  assert.equal(detectPitch(new Float32Array(4096), rate), null);
});

test('live sensitivity detects a quiet string while the default floor still rejects it', () => {
  for (const { midi } of strings) {
    const data = Float32Array.from({ length: 4096 }, (_, i) => pluck(i / rate, frequency(midi)) * .045);
    assert.equal(detectPitch(data, rate), null);
    const found = detectPitch(data, rate, .003);
    assert.ok(found && Math.abs(midiOf(found) - midi) < .1);
  }
  assert.equal(detectPitch(new Float32Array(4096), rate, .0015), null);
});

test('timing accepts a short late response and stops at neighboring notes', () => {
  const notes = [{ time: 1 }, { time: 2 }, { time: 2.3 }];
  assert.ok(noteWindow(notes, 0, 1).end > 1.3);
  assert.ok(noteWindow(notes, 0, 1, .15).end > noteWindow(notes, 0, 1).end);
  assert.equal(noteWindow(notes, 1, 1, .15).end, noteWindow(notes, 2, 1, .15).start);
  assert.ok(noteWindow(notes, 0, .5).end < noteWindow(notes, 0, 1).end);
});

test('suggests slower repetition and advances a mastered beginner', () => {
  assert.deepEqual(recommendation('zero', {}), { id: 'strings', speed: .5 });
  assert.deepEqual(recommendation('chords', {}), { id: 'changes', speed: .5 });
  assert.equal(adapt(null, 1, 60).speed, .75);
  assert.equal(adapt(null, .5, 92).speed, .75);
  const strings = adapt(null, 1, 90);
  assert.deepEqual(recommendation('zero', { strings }), { id: 'scale', speed: .5 });
});

test('validates catalog maps and rejects non-monophonic or invalid positions', () => {
  for (const lesson of lessons) assert.equal(validateChart(lesson).notes.length, lesson.notes.length);
  const note = { time: 1, string: 6, fret: 0 };
  assert.throws(() => validateChart({ title: 'Dupla', notes: [note, note] }));
  assert.throws(() => validateChart({ title: 'Inválida', notes: [{ ...note, string: 7 }] }));
});

test('traditional songs have playable arrangements and keep their opening melodies', () => {
  const twinkle = lessons.find(lesson => lesson.id === 'twinkle');
  const jacques = lessons.find(lesson => lesson.id === 'jacques');
  assert.equal(validateChart(twinkle).notes.length, 42);
  assert.equal(validateChart(jacques).notes.length, 32);
  assert.deepEqual(twinkle.notes.slice(0, 7).map(targetMidi), [60, 60, 67, 67, 69, 69, 67]);
  assert.deepEqual(jacques.notes.slice(0, 4).map(targetMidi), [60, 62, 64, 60]);
});

test('transcribes two separated plucks to their measured times and playable positions', () => {
  const onsets = [[.4, 40], [1.3, 45]];
  const audio = Float32Array.from({ length: 2 * rate }, (_, i) => {
    for (const [start, midi] of onsets) {
      const t = i / rate - start;
      if (t >= 0 && t < .35) return pluck(t, frequency(midi));
    }
    return 0;
  });
  const notes = transcribe(audio, rate);
  assert.equal(notes.length, 2);
  for (const [index, note] of notes.entries()) {
    assert.equal(note.string, 6 - index);
    assert.equal(note.fret, 0);
    assert.ok(Math.abs(note.time - onsets[index][0]) < .09);
  }
});
