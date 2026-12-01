import * as THREE from '../../vendor/three/build/three.module.js';

// Single constant-diameter fibre, in metres, base centre at the origin.
// This describes the visible fibre only; wiring and addresses remain document data.
export function createOpticalRodGeometry({variant=0,lod=0}={}) {
  if(!Number.isInteger(variant)||variant<0||!Number.isInteger(lod)||lod<0||lod>2)throw Error('Invalid rod variant/LOD');
  const bend=[.055,.075,.09][variant%3],radius=.0035,segments=[8,6,4][lod];
  const curve=new THREE.QuadraticBezierCurve3(new THREE.Vector3(),new THREE.Vector3(.005,.12,0),new THREE.Vector3(bend,.18,0));
  const tube=new THREE.TubeGeometry(curve,segments,radius,4,false),plain=tube.toNonIndexed();
  const positions=Array.from(plain.attributes.position.array),normals=Array.from(plain.attributes.normal.array);
  const radial = [...normals];
  const ring=tube.attributes.position;
  for(const end of [0,segments]){
    const n=curve.getTangent(end/segments).multiplyScalar(end===0?-1:1),order=end===0?[0,1,2,0,2,3]:[0,2,1,0,3,2];
    for(const j of order){const k=end*5+j;positions.push(ring.getX(k),ring.getY(k),ring.getZ(k));normals.push(n.x,n.y,n.z);radial.push(tube.attributes.normal.getX(k),tube.attributes.normal.getY(k),tube.attributes.normal.getZ(k));}
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute('rodRadial',new THREE.Float32BufferAttribute(radial,3));
  geometry.computeBoundingBox();geometry.computeBoundingSphere();geometry.userData={kind:'optical-rod',variant:variant%3,lod,radiusMetres:radius,centrelineHeightMetres:.18};
  tube.dispose();plain.dispose();return geometry;
}
