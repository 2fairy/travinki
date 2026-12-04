import {clearingShrubs} from './clearing-shrubs.js';
import {createSavedLineRouting,createFrequencyScope} from './line-scope.js?v=band-editor';
import {createClearingRotation} from './clearing-rotation.js';
import {encodeSettingsFile,decodeSettingsFile} from './settings-file.js?v=band-editor';
import {scenes as cosmicScenes,parts as cosmicParts,readAmbient,winterBeatSeconds} from './cosmic-score.js';
import {showLightCue,patternFamily} from './show-light.js';
import {chooseProgram} from './show-programs.js';
import {createProgramStage} from './program-stage.js';
import {createWalkResponse} from './walk-response.js';
import {localizeStudio} from './studio-language.js?v=swell-relay-1';
import {createBandScore,destinations} from './band-score.js?v=band-editor';
import {createVision} from './vision.js';
import {installMenuHints} from './menu-tabs.js';
import {mantraStorageKey,restoreMantraComposition} from './mantra-composition.js';
import {readCubeLoop} from './cube-score.js';
import {createPinchLens} from './camera-route.js';
import {createRibbonCoverage,advanceRibbon,planRibbonEdit,programShotAtBeat} from './camera-ribbon.js?v=brush-stroke-rails-1';
import {bindSceneGestures} from './scene-gestures.js';
import {createStripInspector} from './strip-inspector.js';
import {placeForestSpeakers,forestMix} from './forest-speakers.js';
import {createLedPhrases} from './led-orchestra.js?v=band-editor';
import {arrangements,characterAt,characters,soundKeys,barDuration} from './industrial-score.js';
import {createIndustrialPlayer,exportIndustrial} from './grass-resonance.js?v=band-editor';
import {setupShowLog} from './show-log.js?v=holiday';
import {createRenderQuality} from './render-quality.js?v=scene-start';
import {bindFlightInput} from './flight-input.js?v=aim-2';
import {setupChoices} from './settings-choices.js?v=panel-1';
import {flightPace,flightPose,blendPose,passageDistance} from './camera.js?v=steady-flight';
import {prepareForestWorld,dwellSeconds,sceneStarts} from './forest-world.js?v=brush-stroke-1';
import {compositionName} from './clearings.js?v=brush-stroke-1';
import {referenceChoices} from '../les-v2/world-reference.js';
import {createLightOwner} from '../les-v2/light.js';
import {createScene} from '../les-v2/scene.js?v=night-detail-4';
import {holidayInks,applyHolidayInks} from './holiday-light.js';
import {winterPreset,readSeasonSettings} from './winter-preset.js?v=season-camera';
import {createClearingCamera} from './camera-clearing.js';
import {createNeighbourWave} from './neighbour-wave.js';
import {createSnowCover} from './snow-cover.js';
import {configureMusicFibres} from './fibres.js?v=brush-stroke-1';
import {createPlayer,createMic,encodeWav} from './audio.js?v=external-input-2';
import {cameraSpeed} from './score.js?v=hollow-1';
import {loadSettings,saveSettings,presentationPreset} from './storage.js?v=holiday';
import {createSpectrumField,quiet,edges} from './spectrum.js?v=swell-relay-1';
import {createConductor,lightRandom,modes} from './light-modes.js?v=swell-relay-1';
import {woodlandBackdrop} from './woodland.js?v=understory-2';
import {musicOutput} from './td-output.js';

const $=id=>document.getElementById(id);
localizeStudio();
const phoneRender=matchMedia('(pointer: coarse) and (max-width: 950px), (pointer: coarse) and (max-height: 540px)').matches;
const renderQuality=createRenderQuality(window.devicePixelRatio,phoneRender);
const holidayTitle='Новогодняя орбита';
const fibreEmissionGain={value:1};
let woodland,snowCover,seasonalInks,clearingCamera,neighbourWave,receiveLevels;
let returnSettings,applyingPreset=false,clearingBeatOrigin=0,previousClearingTake=-1;

const pinchLens=createPinchLens();
let program=null,stage=null,walkResponse=null,shotAnchor=null,latestNotes=null,walking=false;
let ribbon,melodicLead=0,lastCameraPhrase=0,editCue=null,cueRate=0,cutPending=false;
let editingCamera=false,frameShift=0,inspectingLight=false,inspectionBlend=0,drawerWidth=0,orbitPose=null;
const menuToggle=$('settings-open'),transport=menuToggle.parentElement;
const multiTouch=bindSceneGestures($('forest'),{
  mode:()=>inspectingLight && inspector.selected?'orbit':document.querySelector(':popover-open, dialog[open]')?'panel':'travel',
  zoom:()=>inspector.zoom,setZoom:value=>inspector.setZoom(value),
  flightZoom:()=>pinchLens.zoom,setFlightZoom:(value,x,y)=>pinchLens.set(value,x,y),
  travel:step=>$(step>0?'scene-next':'scene-prev').click()
});
const inspector=createStripInspector({canvas:$('forest'),multiTouch,list:$('led-groups'),detail:$('led-detail'),onEdit:group=>{
  const config=state.stripSettings[state.scene]?.[group.strips[0]];
  $('group-level').value=config?.level??100;$('group-mode').value=config?.mode??'';
  syncGroupLevel();dirty=true;
}});
const steer=bindFlightInput($('forest'),()=>inspectingLight && inspector.selected || multiTouch());
function syncGroupLevel(){
  const input=$('group-level');$('group-percent').value=input.value+'%';
  input.setAttribute('aria-valuetext',input.value+'%');paintRange(input);
}
function refreshReceiveLevels(){
  if(!world || !state.neighbours){receiveLevels=null;return;}
  receiveLevels??=new Float32Array(world.registry.length);
  for(const site of world.sites.values()){
    const settings=state.stripSettings[site.id];
    site.registry.forEach((point,i)=>{
      const local=settings?.[point.stripId];
      receiveLevels[site.offset+i]=point.status==='used' && !local?.mode?(local?.level??100)/100:0;
    });
  }
}
function applyGroup(){
  if(!inspector.selected)return;
  const overrides=state.stripSettings[state.scene]??={};
  for(const id of inspector.selected.strips)overrides[id]={level:$('group-level').valueAsNumber,mode:$('group-mode').value};
  refreshReceiveLevels();syncGroupLevel();dirty=true;
}
for(const [id,name] of Object.entries(modes))$('group-mode').add(new Option(name,id));
$('group-mode').onchange=()=>{applyGroup();save();};
$('group-level').oninput=applyGroup;$('group-level').onchange=save;
$('groups-back').onclick=()=>{inspector.back();dirty=true;};
new ResizeObserver(()=>{
  const drawer=$('settings').getBoundingClientRect();
  drawerWidth=drawer.width<document.documentElement.clientWidth?drawer.width:0;
  document.documentElement.style.setProperty('--open-drawer-width',drawerWidth+'px');}).observe($('settings'));
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape' || event.defaultPrevented || !$('settings').matches(':popover-open') || $('td-dialog').open)return;
  if(currentPage==='home')$('settings').hidePopover();
  else openSettingsPage('home');
});
const effectHint={
  swell:'Свет перебегает от пучка к пучку. Соседние волокна вспыхивают по очереди и мягко гаснут.',
  bloom:'Удар рождается на одном диоде, распространяется вдоль ленты и передаётся соседней фигуре.',
  spectrum:'Частотные полосы зажигают разные участки.',tide:'Свет заполняет ленту и отступает.',
  rings:'От удара расходятся кольца света.',chase:'Световой импульс бежит вдоль изгибов.',
  fireflies:'На атаках вспыхивают отдельные диоды.',banks:'Группы лент отвечают друг другу.',
  peaks:'Чем сильнее частота, тем выше поднимается свет.',trail:'После атаки свечение тянется по волокну.',
  voices:'За первой световой волной следует ответ.',taps:'Короткие вспышки отмечают удары.'
};
function syncInspection(){
  const open=$('settings').matches(':popover-open');
  editingCamera=open && !document.querySelector('[data-page="scene"]').hidden;
  const groups=$('group-inspection');
  const editingLight=open && !document.querySelector('[data-page="light"]').hidden;
  if(!editingLight)groups.open=false;
  inspectingLight=editingLight && groups.open;
  if(!editingLight)lightPreview=null;
  inspector.setActive(inspectingLight);document.body.classList.toggle('inspecting-light',inspectingLight);
  const host=open?$('drawer-close'):transport;
  if(menuToggle.parentElement!==host)host.prepend(menuToggle);
  const toggle=$('settings-open');
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label',toggle.title=open?'Закрыть настройки':'Настройки студии');
  setIcon('settings-open',open?'close':'settings');
  dirty=true;
}
let displayPose,lastSpatialSync=-Infinity,rollSeconds=0;
let fpsStart=null,drawnFrames=0,renderFps=null;
const state=loadSettings(), filePlayer=createPlayer(syncTransport);
const ledPhrases=createLedPhrases();
let exporting=false;
const industrial=createIndustrialPlayer(filePlayer,(name,mix,bar)=>{
  $('grass-chapter').value=cosmicScenes[state.cosmic.mode];
  if(mix && industrial.settings.characterBars)showCharacter(mix);
  if(bar!==undefined && player.playing && !mic.active && !micPending && !industrial.scorePending && state.melody!=='waltz' && state.trackInterval){
    const nextBar=240/(industrial.settings.bpm??56);
    if(player.playedSeconds-orchestraStartedAt+nextBar>=state.trackInterval-.025)advanceOrchestra();
  }
},
  event=>ledPhrases.strike(event),ended=>{
    const current=state.cosmic;
    if(current.seed!==ended.seed || current.mode!==ended.mode || !current.after)return;
    const mode=current.after===2?(current.mode+1)%cosmicScenes.length:current.mode;
    setCosmic({...current,mode,seed:current.seed%999999+1});
  });
for(const [key,value] of Object.entries(state.sound))industrial.update(key,value);
industrial.update('cosmic',state.cosmic);
const player=industrial;
const study=new URL(location.href).searchParams.get('compare');
const comparison=study==='tracks' || study==='all';
const presentation=!comparison && new URL(location.href).searchParams.get('show')==='demo';
if(presentation)Object.assign(state,presentationPreset,{scene:'WR-01',volume:70,palette:'spectrum',accents:{}});
let fixedCamera=comparison;
const lineRouting=createSavedLineRouting();
let focusedBand=null,focusMask,focusRGB,scopeAim=null,scopeLook=null;
const voiceNames={bass:'Бас',cloud:'Облако',choir:'Хор',key:'Клавиши',crystal:'Кристаллы',lead:'Солист'};
function voiceAtBand(index){
  if(mic.active)return inputKind==='mic'?'Микрофон':'Звук вкладки';
  if(!player.playing)return 'Пауза';
  let best=null;
  for(const bank of latestNotes??[])for(const n of bank){
    if(n.hz>=edges[index]&&n.hz<edges[index+1]&&n.kind&&(!best||n.level*(1-n.phase)>best.level*(1-best.phase)))best=n;
  }
  return best?voiceNames[best.kind]:'Смесь частот';
}
const drawFrequencyScope=createFrequencyScope({toggle:$('line-scope-toggle'),panel:$('line-scope'),close:$('scope-close'),
  caption:$('scope-source'),list:$('scope-bands'),level:$('scope-level'),keys:destinations,destination:i=>currentScore().destination(i)[0],voiceAtBand,locked:()=>!!referenceScore,
  swap:(a,b)=>{if(!referenceScore){bandScore.swap(a,b);dirty=true;}},edges,onFocusBand:index=>{focusedBand=index;scopeAim=null;dirty=true;}});
let lastMeterTime=-Infinity;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
$('scope-follow').checked=!reducedMotion.matches;
$('scope-follow').onchange=()=>{scopeAim=null;dirty=true;};
if(comparison)Object.assign(state,{scene:'WR-01',camera:'flight',solo:false,shuffle:true});
const requestedScene=new URL(location.href).searchParams.get('scene');
const locations=referenceChoices().map(([id])=>id);
state.scene=locations.includes(requestedScene)?requestedScene:locations.includes(state.scene)?state.scene:locations[0];
const requestedView=new URL(location.href).searchParams.get('view');
if (['auto','walk','sky','flight','fibres','cuts','clearing'].includes(requestedView)) state.camera=requestedView;
const owner=createLightOwner([]);
function captureMessage(text){
  $('capture-status').textContent=text;
}
const mic=createMic(player.context,()=>{
  resetSignal();syncTransport();captureMessage('Общий доступ завершён.');notice('Внешний звук отключён.');
},status=>{
  const source=inputKind==='mic'?'Микрофон':'Вкладка';
  const messages={silent:'тишина','zero-input':'нулевой вход. Проверьте выбор микрофона и кнопку mute.', 'below-threshold':'звук на входе есть, акцент не выделен',signal:'есть сигнал',muted:'источник временно отключён',suspended:'аудиоконтекст приостановлен. Подключите ещё раз'};
  captureMessage(source+' · '+messages[status]);
});
let inputKind='mic';
let micPending=false,micRequest=0,signalTime=0,hasSignal=false;
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
let view, world, project, registry, lease, route, pose, output, endpoint;
let phase=0,flightSeconds=0,speed=1,focusAmount=0,lastFrame=-Infinity,bytes,dirty=true;
let conductor=createConductor(state.mode,lightRandom(217)),lastFeatures=null;
let levels=quiet();
let lightPreview=null,previewField=null,lightFade=null,followingLight=null;
let clearingFamilyShift=0;
let ground,dwell=0,activeSite,worldRGB,worldProfile;
const profileWriters=[];
function currentWinterControls(){
  const sound=industrial.settings;
  const effect=state.neighbours?'neighbours':state.shuffle?'auto':state.mode;
  return {...state,...sound,effect};
}
function syncPresetIndicator(){
  const active=state.snow;
  const button=$('holiday-mode');
  button.setAttribute('aria-pressed',String(active));
  button.title=active?'Выключить зиму':holidayTitle;
  const custom=state.melody==='waltz' || state.neighbours || state.camera==='clearing' || state.palette==='holiday';
  $('show-program').value=active && state.melody==='waltz'?'winter':custom?'':program?.program??'';
  $('program-variation').hidden=custom || !program;
}
function syncSeason(){
  fibreEmissionGain.value=state.snow?2.45:1;
  $('snow').checked=state.snow;
  $('melody').value=state.melody;
  snowCover?.setEnabled(state.snow);
  view?.setSnowOnSurfaces(state.snow);
  const waltz=state.melody==='waltz';
  if(Boolean(industrial.settings.holiday)!==waltz){industrial.update('holiday',waltz);orchestraStartedAt=player.playedSeconds;}
  $('orchestra').disabled=waltz;
  for(const id of ['orchestra','orchestra-interval'])$(id).closest('.setting').hidden=waltz;
  syncPresetIndicator();
  dirty=true;
}
function applyWinterControls(values){
  applyingPreset=true;
  try{
    const {bpm,seed,characterBars,depth,pulse,density,space,effect,baseMode,...visual}=values;
    Object.assign(state,visual);
    state.neighbours=effect==='neighbours';state.shuffle=effect==='auto';
    state.mode=state.neighbours?'taps':state.shuffle?baseMode??conductor.mode:effect;
    for(const [key,value] of Object.entries({bpm,seed,characterBars,depth,pulse,density,space}))industrial.update(key,value);
    $('grass-seed').value=seed;orchestraStartedAt=player.playedSeconds;
    refreshReceiveLevels();neighbourWave?.reset();
    syncSoundMode();syncLightControls();
  }finally{applyingPreset=false;}
  syncPresetIndicator();
}
function leaveWinter(keepSnow=false,nextMusic){
  const previous=returnSettings;
  returnSettings=null;
  const {cosmic,...controls}=previous??ordinaryControls;
  applyWinterControls({...controls,snow:keepSnow,melody:'score'});
  const ordinary=cosmic && cosmic.mode!==9?cosmic:{...state.cosmic,mode:0,weights:null};
  setCosmic(nextMusic??ordinary,true,true);
}
function chooseWinter(allowReturn){
  const current=currentWinterControls();
  if(state.snow && allowReturn){
    if(returnSettings || state.melody==='waltz')leaveWinter();
    else {state.snow=false;syncSeason();save();}
    return;
  }
  if(state.snow && state.melody==='waltz')return;
  returnSettings=Object.fromEntries(Object.keys(winterPreset).map(key=>[key,current[key]]));
  returnSettings.cosmic=structuredClone(state.cosmic);
  returnSettings.baseMode=conductor.mode;
  applyWinterControls(winterPreset);
  setCosmic({...state.cosmic,mode:9,after:state.cosmic.after===2?1:state.cosmic.after,weights:null,locks:[0,0,0,0]});
  notice(mic.active?'Новогодняя поляна':holidayTitle,1600);
  if(!player.playing && !player.playedSeconds && !mic.active && !micPending)void startPlayback();
}
$('holiday-mode').onclick=()=>chooseWinter(true);
$('snow').onchange=()=>{
  if(!$('snow').checked && returnSettings){leaveWinter();return;}
  state.snow=$('snow').checked;syncSeason();save();
};
$('melody').onchange=()=>{state.melody=$('melody').value;syncSeason();};
let shotAge=0,shotIndex=0,railPhase=0;
const frameInterval=1000/30;
let nextFrameAt=0;
function beginReframe(){
  editCue=null;cutPending=Boolean(pose);phase=0;shotAge=0;dirty=true;
  // Keep the montage advancing even when a clearing changes before its next cut.
  if(pose)shotIndex++;
}
function dissolveFrame(){
  if(!view || !displayPose || reducedMotion.matches || document.hidden)return;
  const canvas=$('forest'),still=document.createElement('canvas');
  // The scene renderer preserves the last completed WebGL frame.
  still.width=canvas.width;still.height=canvas.height;
  const context=still.getContext('2d');
  if(!context)return;
  context.drawImage(canvas,0,0);still.className='outgoing-frame';still.setAttribute('aria-hidden','true');
  canvas.parentElement.querySelector('.outgoing-frame')?.remove();canvas.after(still);
  const fade=still.animate([{opacity:1},{opacity:0}],{duration:380+state.smoothness*3,easing:'ease-in-out',fill:'forwards'});
  fade.onfinish=()=>still.remove();
}
let playbackRequest=0,pendingPlayback=null;
let muted=false,lastVolume=state.volume || 70;
let noticeTimer;


const resting=quiet();resting.energy=.09;resting.bands.fill(.14);
state.bandSeed=industrial.settings.seed;
let bandScore=createBandScore(state.bandSeed);
let vision=createVision();
const referenceLight={light:72,mapping:'field',mode:'spectrum',palette:'spectrum',color:'#79e5bc',solo:false,contourMix:0};
const silentReference=quiet();
const noAccent={region:'',color:'#ffac76'};
let referenceScore=null,referencePose=null,referenceConductor=null;
function restartReference(){
  referenceScore=createBandScore(217);
  referenceConductor=createConductor('spectrum',lightRandom(217));
  vision=createVision();
}
const currentScore=()=>referenceScore??bandScore;
function resetSignal() {
  bandScore=createBandScore(state.bandSeed,bandScore.offset,null,bandScore.manualOrder);vision=createVision();
  if(referenceScore)restartReference();
  ledPhrases.clear();
  conductor=createConductor(conductor.mode,lightRandom(state.bandSeed??217),program?.effects);lastFeatures=null;levels=quiet();hasSignal=false;signalTime=0;dirty=true;world?.sites.forEach(s=>s.score?.reset());
}
const qualityButton=$('graphics-quality'),stageCanvas=$('forest');
function applyGraphicsQuality(){
  if(view && stageCanvas.clientWidth && stageCanvas.clientHeight)
    view.setRenderPixelRatio(renderQuality.ratioFor(stageCanvas.clientWidth,stageCanvas.clientHeight));
}
qualityButton.onclick=()=>{
  renderQuality.cycle();applyGraphicsQuality();dirty=true;
  $('graphics-mode').textContent=renderQuality.pixels?renderQuality.pixels+' px':'Авто';
  qualityButton.setAttribute('aria-label','Переключить качество графики. Сейчас '+(renderQuality.pixels?renderQuality.pixels+' пикселей по длинной стороне':'автоматически'));
};
new ResizeObserver(applyGraphicsQuality).observe(stageCanvas);
// Keep compositions from older settings files when importing and exporting a show.
const cubeLoopKey='les-cube-loop-v1';
function readLegacySetting(key){
  try{return JSON.parse(localStorage.getItem(key));}catch{return null;}
}
let legacyTouch=restoreMantraComposition(readLegacySetting(mantraStorageKey),industrial.settings);
let legacyLoop=readCubeLoop(readLegacySetting(cubeLoopKey));
function setIcon(id,name){
  $(id).querySelector('use').setAttribute('href','#i-'+name);
}

function notice(text, duration=6500) {
  clearTimeout(noticeTimer);$('notice').textContent=text;
  if(text)noticeTimer=setTimeout(()=>{$('notice').textContent='';},duration);
}
function save() {
  if(comparison || presentation || applyingPreset)return;
  // Loading the studio always starts a regular show. Keep the listener's
  // earlier camera and tempo when saving unrelated edits during the preset.
  const stored=returnSettings
    ? {...state,cosmic:returnSettings.cosmic,
      sound:{...state.sound,...Object.fromEntries(['bpm','seed','characterBars',...soundKeys].map(key=>[key,returnSettings[key]]))}}:state;
  try {saveSettings(stored); $('saved').textContent='Настройки показа обновлены';}
  catch {notice('Хранилище недоступно. Настройки действуют до закрытия.');}
}
function showCurrent(id){
  if(id==='effect')syncEffectChoice();
  const summary=document.querySelector('[data-current="'+id+'"]');
  if(summary)summary.textContent=$(id).selectedOptions[0]?.textContent??'';
}
function syncTransport() {
  const active=mic.active || player.playing;
  if(active)document.body.classList.remove('sound-prompt');
  const play=$('play-orchestra');
  const label=player.playing?'Пауза эмбиента':pendingPlayback==='manual'?'Отменить запуск эмбиента':'Включить эмбиент';
  play.setAttribute('aria-label',label);play.title=label;
  play.toggleAttribute('data-playing',player.playing);
  setIcon('play-orchestra',player.playing?'pause':'play');
  $('mic-device-row').hidden=inputKind!=='mic' || !mic.active || !$('mic-device').options.length;
  if(player.playing && !mic.active && !micPending)captureMessage('Эмбиент · играет');
  for(const id of ['mic','tab-audio']){
    const button=$(id);
    button.setAttribute('aria-pressed',String(inputKind===id && mic.active));
    button.setAttribute('aria-busy',String(inputKind===id && micPending));

  }
  $('export').disabled=!player.buffer || mic.active || exporting;
  $('export').title='WAV выбранной сцены с текущей громкостью';
  $('vary-sound').disabled=mic.active || micPending;
  $('vary-camera').disabled=!activeSite || Boolean(referencePose);
  $('vary-light').disabled=!activeSite || Boolean(referenceScore);
  $('sources-open').setAttribute('aria-label','Подключения · '+(mic.active?(inputKind==='mic'?'Микрофон':'Вкладка'):'Эмбиент'));
  $('external-sound-hint').hidden=!mic.active;
  $('program-variation').disabled=!program;syncPresetIndicator();
  $('grass-next').disabled=!player.playing;
  $('grass-controls').hidden=mic.active;
  $('home-sound').hidden=mic.active;
  $('home-variants').hidden=mic.active;
}
function illuminate(dt,active) {
  if(followingLight && player.playing && !mic.active && player.playedSeconds>=followingLight.at){
    const mode=followingLight.mode;
    followingLight=null;
    if(!referenceScore)applyVariationLight(mode);
  }
  if(active) {
    if (!hasSignal) {world.sites.forEach(s=>s.score.reset());hasSignal=true;}
  }
  const idle=!active && !hasSignal;
  if(active){
    const heard=levels.character;
    const cue=heard && heard.family!=='quiet' && heard.family!=='rustle'?heard.mode:null;
    lastFeatures=(referenceConductor??conductor).tick(levels,dt,!referenceScore && !$('line-scope').open && state.shuffle,cue,false,state.cadence);
    lastFeatures.hueOffset=0;
    lastFeatures.program=referenceScore?null:program?.program;
    lastFeatures.arrangement=player===industrial && !mic.active?industrial.scoreArrangement:undefined;
    const previousPhrase=lastFeatures.vision?.phrase??0;
    lastFeatures.vision=vision(levels,dt);
    const roles=currentScore().tick(levels,dt,!referenceScore && !$('line-scope').open && state.shuffle,state.cadence,lastFeatures.vision.phrase!==previousPhrase,lastFeatures.onset);
    lastFeatures.vision.roles=roles;
    lastFeatures.editedMapping=!!bandScore.manualOrder && !referenceScore;
    if(heard){
      lastFeatures.gain=lastFeatures.fade*lastFeatures.vision.liveGain;
      if(!referenceScore && heard.family!=='quiet' && heard.family!=='rustle'){
        Object.assign(lastFeatures,{arrangement:heard.arrangement,hueOffset:heard.hue,notePosition:heard.position,
          age:heard.age,beat:heard.serial,attackLevel:Math.max(lastFeatures.attackLevel,levels.energy)});
      }
    }
    if(!referenceScore && state.mode!==conductor.mode){state.mode=conductor.mode;syncEffectChoice();}
  }
  const waltzClock=state.cosmic.mode===9 && state.melody==='waltz' && !mic.active
    ?Math.max(0,player.position()-.08)/winterBeatSeconds(state.cosmic.motion):null;
  const features=idle?{mode:conductor.mode,gain:1,level:.3,bass:.3,high:.3,clock:1.7,beat:2,age:.26,interval:.6}:lastFeatures;
  let notes=null;
  if(active && player===industrial && !mic.active){
    const ctx=player.context();
    notes=ledPhrases.frame(ctx.getOutputTimestamp?.().contextTime || ctx.currentTime);
  }
  // An unopened audio context still gets the opening composition. External
  // sound, touch instruments and manual patterns keep their own onset clock.
  if(features){
    const authored=program && state.shuffle && !state.solo && !referenceScore && !mic.active
      && program.effects.includes(features.mode);
    const family=authored?program.program:notes && !state.solo && !referenceScore?patternFamily[features.mode]:null;
    features.showLight=family?showLightCue(family,waltzClock??player.scoreBeat,features.mode,state.cosmic.seed,
      reducedMotion.matches,notes,state.cosmic.mode):null;
  }
  latestNotes=notes;
  const preview=lightPreview;
  for(const site of world.sites.values()){
    const banks=site===activeSite && stage?stage.banks:site.speakerBanks;
    const result=referenceScore
      ? site.score.render(active?levels:silentReference,dt,referenceLight,noAccent,active?features:null)
      : site.score.render(idle?resting:levels,idle?1:dt,state,state.accents[site.id]??noAccent,features,notes?notes.map((bank,i)=>banks[i]?bank:[]):null,state.stripSettings[site.id]);
    const frame=site===activeSite && lightPreview?renderLightPreview(dt):result;
    if(site===activeSite && walking && !inspectingLight && !lightPreview && !referenceScore && displayPose){
      walkResponse.apply(frame,displayPose.position,dt,state.light/100);
    }
    worldRGB.set(frame.rgb,site.offset*3);worldProfile.set(frame.profile,site.offset*4);
  }
  if(state.palette==='holiday'){
    seasonalInks??=holidayInks(world.registry);
    applyHolidayInks(worldRGB,seasonalInks);
  }
  const waveFeatures=preview?.features??(active?features:null);
  if(state.neighbours && waveFeatures && !referenceScore){
    neighbourWave??=createNeighbourWave(world.registry);
    if(!receiveLevels)refreshReceiveLevels();
    const phase=preview?0:mic.active?waveFeatures.beat+Math.min(1,waveFeatures.age/waveFeatures.interval):waltzClock??player.melodyBeat??player.scoreBeat;
    neighbourWave.apply(worldRGB,worldProfile,waveFeatures,{timeSeconds:performance.now()/1000,amount:state.contourMix/100,phraseBeat:phase%64,
      reducedMotion:reducedMotion.matches,receiveLevels});
  }
  lineRouting.apply(worldRGB,worldProfile);
  if(lightFade){
    const t=Math.min(1,(performance.now()-lightFade.start)/1800);
    const mix=t*t*(3-2*t);
    for(let i=0;i<worldRGB.length;i++)worldRGB[i]=lightFade.rgb[i]*(1-mix)+worldRGB[i]*mix;
    for(let i=0;i<worldProfile.length;i++)worldProfile[i]=lightFade.profile[i]*(1-mix)+worldProfile[i]*mix;
    if(t===1)lightFade=null;
  }
  for(const write of profileWriters)write(worldProfile);
  lease.submit(worldRGB);const full=owner.getFrameBytes();if(focusedBand===null)view.setFrame(full);
  else{
    if(focusRGB?.length!==full.length){focusRGB=new Uint8Array(full.length);focusMask=new Float32Array(full.length/3);}
    const settings=referenceScore?referenceLight:state;
    for(const site of world.sites.values())site.score.bandMask(focusMask,site.offset,settings.mapping,focusedBand,settings.solo,state.stripSettings[site.id]);
    lineRouting.routeMask(focusMask);
    for(let i=0;i<focusMask.length;i++){
      const gain=.09+.91*focusMask[i];
      for(let c=0;c<3;c++)focusRGB[3*i+c]=full[3*i+c]*gain;
    }
    if($('scope-follow').checked && !referencePose){
      let weight=0,x=0,y=0,z=0;
      for(let i=0;i<registry.length;i++){
        const point=registry[i].position,k=activeSite.offset+i;
        if(!point || focusMask[k]<=0)continue;
        const w=focusMask[k]**3*Math.max(full[3*k],full[3*k+1],full[3*k+2]);
        weight+=w;x+=point.x*w;y+=point.y*w;z+=point.z*w;
      }
      scopeAim=weight?{x:x/weight,y:y/weight,z:z/weight}:null;
    }
    view.setFrame(focusRGB);
  }
  snowCover?.frameChanged();
  bytes=full.subarray(activeSite.offset*3,(activeSite.offset+registry.length)*3);
}
// A repeatable editing cue on the current installation. Playback keeps its place.
function renderLightPreview(dt){
  const cue=lightPreview,t=(performance.now()-cue.start)/1000;
  const level=.16+.8*Math.exp(-t*2);
  const input=cue.input;
  input.energy=level;input.bass=level*.8;
  input.bands.fill(level*.45);input.bands[4]=level;
  const features={mode:cue.mode,clock:t,onset:cue.first,accent:cue.first,beat:1,interval:.55,
    age:t,notePosition:.45,attackLevel:1,gain:1,level,bass:input.bass,high:level*.4};
  const family=patternFamily[cue.mode];
  if(family && !mic.active){
    features.showLight=showLightCue(family,t*56/60,cue.mode,state.cosmic.seed,reducedMotion.matches,null,state.cosmic.mode);
  }
  cue.first=false;cue.features=features;
  const result=previewField.render(input,dt,{...state,solo:false},accent(),features,null,state.stripSettings[state.scene]);
  if(t>=2.4)lightPreview=null;
  return result;
}
$('preview-light').onclick=()=>{
  if(!activeSite || !registry)return;
  previewField??=createSpectrumField(registry);
  previewField.reset(true);neighbourWave?.reset();
  lightPreview={start:performance.now(),first:true,input:quiet(),mode:conductor.mode};
  dirty=true;
};
function accent() {
  return state.accents[state.scene] ??= {region:'',color:'#ffac76'};
}
// The endpoint is set by the Connect button. Only an active output follows scene changes.
function connectOutput() {
  if (!registry || !endpoint) return;
  reportOutput('Ожидание приёмника…');
  try {
    output=musicOutput(endpoint,registry,(message,live,closed)=>{
      reportOutput(message,live,closed);
      if (closed) {output=null;endpoint=null;}
    });
  } catch(e) {endpoint=null;reportOutput(e.message,false,true);}
}
function reportOutput(message,live=false,closed=false){
  $('td-state').textContent=message;
  $('td-connection').textContent=closed?'':live?'Подключён':'Подключение…';
  $('td-source-open').classList.toggle('live',live);
  $('connect').textContent=closed?'Подключить':'Отключить';
}
const rotationKey='les-camera-clearing-round-v1';
let previousRound;
try{previousRound=JSON.parse(sessionStorage.getItem(rotationKey));}catch{}
const rotation=createClearingRotation(locations,previousRound);
function saveRound(){try{sessionStorage.setItem(rotationKey,JSON.stringify(rotation.history()));}catch{}}
function nextLocation(current=activeSite?.id){
  const id=rotation.next(current);
  saveRound();return id;
}
function currentShot(){
  const auto=program && ['auto','cuts'].includes(state.camera);
  const family=auto?program.shots[shotIndex%program.shots.length]:state.camera==='clearing'?'arc':state.camera;
  return ribbon(family,(program?.entry??0)+shotIndex,auto?shotAnchor:null);
}
function aimNextShot(){
  shotAnchor=stage?.anchor(latestNotes,shotIndex)??null;
  walkResponse?.reset();walking=false;
}
function selectScene(id,restart=false){
  if(!world || !view)return;
  const next=world.sites.get(id);
  if(!next || (next===activeSite && !restart))return;
  rotation.visit(id);saveRound();
  const reconnect=endpoint;output?.close();endpoint=reconnect;
  activeSite=next;project=next.local;registry=next.registry;route=next.route;
  ribbon=next.ribbonCoverage??=createRibbonCoverage(next,world.index,ground,()=>view.camera.aspect);
  clearingCamera=createClearingCamera(next,ribbon,ground);previousClearingTake=-1;
  stage=program?createProgramStage(next,world.speakers,program.program,program.seed):null;
  walkResponse=next.walkResponse??=createWalkResponse(next.registry);
  beginReframe();if(restart)shotIndex=0;
  aimNextShot();pinchLens.reset();melodicLead=0;
  lightPreview=null;previewField=null;
  lineRouting.load(next);inspector.load(project,registry);orbitPose=null;
  dwell=0;flightSeconds=0;state.scene=id;$('scene').value=id;
  $('region').replaceChildren(new Option('Без акцента',''),...project.objects.map(o=>new Option(o.name,o.id)));
  // Scene rotation is tab history. Persist settings only if a saved accent needs repair.
  const activeAccent=accent();
  if(activeAccent.region && !project.objects.some(o=>o.id===activeAccent.region)){
    activeAccent.region='';save();
  }
  $('region').value=accent().region;$('tint').value=accent().color;$('tint').disabled=!accent().region;
  syncCameraControls();
  if(fixedCamera)pose=flightPose(route(0),next.close,ground,0,'flight');
  else if(!pose)pose=currentShot().at(0);
  dirty=true;syncTransport();
  if(requestedScene){const url=new URL(location.href);url.searchParams.set('scene',id);history.replaceState(null,'',url);}
}
function stopPlayback(){
  playbackRequest++;pendingPlayback=null;player.pause();
}
function cancelAutomaticStart(){
  if(pendingPlayback==='automatic')stopPlayback();
}
async function startPlayback(automatic=false) {
  const request=++playbackRequest;
  pendingPlayback=automatic?'automatic':'manual';
  syncTransport();
  try {
    const fade=automatic?.6:.12;
    await player.play({automatic,fade});
    if(request!==playbackRequest || !player.playing)return;
    if(!automatic){
      reveal();
      if(!monitorVolume())notice('Звук выключен. Включите его на пульте.');
    }
  }
  catch {
    if(request===playbackRequest && !automatic){
      notice('Браузер не запустил звук. Попробуйте включить ещё раз.');
      captureMessage('Не удалось запустить оркестр.');
    }
  }
  finally {
    if(request===playbackRequest){pendingPlayback=null;syncTransport();}
  }
}
function readInputAndMeters(now,playing,elapsed){
  if(playing){
    levels=mic.active?mic.analyse():player.analyse();signalTime+=elapsed;
  }
  if(now-lastMeterTime>=45){
    lastMeterTime=now;
    drawFrequencyScope(playing?levels:null,now,playing?(mic.active?(inputKind==='mic'?'Микрофон':'Звук вкладки'):cosmicScenes[state.cosmic.mode]):'Пауза');
  }
}
function update(now) {
  try {
    const t=player.position(),playing=player.playing || mic.active;
    if(route && (dirty || now>=nextFrameAt-1)){
      const elapsed=Number.isFinite(lastFrame)?Math.max(0,(now-lastFrame)/1000):0;
      const dt=Math.min(.12,elapsed);
      const travelTime=document.hidden?0:dt;
      readInputAndMeters(now,playing,elapsed);
      const previewing=Boolean(lightPreview);
      if(playing || dirty || previewing || lightFade)illuminate(elapsed,playing);
      if(inspectingLight)inspector.draw(bytes,now);
      speed=cameraSpeed(speed,playing?levels.energy:0,state.motion,dt);
      const pace=flightPace(state.flightIntensity);
      const music=playing?lastFeatures?.vision:null;
      const mix=reducedMotion.matches?0:state.motion/100;
      const scored=playing && !mic.active && player===industrial;
      const beat=scored?player.scoreBeat:0;
      const programAuto=Boolean(scored && program && state.camera==='auto' && !state.shotSeconds && !reducedMotion.matches);
      const phrase=scored?Math.floor(beat/8):music?.phrase??0;
      const phraseChanged=Boolean(music && phrase>lastCameraPhrase);
      lastCameraPhrase=phrase;
      if(fixedCamera || referencePose || inspectingLight)editCue=null;
      if(!fixedCamera && !referencePose && !inspectingLight && state.camera==='clearing'){
        if(playing && !document.hidden && state.flightIntensity!=='manual'){
          dwell+=travelTime*pace.visits;
          if(dwell>=dwellSeconds)selectScene(nextLocation());
        }
        flightSeconds+=playing?travelTime:0;
        const orchestraClock=player===industrial && !mic.active;
        const seconds=orchestraClock?Math.max(0,player.scoreBeat-clearingBeatOrigin)*60/64:flightSeconds;
        pose=clearingCamera.at(seconds,bytes,{speed:state.travelRate/100,smoothness:state.smoothness/100,
          shotSeconds:state.shotSeconds,reducedMotion:reducedMotion.matches,familyShift:clearingFamilyShift});
        if(previousClearingTake!==pose.take){cutPending=true;previousClearingTake=pose.take;}
        if(cutPending)dissolveFrame();
        walking=false;
      }else if(!fixedCamera && !referencePose && !inspectingLight){
        if(programAuto && programShotAtBeat(beat,program.shots.length)!==shotIndex%program.shots.length &&
          (!editCue || beat<editCue.end)){
          if(playing && !document.hidden && state.flightIntensity!=='manual' && dwell>=dwellSeconds)selectScene(nextLocation());
          shotIndex=Math.floor(Math.max(0,beat)/8);phase=0;shotAge=0;editCue=null;cutPending=true;aimNextShot();
        }
        flightSeconds+=travelTime;
        if(playing && !document.hidden && state.flightIntensity!=='manual'){
          dwell+=travelTime*pace.visits;
          // Avoid a second edit just after a new take starts. Explicit short
          // shot limits can still complete at their own pace below.
          if(shotAge>=16 && dwell>=dwellSeconds && !(scored && program && state.camera==='auto') &&
            (phraseChanged || dwell>=dwellSeconds+4*pace.visits))selectScene(nextLocation());
        }
        let shot=currentShot();
        const rate=state.travelRate/100*(1+.16*(speed-1));
        shotAge+=travelTime;
        let cut;
        if(scored && !state.shotSeconds && !reducedMotion.matches && ['auto','cuts'].includes(state.camera)){
          if(!editCue || beat<editCue.start || state.travelRate!==cueRate){
            editCue=planRibbonEdit(phase,shot.length,beat,industrial.settings.bpm??56,rate,
              programAuto ? 'program' : state.camera);
            cueRate=state.travelRate;
          }
          const fraction=Math.min(1,(beat-editCue.start)/(editCue.end-editCue.start));
          const breath=programAuto && programShotAtBeat(beat,program.shots.length)===6;
          const movement=breath ? .38*(fraction*fraction*(3-2*fraction)) : fraction;
          phase=editCue.progress+((editCue.endProgress??1)-editCue.progress)*movement;
          cut=beat>=editCue.end;
        }else{
          editCue=null;
          const next=advanceRibbon(phase,shot.length,travelTime,{rate,phraseChanged,age:shotAge,mode:state.camera,reduced:reducedMotion.matches});
          phase=next.progress;cut=next.cut || (state.shotSeconds>0 && shotAge>=state.shotSeconds && !reducedMotion.matches);
        }
        if(cut){
          editCue=null;
          if(playing && !document.hidden && state.flightIntensity!=='manual' && dwell>=dwellSeconds-3*pace.visits){
            selectScene(nextLocation());
          }else{
            cutPending=true;phase=0;shotAge=0;shotIndex++;aimNextShot();
          }
          if(programAuto){shotIndex=Math.floor(Math.max(0,beat)/8);aimNextShot();}
          shot=currentShot();
        }
        if(cutPending)dissolveFrame();
        const wanted=music?(music.center*2-1)*music.line*mix:0;
        melodicLead+=(wanted-melodicLead)*(-Math.expm1(-dt/.8));
        walking=Boolean(program && shot.family==='walk');
        // Ease along the checked rail. Filter the rail parameter, rather than cutting
        // across a bend by interpolating world positions between two poses.
        const wantedPhase=passageDistance(1,phase);
        if(cutPending || !pose || !Number.isFinite(lastFrame))railPhase=wantedPhase;
        else railPhase+=(wantedPhase-railPhase)*(-Math.expm1(-dt/(.25+.45*state.smoothness/100)));
        pose=shot.at(railPhase,melodicLead);
      }
      const fraction=Math.min(.75,drawerWidth/Math.max(1,window.innerWidth));
      frameShift+=(fraction*.5*(editingCamera?1:inspectionBlend)-frameShift)*(-Math.expm1(-dt/.3));
      displayPose=steer(pose,dt);
      if(!inspectingLight)displayPose=pinchLens.apply(displayPose,dt,view.camera.aspect);
      if(inspectingLight && inspector.selected){
        const nextOrbit=inspector.pose(ground,view.camera.aspect,1-fraction,dt,!reducedMotion.matches);
        orbitPose=orbitPose?blendPose(orbitPose,nextOrbit,-Math.expm1(-dt/.25)):nextOrbit;
      }
      const goal=inspectingLight && inspector.selected?1:0;
      inspectionBlend+=(goal-inspectionBlend)*(-Math.expm1(-dt/.42));
      if(orbitPose && inspectionBlend>.001){
        displayPose=blendPose(displayPose,orbitPose,inspectionBlend);
        const p=displayPose.position;
        p.y=Math.max(p.y,ground(p.x,p.z)+.15);
      }
      // A detail close to the eye has a shallower field than a wide forest view.
      if(lastFeatures?.editedMapping && playing && !referencePose && !reducedMotion.matches){
        const {travel,lift,lens}=lastFeatures.vision.roles;
        const p=displayPose.position,t=displayPose.target;
        displayPose={...displayPose,position:{x:p.x+(t.x-p.x)*travel*.10,
          y:Math.max(ground(p.x,p.z)+.15,p.y+.9*lift),z:p.z+(t.z-p.z)*travel*.10},
          fov:Math.max(28,(displayPose.fov??54)-6*lens)};
      }
      if(referencePose)displayPose=referencePose;
      if(!referencePose && (scopeLook || (scopeAim && $('scope-follow').checked))){
        const following=focusedBand!==null && scopeAim && $('scope-follow').checked;
        const target=following?scopeAim:displayPose.target;
        scopeLook??={...displayPose.target};
        for(const axis of ['x','y','z'])scopeLook[axis]+=(target[axis]-scopeLook[axis])*(-Math.expm1(-dt/.42));
        if(!following && Math.hypot(...['x','y','z'].map(k=>scopeLook[k]-target[k]))<.12)scopeLook=null;
        if(scopeLook)displayPose={...displayPose,target:{...scopeLook}};
      }
      const eye=displayPose.position,subject=displayPose.target;
      const distance=Math.hypot(subject.x-eye.x,subject.y-eye.y,subject.z-eye.z);
      const quality=view.renderer.getPixelRatio()/Math.min(window.devicePixelRatio,1.5);
      const focusGoal=(.18+.82/(1+distance*.22))*Math.max(0,Math.min(1,(quality-.84)/.16));
      focusAmount+=(focusGoal-focusAmount)*(-Math.expm1(-dt/.9));
      const rollEnabled=state.skyRoll && state.camera==='sky' && !inspectingLight && !fixedCamera && !reducedMotion.matches;
      rollSeconds=rollEnabled?(rollSeconds+dt)%22:0;
      const turn=Math.min(1,Math.max(0,(rollSeconds-3)/15));
      view.setDemoPose(referencePose??{...displayPose,frameShift,smoothing:state.smoothness/100,roll:Math.PI*2*turn*turn*(3-2*turn),motionStep:cutPending?undefined:dt,focus:reducedMotion.matches?0:focusAmount,fov:fixedCamera && study==='all'?pose.fov*.74:displayPose.fov});
      cutPending=false;
      if(player===industrial && !mic.active && now-lastSpatialSync>=65){
        const camera=view.camera,eye=camera.position;
        camera.updateWorldMatrix(true,false);
        const m=camera.matrixWorld.elements;
        const target={x:eye.x-m[8],y:eye.y-m[9],z:eye.z-m[10]};
        industrial.placeSources(forestMix(stage?.speakers??world.speakers,industrial.scoreSeed,eye,target,{x:m[0],y:m[1],z:m[2]}));
        lastSpatialSync=now;
      }
      // Keep the 30 Hz schedule anchored across slightly late animation callbacks.
      if(now>=nextFrameAt-1)nextFrameAt+=Math.max(1,Math.floor((now+1-nextFrameAt)/frameInterval)+1)*frameInterval;
      dirty=previewing && !lightPreview;lastFrame=now;
      if(!document.hidden){
        const ratio=renderQuality.sample(elapsed);
        if(ratio!==undefined)view.setRenderPixelRatio(ratio);
        view.render();
        if(fpsStart===null)fpsStart=now;
        else{
          drawnFrames++;
          const span=now-fpsStart;
          if(span>=1500){
            renderFps=Math.round(1000*drawnFrames/span);
            $('graphics-fps').textContent=renderFps+' FPS';
            drawnFrames=0;fpsStart=now;
          }
        }
      }
    }
    if (route) {
      if (endpoint && !output) connectOutput();
      if (output && bytes) output.publish(now,{playing,time:mic.active?signalTime:t,phase,speed,energy:playing?levels.energy:0,
        bass:playing?levels.bass:0,position:(displayPose??pose).position,target:(displayPose??pose).target},bytes);
    }
  } catch(error) {route=null;notice(error.message);syncTransport();}
}
document.addEventListener('visibilitychange',()=>{
  lastFrame=-Infinity;editCue=null;
});
let sceneReady=false,lastInputFrame=-Infinity;
function frame(now) {
  if(sceneReady && route)update(now);
  else if(now-lastInputFrame>=45){
    const elapsed=Number.isFinite(lastInputFrame)?(now-lastInputFrame)/1000:0;
    lastInputFrame=now;
    const playing=mic.active || player.playing;
    if(playing || $('line-scope').open)readInputAndMeters(now,playing,elapsed);
  }
  requestAnimationFrame(frame);
}

locations.forEach((id,i)=>$('scene').add(new Option(String(i+1).padStart(2,'0')+' · '+compositionName(id),id)));
$('scene').onchange=()=>{
  const id=$('scene').value;
  if(winterActive())leaveWinter(true);
  selectScene(id);
};
const lastSideChoice=new Map();
for(const [id,side] of [['scene-prev',-1],['scene-next',1]]){
  $(id).setAttribute('aria-label',side<0?'Случайная поляна слева':'Случайная поляна справа');
  $(id).onclick=()=>{
    if(!activeSite || !pose)return;
    const eye=view.camera.position,m=view.camera.matrixWorld.elements;
    const choices=sceneStarts.filter(key=>key!==activeSite.id).map(key=>{
      const site=world.sites.get(key),dx=site.x-eye.x,dz=site.z-eye.z;
      return {key,side:side*(dx*m[0]+dz*m[2])/Math.max(.01,Math.hypot(dx,dz))};
    }).sort((a,b)=>b.side-a.side);
    const matching=choices.filter(site=>site.side>0);
    const pool=matching.length?matching:choices.slice(0,2);
    const origin=id+activeSite.id,others=pool.filter(site=>site.key!==lastSideChoice.get(origin));
    const candidates=others.length?others:pool;
    const dest=candidates[Math.floor(Math.random()*candidates.length)].key;
    if(winterActive())leaveWinter(true);
    lastSideChoice.set(origin,dest);selectScene(dest);
  };
}
function logState(){
  if(!activeSite || (!mic.active && !player.buffer))return null;
  const live=mic.active,settings={};
  for(const key of ['trackInterval','flightIntensity','shotSeconds','smoothness','skyRoll','snow','melody','neighbours','travelRate','light','contourMix','motion','cadence','shuffle','solo','mapping','palette','color','camera','volume'])settings[key]=state[key];
  const auto=state.camera==='auto' || state.camera==='cuts';
  const camera=auto && !fixedCamera?currentShot().family:state.camera;
  const cameraName=referencePose?'Эталон':inspectingLight && inspector.selected?'Осмотр группы':
    camera==='arc'?'По дуге':camera==='overview'?'Общий план':
    $('camera').querySelector('[value="'+camera+'"]')?.textContent??camera;
  const sound={...industrial.settings,arrangement:industrial.scoreArrangement,seed:industrial.scoreSeed};
  return {source:live?null:'grass-resonance',sound,arrangement:sound.arrangement,track:live?(inputKind==='mic'?'Микрофон':'Звук вкладки'):cosmicScenes[state.cosmic.mode],
    live,playing:live || player.playing,position:live?signalTime:player.position(),duration:player.buffer?.duration??0,
    scene:activeSite.id,sceneName:compositionName(activeSite.id),effect:lastFeatures?.mode??conductor.mode,
    effectName:state.neighbours?'От соседа к соседу':modes[lastFeatures?.mode??conductor.mode],cameraName,
    resolution:$('forest').width+'×'+$('forest').height,fps:renderFps,
    cameraFrame:{phase,flightSeconds,shotIndex,shotAge,dwell,pose,shotAnchor},program,settings};
}
async function replayMarker(mark){
  if(mic.active || micPending)stopMic();
  stopPlayback();
  const request=playbackRequest;
  await player.unlock();
  if(request!==playbackRequest)return;
  returnSettings=null;
  if(mark.sound)applySound({...mark.sound,showProgram:mark.program?.program??null});
  player.seek(mark.position);
  program=mark.program??null;
  $('show-program').value=program?.program??'';
  selectScene(mark.scene,true);
  if(mark.cameraFrame){
    ({phase,flightSeconds,shotIndex,shotAge,dwell,pose}=mark.cameraFrame);
    shotAnchor=mark.cameraFrame.shotAnchor??null;cutPending=true;editCue=null;
  }
  Object.assign(state,mark.settings,readSeasonSettings(mark.settings,mark.sound));syncSeason();refreshReceiveLevels();neighbourWave?.reset();if(mark.settings.trackInterval!==undefined)setOrchestraInterval(mark.settings.trackInterval);$('sky-roll').checked=state.skyRoll;syncFlightControl();
  for(const id of ['smoothness','travelRate','light','contourMix','motion','cadence','volume']){
    $(id).value=state[id];$(id).oninput();
  }
  for(const id of ['mapping','palette','camera','color'])$(id).value=state[id];
  $('color-row').hidden=state.palette!=='color';
  $('solo').checked=state.solo;$('cadence').disabled=!state.shuffle;
  resetSignal();
  selectEffect((mark.effect==="dla"?null:mark.effect)??conductor.mode);
  syncSceneControls();await startPlayback();
}
const updateLog=setupShowLog(logState,replayMarker,clock);
const playhead=$('playhead'), positionTime=$('position-time');
let scrubbing=false;
function showPosition(seconds,duration){
  const text=clock(seconds)+' / '+clock(duration);
  positionTime.value=text;
  playhead.setAttribute('aria-valuetext',text);
}
function syncPlayhead(){
  const duration=player.buffer?.duration??0;
  playhead.disabled=!duration || mic.active;
  if(playhead.disabled){
    scrubbing=false;
    playhead.value=0;
    positionTime.value=mic.active?'Эфир':'—';
    playhead.setAttribute('aria-valuetext',positionTime.value);
  }else if(!scrubbing){
    playhead.max=duration;
    playhead.value=player.position();
    showPosition(playhead.valueAsNumber,duration);
  }
}
playhead.oninput=()=>{
  scrubbing=true;
  showPosition(playhead.valueAsNumber,player.buffer.duration);
};
playhead.onchange=async()=>{
  const seconds=playhead.valueAsNumber,resume=player.playing;
  scrubbing=false;
  if(playhead.disabled)return;
  cancelAutomaticStart();
  player.seek(seconds);
  if(resume)await startPlayback();
  syncPlayhead();
};
playhead.onpointercancel=playhead.onblur=()=>{scrubbing=false;syncPlayhead();};
setInterval(()=>{updateLog();syncPlayhead();},250);


const panels=[...document.querySelectorAll('.studio-panel')];
function reveal(){window.dispatchEvent(new Event('les:show-controls'));}
function paintRange(input){
  const fraction=(input.valueAsNumber-Number(input.min))/(Number(input.max)-Number(input.min));
  input.style.setProperty('--fill',(100*fraction)+'%');
}
function monitorVolume(){return muted?0:state.volume/100;}
function syncVolume(){
  if(state.volume>0)lastVolume=state.volume;
  const silent=monitorVolume()===0;
  const mute=$('mute'),slider=$('volume');
  mute.setAttribute('aria-pressed',String(silent));
  mute.title=silent?'Вернуть звук':'Выключить звук';
  slider.toggleAttribute('data-muted',muted);
  player.setVolume(monitorVolume());
}
$('sky-roll').checked=state.skyRoll;
$('sky-roll').onchange=()=>{state.skyRoll=$('sky-roll').checked;save();};
for (const id of ['smoothness','travelRate','light','contourMix','motion','volume','cadence','nightTone']) {
  const input=$(id), value=$(id+'-value');
  function syncRange() {
    input.value=state[id]; value.value=id==='travelRate'?(state[id]/100).toLocaleString('ru')+'×':state[id]+(id==='cadence'?' с':'%'); input.setAttribute('aria-valuetext',value.value);
    paintRange(input);
    if (id==='volume') syncVolume();
    dirty=true;
  }
  syncRange();
  input.oninput=event=>{
    if(id==='volume' && event)muted=false;
    state[id]=input.valueAsNumber;syncRange();
  };
  input.onchange=save;
}
$('mute').onclick=()=>{
  if(state.volume===0){
    muted=false;$('volume').value=lastVolume;$('volume').oninput();save();
  }else{
    muted=!muted;syncVolume();
  }
};
$('region').onchange=()=>{accent().region=$('region').value;$('tint').disabled=!accent().region;dirty=true;save();};
$('tint').oninput=()=>{accent().color=$('tint').value;dirty=true;};
$('tint').onchange=save;
$('play-orchestra').onclick=async()=>{
  if(mic.active || micPending)stopMic();
  if(player.playing || pendingPlayback==='manual'){
    stopPlayback();syncTransport();captureMessage('Эмбиент · пауза');
  }else await startPlayback();
};
function shuffleBandMap(){
  state.bandSeed=rollInt(1,999999);conductor=createConductor(conductor.mode,lightRandom(state.bandSeed),program?.effects);bandScore=createBandScore(state.bandSeed,0,bandScore.field);
}
$('shuffle-bands').onclick=shuffleBandMap;
$('reference-bands').onclick=()=>{
  if(!world)return;
  if(referenceScore){
    referencePose=null;referenceScore=null;referenceConductor=null;dwell=0;
  }else{
    const site=world.sites.get('WR-01');
    referencePose=flightPose(site.route(0),site.close,ground,0,'flight',0,site.opening);
    referencePose={...referencePose,frameShift:0,focus:0};
    restartReference();
  }
  $('reference-bands').setAttribute('aria-pressed',String(Boolean(referenceScore)));
  $('reference-bands').title=referenceScore?'Вернуться к своим настройкам':'Зафиксировать карту и ракурс';
  $('reference-bands').textContent=referenceScore?'Снять фиксацию':'Зафиксировать';
  $('shuffle-bands').disabled=Boolean(referenceScore);
  dirty=true;
};
const sourcePanel=$('audio-sources'),sourceButton=$('sources-open');
function positionSourcePanel(){
  const rect=sourceButton.getBoundingClientRect();
  sourcePanel.style.setProperty('--source-x',(rect.left+rect.width/2)+'px');
  sourcePanel.style.setProperty('--source-bottom',(innerHeight-document.querySelector('.transport').getBoundingClientRect().top+8)+'px');
}
window.addEventListener('resize',()=>{
  if(sourcePanel.matches(':popover-open'))positionSourcePanel();
});
sourcePanel.addEventListener('toggle',()=>{
  const open=sourcePanel.matches(':popover-open');
  sourceButton.setAttribute('aria-expanded',String(open));
});
sourcePanel.addEventListener('beforetoggle',event=>{
  if(event.newState!=='open')return;
  if($('settings').matches(':popover-open'))$('settings').hidePopover();
  positionSourcePanel();
});
$('settings').addEventListener('beforetoggle',event=>{
  if(event.newState==='open' && sourcePanel.matches(':popover-open'))sourcePanel.hidePopover();
});

for(const id of ['cosmic-home','cosmic-mode']){
  const select=$(id);
  cosmicScenes.forEach((name,i)=>select.add(new Option(name,i)));
  select.onchange=()=>{
    const mode=Number(select.value);
    if(winterActive() && mode!==9)leaveWinter(true,{...(returnSettings?.cosmic??state.cosmic),mode});
    else setCosmic({...state.cosmic,mode});
  };
}
const cosmicRanges=['density','motion','brightness','space','noise','texture','variation'];
const weightsFor=s=>s.weights??cosmicScenes.map((_,i)=>i===s.mode?100:0);
const weightsHost=$('cosmic-weights');
const template=$('cosmic-density').closest('.setting-range');
cosmicScenes.forEach((name,i)=>{
  const row=template.cloneNode(true),input=row.querySelector('input'),label=row.querySelector('label'),out=row.querySelector('output');
  input.id='cosmic-weight-'+i;out.id=input.id+'-value';label.htmlFor=input.id;out.setAttribute('for',input.id);
  label.textContent=name;weightsHost.append(row);
  input.oninput=()=>{out.value=input.value+'%';input.setAttribute('aria-valuetext',out.value);paintRange(input);};
  input.onchange=()=>{
    const weights=[...weightsFor(state.cosmic)];weights[i]=input.valueAsNumber;
    setCosmic({...state.cosmic,weights});
  };
});
$('cosmic-solo').onclick=()=>setCosmic({...state.cosmic,weights:null});
cosmicParts.forEach((part,i)=>{
  const row=document.createElement('label'),label=document.createElement('span'),select=document.createElement('select');
  row.className='setting';label.textContent=part.label;select.id='cosmic-cell-'+i;
  ['Автоматически','Зачин','Ответ','Окончание'].forEach((name,k)=>select.add(new Option(name,k)));
  select.onchange=()=>{
    const locks=[...state.cosmic.locks];locks[i]=Number(select.value);
    setCosmic({...state.cosmic,locks});
  };
  row.append(label,select);$('cosmic-locks').append(row);
});
function paintCosmic(){
  const s=state.cosmic;
  $('cosmic-home').value=$('cosmic-mode').value=s.mode;
  $('grass-chapter').value=cosmicScenes[s.mode];
  for(const key of cosmicRanges){
    const input=$('cosmic-'+key);
    input.value=s[key];paintRange(input);
    $(input.id+'-value').value=s[key]+'%';
    input.setAttribute('aria-valuetext',s[key]+'%');
  }
  weightsFor(s).forEach((weight,i)=>{
    const input=$('cosmic-weight-'+i);input.value=weight;input.oninput();
  });
  s.locks.forEach((lock,i)=>{$('cosmic-cell-'+i).value=lock;});
  $('cosmic-after').value=s.after;
  $('cosmic-seed').value=s.seed;$('cosmic-seconds').value=s.seconds;
}
function setCosmic(source,persist=true,transition=false){
  followingLight=null;
  state.cosmic=readAmbient(source);
  industrial.update('cosmic',state.cosmic,transition);
  paintCosmic();syncPresetIndicator();
  if(persist)save();
}
for(const key of cosmicRanges){
  const input=$('cosmic-'+key);
  input.oninput=()=>{
    $(input.id+'-value').value=input.value+'%';
    input.setAttribute('aria-valuetext',input.value+'%');paintRange(input);
    if(['space','brightness','noise','texture'].includes(key))setCosmic({...state.cosmic,[key]:input.valueAsNumber},false);
  };
  input.onchange=()=>setCosmic({...state.cosmic,[key]:input.valueAsNumber});
}
$('cosmic-after').onchange=e=>setCosmic({...state.cosmic,after:Number(e.target.value)});
for(const key of ['seconds','seed']){
  const input=$('cosmic-'+key);
  input.onchange=()=>input.validity.valid && input.value!==''?setCosmic({...state.cosmic,[key]:input.valueAsNumber}):paintCosmic();
}
$('cosmic-vary').onclick=()=>setCosmic({...state.cosmic,seed:(state.cosmic.seed+1+Math.floor(Math.random()*999998))%999999+1});
paintCosmic();
const tempo=$('grass-bpm'),characterBars=$('character-bars');
function paintSound(key,value){
  const control=$('grass-'+key);
  control.value=value;
  const text=value+(key==='bpm'?' BPM':'%');
  $(control.id+'-value').value=text;
  control.setAttribute('aria-valuetext',text);paintRange(control);
}
function showCharacter(mix){
  const sound=industrial.settings;
  const values=mix?.values??sound;
  for(const key of soundKeys)paintSound(key,values[key]);
  const select=$('sound-character');
  const index=characters.findIndex(preset=>soundKeys.every((key,i)=>preset.values[i]===values[key]));
  const current=sound.characterBars?'auto':index<0?'custom':String(index);
  select.querySelector('[value=custom]').hidden=current!=='custom';
  select.value=current;
  $('mix-status').hidden=!sound.characterBars;
  if(sound.characterBars){
    const label=mix?.label??'Смешивание характеров';
    $('character-current').value=label+' · '+sound.characterBars+(sound.characterBars===8?' тактов':' такта');
  }

}
function syncSoundMode(){
  const sound=industrial.settings;
  characterBars.value=String(sound.characterBars??0);
  paintSound('bpm',sound.bpm??56);
  showCharacter(characterAt(Math.floor(player.scoreBeat/4),sound.seed,sound.characterBars));
}
function rememberSound(){
  const sound=industrial.settings;
  for(const key of ['characterBars','bpm','seed',...soundKeys])state.sound[key]=sound[key];
  save();
}
function manualSound(){
  if(!industrial.settings.characterBars)return;
  lastBlendBars=industrial.settings.characterBars;
  industrial.update('characterBars',0);characterBars.value='0';
  for(const key of soundKeys)industrial.update(key,$('grass-'+key).valueAsNumber);
}
tempo.oninput=()=>{paintSound('bpm',tempo.valueAsNumber);industrial.update('bpm',tempo.valueAsNumber);};
tempo.onchange=rememberSound;
characterBars.onchange=()=>{
  const bars=Number(characterBars.value);
  if(bars)lastBlendBars=bars;else manualSound();
  industrial.update('characterBars',bars);syncSoundMode();rememberSound();
};
let lastBlendBars=industrial.settings.characterBars||4;
$('sound-character').onchange=event=>{
  const value=event.target.value;
  if(value==='auto'){
    industrial.update('characterBars',lastBlendBars);
  }else{
    const preset=characters[Number(value)];
    if(!preset)return;
    manualSound();
    soundKeys.forEach((key,i)=>industrial.update(key,preset.values[i]));
  }
  syncSoundMode();soundEdited();rememberSound();
};
let originalSound=industrial.settings, editedSound;
const soundCompare=$('grass-compare');
function syncSoundComparison(){
  const sound=industrial.settings;
  soundCompare.disabled=!editedSound && sound.seed===originalSound.seed &&
    soundKeys.every(key=>sound[key]===originalSound[key]);
  soundCompare.textContent=editedSound?'Вернуть изменения':'Сравнить звук с исходным';
}
function soundEdited(){
  editedSound=undefined;
  syncSoundComparison();
}
function writeSoundControls(sound,send=true){
  for(const key of soundKeys){
    paintSound(key,sound[key]);if(send)industrial.update(key,sound[key]);
  }
  $('grass-seed').value=sound.seed;if(send)industrial.update('seed',sound.seed);
  syncSoundMode();
}
soundCompare.onclick=()=>{
  if(editedSound){
    industrial.queueScore(editedSound,syncOrchestra);
    writeSoundControls(editedSound,false);
    editedSound=undefined;
  }else{
    editedSound=industrial.settings;
    industrial.queueScore(originalSound,syncOrchestra);
    writeSoundControls(originalSound,false);
  }
  orchestraStartedAt=player.playedSeconds;syncOrchestra();syncSoundComparison();
};
for(const key of soundKeys){
  const id='grass-'+key, control=$(id);

  control.oninput=()=>{
    manualSound();industrial.update(key,control.valueAsNumber);showCharacter(null);soundEdited();
  };
  control.onchange=rememberSound;
}
writeSoundControls(industrial.settings,false);
$('grass-seed').onchange=()=>{
  const input=$('grass-seed');
  const current=industrial.settings.seed;
  if(!input.value || !input.validity.valid){input.value=current;return;}
  if(input.valueAsNumber===current)return;
  industrial.update('seed',input.valueAsNumber);
  soundEdited();rememberSound();
};
const flightLabels={calm:'60 с',lively:'24 с',energetic:'15 с',manual:'Вручную'};
function syncFlightControl(){
  $('shot-seconds').value=String(state.shotSeconds||0);
  $('flight-levels').value=state.flightIntensity;
}
function chooseFlightIntensity(value){
  state.flightIntensity=value;dwell=0;syncFlightControl();save();notice(value==='manual'?'Поляна закреплена':'Смена поляны через '+flightLabels[value]);
}
$('shot-seconds').onchange=e=>{state.shotSeconds=Number(e.target.value);editCue=null;shotAge=0;save();};
$('flight-levels').onchange=e=>chooseFlightIntensity(e.target.value);
syncFlightControl();

installMenuHints($('settings'));
const drawerPages=document.querySelectorAll('#settings [data-page]');
let currentPage='home';
function openSettingsPage(page,focus=true){
  const previous=currentPage;
  currentPage=page;
  $('settings').dataset.level=page==='home'?'home':'section';
  for(const section of drawerPages)section.hidden=section.dataset.page!==page;
  const home=page==='home';
  $('settings-back').hidden=home;
  $('settings-title').textContent=home?'Настройки':page==='music'?'Звук':page==='light'?'Свет':'Камера и поляна';
  $('settings').querySelector('.settings-sections').scrollTop=0;
  $('settings').dispatchEvent(new Event('settingspagechange'));
  syncInspection();
  if(focus){
    const opener=home && document.querySelector('[data-open-page="'+previous+'"]');
    (opener || $('settings-title')).focus({preventScroll:true});
  }
}
for(const link of $('settings').querySelectorAll('[data-open-page]')){
  link.onclick=()=>openSettingsPage(link.dataset.openPage);
}
$('settings-back').onclick=()=>openSettingsPage('home');
let moveDrawerFocus=false;
$('settings').addEventListener('beforetoggle',event=>{
  moveDrawerFocus=event.newState==='open'?menuToggle.matches(':focus-visible'):
    $('settings').contains(document.activeElement);
});
$('settings').addEventListener('toggle',event=>{
  if(event.newState==='closed')openSettingsPage('home',false);
  else syncInspection();
  if(!moveDrawerFocus)return;
  moveDrawerFocus=false;
  const target=event.newState==='open'?$('settings-title'):menuToggle;
  target.focus({preventScroll:true});
});
$('group-inspection').addEventListener('toggle',syncInspection);
const orchestraSelect=$('orchestra');
let orchestraStartedAt=0;
function setOrchestraInterval(seconds){
  state.trackInterval=seconds;
  $('orchestra-interval').value=String(seconds);
  orchestraStartedAt=player.playedSeconds;
}
setOrchestraInterval(state.trackInterval);
$('orchestra-interval').onchange=event=>{setOrchestraInterval(Number(event.target.value));save();};
function applySound(sound,onCommitted){
  cancelAutomaticStart();
  orchestraStartedAt=player.playedSeconds;
  orchestraSelect.selectedIndex=sound.arrangement;
  if(sound.cosmic){sound={...sound,cosmic:readAmbient(sound.cosmic)};setCosmic(sound.cosmic);}
  industrial.queueScore(sound,()=>{orchestraStartedAt=player.playedSeconds;syncOrchestra();onCommitted?.();});
  writeSoundControls(sound,false);
  originalSound=industrial.settings;
  soundEdited();
  syncOrchestra();
}
arrangements.forEach((a,i)=>orchestraSelect.add(new Option(a.name,i)));
orchestraSelect.onchange=()=>{
  const index=orchestraSelect.selectedIndex,arrangement=arrangements[index];
  const current=industrial.settings;
  const sound={...current,arrangement:index};
  if(current.characterBars)for(const key of soundKeys)sound[key]=arrangement[key];
  applySound(sound,()=>{
    if(!$('settings').matches(':popover-open'))notice(arrangement.name,1800);
  });
};
function syncOrchestra(){
  const pending=$('orchestra-current');
  pending.hidden=!industrial.scorePending;
  pending.textContent=industrial.scorePending?'Со следующего такта · '+orchestraSelect.selectedOptions[0].textContent:'';
}
syncOrchestra();
const rollInt=(low,high)=>Math.floor(low+Math.random()*(high-low+1));
function syncLightControls(){
  syncSeason();
  for(const key of ['nightTone','light','contourMix','cadence']){$(key).value=state[key];$(key).oninput();}
  for(const key of ['palette','mapping','color']){$(key).value=state[key];$(key).oninput();}
  $('solo').checked=state.solo;$('cadence').disabled=!state.shuffle;
  selectEffect(state.mode);syncSceneControls();
}
const lastProgramKey='les-music-last-program';
function changeProgram(name,initial=false){
  if(micPending)return;
  if(name==='winter'){chooseWinter(false);return;}
  if(returnSettings)leaveWinter(state.snow);
  state.melody='score';state.neighbours=false;neighbourWave?.reset();
  let previous=program;
  if(initial){
    try{previous=JSON.parse(sessionStorage.getItem(lastProgramKey));}catch{}
  }else if(previous){
    previous={...previous,scene:state.scene,effect:conductor.mode,arrangement:industrial.scoreArrangement};
  }
  program=chooseProgram(previous,{program:name,scenes:[nextLocation(activeSite?.id??previous?.scene)]});
  try{sessionStorage.setItem(lastProgramKey,JSON.stringify(program));}catch{}
  if(referenceScore)$('reference-bands').click();
  fixedCamera=false;
  $('show-program').value=program.program;
  const resume=!initial && !mic.active;
  if(resume || (initial && state.cosmic.mode===9))setCosmic({...state.cosmic,mode:(name || initial)?({path:4,dialogue:5,fibres:3,current:7}[program.program]??0):rollInt(0,8),seed:program.seed});
  if(!mic.active){
    industrial.cancelScoreAction();
    stopPlayback();industrial.seek(0);
    const {arrangement,bpm,characterBars,seed,depth,pulse,density,space}=program;
    applySound({showProgram:program.program,arrangement,bpm,characterBars,seed,depth,pulse,density,space});
  }
  Object.assign(state,{camera:'auto',mode:program.effect,shuffle:true,solo:false,
    mapping:program.mapping,palette:'spectrum',contourMix:program.contourMix,
    travelRate:program.travelRate,motion:program.motion,cadence:program.cadence,
    bandSeed:program.seed,scene:program.scene});
  for(const id of ['travelRate','motion']){$(id).value=state[id];$(id).oninput();}
  lastCameraPhrase=0;latestNotes=null;
  $('camera').value=state.camera;
  conductor=createConductor(program.effect,lightRandom(program.seed),program.effects);
  resetSignal();syncLightControls();
  if(world && view && lease)selectScene(program.scene,true);
  if(resume)void startPlayback();
  if(!initial)notice($('show-program').selectedOptions[0].textContent,1600);
}
let previousLight=null;
function varyLight(){
  shuffleBandMap();
  const family=Object.keys(modes);
  const available=family.filter(mode=>mode!==conductor.mode);
  const fresh=available.filter(mode=>mode!==previousLight);
  const options=fresh.length?fresh:available;
  state.neighbours=false;neighbourWave?.reset();previousLight=conductor.mode;
  Object.assign(state,{mode:options[rollInt(0,options.length-1)],palette:'spectrum',
    solo:Math.random()<.35,contourMix:rollInt(32,75),
    mapping:['field','strip','relief'][rollInt(0,2)]});
  syncLightControls();
}
const sceneLight=['bloom','voices','tide','banks','fireflies','taps','rings','rings','trail','peaks'];
function beginLightFade(){
  if(worldRGB && worldProfile)lightFade={start:performance.now(),rgb:worldRGB.slice(),profile:worldProfile.slice()};
}
const winterLights=['neighbours','rings','fireflies','trail'];
function winterActive(){return state.snow && state.melody==='waltz';}
function variationEffect(){return state.neighbours?'neighbours':conductor.mode;}
function applyVariationLight(mode){
  beginLightFade();lightPreview=null;
  state.neighbours=mode==='neighbours';neighbourWave?.reset();refreshReceiveLevels();
  state.solo=false;state.shuffle=false;
  selectEffect(state.neighbours?'taps':mode);
  $('solo').checked=false;
  if(!player.playing && !mic.active)$('preview-light').click();
}
$('vary-camera').onclick=()=>{
  if(!activeSite || referencePose)return;
  if(winterActive())leaveWinter(true);
  if(state.camera==='clearing')clearingFamilyShift=(clearingFamilyShift+rollInt(1,3))%4;
  fixedCamera=false;selectScene(nextLocation());
};
$('vary-light').onclick=()=>{
  const choices=(winterActive()?winterLights:Object.keys(modes)).filter(id=>id!==variationEffect());
  applyVariationLight(choices[rollInt(0,choices.length-1)]);
};
$('vary-sound').onclick=()=>{
  const winter=winterActive();
  const previous=(winter && returnSettings?.cosmic) || state.cosmic;
  const choices=cosmicScenes.map((_,i)=>i).filter(i=>i!==9 && i!==previous.mode);
  const mode=choices[rollInt(0,choices.length-1)];
  const seed=(previous.seed+rollInt(1,999998)-1)%999999+1;
  const next={...previous,mode,seed};
  if(winter)leaveWinter(true,next);
  else setCosmic(next,true,true);
  if(!referenceScore){
    const preferred=sceneLight[mode];
    const alternatives=Object.keys(patternFamily).filter(id=>id!==preferred);
    const target=preferred===variationEffect()?alternatives[seed%alternatives.length]:preferred;
    if(player.playing)followingLight={mode:target,at:player.playedSeconds+.85};
    else applyVariationLight(target);
  }
};
$('show-program').onchange=e=>changeProgram(e.target.value);
$('program-variation').onclick=()=>changeProgram(program?.program??$('show-program').value);
$('roll-in-panel').onclick=()=>{
  const sound=industrial.settings;
  const seed=(sound.seed+rollInt(1,999998)-1)%999999+1;
  const baseline=originalSound;
  applySound({...sound,seed});
  originalSound=baseline;
  soundEdited();
};
const pinKey='les-orchestra-experiments-v1';
const lightKeys=['mode','snow','melody','neighbours','nightTone','contourMix','light','mapping','palette','color','solo','cadence','shuffle','bandSeed'];
let pins=[];
let restoreFeedbackTimer;
try{
  const stored=JSON.parse(localStorage.getItem(pinKey)??'[]');
  if(Array.isArray(stored))pins=stored.filter(p=>arrangements[p?.sound?.arrangement] && modes[p?.light?.mode] && locations.includes(p.scene));
}catch{}
function commitPins(next){
  try{localStorage.setItem(pinKey,JSON.stringify(next));pins=next;renderPins();return true;}
  catch{notice('Не удалось сохранить вариант на устройстве.');}
}
function renderPins(){
  const list=$('pinned-experiments');
  $('saved-shows').hidden=pins.length===0;
  $('saved-count').textContent=String(pins.length);
  const remainingBySeed=new Map();
  for(const {sound} of pins){
    const seed=sound.cosmic?.seed??sound.seed;remainingBySeed.set(seed,(remainingBySeed.get(seed)??0)+1);
  }
  list.replaceChildren(...pins.map((pin,i)=>{
    const row=document.createElement('div'),open=document.createElement('button'),remove=document.createElement('button');
    const seed=pin.sound.cosmic?.seed??pin.sound.seed, number=remainingBySeed.get(seed);
    remainingBySeed.set(seed,number-1);
    const caption=number>1?seed+' · '+number:String(seed);
    const trackName=pin.sound.cosmic?cosmicScenes[readAmbient(pin.sound.cosmic).mode]:readSeasonSettings(pin.light,pin.sound).melody==='waltz'?holidayTitle:arrangements[pin.sound.arrangement].name;
    const label='вариант '+caption+' · '+trackName+' · '+(pin.light.neighbours?'От соседа к соседу':modes[pin.light.mode]);
    open.type=remove.type='button';
    open.setAttribute('aria-label','Восстановить '+label);
    open.title=open.getAttribute('aria-label');
    open.innerHTML='<svg aria-hidden="true"><use href="#i-bookmark"/></svg>';
    open.append(trackName+' · '+caption);
    open.onclick=()=>{
      restoreShow(pin,()=>{
        clearTimeout(restoreFeedbackTimer);
        list.querySelector('[data-restored]')?.removeAttribute('data-restored');
        open.setAttribute('data-restored','');
        $('saved').textContent='Восстановлен вариант '+caption;
        restoreFeedbackTimer=setTimeout(()=>open.removeAttribute('data-restored'),1800);
      });
    };
    remove.innerHTML='<svg aria-hidden="true"><use href="#i-close"/></svg>';
    remove.setAttribute('aria-label','Открепить '+label);
    remove.onclick=()=>{
      if(!commitPins(pins.filter((_,index)=>i!==index)))return;
      const next=list.children[Math.min(i,pins.length-1)]?.firstElementChild;
      (next??$('pin-experiment')).focus();
    };
    row.append(open,remove);return row;
  }));
}
function captureShow(){
  const light=Object.fromEntries(lightKeys.map(key=>[key,state[key]]));light.mode=conductor.mode;light.bandOffset=bandScore.offset;if(bandScore.manualOrder)light.bandOrder=bandScore.manualOrder;
  return {scene:state.scene,camera:Object.fromEntries(['camera','flightIntensity','shotSeconds','travelRate','smoothness','motion','skyRoll'].map(key=>[key,state[key]])),sound:industrial.settings,light,trackInterval:state.trackInterval,
    ...(program?{program:program.program,programSeed:program.seed,entry:program.entry}:{}),
    accent:structuredClone(accent()),strips:structuredClone(state.stripSettings[state.scene]??{})};
}
function restoreShow(pin,done){
  returnSettings=null;
  applySound({...pin.sound,showProgram:pin.program??null},()=>{
    const knownProgram=Array.from($('show-program').options).some(option=>option.value===pin.program && option.value);
    program=knownProgram?chooseProgram(null,{program:pin.program,scenes:[pin.scene],
      savedSeed:pin.programSeed??pin.sound.seed,random:lightRandom(pin.sound.seed)}):null;
    if(program && Number.isInteger(pin.entry) && pin.entry>=0)program.entry=pin.entry;
    $('show-program').value=program?.program??'';
    selectScene(pin.scene,true);
    if(!world || !view){state.scene=pin.scene;$('scene').value=pin.scene;}
    if(state.scene!==pin.scene)return;
    if([0,30,60,120].includes(pin.trackInterval))setOrchestraInterval(pin.trackInterval);
    const {bandOffset,bandOrder,...light}=pin.light;
    Object.assign(state,light,readSeasonSettings(light,pin.sound),pin.camera);
    $('camera').value=state.camera;syncFlightControl();
    for(const key of ['travelRate','smoothness','motion']){$(key).value=state[key];$(key).oninput();}
    $('sky-roll').checked=state.skyRoll;
    state.bandSeed=light.bandSeed??pin.sound.seed;
    conductor=createConductor(light.mode,lightRandom(state.bandSeed),program?.effects);
    bandScore=createBandScore(state.bandSeed,bandOffset,bandScore.field,bandOrder);
    state.accents[state.scene]=structuredClone(pin.accent);
    state.stripSettings[state.scene]=structuredClone(pin.strips);refreshReceiveLevels();neighbourWave?.reset();
    $('region').value=pin.accent.region;$('tint').value=pin.accent.color;$('tint').disabled=!pin.accent.region;
    if(inspector.selected){
      const group=pin.strips[inspector.selected.strips[0]];
      $('group-level').value=group?.level??100;$('group-mode').value=group?.mode??'';syncGroupLevel();
    }
    syncLightControls();
    done?.();
  });
}
$('pin-experiment').onclick=()=>{
  const pin=captureShow();
  const signature=JSON.stringify(pin);
  if(commitPins([pin,...pins.filter(item=>JSON.stringify(item)!==signature)])){
    $('saved-shows').open=true;
    $('saved').textContent='Вариант показа сохранён';
  }
};
const settingsFile=$('settings-file'), fileStatus=$('settings-file-status');
$('settings-download').onclick=()=>{
  const show=captureShow();
  const studio={lineRouting:lineRouting.saved,accents:state.accents,strips:{...state.stripSettings,[show.scene]:show.strips},volume:state.volume,muted,lastVolume,
    pixels:renderQuality.pixels,reference:Boolean(referenceScore),summary:$('summary-toggle').checked,quad:false,
    stem:$('grass-stem').value,endpoint:$('endpoint').value,touch:{...legacyTouch,cubeLoop:legacyLoop}};
  const data=new Blob([encodeSettingsFile(show,studio)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(data);
  a.download='Травинки — '+cosmicScenes[state.cosmic.mode]+' — '+state.cosmic.seed+'.json';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  fileStatus.value='Файл подготовлен';
};
$('settings-upload').onclick=()=>settingsFile.click();
settingsFile.onchange=async()=>{
  const file=settingsFile.files[0];settingsFile.value='';if(!file)return;
  try{
    const {show,studio}=decodeSettingsFile(await file.text(),locations);
    lineRouting.restore(studio.lineRouting);
    state.accents=studio.accents;state.stripSettings=studio.strips;
    returnSettings=null;
    restoreShow(show,()=>{
      muted=studio.muted;lastVolume=studio.lastVolume;
      $('volume').value=studio.volume;$('volume').oninput();
      if(studio.reference!==Boolean(referenceScore))$('reference-bands').click();
      $('summary-toggle').checked=studio.summary;$('summary-toggle').onchange();
      while(renderQuality.pixels!==studio.pixels)qualityButton.onclick();
      $('grass-stem').value=studio.stem==='quad'?'mix':studio.stem;$('endpoint').value=studio.endpoint;
      legacyTouch=restoreMantraComposition(studio.touch,industrial.settings);
      legacyLoop=readCubeLoop(studio.touch?.cubeLoop);
      try{
        localStorage.setItem(mantraStorageKey,JSON.stringify(legacyTouch));
        localStorage.setItem(cubeLoopKey,JSON.stringify(legacyLoop));
      }catch{}
      save();
      fileStatus.value='Настройки загружены';
    });
  }catch(error){fileStatus.value=error instanceof SyntaxError?'Не удалось прочитать JSON.':error.message;}
};
renderPins();
$('grass-test').onclick=async()=>{
  cancelAutomaticStart();
  notice('Сначала левый канал, затем правый');
  try{await industrial.identifyChannels();}catch{notice('Не удалось запустить проверку колонок.');}
};
$('grass-next').onclick=()=>{industrial.next();$('grass-chapter').value='Переход со следующего такта';};
function advanceOrchestra(){
  const pool=program?.arrangements??arrangements.map((_,i)=>i);
  orchestraSelect.selectedIndex=pool[(pool.indexOf(orchestraSelect.selectedIndex)+1)%pool.length];
  orchestraSelect.onchange();
}
$('solo').checked=state.solo;
$('solo').onchange=()=>{state.solo=$('solo').checked;dirty=true;save();};
$('export').onclick=async()=>{
  if(exporting)return;
  exporting=true;syncTransport();
  try {
    const settings=industrial.settings,stem=$('grass-stem').value,volume=state.volume/100;
    const filename='Травинки — '+cosmicScenes[state.cosmic.mode]+' — '+state.cosmic.seed+'-'+stem;
    notice('Готовим WAV · '+clock(settings.cosmic.seconds)+'…');
    const buffer=await exportIndustrial(settings,stem);
    const blob=encodeWav(buffer,volume), url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url; a.download=filename+'.wav'; a.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000); notice('WAV подготовлен · '+clock(buffer.duration));
  } catch(error) {notice(error.message);} finally {exporting=false;syncTransport();}
};
function stopMic(){
  micRequest++;micPending=false;mic.stop();captureMessage('Выберите источник');resetSignal();syncTransport();
}
// Enumerate inputs only after capture succeeds. Device IDs stay in this page.
async function listMicrophones(request){
  const devices=await navigator.mediaDevices.enumerateDevices?.().catch(()=>[]);
  if(request!==micRequest || !mic.active)return;
  const inputs=(devices??[]).filter(d=>d.kind==='audioinput' && d.deviceId);
  const select=$('mic-device');
  select.replaceChildren(...inputs.map((d,i)=>new Option(d.label || 'Микрофон '+(i+1),d.deviceId)));
  select.value=mic.deviceId;
  syncTransport();
}
async function connectInput(id,deviceId=''){
  if(mic.active || micPending){
    const same=inputKind===id;
    stopMic();
    if(same && !deviceId){captureMessage('Внешний звук отключён.');return;}
  }
  inputKind=id;
  const request=++micRequest;
  industrial.cancelScoreAction();syncOrchestra();
  stopPlayback();micPending=true;syncTransport();
  captureMessage(id==='mic'?'Подключаем микрофон…':'Выберите вкладку с музыкой и включите передачу звука.');
  try {
    if(await mic.start(id,deviceId) && request===micRequest){
      resetSignal();
      if(id==='mic')void listMicrophones(request);
    }
  } catch(error) {
    if(request===micRequest){
      const messages={NotAllowedError:'Подключение отменено или доступ закрыт.',InvalidStateError:'Вернитесь в студию и нажмите подключение ещё раз.'};
      const sourceFailed=id==='tab-audio' && (
        ['NotReadableError','AbortError'].includes(error.name) || /timeout starting video source/i.test(error.message)
      );
      captureMessage(sourceFailed?'Захват не начался. Повторите выбор вкладки с музыкой.':messages[error.name]??error.message);
    }
  } finally {if(request===micRequest){micPending=false;syncTransport();}}
};
for(const id of ['mic','tab-audio'])$(id).onclick=()=>connectInput(id);
$('mic-device').onchange=e=>connectInput('mic',e.target.value);
window.addEventListener('pagehide',()=>{stopPlayback();stopMic();});
$('effect').add(new Option('От соседа к соседу','neighbours'));
for(const [id,name] of Object.entries(modes))$('effect').add(new Option(name,id));
function syncEffectChoice(){
  const control=$('effect'),mode=conductor.mode;
  const auto=control.querySelector('[value=auto]');
  auto.textContent=state.shuffle?'Авто · '+modes[mode]:'Чередовать';
  control.value=state.neighbours?'neighbours':state.shuffle?'auto':mode;
  const strength=$('contourMix').closest('.setting-range');
  const strengthLabel=strength.querySelector('label'),cadence=$('cadence').closest('.setting-range');
  strengthLabel.textContent=state.neighbours?'Сила передачи':'Волны от нот';
  cadence.hidden=!state.shuffle;
  if(state.neighbours && strength.parentElement!==cadence.parentElement)cadence.after(strength);
  if(!state.neighbours && strength.parentElement===cadence.parentElement)$('nightTone').closest('.setting-range').after(strength);
  $('effect-hint').textContent=state.neighbours?'После ноты соседние травинки подхватывают цвет по очереди.':effectHint[mode]??'';
  $('cadence').disabled=!state.shuffle;
}
syncEffectChoice();
function selectEffect(id){
  followingLight=null;
  conductor.select(id);state.mode=id;syncEffectChoice();
  if(lastFeatures){lastFeatures.mode=id;lastFeatures.gain=1;}
  dirty=true;save();
}
$('effect').onchange=event=>{
  const value=event.target.value;
  state.neighbours=value==='neighbours';
  neighbourWave?.reset();refreshReceiveLevels();
  state.shuffle=value==='auto';
  selectEffect(state.neighbours?'taps':state.shuffle?conductor.mode:value);
};
$('next-effect').onclick=()=>varyLight();
for(const id of ['mapping','palette','color','camera']){
  $(id).value=state[id];
  $(id).oninput=()=>{state[id]=$(id).value;$('color-row').hidden=state.palette!=='color';dirty=true;};
  $(id).onchange=()=>{
    $(id).oninput();
  
    if(id==='camera'){if(winterActive())leaveWinter(true);fixedCamera=false;beginReframe();clearingBeatOrigin=player.scoreBeat;clearingCamera?.reset();previousClearingTake=-1;}
    if(id==='camera' && requestedView){
      const url=new URL(location.href);url.searchParams.set('view',state.camera);history.replaceState(null,'',url);
    }
    save();
  };
}
$('color-row').hidden=state.palette!=='color';

function syncCameraControls(){
  $('sky-roll').closest('label').hidden=$('camera').value!=='sky';
}
function syncSceneControls(){
  syncCameraControls();
  for(const id of ['effect','camera','palette'])showCurrent(id);
}
// Restoring the show is the only operation that resets light and camera together.
function resetPresentation(){
  const preset=presentationPreset;
  industrial.update('showProgram',null);
  program=null;stage=null;shotAnchor=null;walking=false;
  $('show-program').value='';
  fixedCamera=false;beginReframe();
  Object.assign(state,preset);
  $('camera').value=state.camera;$('solo').checked=state.solo;
  $('cadence').disabled=!state.shuffle;
  for(const id of ['light','contourMix','motion','cadence']){$(id).value=state[id];$(id).oninput();}
  selectEffect(preset.mode ?? 'spectrum');
  if(requestedView){const url=new URL(location.href);url.searchParams.set('view',state.camera);history.replaceState(null,'',url);}
  syncSceneControls();
}
$('reset-show').onclick=()=>{
  Object.assign(state,{mapping:'field',palette:'spectrum',color:'#79e5bc',neighbours:false});syncSeason();
  for(const id of ['mapping','palette','color'])$(id).value=state[id];
  $('color-row').hidden=true;
  $('nightTone').value=45;$('nightTone').oninput();
  state.skyRoll=false;$('sky-roll').checked=false;$('smoothness').value=75;$('smoothness').oninput();
  state.shotSeconds=0;state.flightIntensity='lively';$('travelRate').value=100;$('travelRate').oninput();syncFlightControl();
  speed=1;dwell=0;
  resetPresentation();
  $('reset-show').textContent='Базовый показ восстановлен';
  setTimeout(()=>{$('reset-show').textContent='Сбросить свет и камеру показа';},1800);
};
for(const panel of panels){
  panel.addEventListener('change',()=>{syncSceneControls();syncPresetIndicator();});
  panel.addEventListener('input',event=>{if(event.target.id!=='show-program')syncPresetIndicator();});
}
$('next-effect').addEventListener('click',syncSceneControls);
syncSceneControls();
for(const panel of panels)setupChoices(panel);
const tdDialog=$('td-dialog');
$('td-source-open').onclick=()=>{
  sourcePanel.hidePopover();
  tdDialog.showModal();
};
tdDialog.addEventListener('close',()=>sourceButton.focus({preventScroll:true}));
$('connect').onclick=()=>{
  if(output){output.close();return;}
  if(!route){reportOutput('Дождитесь загрузки сцены.',false,true);return;}
  endpoint=$('endpoint').value.trim();
  if(endpoint)connectOutput();
  else reportOutput('Введите адрес Web Server DAT.',false,true);
};
// The audio clock keeps running when the performer switches to TouchDesigner.
let backgroundTimer;
document.addEventListener('visibilitychange',()=>{
  renderQuality.reset();fpsStart=null;drawnFrames=0;renderFps=null;
  $('graphics-fps').textContent='— FPS';
  lastFrame=performance.now();
  clearInterval(backgroundTimer);
  if (document.hidden) backgroundTimer=setInterval(()=>{
    if (!stageCanvas.inert && output && (player.playing || mic.active)) update(performance.now());
  },250);
});
industrial.seek(0);
document.body.classList.add('transport-ready');
syncTransport();
performance.mark('music:transport-ready');
function nextPaint(){
  if(document.hidden)return Promise.resolve();
  return new Promise(resolve=>{
    const frame=requestAnimationFrame(()=>{cleanup();setTimeout(resolve,0);});
    function cleanup(){document.removeEventListener('visibilitychange',onVisibility);}
    function onVisibility(){if(document.hidden){cancelAnimationFrame(frame);cleanup();resolve();}}
    document.addEventListener('visibilitychange',onVisibility);
  });
}
function yieldStartup(){
  return globalThis.scheduler?.yield?.() ?? new Promise(resolve=>setTimeout(resolve,0));
}
async function openScene(){
  const ambientScale=.46*2**(-4/3);
  try{
    await nextPaint();
    performance.mark('music:world-start');
    world=await prepareForestWorld(yieldStartup);ground=world.ground;
    performance.mark('music:world-end');
    $('loading').textContent='Готовим свет…';
    await nextPaint();
    performance.mark('music:setup-start');
    for(const site of world.sites.values()){
      site.score=createSpectrumField(site.registry);
      await yieldStartup();
    }
    world.speakers=placeForestSpeakers(world);
    performance.mark('music:scene-start');
    view=createScene($('forest'),{beforeSceneRender:()=>snowCover?.updateLight(),onDispose:()=>snowCover?.dispose(),compactRender:phoneRender,initialPixelRatio:renderQuality.initialRatio,immersiveLens:true,focusLens:true,softCrowns:true,ambientScale,nightNatureReturn:2.75,sampleGround:ground,createBackdrop:(scene,sampleGround,skylight)=>{return woodland=woodlandBackdrop(scene,sampleGround,world.sites,world.index,()=>player.playing || mic.active?levels.energy:0,skylight,()=>state.nightTone/100,world.descriptors,()=>player.playing || mic.active?lastFeatures?.vision?.roles:null,phoneRender);},spillScale:.05,spillReach:.4,
      configureFibres:params=>configureMusicFibres(params,{live:true,emissionGain:fibreEmissionGain,bounce:woodland.bounce,bind:writer=>profileWriters.push(writer)})});
    performance.mark('music:scene-end');
    applyGraphicsQuality();
    worldRGB=new Uint8Array(world.registry.length*3);worldProfile=new Float32Array(world.registry.length*4);
    owner.setRegistry(world.registry);lease=owner.claimDemo(world.registry);
    selectScene(state.scene);
    view.setMode('demo');view.setDemoPose(pose);
    performance.mark('music:terrain-start');
    view.setTerrain({seed:world.project.seed,terrain:world.project.world.terrain},{refreshProject:false});
    performance.mark('music:terrain-end');
    await yieldStartup();
    performance.mark('music:project-start');
    view.setProject(world.project);
    performance.mark('music:project-end');
    await yieldStartup();
    performance.mark('music:nature-start');
    view.setWorld([...world.descriptors,...clearingShrubs(world)]);
    snowCover=createSnowCover(view,ground,phoneRender,world);
    syncSeason();
    performance.mark('music:nature-end');
    await yieldStartup();
    performance.mark('music:compile-start');
    await view.compileShaders();
    performance.mark('music:compile-end');
    await yieldStartup();
    illuminate(0,false);
    performance.mark('music:render-start');
    update(performance.now());
    if(!route)throw Error('Не удалось показать сцену. Обновите страницу.');
    if(document.hidden)view.render();
    performance.mark('music:render-end');
    await nextPaint();
    $('loading').hidden=true;
    stageCanvas.inert=false;
    document.body.classList.remove('opening');
    reveal();
    performance.mark('music:reveal');
    lastFrame=-Infinity;fpsStart=null;drawnFrames=0;
    sceneReady=true;$('holiday-mode').disabled=false;
    if(!comparison && !pendingPlayback && !player.playing && !mic.active && !micPending)void startPlayback(true);
  }catch(error){
    console.error(error);route=null;
    document.body.classList.add('opening-error');
    $('loading').textContent=document.documentElement.lang==='en'?'Could not open the scene. Reload the page.':'Не удалось открыть сцену. Обновите страницу.';
  }
}
if(!comparison && !presentation && !requestedScene && !requestedView)changeProgram(undefined,true);
else $('show-program').value='';
const openingControls=currentWinterControls();
const ordinaryControls=Object.fromEntries(Object.keys(winterPreset).map(key=>[key,openingControls[key]]));
requestAnimationFrame(frame);
void openScene();
