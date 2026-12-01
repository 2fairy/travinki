// A local, delayed exchange between installed fibres. The graph is built once
// from socket positions; frame work is bounded by four neighbours per address.
const radius=.43, maxNeighbours=4, historyLength=24, empty=0xffffffff;
const delays=[.055,.085,.12,.17];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};

export function createNeighbourWave(registry){
  const count=registry.length,cells=new Map(),cellSize=radius;
  const key=(x,z)=>`${x},${z}`;
  const valid=i=>registry[i]?.status==='used' && Number.isFinite(registry[i]?.position?.x) && Number.isFinite(registry[i]?.position?.z);
  const validMask=Uint8Array.from({length:count},(_,i)=>Number(valid(i)));
  for(let i=0;i<count;i++)if(validMask[i]){
    const p=registry[i].position,x=Math.floor(p.x/cellSize),z=Math.floor(p.z/cellSize),id=key(x,z);
    if(!cells.has(id))cells.set(id,[]);cells.get(id).push(i);
  }
  const neighbours=new Uint32Array(count*maxNeighbours).fill(empty),distances=new Float32Array(count*maxNeighbours),variation=new Float32Array(count);
  for(let i=0;i<count;i++){
    let hash=2166136261;
    for(const c of String(registry[i]?.id??i))hash=Math.imul(hash^c.charCodeAt(0),16777619);
    variation[i]=(hash>>>0)/4294967296;
    if(!validMask[i])continue;
    const p=registry[i].position,x=Math.floor(p.x/cellSize),z=Math.floor(p.z/cellSize);
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)for(const j of cells.get(key(x+dx,z+dz))??[]){
      if(i===j)continue;
      const q=registry[j].position,d=Math.hypot(p.x-q.x,p.z-q.z);
      if(d>radius || d<.012)continue;
      let slot=i*maxNeighbours;
      for(let k=0;k<maxNeighbours;k++,slot++){
        if(neighbours[slot]!==empty && distances[slot]<=d)continue;
        for(let shift=maxNeighbours-1;shift>k;shift--){
          neighbours[i*maxNeighbours+shift]=neighbours[i*maxNeighbours+shift-1];
          distances[i*maxNeighbours+shift]=distances[i*maxNeighbours+shift-1];
        }
        neighbours[slot]=j;distances[slot]=d;break;
      }
    }
  }
  const rgbFrames=Array.from({length:historyLength},()=>new Uint8Array(count*3));
  const profileFrames=Array.from({length:historyLength},()=>new Float32Array(count*4));
  const times=new Float64Array(historyLength).fill(-Infinity);
  let head=-1,frames=0,lastTime=-Infinity;
  function reset(){head=-1;frames=0;lastTime=-Infinity;times.fill(-Infinity);}
  function apply(rgb,profile,features={},options={}){
    if(rgb.length!==count*3 || profile.length!==count*4)throw Error('Neighbour wave frame size does not match registry');
    const amount=clamp(Number(options.amount??.45)||0,0,1),speed=clamp(Number(options.speed??1)||1,.5,2);
    const time=Number(options.timeSeconds??features.clock??0);
    if(!Number.isFinite(time))throw Error('Neighbour wave needs a finite time');
    if(time<lastTime || time-lastTime>2)reset();lastTime=time;
    if(amount===0 || options.masterGain===0){reset();return;}
    let framePeak=0;for(let i=0;i<rgb.length;i++)framePeak=Math.max(framePeak,rgb[i]);
    if(framePeak===0){reset();return;}
    head=(head+1)%historyLength;frames=Math.min(historyLength,frames+1);
    rgbFrames[head].set(rgb);profileFrames[head].set(profile);times[head]=time;
    if(frames<2)return;
    const sampleSlots=delays.map(delay=>{
      const before=time-delay/speed;
      for(let f=1;f<frames;f++){const slot=(head-f+historyLength)%historyLength;if(times[slot]<=before)return slot;}
      return -1;
    });
    const age=Math.max(0,Number(features.age??1)),interval=clamp(Number(features.interval??.6),.25,1.8);
    const level=clamp(Number(features.level??0),0,1),attack=clamp(Number(features.attackLevel??level),0,1);
    // The opening answers softly, then the exchanges grow with the phrase;
    // onset and actual source colour still decide whether a neighbour lights.
    const phraseBeat=Number(options.phraseBeat??features.beat??0);
    const development=.68+.16*smooth(8,24,phraseBeat)+.16*smooth(28,44,phraseBeat)-.22*smooth(51,64,phraseBeat);
    const pulse=Math.exp(-age/(.14+.15*interval));
    const musical=clamp((.70+.18*level+.12*attack*pulse)*development*(options.reducedMotion?.38:1),0,1);
    const canReceive=i=>(!options.receiveMask || options.receiveMask[i]!==0)
      && (!options.receiveLevels || options.receiveLevels[i]>0)
      && (!options.canReceive || options.canReceive(i));
    for(let i=0;i<count;i++){
      if(!validMask[i] || !canReceive(i))continue;
      const dest=i*3,shaft=i*4,shift=variation[i],phaseAge=Math.max(0,age-shift*.075*interval);
      const beatGate=.83+.17*Math.exp(-phaseAge/(.16+.16*interval));
      for(let k=0;k<maxNeighbours;k++){
        const n=i*maxNeighbours+k,j=neighbours[n];if(j===empty)break;
        if(!canReceive(j))continue;
        const bucket=clamp(Math.floor(distances[n]/radius*3+variation[j]*.55),0,3);
        const slot=sampleSlots[bucket];if(slot<0)continue;
        const source=j*3,sourceShaft=j*4;
        const past=rgbFrames[slot],pastProfile=profileFrames[slot];
        const peak=Math.max(past[source],past[source+1],past[source+2]);if(peak<2)continue;
        const localLevel=options.receiveLevels?clamp(options.receiveLevels[i],0,1):1;
        const attenuation=(.97-.20*distances[n]/radius)*amount*musical*beatGate*(.88+.24*shift)*localLevel;
        if(attenuation<=0)continue;
        const shaftGain=Math.sqrt(attenuation);
        for(let c=0;c<3;c++)rgb[dest+c]=Math.max(rgb[dest+c],Math.min(framePeak,Math.round(past[source+c]*attenuation)));
        for(let c=0;c<4;c++)profile[shaft+c]=Math.max(profile[shaft+c],pastProfile[sourceShaft+c]*shaftGain);
      }
    }
    // The delayed result becomes the next source, giving a short, decaying
    // second hop without creating light when the input and history are black.
    rgbFrames[head].set(rgb);profileFrames[head].set(profile);
  }
  return {apply,reset,get neighbours(){return neighbours;},get distances(){return distances;}};
}
