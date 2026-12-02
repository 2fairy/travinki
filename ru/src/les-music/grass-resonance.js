import {defaults, sceneDuration, chapter, names, barDuration, beat} from './industrial-score.js';

const moduleURL=new URL('./industrial-processor.js',import.meta.url);
const cosmicURL=new URL('./cosmic-processor.js?v=band-editor',import.meta.url);
const loaded=new WeakMap(), cosmicLoaded=new WeakMap();
function prepare(ctx,cosmic=false){
  const cache=cosmic?cosmicLoaded:loaded;
  if(!cache.has(ctx)){
    const ready=ctx.audioWorklet.addModule(cosmic?cosmicURL:moduleURL).catch(error=>{cache.delete(ctx);throw error;});
    cache.set(ctx,ready);
  }
  return cache.get(ctx);
}
function createNode(ctx,options,channels=2){
  return new AudioWorkletNode(ctx,options.settings.cosmic?'cosmic-field':'industrial-field',{numberOfInputs:0,numberOfOutputs:1,
    outputChannelCount:[channels],processorOptions:options});
}

export async function exportIndustrial(settings,stem='mix'){
  const channels=stem==='quad'?4:2, rate=44100;
  const bpm=settings.bpm??(settings.holiday?64:56);
  const ctx=new OfflineAudioContext(channels,Math.ceil((settings.cosmic?.seconds??(sceneDuration*56/bpm+3))*rate),rate);
  await prepare(ctx,!!settings.cosmic);
  createNode(ctx,{settings:{...settings,bpm},export:true,stem},channels).connect(ctx.destination);
  return ctx.startRendering();
}

export function createIndustrialPlayer(filePlayer,onChapter,onStrike,onCycle){
  const settings={...defaults};
  let spatial=null,scoreSeed=settings.seed,scoreArrangement=settings.arrangement;
  let node,level,started=0,fadeStarts=0,fadeEnds=0,voiceReadyAt=0,offset=0,playedBefore=0,shift=0,token=0,quad=false;
  let revision=0,phraseStart=0,pendingCommit,commitTimer;
  let holidayStartBeat=0,holidayCommitted=false,holidayAutoTempo=false;
  const nextBeat=()=>Math.ceil(elapsed()/beat-1e-8);
  function finishCommit(){
    clearTimeout(commitTimer);
    const callback=pendingCommit;pendingCommit=undefined;callback?.();
  }
  const media={get duration(){return settings.cosmic?.seconds??sceneDuration;}};
  let clockStart=0;
  function elapsed(){return offset+(node?(filePlayer.context().currentTime-clockStart)*(settings.cosmic?1:(settings.bpm??56)/56):0);}
  function setTempo(bpm){
    if(!Number.isFinite(bpm) || bpm<42 || bpm>96)return;
    offset=elapsed();
    if(node)clockStart=filePlayer.context().currentTime;
    settings.bpm=bpm;
    node?.port.postMessage({settings:{bpm}});
  }
  function pause(){
    token++;
    if(!node)return;
    playedBefore+=filePlayer.context().currentTime-started;
    offset=elapsed();node.port.onmessage=null;
    const ending=node, envelope=level, now=filePlayer.context().currentTime;
    const gain=Math.max(0,Math.min(1,(now-fadeStarts)/(fadeEnds-fadeStarts)));
    envelope.gain.cancelScheduledValues(now);
    envelope.gain.setValueAtTime(gain,now);
    if(gain>0){
      voiceReadyAt=now+.035;
      envelope.gain.linearRampToValueAtTime(0,voiceReadyAt);
    }
    setTimeout(()=>{ending.port.postMessage({stop:true});ending.disconnect();envelope.disconnect();},45);
    node=null;level=null;
    if(pendingCommit)phraseStart=Math.floor(offset/barDuration);
    finishCommit();
  }
  return {
    context:filePlayer.context,unlock:filePlayer.unlock,setVolume:filePlayer.setVolume,
    get settings(){return {...settings};},
    get buffer(){return media;},
    get playing(){return Boolean(node) && filePlayer.context().state==='running';},
    position:()=>elapsed()%media.duration,
    get scoreBeat(){return elapsed()/beat;},
    get playedSeconds(){return playedBefore+(node?filePlayer.context().currentTime-started:0);},
    seek(seconds){pause();offset=Math.max(0,Math.min(seconds,media.duration-.001));shift=0;phraseStart=0;holidayStartBeat=nextBeat();holidayCommitted=Boolean(settings.holiday);onChapter(names[chapter(Math.floor(offset/barDuration))]);},
    async play({automatic=false,fade=.025}={}){
      const request=++token, ctx=filePlayer.context();
      if(automatic)await prepare(ctx,!!settings.cosmic);
      else await Promise.all([filePlayer.unlock(),prepare(ctx,!!settings.cosmic)]);
      if(request!==token || node)return;
      if(ctx.state!=='running'){
        if(!automatic)throw Error('audio-interrupted');
        return;
      }
      node=createNode(ctx,{settings,offset,shift,quad,revision,phraseStart,holidayStartBeat},ctx.destination.maxChannelCount>=4?4:2);
      holidayCommitted=Boolean(settings.holiday);
      scoreSeed=settings.seed;scoreArrangement=settings.arrangement;
      if(spatial)node.port.postMessage({spatial});
      node.port.onmessage=({data})=>{
        if(data.cycle){onCycle?.(data);return;}
        if(data.holidayStartBeat!==undefined){
          holidayStartBeat=data.holidayStartBeat;holidayCommitted=Boolean(data.holiday);
          if(data.bar===undefined)return;
        }
        if(data.strike)onStrike(data);
        else {
          scoreSeed=data.seed;scoreArrangement=data.arrangement;shift=data.shift;phraseStart=data.phraseStart??0;
          onChapter(names[chapter(data.bar)],data.mix,data.bar);
          if(data.revision===revision && pendingCommit){
            const heard=ctx.getOutputTimestamp?.().contextTime || ctx.currentTime;
            clearTimeout(commitTimer);
            commitTimer=setTimeout(finishCommit,Math.max(0,(data.audioTime-heard)*1000));
          }
        }
      };
      level=ctx.createGain();
      clockStart=started=ctx.currentTime;
      fadeStarts=Math.max(started,voiceReadyAt);
      fadeEnds=fadeStarts+fade;
      level.gain.setValueAtTime(0,started);
      level.gain.setValueAtTime(0,fadeStarts);
      level.gain.linearRampToValueAtTime(1,fadeEnds);
      node.connect(level).connect(filePlayer.input());
    },
    get scoreArrangement(){return node?scoreArrangement:settings.arrangement;},
    get scoreSeed(){return settings.cosmic?.seed??(node?scoreSeed:settings.seed);},
    get melodyBeat(){return holidayCommitted?Math.max(0,elapsed()/beat-holidayStartBeat):null;},
    placeSources(gains){spatial=gains;if(node && gains)node.port.postMessage({spatial:gains});},
    get scorePending(){return Boolean(pendingCommit);},
    cancelScoreAction(){clearTimeout(commitTimer);pendingCommit=undefined;},
    queueScore(sound,onCommitted){
      if(sound.bpm!==undefined && sound.bpm!==settings.bpm)setTempo(sound.bpm);
      if(sound.bpm!==undefined)holidayAutoTempo=false;
      clearTimeout(commitTimer);
      if(sound.holiday && !holidayCommitted)holidayStartBeat=nextBeat();
      Object.assign(settings,sound);revision++;
      if(settings.cosmic){
        scoreArrangement=settings.arrangement;scoreSeed=settings.cosmic.seed;
        onCommitted?.();return;
      }
      pendingCommit=onCommitted;
      if(!node){phraseStart=Math.floor(elapsed()/barDuration);finishCommit();return;}
      node.port.postMessage({score:sound,revision});
    },
    update(key,value,transition=false){
      if(key==='cosmic'){
        const elapsedBefore=elapsed();
        offset=!transition && settings.cosmic && settings.cosmic.mode!==value.mode?0:elapsedBefore%value.seconds;
        if(node)clockStart=filePlayer.context().currentTime;
        settings.cosmic=value;
        node?.port.postMessage({settings:{cosmic:value},transition});return;
      }
      if(key==='bpm'){setTempo(value);holidayAutoTempo=false;return;}
      if(key==='holiday'){
        if(value && !settings.holiday && settings.bpm===undefined){setTempo(64);holidayAutoTempo=true;}
        if(!value && settings.holiday && holidayAutoTempo){setTempo(56);delete settings.bpm;holidayAutoTempo=false;}
        if(value && !holidayCommitted)holidayStartBeat=nextBeat();
      }
      settings[key]=value;node?.port.postMessage({settings:{[key]:value}});
    },
    configureOutput(enabled){
      const ctx=filePlayer.context();
      if(enabled && ctx.destination.maxChannelCount<4)return false;
      ctx.destination.channelCount=enabled?4:Math.min(2,ctx.destination.maxChannelCount);
      quad=enabled;
      node?.port.postMessage({quad});
      return true;
    },
    async identifyChannels(){
      await filePlayer.unlock();
      const ctx=filePlayer.context(),count=quad?4:2;
      const merge=ctx.createChannelMerger(count);
      merge.connect(filePlayer.input());
      for(let channel=0;channel<count;channel++){
        const start=ctx.currentTime+.08+channel*.65;
        const tone=ctx.createOscillator(),level=ctx.createGain();
        tone.frequency.value=360+channel*100;
        level.gain.setValueAtTime(0,start);
        level.gain.linearRampToValueAtTime(.09,start+.025);
        level.gain.exponentialRampToValueAtTime(.00001,start+.38);
        tone.connect(level).connect(merge,0,channel);
        tone.start(start);tone.stop(start+.4);
        if(channel===count-1)tone.onended=()=>merge.disconnect();
      }
    },
    next(){if(node)node.port.postMessage({next:true});},
    pause,analyse:filePlayer.readInput
  };
}
