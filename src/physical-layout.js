// All distances are metres. A pixel is sampled at a fixed distance along the
// continuous centreline, never by distributing a requested count in a cell.
export const PHYSICAL_SPACING_DEFAULT = .25;
export const PHYSICAL_PATTERN_NAMES = ['Прямой проход', 'Широкая волна', 'Змейка 7', 'Круговая спираль', 'Змейка 3', 'Змейка 5'];
export const PHYSICAL_PATTERN_IDS = ['pass','wave','meander7','roundSpiral','meander3','meander5'];
export const PHYSICAL_CANDIDATES = [
 {id:'pass',name:'Прямой проход',note:'Редкая линия, минимальный расход'},
 {id:'wave',name:'Широкая волна',note:'Мягкий ритм и умеренный расход'},
 {id:'meander3',name:'Три прохода',note:'Открытая змейка'},
 {id:'meander7',name:'Семь проходов',note:'Плотная сетка без разрыва провода'},
 {id:'squareSpiral',name:'Квадратная спираль',note:'Акцент в центре клетки'},
 {id:'roundSpiral',name:'Круговая спираль',note:'Плавное закручивание'},
 {id:'nestedU',name:'Вложенные обходы',note:'Последовательные U-образные ряды'},
 {id:'figureEight',name:'Петли-восьмёрки',note:'Выразительный рисунок с пересечениями'}
];
const P=(x,y)=>({x,y});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(v)=>Math.max(-.45,Math.min(.45,v));
const lineLayouts=new WeakMap();
export function invalidatePhysicalLayout(line){lineLayouts.delete(line);}
function core(id){
 if(id==='pass')return [P(-.42,0),P(.42,0)];
 if(id==='wave')return Array.from({length:81},(_,i)=>{const t=i/80;return P(-.42+.84*t,.29*Math.sin(3*Math.PI*t));});
 if(id==='meander3'||id==='meander5'||id==='meander7'){
  const n=id==='meander3'?3:id==='meander5'?5:7,pts=[];
  for(let i=0;i<n;i++){const x=-.4+.8*i/(n-1);pts.push(P(x,i%2? .4:-.4),P(x,i%2?-.4:.4));}
  return pts;
 }
 if(id==='squareSpiral'){
  const pts=[];for(let ring=0;ring<4;ring++){const lo=-.4+ring*.105,hi=.4-ring*.105;
   if(ring===0)pts.push(P(lo,lo));pts.push(P(hi,lo),P(hi,hi),P(lo,hi),P(lo,lo+.105));}
  return pts;
 }
 if(id==='roundSpiral')return Array.from({length:151},(_,i)=>{const t=i/150,r=.4-.34*t,a=-Math.PI+Math.PI*6*t;return P(r*Math.cos(a),r*Math.sin(a));});
 if(id==='nestedU')return [P(-.4,-.4),P(-.4,.4),P(.4,.4),P(.4,-.4),P(.29,-.4),P(.29,.29),P(-.29,.29),P(-.29,-.29),P(-.18,-.29),P(-.18,.18),P(.18,.18),P(.18,-.18)];
 if(id==='figureEight')return Array.from({length:181},(_,i)=>{const t=i/180;return P(.37*Math.sin(6*Math.PI*t),.37*Math.sin(12*Math.PI*t));});
 throw new Error('Unknown physical layout');
}
function entryExit(line,index){
 const c=line.cells[index],prev=line.cells[index-1]||(line.closed?line.cells.at(-1):null),next=line.cells[index+1]||(line.closed?line.cells[0]:null);
 const seam=other=>P((c.x+other.x)/2-c.x,(c.y+other.y)/2-c.y);
 const a=prev?seam(prev):next?P(-clamp((next.x-c.x)*.4),-clamp((next.y-c.y)*.4)):P(-.44,0);
 const b=next?seam(next):prev?P(clamp((c.x-prev.x)*.4),clamp((c.y-prev.y)*.4)):P(.44,0);
 return {a,b};
}
export function physicalCellRoute(line,index,candidate=null){
 const c=line.cells[index],{a,b}=entryExit(line,index),id=candidate??PHYSICAL_PATTERN_IDS[c.pattern??0]??'pass',scale=(c.patternScale??100)/100;
 const vertices=core(id).map(p=>id==='pass'?P(p.x*scale,p.y):id==='wave'?P(p.x,p.y*scale):P(p.x*scale,p.y*scale)),axis=Math.atan2(b.y-a.y,b.x-a.x),quarter=Math.round(axis/(Math.PI/2)),angle=quarter*Math.PI/2,cos=Math.cos(angle),sin=Math.sin(angle);
 const rotated=vertices.map(p=>P(c.x+clamp(p.x*cos-p.y*sin),c.y+clamp(p.x*sin+p.y*cos)));
 const start=P(c.x+a.x,c.y+a.y),end=P(c.x+b.x,c.y+b.y);
 return [start,...rotated,end].filter((p,i,all)=>i===0||distance(p,all[i-1])>1e-9);
}
export function physicalLineLayout(line,spacing=PHYSICAL_SPACING_DEFAULT,candidate=null){
 if(!Number.isFinite(spacing)||spacing<.2||spacing>.35)throw new Error('Spacing outside 20–35 cm');
 if(candidate===null){const cached=lineLayouts.get(line);if(cached?.spacing===spacing)return cached;}
 const routes=line.cells.map((_,i)=>physicalCellRoute(line,i,candidate));
 const segments=[];let length=0;
 for(let cellIndex=0;cellIndex<routes.length;cellIndex++){
  const points=routes[cellIndex];for(let i=1;i<points.length;i++){
   const d=distance(points[i-1],points[i]);if(d<1e-9)continue;
   segments.push({a:points[i-1],b:points[i],start:length,end:length+d,cellIndex});length+=d;
  }
 }
 const pixels=line.cells.map(()=>[]);let segmentIndex=0,ordinal=0;
 for(let d=spacing/2;d<length-1e-9;d+=spacing){
  while(segmentIndex<segments.length-1&&segments[segmentIndex].end<d-1e-9)segmentIndex++;
  const s=segments[segmentIndex],t=Math.max(0,Math.min(1,(d-s.start)/(s.end-s.start)));
  pixels[s.cellIndex].push({x:s.a.x+(s.b.x-s.a.x)*t,y:s.a.y+(s.b.y-s.a.y)*t,distance:d,ordinal:ordinal++});
 }
 const layout={routes,segments,pixels,length,spacing,unusedEnd:length-(spacing/2+(ordinal-1)*spacing),count:ordinal};
 if(candidate===null)lineLayouts.set(line,layout);
 return layout;
}
export function physicalPointAtDistance(layout,d){
 const segment=layout.segments.find(s=>s.end>=d)??layout.segments.at(-1);if(!segment)return null;
 const t=Math.max(0,Math.min(1,(d-segment.start)/(segment.end-segment.start)));
 return {x:segment.a.x+(segment.b.x-segment.a.x)*t,y:segment.a.y+(segment.b.y-segment.a.y)*t};
}
export function physicalSectionMilestones(layout,powerEverySections=null){
 const points=[];for(let section=1;section*100<layout.count;section++)points.push({section,point:physicalPointAtDistance(layout,section*100*layout.spacing),power:!!powerEverySections&&section%powerEverySections===0});return points;
}
