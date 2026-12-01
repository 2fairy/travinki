import {characters,soundKeys} from './industrial-score.js';

const pulseCharacter=Object.fromEntries(soundKeys.map((key,i)=>[key,characters[1].values[i]]));
export const winterPreset=Object.freeze({
  scene:'WR-01', camera:'clearing', flightIntensity:'manual', travelRate:100, shotSeconds:0,
  snow:true, melody:'waltz', palette:'holiday', effect:'neighbours', contourMix:82,
  solo:false, mapping:'field', bpm:64, seed:217, characterBars:0, ...pulseCharacter
});

export function matchesWinterPreset(controls){
  return Object.entries(winterPreset).every(([key,value])=>controls[key]===value);
}

// Older bookmarks used one flag for music, colours and snow together.
export function readSeasonSettings(saved,sound){
  return {
    snow:saved.snow??Boolean(saved.holiday),
    melody:saved.melody??(saved.holiday || sound?.holiday?'waltz':'score'),
    palette:saved.holiday && !saved.melody?'holiday':saved.palette??'spectrum',
    neighbours:Boolean(saved.neighbours)
  };
}
