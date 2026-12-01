import {paceRoute} from './camera.js?v=laid-2';
import {referenceChoices} from '../les-v2/world-reference.js';
import {terrainHeight,proxyForFamily,descriptorProxy} from '../les-v2/world.js';
import {sampleTerrainTriangles,TERRAIN_SIZE,TERRAIN_SEGMENTS} from '../les-v2/reference-terrain.js';
import {createSpatialIndex,queryWalk,queryPlacement} from '../les-v2/spatial.js';
import {createReferenceDemoRoute} from '../les-v2/reference-demo-route.js';
import {compilePixelRegistry} from '../les-v2/light.js';
import {musicClearing} from './clearings.js?v=loose-1';
import {closeFibreView} from './fibre-view.js';

const step=TERRAIN_SIZE/TERRAIN_SEGMENTS,half=TERRAIN_SIZE/2;
export const dwellSeconds=120;
export const sceneStarts=['WR-01','WR-03','WR-08','WR-09','WR-06','WR-05'];
const openingShots={
  'WR-01':{contour:'Звёздное сердце',from:.35,to:.65,lift:.6,start:.625},
  'WR-03':{contour:'Русло 2',from:.30,to:.69,lift:0,start:0},
  'WR-05':{contour:'Пульсирующее ядро',from:.75,to:.85,lift:.8,start:.75},
  'WR-06':{contour:'Семенная коробочка',from:.12,to:.20,lift:0,start:.875},
  'WR-08':{contour:'Главный разлом',from:.57,to:.22,lift:1.6,start:0},
  'WR-09':{contour:'Складка 1',from:.35,to:.20,lift:0,start:.75}
};
// Metres on the shared forest floor. Four companion drawings flank the walking loop.
const centres={
  'WR-01':[-20,4], 'WR-02':[-13,-13], 'WR-03':[-34,-14], 'WR-04':[-39,-34],
  'WR-05':[0,0], 'WR-06':[16,-15], 'WR-07':[10,-49], 'WR-08':[-21,-32],
  'WR-09':[1,-32], 'WR-10':[23,-32]
};
export function sceneStart(id){
  if(sceneStarts.includes(id))return id;
  const centre=Object.hasOwn(centres,id) && centres[id];
  if(!centre)return sceneStarts[0];
  const distance=start=>Math.hypot(centres[start][0]-centre[0],centres[start][1]-centre[1]);
  return sceneStarts.reduce((a,b)=>distance(a)<=distance(b)?a:b);
}
export function nextSceneStart(id){
  return sceneStarts[(sceneStarts.indexOf(sceneStart(id))+1)%sceneStarts.length];
}
// Nudge each framing point toward the newly laid fibres near the original
// subject. Bake the offsets once and interpolate across the loop seam.
function frameInstallation(route,registry,ground){
  const lights=registry.filter((p,i)=>i%4===0 && p.status==='used' && p.position);
  const count=120,offsets=[];
  for(let i=0;i<count;i++){
    const {target}=route(i/count);
    let x=0,z=0,total=0;
    for(const {position:p} of lights){
      const dx=p.x-target.x,dz=p.z-target.z;
      const weight=1/(1+(dx*dx+dz*dz)/4)**2;
      total+=weight;x+=weight*dx;z+=weight*dz;
    }
    const scale=Math.min(.7/Math.max(total,.001),1.3/Math.max(.001,Math.hypot(x,z)));
    offsets.push([x*scale,z*scale]);
  }
  return phase=>{
    const pose=route(phase),t=(phase-Math.floor(phase))*count,i=Math.floor(t);
    const a=offsets[i],b=offsets[(i+1)%count],f=t-i,p=pose.target;
    const x=p.x+a[0]+(b[0]-a[0])*f,z=p.z+a[1]+(b[1]-a[1])*f;
    return {...pose,target:{x,z,y:p.y+ground(x,z)-ground(p.x,p.z)}};
  };
}

export function createForestWorld(){
  const build=buildForestWorld();
  let step=build.next();
  while(!step.done)step=build.next();
  return step.value;
}

export async function prepareForestWorld(yieldTask){
  const build=buildForestWorld();
  let start=performance.now();
  for(let step=build.next();;step=build.next()){
    if(step.done)return step.value;
    if(performance.now()-start<10)continue;
    await yieldTask();
    start=performance.now();
  }
}

function* buildForestWorld(){
  const ordered=['WR-05',...referenceChoices().map(([id])=>id).filter(id=>id!=='WR-05')];
  const sites=new Map(),descriptors=[],objects=[];
  for(const id of ordered){
    const local=musicClearing(id);
    const [x,z]=centres[id].map(metres=>Math.round(metres/step)*step);
    sites.set(id,{id,local,x,z});
    yield;
  }
  const siteList=[...sites.values()];
  const raw=(x,z)=>{
    let height=.3*Math.sin(x*.08)*Math.cos(z*.11);
    for(const s of siteList){
      const dx=x-s.x,dz=z-s.z,r=Math.hypot(dx,dz+5);
      if(r>=24)continue;
      const w=Math.min(1,(24-r)/8),weight=w*w*(3-2*w);
      const uneven=.034*Math.sin(.94*dx+.41*dz)*Math.cos(.79*dz-.37*dx);
      height+=(terrainHeight(dx,dz,s.local.seed,s.local.world.terrain)+uneven-height)*weight;
    }
    return height;
  };
  const lattice=new Float32Array((TERRAIN_SEGMENTS+1)**2);
  for(let j=0;j<=TERRAIN_SEGMENTS;j++){
    for(let i=0;i<=TERRAIN_SEGMENTS;i++)lattice[j*(TERRAIN_SEGMENTS+1)+i]=raw(i*step-half,j*step-half);
    if(j%8===7)yield;
  }
  const vertex=(x,z)=>lattice[Math.max(0,Math.min(TERRAIN_SEGMENTS,Math.round((z+half)/step)))*(TERRAIN_SEGMENTS+1)+Math.max(0,Math.min(TERRAIN_SEGMENTS,Math.round((x+half)/step)))];
  const ground=(x,z)=>sampleTerrainTriangles(x,z,vertex);
  let offset=0;
  for(const s of sites.values()){
    const {local,x,z}=s;
    const localGround=(u,v)=>terrainHeight(u,v,local.seed,local.world.terrain);
    const anchored=Object.values(local.world.overrides).map(o=>o.descriptor).filter(Boolean);
    const index=createSpatialIndex({objects:anchored,terrainSampler:localGround});
    const localRoute=createReferenceDemoRoute(local,index);
    if(!localRoute)throw Error('Не удалось построить маршрут '+s.id);
    const localRegistry=compilePixelRegistry(local);
    const framed=frameInstallation(localRoute,localRegistry,localGround);
    const close=closeFibreView(localRegistry,framed(0),index);
    const move=p=>({x:p.x+x,z:p.z+z,y:ground(p.x+x,p.z+z)+p.y-localGround(p.x,p.z)});
    const movePose=p=>({position:move(p.position),target:move(p.target),fov:p.fov});
    const paced=paceRoute(t=>movePose(framed(t)));
    const shot=openingShots[s.id];
    s.route=shot?.start ? phase=>paced(phase+shot.start) : paced;s.close=close?movePose(close):null;
    for(const d of anchored)descriptors.push({...d,...move(d)});
    for(const o of local.objects){
      for(const strip of o.strips)for(const pixel of strip.pixels)pixel.position=move(pixel.position);
      o.clearingId=s.id;objects.push(o);
    }
    if(shot){
      const pixels=local.objects.flatMap(o=>o.strips).filter(strip=>strip.name===shot.contour).flatMap(strip=>strip.pixels);
      if(pixels.length){
        // Sample the installed contour once, after its sockets are on the shared terrain.
        const at=f=>pixels[Math.round(f*(pixels.length-1))].position;
        s.opening={from:at(shot.from),to:at(shot.to),lift:shot.lift};
      }
    }
    s.registry=compilePixelRegistry(local);s.offset=offset;offset+=s.registry.length;
    yield;
  }
  let seed=24673;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<1200;i++){
    const x=random()*202-101,z=random()*202-101;
    if(siteList.some(s=>Math.hypot(x-s.x,z-s.z+5)<17))continue;
    const familyId=['T01','T02','T03'][i%3];
    descriptors.push({id:'forest-tree-'+i,familyId,x,z,y:ground(x,z),rotation:random()*6.28,scale:.72+random()*.5,proxy:proxyForFamily(familyId)});
  }
  // The original aerial routes can pass over low logs. Keep their walking lanes clear.
  const originalIndex=createSpatialIndex({objects:descriptors,terrainSampler:ground});
  const intrusions=new Map(),protectedSpaces=[];
  const walkingSpace={shape:'cylinder',radius:.43,height:1.7,blocksPlacementFor:['nature']};
  for(const site of sites.values()){
    for(let i=0;i<180;i++){
      const p=site.route(i/180).position,y=ground(p.x,p.z)+.18;
      protectedSpaces.push({id:site.id+'-walk-'+i,x:p.x,z:p.z,y,proxy:walkingSpace});
      const hit=queryWalk(originalIndex,{...p,y},{radius:.43,height:1.7});
      for(const b of hit.blockers)intrusions.set(b.id,site);
    }
    yield;
  }
  for(const d of descriptors){
    const site=intrusions.get(d.id);
    if(!site)continue;
    const angle=Math.atan2(d.z-site.z+5,d.x-site.x);
    d.x=site.x+15*Math.cos(angle);d.z=site.z-5+15*Math.sin(angle);d.y=ground(d.x,d.z);
  }
  // The shaft sweeps up to .12 m, kinks sideways by .064 m and leans up to
  // .215 radians. This envelope also covers the tube wall and the cut face.
  const fibreSpace={shape:'cylinder',radius:.21,height:.26,blocksPlacementFor:['nature']};
  for(const site of sites.values())for(const pixel of site.registry){
    if(pixel.position)protectedSpaces.push({id:site.id+':'+pixel.id,...pixel.position,proxy:fibreSpace});
  }
  // Small cells keep dense fibre sockets out of neighbouring tree queries.
  const reserved=createSpatialIndex({objects:protectedSpaces,cellSize:1});
  yield;
  for(const d of descriptors)if(/^[TW]/.test(d.familyId))d.proxy=descriptorProxy(d);
  // Only the handful of trees touching a reserved volume move during layout.
  // Keep every other obstacle in one immutable index for the entire search.
  const moving=[],fixed=[];
  for(const [i,d] of descriptors.entries()){
    const needsMove=/^[TW]/.test(d.familyId) && !queryPlacement(reserved,d).ok;
    (needsMove?moving:fixed).push(d);
    if(i%64===63)yield;
  }
  const fixedIndex=createSpatialIndex({objects:fixed});
  let movingIndex=createSpatialIndex({objects:moving});
  for(const d of moving){
    // Prefer the closest clear position and keep the authored tree and its variant.
    let placed=false;
    for(let ring=1;ring<=80 && !placed;ring++){
      const radius=ring*.25,count=ring*6;
      for(let i=0;i<count;i++){
        const angle=i*2*Math.PI/count+(d.rotation??0);
        const x=d.x+radius*Math.cos(angle),z=d.z+radius*Math.sin(angle);
        const candidate={...d,x,z,y:ground(x,z)};
        if(!queryPlacement(reserved,candidate).ok || !queryPlacement(fixedIndex,candidate).ok || !queryPlacement(movingIndex,candidate).ok)continue;
        Object.assign(d,candidate);
        movingIndex=createSpatialIndex({objects:moving});
        placed=true;break;
      }
      yield;
    }
    if(!placed)throw Error('Не найдено свободное место для '+d.id);
  }
  const index=createSpatialIndex({objects:descriptors,terrainSampler:ground});
  const project={...sites.get('WR-05').local,objects,seed:'music-forest',musicWorld:true};
  return {sites,ground,project,descriptors,index,registry:compilePixelRegistry(project)};
}

// Search a two-metre grid around trunks and rocks, then discard visible intermediate nodes.
export function walkingPath(world,start,end){
  const {ground,index}=world;
  const clear=p=>!queryWalk(index,{x:p.x,z:p.z,y:ground(p.x,p.z)+.18},{radius:.40,height:1.65}).blockers.length;
  function visible(a,b){
    const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.6);
    for(let i=1;i<n;i++)if(!clear({x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n}))return false;
    return true;
  }
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const open=[{...start,cost:0,rank:0}],costs=new Map();
  let last;
  while(open.length){
    open.sort((a,b)=>b.rank-a.rank);
    const p=open.pop();
    if(distance(p,end)<5 && visible(p,end)){last=p;break;}
    for(const [dx,dz] of [[2,0],[-2,0],[0,2],[0,-2],[2,2],[-2,2],[2,-2],[-2,-2]]){
      const x=p.x+dx,z=p.z+dz,key=Math.round((x-start.x)/2)+','+Math.round((z-start.z)/2);
      const cost=p.cost+Math.hypot(dx,dz),q={x,z};
      if(Math.abs(x)>98 || Math.abs(z)>98 || cost>=(costs.get(key)??Infinity) || !clear(q) || !visible(p,q))continue;
      costs.set(key,cost);open.push({...q,cost,rank:cost+distance(q,end),parent:p});
    }
  }
  if(!last)throw Error('Проход к поляне перекрыт');
  const raw=[end];for(let p=last;p;p=p.parent)raw.push(p);
  raw.reverse();
  const path=[start];
  for(let i=0;i<raw.length-1;){
    let j=raw.length-1;while(j>i+1 && !visible(raw[i],raw[j]))j--;
    path.push(raw[j]);i=j;
  }
  const lengths=path.slice(1).map((p,i)=>distance(p,path[i]));
  const total=lengths.reduce((a,b)=>a+b,0);
  function at(m){
    for(let i=0;i<lengths.length;i++){
      if(m<=lengths[i]){const t=m/(lengths[i]||1);return {x:path[i].x+(path[i+1].x-path[i].x)*t,z:path[i].z+(path[i+1].z-path[i].z)*t};}
      m-=lengths[i];
    }
    return end;
  }
  return {total,at};
}
