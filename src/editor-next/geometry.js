import {motifRoute} from './patterns.js';
import {physicalCellRoute} from '../physical-layout.js';
import {UNIT,SITE,growSiteTo} from './site.js';
const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
// Light geometry is authored in local coordinates. Rotation changes its placement,
// never the ordering or physical address of a diode. Natural objects keep their
// existing, independent rotation in the forest renderer.
export function localToWorld(o,[x,y]){const a=o.solid?0:(o.rotation||0),c=Math.cos(a),s=Math.sin(a);return [o.cx+x*c-y*s,o.cy+x*s+y*c]}
export function worldToLocal(o,[x,y]){const a=o.solid?0:(o.rotation||0),c=Math.cos(a),s=Math.sin(a),dx=x-o.cx,dy=y-o.cy;return [dx*c+dy*s,-dx*s+dy*c]}
export function length(p){return p.slice(1).reduce((sum,q,i)=>sum+distance(q,p[i]),0)}
export const MIN_SPACING=5;
export function sample(p,count,density=null){if(p.length<2)return Array.from({length:count},()=>[...(p[0]||[0,0])]);const ds=[0];for(let i=1;i<p.length;i++)ds.push(ds[i-1]+distance(p[i],p[i-1]));let j=1;return Array.from({length:count},(_,i)=>{let d=ds.at(-1)*i/Math.max(1,count-1);if(density){const a=ds.at(-1)*density.from,b=ds.at(-1)*density.to,w=density.weight,q=(a+(b-a)*w+ds.at(-1)-b)*i/Math.max(1,count-1);d=q<a?q:q<a+(b-a)*w?a+(q-a)/w:b+q-a-(b-a)*w;}while(j<ds.length-1&&ds[j]<d)j++;const t=(d-ds[j-1])/(ds[j]-ds[j-1]||1);return p[j].map((v,k)=>p[j-1][k]+t*(v-p[j-1][k]))})}
function routePrefix(path,budget){const out=[path[0]];let left=budget;for(let i=1;i<path.length&&left>0;i++){const d=distance(path[i-1],path[i]);if(d<=left){out.push(path[i]);left-=d;}else{const t=left/d;out.push(path[i-1].map((v,k)=>v+(path[i][k]-v)*t));break;}}return out;}
export function rawRoute(o){const p=organicRoute(o,baseRoute(o));return o.flipX||o.flipY?p.map(([x,y])=>[o.flipX?-x:x,o.flipY?-y:y]):p;}
function organicRoute(o,base){
 const strength=Number(o.wildness)||0;if(o.solid||strength<=0||base.length<2)return base;
 // Subdivide the authored path before bending it. Anchors remain editable and
 // physical addresses are assigned only later, when the route is sampled.
 const interval=Math.max(14,length(base)/1800),route=[base[0]];
 for(let i=1;i<base.length;i++){const a=base[i-1],b=base[i],parts=Math.max(1,Math.ceil(distance(a,b)/interval));for(let j=1;j<=parts;j++){const t=j/parts;route.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}}
 const closed=distance(route[0],route.at(-1))<1e-5,arc=[0];for(let i=1;i<route.length;i++)arc.push(arc[i-1]+distance(route[i-1],route[i]));
 const total=arc.at(-1),seed=[...(o.id||o.kind||'light')].reduce((n,c)=>Math.imul(n^c.charCodeAt(0),16777619)>>>0,2166136261);
 const random=(index,octave)=>{let n=(seed+Math.imul(index,374761393)+Math.imul(octave,668265263))|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/2147483647-1;};
 const noise=(s,wavelength,octave)=>{const cells=closed?Math.max(3,Math.round(total/wavelength)):0,u=closed?s/total*cells:s/wavelength,k=Math.floor(u),t=u-k,v=t*t*(3-2*t);return random(cells?(k%cells+cells)%cells:k,octave)*(1-v)+random(cells?((k+1)%cells+cells)%cells:k+1,octave)*v;};
 const amplitude=Math.min(24,Math.max(7,Math.min(o.w,o.h)*.085))*Math.min(100,strength)/100,last=route.length-1;
 const result=route.map((p,i)=>{
  const previous=route[i===0&&closed?last-1:Math.max(0,i-1)],next=route[i===last&&closed?1:Math.min(last,i+1)],dx=next[0]-previous[0],dy=next[1]-previous[1],size=Math.hypot(dx,dy)||1;
  const edge=closed?1:Math.min(1,arc[i]/55,(total-arc[i])/55),taper=edge*edge*(3-2*edge),offset=amplitude*taper*(noise(arc[i],90,0)*.72+noise(arc[i],39,1)*.28);
  return [p[0]-dy/size*offset,p[1]+dx/size*offset];
 });
 if(closed)result[last]=[...result[0]];
 return result;
}
// Trim each side of a corner by at most 45% of its shorter neighbour. This
// leaves room for adjacent corners and keeps the authored nodes unchanged.
export function roundedPath(nodes,amount=0){
 if(!amount||nodes.length<3)return nodes;
 const result=[nodes[0]],strength=clamp(amount,0,100)/100;
 for(let i=1;i<nodes.length-1;i++){
  const a=nodes[i-1],b=nodes[i],c=nodes[i+1],incoming=distance(a,b),outgoing=distance(b,c);
  if(incoming<1e-7||outgoing<1e-7){result.push(b);continue;}
  const ux=(b[0]-a[0])/incoming,uy=(b[1]-a[1])/incoming,vx=(c[0]-b[0])/outgoing,vy=(c[1]-b[1])/outgoing;
  if(Math.abs(ux*vy-uy*vx)<1e-4||ux*vx+uy*vy<-.999){result.push(b);continue;}
  const trim=Math.min(incoming,outgoing)*.45*strength,start=[b[0]-ux*trim,b[1]-uy*trim],end=[b[0]+vx*trim,b[1]+vy*trim];
  result.push(start);
  const segments=clamp(Math.ceil(trim/12),8,32);
  for(let j=1;j<=segments;j++){const t=j/segments,u=1-t;result.push([u*u*start[0]+2*u*t*b[0]+t*t*end[0],u*u*start[1]+2*u*t*b[1]+t*t*end[1]]);}
 }
 result.push(nodes.at(-1));return result;
}
function baseRoute(o){
 if(o.kind==='motif')return motifRoute(o.motif,o).map(([x,y])=>[x*o.w,y*o.h]);
 if(['circle','square','polygon','spiral'].includes(o.kind))return layeredRoute(o);
 if(o.kind==='carpet'){const p=physicalCellRoute({cells:[{x:0,y:0,pattern:o.pattern,patternScale:o.patternScale}]},0);return p.map(p=>[p.x*o.w,p.y*o.h])}
 if(o.kind==='wave')return Array.from({length:401},(_,i)=>{const t=i/400;return [(t-.5)*o.w,Math.sin(t*TAU*o.cycles)*o.h/2]});
 const nodes=(o.nodes||[[-.5,0],[.5,0]]).map(([x,y])=>[x*o.w,y*o.h]);
 return o.kind==='path'?roundedPath(nodes,o.cornerRound||0):nodes;
}
function layeredRoute(o){
 const sides=['circle','spiral'].includes(o.kind)?96:o.kind==='square'?4:Math.max(3,Math.min(32,o.sides||5));
 const layers=Math.max(1,Math.min(8,o.layers||1)),mode=o.kind==='spiral'?'spiral':o.fillMode||'outline',inner=o.innerRatio??.4;
 const vertices=sides*(o.kind==='polygon'&&o.starDepth>0?2:1),samples=Math.max(96,vertices*12);
 const point=(t,r)=>{const turn=t*vertices,part=Math.floor(turn),fraction=turn-part,angle=(part+fraction)*Math.PI*2/vertices-Math.PI/2;
  if(['circle','spiral'].includes(o.kind))return [Math.cos(angle)*o.w*.5*r,Math.sin(angle)*o.h*.5*r];
  const vertex=k=>{if(o.kind==='square')return [[-1,-1],[1,-1],[1,1],[-1,1]][k%4];const a=k*Math.PI*2/vertices-Math.PI/2,depth=o.kind==='polygon'&&k%2?1-(o.starDepth||0):1;return [Math.cos(a)*depth,Math.sin(a)*depth]};
  const a=vertex(part%vertices),b=vertex((part+1)%vertices);return [(a[0]+(b[0]-a[0])*fraction)*o.w*.5*r,(a[1]+(b[1]-a[1])*fraction)*o.h*.5*r];};
 const sweep=['circle','spiral'].includes(o.kind)?o.sweep/TAU:1,start=['circle','spiral'].includes(o.kind)?(o.start+Math.PI/2)/TAU:0;
 if(mode==='outline'||layers===1)return Array.from({length:samples+1},(_,i)=>point(start+sweep*i/samples,1));
 if(mode==='spiral')return Array.from({length:samples*layers+1},(_,i)=>{const t=i/(samples*layers);return point(start+t*layers*sweep,1-(1-inner)*t)});
 const path=[];for(let layer=0;layer<layers;layer++){const r=1-(1-inner)*layer/(layers-1),reverse=layer%2===1;for(let i=0;i<=samples;i++){const t=reverse?1-i/samples:i/samples;path.push(point(start+t*sweep,r));}}return path;
}
export function geometry(o){
 if(o.solid)return {points:[[o.cx-o.w/2,o.cy-o.h/2],[o.cx+o.w/2,o.cy-o.h/2],[o.cx+o.w/2,o.cy+o.h/2],[o.cx-o.w/2,o.cy+o.h/2]],tail:[],route:[]};
 const route=rawRoute(o),local=sample(route,o.active,o.density),ordered=local.map((p,i)=>{const first=Math.floor(i/100)*100,last=Math.min(first+99,o.active-1);return o.stripReverse?.[Math.floor(i/100)]?local[last-(i-first)]:p}),points=ordered.map(([x,y],i)=>{const e=o.edits[i];return localToWorld(o,e?[e[0]*o.w,e[1]*o.h]:[x,y])});
 const tail=[];
 if(o.tailMode==='continue'&&o.tailNodes?.length&&o.total>o.active){
  const capacity=Math.max(0,Math.min(o.total,o.tailLimit??o.total)-o.active),path=routePrefix([points.at(-1),...o.tailNodes.map(([x,y])=>localToWorld(o,[x*o.w,y*o.h]))],capacity*o.step/100*UNIT);
  const count=fitCount(path,capacity+1);
  tail.push(...sample(path,count).slice(1).map((p,n)=>{const e=o.edits[o.active+n];return e?localToWorld(o,[e[0]*o.w,e[1]*o.h]):p}));
 }
 const continued=tail.length,step=Math.min(12,o.step/100*UNIT*.7);let [x,y]=tail.at(-1)||points.at(-1),dir=x>SITE.right-150?-1:1;
 for(let i=o.active+tail.length;i<o.total;i++){if(tail.length%9===8){y+=y<SITE.bottom-40?step:-step;dir*=-1;}else x=clamp(x+dir*step,SITE.left,SITE.right);const e=o.edits[i];tail.push(e?localToWorld(o,[e[0]*o.w,e[1]*o.h]):[x,clamp(y,SITE.top,SITE.bottom)])}
 return {points,tail,continued,route:route.map(p=>localToWorld(o,p))};
}
export function fitCount(route,wanted,density=null){
 const L=length(route),w=density?.weight||1,weighted=L*(1+(density?density.to-density.from:0)*(w-1));
 let n=Math.max(1,Math.min(wanted,Math.floor(weighted/(MIN_SPACING/100*UNIT*w)+1e-8)+1));
 while(n>1){const pts=sample(route,n,density);let min=Infinity;for(let i=1;i<n;i++)min=Math.min(min,distance(pts[i-1],pts[i]));if(min>=MIN_SPACING/100*UNIT-1e-7)break;n--;}
 return n;
}
export function usedCount(o){return o.active-(o.trimStart||0)+(o.tailMode==='continue'&&o.tailNodes?.length?geometry(o).continued||0:0)}
export function gaps(o){const g=geometry(o),p=[...g.points,...g.tail];return p.slice(1).map((q,i)=>i%100===99?0:distance(q,p[i])/UNIT*100)}
export function usedGaps(o){const g=geometry(o),p=[...g.points,...g.tail.slice(0,g.continued||0)],first=o.trimStart||0;
 return p.slice(1).map((q,i)=>i>=first&&i%100!==99?distance(q,p[i])/UNIT*100:0);
}
export function bounds(o,tail=false,g=geometry(o)){let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;for(const points of tail?[g.points,g.tail]:[g.points])for(const [x,y] of points){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}return {left,right,top,bottom}}
export function constrain(o,previous=null){
 growSiteTo(o.cx-o.w/2,o.cy-o.h/2,o.cx+o.w/2,o.cy+o.h/2);
 if(o.solid){o.w=clamp(o.w,15,SITE.right-SITE.left);o.h=clamp(o.h,15,SITE.bottom-SITE.top);o.cx=clamp(o.cx,SITE.left+o.w/2,SITE.right-o.w/2);o.cy=clamp(o.cy,SITE.top+o.h/2,SITE.bottom-o.h/2);return false;}
 o.step=clamp(Number(o.step)||35,20,35);o.w=clamp(o.w,8,SITE.right-SITE.left);o.h=clamp(o.h,8,SITE.bottom-SITE.top);o.active=Math.max(1,Math.round(o.active));
 if(o.mode==='auto'){const densityWeight=o.autoFit&&o.density?1+(o.density.to-o.density.from)*(o.density.weight-1):1,needed=clamp(Math.ceil(length(rawRoute(o))*densityWeight/(o.step/100*UNIT))+1,2,1500),budget=Math.ceil(Math.max(needed,(o.trimStart||0)+1)/100)*100;o.total=o.usage==='custom'&&!o.autoFit?Math.max(o.total,budget):budget;o.active=o.usage==='all'?o.total:o.autoFit?Math.max(needed,(o.trimStart||0)+1):clamp(o.active,1,o.total)}
 else {o.total=o.mode==='manual'?clamp(Math.round(o.total/100)*100,100,1500):100;o.active=o.usage==='all'?o.total:clamp(o.active,1,o.total)}
 o.trimStart=clamp(Math.round(o.trimStart||0),0,o.active-1);
 if(o.tailLimit!==undefined)o.tailLimit=clamp(Math.round(o.tailLimit),o.active,o.total);
 fitContinuation(o);
 for(const key of Object.keys(o.edits))if(Number(key)>=o.total)delete o.edits[key];
 const max=Math.max(...usedGaps(o),0);let limited=false;
 if(max>o.step+.001&&previous&&Object.keys(o.edits).length&&Math.max(...usedGaps(previous),0)<=o.step+.001){
 const desired={w:o.w,h:o.h},initial={w:previous.w,h:previous.h};let lo=0,hi=1;
 for(let n=0;n<26;n++){const t=(lo+hi)/2;o.w=initial.w+(desired.w-initial.w)*t;o.h=initial.h+(desired.h-initial.h)*t;if(Math.max(...usedGaps(o),0)<=o.step+.001)lo=t;else hi=t;}
 o.w=initial.w+(desired.w-initial.w)*lo;o.h=initial.h+(desired.h-initial.h)*lo;limited=true;
 }else if(max>o.step+.001){const ratio=o.step/max;o.w*=ratio;o.h*=ratio;limited=true}
 // Allocate only points that fit the minimum spacing; keep physical addresses in reserve.
 const wanted=o.active;
 for(let pass=0;pass<4;pass++){o.active=Math.max(o.trimStart+1,fitCount(rawRoute(o),wanted,o.density));fitContinuation(o);const current=Math.max(...usedGaps(o),0);if(current<=o.step+.001)break;const r=o.step/current;o.w*=r;o.h*=r;limited=true;}
 o.densityLimited=o.active<wanted;
 o.trimStart=Math.min(o.trimStart,o.active-1);
 if(previous&&Object.keys(o.edits).length){const ds=usedGaps(o).filter(v=>v>0);if(ds.some(v=>v<MIN_SPACING-1e-6)){o.w=previous.w;o.h=previous.h;o.active=previous.active;o.edits=structuredClone(previous.edits);limited=true;}}

 const b=bounds(o);growSiteTo(b.left,b.top,b.right,b.bottom);o.cx+=Math.max(SITE.left-b.left,Math.min(SITE.right-b.right,0));o.cy+=Math.max(SITE.top-b.top,Math.min(SITE.bottom-b.bottom,0));
 return limited;
}

// A continuation consumes the existing trailing physical indices, including the bridge.
export function fitContinuation(o){
 if(o.tailMode!=='continue'||!o.tailNodes?.length||o.total<=o.active)return;
 const base={...o,tailMode:'reserve'},end=geometry(base).points.at(-1),nodes=o.tailNodes.map(([x,y])=>localToWorld(o,[x*o.w,y*o.h])),used=length([end,...nodes]),budget=(o.total-o.active)*o.step/100*UNIT;
 if(used>budget&&used>0){const r=budget/used*.999999;o.tailNodes=nodes.map(p=>{const [x,y]=worldToLocal(o,[end[0]+(p[0]-end[0])*r,end[1]+(p[1]-end[1])*r]);return [x/o.w,y/o.h]});}
}
export function pointStatus(o,index,used=null){const end=used??usedCount(o)+(o.trimStart||0);if(index>=(o.trimStart||0)&&index<end)return 'used';return o.tailMode==='off'?'off':'reserve';}
// Closed areas exclude physical routes; tree crowns deliberately do not.
export function blockedPairs(objects){
 const list=Array.isArray(objects)?objects:Object.values(objects),pairs=new Set();
 for(const block of list.filter(o=>o.kind==='block'))for(const o of list){if(o.id===block.id)continue;
 const b=bounds(block),inside=p=>p[0]>b.left&&p[0]<b.right&&p[1]>b.top&&p[1]<b.bottom;
 let hit=false;
 if(o.solid){const a=bounds(o);hit=a.right>b.left&&a.left<b.right&&a.bottom>b.top&&a.top<b.bottom;}
 else {const g=geometry(o),pts=[...g.points,...g.tail.slice(0,g.continued||0)],end=o.active+(g.continued||0);hit=pts.some((p,i)=>pointStatus(o,i,end)==='used'&&inside(p));for(let i=1;!hit&&i<pts.length;i++){if(i%100===0||pointStatus(o,i,end)!=='used'||pointStatus(o,i-1,end)!=='used')continue;const a=pts[i-1],p=pts[i];let lo=0,hi=1;for(const [k,min,max]of [[0,b.left,b.right],[1,b.top,b.bottom]]){const d=p[k]-a[k];if(Math.abs(d)<1e-9){if(a[k]<=min||a[k]>=max){hi=-1;break;}}else{const t1=(min-a[k])/d,t2=(max-a[k])/d;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));}}hit=lo<hi&&hi>0&&lo<1;}}
 if(hit)pairs.add([block.id,o.id].sort().join(':'));
 }return pairs;
}
