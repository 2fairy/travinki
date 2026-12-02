import {readAmbient} from './cosmic-score.js?v=waltz3';
import {arrangements} from './industrial-score.js';
import {modes} from './light-modes.js';

export function encodeSettingsFile(show,studio){
  return JSON.stringify({format:'travinki-studio',version:1,show,studio},null,2);
}
export function decodeSettingsFile(text,scenes){
  const invalid=()=>{throw Error('Файл содержит неполные или недопустимые настройки.');};
  function check(condition){if(!condition)invalid();}
  const object=v=>v!==null && typeof v==='object' && !Array.isArray(v);
  const number=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
  const color=v=>typeof v==='string' && /^#[0-9a-f]{6}$/i.test(v);
  const scene=v=>scenes.includes(v);
  const accent=v=>object(v)&&typeof v.region==='string'&&color(v.color);
  const strips=v=>object(v)&&Object.values(v).every(s=>object(s)&&number(s.level,0,100)&&(s.mode===''||Object.hasOwn(modes,s.mode)));
  const data=JSON.parse(text,(key,value)=>{
    if(['__proto__','constructor','prototype'].includes(key))invalid();
    return value;
  });
  if(data?.format!=='travinki-studio'||data.version!==1)throw Error('Выберите файл настроек «Травинок» версии 1.');
  const {show,studio}=data;
  check(object(show)&&object(studio)&&scene(show.scene)&&object(show.camera)&&object(show.light)&&object(show.sound));
  const {camera:c,light:l,sound:s}=show;
  check(['auto','walk','sky','flight','fibres','cuts','clearing'].includes(c.camera)&&['manual','calm','lively','energetic'].includes(c.flightIntensity));
  check(number(c.travelRate,50,160)&&number(c.smoothness,0,100)&&number(c.motion,0,100)&&typeof c.skyRoll==='boolean'&&[0,6,12,18].includes(c.shotSeconds));
  check(Object.hasOwn(modes,l.mode)&&['score','waltz'].includes(l.melody)&&['spectrum','color','holiday'].includes(l.palette)&&['strip','field','relief'].includes(l.mapping)&&color(l.color));
  check(['snow','neighbours','solo','shuffle'].every(k=>typeof l[k]==='boolean')&&['light','nightTone','contourMix'].every(k=>number(l[k],0,100))&&number(l.cadence,3,30));
  check(number(l.bandSeed,0,999999)&&number(l.bandOffset,0,11)&&[0,30,60,120].includes(show.trackInterval));
  check(number(s.arrangement,0,arrangements.length-1)&&number(s.seed,1,999999)&&['depth','pulse','density','space'].every(k=>number(s[k],0,100)));
  check((s.bpm===undefined||number(s.bpm,42,96))&&(s.characterBars===undefined||[0,2,4,8].includes(s.characterBars)));
  check(object(s.cosmic));
  const cosmic=readAmbient(s.cosmic);
  for(const key of Object.keys(cosmic))check(JSON.stringify(cosmic[key])===JSON.stringify(s.cosmic[key]));
  check(accent(show.accent)&&strips(show.strips)&&object(studio.accents)&&object(studio.strips));
  check(Object.entries(studio.accents).every(([k,v])=>/^WR-(0[1-9]|10)$/.test(k)&&accent(v))&&Object.entries(studio.strips).every(([k,v])=>/^WR-(0[1-9]|10)$/.test(k)&&strips(v)));
  if(studio.lineRouting!==undefined){
    check(object(studio.lineRouting)&&Object.entries(studio.lineRouting).every(([id,order])=>
      scene(id)&&Array.isArray(order)&&new Set(order).size===order.length&&order.every(i=>number(i,0,order.length-1))));
  }
  check(number(studio.volume,0,100)&&number(studio.lastVolume,1,100)&&['muted','summary','quad','reference'].every(k=>typeof studio[k]==='boolean'));
  check([0,320,640,960,1280].includes(studio.pixels)&&['mix','quad','bass','voices','keys','noise','room'].includes(studio.stem)&&typeof studio.endpoint==='string');
  check(object(studio.touch)&&Array.isArray(studio.touch.sections));
  if(show.program!==undefined)check(['path','dialogue','fibres','current'].includes(show.program)&&number(show.programSeed,1,999999)&&number(show.entry,0,Number.MAX_SAFE_INTEGER));
  if(l.bandOrder!==undefined)check(Array.isArray(l.bandOrder)&&l.bandOrder.length===12&&new Set(l.bandOrder).size===12&&l.bandOrder.every(i=>number(i,0,11)));
  // Restore only known keys when merging into the live state.
  show.camera=Object.fromEntries(['camera','flightIntensity','shotSeconds','travelRate','smoothness','motion','skyRoll'].map(k=>[k,c[k]]));
  show.light=Object.fromEntries(['mode','snow','melody','neighbours','nightTone','contourMix','light','mapping','palette','color','solo','cadence','shuffle','bandSeed','bandOffset'].map(k=>[k,l[k]]));
  if(l.bandOrder)show.light.bandOrder=l.bandOrder;
  return {show,studio};
}
