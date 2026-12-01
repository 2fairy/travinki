// The same physical rows remain visible between notes. A travelling front,
// a held bank and a short tip flash each have a different spatial envelope.
import {showPhrase} from './show-phrase.js';

const palettes = {
  path: [[172,195,42], [158,186,34]],
  dialogue: [[177,9,43], [188,348,27]],
  fibres: [[246,279,182], [218,265,171]],
  current: [[26,53,174], [12,39,185]],
};
const clamp = value => Math.max(0, Math.min(1, value));
const fraction = value => value - Math.floor(value);

export function showLightCue(program, beat, mode, seed, reduced) {
  if (!palettes[program]) return null;
  const phrase = showPhrase(beat);
  const {section, beatInPhrase} = phrase;
  const colors = palettes[program][(seed + phrase.phrase) % 2];
  const call = .5 + .5 * Math.cos(Math.PI * beatInPhrase / 8);
  const expanded = section === 'development';
  const rest = section === 'breath';
  const pace = reduced ? .65 : 1;
  const time = beatInPhrase * pace;
  const reverse = Boolean((seed + phrase.phrase) % 2);
  return {program, section, colors, mode, call, time, expanded, rest, reverse, reduced};
}

export function sampleShowLight(cue, point, u, flash, mix, out) {
  const {program, section, colors, time, expanded, rest} = cue;
  const row = point.ledBank, bank = point.bank;
  const along = cue.reverse ? 1-u : u;
  const note = flash * mix;
  let hue, shaft, emission;

  if (rest) {
    const flicker = fraction(time / 5 - point.grain);
    const tip = Math.max(0, 1-flicker*3.5);
    emission = .22 + .14*point.coords.field + .31*tip*tip + .19*note;
    hue = program === 'fibres' ? colors[0] : 224 + 19*row;
    shaft = .46 + .26*tip;
  } else if (program === 'path') {
    // Follow the cable across power-strip boundaries. The last lit segment
    // stays readable until the next front has rounded the bend.
    const phase = fraction(along - time/(expanded ? 5 : 9) + row*.12);
    const wake = Math.max(0, 1-phase/(cue.mode==='trail' ? .74 : .45));
    emission = .27 + .65*wake*wake + .21*note;
    const warmRow = row===2 && (section!=='statement' || point.coords.field>.58);
    hue = warmRow ? colors[2]+9*phase : colors[0]+(colors[1]-colors[0])*phase;
    shaft = .68 + .27*wake;
  } else if (program === 'dialogue') {
    const reply = bank ? 1-cue.call : cue.call;
    const ripple = fraction(time/(expanded ? 3 : 5) - along*.74);
    const tail = Math.max(0, 1-ripple*2.5);
    emission = .23 + reply*(.41+.26*tail) + .24*note;
    if (cue.mode === 'voices') emission += .10*(1-reply)*tail;
    hue = colors[bank] + 11*along;
    shaft = .63 + .31*reply;
  } else if (program === 'fibres') {
    const delay = cue.mode === 'bloom' ? point.waveDistances[1] : along;
    const wave = fraction(time/(expanded ? 4 : 7) - delay*.92);
    const ring = Math.max(0, 1-wave*3.4);
    emission = .31 + .48*ring*ring + .10*point.grain + .27*note;
    hue = row===2 ? colors[2] : colors[0] + 29*point.grain;
    shaft = .48 + .44*ring;
  } else {
    // Stagger the rows so the amber crest is followed by a cooler echo.
    const lane = cue.mode === 'tide' ? point.coords.field : along;
    const phase = fraction(time/(expanded ? 3 : 5.5) - lane*.92 - row*.18);
    const crest = Math.max(0, 1-phase*2.2);
    emission = .25 + .64*crest*crest + .24*note;
    hue = row===2 ? colors[2] : colors[0]+(colors[1]-colors[0])*crest;
    shaft = .55 + .42*crest;
  }
  out.emission = clamp(emission);
  out.hue = hue;
  out.shaft = shaft;
}
