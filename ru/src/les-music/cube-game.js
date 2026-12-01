import {cubePhrase,lanes,steps,readCubeLoop} from './cube-score.js';
import {createMantraOutput} from './mantra-audio-output.js';
import {mantraStorageKey,restoreMantraComposition} from './mantra-composition.js';
import {quiet,readSpectrum} from './spectrum.js?v=native-waves';

const names=['Кристаллы','Клавиши','Солист','Хор'];
const keys=['KeyA','KeyS','KeyD','KeyF'];
const colors=['#8de6da','#ffc888','#baa9ff','#88bdfc'];
const horizon=12,gate=.26;
export function createCubeGame({onEnter,onExit,getSettings,getVolume}){
  const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./mantra.css',import.meta.url);document.head.append(css);
  const entry=document.querySelector('#mantra-open'),panel=document.createElement('dialog');
  panel.className='mantra-panel cube-panel';panel.setAttribute('aria-label','Орбита кубиков');
  panel.innerHTML=`<header class="mantra-head"></header><div class="cube-toolbar"><strong>Орбита кубиков</strong><button class="cube-loop" aria-pressed="false" title="Повторять эту фразу (L)">↻ Петля</button><button class="mantra-exit" aria-label="Закрыть игру">×</button></div>
    <div class="cube-field"><canvas aria-hidden="true"></canvas><div class="cube-lanes"></div></div>
    <div class="cube-help">Нажмите впереди, чтобы добавить кубик. Нажмите на кубик, чтобы изменить ноту.</div>`;
  document.body.append(panel);
  const field=panel.querySelector('.cube-field'),canvas=field.querySelector('canvas'),g=canvas.getContext('2d');
  const buttons=names.map((name,i)=>{
    const b=document.createElement('button');b.type='button';b.textContent='ASDF'[i]+' · '+name;b.style.setProperty('--lane',colors[i]);
    b.title='Shift + '+ 'ASDF'[i]+' — изменить ближайшую ноту';b.setAttribute('aria-label',name+' — добавить следующий кубик');field.querySelector('.cube-lanes').append(b);return b;
  });
  const repeat=panel.querySelector('.cube-loop');
  let context,output,active=false,read=quiet,frame=0,timer,start,interval,last,settings,hover,legacy,frozen=null;
  const phrases=new Map(),storage='les-cube-loop-v1';
  function load(key){try{return JSON.parse(localStorage.getItem(key));}catch{return null;}}
  frozen=readCubeLoop(load(storage));
  function persist(){try{localStorage.setItem(storage,JSON.stringify(frozen));}catch{}}
  function phrase(step){
    if(frozen)return frozen;
    const cycle=Math.floor(step/steps);
    if(!phrases.has(cycle))phrases.set(cycle,cubePhrase(settings,cycle));
    return phrases.get(cycle);
  }
  const clock=()=> (context.currentTime-start)/interval;
  function edit(lane,step){
    if(!active)return;
    step=Math.max(last+1,step);
    const grid=phrase(step),slot=(step%steps)*lanes+lane;
    const pitches=Array.from(new Set(cubePhrase(settings,0).filter(Boolean))).sort((a,b)=>a-b);
    if(!pitches.length)pitches.push(50,57,62,69);
    const old=grid[slot],index=pitches.indexOf(old);
    grid[slot]=old?pitches[(index+1)%pitches.length]:pitches[Math.floor((3-lane)*(pitches.length-1)/3)];
    if(frozen)persist();
  }
  function toggle(){
    const cycle=Math.floor(Math.max(0,clock())/steps);
    if(frozen){const current=[...frozen];frozen=null;phrases.clear();phrases.set(cycle,current);}
    else frozen=[...phrase(cycle*steps)];
    repeat.setAttribute('aria-pressed',String(!!frozen));persist();
  }
  function play(lane,midi,t){
    const oscillator=context.createOscillator(),gain=context.createGain(),pan=context.createStereoPanner();
    pan.pan.value=[.52,-.42,-.12,.22][lane];
    const length=[.8,.56,.72,1.12][lane];
    oscillator.type=['sine','triangle','sine','triangle'][lane];
    oscillator.frequency.value=440*2**((midi-69)/12);
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime([.075,.068,.084,.043][lane],t+[.008,.014,.052,.13][lane]);
    gain.gain.exponentialRampToValueAtTime(.0001,t+length);
    oscillator.connect(gain);gain.connect(pan).connect(output.input);
    const partial=context.createOscillator(),blend=context.createGain();
    partial.frequency.value=oscillator.frequency.value*[2.71,2,1.003,.997][lane];
    blend.gain.setValueAtTime([.26,.19,.31,.52][lane],t);
    blend.gain.exponentialRampToValueAtTime(.018,t+length*[.36,.55,.92,1][lane]);
    partial.connect(blend).connect(gain);partial.start(t);partial.stop(t+length);
    partial.onended=()=>{partial.disconnect();blend.disconnect();};
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();pan.disconnect();};
    oscillator.start(t);oscillator.stop(t+length+.01);
  }
  function locate(e){
    const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width;
    return {lane:Math.min(3,Math.max(0,Math.floor((e.clientY-r.top)*lanes/r.height))),
      step:Math.max(last+1,Math.round(clock()+(x-gate)*horizon/(1-gate)))};
  }
  canvas.onpointermove=e=>{hover=locate(e);};canvas.onpointerleave=()=>hover=null;
  canvas.onpointerdown=e=>{const target=locate(e);edit(target.lane,target.step);};
  buttons.forEach((b,i)=>b.onclick=()=>edit(i,Math.ceil(clock())+3));
  repeat.onclick=toggle;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function schedule(){
    if(!active)return;
    const now=clock();
    const until=Math.floor(now+.10/interval);
    for(let s=Math.max(last+1,Math.ceil(now-.12/interval));s<=until;s++){
      const grid=phrase(s);for(let l=0;l<lanes;l++){const n=grid[s%steps*lanes+l];if(n)play(l,n,Math.max(context.currentTime,start+s*interval));}
    }
    last=Math.max(last,until);
  }
  function draw(){
    if(!active)return;
    const now=clock(),from=Math.max(0,Math.floor(now)-3);
    for(const k of phrases.keys())if(k<Math.floor(from/steps))phrases.delete(k);
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,2);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
    const stride=w*(1-gate)/horizon,r=Math.min(15,stride*.38,h/27);
    const visual=reduced.matches?Math.floor(now*2)/2:now;
    function diamond(x,y,points,fill){
      g.beginPath();points.forEach(([a,b],i)=>i?g.lineTo(x+a*r,y+b*r):g.moveTo(x+a*r,y+b*r));g.closePath();g.fillStyle=fill;g.fill();
    }
    for(let l=0;l<lanes;l++){
      const baseline=h*(l+.5)/lanes;
      g.fillStyle=colors[l];g.globalAlpha=.22;g.fillRect(w*gate,baseline,w*(1-gate),1);g.globalAlpha=1;
      for(let s=from;s<=now+horizon+1;s++){
        const n=phrase(s)[s%steps*lanes+l],preview=hover?.lane===l&&hover.step===s;
        if(!n&&!preview)continue;
        const x=w*gate+(s-visual)*stride;
        const y=baseline+(n?Math.min(1,Math.max(-1,(68-n)/24))*h/32:0);
        if(x<w*.16)continue;
        g.globalAlpha=n?(s<now?Math.max(.15,1-(now-s)*.4):1):.28;
        diamond(x,y,[[-1,-.4],[0,-1],[1,-.4],[0,.2]],colors[l]);
        diamond(x,y,[[-1,-.4],[0,.2],[0,1.3],[-1,.7]],colors[l]);
        diamond(x,y,[[0,.2],[1,-.4],[1,.7],[0,1.3]],colors[l]);
        diamond(x,y,[[-1,-.4],[0,.2],[0,1.3],[-1,.7]],'#10212c55');
        diamond(x,y,[[0,.2],[1,-.4],[1,.7],[0,1.3]],'#09142199');g.globalAlpha=1;
        if(n&&s<=now&&now-s<.55){g.strokeStyle=colors[l];g.beginPath();g.arc(w*gate,y,r*(1.55+(reduced.matches?0:now-s)),0,Math.PI*2);g.stroke();}
      }
    }
    g.fillStyle='#e6fff0';g.fillRect(w*gate,0,1.5,h);frame=requestAnimationFrame(draw);
  }
  function exit(){
    if(!active)return;active=false;cancelAnimationFrame(frame);clearInterval(timer);hover=null;phrases.clear();read=quiet;
    if(output)void output.close();else if(context)void context.close();output=null;context=null;
    panel.close();document.body.classList.remove('mantra-active');onExit();entry.focus();
  }
  entry.onclick=async()=>{
    if(active)return;
    try{
      active=true;context=new AudioContext();const current=context;await current.resume();if(context!==current)return;
      const analyser=context.createAnalyser();output=createMantraOutput(context,analyser);output.volume.gain.value=getVolume();read=readSpectrum(analyser,context.sampleRate);
      settings=getSettings().cosmic;interval=30/(getSettings().bpm||60);last=-1;start=context.currentTime+interval*2;
      onEnter();document.body.classList.add('mantra-active');panel.showModal();repeat.setAttribute('aria-pressed',String(!!frozen));schedule();timer=setInterval(schedule,35);draw();
    }catch{exit();document.querySelector('#notice').textContent='Не удалось открыть игру со звуком';}
  };
  panel.onkeydown=e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    const lane=keys.indexOf(e.code);
    if(lane<0&&e.code!=='KeyL')return;
    e.preventDefault();e.stopPropagation();if(e.repeat)return;
    if(lane<0){toggle();return;}
    if(!e.shiftKey){buttons[lane].click();return;}
    const first=Math.max(last+1,0);
    let next=first;
    while(next<first+steps && !phrase(next)[next%steps*lanes+lane])next++;
    edit(lane,next===first+steps?first:next);
  };
  panel.querySelector('.mantra-exit').onclick=exit;panel.oncancel=e=>{e.preventDefault();exit();};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)exit();});window.addEventListener('pagehide',exit);
  return {get active(){return active;},analyse:()=>read(),exit,
    snapshot(){return {...restoreMantraComposition(legacy??load(mantraStorageKey),getSettings()),cubeLoop:frozen?.slice()??null};},
    restore(saved){legacy=restoreMantraComposition(saved,getSettings());try{localStorage.setItem(mantraStorageKey,JSON.stringify(legacy));}catch{}frozen=readCubeLoop(saved?.cubeLoop);persist();}};
}
