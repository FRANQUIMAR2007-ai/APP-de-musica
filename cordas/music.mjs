export const strings = [
  { midi: 64, name: 'Mi', color: '#f39cab' },
  { midi: 59, name: 'Si', color: '#eac38b' },
  { midi: 55, name: 'Sol', color: '#d3fa78' },
  { midi: 50, name: 'Ré', color: '#97dfb5' },
  { midi: 45, name: 'Lá', color: '#a7c8fa' },
  { midi: 40, name: 'Mi', color: '#c7b1ff' }
];
export const frequency = midi => 440 * 2 ** ((midi - 69) / 12);
export const midiOf = hz => 69 + 12 * Math.log2(hz / 440);
const names = ['Dó', 'Dó♯', 'Ré', 'Ré♯', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Sol♯', 'Lá', 'Lá♯', 'Si'];
export const noteName = midi => names[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
export const targetMidi = note => strings[note.string - 1].midi + note.fret;

function exercise(id, title, level, detail, step, positions) {
  return { id, title, level, detail, notes: positions.map(([string, fret, chord], i) =>
    ({ time: 1 + i * step, string, fret, chord })) };
}
function melody(id, title, phrases) {
  const positions = { C: [2, 1], D: [2, 3], E: [1, 0], F: [1, 1], G: [1, 3], A: [1, 5], g: [3, 0] };
  let time = 1.5;
  const notes = phrases.flatMap(([chord, phrase]) => phrase.split(' ').map((token, index) => {
    const [pitch, beats = '1'] = token.split(':');
    const [string, fret] = positions[pitch];
    const note = { time, string, fret, chord: index === 0 ? chord : undefined };
    time += .65 * Number(beats);
    return note;
  }));
  return { id, title, level: 'Iniciante', detail: 'Música tradicional · melodia', notes };
}

export const lessons = [
  exercise('strings', 'Primeiras cordas', 'Iniciante', 'Cordas soltas', 1.4,
    [6, 5, 4, 3, 2, 1, 1, 2, 3, 4, 5, 6].map(s => [s, 0])),
  exercise('scale', 'Escala de Dó maior', 'Iniciante', 'Casas e notas', 1.05,
    [[5,3],[4,0],[4,2],[4,3],[3,0],[3,2],[2,0],[2,1],[2,0],[3,2],[3,0],[4,3],[4,2],[4,0],[5,3]]),
  exercise('changes', 'Trocas de acordes', 'Intermediário', 'Coordenação · Mi menor e Lá menor', .85,
    [[6,0,'Em'],[5,2],[4,2],[3,0],[5,0,'Am'],[4,2],[3,2],[2,1],
     [6,0,'Em'],[5,2],[4,2],[3,0],[5,0,'Am'],[4,2],[3,2],[2,1]]),
  exercise('ode', 'Ode à alegria', 'Intermediário', 'Beethoven · melodia', .7,
    [[1,0],[1,0],[1,1],[1,3],[1,3],[1,1],[1,0],[2,3],[2,1],[2,1],[2,3],[1,0],[1,0],[2,3],[2,3]]),
  exercise('arp', 'Arpejos em movimento', 'Avançado', 'Dó · Sol · Lá menor · Fá', .46,
    [[5,3,'C'],[4,2],[3,0],[2,1],[1,0],[2,1],[6,3,'G'],[4,0],[3,0],[2,0],[1,3],[2,0],[5,0,'Am'],[4,2],[3,2],[2,1],[1,0],[2,1],[4,3,'F'],[3,2],[2,1],[1,1],[2,1],[3,2]])
];
[lessons[3].notes[13].time, lessons[3].notes[14].time] = [10.45, 10.8];
lessons.push(
  melody('twinkle', 'Brilha, brilha, estrelinha', [
    ['C', 'C C G G A A G:2'], ['F', 'F F E E D D C:2'],
    ['C', 'G G F F E E D:2'], ['C', 'G G F F E E D:2'],
    ['C', 'C C G G A A G:2'], ['F', 'F F E E D D C:2']
  ]),
  melody('jacques', 'Frère Jacques (Irmão João)', [
    ['C', 'C D E C C D E C'], ['C', 'E F G:2 E F G:2'],
    ['C', 'G:.5 A:.5 G:.5 F:.5 E C G:.5 A:.5 G:.5 F:.5 E C'], ['C', 'C g C:2 C g C:2']
  ])
);

export function validateChart(chart) {
  if (!chart || typeof chart.title !== 'string' || !chart.title.trim() || chart.title.length > 100 ||
      !Array.isArray(chart.notes) || !chart.notes.length || chart.notes.length > 3000) {
    throw new Error('O mapa precisa de um título e de 1 a 3.000 notas.');
  }
  let previous = -1;
  const notes = chart.notes.map(n => {
    if (!n || !Number.isFinite(n.time) || n.time < 0 || n.time > 3600 || n.time <= previous ||
        !Number.isInteger(n.string) || n.string < 1 || n.string > 6 ||
        !Number.isInteger(n.fret) || n.fret < 0 || n.fret > 24) {
      throw new Error('Use tempos crescentes em segundos, cordas de 1 a 6 e casas de 0 a 24.');
    }
    previous = n.time;
    return { time: n.time, string: n.string, fret: n.fret,
      lyric: typeof n.lyric === 'string' ? n.lyric.slice(0, 160) : '',
      chord: typeof n.chord === 'string' ? n.chord.slice(0, 16) : '' };
  });
  return { title: chart.title.trim(), notes, level: 'Personalizado', detail: 'Mapa importado' };
}

export function detectPitch(samples, sampleRate, minimumLevel = .008) {
  const stride = Math.max(1, Math.floor(sampleRate / 12000));
  const length = Math.floor(samples.length / stride);
  const rate = sampleRate / stride;
  const minLag = Math.max(2, Math.floor(rate / 1500));
  const maxLag = Math.min(Math.ceil(rate / 65), Math.floor(length / 2) - 1);
  const window = length - maxLag;
  let energy = 0;
  let mean = 0;
  for (let i = 0; i < length; i++) mean += samples[i * stride];
  mean /= length;
  for (let i = 0; i < length; i++) energy += (samples[i * stride] - mean) ** 2;
  if (Math.sqrt(energy / length) < minimumLevel || maxLag <= minLag) return null;
  const curve = new Float32Array(maxLag + 1);
  let sum = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let difference = 0;
    for (let i = 0; i < window; i++) {
      difference += (samples[i * stride] - samples[(i + lag) * stride]) ** 2;
    }
    sum += difference;
    curve[lag] = sum ? difference * lag / sum : 1;
  }
  for (let lag = minLag; lag < maxLag; lag++) {
    if (curve[lag] >= .17 || curve[lag] >= curve[lag + 1]) continue;
    const [left, mid, right] = [curve[lag - 1], curve[lag], curve[lag + 1]];
    const correction = .5 * (left - right) / (left - 2 * mid + right);
    return rate / (lag + (Number.isFinite(correction) ? correction : 0));
  }
  return null;
}

export function noteWindow(notes, index, speed, extraTime = 0) {
  const { time } = notes[index];
  const before = index ? (time - notes[index - 1].time) / 2 : Infinity;
  const after = index + 1 < notes.length ? (notes[index + 1].time - time) / 2 : Infinity;
  return {
    start: time - Math.min((.33 + extraTime) * speed, before),
    end: time + Math.min((.40 + extraTime) * speed, after)
  };
}

export const guides = {
  strings: ['Sente-se com o violão apoiado na perna e relaxe os ombros. Deixe a mão esquerda descansar.',
    'A 6ª corda é a mais grossa (Mi grave). A 1ª é a mais fina (Mi agudo). No jogo, 0 significa corda solta.',
    'Dedilhe uma corda por vez com a mão direita. Deixe a nota parar de soar antes de repetir a mesma corda.'],
  scale: ['Posicione o dedo logo antes do traste da casa indicada. Pressione só o suficiente para o som sair limpo.',
    'Use o indicador na casa 1, o médio na 2 e o anelar na 3. Treine primeiro a 50% com movimentos pequenos.'],
  changes: ['Monte Mi menor com dois dedos na casa 2, na 5ª e 4ª cordas.',
    'Para Lá menor, mantenha a 4ª corda na casa 2. Passe o dedo da 5ª para a 3ª e coloque o indicador na casa 1 da 2ª.',
    'Toque cada corda separadamente para conferir a posição. Comece a 50% e aumente a velocidade quando as trocas saírem limpas.'],
  ode: ['Use as duas cordas mais finas. Ouça a demonstração para memorizar as repetições e a última frase.',
    'Abafe levemente a corda entre notas iguais para dar um novo ataque a cada uma.'],
  arp: ['Monte cada acorde antes da primeira nota do grupo e mantenha a posição enquanto dedilha.',
    'Alterne polegar nas cordas graves e indicador, médio e anelar nas agudas. Busque volume uniforme.']
};

export const chordShapes = {
  C: ['×', 3, 2, 0, 1, 0], G: [3, 2, 0, 0, 0, 3], Am: ['×', 0, 2, 2, 1, 0],
  F: ['×', '×', 3, 2, 1, 1], Em: [0, 2, 2, 0, 0, 0]
};

const paths = {
  zero: ['strings', 'scale', 'changes', 'ode', 'twinkle', 'jacques', 'arp'],
  chords: ['changes', 'ode', 'arp'],
  advanced: ['arp']
};

export function recommendation(experience, progress) {
  const path = paths[experience] || paths.zero;
  const id = path.find(key => !progress[key]?.mastered) || path.at(-1);
  const speed = [.5, .75, 1].includes(progress[id]?.speed) ? progress[id].speed :
    (experience === 'advanced' ? .75 : .5);
  return { id, speed };
}

export function adapt(previous, speed, accuracy) {
  if (previous?.mastered && !(speed === 1 && accuracy < 70)) return previous;
  return {
    accuracy,
    mastered: speed === 1 && accuracy >= 90,
    speed: accuracy >= 90 ? Math.min(1, speed + .25) :
      accuracy < 70 ? Math.max(.5, speed - .25) : speed
  };
}
