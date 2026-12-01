import {physicalCellRoute} from '../physical-layout.js';
export const MOTIFS=[['meander3','Змейка 3'],['meander5','Змейка 5'],['meander7','Змейка 7'],['roundSpiral','Круговая спираль'],['squareSpiral','Квадратная спираль'],['nestedU','Вложенные обходы'],['figureEight','Восьмёрки'],['flower','Цветок'],['heart','Сердце'],['star','Звезда'],['zigzag','Зигзаг'],['petals','Лепестки']];
export const EDITOR_MOTIFS=MOTIFS.filter(([id])=>!['meander3','meander7'].includes(id)).map(([id,name])=>[id,id==='meander5'?'Змейка':name]);
export const isMeander=id=>/^meander[357]$/.test(id);
export function motifRoute(id,options={}){
 if(isMeander(id)){
  const n=options.meanderPasses??Number(id.slice(-1)),pts=[];
  for(let i=0;i<n;i++){const x=-.4+.8*i/(n-1);pts.push([x,i%2?.4:-.4],[x,i%2?-.4:.4]);}
  return options.meanderLead===false?pts:[[-.44,0],...pts,[.44,0]];
 }
 if(id==='star')return Array.from({length:11},(_,i)=>{const a=i*Math.PI/5-Math.PI/2,r=i%2?.22:.48;return [Math.cos(a)*r,Math.sin(a)*r]});
 if(id==='zigzag')return Array.from({length:13},(_,i)=>[i/12-.5,(i%2?1:-1)*.45]);
 if(id==='petals')return Array.from({length:601},(_,i)=>{const a=i*Math.PI*2/600,r=.48*Math.sin(3*a);return [Math.cos(a)*r,Math.sin(a)*r]});
 if(id==='flower')return Array.from({length:401},(_,i)=>{const a=i*Math.PI*2/400,r=.32+.12*Math.cos(5*a);return [Math.cos(a)*r,Math.sin(a)*r]});
 if(id==='heart')return Array.from({length:401},(_,i)=>{const a=i*Math.PI*2/400;return [16*Math.sin(a)**3/36,-(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))/36]});
 return physicalCellRoute({cells:[{x:0,y:0,patternScale:100}]},0,id).map(p=>[p.x,p.y]);
}
