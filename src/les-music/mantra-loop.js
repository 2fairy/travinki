// Store note positions on the original 0–8 scale so resizing a loop is reversible.
export const mantraSteps=8,minTempo=50,maxTempo=180,defaultTempo=100;
export const sectionDurations=[2,4,8,16,32];
export function sectionSteps(section){
  return section.durationSeconds?section.durationSeconds*8:mantraSteps;
}
export function createMantraLoop(context,play,{change=()=>{},recorded=()=>{},initialSection={holds:[],takes:[]},initialTempo=defaultTempo}={}){
  const anchors=[];
  let firstRepeats=new WeakMap();
  let tempo=initialTempo,section=initialSection,sequence,stopped=false;
  let sectionStart=0;
  function pointAt(tick){
    if(!sequence || tick<sequence.start)return {playing:section,start:sectionStart};
    const offset=(tick-sequence.start)%sequence.length;
    const part=sequence.parts.find(part=>offset<part.end);
    return {playing:part.section,start:tick-offset+part.start};
  }
  function stepDuration(playing){
    return playing.durationSeconds?playing.durationSeconds/sectionSteps(playing):15/tempo;
  }
  const clock=context.createClock((time,scheduledStep,tick)=>{
    if(stopped)return;
    const {playing,start}=pointAt(tick),steps=sectionSteps(playing);
    const step=stepDuration(playing);
    if(scheduledStep!==step)clock.setDuration(()=>step);
    anchors.push({time,step,tick,playing,start,steps});
    while(anchors.length>2 && anchors[1].time<time-2)anchors.shift();
    const phase=(tick-start)%steps;
    const sounded=new Set();
    function emit(note){
      if(Math.min(steps-1,Math.round(note.phase*steps/mantraSteps))!==phase || sounded.has(note.key))return;
      play(note.key,time,playing);sounded.add(note.key);
    }
    for(const held of playing.holds)emit(held);
    for(const hit of playing.takes){
      if(tick>=(firstRepeats.get(hit)??0))emit(hit);
    }
  },stepDuration(section),.025,.045);
  function timing(at){
    const anchor=anchors.findLast(point=>point.time<=at)??anchors[0];
    if(!anchor)return {playing:section,start:sectionStart,tick:sectionStart,steps:sectionSteps(section)};
    return {...anchor,tick:Math.max(0,anchor.tick+(at-anchor.time)/anchor.step)};
  }
  function remove(index){
    const [held]=section.holds.splice(index,1);
    change(held.key,false);
  }
  function undo(){
    const hit=section.takes.pop();
    if(!hit)return false;
    recorded(hit.key,hit.phase/mantraSteps,false);
    return true;
  }
  clock.start();
  return {
    get sequencing(){return Boolean(sequence);},
    at(time){return timing(time).playing;},
    select(next){
      section=next;sequence=undefined;firstRepeats=new WeakMap();
      sectionStart=(anchors.at(-1)?.tick??-1)+1;
    },
    startSequence(sections){
      let length=0;
      const parts=sections.map(section=>({section,start:length,end:length+=section.repeats*sectionSteps(section)}));
      const steps=sectionSteps(section);
      const start=sectionStart+(Math.floor(((anchors.at(-1)?.tick??0)-sectionStart)/steps)+1)*steps;
      sequence={start,parts,length};
    },
    setTempo(value){
      if(!Number.isFinite(value))return;
      tempo=Math.max(minTempo,Math.min(maxTempo,Math.round(value)));
      clock.setDuration(()=>stepDuration(anchors.at(-1)?.playing??section));
    },
    phase(at){const {tick,start,steps}=timing(at);return ((tick-start)%steps)/steps;},
    marker(key){return section.holds.find(held=>held.key===key)?.phase/mantraSteps;},
    toggle(key,at){
      const index=section.holds.findIndex(held=>held.key===key);
      if(index!==-1){remove(index);return;}
      if(section.holds.length===2)remove(0);
      const tick=Math.max(0,Math.round(timing(at).tick)-sectionStart);
      section.holds.push({key,phase:(tick%sectionSteps(section))*mantraSteps/sectionSteps(section)});change(key,true);
    },
    record(key,at){
      if(!Number.isFinite(at))return false;
      const tick=Math.max(sectionStart,Math.round(timing(at).tick)),steps=sectionSteps(section),phase=((tick-sectionStart)%steps)*mantraSteps/steps;
      const chord=section.takes.filter(hit=>hit.phase===phase);
      if(chord.length>=3 || chord.some(hit=>hit.key===key))return false;
      // The live strike was already played, even when rounded to a future beat.
      const hit={key,phase};
      firstRepeats.set(hit,tick+steps);section.takes.push(hit);
      recorded(key,phase/mantraSteps,true);
      return true;
    },
    undo,
    clear(){
      while(section.holds.length)remove(0);
      while(section.takes.length)undo();
    },
    stop(){stopped=true;clock.stop();}
  };
}
