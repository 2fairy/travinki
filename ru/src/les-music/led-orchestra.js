import {instrumentGroup,listenerSpace} from './tree-orchestra.js';

// Registry order follows fabrication order. Each authored contour numbers its
// strips from zero, including contours that cross an electrical object boundary.
export function createLedLayout(points){
  if(!points.length)return [];
  const strips=new Map();
  for(const point of points){
    const key=point.p.stripId??point.p.objectId;
    if(!strips.has(key))strips.set(key,[]);
    strips.get(key).push(point);
  }
  const paths=[];
  let previousIndex=-1,previousCount=0;
  for(const run of strips.values()){
    run.sort((a,b)=>a.p.address-b.p.address);
    const tag=run[0].p.groups?.find(g=>g.startsWith('music-contour/'))?.split('/');
    const index=Number(tag?.[1]),count=Number(tag?.[2]);
    if(index>0 && index===previousIndex+1 && count===previousCount)paths.at(-1).push(...run);
    else paths.push(run);
    previousIndex=index;previousCount=count;
  }
  // A small installation still has three playable sections. Split a single
  // continuous line, never connect the end of one figure to an unrelated one.
  while(paths.length<3){
    const longest=paths.reduce((a,b)=>a.length>b.length?a:b);
    if(longest.length<2)break;
    paths.splice(paths.indexOf(longest)+1,0,longest.splice(Math.ceil(longest.length/2)));
  }
  const banks=[[],[],[]];
  for(const [index,path] of paths.entries()){
    const bank=Math.floor(3*index/paths.length);
    let length=0;
    for(let i=0;i<path.length;i++){
      const point=path[i];
      if(i){
        const a=path[i-1].p.position,b=point.p.position;
        length+=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
      }
      point.ledPosition=length;
      point.ledBank=bank;
    }
    for(const point of path)point.ledPosition/=length||1;
    banks[bank].push(...path);
  }
  return banks.map(bank=>bank[Math.floor(bank.length/2)]?.p.position??points[0].p.position);
}

export function ledStereo(centres,seed,eye,target){
  if(!centres.length)return null;
  return [0,1,2].flatMap(voice=>{
    const source=centres[(voice+seed%3)%3],g=listenerSpace(eye,target,source);
    return [g.left,g.right];
  });
}

export function createLedPhrases(){
  const notes=[[],[],[]];
  return {
    clear(){for(const bank of notes)bank.length=0;},
    strike(e){
      const group=e.group??instrumentGroup(e.type),bank=notes[(group+e.seed%3)%3];
      if(bank.length===2)bank.shift();
      const duration=e.duration??(e.type==='drone'?2.08:[1.20,1.52,.54][group]);
      bank.push({start:e.audioTime,duration,group,kind:e.kind,hz:e.hz,level:Math.min(1,Math.sqrt(e.level*4)),
        origin:.12+.58*((Math.log2(Math.max(1,e.hz))* .37+e.seed*.019)%1)});
    },
    frame(time){
      return notes.map(bank=>bank.filter(n=>time>=n.start && time<n.start+n.duration)
        .map(n=>({...n,phase:(time-n.start)/n.duration})));
    }
  };
}

export function noteBrightness(notes,position,grain){
  let peak=0;
  for(const n of notes){
    const distance=Math.abs(position-n.origin);
    const front=n.phase**.75*[.90,.76,.30][n.group];
    const s=distance-front;
    const width=[.22,.075,.045][n.group]*(s>0?.65:1.9);
    const crest=Math.max(0,1-Math.abs(s)/width);
    const tail=Math.max(0,(n.phase-.42)/.58);
    const survival=Math.min(1,Math.max(0,(grain+.18-tail)*6));
    peak=Math.max(peak,n.level*crest*crest*(1-n.phase**4)*survival);
  }
  return peak;
}
