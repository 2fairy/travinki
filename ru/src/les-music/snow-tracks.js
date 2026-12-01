import * as THREE from 'three';

// The terrain is a 1.71875 m grid. Only cells touched by these short tracks
// receive extra vertices; the rest retain the original indexed triangles.
const subdivisions=24;
const detailSubdivisions=6;
const trails=[
  {site:'WR-01',kind:'boot',count:4,offset:.46},
  {site:'WR-01',kind:'paw',count:6,offset:-.58},
  {site:'WR-05',kind:'paw',count:6,offset:.48},
  {site:'WR-08',kind:'boot',count:4,offset:-.48},
];

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const kernel=(x,z,cx,cz,rx,rz)=>{
  const d=Math.hypot((x-cx)/rx,(z-cz)/rz);
  const t=clamp(1-d,0,1);
  return t*t*(3-2*t);
};

function imprintDepth(x,z,mark){
  const dx=x-mark.x,dz=z-mark.z;
  const along=dx*mark.forward.x+dz*mark.forward.z;
  const across=-dx*mark.forward.z+dz*mark.forward.x;
  if(mark.kind==='boot'){
    const toe=kernel(across,along,.012,.075,.068,.102);
    const bridge=kernel(across,along,0,-.015,.043,.086);
    const heel=kernel(across,along,-.004,-.096,.051,.072);
    return mark.depth*Math.max(toe,bridge*.55,heel*.82);
  }
  const pad=kernel(across,along,0,-.025,.063,.061);
  let toes=0;
  for(let i=0;i<4;i++)toes=Math.max(toes,kernel(across,along,(i-1.5)*.041,.068+(i===0||i===3?-.012:0),.023,.027));
  return mark.depth*Math.max(pad,toes*.72);
}

const ring=d=>{
  const t=clamp(1-Math.abs(d-1.10)/.22,0,1);
  return t*t*(3-2*t);
};
function imprintRim(x,z,mark){
  const dx=x-mark.x,dz=z-mark.z;
  const along=dx*mark.forward.x+dz*mark.forward.z;
  const across=-dx*mark.forward.z+dz*mark.forward.x;
  if(mark.kind==='boot')return Math.max(
    ring(Math.hypot((across-.012)/.068,(along-.075)/.102)),
    ring(Math.hypot((across+.004)/.051,(along+.096)/.072)));
  let rim=ring(Math.hypot(across/.063,(along+.025)/.061));
  for(let i=0;i<4;i++)rim=Math.max(rim,ring(Math.hypot(
    (across-(i-1.5)*.041)/.023,
    (along-.068-(i===0||i===3?-.012:0))/.027)));
  return rim;
}

function footprintRadius(kind){return kind==='boot'?.20:.15;}
function isClear(p,kind,lights,obstacles){
  const radius=footprintRadius(kind);
  for(const light of lights)if(Math.hypot(p.x-light.x,p.z-light.z)<radius+.18)return false;
  for(const o of obstacles)if(Math.hypot(p.x-o.x,p.z-o.z)<radius+(o.proxy?.radius??.45)+.12)return false;
  return true;
}

// Positions come from the same world and camera routes as the live clearing.
// A trail is kept only if every print has room among the real sockets/trees.
export function planSnowTracks(world){
  if(!world?.sites)return [];
  const marks=[];
  for(const plan of trails){
    const site=world.sites.get(plan.site);
    if(!site?.route)continue;
    const lights=(site.registry??[]).map(p=>p.position).filter(Boolean);
    const obstacles=(world.descriptors??[]).filter(d=>Math.hypot(d.x-site.x,d.z-site.z)<19 && d.proxy?.blocksWalk);
    const step=plan.kind==='boot'?.52:.29;
    let accepted;
    for(const t of [.08,.16,.25,.35,.47,.59,.70,.80]){
      const a=site.route(Math.max(0,t-.012)).position,b=site.route(Math.min(.98,t+.012)).position;
      const length=Math.hypot(b.x-a.x,b.z-a.z)||1;
      const forward={x:(b.x-a.x)/length,z:(b.z-a.z)/length};
      const side={x:-forward.z,z:forward.x};
      const middle=site.route(t).position;
      const candidate=[];
      for(let i=0;i<plan.count;i++){
        const along=(i-(plan.count-1)/2)*step;
        const lateral=plan.offset+(i%2?.085:-.085);
        const x=middle.x+along*forward.x+lateral*side.x;
        const z=middle.z+along*forward.z+lateral*side.z;
        const print={x,z,forward,kind:plan.kind,site:plan.site,
          depth:plan.kind==='boot'?.025+(i%3)*.002:.016+(i%2)*.002};
        if(!isClear(print,plan.kind,lights,obstacles))break;
        candidate.push(print);
      }
      if(candidate.length===plan.count){accepted=candidate;break;}
    }
    if(accepted)marks.push(...accepted);
  }
  return marks;
}

function geometryGrid(geometry){
  const p=geometry.parameters;
  if(!geometry.index || !p?.widthSegments || !p?.heightSegments || !geometry.attributes.uv || !geometry.attributes.color)
    throw new TypeError('Expected indexed terrain plane with position, uv and color');
  return {nx:p.widthSegments,nz:p.heightSegments,width:p.width,height:p.height,
    dx:p.width/p.widthSegments,dz:p.height/p.heightSegments};
}

export function createTrackedSnowGeometry(baseGeometry,world){
  const marks=planSnowTracks(world),grid=geometryGrid(baseGeometry);
  if(!marks.length)return baseGeometry.clone();
  const {nx,nz,width,height,dx,dz}=grid;
  const affected=new Set();
  for(const mark of marks){
    const radius=.26; // Includes the low snow rim outside the actual print.
    const imin=clamp(Math.floor((mark.x-radius+width/2)/dx),0,nx-1);
    const imax=clamp(Math.floor((mark.x+radius+width/2)/dx),0,nx-1);
    const jmin=clamp(Math.floor((mark.z-radius+height/2)/dz),0,nz-1);
    const jmax=clamp(Math.floor((mark.z+radius+height/2)/dz),0,nz-1);
    for(let j=jmin;j<=jmax;j++)for(let i=imin;i<=imax;i++)affected.add(j*nx+i);
  }
  const old=baseGeometry.attributes;
  const positions=Array.from(old.position.array),uvs=Array.from(old.uv.array),colors=Array.from(old.color.array);
  const normals=Array.from(old.normal.array),indices=[];
  const oldIndex=baseGeometry.index.array;
  const stride=nx+1;
  const blend=(attr,ids,weights,component)=>ids.reduce((sum,id,n)=>sum+weights[n]*attr.array[id*attr.itemSize+component],0);
  let detailCells=0;
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const cell=j*nx+i;
    if(!affected.has(cell)){
      const offset=cell*6;
      for(let k=0;k<6;k++)indices.push(oldIndex[offset+k]);
      continue;
    }
    const a=j*stride+i,b=(j+1)*stride+i,c=b+1,d=a+1;
    const minX=-width/2+i*dx,minZ=-height/2+j*dz;
    const cellMarks=marks.filter(mark=>
      mark.x>minX-.24 && mark.x<minX+dx+.24 && mark.z>minZ-.24 && mark.z<minZ+dz+.24);
    const profile=(x,z)=>{
      let depth=0,rim=0;
      for(const mark of cellMarks)if(Math.abs(x-mark.x)<.26 && Math.abs(z-mark.z)<.26){
        depth=Math.max(depth,imprintDepth(x,z,mark));
        rim=Math.max(rim,imprintRim(x,z,mark));
      }
      rim*=1-clamp(depth/.014,0,1);
      return {depth,rim,displacement:depth-.003*rim};
    };
    const sample=(x,z)=>profile(x,z).displacement;
    const vertex=(fx,fz,edgeDepth,edgeNormal,edgeColor)=>{
      const lower=fx+fz<=1;
      const ids=lower?[a,b,d]:[b,c,d];
      const weights=lower?[1-fx-fz,fz,fx]:[1-fx,fx+fz-1,1-fz];
      const x=minX+fx*dx,z=minZ+fz*dz;
      const {depth,rim,displacement}=profile(x,z);
      positions.push(x,-z,blend(old.position,ids,weights,2)-(edgeDepth??displacement));
      for(let k=0;k<2;k++)uvs.push(blend(old.uv,ids,weights,k));
      const shade=1-.46*clamp(depth/.028,0,1)+.12*rim;
      for(let k=0;k<3;k++)colors.push(edgeColor?edgeColor[k]:blend(old.color,ids,weights,k)*shade);
      if(edgeNormal){normals.push(...edgeNormal);return;}
      const epsilon=.008;
      const gx=(sample(x+epsilon,z)-sample(x-epsilon,z))/(2*epsilon);
      const gz=(sample(x,z+epsilon)-sample(x,z-epsilon))/(2*epsilon);
      const n=new THREE.Vector3(blend(old.normal,ids,weights,0)+gx,
        blend(old.normal,ids,weights,1)-gz,blend(old.normal,ids,weights,2)).normalize();
      normals.push(n.x,n.y,n.z);
    };
    const cellStart=positions.length/3;
    for(let v=0;v<=subdivisions;v++)for(let u=0;u<=subdivisions;u++){
      vertex(u/subdivisions,v/subdivisions);
    }
    const row=subdivisions+1;
    const detailMask=new Uint8Array(subdivisions*subdivisions);
    for(let v=0;v<subdivisions;v++)for(let u=0;u<subdivisions;u++){
      const cx=minX+(u+.5)*dx/subdivisions,cz=minZ+(v+.5)*dz/subdivisions;
      detailMask[v*subdivisions+u]=Number(cellMarks.some(mark=>{
        const x=cx-mark.x,z=cz-mark.z;
        const along=x*mark.forward.x+z*mark.forward.z;
        const across=-x*mark.forward.z+z*mark.forward.x;
        return mark.kind==='boot'?
          Math.hypot(across/.12,(along-.075)/.14)<1 || Math.hypot(across/.10,(along+.096)/.11)<1:
          Math.hypot(across/.13,(along-.035)/.14)<1;
      }));
    }
    for(let v=0;v<subdivisions;v++)for(let u=0;u<subdivisions;u++){
      const aa=cellStart+v*row+u,bb=aa+row,cc=bb+1,dd=aa+1;
      if(detailMask[v*subdivisions+u]){
        detailCells++;
        const start=positions.length/3,micro=detailSubdivisions;
        const corner=(id,k)=>positions[id*3+k];
        const edge=(q0,q1,t,k)=>corner(q0,k)*(1-t)+corner(q1,k)*t;
        const normalEdge=(q0,q1,t)=>{
          const n=new THREE.Vector3(...[0,1,2].map(k=>normals[q0*3+k]*(1-t)+normals[q1*3+k]*t)).normalize();
          return [n.x,n.y,n.z];
        };
        const colorEdge=(q0,q1,t)=>[0,1,2].map(k=>colors[q0*3+k]*(1-t)+colors[q1*3+k]*t);
        const baseHeight=(fx,fz)=>{
          const lower=fx+fz<=1,ids=lower?[a,b,d]:[b,c,d];
          const weights=lower?[1-fx-fz,fz,fx]:[1-fx,fx+fz-1,1-fz];
          return blend(old.position,ids,weights,2);
        };
        for(let mv=0;mv<=micro;mv++)for(let mu=0;mu<=micro;mu++){
          const sx=mu/micro,sz=mv/micro;
          const fx=(u+sx)/subdivisions,fz=(v+sz)/subdivisions;
          let endpoints,t;
          if(mv===0 && (v===0 || !detailMask[(v-1)*subdivisions+u])){endpoints=[aa,dd];t=sx;}
          else if(mv===micro && (v===subdivisions-1 || !detailMask[(v+1)*subdivisions+u])){endpoints=[bb,cc];t=sx;}
          else if(mu===0 && (u===0 || !detailMask[v*subdivisions+u-1])){endpoints=[aa,bb];t=sz;}
          else if(mu===micro && (u===subdivisions-1 || !detailMask[v*subdivisions+u+1])){endpoints=[dd,cc];t=sz;}
          if(endpoints){
            const edgeHeight=edge(...endpoints,t,2);
            vertex(fx,fz,baseHeight(fx,fz)-edgeHeight,normalEdge(...endpoints,t),colorEdge(...endpoints,t));
          }else vertex(fx,fz);
        }
        const microRow=micro+1;
        for(let mv=0;mv<micro;mv++)for(let mu=0;mu<micro;mu++){
          const x0=start+mv*microRow+mu,x1=x0+microRow;
          indices.push(x0,x1,x0+1,x1,x1+1,x0+1);
        }
        continue;
      }
      indices.push(aa,bb,dd,bb,cc,dd);
    }
  }
  const tracked=new THREE.BufferGeometry();
  tracked.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  tracked.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  tracked.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  tracked.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  tracked.setIndex(indices);tracked.computeBoundingSphere();tracked.computeBoundingBox();
  tracked.userData.snowTracks={marks:marks.length,refinedCells:affected.size,detailCells,triangles:indices.length/3};
  return tracked;
}
