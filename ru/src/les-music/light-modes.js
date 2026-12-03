// The coordinates describe installation addresses, not texels on a rectangular screen.
export const modes={
  bloom:'Рассыпание', spectrum:'Спектр', tide:'Прилив', rings:'Круги', chase:'Бегущая лента',
  fireflies:'Светляки', banks:'Перекличка', peaks:'Вершины', trail:'Шлейф по волокну',
  voices:'Два голоса', taps:'Короткие штрихи', swell:'Волна по поляне',
};
const ids=Object.keys(modes);
const unit=x=>Math.max(0,Math.min(1,x));
const fraction=x=>x-Math.floor(x);
const pulse=(x,width)=>unit(1-Math.abs(fraction(x+.5)-.5)/width)**2;
export function lightRandom(seed){
  let state=seed>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
export function createConductor(initial='spectrum',random=Math.random,choices=ids) {
  let mode=initial,seen=new Set([mode]),held=0,transition=null,preferred=null;
  let clock=0,age=4,beat=0,interval=.55,fluxFloor=.016,energyMean=.05,quietTime=0,dark=false;
  let notePosition=.5,attackLevel=0;
  const previous=new Float32Array(12);
  const signal={clock:0,age,beat,interval,onset:false,bass:0,high:0,level:0,gain:1,mode};
  function choose() {
    let pool=choices.filter(id=>id!==mode && !seen.has(id));
    if(!pool.length){seen=new Set([mode]);pool=choices.filter(id=>id!==mode);}
    const weights=pool.map(id=>{
      if(['chase','rings','banks'].includes(id))return .25+3*signal.bass+Math.max(0,1-interval);
      if(['fireflies','peaks'].includes(id))return .35+3*signal.high;
      if(['tide','trail'].includes(id))return .45+2*(1-unit(signal.level));
      return 1;
    });
    let choice=random()*weights.reduce((a,b)=>a+b,0);
    return pool.find((_,i)=>(choice-=weights[i])<=0) ?? pool.at(-1);
  }
  function select(id){if(!Object.hasOwn(modes,id))return;mode=id;seen.add(id);held=0;transition=null;signal.mode=id;signal.gain=dark?0:1;}
  return {
    get mode(){return mode;},select,
    next(shuffle){select(shuffle?choose():ids[(ids.indexOf(mode)+1)%ids.length]);return mode;},
    tick(input,dt,shuffle,scoreCue,scored=false,cadence=null){
      const step=Math.max(0,dt);
      clock+=step;age+=step;
      let flux=0,peak=0;
      input.bands.forEach((v,i)=>{flux+=Math.max(0,v-previous[i]);peak=Math.max(peak,v);previous[i]=v;});
      flux/=input.bands.length;
      const strength=Math.max(input.energy,peak);
      // Hysteresis and a short hold reject room noise between notes.
      if(strength>.025){dark=false;quietTime=0;}
      else if(strength<.014){quietTime+=step;if(quietTime>=.16)dark=true;}
      const onset=!dark && age>.21 && flux>Math.max(.010,fluxFloor*1.7);
      const accent=onset && flux>Math.max(.018,fluxFloor*2.4) && strength>=energyMean*.9;
      if(onset){if(age<2)interval=.65*interval+.35*age;age=0;beat++;}
      if(onset)attackLevel=strength;
      let mass=0,moment=0;
      for(let i=3;i<=8;i++){const power=input.bands[i]**2;mass+=power;moment+=power*(i-3)/5;}
      if(mass>.001)notePosition+=(moment/mass-notePosition)*(-Math.expm1(-step/.28));
      fluxFloor+=(flux-fluxFloor)*(1-Math.exp(-step/.9));
      energyMean+=(strength-energyMean)*(1-Math.exp(-step/2.7));
      Object.assign(signal,{accent,notePosition,attackLevel,clock,age,beat,interval,onset,bass:input.bass,high:Math.max(...input.bands.slice(7)),level:strength});
      if(!shuffle){transition=null;preferred=null;}
      if(!dark)held+=step;
      if(shuffle && scoreCue && scoreCue!==mode)preferred=scoreCue;
      if(cadence!==null && shuffle && !dark && !transition && held>=cadence &&
        (scored ? preferred && preferred!==mode : onset || held>=cadence+.6)){
        transition=preferred && preferred!==mode ? preferred : choose();
        preferred=null;
      }
      if(cadence===null && shuffle && scoreCue && scoreCue!==mode){transition=scoreCue;}
      if(cadence===null && shuffle && !scored && !transition && held>=9 && (onset || strength<energyMean*.38 || held>=22)){
        transition=choose();
      }
      if(transition)select(transition);
      signal.mode=mode;signal.fade=1;signal.gain=dark?0:1;
      return signal;
    },
  };
}

export function patternLevel(mode,u,point,band,features) {
  const {age,beat,interval,clock,level,bass,high}=features;
  const body=.26*level+.95*band;
  switch(mode){
    case 'bloom':return .07*body;
    case 'voices': {
      const center=.13+.5*(features.notePosition??.5);
      const first=unit(1-Math.abs(u-center)*6);
      const answer=unit(1-Math.abs(u-center-.23)*8);
      return first*(.28*level+band)+answer*(.32*level+.8*high);
    }
    case 'taps': {
      const slot=(beat*3+point.stripBank*2)%7;
      const mark=unit(1-Math.abs(point.coords.strip*7-slot-.5)*1.8);
      return mark*(features.attackLevel??level)*unit(1-age/.23)**2*2.4;
    }
    case 'swell': {
      // Signed distance to a parallel crest, in installation metres. Time drives
      // travel continuously; a new note brightens the water without resetting it.
      const d=(fraction((clock*1.18-point.swellMetres)/8+.5)-.5)*8;
      const t=unit(1-Math.abs(d)/(d<0?.65:2.55));
      return t*t*(3-2*t)*(.50*level+.34*bass);
    }
    case 'tide': {
      const edge=.5+.52*Math.sin(clock*.63+.22*Math.sin(clock*.21));
      return body*unit((edge-u)*8+.3);
    }
    case 'rings': {
      const r=point.radii[beat%3],front=age/(.6+interval*.5);
      const wave=unit(1-Math.abs(r-front)*5.4);
      const echo=unit(1-Math.abs(r-front+.28)*8);
      return (.35*level+.95*bass+.4*band)*(wave*wave+.32*echo*echo);
    }
    case 'chase':return (level+.6*band)*pulse((point.contour??point.coords.strip)-clock/(1.15+interval),.18);
    case 'fireflies':{
      const seed=fraction(point.grain*13+beat*.381966);
      return seed<.09 ? (.5*(features.attackLevel??level)+band+.45*high)*Math.exp(-age/.85) : 0;
    }
    case 'banks':return body*((point.stripBank+beat)%2===0?1:.025)*Math.exp(-age/Math.max(.26,interval));
    case 'peaks':return unit((band*1.6+.25*level-point.row)*7)*(.3+.7*band);
    default:return body;
  }
}
