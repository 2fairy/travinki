// Compose each take around installed sockets, with a separate path for each
// camera role. Only the tracking shot follows the strand at a fixed offset.
import {softenCrown} from '../les-v2/soft-crown.js';
import {createAsset} from '../les-v2/assets.js';
import {treeVariantForDescriptor} from '../les-v2/tree-variants.js';
import {queryLightOccluders,queryWalk} from '../les-v2/spatial.js';
import {ribbonCatalog} from './ribbon-catalog.js?v=brush-stroke-rails-1';

const montage=[
  ['walk','sky','fibres','arc','flight'],
  ['sky','arc','walk','flight','fibres'],
  ['arc','fibres','flight','walk','sky']
];
function shotFamily(mode,index){
  if(mode!=='auto' && mode!=='cuts')return mode;
  const phrase=Math.floor(index/5)%montage.length;
  return montage[phrase][index%5];
}
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const CATALOG_VERSION='ribbon-geometry-2'; // Bump when shot validation or pose construction changes.

export function ribbonGeometrySignature(site,index,ground){
  const data=JSON.stringify([CATALOG_VERSION,site.id,site.x,site.z,
    site.local.objects.map(o=>[o.id,o.position,o.strips.map(strip=>strip.pixels.map(p=>
      [p.position.x,p.position.y,p.position.z,ground(p.position.x,p.position.z)]))]),
    site.registry.map(p=>[p.address,p.status,p.objectId,p.position]),
    index.objects.map(o=>[o.id,o.familyId,o.x,o.y,o.z,o.scale,o.rotation,o.proxy])]);
  let hash=2166136261;
  for(let i=0;i<data.length;i++)hash=Math.imul(hash^data.charCodeAt(i),16777619);
  return (hash>>>0).toString(36);
}

function makeTrack(pixels){
  const points=pixels.map(p=>p.position);
  const distances=[0];
  for(let i=1;i<points.length;i++)distances.push(distances[i-1]+distance(points[i],points[i-1]));
  const length=distances.at(-1);
  function at(s){
    s=clamp(s,0,length);
    let a=0,b=points.length-1;
    while(b-a>1){const mid=(a+b)>>1;if(distances[mid]<s)a=mid;else b=mid;}
    const t=(s-distances[a])/Math.max(.0001,distances[b]-distances[a]);
    return {x:points[a].x+(points[b].x-points[a].x)*t,z:points[a].z+(points[b].z-points[a].z)*t};
  }
  // The physical cable can zigzag between adjacent sockets. Use a cubic
  // B-spline for the dolly only; keep aiming and light placement on the cable.
  const segments=Math.max(1,Math.ceil(length/1.6));
  const knots=Array.from({length:segments+1},(_,i)=>at(length*i/segments));
  function dolly(s){
    const u=clamp(s/Math.max(.0001,length),0,1)*segments,i=Math.min(segments-1,Math.floor(u)),t=u-i;
    const a=knots[Math.max(0,i-1)],b=knots[i],c=knots[i+1],d=knots[Math.min(segments,i+2)];
    const w0=(1-t)**3/6,w3=t**3/6,w1=(4-6*t*t+3*t**3)/6,w2=1-w0-w1-w3;
    return {x:w0*a.x+w1*b.x+w2*c.x+w3*d.x,z:w0*a.z+w1*b.z+w2*c.z+w3*d.z};
  }
  return {at,dolly,length};
}

function shotFor(track,start,end,side,mode,ground,altitude){
  const a=track.at(start),b=track.at(end),span=end-start,chord=distance(a,b);
  const longitudinal=mode==='walk' || mode==='flight';
  if(chord<4.2 || chord<span*(longitudinal?.74:.84))return null;
  const dx=(b.x-a.x)/chord,dz=(b.z-a.z)/chord;
  function targetAt(s){
    // Aim through a small cluster of sockets to absorb local cable kinks.
    const near=track.at(s-.28),mid=track.at(s),far=track.at(s+.28);
    const tx=(near.x+2*mid.x+far.x)/4,tz=(near.z+2*mid.z+far.z)/4;
    return {x:tx,y:ground(tx,tz)+.17,z:tz};
  }
  function compose(along,across,height,s,fov){
    const x=a.x+dx*along-dz*across*side,z=a.z+dz*along+dx*across*side;
    return {position:{x,y:ground(x,z)+height,z},target:targetAt(s),fov};
  }
  function alongTrail(t,m,setback,offset,height,fov){
    const s=start+t*span;
    const front=track.dolly(s+1.8),back=track.dolly(s-1.8),mid=track.dolly(s);
    const width=Math.max(.001,distance(front,back));
    // Follow the broad bend while damping small reversals between sockets.
    const tx=.5*dx+.5*(front.x-back.x)/width,tz=.5*dz+.5*(front.z-back.z)/width;
    const norm=Math.hypot(tx,tz)||1;
    const x=(back.x+2*mid.x+front.x)/4-(tx*setback+tz*offset*side)/norm;
    const z=(back.z+2*mid.z+front.z)/4-(tz*setback-tx*offset*side)/norm;
    return {position:{x,y:ground(x,z)+height,z},target:targetAt(s+m*.3),fov};
  }
  let at;
  switch(mode){
    case 'walk':
      at=(t,m=0)=>alongTrail(t,m,4.8,1.45,1.72,68);
      break;
    case 'sky': {
      // First seek space above the canopy. In dense clearings use the highest
      // unobstructed oblique reveal rather than cutting through the crowns.
      const height=[[8.2,5.0],[5.8,3.6],[2.6,.8]][altitude];
      at=(t,m=0)=>compose(chord*(-.10+.76*t),(altitude===0?6.8:4.6)-2.3*t,height[0]+height[1]*t,
        start+(.42+.11*t)*span+m*.3,66);
      break;
    }
    case 'arc': {
      const radius=Math.min(6.4,.66*chord);
      at=(t,m=0)=>{
        const angle=(t-.5)*1.65;
        return compose(chord*.5+radius*Math.sin(angle),radius*Math.cos(angle),
          1.85+.50*t,start+.5*span+m*.32,62);
      };
      break;
    }
    case 'fibres':
      // A short, low transverse slide keeps one knot in close-up.
      at=(t,m=0)=>compose(chord*.5-.95+.6*t,-1.35+2.5*t,
        .48+.24*t,start+span*.47+Math.min(.85,span*.08)*t+m*.12,46);
      break;
    default:
      at=(t,m=0)=>alongTrail(t,m,altitude===0?6.1:4.5,altitude===0?2.2:1.8,
        altitude===0?1.82+.22*t:1.75+.2*t,62);
  }
  // Use actual dolly distance for obstruction sampling. Minimum shot time is
  // applied separately, so close-ups can linger without stretching the path.
  let length=0,previous=at(0).position;
  for(let i=1;i<=10;i++){
    const next=at(i/10).position;
    if(longitudinal && (next.x-previous.x)*dx+(next.z-previous.z)*dz<=0)return null;
    length+=Math.hypot(next.x-previous.x,next.y-previous.y,next.z-previous.z);previous=next;
  }
  return {family:mode,at,length,source:{track:track.id,start,end,side,altitude}};
}

function visibleFrom(index,ground,p,q){
  if(!queryLightOccluders(index,[p,q]).ok)return false;
  const intervals=Math.ceil(distance(p,q)/.5);
  for(let k=1;k<intervals;k++){
    const t=k/intervals;
    if(p.y+(q.y-p.y)*t<ground(p.x+(q.x-p.x)*t,p.z+(q.z-p.z)*t)+.04)return false;
  }
  return true;
}

function clearShot(shot,index,ground){
  const steps=Math.ceil(shot.length/.18),start=shot.at(0).position,end=shot.at(1).position;
  let previous=-Infinity;
  for(let i=0;i<=steps;i++){
    const p=shot.at(i/steps).position;
    const along=(p.x-start.x)*(end.x-start.x)+(p.z-start.z)*(end.z-start.z);
    if(along<=previous)return false;
    previous=along;
    if(!queryWalk(index,{...p,y:p.y-.12},{radius:.28,height:.28}).ok)return false;
    for(const lead of [-1,0,1]){
      const q=shot.at(i/steps,lead).target;
      if(!visibleFrom(index,ground,p,q))return false;
    }
  }
  return true;
}

// Score what is actually in the shot. A long rail with one tiny knot in
// its centre is less useful than a shorter one with an illuminated foreground
// and a second visible strand farther into the clearing.
function projectCamera({position:p,target:q,fov},aspect){
  const dx=q.x-p.x,dy=q.y-p.y,dz=q.z-p.z;
  const horizontal=Math.hypot(dx,dz)||.001,length=Math.hypot(horizontal,dy);
  const tan=Math.tan(fov*Math.PI/360);
  return point=>{
    const x=point.x-p.x,y=point.y-p.y,z=point.z-p.z,along=(x*dx+z*dz)/horizontal;
    const depth=(along*horizontal+y*dy)/length;
    if(depth<=.1)return null;
    const u=(z*dx-x*dz)/(horizontal*depth*tan*aspect);
    const v=(y*horizontal-along*dy)/(length*depth*tan);
    return Math.abs(u)<=.92 && Math.abs(v)<=.90?{u,v,depth}:null;
  };
}

function frameScore(pose,sockets,index,ground,aspect,mode,crowns){
  const project=projectCamera(pose,aspect),cells=new Set(),groups=new Set();
  let nearest=Infinity,farthest=0,visibleCount=0;
  for(const point of sockets){
    const screen=project(point);
    if(!screen || !visibleFrom(index,ground,pose.position,point))continue;
    if(crowns && crownClearance(pose.position,point,crowns,0)<=0)continue;
    const {u,v,depth}=screen;
    visibleCount++;
    cells.add(Math.floor((u+1)*2)+4*Math.floor((v+1)*2));
    groups.add(point.group);
    nearest=Math.min(nearest,depth);farthest=Math.max(farthest,depth);
  }
  if(!cells.size)return 0;
  const layers=clamp((farthest-nearest)/Math.max(1,nearest),0,1);
  const companion=mode==='sky'?Math.min(groups.size-1,2):layers*2;
  // Reward the actual fraction of the installation visible in a wide take.
  // A close-up is intentionally allowed to concentrate on one fibre.
  const extent=mode==='fibres'?0:visibleCount/sockets.length*(mode==='sky'?10:5);
  return cells.size+companion+extent;
}

// The walking index intentionally models trunks only. Build a conservative
// crown volume from the same family, variant and LOD meshes as the renderer.
// Keep separate half-metre bands so that space below a high canopy stays usable.
const crownShapes=new Map();
function crownBands(tree){
  const variant=treeVariantForDescriptor(tree),key=tree.familyId+':'+variant;
  if(crownShapes.has(key))return crownShapes.get(key);
  const bands=new Map();
  for(const lod of [0,1,2]){
    const asset=createAsset(tree.familyId,{variant,lod});
    for(const part of asset.parts){
      if(!part.materialRole.startsWith('foliage'))continue;
      const rounded=softenCrown(part.geometry);
      const vertices=rounded.getAttribute('position');
      for(let i=0;i<vertices.count;i+=3){
        let radius=0,lo=Infinity,hi=-Infinity;
        for(let j=i;j<i+3;j++){
          radius=Math.max(radius,Math.hypot(vertices.getX(j),vertices.getZ(j)));
          const y=vertices.getY(j);lo=Math.min(lo,y);hi=Math.max(hi,y);
        }
        // A tree's instance transform can widen the softened shape by 12%.
        for(let y=Math.floor(2*lo);y<=Math.floor(2*hi);y++){
          bands.set(y,Math.max(bands.get(y)??0,radius*1.12));
        }
      }
      rounded.dispose();
    }
  }
  const result=[...bands].map(([y,r])=>({y,r}));
  crownShapes.set(key,result);return result;
}

// Signed clearance of a finite sight segment, including both ends. Intersect
// its vertical interval first; a trunk-distance check at one height can miss
// the crown directly enclosing the eye.
function crownClearance(p,q,crowns,cutoff=Infinity){
  let best=Infinity;
  const dx=q.x-p.x,dy=q.y-p.y,dz=q.z-p.z,span=dx*dx+dz*dz;
  for(const tree of crowns){
    const along=span?((tree.x-p.x)*dx+(tree.z-p.z)*dz)/span:0;
    const nearest=clamp(along,0,1);
    if(Math.hypot(p.x+nearest*dx-tree.x,p.z+nearest*dz-tree.z)>tree.radius+Math.min(best,cutoff))continue;
    for(const band of tree.bands){
      if(Math.max(p.y,q.y)<band.bottom || Math.min(p.y,q.y)>band.top)continue;
      let lo=0,hi=1;
      if(Math.abs(dy)>.00001){
        const a=(band.bottom-p.y)/dy,b=(band.top-p.y)/dy;
        lo=Math.max(0,Math.min(a,b));hi=Math.min(1,Math.max(a,b));
      }
      const t=clamp(along,lo,hi);
      const gap=Math.hypot(p.x+t*dx-tree.x,p.z+t*dz-tree.z)-band.radius;
      if(gap<=0)return gap;
      best=Math.min(best,gap);
    }
  }
  return best;
}

export function createRibbonCoverage(site,index,ground,getAspect=()=>16/9,catalog=ribbonCatalog[site.id]){
  const verifiedCatalog=catalog?.signature && catalog.signature===ribbonGeometrySignature(site,index,ground)
    ? catalog.views : null;
  const sockets=site.registry.filter(p=>p.status==='used' && p.position && (p.address-1)%8===0)
    .map(p=>({...p.position,y:p.position.y+.17,group:p.objectId}));
  const spines=new Map();
  for(const strip of site.local.objects.flatMap(o=>o.strips)){
    const key=strip.cameraTrack??strip.id;
    if(!spines.has(key))spines.set(key,[]);
    spines.get(key).push(...(strip.cameraSpine?.map(i=>strip.pixels[i])??strip.pixels));
  }
  const tracks=[...spines.values()].filter(pixels=>pixels.length>=2)
    .map((pixels,id)=>Object.assign(makeTrack(pixels),{id}));
  const trees=index.objects.filter(o=>o.familyId?.startsWith('T') && Math.hypot(o.x-site.x,o.z-site.z)<36);
  let crowns;
  function skylight(shot){
    crowns??=trees.map(tree=>{
      const scale=tree.scale??1;
      const bands=crownBands(tree).map(({y,r})=>({
        bottom:tree.y+y*.5*scale-.15,top:tree.y+(y+1)*.5*scale+.15,radius:r*scale
      }));
      return {x:tree.x,z:tree.z,bands,radius:Math.max(0,...bands.map(b=>b.radius))};
    });
    let clearance=Infinity;
    const steps=Math.max(4,Math.ceil(shot.length/.45));
    for(let i=0;i<=steps;i++){
      const pose=shot.at(i/steps),p=pose.position,q=pose.target;
      // Keep a corridor around the centre, not just a zero-width sightline.
      clearance=Math.min(clearance,crownClearance(p,q,crowns));
      if(clearance<.85)return clearance;
    }
    return clearance;
  }
  const library=new Map();
  let aspect=0;
  function coverage(mode,altitude=0,extra=false){
    if(library.has(mode))return library.get(mode);
    const nearest=verifiedCatalog && Object.keys(verifiedCatalog).map(Number)
      .sort((a,b)=>Math.abs(a-aspect)-Math.abs(b-aspect))[0];
    const saved=Math.abs(nearest-aspect)<=.14 ? verifiedCatalog?.[nearest]?.[mode] : null;
    if(saved?.length){
      const restored=saved.map(([track,start,end,side,altitude,score,clearance,lowCrane])=>{
        const shot=shotFor(tracks[track],start,end,side,mode,ground,altitude);
        if(shot)Object.assign(shot,{score,clearance,lowCrane});
        return shot;
      }).filter(Boolean);
      if(restored.length===saved.length){library.set(mode,restored);return restored;}
    }
    const shots=[];
    for(const track of tracks){
      const span=Math.min(20,track.length);
      // A complete take, the far end, and a section through the middle. A new
      // entry can start farther along the same physical installation.
      for(const [fraction,portion] of (extra?[[.18,.85],[.72,.92],[.32,.62],[.64,.65],[.88,.59]]:[[0,1],[1,.72],[.46,.72],[.08,.65]])){
        const sides=new Map();
        for(const scale of [1,.78,.55]){
          const length=span*scale*portion,start=(track.length-length)*fraction;
          const end=start+length;
          for(const side of [1,-1]){
            const shot=shotFor(track,start,end,side,mode,ground,altitude);
            if(!shot || (mode==='flight' && shot.length<=4) || !clearShot(shot,index,ground))continue;
            if(mode==='sky' || mode==='flight'){
              shot.clearance=skylight(shot);
              if(shot.clearance<.85)continue;
              shot.lowCrane=mode==='sky' && altitude===2;
            }
            const score=Math.min(...[0,.5,1].map(t=>frameScore(shot.at(t),sockets,index,ground,aspect,mode,mode==='sky'?crowns:null)));
            if(!score)continue;
            shot.score=score;sides.set(side,shot);
          }
          if(sides.size)break;
        }
        shots.push(...sides.values());
      }
    }
    if(!shots.length && ((mode==='sky' && altitude<2) || (mode==='flight' && altitude===0)))return coverage(mode,altitude+1,extra);
    if(!shots.length && mode==='sky' && !extra)return coverage(mode,0,true);
    shots.sort((a,b)=>b.score-a.score || b.length-a.length);
    // Retain alternative entries and refrain from revisiting the emptiest
    // shots simply because a random ordinal happens to select one.
    while(shots.length>1 && shots.at(-1).score<shots[0].score*.55)shots.pop();
    library.set(mode,shots);
    return shots;
  }
  // Across a group of five takes, carry the subject of one shot into the next.
  // Start the following group on another strip. Indexed assembly is repeatable
  // when replaying show markers or jumping between clearings.
  let phrase=-1,planned=[];
  function fallback(ordinal,anchor){
    // Irregular or very short installations can lack a traversable rail. Hold
    // a safe nearby socket in frame until the next cut instead of flying blind.
    const ordered=anchor?sockets.toSorted((a,b)=>distance(a,anchor)-distance(b,anchor)):sockets;
    for(let i=0;i<ordered.length;i++){
      const target=ordered[(i+(anchor?0:ordinal))%ordered.length];
      for(let side=0;side<6;side++){
        const angle=(ordinal+side)*Math.PI/3;
        const x=target.x+2.2*Math.cos(angle),z=target.z+2.2*Math.sin(angle);
        const position={x,y:ground(x,z)+1.35,z};
        if(!queryWalk(index,{...position,y:position.y-.12},{radius:.28,height:.28}).ok ||
          !visibleFrom(index,ground,position,target))continue;
        return {family:'overview',length:6,at:()=>({position,target,fov:56})};
      }
    }
    return {family:'overview',length:8,at:t=>site.route((ordinal+t)/8)};
  }
  function pick(family,ordinal,anchor){
    const shots=coverage(family);
    const bank=shots.length?shots:coverage('flight');
    if(!bank.length)return fallback(ordinal,anchor);
    if(!anchor)return bank[ordinal%bank.length];
    const target={x:anchor.x,y:anchor.y??ground(anchor.x,anchor.z)+.17,z:anchor.z};
    let nearest=bank[0],best=Infinity;
    const visible=[];
    for(const shot of bank){
      const entry=shot.at(0),gap=distance(entry.target,target);
      if(gap<best){nearest=shot;best=gap;}
      const screen=projectCamera(entry,aspect)(target);
      if(screen && visibleFrom(index,ground,entry.position,target))
        visible.push({shot,gap,edge:Math.max(Math.abs(screen.u),Math.abs(screen.v))});
    }
    if(!visible.length)return nearest;
    visible.sort((a,b)=>a.gap-b.gap || a.edge-b.edge || b.shot.score-a.shot.score);
    const first=visible[0];
    // Preserve the source's prominence and framing while allowing another
    // clear side of the cable or an equally close neighbouring rail.
    const closeup=family==='fibres';
    const takes=visible.filter(t=>t.gap<=first.gap+(closeup?1.4:4.5) &&
      t.edge<=Math.max(first.edge,closeup?.38:.72) && t.shot.score>=first.shot.score*.74);
    // Interleave different portions before returning to the opposite side
    // of one stretch. Keep the same result when seeking a bookmarked take.
    const sections=[],alternates=[];
    for(const take of takes){
      const target=take.shot.at(0).target;
      if(sections.some(s=>distance(s.at(0).target,target)<1.4))alternates.push(take.shot);
      else sections.push(take.shot);
    }
    return [...sections,...alternates][ordinal%takes.length];
  }
  let last;
  const resolve=(mode,ordinal,anchor)=>{
    const nextAspect=Math.round(clamp(getAspect()||16/9,.2,4)*20)/20;
    if(aspect!==nextAspect){aspect=nextAspect;library.clear();phrase=-1;last=null;}
    if(anchor){
      if(last?.mode===mode && last.ordinal===ordinal && last.x===anchor.x && last.y===anchor.y && last.z===anchor.z)return last.shot;
      const shot=pick(shotFamily(mode,ordinal),ordinal,anchor);
      last={mode,ordinal,...anchor,shot};
      return shot;
    }
    if(mode!=='auto' && mode!=='cuts')return pick(mode,ordinal);
    const group=Math.floor(ordinal/5);
    if(group!==phrase){phrase=group;planned=[];}
    while(planned.length<=ordinal%5){
      const n=group*5+planned.length;
      planned.push(pick(shotFamily(mode,n),n,planned.at(-1)?.at(1).target));
    }
    return planned[ordinal%5];
  };
  resolve.exportCatalog=()=>Object.fromEntries([...library].map(([mode,shots])=>
    [mode,shots.map(({source,score,clearance,lowCrane})=>({...source,score,clearance,lowCrane}))]));
  resolve.catalogMatched=Boolean(verifiedCatalog);
  return resolve;
}

// Give a phrase boundary a generous editing window. A held note or silent
// input can finish a shot at the end of the strand without reversing it.
export function advanceRibbon(progress,length,dt,{rate,phraseChanged,age,mode,reduced}){
  const duration=Math.max(16,clamp(length/(reduced ? .52 : .8),18,32)/rate);
  const next=progress+dt/duration;
  const phrased=mode==='auto' || mode==='cuts';
  const ready=mode==='cuts' ? .48 : .60;
  return {progress:Math.min(1,next),cut:next>=1 || (phrased && !reduced && phraseChanged && age>=16 && next>=ready)};
}

// Land generated-score edits on a downbeat. The worklet's running beat clock
// keeps this in phase when tempo changes or playback resumes.
export function planRibbonEdit(progress,length,beat,bpm,rate,mode){
  if(mode==='program'){
    // The live score is arranged in sixteen bars. One take reads for two bars;
    // phase seven is composed as a quiet visual breath by the caller.
    const end=(Math.floor(beat/8)+1)*8;
    const seconds=(end-beat)*60/bpm;
    const endProgress=clamp(progress+(.8*rate*seconds)/Math.max(length,.01),progress,1);
    return {start:beat,end,progress,endProgress};
  }
  const beatsPerTake=mode==='cuts'?4:8;
  const seconds=Math.max(18,clamp(length/.8,18,32)/rate)*(1-progress);
  const ideal=beat+seconds*bpm/60;
  const end=Math.max(Math.ceil((beat+Math.max(.35,16*(1-progress)*bpm/60))/beatsPerTake),Math.round(ideal/beatsPerTake))*beatsPerTake;
  return {start:beat,end,progress};
}

export function programShotAtBeat(beat,shotCount=8){
  return Math.floor(Math.max(0,beat)/8)%shotCount;
}
