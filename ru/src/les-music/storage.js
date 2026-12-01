import {readAmbient} from './cosmic-score.js';
const key = 'les-music-composition-v1';
export const presentationPreset={camera:'auto',shuffle:true,solo:false,contourMix:82,light:72,motion:36,cadence:12};
const defaults = {smoothness:75,skyRoll:false,nightTone:45,travelRate:100,flightIntensity:'lively',scene:'WR-01', light:65, motion:50, volume:70, trackInterval:30, mode:'spectrum', cadence:6, shuffle:true, solo:true, mapping:'field', camera:'auto', palette:'spectrum', color:'#79e5bc', accents:{},stripSettings:{}};
export function loadSettings() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
  const state = {...structuredClone(defaults),...presentationPreset};
  for (const [scene,accent] of Object.entries(saved?.accents ?? {})) {
    if (/^WR-(0[1-9]|10)$/.test(scene) && typeof accent?.region==='string' && /^#[0-9a-f]{6}$/i.test(accent.color))
      state.accents[scene]={region:accent.region,color:accent.color};
  }
  for(const [scene,items] of Object.entries(saved?.stripSettings??{})){
    if(!/^WR-(0[1-9]|10)$/.test(scene) || !items)continue;
    state.stripSettings[scene]=Object.fromEntries(Object.entries(items).filter(([,v])=>Number.isInteger(v?.level)&&v.level>=0&&v.level<=100&&typeof v.mode==='string'));
  }
  if(Number.isInteger(saved?.light) && saved.light>=0 && saved.light<=100)state.light=saved.light;
  if(Number.isInteger(saved?.nightTone) && saved.nightTone>=0 && saved.nightTone<=100)state.nightTone=saved.nightTone;
  if(Number.isInteger(saved?.smoothness) && saved.smoothness>=0 && saved.smoothness<=100)state.smoothness=saved.smoothness;
  state.skyRoll=saved?.skyRoll===true;
  state.snow=false;state.melody='score';state.neighbours=false;
  if(['auto','walk','sky','flight','fibres','cuts','clearing'].includes(saved?.camera))state.camera=saved.camera;
  if(['manual','calm','lively','energetic'].includes(saved?.flightIntensity))state.flightIntensity=saved.flightIntensity;
  if(Number.isInteger(saved?.travelRate) && saved.travelRate>=50 && saved.travelRate<=160 && saved.travelRate%5===0)state.travelRate=saved.travelRate;
  if(Number.isInteger(saved?.motion) && saved.motion>=0 && saved.motion<=100)state.motion=saved.motion;
  if([0,30,60,120].includes(saved?.trackInterval))state.trackInterval=saved.trackInterval;
  state.shotSeconds=[6,12,18].includes(saved?.shotSeconds)?saved.shotSeconds:0;
  state.sound={bpm:56,characterBars:4};
  const sound=saved?.sound;
  if(Number.isInteger(sound?.bpm) && sound.bpm>=42 && sound.bpm<=96)state.sound.bpm=sound.bpm;
  if([0,2,4,8].includes(sound?.characterBars))state.sound.characterBars=sound.characterBars;
  for(const key of ['depth','pulse','density','space']){
    if(Number.isInteger(sound?.[key]) && sound[key]>=0 && sound[key]<=100)state.sound[key]=sound[key];
  }
  if(Number.isInteger(sound?.seed) && sound.seed>=1 && sound.seed<=999999)state.sound.seed=sound.seed;
  state.cosmic=readAmbient(saved?.cosmic);
  return state;
}
export function saveSettings({accents,stripSettings,light,nightTone,smoothness,skyRoll,camera,travelRate,motion,flightIntensity,trackInterval,shotSeconds,sound,cosmic}) {localStorage.setItem(key,JSON.stringify({accents,stripSettings,light,nightTone,smoothness,skyRoll,camera,travelRate,motion,flightIntensity,trackInterval,shotSeconds,sound,cosmic}));}
