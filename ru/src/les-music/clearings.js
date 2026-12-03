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
// Peak half-width, typical distance between centre crossings, and scale of
// the slow pressure change, all in metres along the original drawing.
const brush={
  author:[.77,.33,5.2],orbits:[.52,.32,6.1],river:[.96,.28,5.6],
  crown:[.72,.34,4.7],pulsar:[.83,.32,4.5],garden:[1.02,.29,3.8],
  rain:[.59,.34,5.6],fracture:[.90,.32,3.9],mirror:[.78,.30,5.9],
  velvet:[1.16,.27,5.2]
};

// Keep the total cable run while varying successive intervals independently.
// Cap long intervals, then give their excess to the remaining intervals.
function scatterAlong(curve,arc,n,random){
  const run=arc.at(-1),minimum=Math.min(.012,run/n);
  const weights=Array.from({length:n},()=>.035+random()**3),gaps=new Array(n);
  let remaining=run-n*minimum,active=weights.map((_,i)=>i);
  while(active.length){
    const sum=active.reduce((a,i)=>a+weights[i],0);
    const long=active.filter(i=>remaining*weights[i]/sum>.285-minimum);
    if(!long.length){for(const i of active)gaps[i]=minimum+remaining*weights[i]/sum;break;}
    for(const i of long){gaps[i]=.285;remaining-=.285-minimum;}
    active=active.filter(i=>gaps[i]===undefined);
  }
  const points=[];
  let at=0,k=1;
  for(const gap of gaps){
    while(k<arc.length-1 && arc[k]<at)k++;
    const t=(at-arc[k-1])/(arc[k]-arc[k-1]||1),a=curve[k-1],b=curve[k];
    points.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);at+=gap;
  }
  return points;
}
function brushStroke(axis,original,profile,seed,project,from,to){
  const [radius,pitch,period]=profile,metres=length(axis);
  const grid=sample(axis,Math.max(3,Math.ceil(metres/.06)+1));
  let state=seed;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const phase=random()*6.28,second=random()*6.28;
  function point(s,offset){
    const u=Math.min(grid.length-1,Math.max(0,s/metres*(grid.length-1)));
    const k=Math.min(grid.length-2,Math.floor(u)),t=u-k,a=grid[k],b=grid[k+1];
    const dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz)||1;
    return [a[0]+t*dx-offset*dz/d,a[1]+t*dz+offset*dx/d];
  }
  const lobes=[];
  let total=0,side=1;
  for(let a=from;a<to-1e-7;){
    const b=Math.min(to,a+pitch*(.72+.65*random()));
    const m=(a+b)/2;
    const pressure=(.5+.5*Math.sin(m*2*Math.PI/period+phase+.76*Math.sin(.63*m+second)))**1.25;
    const width=radius*(.07+.93*pressure)*(.79+.38*random())*Math.min(1,(b-a)/pitch);
    const skew=.84+.35*random();
    const curve=Array.from({length:15},(_,j)=>{
      const t=j/14;
      return point(a+(b-a)*t,side*width*Math.sin(Math.PI*t**skew));
    });
    const heights=curve.map(([x,z])=>terrainHeight(x,z,project.seed,project.world.terrain)),arc=[0];
    for(let i=1;i<curve.length;i++)arc.push(arc[i-1]+Math.hypot(curve[i][0]-curve[i-1][0],
      curve[i][1]-curve[i-1][1],heights[i]-heights[i-1]));
    const run=arc.at(-1);lobes.push({curve,arc,run});total+=run;side=-side;a=b;
  }
  // Expand a continuous cable into 100-address physical strips. Distribute
  // sockets by cable length, including every crossing for a smooth camera rail.
  const count=Math.max(2,Math.ceil(total/14)),sockets=[],rail=[];
  let used=0,base=0,weight=0,cumulative=0;
  for(const lobe of lobes){
    lobe.minimum=Math.ceil(lobe.run/.245);base+=lobe.minimum;
    lobe.density=lobe.run*(.18+2.5*random()**2);weight+=lobe.density;
  }
  const extras=count*100-1-base;
  if(extras<0)throw Error('Insufficient sockets for brush stroke');
  for(const lobe of lobes){
    const next=cumulative+lobe.density;
    const steps=lobe.minimum+Math.round(extras*next/weight)-Math.round(extras*cumulative/weight);
    rail.push(used);sockets.push(...scatterAlong(lobe.curve,lobe.arc,steps,random));
    used+=steps;cumulative=next;
  }
  rail.push(used);sockets.push(point(to,0));
  const indices=new Set(rail);
  return Array.from({length:count},(_,s)=>{
    const strip=s===0?original:{...original,id:original.id+'-pass-'+s,pixels:original.pixels.map(p=>({...p}))};
    strip.cameraTrack=original.id;strip.cameraSpine=[];
    strip.pixels.forEach((p,i)=>{
      const k=s*100+i,[x,z]=sockets[k];
      p.position={x,z,y:terrainHeight(x,z,project.seed,project.world.terrain)};
      if(indices.has(k))strip.cameraSpine.push(i);
    });
    return strip;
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
  const expanded=new Map();
  for(const f of figures){
    const seed=Number(id.slice(-2))*7919+index*283;
    const axis=loosenContour(sample(f.path,100*f.count),f.metres,seed),metres=length(axis),parts=[];
    for(let s=0;s<f.count;s++){
      const original=strips[index++];
      const batch=brushStroke(axis,original,brush[preset.id],seed,project,
        metres*s/f.count+.025,metres*(s+1)/f.count-.025);
      expanded.set(original,batch);parts.push(...batch);
    }
    parts.forEach((strip,i)=>{
      strip.name=f.name;
      strip.groupIds=[...(strip.groupIds??[]),`music-contour/${i}/${parts.length}`];
    });
  }
  for(const object of project.objects){
    object.strips=object.strips.flatMap(s=>expanded.get(s));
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
