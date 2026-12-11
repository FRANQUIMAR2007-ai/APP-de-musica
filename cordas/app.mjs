import { strings, frequency, midiOf, noteName, targetMidi, lessons, validateChart, detectPitch, noteWindow, guides, chordShapes, recommendation, adapt } from './music.mjs';

const $ = id => document.getElementById(id);
const tabs = [...document.querySelectorAll('[data-tab]')];
const storeKey = 'cordas:ranking:v1';
let ranking;
try { ranking = JSON.parse(localStorage.getItem(storeKey)) || {}; } catch { ranking = {}; }
const profileKey = 'cordas:profile:v1';
let profile;
try { profile = JSON.parse(localStorage.getItem(profileKey)); } catch { /* Use a new profile. */ }
if (!profile?.progress || !['zero', 'chords', 'advanced'].includes(profile.experience)) {
  profile = { experience: 'zero', progress: {} };
}
$('experience').value = profile.experience;
let lesson = lessons[0], view = 'treino', selectedString = 6, context, stream, source, analyser, samples, micSink;
let pendingMic = false, lastPitchAt = 0, lastObserved = null, stableFrames = 0, fired = false;
let pitchStarted = 0, previousLevel = 0, micPitchAt = -Infinity, micPitch = null;
let tunerReading = null;
const tunerHoldMs = 500;
const tuningMode = $('tuning-mode');
const reference = $('reference-audio');
let referenceQuietAt = 0;
let game, animation, audio;
let guitarSamples, demoPluck;
let importId = 0;

function status(message, tone = '') {
  $('feedback').textContent = message;
  $('feedback').dataset.tone = tone;
}

function makeRow(item, index) {
  const button = document.createElement('button');
  button.className = 'lesson-row';
  button.type = 'button';
  button.setAttribute('aria-pressed', String(lesson === item));
  const number = document.createElement('span');
  number.className = 'number';
  number.textContent = String(index + 1).padStart(2, '0');
  const text = document.createElement('span');
  const title = document.createElement('strong');
  title.textContent = item.title;
  const detail = document.createElement('small');
  detail.textContent = item.level + ' · ' + item.detail;
  const arrow = document.createElement('span');
  arrow.className = 'arrow';
  arrow.textContent = '›';
  text.append(title, detail);
  button.append(number, text, arrow);
  button.onclick = () => { selectLesson(item); navigate('treino'); };
  return button;
}

function renderLessons() {
  for (const id of ['lesson-list', 'library-list']) $(id).replaceChildren(...lessons.map(makeRow));
  const selector = $('rank-lesson');
  const previous = selector.value;
  selector.replaceChildren(...lessons.filter(item => !item.id.startsWith('custom-')).map(item => new Option(item.title, item.id)));
  if (lessons.some(item => item.id === previous)) selector.value = previous;
}

function saveProfile() {
  try { localStorage.setItem(profileKey, JSON.stringify(profile)); } catch { /* Continue in memory. */ }
}

function renderCoach() {
  const { id, speed } = recommendation(profile.experience, profile.progress);
  const item = lessons.find(entry => entry.id === id);
  const previous = profile.progress[id];
  const last = previous?.accuracy;
  $('recommendation').textContent = 'Treino sugerido: ' + item.title + ' a ' + speed * 100 + '%.' +
    (last == null ? '' : ' Última precisão nesta aula: ' + last + '%.') +
    (previous?.weakString ? ' Dê atenção à ' + previous.weakString + 'ª corda.' : '');
  $('suggested').onclick = () => {
    selectLesson(item);
    $('speed').value = String(speed).replace(/^0\./, '.');
  };
}
$('experience').onchange = event => {
  profile.experience = event.target.value;
  saveProfile();
  renderCoach();
};

function renderGuide() {
  $('guide-title').textContent = lesson.title;
  $('guide').replaceChildren(...(guides[lesson.id] || ['Observe a corda e a casa de cada nota. Use a demonstração para conferir a sincronia.']).map(text => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  }));
  renderChord(lesson.notes.find(note => note.chord)?.chord);
}

function renderChord(chord) {
  const shape = Object.hasOwn(chordShapes, chord) ? chordShapes[chord] : null;
  $('chord-guide').hidden = !shape;
  if (!shape || $('chord-guide').dataset.chord === chord) return;
  $('chord-guide').dataset.chord = chord;
  $('chord-name').textContent = chord + ' · da 6ª à 1ª corda';
  $('chord-frets').replaceChildren(...shape.map((fret, index) => {
    const cell = document.createElement('span');
    cell.className = 'number';
    cell.textContent = fret;
    cell.title = (6 - index) + 'ª corda';
    return cell;
  }));
}

function renderRanking() {
  const id = $('rank-lesson').value;
  const rows = Array.isArray(ranking[id]) ? ranking[id] : [];
  const list = $('ranks');
  list.replaceChildren();
  for (const row of rows) {
    const li = document.createElement('li');
    li.textContent = row.points + ' pontos · ' + row.accuracy + '% de precisão · ' +
      new Date(row.date).toLocaleDateString('pt-BR');
    list.append(li);
  }
  if (!rows.length) {
    const li = document.createElement('li');
    li.textContent = 'Nenhuma sessão registrada nesta aula.';
    list.append(li);
  }
}

function showView(next) {
  if (!tabs.some(tab => tab.dataset.tab === next)) next = 'treino';
  if (view !== next && game?.phase === 'playing') pause();
  if (view === 'afinador' && view !== next) reference.pause();
  view = next;
  for (const tab of tabs) {
    const active = tab.dataset.tab === view;
    $(tab.dataset.tab).hidden = !active;
    if (active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  if (view === 'ranking') renderRanking();
}

function navigate(next) {
  if (location.hash !== '#' + next) location.hash = next;
  showView(next);
}
for (const button of document.querySelectorAll('[data-tab],[data-go]')) {
  button.onclick = () => navigate(button.dataset.tab || button.dataset.go);
}
window.addEventListener('hashchange', () => showView(location.hash.slice(1)));

const laneElements = strings.map((string, i) => {
  const lane = document.createElement('div');
  lane.className = 'lane';
  lane.style.setProperty('--lane', string.color);
  lane.textContent = (i + 1) + 'ª ' + string.name;
  $('lanes').prepend(lane);
  const button = document.createElement('button');
  button.className = 'outline';
  button.textContent = (i + 1) + 'ª · ' + noteName(string.midi);
  button.onclick = () => {
    reference.pause();
    selectedString = i + 1;
    renderStrings();
    resetTuner();
  };
  $('strings').append(button);
  return lane;
});

function renderStrings() {
  [...$('strings').children].forEach((button, i) => {
    button.setAttribute('aria-pressed', String(i + 1 === selectedString));
  });
}

function resetTuner() {
  tunerReading = null;
  updateTuner(null, performance.now());
}

function updateTuner(hz, now) {
  const chromatic = tuningMode.value === 'chromatic';
  const meter = $('tuning-meter');
  if (hz) tunerReading = { hz, at: now };
  const target = chromatic ? (tunerReading ? Math.round(midiOf(tunerReading.hz)) : null) : strings[selectedString - 1].midi;
  $('tuning-target').textContent = chromatic ? 'Nota mais próxima' : selectedString + 'ª corda · Alvo: ' + noteName(target) + ' · ' + frequency(target).toFixed(1) + ' Hz';
  let message = 'Conecte o microfone para começar.';
  if (stream) message = chromatic ? 'Toque uma nota de cada vez.' : 'Dedilhe a corda escolhida e deixe soar.';
  let tone = '';
  let detail = '';
  let detected = '—';
  meter.hidden = !tunerReading;
  if (tunerReading) {
    const midi = midiOf(tunerReading.hz);
    const cents = Math.round(100 * (midi - target));
    const held = now - tunerReading.at >= tunerHoldMs;
    tone = Math.abs(cents) <= 5 ? 'in-tune' : cents < 0 ? 'low' : 'high';
    message = tone === 'in-tune' ? '✓ Afinada' : tone === 'low' ? 'Muito frouxa · aperte a tarraxa' : 'Muito apertada · afrouxe a tarraxa';
    if (tone !== 'in-tune' && Math.abs(cents) <= 15) {
      message = tone === 'low' ? 'Quase lá · aperte só um pouco' : 'Quase lá · afrouxe só um pouco';
    }
    if (held) message = 'Última leitura: ' + message;
    detail = (cents > 0 ? '+' : '') + cents + ' cents · ' + (held ? 'Toque de novo para atualizar.' : 'Ajuste até chegar ao centro.');
    detected = noteName(Math.round(midi)) + ' · ' + tunerReading.hz.toFixed(1) + ' Hz';
    meter.style.setProperty('--needle', (50 + Math.max(-50, Math.min(50, cents))) + '%');
    meter.dataset.held = String(held);
  }
  meter.dataset.tone = $('tuning-status').dataset.tone = tone;
  $('detected').textContent = detected;
  if ($('tuning-status').textContent !== message) $('tuning-status').textContent = message;
  $('tuning-detail').textContent = detail;
}

async function audioContext() {
  context ||= new AudioContext();
  await context.resume();
  return context;
}

function tone(midi, duration = .22, volume = .12) {
  if (!context || context.state !== 'running') return;
  const osc = context.createOscillator(), gain = context.createGain();
  const now = context.currentTime;
  osc.type = 'sine';
  osc.frequency.value = frequency(midi);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(.001, now + duration);
  osc.connect(gain).connect(context.destination);
  osc.start();
  osc.stop(now + duration);
}

async function loadGuitarSamples() {
  if (guitarSamples) return;
  guitarSamples = await Promise.all(strings.map(async (_, index) => {
    const response = await fetch('./referencia-' + (index + 1) + '.mp3');
    if (!response.ok) throw new Error('guitar-sample');
    return context.decodeAudioData(await response.arrayBuffer());
  }));
}

function stopDemoPluck() {
  if (!demoPluck) return;
  demoPluck.stop();
  demoPluck = null;
}

function playDemoNote(note) {
  if (!guitarSamples || context.state !== 'running') {
    tone(targetMidi(note));
    return;
  }
  stopDemoPluck();
  const pluck = context.createBufferSource();
  pluck.buffer = guitarSamples[note.string - 1];
  pluck.playbackRate.value = 2 ** (note.fret / 12);
  pluck.connect(context.destination);
  pluck.onended = () => { if (demoPluck === pluck) demoPluck = null; };
  pluck.start();
  demoPluck = pluck;
}

$('reference').onclick = async () => {
  const message = $('reference-message');
  if (!reference.paused) {
    reference.pause();
    return;
  }
  reference.src = './referencia-' + selectedString + '.mp3';
  message.textContent = '';
  try {
    await reference.play();
  } catch (error) {
    if (error.name !== 'AbortError') message.textContent = 'O navegador não conseguiu reproduzir o áudio de referência.';
  }
};
reference.addEventListener('play', () => {
  $('reference').textContent = 'Parar referência';
  $('reference-message').textContent = 'Tocando ' + noteName(strings[selectedString - 1].midi) + ' no violão.';
});
reference.addEventListener('pause', () => {
  referenceQuietAt = performance.now() + 250;
  $('reference').textContent = 'Ouvir corda de referência';
  $('reference-message').textContent = '';
});
tuningMode.addEventListener('change', () => {
  reference.pause();
  const chromatic = tuningMode.value === 'chromatic';
  $('strings').hidden = $('reference').hidden = chromatic;
  $('tuning-instructions').textContent = chromatic ? 'Toque uma nota de cada vez. O afinador mostra a nota mais próxima.' :
    'Escolha uma corda e dedilhe sem pressionar nenhuma casa. Ajuste a tarraxa aos poucos e toque de novo para conferir.';
  resetTuner();
});

function resetDetection() {
  lastObserved = null;
  stableFrames = 0;
  fired = false;
  pitchStarted = previousLevel = 0;
}

const micDevice = $('mic-device');
const mediaDevices = navigator.mediaDevices;
let selectedDevice = '';
let deviceListRequest = 0;

async function listMicrophones() {
  const request = ++deviceListRequest;
  let devices;
  try { devices = await mediaDevices?.enumerateDevices?.(); } catch { return; }
  if (!devices || request !== deviceListRequest) return;
  const inputs = devices.filter(device => device.kind === 'audioinput' && device.deviceId && device.deviceId !== 'default');
  const options = inputs.map((device, index) => new Option(device.label || 'Microfone ' + (index + 1), device.deviceId));
  if (selectedDevice && !inputs.some(device => device.deviceId === selectedDevice)) {
    options.push(new Option('Entrada escolhida (indisponível)', selectedDevice));
  }
  micDevice.replaceChildren(new Option('Microfone padrão', ''), ...options);
  micDevice.value = selectedDevice;
}

function setMicStatus(message) {
  $('mic-status').textContent = message;
}

function disconnectMic(message = 'Microfone desconectado.') {
  stream?.getTracks().forEach(track => track.stop());
  source?.disconnect();
  analyser?.disconnect();
  stream = source = analyser = samples = null;
  $('mic-check').hidden = true;
  micPitchAt = -Infinity;
  $('mic').classList.remove('active');
  $('mic').setAttribute('aria-pressed', 'false');
  $('mic-label').textContent = 'Conectar microfone';
  resetDetection();
  if (game?.phase === 'playing' && !game.demo) pause();
  resetTuner();
  setMicStatus(message);
  status(message);
  void listMicrophones();
}

async function connectMic(deviceId = selectedDevice) {
  if (pendingMic) return false;
  pendingMic = true;
  $('mic').disabled = micDevice.disabled = true;
  let candidate;
  let candidateSource;
  let nextAnalyser;
  try {
    if (!mediaDevices?.getUserMedia) throw new Error('secure-context');
    const ctx = await audioContext();
    candidate = await mediaDevices.getUserMedia({ audio: {
      echoCancellation: false, autoGainControl: false, noiseSuppression: false,
      ...(deviceId ? { deviceId: { exact: deviceId } } : {})
    } });
    const input = candidate.getAudioTracks()[0];
    if (!input || input.readyState === 'ended') throw new Error('no-audio-track');
    nextAnalyser = ctx.createAnalyser();
    nextAnalyser.fftSize = 4096;
    candidateSource = ctx.createMediaStreamSource(candidate);
    candidateSource.connect(nextAnalyser);
    // Keep the input graph active without sending microphone sound to the speakers.
    if (!micSink) {
      micSink = ctx.createGain();
      micSink.gain.value = 0;
      micSink.connect(ctx.destination);
    }
    nextAnalyser.connect(micSink);

    if (stream && game?.phase === 'playing' && !game.demo) pause();
    stream?.getTracks().forEach(track => track.stop());
    source?.disconnect();
    analyser?.disconnect();
    stream = candidate;
    source = candidateSource;
    analyser = nextAnalyser;
    samples = new Float32Array(analyser.fftSize);
    micPitchAt = -Infinity;
    $('mic-check').hidden = false;
    selectedDevice = deviceId;
    micDevice.value = selectedDevice;
    resetDetection();
    input.addEventListener('ended', () => {
      if (stream === candidate) disconnectMic('O microfone foi desconectado. Escolha uma entrada ou reconecte o dispositivo.');
    }, { once: true });

    $('mic').classList.add('active');
    $('mic').setAttribute('aria-pressed', 'true');
    $('mic-label').textContent = 'Microfone conectado';
    resetTuner();
    setMicStatus('Entrada ativa: ' + (input.label || micDevice.selectedOptions[0]?.text || 'Microfone padrão'));
    status('Microfone conectado. Toque uma nota de cada vez.');
    void listMicrophones();
    return true;
  } catch (error) {
    candidate?.getTracks().forEach(track => track.stop());
    candidateSource?.disconnect();
    nextAnalyser?.disconnect();
    let message = 'Microfone indisponível. Confira a permissão do navegador e o dispositivo de entrada.';
    if (error.message === 'secure-context') {
      message = 'Abra o app em HTTPS ou localhost para usar o microfone.';
    } else if (deviceId && ['NotFoundError', 'OverconstrainedError'].includes(error.name)) {
      message = 'A entrada escolhida está indisponível. Selecione outro microfone ou use o padrão.';
    }
    if (stream) {
      message += ' A entrada anterior continua ativa.';
    } else {
      $('tuning-status').textContent = message;
      $('curtain-text').textContent = message;
    }
    micDevice.value = selectedDevice;
    setMicStatus(message);
    status(message, 'miss');
    return false;
  } finally {
    pendingMic = false;
    $('mic').disabled = micDevice.disabled = false;
  }
}

$('mic').onclick = () => {
  if (stream) disconnectMic();
  else void connectMic();
};
micDevice.onchange = () => {
  if (stream) void connectMic(micDevice.value);
  else {
    selectedDevice = micDevice.value;
    setMicStatus('');
  }
};
mediaDevices?.addEventListener?.('devicechange', listMicrophones);
void listMicrophones();

function score() {
  $('points').textContent = game.points.toLocaleString('pt-BR');
  $('combo').textContent = game.combo + '×';
  $('accuracy').textContent = game.next ? Math.round(100 * game.hits / game.next) + '%' : '—';
  $('progress').textContent = game.next + ' / ' + lesson.notes.length + ' notas';
  const note = lesson.notes[game.next];
  $('next-note').textContent = note ? 'Toque a ' + note.string + 'ª corda · ' + noteName(targetMidi(note)) +
    ' · ' + (note.fret ? 'Casa ' + note.fret : 'Corda solta') : 'Última nota concluída';
  laneElements.forEach((lane, index) => lane.classList.toggle('target', note?.string === index + 1));
}

function elapsed() {
  if (game.phase !== 'playing') return game.offset;
  if (audio && !audio.ended) return audio.currentTime;
  return game.offset + (performance.now() - game.started) / 1000 * game.speed;
}

function animateResult(note, result, label) {
  const lane = laneElements[note.string - 1];
  lane.querySelector('.note-result')?.remove();
  const effect = document.createElement('span');
  effect.className = 'note-result';
  effect.dataset.result = result;
  effect.setAttribute('aria-hidden', 'true');
  effect.textContent = label;
  effect.addEventListener('animationend', () => effect.remove(), { once: true });
  lane.append(effect);
}

function playResult(hit, note, heard) {
  game.next++;
  if (hit) {
    game.hits++;
    game.combo++;
    game.points += 100 + Math.min(game.combo - 1, 10) * 10;
    animateResult(note, 'hit', '✓ Acertou');
    status('✓ ' + noteName(targetMidi(note)) + ' no tempo!', 'hit');
  } else {
    game.combo = 0;
    game.missedStrings[note.string - 1]++;
    animateResult(note, heard == null ? 'late' : 'wrong', heard == null ? '− Nota perdida' : '× Nota errada');
    status((heard == null ? 'Nota perdida' : 'Você tocou ' + noteName(heard)) +
      ' · tente ' + noteName(targetMidi(note)), 'miss');
  }
  score();
}

function renderMarkers(time) {
  const fragment = document.createDocumentFragment();
  const travel = 2.7;
  for (let i = game.next; i < lesson.notes.length; i++) {
    const note = lesson.notes[i], ahead = note.time - time;
    if (ahead > travel) break;
    if (ahead < -.4) continue;
    const marker = document.createElement('div');
    marker.className = 'marker';
    marker.style.left = (18 + 80 * ahead / travel) + '%';
    const row = (6.5 - note.string) / 6;
    marker.style.top = `calc(${row * 100}% + ${12 - row * 24}px)`;
    marker.style.setProperty('--lane', strings[note.string - 1].color);
    marker.textContent = note.fret;
    marker.title = noteName(targetMidi(note)) + ', corda ' + note.string + ', casa ' + note.fret;
    fragment.append(marker);
    if (game.guided) break;
  }
  $('markers').replaceChildren(fragment);
}

function setCue(time, showPreview = true) {
  while (game.cueIndex < lesson.notes.length && lesson.notes[game.cueIndex].time <= time) {
    const note = lesson.notes[game.cueIndex++];
    if (note.chord) {
      game.chord = note.chord;
      renderChord(note.chord);
    }
    if (note.lyric) game.lyric = note.lyric;
  }
  let upcoming;
  if (showPreview) {
    for (let index = game.cueIndex; index < lesson.notes.length; index++) {
      const note = lesson.notes[index];
      if (note.time - time > 2 * game.speed) break;
      if (note.chord && note.chord !== game.chord) {
        upcoming = note.chord;
        break;
      }
    }
  }
  const cue = [game.chord && 'Acorde: ' + game.chord, upcoming && 'Prepare: ' + upcoming, game.lyric].filter(Boolean).join(' · ');
  if ($('cue').textContent !== cue) $('cue').textContent = cue;
}

function finish() {
  game.offset = elapsed();
  game.phase = 'finished';
  audio?.pause();
  $('pause').disabled = true;
  $('speed').disabled = false;
  $('curtain').hidden = false;
  $('curtain-title').textContent = game.demo ? 'Demonstração concluída' : 'Treino concluído!';
  $('curtain-text').textContent = game.points.toLocaleString('pt-BR') + ' pontos · ' + $('accuracy').textContent + ' de precisão';
  if (!game.demo && !game.guided && !lesson.id.startsWith('custom-')) {
    const accuracy = Math.round(100 * game.hits / lesson.notes.length);
    const previous = profile.progress[lesson.id];
    const progress = adapt(previous, game.speed, accuracy);
    if (progress !== previous) {
      const most = Math.max(...game.missedStrings);
      progress.weakString = most ? game.missedStrings.indexOf(most) + 1 : null;
      profile.progress[lesson.id] = progress;
    }
    saveProfile();
    renderCoach();
  }
  const saved = !game.demo && !game.guided && game.speed === 1 && !!game.hits && !lesson.audioUrl && !lesson.id.startsWith('custom-');
  if (saved) {
    const rows = Array.isArray(ranking[lesson.id]) ? ranking[lesson.id] : [];
    rows.push({ points: game.points, accuracy: Math.round(100 * game.hits / lesson.notes.length), date: Date.now() });
    ranking[lesson.id] = rows.sort((a, b) => b.points - a.points || b.accuracy - a.accuracy).slice(0, 10);
    try { localStorage.setItem(storeKey, JSON.stringify(ranking)); } catch {
      status('Seu navegador bloqueou o armazenamento. O resultado fica nesta sessão.');
    }
  }
}

function tick() {
  if (game.phase !== 'playing') return;
  const time = elapsed();
  if (game.guided) {
    const target = lesson.notes[game.next];
    if (!target) {
      finish();
      return;
    }
    if (game.renderedNote !== game.next) {
      game.renderedNote = game.next;
      setCue(target.time, false);
      renderMarkers(target.time);
    }
    animation = requestAnimationFrame(tick);
    return;
  }
  for (let note; (note = lesson.notes[game.next]);) {
    if (game.demo && time >= note.time) {
      if (!audio) playDemoNote(note);
      playResult(true, note);
    } else if (time > noteWindow(lesson.notes, game.next, game.speed, Number($('timing').value)).end + .18 * game.speed) playResult(false, note);
    else break;
  }
  setCue(time);
  renderMarkers(time);
  if (game.next === lesson.notes.length && time >= lesson.notes.at(-1).time + .45) finish();
  else animation = requestAnimationFrame(tick);
}

function listen(now) {
  requestAnimationFrame(listen);
  if (!analyser || now - lastPitchAt < 38 || !reference.paused || now < referenceQuietAt) return;
  lastPitchAt = now;
  analyser.getFloatTimeDomainData(samples);
  const minimumLevel = Number($('mic-sensitivity').value);
  const hz = detectPitch(samples, context.sampleRate, minimumLevel);
  let energy = 0;
  const levelSamples = samples.length / 2;
  for (let i = levelSamples; i < samples.length; i++) energy += samples[i] ** 2;
  const level = Math.sqrt(energy / levelSamples);
  $('mic-level').value = Math.max(0, 60 + 20 * Math.log10(Math.max(.001, level)));
  if (hz) {
    micPitch = noteName(Math.round(midiOf(hz)));
    micPitchAt = now;
  }
  const reading = now - micPitchAt < 750 ? 'Nota detectada: ' + micPitch :
    level >= minimumLevel ? 'Há sinal. Dedilhe uma corda por vez.' : 'Sinal baixo. Dedilhe perto do microfone.';
  if ($('mic-reading').textContent !== reading) $('mic-reading').textContent = reading;
  if (view === 'afinador') updateTuner(hz, now);
  if (view !== 'treino' || game.phase !== 'playing' || game.demo) return;
  const rising = level > Math.max(minimumLevel, previousLevel * 1.6, previousLevel + .002);
  previousLevel = level;
  if (!hz) {
    if (level < minimumLevel) resetDetection();
    return;
  }
  const value = midiOf(hz), midi = Math.round(value);
  if (Math.abs(value - midi) > .45) return;
  const time = elapsed() - samples.length / (2 * context.sampleRate) * game.speed;
  if (lastObserved !== midi || (fired && rising && time - pitchStarted > .12 * game.speed)) {
    lastObserved = midi;
    stableFrames = 1;
    fired = false;
    pitchStarted = time;
    return;
  }
  stableFrames++;
  if (fired || stableFrames < 2) return;
  if (game.guided) {
    const target = lesson.notes[game.next];
    if (!target) return;
    fired = true;
    if (midi === targetMidi(target)) playResult(true, target, midi);
    else {
      game.combo = 0;
      animateResult(target, 'wrong', '× Nota errada');
      status('Você tocou ' + noteName(midi) + ' · tente ' + noteName(targetMidi(target)), 'miss');
      score();
    }
    return;
  }
  const extraTime = Number($('timing').value);
  let note = lesson.notes[game.next];
  while (note && pitchStarted > noteWindow(lesson.notes, game.next, game.speed, extraTime).end) {
    playResult(false, note);
    note = lesson.notes[game.next];
  }
  if (!note) return;
  const { start } = noteWindow(lesson.notes, game.next, game.speed, extraTime);
  const matching = midi === targetMidi(note);
  const tooEarly = pitchStarted < start - .10 * game.speed;
  if (time < start && !tooEarly) return;
  fired = true;
  if (tooEarly) {
    if (matching && start - pitchStarted < .4 * game.speed) status('Nota adiantada · dedilhe de novo perto da linha verde.');
    return;
  }
  playResult(matching, note, midi);
}

function pause() {
  game.offset = elapsed();
  game.phase = 'paused';
  audio?.pause();
  stopDemoPluck();
  cancelAnimationFrame(animation);
  $('pause').textContent = 'Continuar';
  status('Treino pausado.');
}

async function resume() {
  if (!game.demo && !stream) {
    status('Conecte o microfone para continuar.', 'miss');
    return;
  }
  const current = game;
  const track = audio;
  if (track) {
    try { await track.play(); } catch {
      if (current === game) status('Não foi possível tocar o áudio importado.', 'miss');
      return;
    }
  }
  if (current !== game || view !== 'treino' || (!current.demo && !stream)) {
    track?.pause();
    return;
  }
  game.started = performance.now();
  game.phase = 'playing';
  $('pause').textContent = 'Pausar';
  $('pause').disabled = false;
  resetDetection();
  tick();
}

function reset() {
  cancelAnimationFrame(animation);
  audio?.pause();
  stopDemoPluck();
  audio = null;
  game = { phase: 'idle', offset: 0, next: 0, hits: 0, points: 0, combo: 0, cueIndex: 0, missedStrings: Array(6).fill(0) };
  for (const lane of laneElements) lane.querySelector('.note-result')?.remove();
  $('markers').replaceChildren();
  $('cue').textContent = '';
  $('curtain').hidden = false;
  $('curtain-title').textContent = 'Pronto para tocar?';
  $('curtain-text').textContent = 'Conecte seu microfone ou experimente a demonstração.';
  $('pause').textContent = 'Pausar';
  $('pause').disabled = true;
  $('speed').disabled = false;
  status('Toque uma corda de cada vez.');
  score();
  renderGuide();
}

function selectLesson(item) {
  lesson = item;
  const guided = !item.audioUrl && (item.level === 'Iniciante' || item.id === 'changes');
  $('speed').querySelector('[value="guided"]').disabled = Boolean(item.audioUrl);
  $('speed').value = guided ? 'guided' : profile.experience === 'zero' ? '.5' : '1';
  $('lesson-name').textContent = lesson.title;
  $('level').textContent = lesson.level.toUpperCase() + ' · ' + String(lessons.indexOf(item) + 1).padStart(2, '0');
  reset();
  renderLessons();
}

let starting = false;
async function begin(demo) {
  if (starting) return;
  const selected = lesson;
  const idle = game;
  starting = true;
  $('play').disabled = $('demo').disabled = true;
  try {
    if (!demo && !stream && !await connectMic()) return;
    if (!demo && context?.state !== 'running') {
      try { await audioContext(); } catch {
        status('O navegador não conseguiu ativar o áudio.', 'miss');
        return;
      }
    }
    if (demo) {
      try {
        await audioContext();
        if (!selected.audioUrl) await loadGuitarSamples();
      } catch { /* Visual demonstration and synthesized notes are still available. */ }
    }
    if (selected !== lesson || idle !== game || view !== 'treino') return;
    reset();
    game.demo = demo;
    const guided = $('speed').value === 'guided';
    game.guided = guided && !demo && !lesson.audioUrl;
    game.speed = guided ? .5 : Number($('speed').value);
    game.phase = 'paused';
    if (lesson.audioUrl) {
      audio = new Audio(lesson.audioUrl);
      audio.playbackRate = game.speed;
      const track = audio;
      const current = game;
      track.addEventListener('ended', () => {
        if (game !== current) return;
        game.offset = track.currentTime;
        game.started = performance.now();
      }, { once: true });
    }
    await resume();
    if (game.phase !== 'playing') return;
    $('curtain').hidden = true;
    $('speed').disabled = true;
    status(demo ? 'Demonstração · acompanhe as casas na pista.' : game.guided ? 'Toque a nota indicada. O treino espera pelo acerto.' : 'Toque quando a nota passar pela linha verde.');
  } finally {
    starting = false;
    $('play').disabled = $('demo').disabled = false;
  }
}

$('play').onclick = () => begin(false);
$('demo').onclick = () => begin(true);
$('reset').onclick = reset;
$('pause').onclick = () => { if (game.phase === 'playing') pause(); else void resume(); };
$('rank-lesson').onchange = renderRanking;
let reviewAudio, importing = false;

function addChart(chart, audioFile) {
  const item = validateChart(chart);
  item.id = 'custom-' + (++importId);
  if (audioFile?.size) item.audioUrl = URL.createObjectURL(audioFile);
  lessons.push(item);
  selectLesson(item);
  navigate('treino');
  $('import-status').textContent = 'Mapa importado para esta sessão.';
  $('import').reset();
  $('review').hidden = true;
  reviewAudio = null;
}

function transcribeInWorker(samples, sampleRate) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('./transcribe-worker.mjs', { type: 'module' });
    const stop = () => { clearTimeout(timer); worker.terminate(); };
    const timer = setTimeout(() => { stop(); reject(new Error('A análise demorou demais. Tente um trecho mais curto.')); }, 45000);
    worker.onmessage = ({ data }) => {
      stop();
      if (data.error) reject(new Error(data.error));
      else resolve(data.notes);
    };
    worker.onerror = () => { stop(); reject(new Error('O navegador não conseguiu analisar o áudio.')); };
    worker.postMessage({ samples, sampleRate }, [samples.buffer]);
  });
}

$('import').onsubmit = async event => {
  event.preventDefault();
  if (importing) return;
  const form = event.currentTarget;
  const chartFile = form.elements.chart.files[0], audioFile = form.elements.audio.files[0];
  $('import-button').disabled = importing = true;
  $('review').hidden = true;
  reviewAudio = null;
  try {
    if (chartFile) {
      if (chartFile.size > 1_000_000) throw new Error('Escolha um mapa JSON de até 1 MB.');
      addChart(JSON.parse(await chartFile.text()), audioFile);
      return;
    }
    if (!audioFile?.size || audioFile.size > 30_000_000) {
      throw new Error('Escolha um mapa JSON ou uma gravação de até 30 MB.');
    }
    $('import-status').textContent = 'Analisando áudio neste dispositivo…';
    const ctx = await audioContext();
    let buffer;
    try { buffer = await ctx.decodeAudioData(await audioFile.arrayBuffer()); } catch {
      throw new Error('Formato de áudio indisponível neste navegador.');
    }
    if (buffer.duration > 240) throw new Error('Escolha uma gravação de até quatro minutos.');
    const notes = await transcribeInWorker(new Float32Array(buffer.getChannelData(0)), buffer.sampleRate);
    if (!notes.length) throw new Error('Nenhuma nota nítida detectada. Tente uma gravação com uma nota por vez.');
    reviewAudio = audioFile;
    const title = audioFile.name.replace(/\.[^.]+$/, '').trim().slice(0, 100) || 'Faixa gravada';
    $('review-chart').value = JSON.stringify({ title, notes }, null, 2);
    $('review').hidden = false;
    $('import-status').textContent = notes.length + ' notas estimadas. Revise o mapa antes de jogar.';
  } catch (error) {
    $('import-status').textContent = error instanceof SyntaxError ? 'O arquivo não contém JSON válido.' : error.message;
  } finally {
    $('import-button').disabled = importing = false;
  }
};

function reviewAction(handler) {
  try { handler(JSON.parse($('review-chart').value)); }
  catch (error) { $('import-status').textContent = error.message; }
}
$('accept-chart').onclick = () => reviewAction(chart => addChart(chart, reviewAudio));
$('download-chart').onclick = () => reviewAction(chart => {
  validateChart(chart);
  const url = URL.createObjectURL(new Blob([JSON.stringify(chart, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'mapa-cordas.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

renderStrings();
selectLesson(lesson);
renderCoach();
showView(location.hash.slice(1));
requestAnimationFrame(listen);
