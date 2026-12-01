import * as THREE from 'three';
import {clearingPlacement,neighbour} from './clearings.js';
import {createAsset} from '../les-v2/assets.js';

const families=['T01','T02','T03'];
const colors={bark:'#233a38',barkPale:'#57716c',foliage:'#28483b',foliageLight:'#35533f',foliageDark:'#163b36'};
const capacity=620;

// A finite backdrop around the authored flight area. Overlapping irregular
// stands leave openings at different depths, with stable placement on revisit.
export function distantStands(project){
  let seed=2166136261;
  for(const c of String(project.seed))seed=Math.imul(seed^c.charCodeAt(0),16777619);
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(const o of project.objects)for(const s of o.strips ?? [])for(const p of s.pixels){
    if(!p.position)continue;
    minX=Math.min(minX,p.position.x);maxX=Math.max(maxX,p.position.x);
    minZ=Math.min(minZ,p.position.z);maxZ=Math.max(maxZ,p.position.z);
  }
  if(!Number.isFinite(minX))return [];
  const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2,stands=[],occupied=new Set();
  const lane=neighbour[project.reference?.id] && project.views?.[0]?.camera?.target?.x!==undefined && project.world ? clearingPlacement(project) : null;
  const phase=random()*6.28;
  for(let i=0;i<180 && stands.length<capacity;i++){
    const angle=i*2.39996+phase+(random()-.5)*.25;
    const ring=[28,44,66][i%3]+random()*10+4*Math.sin(3*angle+phase);
    const centreX=cx+ring*Math.cos(angle),centreZ=cz+ring*Math.sin(angle);
    const species=Math.floor(random()*3),count=4+Math.floor(random()*7);
    for(let k=0;k<count && stands.length<capacity;k++){
      const a=random()*Math.PI*2,r=9*Math.sqrt(random());
      const x=centreX+Math.cos(a)*r,z=centreZ+Math.sin(a)*r;
      const clearance=Math.hypot(Math.max(minX-x,0,x-maxX),Math.max(minZ-z,0,z-maxZ));
      if(clearance<9 || Math.hypot(x-cx,z-cz)<21 || Math.abs(x)>103 || Math.abs(z)>103)continue;
      if(lane){
        const t=Math.max(0,Math.min(1,(x*lane.x+z*lane.z)/(lane.x*lane.x+lane.z*lane.z)));
        if(Math.hypot(x-lane.x*t,z-lane.z*t)<3)continue;
      }
      const cell=Math.floor(x/2.5)+','+Math.floor(z/2.5);
      if(occupied.has(cell))continue;
      occupied.add(cell);
      stands.push({x,z,kind:random()<.76?species:Math.floor(random()*3),height:.70+random()*.84,
        width:.74+random()*.55,yaw:random()*Math.PI*2,shade:.76+random()*.31});
    }
  }
  return stands;
}

// Two broad areas of forest floor, baked once into the terrain's existing vertex colours.
export function tintForestFloor(geometry,seed,sites){
  let hash=2166136261;
  for(const c of String(seed))hash=Math.imul(hash^c.charCodeAt(0),16777619);
  const angle=(hash>>>0)/4294967296*Math.PI*2;
  const sin=Math.sin(angle),cos=Math.cos(angle);
  const {position,color}=geometry.attributes;
  function patch(x,z,rx,rz){
    const d=x*x/(rx*rx)+z*z/(rz*rz);
    const t=Math.max(0,1-d);
    return t*t*(3-2*t);
  }
  for(let i=0;i<position.count;i++){
    let x=position.getX(i),z=-position.getY(i)+3;
    if(sites){
      let nearest,dist=Infinity;
      for(const site of sites.values()){
        const d=(x-site.x)**2+(z-site.z)**2;
        if(d<dist){nearest=site;dist=d;}
      }
      x-=nearest.x;z-=nearest.z;
    }
    const u=x*cos+z*sin,v=z*cos-x*sin;
    const bend=1.4*Math.sin(v*.23);
    const moss=patch(u+4+bend,v-1,7,13);
    const soil=patch(u-6+bend,v+4,6,10);
    color.setXYZ(i,color.getX(i)*(1+.40*moss+.12*soil),
      color.getY(i)*(1+.28*moss-.17*soil),color.getZ(i)*(1-.13*moss-.30*soil));
  }
  color.needsUpdate=true;
}

// Stamp soft contact and moon-side shade directly into the existing terrain grid.
export function shadeGround(geometry,base,descriptors){
  const {width,height,widthSegments:nx,heightSegments:nz}=geometry.parameters;
  const stepX=width/nx,stepZ=height/nz,stride=nx+1;
  const colors=geometry.attributes.color;
  colors.array.set(base);
  for(const d of descriptors){
    const tree=d.familyId.startsWith('T'), rock=d.familyId.startsWith('R');
    if(!tree && !rock)continue;
    const scale=d.scale??1;
    const widthMetres=tree?3.6*scale:Math.max(.85,(d.proxy?.radius??1.2)*1.55)*scale;
    const depthMetres=widthMetres*(tree?1.24:.95);
    const cx=d.x+widthMetres*.2,cz=d.z-depthMetres*.27;
    const x0=Math.max(0,Math.ceil((cx-widthMetres+width/2)/stepX));
    const x1=Math.min(nx,Math.floor((cx+widthMetres+width/2)/stepX));
    const z0=Math.max(0,Math.ceil((cz-depthMetres+height/2)/stepZ));
    const z1=Math.min(nz,Math.floor((cz+depthMetres+height/2)/stepZ));
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      const dx=(x*stepX-width/2-cx)/widthMetres,dz=(z*stepZ-height/2-cz)/depthMetres;
      const weight=Math.max(0,1-dx*dx-dz*dz);
      const shade=1-(tree ? .45 : .36)*weight*weight;
      const at=(z*stride+x)*3;
      for(let c=0;c<3;c++)colors.array[at+c]=Math.max(base[at+c]*.46,colors.array[at+c]*shade);
    }
  }
  colors.needsUpdate=true;
}

export function createDepthForest(scene,groundY,ambientScale=1){
  const group=new THREE.Group(),clock={value:0},matrix=new THREE.Matrix4(),dummy=new THREE.Object3D(),color=new THREE.Color();
  scene.add(group);
  const batches=families.map(family=>createAsset(family,{variant:0,lod:2}).parts.map(part=>{
    const geo=part.geometry.clone(),birth=new THREE.InstancedBufferAttribute(new Float32Array(capacity),1);
    geo.setAttribute('standBirth',birth);
    // Interpolate a baked vertical gradient across each distant crown.
    geo.computeBoundingBox();
    const pos=geo.attributes.position,box=geo.boundingBox;
    const tones=new Float32Array(pos.count*3);
    for(let i=0;i<pos.count;i++){
      const h=(pos.getY(i)-box.min.y)/Math.max(.001,box.max.y-box.min.y);
      const tone=.68+.43*h;
      tones.fill(tone,3*i,3*i+3);
    }
    geo.setAttribute('color',new THREE.BufferAttribute(tones,3));
    const mat=new THREE.MeshBasicMaterial({vertexColors:true,color:colors[part.materialRole]??'#29463f',fog:true});
    mat.onBeforeCompile=shader=>{
      shader.uniforms.standTime=clock;
      shader.vertexShader='attribute float standBirth; uniform float standTime; varying float standFade;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nstandFade=smoothstep(0.,1.15,standTime-standBirth);');
      shader.fragmentShader='varying float standFade;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(standFade<1. && fract(dot(floor(gl_FragCoord.xy),vec2(.75487767,.56984029)))>standFade)discard;');
    };
    const mesh=new THREE.InstancedMesh(geo,mat,capacity);mesh.count=0;
    // The fixed envelope avoids recomputing bounds for every few appended trees.
    mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,10,0),165);
    group.add(mesh);
    const local=new THREE.Matrix4().compose(new THREE.Vector3(...part.position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...part.rotation)),new THREE.Vector3(...part.scale));
    return {mesh,birth,local};
  }));
  let key,queue=[],cursor=0,last=0,revealUntil=0;
  return {
    shadeGround,tintForestFloor,
    reset(project){
      const next=project.seed+'|'+project.reference?.id;
      if(key===next)return;
      key=next;queue=distantStands(project);cursor=0;last=0;revealUntil=0;
      const camera=project.views[0].camera,eye=camera.position,target=camera.target;
      const length=Math.hypot(target.x-eye.x,target.z-eye.z)||1;
      const order=p=>{
        const x=p.x-eye.x,z=p.z-eye.z,front=(x*(target.x-eye.x)+z*(target.z-eye.z))/length;
        return Math.hypot(x,z)+(front<0?38:0);
      };
      queue.sort((a,b)=>order(a)-order(b));
      for(const parts of batches)for(const {mesh} of parts)mesh.count=0;
    },
    tick(now){
      const seconds=now/1000;clock.value=seconds;
      if(cursor===queue.length)return seconds<revealUntil;
      const allowance=Math.min(8,Math.floor((seconds-last)*100));
      if(allowance<1)return seconds<revealUntil;
      last=seconds;revealUntil=seconds+1.2;
      for(let j=0;j<allowance && cursor<queue.length;j++){
        const tree=queue[cursor++];
        dummy.position.set(tree.x,groundY(tree.x,tree.z)-.05,tree.z);
        dummy.rotation.set(0,tree.yaw,0);dummy.scale.set(tree.width,tree.height,tree.width);dummy.updateMatrix();
        color.setScalar(tree.shade*ambientScale);
        for(const {mesh,birth,local} of batches[tree.kind]){
          const slot=mesh.count++;
          mesh.setMatrixAt(slot,matrix.multiplyMatrices(dummy.matrix,local));mesh.setColorAt(slot,color);birth.setX(slot,seconds);
          mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;birth.needsUpdate=true;
        }
      }
      return true;
    },
    dispose(){for(const mesh of group.children){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();}group.removeFromParent();}
  };
}
