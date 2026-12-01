import {SCENE_PRESETS} from '../editor-next/presets.js';
import {rawRoute,localToWorld,length,sample} from '../editor-next/geometry.js';
import {createWorldReference} from '../les-v2/world-reference.js';
import {terrainHeight} from '../les-v2/world.js';

export const neighbour={'WR-05':'WR-02','WR-02':'WR-01','WR-01':'WR-05'};

export function musicClearing(id){
  const project=createWorldReference(id);
  composeInstallation(project,id);
  if(neighbour[id]){
    const end=clearingPlacement(project);
    const width=2.6,length=Math.hypot(end.x,end.z);
    const sx=width*end.z/length,sz=-width*end.x/length;
    project.world.clearings.push({id:'music-passage',blocksNature:true,polygon:[
      [sx,sz],[end.x+sx,end.z+sz],[end.x-sx,end.z-sz],[-sx,-sz]
    ]});
  }
  return project;
}

const compositions={
  'WR-01':'author','WR-02':'orbits','WR-03':'river','WR-04':'crown','WR-05':'pulsar',
  'WR-06':'garden','WR-07':'rain','WR-08':'fracture','WR-09':'mirror','WR-10':'velvet'
};
export function compositionName(id){
  return SCENE_PRESETS.find(p=>p.id===compositions[id]).name;
}
function bounds(points){
  let left=Infinity,right=-Infinity,near=Infinity,far=-Infinity;
  for(const [x,z] of points){
    left=Math.min(left,x);right=Math.max(right,x);near=Math.min(near,z);far=Math.max(far,z);
  }
  return {x:(left+right)/2,z:(near+far)/2,width:right-left,depth:far-near};
}
// Round on an arc-length grid so a densely tessellated star and a two-node
// polyline receive the same physical bend. Closed contours wrap at the seam.
function laidContour(path,phase){
  const metres=length(path),steps=Math.max(4,Math.ceil(metres/.065));
  const grid=sample(path,steps+1),last=grid[steps];
  const closed=Math.hypot(last[0]-grid[0][0],last[1]-grid[0][1])<.005;
  const reach=Math.min(15,Math.floor(steps/4));
  return grid.map((_,i)=>{
    let sx=0,sz=0,weight=0;
    for(let j=-reach;j<=reach;j++){
      const [u,v]=grid[closed?(i+j+steps)%steps:Math.max(0,Math.min(steps,i+j))],w=reach+1-Math.abs(j);
      sx+=u*w;sz+=v*w;weight+=w;
    }
    // Slowly varying offsets follow metres of ground, shared by neighbouring
    // sockets. The shorter ripple represents small placement deviations.
    const x=sx/weight,z=sz/weight;
    return [x+.085*Math.sin(.83*z+phase)+.027*Math.sin(2.1*x+.9*z+phase),
      z+.075*Math.cos(.71*x+phase)+.025*Math.sin(1.8*z-.7*x-phase)];
  });
}
// Lay a few loose stretches across the local tangent. Patch ends and contour
// seams stay pinned; adjacent physical strips share the same continuous path.
function loosenContour(points,metres,seed){
  if(metres<1.2)return points;
  let state=seed;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const count=Math.max(1,Math.round(metres/5)),cell=metres/count;
  const patches=Array.from({length:count},()=>{
    const width=cell*(.42+.37*random());
    return {start:(cell-width)*random(),width,amplitude:Math.min(.46,width*.14)*(.56+.44*random()),
      sign:random()<.5?-1:1,twist:random()*2*Math.PI};
  });
  return points.map(([x,z],i)=>{
    const distance=metres*i/(points.length-1),slot=Math.min(count-1,Math.floor(distance/cell));
    const patch=patches[slot],t=(distance-slot*cell-patch.start)/patch.width;
    if(t<=0 || t>=1)return [x,z];
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
    const dx=b[0]-a[0],dz=b[1]-a[1],span=Math.hypot(dx,dz)||1;
    const bend=patch.sign*patch.amplitude*Math.sin(Math.PI*t)**2
      *(.72+.58*Math.sin(2*Math.PI*t+patch.twist)+.21*Math.sin(4*Math.PI*t));
    return [x-dz*bend/span,z+dx*bend/span];
  });
}
// Give each mounting point a little play across and along the laid contour.
function staggerSockets(points,seed){
  let state=seed;
  const signed=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/2147483648-1;};
  return points.map(([x,z],i)=>{
    const a=points[Math.max(0,i-1)],b=points[Math.min(i+1,points.length-1)];
    const dx=b[0]-a[0],dz=b[1]-a[1],span=Math.hypot(dx,dz);
    if(span<.00001)return [x,z];
    const pitch=span/(i===0 || i===points.length-1?1:2);
    const across=signed()*Math.min(.048,pitch*.45);
    const along=signed()*Math.min(.016,pitch*.16);
    return [x+(dx*along-dz*across)/span,z+(dz*along+dx*across)/span];
  });
}
function composeInstallation(project,id){
  const strips=project.objects.flatMap(o=>o.strips);
  const site=bounds(strips.flatMap(s=>s.pixels.map(({position:p})=>[p.x,p.z])));
  const preset=SCENE_PRESETS.find(p=>p.id===compositions[id]);
  // Leave room on the two long pulsar contours for a second physical strip.
  const omitted=id==='WR-05'?['Вспышка 3','Вспышка 7','Передняя искра справа']:[];
  const figures=preset.document.objects.filter(o=>!o.solid && !omitted.includes(o.name)).map(o=>({
    name:o.name,path:rawRoute(o).map(p=>localToWorld(o,p)),count:1
  }));
  if(id==='WR-03')site.z-=1;
  if(id==='WR-08'){site.x+=1;site.z-=2;}
  const drawing=bounds(figures.flatMap(f=>f.path));
  for(const [i,f] of figures.entries()){
    f.path=f.path.map(([x,z])=>[site.x+(x-drawing.x)*site.width/drawing.width,
      site.z+(z-drawing.z)*site.depth/drawing.depth]);
    f.path=laidContour(f.path,i*2.4+Number(id.slice(-2)));
    f.metres=length(f.path);
  }
  // Keep small accents intact and spend remaining strips on the longest outlines.
  for(let i=figures.length;i<strips.length;i++){
    const next=figures.reduce((a,b)=>a.metres/a.count>=b.metres/b.count?a:b);
    next.count++;
  }
  let index=0;
  for(const f of figures){
    const seed=Number(id.slice(-2))*7919+index*283;
    const centre=sample(f.path,100*f.count);
    const loose=loosenContour(centre,f.metres,seed);
    // A tight turn can exhaust the slack in a physical link. Ease the whole
    // contour back together, keeping its strip junctions continuous.
    let positions;
    for(const amount of [1,.65,.35,0]){
      const layout=amount===1?loose:centre.map(([x,z],i)=>[
        x+(loose[i][0]-x)*amount,z+(loose[i][1]-z)*amount]);
      positions=staggerSockets(layout,seed).map(([x,z])=>({
        x,y:terrainHeight(x,z,project.seed,project.world.terrain),z
      }));
      if(positions.every((p,i)=>{
        if(i%100===0)return true;
        const prev=positions[i-1],strip=strips[index+Math.floor(i/100)];
        return Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z)<=strip.connectionLengthMetres;
      }))break;
    }
    for(let s=0;s<f.count;s++){
      const strip=strips[index++];
      strip.name=f.name;
      strip.groupIds=[...(strip.groupIds??[]),`music-contour/${s}/${f.count}`];
      strip.pixels.forEach((pixel,i)=>{
        pixel.position=positions[100*s+i];
      });
    }
  }
  for(const object of project.objects){
    const names=[...new Set(object.strips.map(strip=>strip.name))];
    object.name=names.length===1?names[0]:names[0]+' · '+names.at(-1);
  }
}

// Place the incoming clearing beyond the current one. Reuse the same transform
// for the distant light pattern and the last camera pose before the scene swap.
export function clearingPlacement(project){
  const {position,target}=project.views[0].camera;
  const dx=target.x-position.x,dz=target.z-position.z,len=Math.hypot(dx,dz)||1;
  return {x:target.x+dx/len*12+dz/len*2,z:target.z+dz/len*12-dx/len*2};
}
