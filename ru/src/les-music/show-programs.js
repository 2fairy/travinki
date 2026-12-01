import {lightRandom} from './light-modes.js';
import {arrangements} from './industrial-score.js';

// Each opening has a musical subject, a corresponding light gesture and a first
// camera position from which that gesture can be followed. Later shots can walk
// back into a clearing even when the show opened overhead or among the fibres.
const programs = {
  path: {
    scenes: ['WR-03', 'WR-01', 'WR-08'],
    voices: ['flute', 'bass', 'plate'],
    effects: ['trail', 'chase', 'taps'],
    opening: 'walk',
    travel: [80,105], motion: [25,48], cadence: [12,19], mapping: 'strip',
    bpm: [52, 65], bars: [4, 8], waves: [68, 88],
  },
  dialogue: {
    scenes: ['WR-01', 'WR-09', 'WR-08'],
    voices: ['rod', 'bell', 'pin'],
    effects: ['banks', 'voices', 'peaks'],
    opening: 'sky',
    travel: [65,90], motion: [35,55], cadence: [10,17], mapping: 'field',
    bpm: [50, 72], bars: [2, 4], waves: [62, 82],
  },
  fibres: {
    scenes: ['WR-06', 'WR-05', 'WR-01'],
    voices: ['bowl', 'pin', 'flute'],
    effects: ['bloom', 'rings', 'fireflies'],
    opening: 'fibres',
    travel: [50,80], motion: [18,36], cadence: [15,24], mapping: 'strip',
    bpm: [42, 55], bars: [8], waves: [28, 48],
  },
  current: {
    scenes: ['WR-09', 'WR-03', 'WR-05'],
    voices: ['mallet', 'grain', 'rod'],
    effects: ['chase', 'tide'],
    opening: 'flight',
    travel: [110,140], motion: [52,80], cadence: [6,12], mapping: 'field',
    bpm: [76, 96], bars: [2, 4], waves: [68, 92],
  },
};

const names = Object.keys(programs);
const allScenes = [...new Set(Object.values(programs).flatMap(program => program.scenes))];
const byVoice = new Map(arrangements.map((arrangement, index) => [arrangement.voice, index]));

function draw(options, previous, random) {
  const alternatives = options.filter(option => option !== previous);
  const pool = alternatives.length ? alternatives : options;
  return pool[Math.floor(random() * pool.length)];
}

function integer(min, max, random, previous) {
  if (previous >= min && previous <= max && min < max) {
    const choice = min + Math.floor(random() * (max - min));
    return choice >= previous ? choice + 1 : choice;
  }
  return min + Math.floor(random() * (max - min + 1));
}

// Eight musical takes: statement, answer, development, breath and return.
// Most views stay at eye level; the seventh take rests on a slow reveal.
// Seed affects camera order only, never the score or light draws.
function shotSequence(opening, seed) {
  const random = lightRandom(seed);
  const travel = () => random() < .5 ? 'walk' : 'flight';
  const other = family => family === 'walk' ? 'flight' : 'walk';
  const second = opening === 'walk' || opening === 'flight' ? other(opening) : travel();
  const third = other(second);
  const fifth = travel();
  const sixth = opening === 'walk' || opening === 'flight' ? other(opening) : other(fifth);
  const breath = opening === 'fibres' ? 'arc' : random() < .5 ? 'arc' : 'fibres';
  // An overhead opening is answered at ground level. One additional high
  // reveal appears in the development of the otherwise intimate programmes.
  const reveal = opening === 'sky' ? 'arc' : 'sky';
  return [opening,second,third,other(third),reveal,fifth,breath,sixth];
}

export function chooseProgram(previous, {program, scenes = allScenes, random = Math.random, savedSeed} = {}) {
  const visited = Array.isArray(previous?.visited) ? previous.visited : [previous?.program];
  const unused = names.filter(name => !visited.includes(name));
  const choices = unused.length ? unused : names;
  const name = names.includes(program) ? program : draw(choices, previous?.program, random);
  const history = unused.length ? visited.filter(id => names.includes(id)) : [];

  const recipe = programs[name];
  const available = scenes.length ? scenes : allScenes;
  const alternatives = available.filter(scene => scene !== previous?.scene);
  const pool = alternatives.length ? alternatives : available;
  const compatible = pool.filter(scene => recipe.scenes.includes(scene));
  const scene = draw(compatible.length ? compatible : pool, previous?.scene, random);
  const orchestraChoices = recipe.voices.map(voice => byVoice.get(voice));
  const arrangement = draw(orchestraChoices, previous?.arrangement, random);
  const {depth, pulse, density, space} = arrangements[arrangement];

  const seed = Number.isInteger(savedSeed) && savedSeed >= 1 && savedSeed <= 999999
    ? savedSeed : integer(1, 999999, random, previous?.seed);
  return {
    program: name, visited: [...new Set([...history, name])], scene, arrangement, depth, pulse, density, space,
    seed,
    travelRate: 5*integer(Math.ceil(recipe.travel[0]/5),Math.floor(recipe.travel[1]/5),random),
    motion: integer(...recipe.motion,random),
    cadence: integer(...recipe.cadence,random), mapping: recipe.mapping,
    bpm: integer(...recipe.bpm, random, previous?.bpm),
    characterBars: draw(recipe.bars, null, random),
    effect: draw(recipe.effects, previous?.effect, random),
    effects: [...recipe.effects],
    arrangements: orchestraChoices,
    contourMix: integer(...recipe.waves, random),
    scenes: [...recipe.scenes],
    shots: shotSequence(recipe.opening, seed),
    entry: integer(0, 31, random, previous?.entry),
  };
}
