import {addInstrumentModes,nextInstrumentSample} from './industrial-voice.js';
import {beat,barDuration,sceneDuration,sceneBars,chapter,chapters,scoreBar,defaults,arrangements,ensembleRoot,characterAt,holidayRoot,holidayEventsInTransportBar} from './industrial-score.js';

const tau = Math.PI * 2;
const showPrograms = new Set(['path','dialogue','fibres','current']);
const smooth = value => {
  const x=Math.max(0,Math.min(1,value));
  return x*x*(3-2*x);
};

// The continuous pedal is the floor under every arrangement. Let it breathe
// with the show phrase; the user's depth stays untouched and manual playback
// keeps its original level. All boundaries have zero slope to avoid a click.
export function showPedalGain(scoreBeat,program) {
  if(program!==true && !showPrograms.has(program))return 1;
  const phase=((scoreBeat%64)+64)%64;
  if(phase<47)return 1;
  if(phase<50)return 1-.72*smooth((phase-47)/3);
  if(phase<54)return .28;
  if(phase<57)return .28+.72*smooth((phase-54)/3);
  return 1;
}

class IndustrialField extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const config = options.processorOptions || {};
    this.settings = {...defaults,...config.settings};
    this.spatial=null;
    this.revision=config.revision??0;
    this.phraseStart=config.phraseStart??0;
    // Stereo pairs, then four-channel gains per group, then high-frequency openness.
    this.gains=new Float32Array([1,1,1,1,1,1, 1,1,0,0, 1,1,0,0, 1,1,0,0, 1,1,1]);
    this.groupSignal=new Float64Array(3);
    this.lowBand=new Float64Array(3);
    this.tonePole=-Math.expm1(-tau*1000/sampleRate);
    this.depth=this.settings.depth/100; this.space=this.settings.space/100;
    this.holidayPedal=this.settings.holiday ? .6 : 1;
    this.holidayPedalTarget=this.holidayPedal;
    this.holidayPedalStep=1-Math.exp(-1/(sampleRate*.35));
    this.frame=0;this.scoreFrame=(config.offset||0)*sampleRate;
    this.rate=(this.settings.bpm??56)/56;
    this.stem=config.stem||"mix";this.quad=config.quad || this.stem==="quad";
    this.end=config.export ? Math.round(sceneDuration*sampleRate/this.rate) : Infinity;
    this.lastBar=-1; this.shift=config.shift||0; this.voices=[];
    this.holidayStartBeat=config.holidayStartBeat??Math.ceil((config.offset||0)/beat-1e-8);
    this.lastBeat=-1;this.pendingHoliday=undefined;
    this.damp=0; this.age=0; this.pending={}; this.noise=1;
    this.lines=[.043,.067,.083,.109].map(seconds=>({
      data:new Float32Array(Math.round(sampleRate*seconds)), index:0, damp:0, feedback:Math.pow(.001,seconds/1.8)
    }));
    this.port.onmessage=({data})=>{
      if(data.spatial?.length===6 || data.spatial?.length===21){
        if(!this.spatial && data.spatial.length===21)this.gains.set(data.spatial);
        this.spatial=data.spatial;
      }
      if(data.stop)this.stopped=true;
      if(data.quad!==undefined)this.quad=data.quad;
      if(data.next)this.next=true;
      if(data.score){
        const {holiday,...score}=data.score;
        this.pending=score;
        if(holiday!==undefined)this.pendingHoliday=Boolean(holiday);
        this.nextRevision=data.revision;
      }
      if(data.settings){
        const {depth,space,bpm,characterBars,holiday,...quantized}=data.settings;
        if(bpm!==undefined){this.settings.bpm=bpm;this.rate=bpm/56;}
        if(characterBars!==undefined){
          this.settings.characterBars=characterBars;
          if(!characterBars)this.mix=null;
        }
        if(this.nextRevision!==undefined){
          const scheduled={...data.settings};
          delete scheduled.holiday;
          Object.assign(this.pending,scheduled);
        }
        if(depth!==undefined)this.settings.depth=depth;
        if(space!==undefined)this.settings.space=space;
        if(holiday!==undefined)this.pendingHoliday=Boolean(holiday);
        Object.assign(this.pending,quantized);
      }
    };
  }
  beginBar(bar,sample) {
    Object.assign(this.settings,this.pending); this.pending={};
    this.pedalShow=showPrograms.has(this.settings.showProgram);
    if(this.nextRevision!==undefined){
      this.revision=this.nextRevision;this.nextRevision=undefined;
      this.phraseStart=bar;
    }
    if(this.next) {
      const score=bar+this.shift-1;
      const target=chapters[chapter(score)+1]??sceneBars;
      this.shift+=target-score%sceneBars-1; this.next=false;
    }
    const score=bar+this.shift;
    this.mix=characterAt(bar,this.settings.seed,this.settings.characterBars);
    const sound=this.mix?{...this.settings,...this.mix.values}:this.settings;
    const holidaySection=Math.floor(((Math.max(0,Math.floor((bar*4-this.holidayStartBeat)/4)))%16)/4);
    this.holidayPedalTarget=this.settings.holiday?[.6,.8,1.03,.82][holidaySection]:1;
    const motifBar=this.settings.showProgram?bar:Math.max(0,bar-this.phraseStart);
    this.events=this.settings.holiday?holidayEventsInTransportBar(bar,this.holidayStartBeat,sound):scoreBar(score,sound,motifBar,bar); this.event=0;
    this.barStart=Math.round(bar*barDuration*sampleRate);
    const palette=arrangements[this.settings.arrangement]??arrangements[0];
    this.tuning=2**(palette.transpose/12);
    this.chamber=Boolean(palette.scale)||Boolean(this.settings.holiday);
    this.droneRoot=this.settings.holiday?holidayRoot:this.chamber?ensembleRoot(palette,this.settings.seed):this.tuning*[110,123.47,98,103.83][Math.floor(score/8)%4];
    this.lastBar=bar;
    if(this.end===Infinity){
      this.port.postMessage({bar:score,mix:this.mix,revision:this.revision,phraseStart:this.phraseStart,holidayStartBeat:this.holidayStartBeat,holiday:Boolean(this.settings.holiday),audioTime:currentTime+sample/sampleRate,shift:this.shift,seed:this.settings.seed,arrangement:this.settings.arrangement});
      if(this.depth>.02)this.port.postMessage({strike:true,type:'drone',level:this.depth*.22,hz:this.droneRoot,seed:this.settings.seed,audioTime:currentTime+sample/sampleRate});
    }
  }
  strike(e,sample) {
    if(this.end===Infinity)this.port.postMessage({strike:true,type:e.type,pan:e.pan,level:e.level,hz:e.hz,audioTime:currentTime+sample/sampleRate,seed:this.settings.seed});
    addInstrumentModes(this.voices,e,sampleRate,this.depth);
  }
  switchHoliday(bar,sample,beatInBar){
    const enabled=this.pendingHoliday;
    this.pendingHoliday=undefined;
    if(enabled===Boolean(this.settings.holiday))return;
    this.settings.holiday=enabled;
    if(enabled)this.holidayStartBeat=bar*4+beatInBar;
    this.holidayPedalTarget=enabled ? .6 : 1;
    if(this.end===Infinity)this.port.postMessage({holidayStartBeat:this.holidayStartBeat,holiday:enabled});
    const score=bar+this.shift;
    const sound=this.mix?{...this.settings,...this.mix.values}:this.settings;
    const motifBar=this.settings.showProgram?bar:Math.max(0,bar-this.phraseStart);
    const source=enabled?holidayEventsInTransportBar(bar,this.holidayStartBeat,sound):scoreBar(score,sound,motifBar,bar);
    const remaining=source
      .filter(e=>e.at>=beatInBar-1e-6 && e.at<4);
    // On the return to the original score, the first available note marks the
    // transition. The previous instrument tails continue through it.
    if(!enabled && (!remaining.length || remaining[0].at>beatInBar+.5)){
      const foreground=remaining.find(e=>e.type!=='bass')??source.find(e=>e.type!=='bass')??source[0];
      if(foreground)remaining.unshift({...foreground,at:beatInBar,level:foreground.level*.65});
    }
    this.events=remaining;this.event=0;
    const palette=arrangements[this.settings.arrangement]??arrangements[0];
    this.chamber=enabled||Boolean(palette.scale);
    this.droneRoot=enabled?holidayRoot:this.chamber?ensembleRoot(palette,this.settings.seed):this.tuning*[110,123.47,98,103.83][Math.floor(score/8)%4];
  }
  process(inputs,outputs) {
    if(this.stopped)return false;
    const [left,right,rearL,rearR]=outputs[0];
    const spatial=this.spatial,g=this.gains;
    if(spatial){
      const blend=1-Math.exp(-left.length/(sampleRate*.06));
      for(let k=0;k<spatial.length;k++)g[k]+=(spatial[k]-g[k])*blend;
    }
    const field=spatial?.length===21;
    const spatialQuad=field && this.quad && rearL && rearR;
    const signal=this.groupSignal,low=this.lowBand;
    const full=this.stem==="mix" || this.stem==="quad";
    for(let i=0;i<left.length;i++,this.frame++,this.scoreFrame+=this.rate,this.age++){
      const t=this.frame/sampleRate;
      const bar=Math.floor(this.scoreFrame/(barDuration*sampleRate));
      if(bar!==this.lastBar && this.frame<this.end){
        this.beginBar(bar,i);
        // Seeking starts at the requested time without firing earlier hits in a burst.
        while(this.event<this.events.length && this.scoreFrame-this.barStart>this.events[this.event].at*beat*sampleRate+2)this.event++;
      }
      const scoreBeat=Math.floor(this.scoreFrame/(beat*sampleRate));
      if(scoreBeat!==this.lastBeat){
        this.lastBeat=scoreBeat;
        if(this.pendingHoliday!==undefined && this.frame<this.end)
          this.switchHoliday(bar,i,((scoreBeat%4)+4)%4);
      }
      while(this.frame<this.end && this.event<this.events.length &&
        this.scoreFrame-this.barStart>=Math.round(this.events[this.event].at*beat*sampleRate))this.strike(this.events[this.event++],i);
      this.depth+=((this.mix?.values.depth??this.settings.depth)/100-this.depth)*.00045;
      this.space+=((this.mix?.values.space??this.settings.space)/100-this.space)*.00045;
      const droneFade=Math.max(0,Math.min(1,(this.end-this.frame)/sampleRate));
      const swell=.62+.22*Math.sin(t*.91)+.13*Math.sin(t*.53);
      this.damp+=(this.droneRoot-this.damp)*.0001;
      this.dronePhase=((this.dronePhase||0)+tau*this.damp/sampleRate)%tau;
      // Chamber pedal and score share the same seeded tonic. Integrate phase so
      // the held bass can retune without restarting the oscillator.
      const pedal=this.chamber
        ? .19*Math.sin(this.dronePhase)+.092*Math.sin(2*this.dronePhase)+.031*Math.sin(3*this.dronePhase)
        : .135*Math.sin(tau*41.2*this.tuning*t)+.16*Math.sin(tau*82.4*this.tuning*t)
        +.056*Math.sin(this.dronePhase)+.04*Math.sin(tau*164.8*this.tuning*t);
      const pedalGain=this.pedalShow?showPedalGain(this.scoreFrame/(beat*sampleRate),true):1;
      this.holidayPedal+=(this.holidayPedalTarget-this.holidayPedal)*this.holidayPedalStep;
      const drone=this.depth*swell*droneFade*pedal*pedalGain*this.holidayPedal;
      let l=full || this.stem==="drone"?drone:0,r=l,send=0,roomL=0,roomR=0;
      let directRearL=0,directRearR=0;
      if(field){
        signal[0]=l;signal[1]=signal[2]=0;l=r=0;
      }else if(spatial){l*=g[0];r*=g[1];}
      this.noise=(Math.imul(this.noise,1664525)+1013904223)>>>0;
      const noise=this.noise/2147483648-1;
      for(let v=this.voices.length-1;v>=0;v--){
        const n=this.voices[v];
        const s=nextInstrumentSample(n,t,noise);
        if(full || this.stem===n.bus){
          if(field)signal[n.group]+=s;
          else {l+=s*(spatial?g[2*n.group]:n.L);r+=s*(spatial?g[2*n.group+1]:n.R);}
        }
        if(n.step>tau*180/sampleRate)send+=s;
        if(--n.left<=0)this.voices.splice(v,1);
      }
      if(field){
        // Filter the sum of each instrument family once; partials share a physical source.
        for(let group=0;group<3;group++){
          low[group]+=(signal[group]-low[group])*this.tonePole;
          const direct=low[group]+g[18+group]*(signal[group]-low[group]);
          if(spatialQuad){
            const offset=6+4*group;
            l+=direct*g[offset];r+=direct*g[offset+1];
            directRearL+=direct*g[offset+2];directRearR+=direct*g[offset+3];
          }else{
            l+=direct*g[2*group];r+=direct*g[2*group+1];
          }
        }
      }
      for(let j=0;j<4;j++){
        const line=this.lines[j], echo=line.data[line.index];
        line.damp+=.3*(echo-line.damp);
        line.data[line.index]=send+line.damp*line.feedback;
        if(++line.index===line.data.length)line.index=0;
        if(j%2)roomR+=echo*this.space*.19;else roomL+=echo*this.space*.19;
      }
      const fade=Math.min(1,this.age/(sampleRate*.025));
      if(this.quad && rearL){
        rearL[i]=(spatialQuad?Math.tanh(directRearL+roomL):roomL)*fade;
        rearR[i]=(spatialQuad?Math.tanh(directRearR+roomR):roomR)*fade;
      }
      else if(full || this.stem==="room"){l+=roomL;r+=roomR;}
      left[i]=Math.tanh(l)*fade;right[i]=Math.tanh(r)*fade;
    }
    return true;
  }
}
registerProcessor('industrial-field',IndustrialField);
