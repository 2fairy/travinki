const body=document.body;
const root=document.documentElement;
const forest=document.getElementById('forest');
const settings=document.getElementById('settings');
const fullscreenButton=document.getElementById('stage-full');
const nativeFull=()=>document.fullscreenElement || document.webkitFullscreenElement;
const usePrefix=!root.requestFullscreen && root.webkitRequestFullscreen && document.webkitFullscreenEnabled!==false;
const canRequest=Boolean((document.fullscreenEnabled && root.requestFullscreen) || usePrefix);
const standalone=matchMedia('(display-mode: standalone)').matches || navigator.standalone===true;
let cleanOnly=!canRequest && !standalone;
let timer=0,busy=false,immersive=false,touch=null;

function showHomeScreenTip(){
  if(!cleanOnly || !/iPhone|iPod/.test(navigator.userAgent) || document.getElementById('home-screen-tip'))return;
  const hint=document.createElement('p');
  hint.className='setting-hint';hint.id='home-screen-tip';
  hint.textContent='Без панелей Safari: «Поделиться» → «На экран „Домой“». Откройте студию с её значка.';
  document.getElementById('summary-toggle').closest('label').after(hint);
  fullscreenButton.setAttribute('aria-describedby',hint.id);
}

function hide(){
  clearTimeout(timer);
  body.classList.add('ui-idle');
}
function reveal(){
  body.classList.remove('ui-idle');
  clearTimeout(timer);
  timer=setTimeout(()=>{
    if(!immersive && body.classList.contains('opening'))return;
    if(document.querySelector(':popover-open,dialog[open],.transport :active,.stage-control:active'))return;
    if(document.querySelector('.transport :focus-visible,.scene-edge:focus-visible,#show-summary:focus-visible,.stage-control:focus-visible'))return;
    hide();
  },immersive?1600:2600);
}
function labelFullscreen(){
  const label=immersive?(cleanOnly?'Выйти из чистого просмотра':'Выйти из полного экрана'):
    (cleanOnly?'Чистый просмотр':'На весь экран');
  fullscreenButton.setAttribute('aria-pressed',String(immersive));
  fullscreenButton.setAttribute('aria-label',label);fullscreenButton.title=label;
  fullscreenButton.querySelector('use').setAttribute('href',immersive?'#i-collapse':'#i-expand');
}
function setImmersive(active){
  if(immersive===active)return;
  immersive=active;
  body.classList.toggle('immersive',active);labelFullscreen();
  if(active){
    hide();
    for(const panel of document.querySelectorAll(':popover-open'))panel.hidePopover();
    forest.focus({preventScroll:true});
  }else reveal();
}
async function toggle(){
  if(busy)return;
  busy=true;
  try{
    if(immersive){
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(document.webkitFullscreenElement)await document.webkitExitFullscreen();
      setImmersive(false);
    }else{
      // The first paint is already clean, including during a native transition.
      setImmersive(true);
      if(document.fullscreenEnabled && root.requestFullscreen)await root.requestFullscreen({navigationUI:'hide'});
      else if(usePrefix)await root.webkitRequestFullscreen();
    }
  }catch{
    // A denied native request can still show the clean viewport in this tab.
    if(!nativeFull() && immersive){cleanOnly=!standalone;labelFullscreen();showHomeScreenTip();hide();}
  }finally{busy=false;}
}

labelFullscreen();showHomeScreenTip();
fullscreenButton.addEventListener('click',toggle);
for(const event of ['fullscreenchange','webkitfullscreenchange']){
  document.addEventListener(event,()=>setImmersive(Boolean(nativeFull())));
}
// Observe single-finger navigation without claiming pointers from the camera.
// A second finger gives the gesture to the camera without waking the overlay.
window.addEventListener('pointerdown',e=>{
  if(immersive && e.target===forest && e.pointerType==='touch'){
    if(e.isPrimary)touch={id:e.pointerId,x:e.clientX,y:e.clientY};
    else touch=null;
  }else reveal();
},{passive:true});
window.addEventListener('pointermove',e=>{
  if(touch && e.pointerId===touch.id && Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>6)reveal();
  if(e.pointerType==='mouse' && (e.movementX || e.movementY))reveal();
},{passive:true});
window.addEventListener('pointerup',e=>{
  if(touch?.id===e.pointerId || !immersive || !body.classList.contains('ui-idle'))reveal();
  touch=null;
},{passive:true});
window.addEventListener('pointercancel',()=>{touch=null;},{passive:true});
window.addEventListener('wheel',reveal,{passive:true});
window.addEventListener('focusin',event=>{
  if(event.target!==forest && !(immersive && body.classList.contains('ui-idle')))reveal();
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && immersive && !nativeFull())setImmersive(false);
  else reveal();
});
function passiveWake(){
  // Closing the drawer, returning focus or finishing audio startup must not
  // reveal the UI in the same frame that the fullscreen control hides it.
  if(!immersive || !body.classList.contains('ui-idle'))reveal();
}
window.addEventListener('les:show-controls',passiveWake);
for(const panel of [settings,document.getElementById('audio-sources'),document.getElementById('show-log')])panel.addEventListener('toggle',passiveWake);
document.getElementById('td-dialog').addEventListener('close',passiveWake);
document.getElementById('line-scope').addEventListener('close',reveal);
reveal();
