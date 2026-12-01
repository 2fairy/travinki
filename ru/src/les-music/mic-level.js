// Estimate broadband room noise in the microphone analysis path only.
// Keep gain changes slower than a note so accents retain their dynamics.
export function createMicLevel(sampleRate,size){
  const first=Math.ceil(35*size/sampleRate),end=Math.ceil(7000*size/sampleRate);
  let floor=.00035,reference=.008,lastTime=null;
  return (rms,bins,time)=>{
    const dt=lastTime===null?1/30:Math.min(.5,Math.max(0,time-lastTime));
    lastTime=time;
    let power=0,logPower=0;
    const count=Math.min(end,bins.length)-first;
    for(let i=first;i<first+count;i++){
      const db=Math.max(-140,bins[i]);
      power+=10**(db/10);
      logPower+=db;
    }
    // A pitched note concentrates power in a few bins. Exclude it from
    // upward noise-floor adaptation, even if held for several seconds.
    const flatness=count>0?10**(logPower/(10*count))/(power/count):0;
    if(rms<floor || flatness>.19){
      const target=Math.max(.00012,Math.min(.018,rms));
      const tau=rms<floor?.20:1.15;
      floor+=(target-floor)*(-Math.expm1(-dt/tau));
    }
    reference+=(Math.max(.004,rms)-reference)*(-Math.expm1(-dt/(rms>reference?.12:2.4)));
    const aboveNoise=Math.max(0,Math.min(1,(rms-1.45*floor)/Math.max(.00025,floor)));
    return aboveNoise*Math.min(20,Math.max(1,.085/reference));
  };
}
