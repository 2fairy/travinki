import {laySwell} from './swell.js';
import {sampleShowLight} from './show-light.js';
import {visionLight} from './vision.js';
import {createLedLayout,noteBrightness} from './led-orchestra.js';
import {createAddressFront} from './address-front.js';
import {lightRandom,patternLevel} from './light-modes.js?v=swell-relay-1';
// Logarithmic bands, from the fundamental of a low bass note to bright transients.
const orchestralHues=[
  [202,38,302], [92,175,46], [215,278,165], [353,47,204], [282,29,151],
  [28,48,203], [245,184,302], [112,167,46], [8,213,325]
];
export const edges=[35,70,110,175,275,430,670,1050,1650,2600,4100,6500,12500];
export const bandCount=edges.length-1;
export const quiet=()=>({bass:0, energy:0, bands:new Float32Array(bandCount)});

export function readSpectrum(analyser,sampleRate,character,inputGain) {
  const bins=new Float32Array(analyser.frequencyBinCount),samples=new Float32Array(analyser.fftSize);
  const hz=sampleRate/analyser.fftSize;
  const ranges=edges.slice(1).map((upper,i)=>[Math.max(1,Math.ceil(edges[i]/hz)),Math.min(bins.length,Math.ceil(upper/hz))]);
  return ()=>{
    analyser.getFloatFrequencyData(bins);
    analyser.getFloatTimeDomainData(samples);
    let power=0;
    for (const s of samples) power+=s*s;
    const rawRms=Math.sqrt(power/samples.length);
    const gain=inputGain?inputGain(rawRms,bins):1;
    if(gain!==1)for(let i=0;i<samples.length;i++)samples[i]*=gain;
    const bands=Float32Array.from(ranges,([start,end],i)=>{
      let sum=0;
      for (let k=start;k<end;k++) sum+=10**(bins[k]/10);
      // Mild compression preserves soft attacks without lighting a silent input.
      return Math.min(1,Math.log1p(Math.sqrt(sum)*gain*(18+i*1.8))/2.4);
    });
    const rms=rawRms*gain;
    const frame={samples,sampleRate,rawRms,inputGain:gain,bands,bass:Math.max(bands[0],bands[1],bands[2]),energy:Math.min(1,4*rms)};
    if(character)frame.character=character(samples,rms);
    return frame;
  };
}

// A short spectral delay line. Sample it at both the installation coordinate
// and depth down the strand. All addresses share this history, including after a pause.
export function createSpectrumField(registry) {
  const slots=registry.length, rgb=new Uint8Array(3*slots), profile=new Float32Array(4*slots);
  const points=registry.flatMap((p,i)=>p.status==='used' && p.position?[{i,p}]:[]);
  const centres=createLedLayout(points);
  const front=createAddressFront(points),previousRGB=new Uint8Array(rgb.length);
  const previousProfile=new Float32Array(profile.length);
  const showSample={emission:0,hue:0,shaft:0};
  let activeMode=null,age=Infinity,arrivals=null,variant=0,serial=0;
  const bloomTimes=new Float32Array(points.length);
  let bloomAge=Infinity,bloomNote=null,bloomLevel=0;
  function triggerBloom(bank,origin,strength){
    let nearest=Infinity,index=-1;
    for(let i=0;i<points.length;i++){
      const p=points[i],distance=Math.abs(p.ledPosition-origin);
      if((bank===null || p.ledBank===bank) && distance<nearest){index=i;nearest=distance;}
    }
    if(index<0)return;
    front.start(index,1,bloomTimes);bloomAge=0;bloomLevel=Math.min(1,strength);
  }
  let seed=null,random=lightRandom(217);
  const extents={};
  for(const axis of ['x','y','z']){
    let min=Infinity,max=-Infinity;
    for(const {p} of points){min=Math.min(min,p.position[axis]);max=Math.max(max,p.position[axis]);}
    extents[axis]=v=>(v-min)/Math.max(.001,max-min);
  }
  const dx=points.reduce((sum,{p})=>sum+Math.abs(p.position.x-points[0].p.position.x),0);
  const dz=points.reduce((sum,{p})=>sum+Math.abs(p.position.z-points[0].p.position.z),0);
  for(const point of points){
    const {p,i}=point,x=extents.x(p.position.x),z=extents.z(p.position.z);
    const grain=Math.sin((i+1)*72.619)*43758.54;
    point.grain=grain-Math.floor(grain);
    const contour=p.groups?.find(g=>g.startsWith('music-contour/'))?.split('/');
    const address=(p.address??1)-1;
    point.contour=contour?(100*Number(contour[1])+address)/(100*Number(contour[2])-1):address/99;
    point.row=.15+.8*extents.y(p.position.y);
    point.bank=x+.19*Math.sin(5*z)>.5?1:0;
    point.radii=[[.2,.3],[.75,.72],[.38,.8]].map(([cx,cz])=>Math.hypot(x-cx,z-cz));
    point.coords={field:dx>dz ? .82*x+.18*z : .82*(1-z)+.18*x,
      relief:extents.y(p.position.y),strip:Number.isInteger(p.address)?(p.address-1)/99:0};
  }
  laySwell(points);
  // The director looks at actual emitting sockets on the same paths as the note
  // renderer. Keep at most 96 candidates per bank for bounded camera work.
  const cameraSockets=[0,1,2].map(bank=>{
    const sockets=points.filter(point=>point.ledBank===bank);
    const count=Math.min(96,sockets.length);
    return Array.from({length:count},(_,i)=>sockets[Math.round(i*(sockets.length-1)/Math.max(1,count-1))]);
  });
  function litNoteAnchor(bank,notes){
    if(!notes?.length)return null;
    const centre=centres[bank];
    let best=0,selected=null;
    for(const point of cameraSockets[bank]){
      const brightness=noteBrightness(notes,point.ledPosition,point.grain);
      if(brightness<=best)continue;
      const position=point.p.position;
      const distance=Math.hypot(position.x-centre.x,position.z-centre.z);
      const weight=brightness/(1+.035*distance);
      if(weight>best){
        best=weight;selected={position,brightness};
      }
    }
    return selected;
  }
  // Put each wave source on an installed fibre; preserve ground-plane proportions.
  const anchors=[[.18,.7],[.54,.23],[.83,.62]].map(([x,z])=>{
    let best=null,nearest=Infinity;
    for(const {p} of points){
      const d=(extents.x(p.position.x)-x)**2+(extents.z(p.position.z)-z)**2;
      if(d<nearest){best=p.position;nearest=d;}
    }
    return best;
  });
  let reach=0;
  for(const point of points){
    const {x,z}=point.p.position;
    point.waveDistances=anchors.map(a=>Math.hypot(x-a.x,z-a.z));
    reach=Math.max(reach,...point.waveDistances);
  }
  for(const point of points){
    const bend=.026*Math.sin(13*point.coords.field+6*point.row);
    point.waveDistances=point.waveDistances.map(d=>Math.max(0,d/Math.max(.01,reach)+bend));
  }
  const waveFronts=[0,0,0],waveLevels=[0,0,0];
  const stripIds=[...new Set(points.map(pt=>pt.p.stripId).filter(Boolean))];
  const banks=new Map(stripIds.map((id,i)=>[id,i%2]));
  for(const point of points)point.stripBank=banks.get(point.p.stripId) ?? point.bank;
  const solos=new Map();
  let lastSolo=-Infinity,lastBeat=-1;
  function chooseSolos(features){
    if(!features || features.clock-lastSolo<3 || !features.onset || features.beat===lastBeat)return;
    lastSolo=features.clock;lastBeat=features.beat;solos.clear();
    const pool=stripIds.slice();
    for(let i=0;i<Math.ceil(stripIds.length*.32) && pool.length>1;i++){
      const id=pool.splice(Math.floor(random()*pool.length),1)[0];
      solos.set(id,{band:Math.floor(random()*bandCount),reverse:random()<.5,
        rate:.6+random()*1.2,phase:random(),hue:random()*80-40});
    }
  }
  const historySize=48,rate=45,history=Array.from({length:historySize},quiet);
  let toneOffset=0,palettePhase=0;
  let cursor=0,remainder=0,previous=quiet();
  function push(input,dt) {
    remainder+=Math.max(0,dt)*rate;
    const ticks=Math.floor(remainder);remainder-=ticks;
    const steps=Math.min(ticks,historySize);
    for(let j=0;j<steps;j++){
      cursor=(cursor+1)%historySize;
      const target=history[cursor],t=(j+1)/steps;
      target.energy=previous.energy+(input.energy-previous.energy)*t;
      for(let b=0;b<bandCount;b++)target.bands[b]=previous.bands[b]+(input.bands[b]-previous.bands[b])*t;
    }
    if(steps)previous=input;
  }
  function level(age,band){
    const k=Math.floor(age),f=age-k,b=Math.floor(band),c=Math.min(b+1,bandCount-1),mix=band-b;
    const at=history[(cursor-k+historySize)%historySize],before=history[(cursor-k-1+historySize)%historySize];
    const lerp=(a,z,t)=>a+(z-a)*t;
    const a=lerp(at.bands[b],at.bands[c],mix),z=lerp(before.bands[b],before.bands[c],mix);
    return .85*lerp(a,z,f)+.40*Math.sqrt(lerp(at.energy,before.energy,f));
  }
  function channel(k,saturation) {
    return 1-saturation*Math.max(0,Math.min(k,4-k,1));
  }
  return {
    reset(restartColour=false){if(restartColour){toneOffset=0;palettePhase=0;}bloomAge=Infinity;bloomNote=null;activeMode=null;age=Infinity;serial=0;seed=null;waveLevels.fill(0);solos.clear();lastSolo=-Infinity;lastBeat=-1;for(const h of history){h.energy=0;h.bands.fill(0);}cursor=0;remainder=0;previous=quiet();},
    centres,litNoteAnchor,
    bandMask(mask,offset,mapping,band,soloMode,stripSettings){
      for(const point of points){
        const solo=soloMode && !stripSettings?.[point.p.stripId]?.mode && solos.get(point.p.stripId);
        const assigned=solo?.band ?? point.coords[mapping]*(bandCount-1);
        mask[offset+point.i]=Math.max(0,1-Math.abs(assigned-band));
      }
    },
    hasLedBank(bank){return Boolean(cameraSockets[bank]?.length);},
    render(input,dt,settings,accent,features,notes=null,stripSettings) {
      push(input,dt);
      const nextSeed=settings.bandSeed??217;
      if(nextSeed!==seed){seed=nextSeed;random=lightRandom(seed);serial=0;solos.clear();lastSolo=-Infinity;}
      if(settings.solo)chooseSolos(features);
      const amount=settings.light/100;
      let weight=0,weighted=0;
      input.bands.forEach((v,i)=>{weight+=v;weighted+=v*i;});
      const tone=weight?weighted/weight/(bandCount-1):0;
      const targetOffset=tone*135+input.energy*40+(features?.hueOffset??0);
      toneOffset+=(targetOffset-toneOffset)*(1-Math.exp(-dt/1.6));
      // Carry colour forward across track changes. A repetitive loop still
      // visits the full wheel; brighter and more percussive phrases move faster.
      if(weight>.02 && dt>0){
        const pace=6+8*input.energy+4*tone+3*(features?.attackLevel??0);
        palettePhase=(palettePhase+Math.min(dt,.25)*pace)%360;
      }
      const spread=115+54*Math.cos(palettePhase*Math.PI/180);
      const spectralSaturation=.78+.17*Math.min(1,input.energy+tone);
      const base=parseInt(settings.color.slice(1),16), tint=parseInt(accent.color.slice(1),16);
      const globalMode=features?.mode ?? settings.mode ?? 'spectrum';
      const dynamics=features ?? {level:input.energy,bass:input.bass,high:0,clock:0,age:0,interval:.5,beat:0,gain:1};
      bloomAge+=dt;
      if(bloomAge>1.45 && dynamics.gain>0 && (globalMode==='bloom' ||
        (stripSettings && Object.values(stripSettings).some(group=>group.mode==='bloom')))){
        if(notes){
          let lead=null,bank=null;
          for(let b=0;b<notes.length;b++)for(const n of notes[b]){
            if(n.start!==bloomNote && n.phase<.35 && n.level>.24 && (!lead || n.level>lead.level)){lead=n;bank=b;}
          }
          if(lead){triggerBloom(bank,lead.origin,lead.level);bloomNote=lead.start;}
        }else if(dynamics.onset)triggerBloom(null,dynamics.notePosition??.5,dynamics.attackLevel??input.energy);
      }
      if(activeMode!==globalMode){
        if(activeMode!==null && points.length){
          previousRGB.set(rgb);previousProfile.set(profile);
          const eventRandom=lightRandom(seed+Math.imul(++serial,2654435761));
          variant=(serial+(seed>>>0))%3;
          arrivals=front.start(Math.floor(eventRandom()*points.length),variant);age=0;
        }
        activeMode=globalMode;
      }else age+=Math.max(0,dt);
      if(dynamics.gain===0 || amount===0){rgb.fill(0);profile.fill(0);return {rgb,profile};}
      const orchestralHue=orchestralHues[features?.arrangement]??orchestralHues[0];
      const show=features?.showLight;
      // In the neighbour pattern note fronts are the source. Its strength
      // control changes how much light reaches adjacent sockets.
      const globalWaveMix=settings.neighbours ? .9 : (settings.contourMix??0)/100;
      if(globalWaveMix && !notes){
        for(let voice=0;voice<3;voice++){
          const start=voice*4;
          const target=Math.max(input.bands[start],input.bands[start+1],input.bands[start+2],input.bands[start+3]);
          waveLevels[voice]+=(target-waveLevels[voice])*(-Math.expm1(-dt/(target > waveLevels[voice] ? .07 : .38)));
          const phase=(dynamics.clock*(.24+.045*voice)+.32*voice)%1;
          waveFronts[voice]=phase*(.96+.15*waveLevels[voice]);
        }
      }
      for(let pointIndex=0;pointIndex<points.length;pointIndex++) {
        const point=points[pointIndex];
        const {i,p,coords}=point;
        const local=stripSettings?.[p.stripId];
        const mode=local?.mode || globalMode;
        const waveMix=local?.mode?0:globalWaveMix;
        const u=coords[settings.mapping],band=u*(bandCount-1),delay=rate*.29*u;
        const weights=4*i;
        let peak=0,hue,saturation=spectralSaturation;
        if(mode==='swell'){
          peak=Math.min(1,patternLevel(mode,u,point,0,dynamics)*amount*1.65)*dynamics.gain;
          hue=192+toneOffset*.20+palettePhase*.22;
          saturation=.72-.20*Math.min(1,peak);
          profile[weights]=1;profile[weights+1]=.78;profile[weights+2]=.70;profile[weights+3]=.65;
        }else if(show && !local?.mode){
          const note=notes ? noteBrightness(notes[point.ledBank],point.ledPosition,point.grain) : 0;
          sampleShowLight(show,point,settings.mapping==='strip'?point.contour:u,note,globalWaveMix,showSample);
          peak=showSample.emission**2*amount*dynamics.gain;
          hue=showSample.hue;
          saturation=showSample.saturation;
          if(features.editedMapping && dynamics.vision?.roles){
            peak=Math.min(1,peak+.30*visionLight(dynamics.vision,coords.field,point.row)*amount*dynamics.gain*(1-peak));
            hue+=75*dynamics.vision.roles.hue;
          }
          profile[weights]=1;
          profile[weights+1]=showSample.shaft;
          profile[weights+2]=showSample.shaft*.96;
          profile[weights+3]=showSample.shaft*.89;
        }else{
          if(mode==='trail'){
            for(let j=0;j<4;j++){
              const v=Math.min(1,level(delay+j*rate*.115,band)*amount*2.2)*dynamics.gain;
              profile[weights+j]=v;peak=Math.max(peak,v);
            }
            for(let j=0;j<4;j++)profile[weights+j]=peak?profile[weights+j]/peak:0;
          } else {
            const left=Math.floor(band),mix=band-left;
            const amplitude=input.bands[left]*(1-mix)+input.bands[Math.min(bandCount-1,left+1)]*mix;
            const raw=patternLevel(mode,u,point,amplitude,dynamics)*amount*2.2;
            peak=Math.min(1,Math.max(0,raw-.012))*dynamics.gain;
            // One LED feeds this entire strand. The cut end is rendered separately.
            profile[weights]=1;profile[weights+1]=.57;profile[weights+2]=.61;profile[weights+3]=.69;
          }
          if(mode==='bloom' && bloomAge<2.4){
            const delta=bloomAge/1.25-bloomTimes[pointIndex];
            const rim=Math.max(0,1-Math.abs(delta)/.085);
            const tail=delta>=0?Math.exp(-delta*(5+4*point.grain)):0;
            peak=Math.min(1,peak+(rim+.45*tail)*bloomLevel*amount*dynamics.gain);
          }
          const solo=!local?.mode && settings.solo && solos.get(p.stripId);
          if(solo && dynamics.gain>0){
            const pos=solo.reverse?1-coords.strip:coords.strip;
            const cycle=pos-dynamics.clock*solo.rate+solo.phase;
            const crest=Math.max(0,1-Math.abs(cycle-Math.round(cycle))*4);
            peak=Math.min(1,(input.bands[solo.band]+.15*input.energy)*amount*2.7*crest)*dynamics.gain;
            profile.fill(1,weights,weights+4);
          }
          if(waveMix && !notes){
            let wave=0;
            for(let voice=0;voice<3;voice++){
              const distance=point.waveDistances[voice]-waveFronts[voice];
              const width=distance > 0 ? .07 : .18;
              const crest=Math.max(0,1-Math.abs(distance)/width);
              const envelope=Math.min(1,waveFronts[voice]*14,Math.max(0,(1.12-waveFronts[voice])*7));
              wave=Math.max(wave,crest*crest*waveLevels[voice]*envelope);
            }
            const glow=waveMix*(dynamics.vision?.roles ? .36 : 1)*Math.min(1,wave*amount*2.4)*dynamics.gain;
            const under=peak*(1-waveMix*(dynamics.vision?.roles ? .36 : 1));
            peak=under+glow;
            if(peak>0)for(let j=0;j<4;j++){
              const shaft=j===0?1:.58+.045*j;
              profile[weights+j]=(profile[weights+j]*under+shaft*glow)/peak;
            }
          }
          let voiceHue=0;
          if(dynamics.vision && !local?.mode){
            const layer=visionLight(dynamics.vision,coords.field,point.row)*amount*dynamics.gain;
            const v=dynamics.vision;
            const along=v.phrase%2?1-coords.field:coords.field;
            const front=Math.max(0,1-Math.abs(along-v.front)/.24);
            voiceHue=100*(v.roles?.hue??0)+95*v.line*(point.row-.3)-85*front*(v.pulse+v.body);
            peak=Math.min(1,peak+.19*layer*(1-peak));

          }
          hue=((solo?.hue??0)+voiceHue+185+palettePhase+spread*(u-.5)+toneOffset)%360;
          if(notes && waveMix){
            // In an authored show the sounding contours carry the phrase. Keep a
            // dimmer spatial pattern underneath so a quiet beat retains depth.
            const mix=settings.neighbours ? waveMix : dynamics.program ? .84*waveMix : dynamics.vision?.roles ? .38*waveMix : Math.sqrt(waveMix);
            const flash=noteBrightness(notes[point.ledBank],point.ledPosition,point.grain)*amount*dynamics.gain;
            peak=Math.min(1,peak*(1-mix)+flash*mix*2);
            if(flash>0){
              const voice=notes[point.ledBank][0].group;
              const frontHue=orchestralHue[voice]+point.ledPosition*48;
              const influence=Math.min(1,flash*mix*2/Math.max(.001,peak));
              hue+=((frontHue-hue+540)%360-180)*influence;
              profile[weights]=1;
            }
          }
        }
        if(settings.neighbours && !local?.mode){
          // A note strikes individual fibres along a contour. The dimmer
          // sockets in the gaps can then answer with the delayed colour.
          peak*=point.grain>.56?1:.12;
        }
        const fixed=p.objectId===accent.region?tint:settings.palette==='color'?base:null;
        const brightness=255*Math.sqrt(peak)*(local?.level??100)/100,k=((hue+360)%360)/60,at=3*i;
        if(fixed===null){
          rgb[at]=Math.round(brightness*channel((k+5)%6,saturation));
          rgb[at+1]=Math.round(brightness*channel((k+3)%6,saturation));
          rgb[at+2]=Math.round(brightness*channel((k+1)%6,saturation));
        }else{
          rgb[at]=Math.round(brightness*((fixed>>16)&255)/255);
          rgb[at+1]=Math.round(brightness*((fixed>>8)&255)/255);
          rgb[at+2]=Math.round(brightness*(fixed&255)/255);
        }
        if(local?.level!==0 && !local?.mode && arrivals && age<2.4){
          const step=age/1.35-arrivals[pointIndex];
          const fraction=Math.max(0,Math.min(1,step/.16));
          const blend=fraction*fraction*(3-2*fraction);
          const edge=Math.max(0,1-Math.abs(step-.05)/.11);
          const echo=variant===2?Math.max(0,1-Math.abs(age/1.35-(1.08+.62*(1-arrivals[pointIndex])))/.065):0;
          const spark=(edge*.48+echo*.25)*amount*dynamics.gain*(variant===1?.55+.45*point.grain:1);
          for(let c=0;c<3;c++){
            const old=previousRGB[at+c],next=rgb[at+c];
            const base=old+(next-old)*blend;
            const ink=fixed===null?channel((k+5-2*c)%6,saturation):(fixed>>(16-8*c)&255)/255;
            rgb[at+c]=Math.min(255,base+(255-base)*spark*ink*(local?.level??100)/100);
          }
          for(let c=0;c<4;c++)profile[weights+c]=previousProfile[weights+c]*(1-blend)+profile[weights+c]*blend;
        }
      }
      return {rgb,profile};
    },
  };
}
