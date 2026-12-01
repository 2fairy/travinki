import {arrangements,defaults} from './industrial-score.js';
import {mantraSteps,sectionDurations,minTempo,maxTempo,defaultTempo} from './mantra-loop.js';

export const maxSections=32,maxRepeats=32;
export const mantraStorageKey='les-mantra-composition-v1';
const padKey=/^[0-4]:[0-8]$/;
const voices=new Set(['flute','bell','bowl','rod','plate','mallet','pluck','pin','grain','bass']);
const integer=(value,min,max,fallback)=>Number.isInteger(value)&&value>=min&&value<=max?value:fallback;

function soundSettings(source={}){
  source??={};
  const sound={
    arrangement:integer(source.arrangement,0,arrangements.length-1,defaults.arrangement),
    seed:integer(source.seed,0,Number.MAX_SAFE_INTEGER,defaults.seed),
    bar:integer(source.bar,0,Number.MAX_SAFE_INTEGER,0),
    depth:integer(source.depth,0,100,defaults.depth),
    space:integer(source.space,0,100,defaults.space)
  };
  const kit=source.mantraKit;
  if(Array.isArray(kit)&&kit.length===5&&kit.every(voice=>voices.has(voice)))sound.mantraKit=[...kit];
  return sound;
}

export function createMantraSection(id,settings){
  return {id,repeats:1,durationSeconds:0,sound:soundSettings(settings),holds:[],takes:[]};
}

function readPattern(items,limit,uniqueByPhase){
  if(!Array.isArray(items))return [];
  const notes=[];
  for(const item of items){
    if(notes.length>=limit)break;
    const {key,phase}=item??{};
    if(typeof key!=='string'||!padKey.test(key)||!Number.isFinite(phase)||!Number.isInteger(phase*32)||phase<0||phase>=mantraSteps)continue;
    if(notes.some(note=>note.key===key&&(!uniqueByPhase||note.phase===phase)))continue;
    if(uniqueByPhase&&notes.filter(note=>note.phase===phase).length>=3)continue;
    notes.push({key,phase});
  }
  return notes;
}

export function restoreMantraComposition(saved,settings){
  const sections=[];
  if(Array.isArray(saved?.sections)){
    for(const item of saved.sections){
      if(sections.length===maxSections)break;
      if(integer(item?.id,1,Number.MAX_SAFE_INTEGER,0)===0||sections.some(section=>section.id===item.id))continue;
      const section=createMantraSection(item.id,item.sound??settings);
      section.repeats=integer(item.repeats,1,maxRepeats,1);
      if(sectionDurations.includes(item.durationSeconds))section.durationSeconds=item.durationSeconds;
      section.holds=readPattern(item.holds,2,false);
      section.takes=readPattern(item.takes,3*32*8,true);
      sections.push(section);
    }
  }
  if(!sections.length)sections.push(createMantraSection(1,settings));
  return {
    sections,selected:sections.find(section=>section.id===saved?.selected)?.id??sections[0].id,
    tempo:integer(saved?.tempo,minTempo,maxTempo,defaultTempo)
  };
}
