import {normalize,shapes,voices} from '../../light-signs/ensemble.js';
import {ORIGIN,UNIT} from './site.js';

export const SIGN_SIZE=.4,PRODUCT_SIZE=.25,MOUNT_HEIGHT=1.65;
export function normalizeTreeSigns(value){
 if(value.version===1)return structuredClone(value);
 const result=normalize(value);
 if(!value.groups?.length)result.nextId=1;
 result.version=1;
 result.groups=(value.groups||[]).map((g,i)=>({...result.groups[i],id:`sign${result.nextId++}`,treeId:null,heightMetres:MOUNT_HEIGHT,displaySizeMetres:SIGN_SIZE,productSizeMetres:PRODUCT_SIZE,yaw:0}));
 return result;
}
export function addTreeSign(state,treeId,yaw=0,placement='trunk',endTreeId=null){
 const group={id:`sign${state.nextId++}`,treeId,heightMetres:placement==='roots'?.35:placement==='between'?.8:MOUNT_HEIGHT,displaySizeMetres:SIGN_SIZE,productSizeMetres:PRODUCT_SIZE,yaw,parts:[{id:`s${state.nextId++}`,shape:'cross',ring:false,voice:'sustain',offset:0,cycles:2,tone:0}]};
 if(placement!=='trunk')Object.assign(group,{placement,insetMetres:.8,offsetMetres:.6,...(placement==='between'?{endTreeId}:{})});
 state.groups.push(group);return group;
}
export function setSignCount(state,group,count){
 const limit=group.placement==='between'?12:3;
 if(!Number.isInteger(count)||count<1||count>limit)throw Error('Недопустимое количество знаков');
 while(group.parts.length<count){const i=group.parts.length;group.parts.push({...(group.parts[i%2]||group.parts[0]),id:`s${state.nextId++}`})}
 group.parts.length=count;
}
export function signTargets(group,slot,scope='one'){return group.parts.filter((_,i)=>scope==='odd'?i%2===0:scope==='even'?i%2===1:i===slot)}
export function validateTreeSigns(s,objects){
 const fail=()=>{throw Error('Повреждён световой знак или привязка к дереву')},ids=new Set(),trees=new Set();
 if(!s||!Array.isArray(s.groups)||s.groups.length>24||!Array.isArray(s.colors)||s.colors.length!==3||!s.colors.every(c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c))||!Number.isFinite(s.duration)||s.duration<12.5||s.duration>50||!Number.isSafeInteger(s.nextId)||s.nextId<1||s.nextId>Number.MAX_SAFE_INTEGER-100||s.version!==undefined&&s.version!==1)fail();
 const identity=(id,re)=>{if(typeof id!=='string'||!re.test(id)||ids.has(id)||!Number.isSafeInteger(Number(id.match(/\d+/)[0]))||Number(id.match(/\d+/)[0])>=s.nextId)fail();ids.add(id)};
 for(const g of s.groups){
  if(!g||!Array.isArray(g.parts)||g.parts.length<1||g.parts.length>(g.placement==='between'?12:3))fail();
  if(s.version===undefined&&['id','treeId','heightMetres','displaySizeMetres','productSizeMetres','yaw','placement','endTreeId','insetMetres','offsetMetres'].some(key=>Object.hasOwn(g,key)))fail();
  if(s.version===1){
   identity(g.id,/^sign[1-9]\d*$/);
   const placement=g.placement||'trunk';if(!['trunk','roots','between'].includes(placement))fail();
   if(g.treeId!==null){if(!objects.some(o=>o.id===g.treeId&&o.kind==='tree'))fail();if(placement!=='between'){if(trees.has(g.treeId))fail();trees.add(g.treeId)}}
   if(placement==='between'&&(!g.treeId||g.endTreeId===g.treeId||!objects.some(o=>o.id===g.endTreeId&&o.kind==='tree')))fail();
   if(placement!=='between'&&g.endTreeId!==undefined&&g.endTreeId!==null)fail();
   if(placement!=='trunk'&&(!Number.isFinite(g.insetMetres)||g.insetMetres<.25||g.insetMetres>3||!Number.isFinite(g.offsetMetres)||Math.abs(g.offsetMetres)>3||placement==='roots'&&g.offsetMetres<.15))fail();
   if((placement==='trunk'?g.heightMetres!==MOUNT_HEIGHT:!Number.isFinite(g.heightMetres)||g.heightMetres<.25||g.heightMetres>(placement==='roots'?.8:2.5))||g.displaySizeMetres!==SIGN_SIZE||!Number.isFinite(g.productSizeMetres)||g.productSizeMetres<=0||g.productSizeMetres>PRODUCT_SIZE||!Number.isFinite(g.yaw)||Math.abs(g.yaw)>Math.PI*2)fail();
  }
  for(const p of g.parts){identity(p?.id,/^s[1-9]\d*$/);if(p.color!==undefined&&(typeof p.color!=='string'||!/^#[0-9a-f]{6}$/i.test(p.color))||!shapes.includes(p.shape)||typeof p.ring!=='boolean'||!voices.includes(p.voice)||!Number.isFinite(p.offset)||p.offset<0||p.offset>=1||!Number.isInteger(p.cycles)||p.cycles<1||p.cycles>5||!Number.isInteger(p.tone)||p.tone<0||p.tone>2)fail()}
 }
 return normalizeTreeSigns(s);
}
export function signCues(state,objects,firstStep=0){
 const trees=new Map(Object.values(objects).filter(o=>o.kind==='tree').map(o=>[o.id,o]));let order=0;
 return (state?.groups||[]).flatMap(group=>{
  const tree=trees.get(group.treeId),end=trees.get(group.endTreeId),placement=group.placement||'trunk';if(!tree||placement==='between'&&!end)return [];
  const start=[(tree.cx-ORIGIN.x)/UNIT,(tree.cy-ORIGIN.y)/UNIT],finish=end?[(end.cx-ORIGIN.x)/UNIT,(end.cy-ORIGIN.y)/UNIT]:null;
  const dx=finish?finish[0]-start[0]:0,dz=finish?finish[1]-start[1]:0,length=Math.hypot(dx,dz),ux=length?dx/length:1,uz=length?dz/length:0;
  const inset=Math.min(group.insetMetres||.8,Math.max(0,(length-SIGN_SIZE)/2)),width=Math.max(0,length-inset*2),yaw=placement==='between'?Math.atan2(-uz,ux):group.yaw+(tree.rotation||0);
  return group.parts.map((part,slot)=>{
   const along=group.parts.length===1?length/2:inset+width*slot/(group.parts.length-1),side=(slot-(group.parts.length-1)/2)*(SIGN_SIZE+.08);
   const position=placement==='between'?[start[0]+ux*along-uz*group.offsetMetres,start[1]+uz*along+ux*group.offsetMetres]:placement==='roots'?[start[0]+Math.cos(yaw)*side,start[1]-Math.sin(yaw)*side]:start;
   return {id:part.id,objectId:group.id,treeId:tree.id,...(end?{endTreeId:end.id,hostsMetres:[start,finish]}:{}),placement,naturalKey:tree.naturalKey??null,slot,order:++order,step:firstStep+order-1,sensor:order===1,shape:part.shape,ring:part.ring,color:part.color||state.colors[part.tone],positionMetres:position,heightMetres:group.heightMetres+(placement==='trunk'?side*(SIGN_SIZE+.06)/(SIGN_SIZE+.08):0),offsetMetres:group.offsetMetres||0,displaySizeMetres:group.displaySizeMetres,productSizeMetres:group.productSizeMetres,yaw};
  });
 });
}
export function removeTreeSigns(state,treeId){if(state)state.groups=state.groups.filter(g=>g.treeId!==treeId&&g.endTreeId!==treeId)}
