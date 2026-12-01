import {arrangements,defaults,ensembleRoot} from './industrial-score.js';
import {addInstrumentModes,nextInstrumentSample} from './industrial-voice.js';

const parts={
  plate:['Пластина','glass'],rod:['Стальной стержень','string'],shell:['Металлический корпус','glass'],
  bass:['Бас','bass'],kick:['Басовый удар','bass'],grain:['Зерно','rustle'],
  pin:['Металлический штифт','glass'],bell:['Колокол','glass'],bowl:['Поющая чаша','glass'],
  flute:['Флейта','string'],pluck:['Щипок','seed'],mallet:['Колотушка','seed']
};
// The chamber ensembles have their own accompaniment in ensembleBar.
// Other arrangements share the rhythm and metal sections of scoreBar.
const rowsByLead={
  plate:['plate','rod','grain','shell','bass'],bass:['bass','plate','grain','rod','kick'],
  pin:['pin','plate','grain','rod','bass'],grain:['grain','plate','rod','shell','kick'],
  rod:['rod','plate','grain','shell','bass'],bell:['bell','bell','bell','bass','bass'],
  bowl:['bowl','bowl','grain','bowl','bowl'],flute:['flute','flute','pluck','pluck','flute'],
  mallet:['mallet','mallet','grain','kick','bass']
};
// Each row has a musical role. Rotate one lead, one sustained voice and
// one short attack above the same bass and the session's pentatonic scale.
export function shuffleMantraKit(previous,random=Math.random){
  const options=[['flute','bell','bowl'],['rod','bowl','plate'],['mallet','pluck','pin']];
  const rows=options.map((voices,i)=>{
    const available=voices.filter(v=>!previous?.includes(v));
    const pool=available.length?available:voices.filter(v=>v!==previous?.[i]);
    return pool[Math.floor(random()*pool.length)];
  });
  if(rows[0]===rows[1])rows[1]='rod';
  return [...rows,'grain','bass'];
}
export function mantraPadInfo(settings={},row,col,rows){
  const palette=arrangements[settings.arrangement]??arrangements[0];
  const index=rows===4&&row===3?4:row;
  const type=(settings.mantraKit??rowsByLead[palette.voice])[index];
  const [label,voice]=parts[type];
  const seed=settings.seed??defaults.seed;
  const root=palette.scale?ensembleRoot(palette,seed):
    [82.41,82.41,73.42,82.41,110,98][(Math.floor((settings.bar??0)/4)+seed%6)%6]*2**(palette.transpose/12);
  const scale=settings.mantraKit?[0,3,5,7,10]:palette.scale??[0,3,5,7,10];
  const degree=scale[col%scale.length]+12*Math.floor(col/scale.length);
  const register={bass:1,kick:.73,bell:2,bowl:2,flute:8,mallet:4,pin:8,rod:3,grain:5,plate:3,shell:2,pluck:4}[type];
  const octave=index===1&&type===palette.voice?2:index===2&&type===palette.voice?1.5:index>=3&&type===palette.voice?.5:1;
  const voicing=settings.mantraKit?[4,2,4,2,1][index]:register*octave;
  const hz=root*voicing*2**(degree/12);
  return {label,voice,type,hz,touch:.28+.07*(col%6)+.045*row};
}

// Render one isolated strike with the same modal generators as the worklet.
// The bounded dry cache is independent of master volume and room send.
function noteBuffer(ctx,note,depth){
  const rate=Math.min(ctx.sampleRate,24000),modes=[];
  addInstrumentModes(modes,{...note,pan:0,level:.22},rate,depth/100);
  const length=Math.max(...modes.map(n=>n.left)),buffer=ctx.createBuffer(1,length,rate);
  const out=buffer.getChannelData(0);
  let seed=1;
  for(let i=0;i<length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/2147483648-1;
    for(const mode of modes)if(i<mode.left)out[i]+=nextInstrumentSample(mode,i/rate,noise);
  }
  return buffer;
}
export function createMantraVoices(ctx,master,getSettings=()=>defaults){
  const cache=new Map(),active=new Set(),room=ctx.createGain();
  // Short stereo reflections follow the four delay lengths of the forest room.
  for(const [index,seconds] of [.043,.067,.083,.109].entries()){
    const delay=ctx.createDelay(.12),pan=ctx.createStereoPanner(),feedback=ctx.createGain();
    const damp=ctx.createBiquadFilter();damp.type='lowpass';damp.frequency.value=1700;damp.Q.value=-3.1;
    delay.delayTime.value=seconds;pan.pan.value=index%2?.7:-.7;
    feedback.gain.value=Math.pow(.001,seconds/1.1);
    room.connect(delay).connect(pan).connect(master);delay.connect(damp).connect(feedback).connect(delay);
  }
  return function play({row,col,rows,cols=rows===4?5:9,time=ctx.currentTime,manual=true,settings=getSettings()??defaults}){
    const note=mantraPadInfo(settings,row,col,rows);
    const depth=settings.depth??defaults.depth,space=settings.space??defaults.space;
    const key=[note.type,note.hz,note.touch,depth].join(':');
    if(!cache.has(key)){
      if(cache.size>=36)cache.delete(cache.keys().next().value);
      cache.set(key,noteBuffer(ctx,note,depth));
    }
    if(active.size>=12){
      const first=active.values().next().value;active.delete(first);
      first.gain.gain.setTargetAtTime(.0001,ctx.currentTime,.005);
      first.source.stop(ctx.currentTime+.025);
    }
    const source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner(),send=ctx.createGain();
    source.buffer=cache.get(key);gain.gain.value=(manual?.92:.61)/Math.sqrt(1+.24*active.size);
    pan.pan.value=(col/(cols-1)-.5)*.9;
    send.gain.value=.085*Math.max(0,Math.min(100,space))/100;
    source.connect(gain).connect(pan).connect(master);gain.connect(send).connect(room);
    const item={source,gain};active.add(item);
    source.onended=()=>{active.delete(item);source.disconnect();gain.disconnect();pan.disconnect();send.disconnect();};
    source.start(Math.max(ctx.currentTime,time));
  };
}
