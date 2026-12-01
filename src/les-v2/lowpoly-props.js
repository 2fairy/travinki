import * as THREE from '../../vendor/three/build/three.module.js';
import { ConvexGeometry } from '../../vendor/three/examples/jsm/geometries/ConvexGeometry.js';

// Metres, Y-up. Closed coarse surfaces; face normals define intentional broad planes.
export const LOWPOLY_PROPS_VERSION='lowpoly-props-draft-2';
const V=p=>new THREE.Vector3(...p);
function surface(){
 const positions=[],normals=[];
 function face(points,inside){
  let p=points.map(V),n=p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize();
  const center=p.reduce((sum,v)=>sum.add(v),new THREE.Vector3()).multiplyScalar(1/p.length);
  if(n.dot(center.sub(V(inside)))<0){p=p.reverse();n.negate();}
  for(let i=1;i<p.length-1;i++)for(const v of [p[0],p[i],p[i+1]]){positions.push(v.x,v.y,v.z);normals.push(n.x,n.y,n.z);}
 }
 function finish(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));g.computeBoundingBox();g.computeBoundingSphere();return g;}
 return{face,finish};
}
function ringSolid(out,rings,inside){
 const n=rings[0].length;
 out.face(rings[0],inside);out.face(rings.at(-1),inside);
 for(let r=1;r<rings.length;r++)for(let i=0;i<n;i++){const j=(i+1)%n;out.face([rings[r-1][i],rings[r-1][j],rings[r][j],rings[r][i]],inside);}
}
function rock(id,variant,lod){
 // A broad fractured boulder, not three stacked parallel polygon rings.
 // The convex hull makes every visible plane real and keeps all faces closed.
 const points=[],n=[9,7,5][lod],phase=.21+variant*.28;
 const sx=id==='R01'?1.32:1.02,sz=id==='R01'?1.02:.87;
 const height=(id==='R01'?.93:1.16)*[1,.9,.96][variant];
 for(let i=0;i<n;i++){
  const a=phase+i*Math.PI*2/n,rad=.88+.09*Math.sin(a*3+variant*.8);
  points.push(V([Math.cos(a)*rad*sx,-.055,Math.sin(a)*rad*sz]));
  // Independent shoulder angles/heights break vertical extrusion and flat bands.
  const b=a+.07*Math.sin(a*2+variant),r=rad*(.70+.13*Math.cos(a*2+.6));
  points.push(V([(Math.cos(b)*r-.05)*sx,height*(.29+.13*Math.sin(a*2+.8)),Math.sin(b)*r*sz]));
 }
 // An off-centre broken ridge: no horizontal regular top cap.
 points.push(V([-.27*sx,height*.83,.10*sz]),V([.16*sx,height,-.15*sz]),V([.39*sx,height*.68,.18*sz]));
 const geometry=new ConvexGeometry(points);geometry.computeBoundingBox();geometry.computeBoundingSphere();return geometry;
}
function tapered(out,from,to,r0,r1,sides,phase=0){
 const a=V(from),b=V(to),axis=b.clone().sub(a).normalize(),basis=new THREE.Vector3(0,1,0);
 if(Math.abs(axis.dot(basis))>.95)basis.set(1,0,0);
 const u=basis.cross(axis).normalize(),v=axis.clone().cross(u).normalize();
 const rings=[a,b].map((center,r)=>Array.from({length:sides},(_,i)=>{const theta=phase+i*Math.PI*2/sides;return center.clone().addScaledVector(u,Math.cos(theta)*(r?r1:r0)).addScaledVector(v,Math.sin(theta)*(r?r1:r0)).toArray();}));
 ringSolid(out,rings,a.clone().add(b).multiplyScalar(.5).toArray());
}
function stump(variant,lod){
 const out=surface(),n=[8,6,5][lod],height=.72-variant*.04,phase=variant*.23;
 const rings=[{y:-.035,r:.43},{y:.24,r:.35},{y:height,r:.285}].map(({y,r})=>Array.from({length:n},(_,i)=>{const a=i*Math.PI*2/n+phase;return[Math.cos(a)*r,y,Math.sin(a)*r];}));
 ringSolid(out,rings,[0,height*.4,0]);
 const count=4; // Keep root directions stable across LOD transitions.
 for(let i=0;i<count;i++){
  const a=i*Math.PI*2/count+phase+[.09,-.15,.2,-.07][i],reach=.54+.065*Math.sin(i*2+variant),w=.105;
  const pt=(r,t,y)=>[Math.cos(a)*r-Math.sin(a)*t,y,Math.sin(a)*r+Math.cos(a)*t];
  const points=[pt(.23,-w,-.03),pt(.23,w,-.03),pt(reach,w*.65,-.03),pt(reach,-w*.65,-.03),pt(.26,-w,.37),pt(.26,w,.37),pt(reach,w*.65,.035),pt(reach,-w*.65,.035)];
  const inside=pt((reach+.26)/2,0,.09);
  for(const indices of [[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]])out.face(indices.map(j=>points[j]),inside);
 }
 return out.finish();
}
function log(variant,lod){
 const out=surface(),sides=[8,6,5][lod],phase=.17+variant*.13;
 const a=V([-1.55,.32,0]),b=V([1.55,.26,.15]),axis=b.clone().sub(a).normalize();
 const u=new THREE.Vector3(0,1,0).cross(axis).normalize(),v=axis.clone().cross(u).normalize();
 const stations=lod===2?[0,1]:[0,.53,1];
 const rings=stations.map(t=>Array.from({length:sides},(_,i)=>{
  const theta=phase+i*Math.PI*2/sides;
  const radius=(.335*(1-t)+.26*t)*(.9+.08*Math.sin(theta*3+variant+t*1.7));
  const center=a.clone().lerp(b,t);
  if(t>0&&t<1)center.addScaledVector(u,.025).addScaledVector(v,.025);
  // Small uneven breaks at the cut ends, safely inside the capsule end caps.
  const broken=(t===0||t===1)?.035*Math.sin(theta*2+variant):0;
  return center.addScaledVector(axis,broken).addScaledVector(u,Math.cos(theta)*radius).addScaledVector(v,Math.sin(theta)*radius).toArray();
 }));
 // Non-planar longitudinal quads are split into actual facets, not fake normals.
 const inside=a.clone().add(b).multiplyScalar(.5).toArray();
 for(const ring of [rings[0],rings.at(-1)]){
  const center=ring.reduce((sum,p)=>sum.add(V(p)),new THREE.Vector3()).multiplyScalar(1/sides).toArray();
  for(let i=0;i<sides;i++)out.face([center,ring[i],ring[(i+1)%sides]],inside);
 }
 for(let r=1;r<rings.length;r++)for(let i=0;i<sides;i++){
  const j=(i+1)%sides;
  out.face([rings[r-1][i],rings[r-1][j],rings[r][j]],inside);
  out.face([rings[r-1][i],rings[r][j],rings[r][i]],inside);
 }
 tapered(out,[.45,.38,.1],[1.02,.91,.68],.115,.065,lod===2?4:5,variant*.21);
 return out.finish();
}
export function buildLowPolyProps(id,variant,lod,b){
 if(!['R01','R02','W01','W02'].includes(id))return false;
 if(!Number.isInteger(variant)||variant<0||variant>2||!Number.isInteger(lod)||lod<0||lod>2)throw new RangeError('Props variant and LOD must be 0..2');
 const geometry=id.startsWith('R')?rock(id,variant,lod):id==='W01'?stump(variant,lod):log(variant,lod);
 b.add(geometry,id==='R01'?'stone':id==='R02'?'stonePale':'deadWood');return true;
}
