import {PitchDetector} from '../../vendor/pitchy-4.1.0/pitchy.mjs';

const clamp=x=>Math.min(1,Math.max(0,x));
const families={
  impact:{mode:'rings',arrangement:8,voice:'seed'},
  rustle:{mode:'peaks',arrangement:3,voice:'rustle'},
  bass:{mode:'tide',arrangement:1,voice:'bass'},
  melody:{mode:'voices',arrangement:7,voice:'string'},
  chime:{mode:'fireflies',arrangement:5,voice:'glass'}
};

export function createMicCharacter(size,sampleRate){
  const detector=PitchDetector.forFloat32Array(size);
  let nextPitch=0,hz=0,clarity=0,previousRms=0,noiseFloor=.0015;
  let attackAt=-Infinity,lastEvent=-Infinity,lastNote=null,lastFamily=null,serial=0;
  return (samples,rms,time)=>{
    let peak=0,crossings=0;
    for(let i=1;i<samples.length;i++){
      peak=Math.max(peak,Math.abs(samples[i]));
      if((samples[i]<0)!==(samples[i-1]<0))crossings++;
    }
    const gate=Math.max(.0025,noiseFloor*2.5);
    if(rms<gate)noiseFloor+=.012*(Math.min(.007,rms)-noiseFloor);
    if(rms<gate){
      previousRms=rms;nextPitch=0;lastNote=null;lastFamily=null;attackAt=-Infinity;
      return {family:'quiet',serial,gain:0};
    }
    if(time>=nextPitch){
      [hz,clarity]=detector.findPitch(samples,sampleRate);
      nextPitch=time+.055;
    }
    const tonal=clarity>.86 && hz>=55 && hz<2300;
    if(!tonal && peak/rms>3.4 && rms>previousRms*1.65 && time-attackAt>.15)attackAt=time;
    previousRms=rms;
    const family=time-attackAt<.16?'impact':!tonal?'rustle':hz<170?'bass':hz>750?'chime':'melody';
    const note=tonal?Math.round(69+12*Math.log2(hz/440)):null;
    const position=tonal?clamp(Math.log2(hz/65)/5):clamp(crossings*sampleRate/(samples.length*19000));
    const change=family!==lastFamily || note!==lastNote;
    if(time-lastEvent>(change?.14:family==='impact'?.18:.9)){
      lastEvent=time;serial++;lastFamily=family;lastNote=note;
    }
    return {...families[family],family,serial,position,
      hue:tonal?((note%12)*18):35*position,age:time-lastEvent,gain:clamp((rms-gate)/.008)};
  };
}
