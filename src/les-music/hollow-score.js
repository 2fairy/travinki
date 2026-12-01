import {rgb8} from '../les-v2/light.js';

const wrap = t=>t-Math.floor(t);
function crest(phase,width) {
  const d=Math.abs(wrap(phase+.5)-.5)/width;
  if (d>=1) return 0;
  const k=1-d*d;
  return k*k;
}

// Metres determine when a travelling front reaches each address. A dark socket
// in the static composition may light up when a crest reaches it.
export function createHollowScore(project,registry) {
  const frame=new Uint8Array(3*registry.length);
  const palette=new Map(project.objects.map(o=>[o.id,rgb8(o.color)]));
  const points=[];
  registry.forEach((pixel,i)=>{
    if (!pixel.position || pixel.status!=='used') return;
    const {x,z}=pixel.position, island=pixel.objectId==='wr01-pink';
    const grain=wrap(Math.sin((i+1)*78.233)*43758.5453);
    points.push({offset:i*3,color:palette.get(pixel.objectId),island,
      // The river runs from the foreground toward the far end of the hollow.
      path:-z*.105+.056*x+.055*Math.sin(x*1.7+z*.39),
      ring:Math.hypot(x-3.66,(z+2.9)*1.18)*.31,
      side:x*.18-z*.039, grain, base:pixel.baseColor.some(v=>v>0) ? .13 : .025,
      distances:[[-2.7,.5],[3.66,-2.9],[-.4,-8.7],[2.8,-15.2]].map(([cx,cz])=>Math.hypot(x-cx,z-cz))});
  });
  let lastPhase=null, clock=0, previousBass=0, floor=0, lastBeat=-Infinity, origin=0;
  const ripples=[];
  return (phase,bass,amount)=>{
    if (lastPhase!==null && phase!==lastPhase) {
      const dt=wrap(phase-lastPhase)*60;
      clock+=dt;
      if (clock-lastBeat>.32 && bass>Math.max(.046,floor*1.36) && bass-previousBass>.012) {
        lastBeat=clock;
        ripples.push({start:clock, origin:origin++%4, strength:Math.min(1,.36+3*bass)});
      }
      floor+=(bass-floor)*(1-Math.exp(-dt/.55));
      previousBass=bass;
    }
    lastPhase=phase;
    while (ripples.length && clock-ripples[0].start>2.4) ripples.shift();
    // Independent counter-current and ripples, with a local response on bass.
    const travel=phase*15, reply=phase*10, pressure=bass*amount;
    for (const p of points) {
      const arrival=p.island?p.ring-reply+.43:p.path-travel;
      const front=crest(arrival,.19+.09*pressure);
      const echo=crest(arrival+.28,.115);
      const cross=crest(p.side+phase*7+p.grain*.064,.21);
      let ringLight=0;
      for (const ripple of ripples) {
        const age=clock-ripple.start;
        const d=(p.distances[ripple.origin]-age*4.2)/.93;
        if (Math.abs(d)<1) ringLight=Math.max(ringLight,(1-d*d)**2*(1-age/2.4)*ripple.strength);
      }
      const level=p.base + (1-p.base)*Math.min(1,front*(.72+.45*pressure)
        + amount*ringLight + echo*(.21+.18*p.grain) + cross*(.10+.50*pressure));
      for(let c=0;c<3;c++)frame[p.offset+c]=Math.round(p.color[c]*level);
    }
    return frame;
  };
}
