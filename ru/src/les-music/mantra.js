import {quiet,readSpectrum} from './spectrum.js?v=native-waves';
import {arrangements} from './industrial-score.js';
import {createMantraLoop,mantraSteps,sectionDurations,minTempo,maxTempo,defaultTempo} from './mantra-loop.js';
import {createMantraSection,restoreMantraComposition,mantraStorageKey,maxSections,maxRepeats} from './mantra-composition.js';
import {bindMantraGestures} from './mantra-gestures.js';
import {createMantraOutput} from './mantra-audio-output.js';
import {createMantraVoices,mantraPadInfo,shuffleMantraKit} from './mantra-voices.js';

const keyRows=['123456789','QWERTYUIO','ASDFGHJKL','ZXCVBNM,.'];
const keyCodes=keyRows.map(row=>Array.from(row,char=>
  /\d/.test(char)?'Digit'+char:char===','?'Comma':char==='.'?'Period':'Key'+char));
const idleDelay=2600;
const keyFor=pad=>pad.dataset.row+':'+pad.dataset.col;

export function createMantra({onEnter,onExit,getSettings,getVolume=()=>.7}={}){
  const css=document.createElement('link');
  css.rel='stylesheet';css.href=new URL('./mantra.css',import.meta.url).href;
  document.head.append(css);
  const enter=document.getElementById('mantra-open');
  const panel=document.createElement('dialog');
  panel.className='mantra-panel';panel.setAttribute('aria-label','Игра касаниями');
  panel.innerHTML=`
    <header class="mantra-head"></header>
    <div class="mantra-field"><div class="mantra-grid" role="group" aria-label="Инструменты оркестра" aria-describedby="mantra-keys"></div><span class="mantra-guide" role="status"></span></div>
    <span class="mantra-rec-status" role="status"></span>
    <footer class="mantra-controls" aria-label="Лупер">
      <div class="mantra-timeline" aria-hidden="true"><i></i></div>
      <div class="mantra-actions">
        <div class="mantra-tempo-group">
          <button type="button" class="mantra-tempo" aria-expanded="false" aria-controls="mantra-speeds"><span></span><small>BPM</small><svg aria-hidden="true"><use href="#i-chevron"/></svg></button>
          <div id="mantra-speeds" class="mantra-speeds" role="group" aria-label="Настройка темпа" hidden>
            <label for="mantra-tempo-range">Темп</label>
            <label class="mantra-exact"><input type="number" id="mantra-tempo-exact" min="${minTempo}" max="${maxTempo}" step="1" inputmode="numeric" aria-label="Точный темп, BPM"><small>BPM</small></label>
            <input type="range" id="mantra-tempo-range" min="${minTempo}" max="${maxTempo}" step="1">
            <div class="mantra-presets" role="group" aria-label="Быстрый выбор темпа">
              <button type="button" value="70" aria-label="70 BPM">70</button>
              <button type="button" value="100" aria-label="100 BPM">100</button>
              <button type="button" value="140" aria-label="140 BPM">140</button>
            </div>
          </div>
        </div>
        <div class="mantra-sections-group">
          <button type="button" class="mantra-sections-toggle" aria-expanded="false" aria-controls="mantra-sections" data-hint="Секции и звук"><svg aria-hidden="true"><use href="#i-base"/></svg><small></small></button>
          <div id="mantra-sections" class="mantra-sections" role="group" aria-label="Секции композиции" hidden>
            <div class="mantra-section-actions">
              <select id="mantra-section-select" aria-label="Активная секция"></select>
              <button type="button" class="icon" id="mantra-section-add" aria-label="Добавить секцию" data-hint="Добавить секцию"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>
              <button type="button" class="icon" id="mantra-section-up" aria-label="Поднять секцию в порядке" data-hint="Поднять секцию"><svg aria-hidden="true"><use href="#i-chevron"/></svg></button>
              <button type="button" class="icon" id="mantra-section-down" aria-label="Опустить секцию в порядке" data-hint="Опустить секцию"><svg aria-hidden="true"><use href="#i-chevron"/></svg></button>
              <button type="button" class="icon" id="mantra-section-play" aria-label="Проигрывать секции по порядку" aria-pressed="false" data-hint="Проиграть по порядку"><svg aria-hidden="true"><use href="#i-play"/></svg></button>
            </div>
            <label class="mantra-section-setting" for="mantra-duration">Длина отрезка<select id="mantra-duration"><option value="0">По темпу</option>${sectionDurations.map(seconds=>`<option value="${seconds}">${seconds} с</option>`).join('')}</select></label>
            <label class="mantra-section-setting" for="mantra-repeats">Повторов секции<input type="number" id="mantra-repeats" min="1" max="${maxRepeats}" step="1" inputmode="numeric"></label>
            <label class="mantra-section-setting" for="mantra-arrangement">Оркестровка<select id="mantra-arrangement"></select></label>
            <label class="mantra-section-setting mantra-echo" for="mantra-echo">Уровень эха<output for="mantra-echo" aria-hidden="true"></output><input type="range" id="mantra-echo" min="0" max="100" step="1"></label>
          </div>
        </div>
        <div class="mantra-loop-actions">
          <button type="button" class="mantra-record icon" aria-pressed="false" aria-label="Запись поверх лупа" data-hint="Запись поверх лупа"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/><rect x="7" y="7" width="10" height="10" rx="1" fill="currentColor" stroke="none"/></svg></button>
          <button type="button" class="mantra-undo icon" disabled aria-label="Отменить последний записанный удар" data-hint="Отменить удар"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5-5 5 5 5M4 10h10a6 6 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>
        </div>
        <button type="button" class="mantra-shuffle icon" aria-label="Смешать инструменты оркестров" data-hint="Смешать инструменты"><svg aria-hidden="true"><use href="#i-shuffle"/></svg></button>
        <button type="button" class="mantra-exit icon" aria-label="Выйти из игры касаниями" data-hint="Выйти"><svg aria-hidden="true"><use href="#i-close"/></svg></button>
      </div>
    </footer>
    <span id="mantra-keys" class="sr">Enter играет ноту. Пробел закрепляет её или снимает повтор.</span>`;
  document.body.append(panel);
  const grid=panel.querySelector('.mantra-grid'),guide=panel.querySelector('.mantra-guide');
  const narrow=matchMedia('(max-width: 600px) and (orientation: portrait)');
  const contactLayer=document.createElement('div');
  contactLayer.className='mantra-contacts';contactLayer.setAttribute('aria-hidden','true');panel.querySelector('.mantra-field').append(contactLayer);
  const marks=Array.from({length:3},()=>contactLayer.appendChild(document.createElement('i')));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let nextMark=0;
  function pulse(at,voice,delay){
    const mark=marks[nextMark++%marks.length];
    for(const animation of mark.getAnimations())animation.cancel();
    mark.dataset.voice=voice;
    mark.style.left=at.x*100+'%';mark.style.top=at.y*100+'%';
    mark.animate([{opacity:.43,scale:reduced.matches?'1':'.84'},{opacity:0,scale:'1'}],
      {duration:reduced.matches?160:390,delay,easing:'ease-out'});
  }
  let ctx,output,play,loop,composition,visibleSection,read=quiet,guideTimer,active=false,session=0;
  const timeline=panel.querySelector('.mantra-timeline'),cursor=timeline.firstElementChild;
  const tempoButton=panel.querySelector('.mantra-tempo'),speeds=panel.querySelector('.mantra-speeds');
  const tempoRange=panel.querySelector('#mantra-tempo-range'),tempoExact=panel.querySelector('#mantra-tempo-exact');
  const presets=speeds.querySelectorAll('button');
  const sectionsPanel=panel.querySelector('#mantra-sections'),sectionsButton=panel.querySelector('.mantra-sections-toggle');
  const sectionSelect=panel.querySelector('#mantra-section-select'),addSection=panel.querySelector('#mantra-section-add');
  const sectionUp=panel.querySelector('#mantra-section-up'),sectionDown=panel.querySelector('#mantra-section-down');
  const sequenceButton=panel.querySelector('#mantra-section-play'),repeats=panel.querySelector('#mantra-repeats');
  const arrangement=panel.querySelector('#mantra-arrangement'),echo=panel.querySelector('#mantra-echo');
  const duration=panel.querySelector('#mantra-duration');
  const echoValue=sectionsPanel.querySelector('output');
  for(const [index,{name}] of arrangements.entries())arrangement.add(new Option(name,index));
  const recordButton=panel.querySelector('.mantra-record'),undoButton=panel.querySelector('.mantra-undo');
  const recordingStatus=panel.querySelector('.mantra-rec-status'),exitButton=panel.querySelector('.mantra-exit');
  const shuffleButton=panel.querySelector('.mantra-shuffle'),pads=new Map();
  let tempo=defaultTempo,recording=false,rhythmFrame=0,idleTimer;
  const chromeFocus='.mantra-head :focus-visible,.mantra-controls :focus-visible,.mantra-controls button:active';
  function revealControls(){
    if(!active || !panel.open)return;
    panel.classList.remove('mantra-idle');
    clearTimeout(idleTimer);
    idleTimer=setTimeout(()=>{
      if(speeds.hidden && sectionsPanel.hidden && !panel.querySelector(chromeFocus))panel.classList.add('mantra-idle');
    },idleDelay);
  }
  for(const event of ['pointerdown','pointerup','pointercancel','keydown','focusin']){
    panel.addEventListener(event,revealControls,{capture:event==='keydown'});
  }
  panel.addEventListener('focusout',()=>{
    if(!panel.classList.contains('mantra-idle'))revealControls();
  });
  panel.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse' || event.movementX || event.movementY)revealControls();
  },{passive:true});
  function chooseSpeed(open){
    speeds.hidden=!open;tempoButton.setAttribute('aria-expanded',String(open));
    if(open)chooseSections(false);
    revealControls();
  }
  function chooseSections(open){
    sectionsPanel.hidden=!open;sectionsButton.setAttribute('aria-expanded',String(open));
    if(open)chooseSpeed(false);
    revealControls();
  }
  tempoButton.onclick=()=>chooseSpeed(speeds.hidden);
  sectionsButton.onclick=()=>chooseSections(sectionsPanel.hidden);
  function setTempo(value){
    const next=Number.isFinite(value)?Math.min(maxTempo,Math.max(minTempo,Math.round(value))):tempo;
    if(next!==tempo)loop?.setTempo(next);
    tempo=next;
    tempoRange.value=tempoExact.value=String(tempo);
    tempoRange.setAttribute('aria-valuetext',tempo+' BPM');
    tempoButton.firstElementChild.textContent=tempo;
    tempoButton.setAttribute('aria-label','Выбрать темп, '+tempo+' BPM');
    for(const button of presets)button.setAttribute('aria-pressed',String(Number(button.value)===tempo));
  }
  setTempo(tempo);
  tempoRange.oninput=()=>setTempo(tempoRange.valueAsNumber);
  tempoRange.onchange=saveComposition;
  function commitTempo(){setTempo(tempoExact.valueAsNumber);saveComposition();}
  tempoExact.onchange=commitTempo;
  for(const button of presets)button.onclick=()=>{
    setTempo(Number(button.value));saveComposition();chooseSpeed(false);tempoButton.focus({preventScroll:true});
  };
  function showGuide(message,duration=2200){
    clearTimeout(guideTimer);guide.hidden=false;guide.textContent=message;
    guideTimer=setTimeout(()=>{guide.hidden=true;},duration);
  }
  function saveComposition(){
    if(!composition)return;
    composition.tempo=tempo;
    try{localStorage.setItem(mantraStorageKey,JSON.stringify(composition));}
    catch{showGuide('Браузер не сохранил композицию',5200);}
  }
  function audibleTime(){return ctx.getOutputTimestamp?.().contextTime || ctx.currentTime;}
  function selectSection(section){
    clearField();loop.select(section);composition.selected=section.id;
    renderSection(section);syncRhythm();saveComposition();
  }
  function renderOrder(){
    sectionSelect.replaceChildren(...composition.sections.map(item=>new Option('Секция '+item.id,item.id)));
  }
  function renderSection(section){
    visibleSection=section;
    const {sections}=composition,index=sections.indexOf(section),sequencing=loop.sequencing;
    const position=(index+1)+'/'+sections.length;
    sectionsButton.querySelector('small').textContent=position;
    sectionsButton.setAttribute('aria-label','Секции и звук, '+position);
    sectionsButton.dataset.sequencing=String(sequencing);
    sectionSelect.value=section.id;
    addSection.disabled=sequencing || sections.length>=maxSections;
    sectionUp.disabled=sequencing || index===0;
    sectionDown.disabled=sequencing || index===sections.length-1;
    sequenceButton.disabled=sections.length<2;
    sequenceButton.setAttribute('aria-pressed',String(sequencing));
    sequenceButton.dataset.hint=sequencing?'Остановить цепочку':'Проиграть по порядку';
    sequenceButton.querySelector('use').setAttribute('href',sequencing?'#i-pause':'#i-play');
    for(const editor of [duration,repeats,arrangement,echo,shuffleButton])editor.disabled=sequencing;
    duration.value=section.durationSeconds;
    const fixedLength=section.durationSeconds>0;
    tempoButton.firstElementChild.textContent=fixedLength?section.durationSeconds:tempo;
    tempoButton.querySelector('small').textContent=fixedLength?'с':'BPM';
    tempoButton.setAttribute('aria-label',fixedLength?'Длина секции, '+section.durationSeconds+' с':'Выбрать темп, '+tempo+' BPM');
    tempoButton.onclick=()=>fixedLength?chooseSections(sectionsPanel.hidden):chooseSpeed(speeds.hidden);
    repeats.value=section.repeats;arrangement.value=section.sound.arrangement;echo.value=section.sound.space;
    renderEcho();
    for(const pad of pads.values())setVoice(pad);
    renderPattern();
  }
  function renderEcho(){
    echoValue.value=echo.value+'%';echo.setAttribute('aria-valuetext',echoValue.value);
  }
  function editRepeats(){
    const value=repeats.valueAsNumber;
    if(Number.isFinite(value))visibleSection.repeats=Math.max(1,Math.min(maxRepeats,Math.round(value)));
    repeats.value=visibleSection.repeats;saveComposition();
  }
  repeats.onchange=editRepeats;
  duration.onchange=()=>{
    visibleSection.durationSeconds=Number(duration.value);
    selectSection(visibleSection);
  };
  echo.oninput=()=>{visibleSection.sound.space=echo.valueAsNumber;renderEcho();};
  echo.onchange=saveComposition;
  arrangement.onchange=()=>{
    const sound=visibleSection.sound;
    sound.arrangement=Number(arrangement.value);sound.depth=arrangements[sound.arrangement].depth;
    delete sound.mantraKit;
    renderSection(visibleSection);saveComposition();
  };
  sectionSelect.onchange=()=>selectSection(composition.sections.find(section=>String(section.id)===sectionSelect.value));
  addSection.onclick=()=>{
    const {sections}=composition;
    const section=createMantraSection(Math.max(...sections.map(item=>item.id))+1,visibleSection.sound);
    sections.push(section);renderOrder();selectSection(section);
  };
  function moveSection(direction){
    const {sections}=composition,index=sections.indexOf(visibleSection);
    sections.splice(index,1);sections.splice(index+direction,0,visibleSection);
    renderOrder();renderSection(visibleSection);saveComposition();
    if((direction<0?sectionUp:sectionDown).disabled)sectionSelect.focus({preventScroll:true});
  }
  sectionUp.onclick=()=>moveSection(-1);
  sectionDown.onclick=()=>moveSection(1);
  sequenceButton.onclick=()=>{
    if(loop.sequencing){selectSection(loop.at(audibleTime()));return;}
    setRecording(false);clearField();
    loop.startSequence(composition.sections);renderSection(visibleSection);syncRhythm();
  };
  function setRecording(on){
    if(on && loop.sequencing)selectSection(loop.at(audibleTime()));
    recording=on;recordButton.setAttribute('aria-pressed',String(on));
    recordButton.dataset.hint=on?'Остановить запись':'Запись поверх лупа';
    recordingStatus.textContent=on?'Запись':'';
    syncRhythm();
  }
  recordButton.onclick=()=>setRecording(!recording);
  undoButton.onclick=()=>{
    const focused=undoButton.matches(':focus-visible');
    if(loop.undo())updatePattern();
    if(focused && undoButton.disabled)recordButton.focus({preventScroll:true});
  };
  function syncRhythm(){
    const running=active && loop && (loop.sequencing || recording || visibleSection.holds.length || visibleSection.takes.length);
    timeline.dataset.running=String(Boolean(running));
    if(!running){cancelAnimationFrame(rhythmFrame);rhythmFrame=0;}
    else if(!rhythmFrame)rhythmFrame=requestAnimationFrame(drawRhythm);
  }
  function renderPattern(){
    const {holds,takes}=visibleSection;
    timeline.replaceChildren(cursor);
    for(const {phase} of [...holds,...takes]){
      const marker=timeline.appendChild(document.createElement('b'));
      marker.style.left=phase/mantraSteps*100+'%';
    }
    for(const [key,pad] of pads)pad.setAttribute('aria-pressed',String(holds.some(note=>note.key===key)));
    undoButton.disabled=loop.sequencing || !takes.length;
  }
  function drawRhythm(){
    const audible=audibleTime(),section=loop.at(audible);
    if(section!==visibleSection)renderSection(section);
    cursor.style.transform='translateX('+loop.phase(audible)*100+'vw)';
    rhythmFrame=requestAnimationFrame(drawRhythm);
  }
  function updatePattern(){
    renderPattern();syncRhythm();saveComposition();
  }
  function toggleRepeat(pad,at){
    if(!loop || loop.sequencing)return;
    loop.toggle(keyFor(pad),at);updatePattern();
  }
  const padPoints=new Map();
  function strike(key,time,manual=true,keyboard=false,point,replaySection){
    if(!active || ctx.state!=='running')return;
    const [row,col]=key.split(':').map(Number),rows=5,cols=Number(grid.dataset.cols)||9;
    const {sound}=replaySection??loop.at(time);
    output.volume.gain.setTargetAtTime(Math.max(0,Math.min(1,getVolume())),ctx.currentTime,.025);
    play({row,col,rows,cols:col<cols?cols:9,time,manual,settings:sound});
    if(recording && !replaySection && loop.record(key,time))updatePattern();
    if(point)padPoints.set(key,{x:point.x,y:point.y});
    const at=point || (!keyboard && padPoints.get(key)) || {x:Math.min(.98,(col+.5)/cols),y:(row+.5)/rows};
    pulse(at,mantraPadInfo(sound,row,col,rows).voice,Math.max(0,(time-ctx.currentTime)*1000));
  }
  const clearField=bindMantraGestures(grid,{
    note(pad,kind,offset=0,point){
      const at=ctx.currentTime;
      strike(keyFor(pad),at+offset,kind!=='chord' && kind!=='pinch',false,point);
      return at;
    },
    hold:(pad,at)=>{if(!recording)toggleRepeat(pad,at);},
  });
  function setVoice(pad){
    const row=Number(pad.dataset.row),col=Number(pad.dataset.col);
    const {label}=mantraPadInfo(visibleSection.sound,row,col,Number(grid.dataset.rows));
    pad.setAttribute('aria-label',label+', нота '+(col+1));
    if(col===0)pad.querySelector('.pad-name').textContent=label;
    return label;
  }
  shuffleButton.onclick=()=>{
    const {sound}=visibleSection;
    sound.mantraKit=shuffleMantraKit(sound.mantraKit);
    const names=new Set([...grid.children].map(setVoice));
    showGuide([...names].join(' · '));saveComposition();
  };
  function rebuild(){
    clearField();padPoints.clear();grid.replaceChildren();
    const cols=narrow.matches?5:9,rows=5;
    Object.assign(grid.dataset,{cols,rows});
    grid.style.gridTemplateColumns='repeat('+cols+',1fr)';
    grid.style.gridTemplateRows='repeat('+rows+',1fr)';
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const id=row+':'+col;
      if(pads.has(id)){grid.append(pads.get(id));continue;}
      const pad=document.createElement('button');pads.set(id,pad);pad.type='button';
      Object.assign(pad.dataset,{col,row});
      pad.setAttribute('aria-pressed','false');
      if(col===0){const text=document.createElement('span');text.className='pad-name';pad.append(text);}
      const bank=row===rows-1?3:Math.min(row,3);
      const key=document.createElement('span');key.className='pad-key';key.setAttribute('aria-hidden','true');
      key.textContent=(rows===5 && row===3?'⇧':'')+keyRows[bank][col];
      pad.append(key);setVoice(pad);grid.append(pad);
    }
    renderPattern();
  }
  panel.onkeydown=e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    if(e.key==='Escape' && !speeds.hidden){
      e.preventDefault();setTempo(tempo);saveComposition();chooseSpeed(false);tempoButton.focus({preventScroll:true});return;
    }
    if(e.key==='Escape' && !sectionsPanel.hidden){
      e.preventDefault();chooseSections(false);sectionsButton.focus({preventScroll:true});return;
    }
    if(e.target===tempoExact && e.key==='Enter'){e.preventDefault();commitTempo();return;}
    if(e.target===repeats && e.key==='Enter'){e.preventDefault();editRepeats();return;}
    if(e.target.matches('input,select'))return;
    const focused=e.target.closest('.mantra-grid button');
    if(e.code==='Space' && focused){
      e.preventDefault();if(!e.repeat){
        strike(keyFor(focused),ctx.currentTime,true,true);
        toggleRepeat(focused,ctx.currentTime);
      }return;
    }
    let row=keyCodes.findIndex(keys=>keys.includes(e.code));if(row===-1)return;
    const col=keyCodes[row].indexOf(e.code),cols=Number(grid.dataset.cols),rows=Number(grid.dataset.rows);
    if(col>=cols)return;
    if(row===3 && rows===5 && !e.shiftKey)row=4;
    e.preventDefault();e.stopPropagation();
    if(!e.repeat)strike(row+':'+col,ctx.currentTime,true,true);
  };
  grid.onclick=e=>{
    const pad=e.target.closest('button');
    if(e.detail===0 && pad)strike(keyFor(pad),ctx.currentTime,true,true);
  };
  function exit(){
    if(!active)return;active=false;session++;
    setRecording(false);setTempo(tempo);chooseSpeed(false);chooseSections(false);loop?.stop();
    pads.clear();padPoints.clear();loop=null;clearTimeout(guideTimer);clearTimeout(idleTimer);clearField();
    for(const mark of marks)for(const animation of mark.getAnimations())animation.cancel();
    const previous=ctx,previousOutput=output;output=null;read=quiet;ctx=null;play=null;
    if(previousOutput)void previousOutput.close().catch(()=>{});
    else if(previous)void previous.close().catch(()=>{});
    panel.close();document.body.classList.remove('mantra-active');
    onExit?.();enter.focus({preventScroll:true});
  }
  enter.onclick=async()=>{
    if(active)return;const ticket=++session;
    try{
      if(!composition){
        let saved;
        try{saved=JSON.parse(localStorage.getItem(mantraStorageKey));}catch{}
        composition=restoreMantraComposition(saved,getSettings?.());
      }
      visibleSection=composition.sections.find(section=>section.id===composition.selected);
      setTempo(composition.tempo);
      ctx=new AudioContext();active=true;const resumed=ctx.resume();
      const analyser=ctx.createAnalyser();analyser.fftSize=2048;
      output=createMantraOutput(ctx,analyser);read=readSpectrum(analyser,ctx.sampleRate);
      play=createMantraVoices(ctx,output.input);
      await Promise.all([resumed,import('../../vendor/zyklus-0.1.4/zyklus.es.js')]);
      if(ticket!==session)return;
      loop=createMantraLoop(ctx,(key,time,section)=>strike(key,time,false,false,null,section),{
        initialSection:visibleSection,initialTempo:tempo
      });
      onEnter?.();document.body.classList.add('mantra-active');panel.showModal();rebuild();
      renderOrder();renderSection(visibleSection);syncRhythm();
      revealControls();exitButton.focus({preventScroll:true});
      const keyboard=matchMedia('(pointer:fine)').matches;
      showGuide(arrangements[visibleSection.sound.arrangement].name+' · '+(keyboard?'Играйте рядами клавиш или мышью':'Щипок меняет ноту, три пальца — аккорд')+' · Удерживайте для повтора',5200);
    }catch{if(ticket===session){exit();document.querySelector('#notice').textContent='Не удалось включить звук касаний';}}
  };
  exitButton.onclick=exit;
  panel.oncancel=e=>{e.preventDefault();exit();};
  narrow.addEventListener('change',()=>{if(active&&loop)rebuild();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)exit();});
  window.addEventListener('pagehide',exit);
  return {get active(){return active;},analyse:()=>read(),exit,
    snapshot(){
      let saved=composition;
      if(!saved){try{saved=JSON.parse(localStorage.getItem(mantraStorageKey));}catch{}}
      return restoreMantraComposition(saved,getSettings?.());
    },
    restore(saved){
      composition=restoreMantraComposition(saved,getSettings?.());
      tempo=composition.tempo;saveComposition();
    }
  };
}
