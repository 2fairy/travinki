import {createMicLevel} from './mic-level.js';
import {quiet,readSpectrum} from './spectrum.js';

// Eight-bar variations share the same cadence and downbeat so they join cleanly.
export async function composeDemo() {
  const beat = .75, duration = 32 * beat;
  const ctx = new OfflineAudioContext(2, 44100 * duration, 44100);
  const frequency = midi => 440 * 2 ** ((midi - 69) / 12);
  function note(midi, start, length, level, type, pan, attack) {
    const voice = ctx.createOscillator(), envelope = ctx.createGain();
    const stereo = ctx.createStereoPanner();
    voice.type = type;
    voice.frequency.value = frequency(midi);
    stereo.pan.value = pan;
    const end = Math.min(duration, start + length);
    if (end <= start + attack) return;
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(level, start + attack);
    envelope.gain.exponentialRampToValueAtTime(.0001, end);
    voice.connect(envelope).connect(stereo).connect(ctx.destination);
    voice.start(start);
    voice.stop(end);
  }
  const roots = [38, 34, 41, 36, 38, 34, 36, 38];
  const phrases = [[69,72,74,77],[74,72,69,65],[69,72,76,72],[67,64,67,72],
    [69,77,81,77],[74,77,72,69],[67,72,76,79],[77,74,69,62]];
  const variation=Math.floor(Math.random()*6);
  const pickup=[0,.5,1.75,3.25], dotted=[0,.75,1.75,3];
  roots.forEach((root, bar) => {
    const start = bar * 4 * beat;
    for (const offset of [0, 1.5, 2.75]) {
      note(root, start + offset * beat, .82, offset === 0 ? .32 : .19, 'sine', 0, .016);
    }
    const third = [0,4,7].includes(bar) ? 3 : 4;
    [0,third,7].forEach((step,i) => note(root+12+step,start,2.97,.052,'triangle',(i-1)*.5,.45));
    const phrase=[...phrases[bar]];
    if ((variation+bar)%3===0) [phrase[1],phrase[2]]=[phrase[2],phrase[1]];
    if (Math.random()>.51 && bar!==7) phrase[2]+=12;
    const rhythm=(bar+variation)%3===1?pickup:dotted;
    phrase.forEach((pitch, i) => {
      const onset = start + rhythm[i]*beat;
      note(pitch, onset, .9, .17, 'sine', -.2, .012);
      note(pitch+12, onset, .25, .04, 'sine', -.18, .008);
      note(pitch, onset + .33, .68, .047, 'sine', .56, .02);
    });
  });
  return ctx.startRendering();
}

function sessionType(type){
  try { if(navigator.audioSession)navigator.audioSession.type=type; } catch {}
}

export function createPlayer(onStateChange,initialContext) {
  let ctx, analyser, analyseTrack, gain, buffer, generate, current, queued;
  const fading=new Set();
  let offset=0,volume=.7,generation=0,phrase=1;
  function context() {
    if (!ctx) {
      ctx=initialContext??new AudioContext();
      if(onStateChange)ctx.addEventListener("statechange",onStateChange);
      analyser=ctx.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.22;
      analyseTrack=readSpectrum(analyser,ctx.sampleRate);
      gain=ctx.createGain();gain.gain.value=volume;
      analyser.connect(gain).connect(ctx.destination);
    }
    return ctx;
  }
  function audible() {return queued && ctx.currentTime>=queued.start?queued:current;}
  function position() {
    const item=audible();
    return item?(item.offset+Math.max(0,ctx.currentTime-item.start))%item.buffer.duration:offset;
  }
  function stop(item) {
    if (!item) return;
    item.node.onended=null;item.node.stop();item.node.disconnect();item.level.disconnect();
  }
  function pause() {
    generation++;
    fading.forEach(stop);fading.clear();
    if (!current) return;
    offset=position();buffer=audible().buffer;phrase=audible().phrase;
    stop(current);stop(queued);current=null;queued=null;
  }
  function schedule(data,start,at=0,number=phrase) {
    const node=ctx.createBufferSource();
    const level=ctx.createGain();
    node.buffer=data;node.loop=true;node.connect(level).connect(analyser);node.start(start,at);
    return {node,level,buffer:data,start,offset:at,phrase:number};
  }
  async function scheduleVariation(token) {
    if (!generate) return;
    const data=await generate();
    if (token!==generation || !current) return;
    let end=current.start+current.buffer.duration-current.offset;
    while(end<ctx.currentTime+.025)end+=current.buffer.duration;
    queued=schedule(data,end,0,current.phrase+1);
    const ending=current.node;
    ending.onended=()=>{
      if (token!==generation)return;
      ending.disconnect();current.level.disconnect();current=queued;queued=null;
      scheduleVariation(token).catch(()=>{});
    };
    ending.stop(end);
  }
  async function unlock(){
    sessionType('playback');
    const audio=context();
    let timeout;
    try {
      await Promise.race([audio.resume(),new Promise((_,reject)=>{
        timeout=setTimeout(()=>reject(Error('audio-resume-timeout')),4500);
      })]);
    } finally { clearTimeout(timeout); }
  }
  return {
    context, position, pause, unlock,
    input(){context();return analyser;},
    readInput(){return analyseTrack?analyseTrack():quiet();},
    seek(seconds){
      pause();
      offset=Math.max(0,Math.min(seconds,(buffer?.duration??0)-.001));
    },
    get playing(){return Boolean(current) && ctx.state==='running';},
    get buffer(){return audible()?.buffer ?? buffer;},
    get phrase(){return audible()?.phrase ?? phrase;},
    setBuffer(next,generator){
      if(!current || ctx.state!=='running'){
        pause();buffer=next;generate=generator;offset=0;phrase=1;return;
      }
      const token=++generation,old=audible(),now=ctx.currentTime,end=now+1.4;
      stop(old===current?queued:current);queued=null;
      old.node.onended=()=>{old.node.disconnect();old.level.disconnect();fading.delete(old);};
      const oldGain=old.level.gain;
      if(oldGain.cancelAndHoldAtTime)oldGain.cancelAndHoldAtTime(now);
      else{const value=oldGain.value;oldGain.cancelScheduledValues(now);oldGain.setValueAtTime(value,now);}
      oldGain.linearRampToValueAtTime(0,end);
      fading.add(old);old.node.stop(end);
      buffer=next;generate=generator;offset=0;phrase=1;
      current=schedule(next,now);
      current.level.gain.setValueAtTime(0,now);
      current.level.gain.linearRampToValueAtTime(1,end);
      scheduleVariation(token).catch(()=>{});
    },
    setVolume(value){volume=value;if(gain)gain.gain.setTargetAtTime(value,ctx.currentTime,.008);},
    async play() {
      if (!buffer)return;
      const audio=context(),token=generation;
      await unlock();
      if (token!==generation || current)return;
      if(audio.state!=='running')throw Error('audio-interrupted');
      current=schedule(buffer,ctx.currentTime,offset);
      scheduleVariation(token).catch(()=>{});
    },
    analyse(){return current?analyseTrack():quiet();},
  };
}

// The capture graph has no connection to an audio output.
export function createMic(context,onEnded,onStatus=()=>{}) {
  let stream,node,analyser,read,audioTrack,ctx,revision=0;
  let status='',lastSound=-Infinity,lastInput=-Infinity,preferredDevice='';
  let micZeroSince=null,isMicrophone=false;
  function report(value){
    if(status!==value){status=value;onStatus(value);}
  }
  function transport(){
    if(audioTrack?.muted)return 'muted';
    if(ctx?.state!=='running')return 'suspended';
    if(ctx.currentTime-lastSound<.8)return 'signal';
    if(micZeroSince!==null && ctx.currentTime-micZeroSince>=3)return 'zero-input';
    return ctx.currentTime-lastInput<.8?'below-threshold':'silent';
  }
  function refresh(){report(transport());}
  function stop(){
    revision++;
    ctx?.removeEventListener('statechange',refresh);
    for(const track of stream?.getTracks()??[]){
      track.onended=track.onmute=track.onunmute=null;
      track.stop();
    }
    node?.disconnect();analyser?.disconnect();
    stream=node=analyser=read=audioTrack=ctx=null;
    micZeroSince=null;lastSound=lastInput=-Infinity;status='';
  }
  return {
    stop,get active(){return Boolean(read);},
    analyse(){
      if(!read)return quiet();
      if(audioTrack.muted || ctx.state!=='running'){micZeroSince=null;lastSound=lastInput=-Infinity;refresh();return quiet();}
      const frame=read();
      if(isMicrophone && frame.rawRms===0)micZeroSince??=ctx.currentTime;
      else micZeroSince=null;
      if(frame.rawRms>0)lastInput=ctx.currentTime;
      if(frame.character.family!=='quiet')lastSound=ctx.currentTime;
      refresh();
      return frame;
    },
    get deviceId(){return audioTrack?.getSettings?.().deviceId??'';},
    async start(kind='mic',deviceId=''){
      stop();
      const token=revision,devices=navigator.mediaDevices,tab=kind==='tab-audio';
      const fallback=devices?.getUserMedia?' Try using a microphone.':'';
      if(tab && !devices?.getDisplayMedia)throw Error('This browser cannot share tab audio.'+fallback);
      if(!tab && !devices?.getUserMedia)throw Error('This browser does not support microphone input.');
      const audio=context();
      sessionType('auto');
      // Request capture in the click handler, before any asynchronous boundary.
      const controller=tab && typeof CaptureController==='function'?new CaptureController():undefined;
      controller?.setFocusBehavior?.('no-focus-change');
      if(!tab && !deviceId)deviceId=preferredDevice;
      const capture=tab
        ? devices.getDisplayMedia({controller,video:{displaySurface:'browser',width:{ideal:320},height:{ideal:180},frameRate:{ideal:5}},audio:{suppressLocalAudioPlayback:false,echoCancellation:false,noiseSuppression:false,autoGainControl:false},selfBrowserSurface:'exclude'})
        : devices.getUserMedia({audio:{...(deviceId?{deviceId:{exact:deviceId}}:{}),echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
      void audio.resume().catch(()=>{});
      let input;
      try {input=await capture;}
      catch(error){
        if(token===revision && !tab && deviceId && ['OverconstrainedError','NotFoundError'].includes(error.name)){
          preferredDevice='';
          throw Error('Microphone unavailable. Tap again to use the default input.');
        }
        throw error;
      }
      if(token!==revision){input.getTracks().forEach(track=>track.stop());return false;}
      stream=input;ctx=audio;
      try {
        audioTrack=input.getAudioTracks().find(track=>track.readyState==='live');
        if(!audioTrack)throw Error(tab?'No audio track. Select a tab and enable audio sharing.'+fallback:'No microphone audio track.');
        for(const track of input.getTracks())track.onended=()=>{if(token===revision){stop();onEnded();}};
        audioTrack.onmute=audioTrack.onunmute=()=>{micZeroSince=null;lastSound=lastInput=-Infinity;refresh();};
        ctx.addEventListener('statechange',refresh);
        const {createMicCharacter}=await import('./mic-character.js');
        if(token!==revision)return false;
        node=ctx.createMediaStreamSource(new MediaStream([audioTrack]));
        analyser=ctx.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.22;
        node.connect(analyser);
        const character=createMicCharacter(analyser.fftSize,ctx.sampleRate);
        const roomLevel=tab?null:createMicLevel(ctx.sampleRate,analyser.fftSize);
        read=readSpectrum(analyser,ctx.sampleRate,(samples,rms)=>character(samples,rms,ctx.currentTime),
          roomLevel?(rms,bins)=>roomLevel(rms,bins,ctx.currentTime):undefined);
        isMicrophone=!tab;
        if(!tab)preferredDevice=deviceId;
        refresh();
        return true;
      } catch(error){if(token===revision)stop();throw error;}
    },
  };
}

export function encodeWav(buffer, volume) {
  const channels = buffer.numberOfChannels, block = 2 * channels, bytes = buffer.length * block;
  if (bytes > 0xffffffff - 36) throw Error('The file exceeds the WAV size limit.');
  const header = new ArrayBuffer(44), view = new DataView(header);
  function label(pos, word) {
    for (let i=0; i<word.length; i++) view.setUint8(pos+i,word.charCodeAt(i));
  }
  label(0,'RIFF'); view.setUint32(4, bytes+36, true); label(8,'WAVE'); label(12,'fmt ');
  view.setUint32(16,16,true); view.setUint16(20,1,true); view.setUint16(22,channels,true);
  view.setUint32(24,buffer.sampleRate,true); view.setUint32(28,buffer.sampleRate*block,true);
  view.setUint16(32,block,true); view.setUint16(34,16,true); label(36,'data'); view.setUint32(40,bytes,true);
  const parts = [header], data = Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  for (let start=0; start<buffer.length; start+=65536) {
    const length=Math.min(65536,buffer.length-start), chunk=new DataView(new ArrayBuffer(length*block));
    for (let i=0; i<length; i++) for (let ch=0; ch<channels; ch++) {
      const sample=Math.max(-1,Math.min(1,data[ch][start+i]*volume));
      chunk.setInt16((i*channels+ch)*2,Math.round(sample*(sample<0?32768:32767)),true);
    }
    parts.push(chunk.buffer);
  }
  return new Blob(parts,{type:'audio/wav'});
}

export function waveform(buffer, count=180) {
  const channels = Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  return Array.from({length:count},(_,i)=>{
    const start=Math.floor(i*buffer.length/count), end=Math.floor((i+1)*buffer.length/count);
    const stride=Math.max(1,Math.floor((end-start)/256));
    let peak=0;
    for (let j=start;j<end;j+=stride) for (const channel of channels) peak=Math.max(peak,Math.abs(channel[j]));
    return peak;
  });
}
