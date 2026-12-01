// Observe delivered scene frames, including GPU backpressure between animation callbacks.
export function createRenderQuality(nativeRatio,compact=false){
  const ceiling=Math.min(nativeRatio,compact?1:1.5);
  const floor=Math.min(ceiling,.72);
  const ratios=[...new Set([1,.84,.70,.58,.48].map(scale=>Math.max(floor,ceiling*scale)))];
  const startIndex=compact?Math.min(1,ratios.length-1):0;
  let index=startIndex,frames=0,seconds=0,slow=0,steady=0,recovery=24,probing=false;
  const modes=[0,320,640,960,1280];
  let mode=0;
  function reset(){
    frames=0;seconds=0;slow=0;steady=0;
  }
  function sample(dt){
    if(mode || dt<=0 || !Number.isFinite(dt))return;
    // A single compile, resize or garbage collection pause cannot drop the quality.
    seconds+=Math.min(dt,.25);frames++;
    if(seconds<2 || frames<8)return;
    const interval=seconds/frames;
    slow=interval>1/24 ? slow+seconds : 0;
    steady=interval<1/27 ? steady+seconds : 0;
    seconds=0;frames=0;
    if(slow>=4 && index<ratios.length-1){
      if(probing)recovery=Math.min(120,recovery*2);
      probing=false;index++;
    }else if(steady>=recovery && index>0){
      probing=true;index--;
    }else return;
    reset();
    return ratios[index];
  }
  return {initialRatio:ratios[startIndex],sample,reset,
    get pixels(){return modes[mode];},
    cycle(){mode=(mode+1)%modes.length;reset();},
    ratioFor(width,height){return mode?modes[mode]/Math.max(1,width,height):ratios[index];}
  };
}
