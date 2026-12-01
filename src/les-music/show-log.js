// Each marker belongs to its audio source. Live inputs have no seekable buffer.
export function setupShowLog(read,replay,clock){
  const el=id=>document.getElementById(id);
  const bar=el('show-summary'),toggle=el('summary-toggle'),list=el('log-events');
  const message=el('log-message'),form=el('log-seek'),time=el('log-time');
  let previous=null,busy=false;
  const settingsLabels={snow:'Snow',melody:'Melody',neighbours:'Neighbour response',contourMix:'Contours',light:'Light response',motion:'Camera response',cadence:'Pattern interval',shuffle:'Cycle patterns',
    solo:'Independent strips',mapping:'Frequencies',palette:'Palette',color:'Colour',trackInterval:'Arrangement interval',smoothness:'Camera smoothing',travelRate:'Travel speed',skyRoll:'Camera roll',volume:'Volume'};
  function settingValue(key,value){
    if(typeof value==='boolean')return value?'on':'off';
    if(key==='trackInterval')return value?value+' s':'manual';
    if(key==='travelRate')return (value/100).toLocaleString('ru')+'×';
    if(key==='cadence')return value+' s';
    if(['volume','motion','light','contourMix','smoothness'].includes(key))return value+'%';
    return el(key)?.selectedOptions?.[0]?.textContent??String(value);
  }
  try{toggle.checked=localStorage.getItem('les-music-summary')==='on';}catch{}
  bar.hidden=!toggle.checked;
  toggle.onchange=()=>{
    bar.hidden=!toggle.checked;
    try{localStorage.setItem('les-music-summary',toggle.checked?'on':'off');}catch{}
  };
  function write(id,text){
    if(el(id).textContent!==text)el(id).textContent=text;
  }
  async function play(marker){
    if(busy || !marker.source)return;
    busy=true;message.textContent='';
    try{await replay(marker);update('Jump to time');}
    catch(error){message.textContent=error.message;}
    finally{busy=false;}
  }
  function record(s,label){
    const li=document.createElement('li'),button=document.createElement('button');
    const stamp=document.createElement('time'),title=document.createElement('span'),detail=document.createElement('small');
    stamp.textContent=clock(s.position);title.textContent=label;
    detail.textContent=[s.track,s.sceneName,s.effectName,s.cameraName,s.resolution,s.fps===null?'':s.fps+' FPS'].filter(Boolean).join(' · ');
    button.disabled=!s.source;button.onclick=()=>play(s);
    button.append(stamp,title,detail);li.append(button);list.prepend(li);
    if(list.childElementCount>250)list.lastElementChild.remove();
  }
  function update(reason){
    const s=read();
    if(!s)return;
    write('summary-track',s.track);
    write('summary-resolution',s.resolution);
    write('summary-time',clock(s.position)+' / '+(s.live?'Live':clock(s.duration)));
    write('summary-effect',s.effectName);
    time.disabled=form.querySelector('button').disabled=s.live;
    if(!s.live && !s.source)return;
    const labels=[];
    if(reason)labels.push(reason);
    if(!previous || s.source!==previous.source || s.track!==previous.track)labels.push('Audio source');
    if(!previous || s.playing!==previous.playing)labels.push(s.playing?'Playing':'Paused');
    if(previous && previous.resolution!==s.resolution)labels.push('Resolution '+s.resolution);
    if(previous && s.scene!==previous.scene)labels.push('Clearing changed');
    if(previous && s.effect!==previous.effect)labels.push('Pattern changed');
    if(previous && s.cameraName!==previous.cameraName)labels.push('Camera angle changed');
    if(previous)for(const [key,name] of Object.entries(settingsLabels)){
      if(previous.settings[key]!==s.settings[key])labels.push(name+' '+settingValue(key,s.settings[key]));
    }
    if(labels.length && !busy)record(s,labels.join(' · '));
    else if(reason)record(s,reason);
    previous=s;
  }
  form.onsubmit=event=>{
    event.preventDefault();
    const s=read(),match=/^(?:(\d+):([0-5]\d)|(\d+))$/.exec(time.value.trim());
    if(!s || !match || s.live)return void(message.textContent='Enter seconds or a time in m:ss.');
    const position=match[3]===undefined?Number(match[1])*60+Number(match[2]):Number(match[3]);
    if(position>=s.duration)return void(message.textContent='Enter a time before the end of the track at '+clock(s.duration));
    play({...s,position,rotation:position,effect:null,cameraFrame:null});
  };
  return update;
}
