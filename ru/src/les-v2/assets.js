import {buildLowPolyProps} from './lowpoly-props.js';
import {buildLowPolyGround} from './lowpoly-ground.js';
import {treeProxyForVariant} from './tree-variants.js';
import {buildReferenceNature, REFERENCE_NATURE_IDS} from './reference-nature-assets.js?v=forest-bough2';
import {surfaceTextureStyle, textureCoordinates} from './reference-materials.js';
import * as THREE from '../../vendor/three/build/three.module.js';
import { proxyForFamily } from './world.js';

/** Procedural, reusable geometry drafts. Metres, Y up, ground pivot at (0,0,0).
 *  Every result is cached by family/variant/LOD. Do not dispose individual parts;
 *  call disposeAssetCache only when the renderer no longer references any of them.
 */
export const R1_FAMILY_IDS = Object.freeze(['T01','T02','T03','W01','W02','W03','W04','S01','S04','G01','G04','G05','M01','R01','R02','D01']);
export const FAMILY_IDS = Object.freeze([
  'T01','T02','T03','T04','T05','T06','T07','T08','T09','T10',
  'W01','W02','W03','W04','W05','W06',
  'S01','S02','S03','S04','S05',
  'G01','G02','G03','G04','G05','G06','G07','G08',
  'M01','M02','M03','R01','R02','R03','R04','R05','D01','D02','D03',
  'T14','G12',...REFERENCE_NATURE_IDS,
]);

// sRGB base colours only; scene lighting and local TD response remain renderer-owned.
export const MATERIAL_ROLES = Object.freeze({
  bark: { color: '#526a70', roughness: 0.94, metalness: 0 },
  barkPale: { color: '#a7b8b4', roughness: 0.94, metalness: 0 },
  deadWood: { color: '#657476', roughness: 0.98, metalness: 0 },
  foliage: { color: '#275463', roughness: 0.96, metalness: 0, side: 'double' },
  foliageDark: { color: '#1b4652', roughness: 0.98, metalness: 0, side: 'double' },
  foliageLight: { color: '#437c83', roughness: 0.93, metalness: 0, side: 'double' },
  barkRidge: { color: '#405764', roughness: 0.99, metalness: 0 },
  barkSilver: { color: '#a9c4c0', roughness: 0.92, metalness: 0 },
  barkScar: { color: '#243f4b', roughness: 1, metalness: 0, side: 'double' },
  foliagePine: { color: '#316674', roughness: 0.96, metalness: 0, side: 'double' },
  foliageFir: { color: '#295a6a', roughness: 0.98, metalness: 0, side: 'double' },
  foliageBirch: { color: '#4c858b', roughness: 0.96, metalness: 0, side: 'double' },
  foliageUnder: { color: '#142d39', roughness: 0.98, metalness: 0, side: 'double' },
  fernLeaf: { color: '#2f797c', roughness: 0.97, metalness: 0 },
  fernYoungLeaf: { color: '#4c8986', roughness: 0.97, metalness: 0 },
  fernMatureLeaf: { color: '#397e80', roughness: 0.97, metalness: 0 },
  fernUnder: { color: '#143540', roughness: 0.99, metalness: 0 },
  fernStem: { color: '#28616b', roughness: 0.99, metalness: 0 },
  fallenBark: { color: '#375d64', roughness: 0.99, metalness: 0 },
  woodHeart: { color: '#658181', roughness: 0.96, metalness: 0 },
  woodRings: { color: '#546d70', roughness: 0.96, metalness: 0 },
  reed: { color: '#5a7779', roughness: 0.98, metalness: 0, side: 'double' },
  berry: { color: '#698b94', roughness: 0.86, metalness: 0 },
  flower: { color: '#99aab0', roughness: 0.91, metalness: 0 },
  fungus: { color: '#657d80', roughness: 0.98, metalness: 0 },
  fungusUnder: { color: '#82969a', roughness: 0.99, metalness: 0 },
  stone: { color: '#566d76', roughness: 0.98, metalness: 0 },
  stonePale: { color: '#71868b', roughness: 0.97, metalness: 0 },
  stoneSlab: { color: '#59808c', roughness: 0.98, metalness: 0 },
  stoneChip: { color: '#54717d', roughness: 0.99, metalness: 0 },
  litter: { color: '#806b5b', roughness: 1, metalness: 0, side: 'double' },
});

const cache = new Map();
const round = n => Math.round(n * 1000) / 1000;
const radial = lod => [10, 7, 5][lod];
const sphereSegments = lod => [[12, 8], [9, 6], [6, 4]][lod];

function builder(lod) {
  const parts = [];
  function add(geometry, materialRole, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0]) {
    parts.push({ geometry, materialRole, position, scale, rotation });
  }
  function ellipsoid(role, position, scale, detail = lod, rotation = [0, 0, 0]) {
    const [w, h] = sphereSegments(detail);
    add(new THREE.SphereGeometry(1, w, h), role, position, scale, rotation);
  }
  function cylinder(role, y, height, bottomRadius, topRadius, x = 0, z = 0, segments = radial(lod)) {
    add(new THREE.CylinderGeometry(topRadius, bottomRadius, height, segments, 1), role, [x, y, z]);
  }
  function cone(role, x, y, z, radius, height, segments = radial(lod)) {
    add(new THREE.ConeGeometry(radius, height, segments, 1), role, [x, y, z]);
  }
  function branch(role, a, b, bottomRadius, tipRadius = bottomRadius * 0.55) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), vector = to.clone().sub(from);
    if (vector.lengthSq() < 1e-9) return;
    const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vector.clone().normalize());
    const euler = new THREE.Euler().setFromQuaternion(quaternion);
    const midpoint = from.clone().add(to).multiplyScalar(0.5);
    add(new THREE.CylinderGeometry(tipRadius, bottomRadius, vector.length(), radial(lod), 1), role,
      [midpoint.x, midpoint.y, midpoint.z], [1, 1, 1], [euler.x, euler.y, euler.z]);
  }
  function blade(role, position, length, width, bend, yaw = 0) {
    const divisions = lod === 2 ? 1 : lod === 1 ? 2 : 3;
    const vertices = [], indices = [];
    for (let i = 0; i <= divisions; i++) {
      const t = i / divisions, half = width * Math.sin(Math.PI * (0.12 + 0.88 * t)) * (1 - t * 0.82) / 2;
      const center = bend * t * t, y = length * t, thick = Math.max(0.002, width * 0.07 * (1 - t));
      vertices.push(center - half, y, -thick, center + half, y, -thick,
        center - half, y, thick, center + half, y, thick);
      if (i) {
        const p = (i - 1) * 4, q = i * 4;
        for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0]]) indices.push(p + a, p + b, q + a, q + a, p + b, q + b);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    add(geometry, role, position, [1, 1, 1], [0, yaw, 0]);
  }
  function boulder(role, position, scale, faceted = false) {
    const geometry = new THREE.IcosahedronGeometry(1, faceted || lod === 2 ? 0 : 1);
    const points = geometry.getAttribute('position');
    if (!faceted) {
      for (let i = 0; i < points.count; i++) {
        const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
        const warp = 1 + 0.055 * Math.sin(4 * x + 2 * z) + 0.035 * Math.cos(5 * z - y);
        points.setXYZ(i, x * warp, y * warp, z * warp);
      }
      points.needsUpdate = true; geometry.computeVertexNormals();
    }
    add(geometry, role, position, scale);
  }
  function curvedTaper(role, points, rootRadius, tipRadius) {
    const path = new THREE.CubicBezierCurve3(...points.map(p => new THREE.Vector3(...p)));
    const rings = lod === 0 ? 9 : lod === 1 ? 7 : 5, sides = lod === 0 ? 12 : lod === 1 ? 9 : 7;
    const vertices = [], indices = [], up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= rings; i++) {
      const t = i / rings, center = path.getPoint(t), tangent = path.getTangent(t).normalize();
      const orient = new THREE.Quaternion().setFromUnitVectors(up, tangent);
      const radius = rootRadius * (1 - t) ** 1.15 + tipRadius * t;
      for (let j = 0; j < sides; j++) {
        const a = j / sides * Math.PI * 2;
        const offset = new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius).applyQuaternion(orient);
        vertices.push(center.x + offset.x, center.y + offset.y, center.z + offset.z);
        if (i < rings) {
          const n = i * sides + j, next = i * sides + (j + 1) % sides;
          indices.push(n, n + sides, next, next, n + sides, next + sides);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    add(geometry, role);
  }
  function flatFaces(role, faces) {
    const positions=[], normals=[];
    for(const face of faces){
      if(face.length<3)continue;
      const a=new THREE.Vector3(...face[0]),b=new THREE.Vector3(...face[1]),c=new THREE.Vector3(...face[2]);
      const normal=b.sub(a).cross(c.sub(a)).normalize();
      for(let i=1;i<face.length-1;i++)for(const p of [face[0],face[i],face[i+1]]){
        positions.push(...p);normals.push(normal.x,normal.y,normal.z);
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    add(geometry,role);
  }
  function lowpolyTaper(role, points, rootRadius, tipRadius, rootFlare=false) {
    const curve=new THREE.CubicBezierCurve3(...points.map(p=>new THREE.Vector3(...p)));
    const sides=lod===0?6:lod===1?5:4, segments=lod===0?4:lod===1?3:2;
    const up=new THREE.Vector3(0,1,0),rings=[];
    for(let i=0;i<=segments;i++){
      const t=i/segments,center=curve.getPoint(t),tangent=curve.getTangent(t).normalize();
      const orient=new THREE.Quaternion().setFromUnitVectors(up,tangent),radius=rootRadius*(1-t)+tipRadius*t;
      const ring=[];for(let j=0;j<sides;j++){
        const angle=2*Math.PI*j/sides;
        const foot=rootFlare && i===0 ? 1.10+.26*(.5+.5*Math.cos(3*angle+.4)) : 1;
        const offset=new THREE.Vector3(Math.cos(angle)*radius*foot,0,Math.sin(angle)*radius*foot).applyQuaternion(orient);
        ring.push(center.clone().add(offset).toArray());
      }rings.push(ring);
    }
    const faces=[];for(let i=0;i<segments;i++)for(let j=0;j<sides;j++)
      faces.push([rings[i][j],rings[i+1][j],rings[i+1][(j+1)%sides],rings[i][(j+1)%sides]]);
    faces.push([...rings[0]].reverse(),rings.at(-1));
    flatFaces(role,faces);
    return rings;
  }
  function lowpolyCrown(role, {x=0,z=0,bottom,height,rx,rz,rotation=0,sides=10,profile=0,undersideRole}) {
    // Preserve contour directions across LOD and simplify the vertical profile.
    const pattern=[1,1.18,.89,1.07,.82,1.13,.94,1.2,.86,1.04];
    const ring=(level,shrink,offset=0)=>Array.from({length:sides},(_,j)=>{
      const angle=rotation+j*2*Math.PI/sides,shape=pattern[(j+profile+10)%10];
      const rise=(j%3===0?.065:j%4===0?-.045:0)*height;
      return [x+Math.cos(angle)*rx*shape*shrink+offset*rx,bottom+height*level+rise,z+Math.sin(angle)*rz*shape*shrink-offset*.4*rz];
    });
    const lower=ring(0,.9),shoulder=ring(.24,1),upper=ring(.7,.77,.04),crest=ring(.94,.34,.08);
    const underside=[x,bottom-.025*height,z],peak=[x+.07*rx,bottom+height,z-.05*rz],faces=[],lowerFaces=undersideRole?[]:faces;
    for(let j=0;j<sides;j++){
      const next=(j+1)%sides;
      lowerFaces.push([underside,lower[j],lower[next]]);
      faces.push([lower[j],shoulder[j],shoulder[next],lower[next]]);
      const rings = lod === 0 ? [shoulder, upper, crest] : lod === 1 ? [shoulder, crest] : [shoulder];
      for (let i = 1; i < rings.length; i++) {
        const a = rings[i - 1], b = rings[i];
        faces.push([a[j], b[j], b[next], a[next]]);
      }
      const top = rings.at(-1);
      faces.push([top[j], peak, top[next]]);
    }
    flatFaces(role,faces);
    if(undersideRole)flatFaces(undersideRole,lowerFaces);
  }
  function lowpolyTier(role,{x=0,z=0,bottom,height,radius,sides=7,rotation=0}) {

    const ring=(level,scale)=>Array.from({length:sides},(_,j)=>{
      const angle=rotation+j*2*Math.PI/sides;
      const variation=[1,1.23,.81,1.12,.75,1.2,.88,1.06][j%8];
      // Each long bough dips at its tip. Retain these rim vertices at every LOD.
      const rimHeight = .065 * Math.sin(angle * 2 + rotation) - .47 * (variation - 1);
      return [x+Math.cos(angle)*radius*scale*variation,bottom+height*(level+rimHeight),z+Math.sin(angle)*radius*.9*scale*variation];
    });
    const base=ring(0,1),shoulder=ring(.14,.94),apex=[x+.1*radius,bottom+height,z-.07*radius],faces=[];
    for(let j=0;j<sides;j++){
      const next=(j+1)%sides;
      faces.push([[x,bottom,z],base[j],base[next]]);
      if (lod < 2) {
        faces.push([base[j],shoulder[j],shoulder[next],base[next]]);
        faces.push([shoulder[j],apex,shoulder[next]]);
      } else {
        faces.push([base[j], apex, base[next]]);
      }
    }
    flatFaces(role,faces);
  }
  function lobedCrown(role, position, scale, phase, strength = 0.16) {
    const sides = lod === 0 ? 20 : lod === 1 ? 15 : 10, bands = lod === 0 ? 12 : lod === 1 ? 9 : 6;
    const geometry = new THREE.SphereGeometry(1, sides, bands);
    const p = geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
      const shoulder = Math.sqrt(Math.max(0, 1 - y * y));
      const lobes = 1 + shoulder * (strength * Math.sin(3 * a + phase + y * 0.9) +
        strength * 0.38 * Math.cos(5 * a - phase * 0.6 - y * 1.7));
      p.setXYZ(i, (x * lobes + 0.09 * y) * scale[0],
        (y + 0.08 * shoulder * Math.sin(2 * a + phase)) * scale[1],
        (z * lobes + 0.06 * y) * scale[2]);
    }
    p.needsUpdate = true; geometry.computeVertexNormals();
    add(geometry, role, position);
  }
  function umbrellaCrown(role, position, spread, depth, phase) {
    // One connected, low canopy. Its broad shoulder and rounded top read from
    // eye level as a soft horizontal silhouette rather than a floating ball.
    const sides = lod === 0 ? 40 : lod === 1 ? 24 : 12;
    const profile = lod === 0
      ? [[-0.5,0.02],[-0.43,0.47],[-0.32,0.75],[-0.17,0.94],
        [0.02,1.04],[0.22,0.99],[0.4,0.84],[0.57,0.55],[0.72,0.02]]
      : [[-0.5,0.02],[-0.42,0.55],[-0.24,0.91],[0,1.04],
        [0.28,0.99],[0.53,0.7],[0.7,0.02]];
    const vertices = [], indices = [];
    for (let i = 0; i < profile.length; i++) {
      const [level, width] = profile[i];
      for (let j = 0; j < sides; j++) {
        const angle = j * Math.PI * 2 / sides;
        const wave = 1 + width * (0.14 * Math.sin(3 * angle + phase + level * 0.6)
          + 0.065 * Math.cos(5 * angle - phase * 0.6 + level * 2));
        const rim = width * (0.12 * Math.sin(2 * angle + phase)
          + 0.035 * Math.cos(5 * angle - phase));
        vertices.push(position[0] + Math.cos(angle) * spread[0] * width * wave,
          position[1] + depth * (level + rim),
          position[2] + Math.sin(angle) * spread[1] * width * wave);
        if (i < profile.length - 1) {
          const n = i * sides + j, next = i * sides + (j + 1) % sides;
          indices.push(n, n + sides, next, next, n + sides, next + sides);
        }
      }
    }
    const bottom = vertices.length / 3, top = bottom + 1, last = (profile.length - 1) * sides;
    vertices.push(position[0], position[1] + depth * profile[0][0], position[2],
      position[0], position[1] + depth * profile.at(-1)[0], position[2]);
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides;
      indices.push(bottom, j, next, top, last + next, last + j);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    add(geometry, role);
  }
  function clusterCrown(role, position, size, lobes) {
    // Smooth union is meshed once per cached family/variant/LOD asset.
    const [nx,ny,nz]=lod===0?[10,5,7]:lod===1?[6,4,5]:[5,3,4];
    const min=[Math.min(...lobes.map(l=>l.x-l.rx))-.2,Math.min(...lobes.map(l=>l.y-l.ry))-.2,
      Math.min(...lobes.map(l=>l.z-l.rz))-.2];
    const max=[Math.max(...lobes.map(l=>l.x+l.rx))+.2,Math.max(...lobes.map(l=>l.y+l.ry))+.2,
      Math.max(...lobes.map(l=>l.z+l.rz))+.2];
    const step=[(max[0]-min[0])/nx,(max[1]-min[1])/ny,(max[2]-min[2])/nz];
    const smoothMin=(a,b,k=.22)=>{
      const h=Math.max(0,k-Math.abs(a-b))/k;
      return Math.min(a,b)-h*h*k*.25;
    };
    const field=(x,y,z)=>{
      let value=Infinity;
      for(const l of lobes){
        const v=(Math.hypot((x-l.x)/l.rx,(y-l.y)/l.ry,(z-l.z)/l.rz)-1)*Math.min(l.rx,l.ry,l.rz);
        value=smoothMin(value,v);
      }
      return value;
    };
    const index=(i,j,k)=>(i*(ny+1)+j)*(nz+1)+k;
    const grid=new Float32Array((nx+1)*(ny+1)*(nz+1));
    for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++)for(let k=0;k<=nz;k++)
      grid[index(i,j,k)]=field(min[0]+i*step[0],min[1]+j*step[1],min[2]+k*step[2]);
    const corners=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
    const tetrahedra=[[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]];
    const vertices=[], normals=[], eps=.012;
    const gradient=p=>{
      const x=field(p[0]+eps,p[1],p[2])-field(p[0]-eps,p[1],p[2]);
      const y=field(p[0],p[1]+eps,p[2])-field(p[0],p[1]-eps,p[2]);
      const z=field(p[0],p[1],p[2]+eps)-field(p[0],p[1],p[2]-eps);
      const length=Math.hypot(x,y,z)||1;return [x/length,y/length,z/length];
    };
    const crossing=(a,b)=>{
      const t=a.v/(a.v-b.v);
      return a.p.map((value,k)=>value+(b.p[k]-value)*t);
    };
    const triangle=(a,b,c)=>{
      const ab=b.map((v,k)=>v-a[k]),ac=c.map((v,k)=>v-a[k]);
      const face=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
      const center=a.map((v,k)=>(v+b[k]+c[k])/3),normal=gradient(center);
      if(face.reduce((sum,v,k)=>sum+v*normal[k],0)<0)[b,c]=[c,b];
      for(const p of [a,b,c]){
        vertices.push(position[0]+p[0]*size,position[1]+p[1]*size,position[2]+p[2]*size);
        normals.push(...gradient(p));
      }
    };
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)for(let k=0;k<nz;k++){
      const cube=corners.map(([di,dj,dk])=>({
        p:[min[0]+(i+di)*step[0],min[1]+(j+dj)*step[1],min[2]+(k+dk)*step[2]],
        v:grid[index(i+di,j+dj,k+dk)]}));
      for(const ids of tetrahedra){
        const inside=ids.map(n=>cube[n]).filter(v=>v.v<0),outside=ids.map(n=>cube[n]).filter(v=>v.v>=0);
        if(!inside.length||!outside.length)continue;
        if(inside.length===1){const a=inside[0];triangle(...outside.map(b=>crossing(a,b)));}
        else if(outside.length===1){const a=outside[0];triangle(...inside.map(b=>crossing(a,b)));}
        else{
          const [a,b]=inside,[c,d]=outside;
          const p=crossing(a,c),q=crossing(a,d),r=crossing(b,d),s=crossing(b,c);
          triangle(p,q,r);triangle(p,r,s);
        }
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    add(geometry,role);
  }
  function contourCrown(role, position, height, widths, phase) {
    const sides = lod === 0 ? 20 : lod === 1 ? 15 : 10;
    const vertices = [], indices = [];
    for (let i = 0; i < widths.length; i++) {
      const t = i / (widths.length - 1), width = widths[i];
      for (let j = 0; j < sides; j++) {
        const a = j * Math.PI * 2 / sides;
        const wave = 1 + 0.14 * Math.sin(3 * a + phase + t * 3.2) + 0.07 * Math.cos(5 * a - t * 4.4);
        const y = height * t + 0.11 * Math.sin(a * 2 + phase + t) * Math.sin(Math.PI * t);
        vertices.push(position[0] + Math.cos(a) * width * wave,
          position[1] + y,
          position[2] + Math.sin(a) * width * (0.76 + 0.11 * Math.sin(2 * a + phase)) * wave);
        if (i < widths.length - 1) {
          const n = i * sides + j, next = i * sides + (j + 1) % sides;
          indices.push(n, n + sides, next, next, n + sides, next + sides);
        }
      }
    }
    const bottom = vertices.length / 3, top = bottom + 1, last = (widths.length - 1) * sides;
    vertices.push(...position, position[0], position[1] + height, position[2]);
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides;
      indices.push(bottom, j, next, top, last + next, last + j);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    add(geometry, role);
  }
  function smoothRock(role, position, scale, phase) {
    const sides = lod === 0 ? 18 : lod === 1 ? 14 : 10, bands = lod === 0 ? 10 : lod === 1 ? 8 : 6;
    const geometry = new THREE.SphereGeometry(1, sides, bands), p = geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
      const uneven = 1 + 0.07 * Math.sin(3 * a + phase) + 0.04 * Math.cos(5 * a - phase);
      p.setXYZ(i, x * scale[0] * uneven,
        y * scale[1] * (y > 0 ? 1 + 0.06 * Math.sin(2 * a + phase) : 0.8),
        z * scale[2] * uneven);
    }
    p.needsUpdate = true; geometry.computeVertexNormals();
    add(geometry, role, position);
  }
  return { parts, add, flatFaces, ellipsoid, cylinder, cone, branch, blade, boulder, curvedTaper, lowpolyTaper, lowpolyCrown, lowpolyTier, lobedCrown, umbrellaCrown, clusterCrown, contourCrown, smoothRock };
}

function sizedLowpolyTree(id, variant, lod, b) {
  const small = variant === 1;
  const curveAt = (points,t) => new THREE.CubicBezierCurve3(...points.map(p=>new THREE.Vector3(...p))).getPoint(t).toArray();
  const fork = (role,trunk,t,controls,root,tip) => b.lowpolyTaper(role,[curveAt(trunk,t),...controls],root,tip);
  const crown = (role,x,z,bottom,height,rx,rz,rotation,profile) =>
    b.lowpolyCrown(role,{x,z,bottom,height,rx,rz,rotation,sides:10,profile});
  if (id === 'T01') {
    if (small) {
      const trunk=[[0,0,0],[0,1.8,0],[-.42,4.0,.13],[-.58,5.28,.18]];
      b.lowpolyTaper('bark',trunk,.29,.085);
      fork('bark',trunk,.69,[[.28,4.37,0],[.72,4.91,-.08],[1.16,5.14,-.07]],.115,.033);
      fork('bark',trunk,.43,[[-.2,2.92,.03],[-.7,3.48,.12],[-1.17,3.82,.14]],.095,.026);
      crown('foliage',-.32,.1,4.53,1.28,1.94,1.5,.32,3);
      crown('foliage',-1.2,.14,3.47,.77,.92,.7,.17,6);
    } else {
      const trunk=[[0,0,0],[0,3.1,0],[1.05,8.1,.22],[.95,11.32,.24]];
      b.lowpolyTaper('bark',trunk,.67,.18);
      fork('bark',trunk,.65,[[.55,8.63,-.16],[1.62,9.91,-.36],[2.9,10.56,-.34]],.25,.065);
      fork('bark',trunk,.72,[[-.47,9.12,.1],[-1.63,10.13,.42],[-2.53,10.6,.5]],.205,.055);
      fork('bark',trunk,.39,[[.46,5.52,.12],[1.51,6.7,.28],[2.68,7.34,.3]],.20,.048);
      fork('bark',trunk,.48,[[-.35,6.37,-.12],[-1.17,7.62,-.26],[-2.05,8.03,-.3]],.18,.044);
      crown('foliage',.82,.19,9.28,2.57,4.23,3.1,.23,6);
      crown('foliage',2.68,.3,6.91,1.51,2.46,1.84,.59,1);
      crown('foliage',-2.07,-.26,7.61,1.22,1.81,1.4,.06,8);
    }
    return;
  }
  if (id === 'T02') {
    const trunk=small?[[0,0,0],[-.02,1.55,0],[.02,4.1,-.02],[.06,5.73,0]]:
      [[0,0,0],[-.03,3.1,0],[.08,8.3,-.04],[.15,11.8,-.08]];
    b.lowpolyTaper('bark',trunk,small?.22:.42,small?.04:.07);
    const tiers=small?[
      [1.57,1.62,1.53],[2.98,1.48,1.12],[4.22,1.72,.71],
    ]:[
      [2.05,2.38,2.82],[4.2,2.25,2.36],[6.23,2.12,1.94],
      [8.16,2.01,1.48],[9.94,2.27,1.02],
    ];
    tiers.forEach(([bottom,height,radius],i)=>b.lowpolyTier('foliageDark',{
      x:(i%2?-.04:.06),z:(i%3-1)*.06,bottom,height,radius,
      sides:i===0?8:7,rotation:.11+i*.37,
    }));
    return;
  }
  const trunk=small?[[0,0,0],[.03,1.8,.01],[.13,4.12,.01],[.23,5.35,.04]]:
    [[0,0,0],[.09,3.4,.02],[.3,8.13,-.02],[.48,10.76,.04]];
  const rings=b.lowpolyTaper('barkPale',trunk,small?.16:.3,small?.05:.085);
  if (small) {
    fork('barkPale',trunk,.74,[[.31,4.61,.03],[.73,5.06,-.12],[1.08,5.27,-.13]],.061,.019);
    fork('barkPale',trunk,.46,[[-.25,2.94,.05],[-.7,3.54,.14],[-1.1,3.86,.14]],.052,.016);
    crown('foliageLight',.15,.02,4.65,1.18,1.72,1.33,.18,3);
    crown('foliageLight',-1.1,.13,3.42,.8,.91,.72,.36,7);
  } else {
    fork('barkPale',trunk,.76,[[.67,9.19,-.07],[1.38,10.05,-.24],[1.93,10.55,-.24]],.12,.031);
    fork('barkPale',trunk,.74,[[.02,9.05,.12],[-.87,10.02,.38],[-1.69,10.49,.4]],.12,.031);
    fork('barkPale',trunk,.51,[[-.34,5.86,.06],[-1.24,6.91,.23],[-2.02,7.36,.24]],.105,.025);
    fork('barkPale',trunk,.43,[[.58,5.0,-.07],[1.47,5.9,-.27],[2.18,6.47,-.29]],.092,.022);
    fork('barkPale',trunk,.6,[[.72,7.19,.1],[1.41,8.09,.34],[2.03,8.56,.39]],.085,.02);
    crown('foliageLight',.36,.04,9.39,2.36,3.14,2.4,.24,6);
    crown('foliageLight',-2.02,.22,7.12,1.48,1.83,1.39,.14,1);
    crown('foliageLight',2.19,-.29,6.2,1.35,1.78,1.32,.51,8);
    crown('foliageLight',2.03,.39,8.23,1.19,1.33,1.0,.05,4);
  }
  if (lod < 2) {
    const faces=[],sides=rings[0].length,count=small?8:18;
    for(let i=0;i<count;i++){
      const t=(.09+.78*i/count)*(rings.length-1),band=Math.min(rings.length-2,Math.floor(t));
      const j=(i*5+variant)%sides,next=(j+1)%sides;
      const point=(u,d)=>{
        const v=Math.max(.005,Math.min(.995,t-band+d));
        const a=new THREE.Vector3(...rings[band][j]).lerp(new THREE.Vector3(...rings[band+1][j]),v);
        const c=new THREE.Vector3(...rings[band][next]).lerp(new THREE.Vector3(...rings[band+1][next]),v);
        const p=a.lerp(c,u),angle=(j+u)*Math.PI*2/sides;
        p.x+=.002*Math.cos(angle);p.z+=.002*Math.sin(angle);return p.toArray();
      };
      faces.push([point(.12,0),point(1,.046),point(1,-.02)]);
      faces.push([point(0,-.02),point(0,.046),point(.83,.007)]);
    }
    b.flatFaces('bark',faces);
  }
}

function lowpolyTree(id, variant, lod, b) {
  if (variant !== 0) return sizedLowpolyTree(id,variant,lod,b);
  const q = 1 + variant * 0.13;
  const side = variant === 1 ? -1 : 1;
  const scale = points => points.map(([x,y,z]) => [x*q,y*q,z*q]);
  const onCurve = (points,t) => new THREE.CubicBezierCurve3(...points.map(p => new THREE.Vector3(...p))).getPoint(t).toArray();
  if (id === 'T01') {
    const trunk = scale([[0,0,0],[0,2.6,0],[.86,6.4,.18],[.76,8.35,.22]]);
    b.lowpolyTaper('bark',trunk,.48*q,.145*q);
    // Forks begin on the actual trunk curve and end within their canopy volumes.
    b.lowpolyTaper('bark',[onCurve(trunk,.66),...scale([[side*.42,6.4,-.12],[side*1.18,7.4,-.22],[side*2.0,7.88,-.2]])],.205*q,.055*q);
    b.lowpolyTaper('bark',[onCurve(trunk,.72),...scale([[-side*.35,6.95,.06],[-side*1.1,7.68,.28],[-side*1.65,7.96,.3]])],.16*q,.047*q);
    b.lowpolyTaper('bark',[onCurve(trunk,.43),...scale([[side*.4,4.1,.06],[side*1.1,5.05,.16],[side*1.98,5.65,.18]])],.17*q,.04*q);
    b.lowpolyCrown('foliage',{x:.66*q,z:.17*q,bottom:7.15*q,height:1.87*q,rx:3.35*q,rz:2.42*q,rotation:.08+variant*.26,sides:10,profile:variant*3});
    b.lowpolyCrown('foliage',{x:side*2.02*q,z:.18*q,bottom:5.2*q,height:1.2*q,rx:1.98*q,rz:1.42*q,rotation:.2+variant*.2,sides:9,profile:variant*2+4});
  } else if (id === 'T02') {
    const trunk=scale([[0,0,0],[-.03,2.5,0],[.05,6.8,-.03],[.13,8.85,-.08]]);
    b.lowpolyTaper('bark',trunk,.29*q,.045*q);
    const tiers=[
      {bottom:2.22,height:2.02,radius:2.24},
      {bottom:4.08,height:1.83,radius:1.81},
      {bottom:5.78,height:1.68,radius:1.39},
      {bottom:7.28,height:2.02,radius:.94},
    ];
    tiers.forEach((tier,i)=>b.lowpolyTier('foliageDark',{x:(.03+i*.02)*q,z:(i%2?-.05:.03)*q,bottom:tier.bottom*q,height:tier.height*q,radius:tier.radius*q,sides:i===0?8:7,rotation:variant*.19+i*.31}));
  } else {
    const trunk=scale([[0,0,0],[.06,2.9,.01],[.22,6.3,0],[.32,7.6,.03]]);
    const trunkRings = b.lowpolyTaper('barkPale',trunk,.205*q,.07*q);
    b.lowpolyTaper('barkPale',[onCurve(trunk,.77),...scale([[.42,6.65,.02],[.94,7.55,-.15],[1.23,7.95,-.17]])],.085*q,.028*q);
    b.lowpolyTaper('barkPale',[onCurve(trunk,.76),...scale([[.16,6.83,.04],[-.45,7.55,.22],[-1.0,7.9,.28]])],.085*q,.028*q);
    b.lowpolyTaper('barkPale',[onCurve(trunk,.48),...scale([[-side*.36,4.35,0],[-side*.95,5.1,.14],[-side*1.45,5.42,.14]])],.075*q,.023*q);
    b.lowpolyTaper('barkPale',[onCurve(trunk,.39),...scale([[side*.34,3.6,-.02],[side*.87,4.45,-.12],[side*1.55,4.94,-.13]])],.07*q,.02*q);
    b.lowpolyCrown('foliageLight',{x:.16*q,z:.04*q,bottom:7.17*q,height:1.66*q,rx:2.5*q,rz:1.96*q,rotation:.19+variant*.26,sides:10,profile:variant*2+1});
    b.lowpolyCrown('foliageLight',{x:-side*1.46*q,z:.14*q,bottom:5.03*q,height:1.06*q,rx:1.48*q,rz:1.14*q,rotation:variant*.19,sides:8,profile:2+variant});
    b.lowpolyCrown('foliageLight',{x:side*1.55*q,z:-.13*q,bottom:4.58*q,height:1.0*q,rx:1.38*q,rz:1.05*q,rotation:variant*.27,sides:8,profile:5+variant});
    if (lod < 2) {
      const marks = [];
      const sides = trunkRings[0].length;
      for (let i = 0; i < 14; i++) {
        const t = (.07 + .063 * i) * (trunkRings.length - 1);
        const band = Math.floor(t);
        const firstFace = (i * 5 + Math.floor(i / 4) + variant) % sides;
        for (let half = 0; half < 2; half++) {
          const j = (firstFace + half) % sides;
          const next = (j + 1) % sides;
          const mark = (u, dy) => {
            const v = Math.max(.005, Math.min(.995, t - band + dy));
            const edge = k => new THREE.Vector3(...trunkRings[band][k])
              .lerp(new THREE.Vector3(...trunkRings[band + 1][k]), v);
            const vertex = edge(j).lerp(edge(next), u);
            const angle = (j + u) * Math.PI * 2 / sides;
            vertex.x += .002 * q * Math.cos(angle);
            vertex.z += .002 * q * Math.sin(angle);
            return vertex.toArray();
          };
          marks.push(half === 0
            ? [mark(.12, 0), mark(1, .046), mark(1, -.02)]
            : [mark(0, -.02), mark(0, .046), mark(.83, .007)]);
        }
      }
      b.flatFaces('bark', marks);
    }
  }
}

function tree(id, variant, lod, b) {
  if (id === 'T01' || id === 'T02' || id === 'T03') return lowpolyTree(id, variant, lod, b);
  const q = 1 + variant * 0.13, shift = (variant - 1) * 0.38;
  const branchScale = points => points.map(([x,y,z]) => [x*q,y*q,z*q]);
  const curveAt = (points,t) => new THREE.CubicBezierCurve3(...points.map(point => new THREE.Vector3(...point))).getPoint(t).toArray();
  const bark = id === 'T03' || id === 'T06' ? 'barkPale' : id === 'T09' || id === 'T10' ? 'deadWood' : 'bark';
  const crown = id === 'T02' || id === 'T05' ? 'foliageDark' : id === 'T03' || id === 'T08' ? 'foliageLight' : 'foliage';
  const heights = { T01: 10.2, T02: 9.4, T03: 9.7, T04: 10.1, T05: 8.2, T06: 10.5, T07: 8.7, T08: 6.3, T09: 8.9, T10: 5.3 };
  const h = heights[id] * q;
  const base = id === 'T03' || id === 'T06' || id === 'T08' ? 0.16 : id === 'T04' ? 0.36 : 0.28;
  if (id === 'T01') {
    const side = variant === 1 ? -1 : 1;
    b.curvedTaper(bark, [[0,0,0],[0.08*q,2.8*q,-0.03*q],[0.15*q,6.1*q,0.12*q],[0.12*q,h*0.83,0.08*q]], 0.27, 0.065);
    // The first fork begins low enough to read from a visitor's eye level.
    const mainFork=branchScale([[0.05,3.55,0],[side*1.12,4.65,0.06],[side*1.55,6.75,0.3],[side*2.55,variant===0?8.1:7.8,0.34]]);
    b.curvedTaper(bark, mainFork, 0.13, 0.025);
    b.curvedTaper(bark, branchScale([[0.12,5.35,0],[-side*0.15,6.35,-0.15],[-side*1.15,7.25,-0.52],[-side*1.85,7.6,-0.6]]), 0.09, 0.02);
    if (lod < 2) b.curvedTaper(bark, [curveAt(mainFork,.406),...branchScale([[side*1.45,6.1,0.45],[side*1.75,7.1,0.6],[side*1.95,variant===0?8.15:7.7,variant===0?.3:.85]])], 0.045, 0.01);
    b.clusterCrown(crown,[0.4+shift*0.3,h*0.79,0.1],q,[
      {x:-side*1.3,y:variant===2?-.16:-.26,z:0.28,rx:variant===1?1.7:1.8,ry:variant===2?.62:.55,rz:1.32},
      {x:0.05,y:variant===1?.06:-.02,z:0,rx:variant===2?1.48:1.6,ry:variant===1?.75:.67,rz:1.4},
      {x:side*1.35,y:variant===2?.24:.36,z:-0.35,rx:variant===2?1.9:1.72,ry:variant===1?.68:.78,rz:1.42},
    ]);
    return;
  }
  if (id === 'T02') {
    b.curvedTaper(bark, [[0,0,0],[-0.06*q,2.8*q,0.02*q],[0.1*q,6.2*q,-0.06*q],[0.17*q,h*0.94,0.04*q]], 0.3, 0.065);
    const phase = variant*0.65;
    for (let i=0;i<(lod===2?2:3);i++) {
      const a=i*2.33+phase, y=h*(0.45+i*0.11), reach=[0.78,1.05,1.2][i]*q;
      const x=Math.cos(a)*reach,z=Math.sin(a)*reach*0.74;
      b.curvedTaper(bark, [[0.03*q,y,0],[x*0.34,y+0.15*q,z*0.34],[x*0.78,y+0.25*q,z*0.78],[x,y+0.5*q,z]], 0.075-i*0.01, 0.015);
    }
    b.contourCrown(crown,[0.12,h*0.41,0],h*0.58,
      [0.42,0.95,1.42,1.68,1.48,1.75,1.43,1.34,1.18,0.91,0.58,0.12].map(v=>v*q),phase);
    return;
  }
  if (id === 'T03') {
    const side=variant===1?-1:1;
    b.curvedTaper(bark, [[0,0,0],[0.16*q,2.9*q,0.02*q],[0.48*q,6.4*q,-0.06*q],[0.83*q,h*0.84,0.03*q]], 0.22, 0.06);
    b.curvedTaper(bark, branchScale([[0.32,4.4,0],[-side*0.12+0.3,5.9,0.16],[-side*1.1+0.3,7.0,0.42],[-side*1.8+0.3,7.8,0.51]]),0.09,0.018);
    const upperFork=branchScale([[0.37,5.15,0],[side*0.58+0.4,6.7,-0.18],[side*1.75+0.4,7.45,-0.35],[side*(variant===2?2:2.35)+0.4,8.1,-0.28]]);
    b.curvedTaper(bark, upperFork,0.075,0.016);
    if(lod<2)b.curvedTaper(bark, [curveAt(upperFork,.533),...branchScale([[side*1.45+0.5,7.6,0.08],[side*1.75+0.5,7.9,0.52],[side*1.9+0.5,8.1,0.74]])],0.045,0.012);
    b.umbrellaCrown(crown,[0.62+shift*0.2,h*0.78,0.13],
      [2.6*q*[1,1.13,0.87][variant],1.95*q*[1,0.9,1.08][variant]],
      [1.5,1.36,1.7][variant]*q,variant*0.9+0.35);
    return;
  }
  b.cylinder(bark, h / 2, h, base * 1.35, base * 0.55);
  if (id === 'T04' || id === 'T07') {
    const spread = id === 'T04' ? 2.7 : 1.8;
    for (let i = 0; i < (lod === 2 ? 2 : 4); i++) {
      const angle = i * 2.35 + variant;
      const x = Math.cos(angle) * spread * 0.5, z = Math.sin(angle) * spread * 0.4, y = h * (0.65 + (i % 2) * 0.12);
      b.branch(bark, [0, h * 0.48, 0], [x, y, z], id === 'T04' ? 0.15 : 0.085);
      b.ellipsoid(crown, [x, y + 0.5, z], [spread * 0.75, id === 'T04' ? 1.15 : 0.95, spread * 0.6]);
    }
  } else if (id === 'T05') {
    for (let i = 0; i < (lod === 2 ? 3 : 6); i++) {
      const angle = i * Math.PI * 2 / 6, x = Math.cos(angle) * 1.7, z = Math.sin(angle) * 1.4;
      b.branch(bark, [0, h * 0.62, 0], [x, h * 0.8, z], 0.085);
      b.ellipsoid(crown, [x, h * 0.69, z], [0.7, 1.35, 0.52]);
    }
  } else if (id === 'T06') {
    for (let i = 0; i < (lod === 2 ? 2 : 3); i++) {
      const angle = i * 2.4 + variant, x = Math.cos(angle) * 0.7, z = Math.sin(angle) * 0.5;
      b.branch(bark, [0, h * 0.62, 0], [x, h * 0.77, z], 0.06);
      b.ellipsoid(crown, [x, h * 0.82, z], [0.76, 1.05, 0.65]);
    }
  } else if (id === 'T08') {
    b.ellipsoid(crown, [0.3 + shift, h * 0.78, 0], [1.25, 0.72, 1.1]);
    b.ellipsoid(crown, [-0.7, h * 0.61, 0.32], [0.8, 0.5, 0.75]);
    if (lod === 0) for (let i = 0; i < 5; i++) b.ellipsoid('berry', [Math.cos(i * 1.3), h * 0.59, Math.sin(i * 1.3) * 0.75], [0.07, 0.07, 0.07]);
  } else if (id === 'T09') {
    for (let i = 0; i < (lod === 2 ? 3 : 6); i++) {
      const angle = i * 2.4, y = h * (0.35 + i * 0.09);
      b.branch(bark, [0, y, 0], [Math.cos(angle) * (1.1 - i * 0.08), y + 0.55, Math.sin(angle) * 0.7], 0.09);
    }
  } else if (id === 'T10') {
    b.branch(bark, [0, h * 0.72, 0], [0.34 + shift, h * 0.96, 0], 0.18);
    if (lod < 2) b.branch(bark, [0, h * 0.56, 0], [-0.95, h * 0.68, 0.2], 0.1);
  }
}

function wood(id, variant, lod, b) {
  if (id === 'W01') {
    b.cylinder('deadWood', 0.38, 0.76, 0.42, 0.32);
    b.cylinder('bark', 0.76, 0.045, 0.32, 0.32);
    if (lod < 2) for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3;
      b.branch('deadWood', [0, 0.13, 0], [Math.cos(a) * 0.55, 0.02, Math.sin(a) * 0.55], 0.09);
    }
  } else if (id === 'W02') {
    b.branch('deadWood', [-1.55, 0.32, 0], [1.55, 0.26, 0.15 * variant], 0.36, 0.21);
    if (lod < 2) b.branch('deadWood', [0.5, 0.38, 0.1], [1.0, 0.92, 0.65], 0.11);
  } else if (id === 'W03') {
    for (let i = 0; i < (lod === 2 ? 2 : 4); i++) {
      const angle = i * 1.5 + variant;
      b.branch('deadWood', [0, 0.1, 0], [Math.cos(angle) * (0.7 + i * 0.2), 0.2, Math.sin(angle) * 0.5], 0.06);
    }
  } else if (id === 'W04') {
    b.cylinder('deadWood', 0.12, 0.26, 0.18, 0.12);
    for (let i = 0; i < (lod === 2 ? 3 : 6); i++) {
      const angle = i * Math.PI * 2 / 6 + variant * 0.1;
      b.branch('deadWood', [0, 0.12, 0], [Math.cos(angle) * 0.55, 0.015, Math.sin(angle) * 0.55], 0.07);
    }
  } else if (id === 'W05') {
    for (let i = 0; i < (lod === 2 ? 1 : 3); i++) b.boulder('deadWood', [i * 0.17 - 0.15, 0.055, i * 0.06], [0.32, 0.06, 0.15], true);
  } else {
    for (let i = 0; i < (lod === 2 ? 2 : 4); i++) {
      const angle = i * 1.2 + variant * 0.3;
      b.branch('deadWood', [-Math.cos(angle) * 0.7, 0.18, -Math.sin(angle) * 0.4], [Math.cos(angle), 0.25 + i * 0.05, Math.sin(angle) * 0.5], 0.14);
    }
  }
}

function shrub(id, variant, lod, b) {
  if (id === 'S01' || id === 'S02' || id === 'S05') {
    const high = id === 'S02' ? 1.9 : id === 'S05' ? 1.05 : 1.2;
    const count = lod === 2 ? 2 : 3 + (variant === 2 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const angle = i * 2.3 + variant * 0.3, x = Math.cos(angle) * 0.38, z = Math.sin(angle) * 0.28;
      b.branch('bark', [0, 0, 0], [x, high * (0.62 + i * 0.07), z], 0.035);
      b.ellipsoid(id === 'S05' ? 'foliageLight' : 'foliage', [x, high * (0.73 + i * 0.05), z], [0.59, 0.31, 0.45]);
      if (id === 'S05' && lod === 0) b.ellipsoid('flower', [x + 0.17, high * 0.9, z], [0.09, 0.07, 0.08]);
    }
  } else if (id === 'S03') {
    for (let i = 0; i < (lod === 2 ? 2 : 4); i++) b.cone('foliageDark', Math.cos(i * 2.1) * 0.28, 0.55 + i * 0.08, Math.sin(i * 2.1) * 0.19, 0.43, 1.0 + i * 0.12);
  } else {
    for (let i = 0; i < (lod === 2 ? 3 : 6); i++) {
      const angle = i * 2.4 + variant * 0.2, x = Math.cos(angle) * 0.5, z = Math.sin(angle) * 0.35;
      b.branch('bark', [0, 0, 0], [x, 0.72 + i * 0.035, z], 0.025);
      if (lod < 2) b.ellipsoid('foliage', [x * 0.8, 0.55 + i * 0.025, z], [0.13, 0.07, 0.1], 2);
      if (id === 'S04' && lod === 0) b.ellipsoid('berry', [x, 0.73 + i * 0.035, z], [0.055, 0.055, 0.055], 2);
    }
  }
}

function grass(id, variant, lod, b) {
  if (id === 'G04') {
    const fronds = lod === 2 ? 3 : lod === 1 ? 4 : 3;
    for (let i = 0; i < fronds; i++) {
      const angle = i * Math.PI * 2 / fronds + variant * 0.2;
      b.blade('foliageLight', [0, 0, 0], 0.55, 0.09, 0.33, angle);
      if (lod < 2) for (let k = 1; k <= 2; k++) {
        const y = k * 0.095, r = k * 0.055;
        b.blade('foliage', [Math.cos(angle) * r, y, Math.sin(angle) * r], 0.18, 0.055, 0.1, angle + Math.PI / 2);
      }
    }
  } else if (id === 'G05' || id === 'G08') {
    const leaves = lod === 2 ? 3 : 5;
    for (let i = 0; i < leaves; i++) b.blade('foliageLight', [0, 0, 0], id === 'G08' ? 0.9 : 0.3, id === 'G08' ? 0.24 : 0.16, id === 'G08' ? 0.45 : 0.2, i * 2.4 + variant * 0.17);
  } else {
    const lengths = { G01: 0.2, G02: 0.56, G03: 0.5, G06: 0.38, G07: 0.9 };
    const count = lod === 2 ? 3 : lod === 1 ? 4 : 6;
    for (let i = 0; i < count; i++) {
      const angle = i * 2.4 + variant * 0.25, length = lengths[id] * (0.8 + (i % 3) * 0.13);
      b.blade(id === 'G07' ? 'reed' : 'foliageLight', [0, 0, 0], length, id === 'G03' ? 0.045 : 0.065, id === 'G07' ? 0.08 : length * 0.55, angle);
      if (id === 'G06' && lod === 0 && i % 2 === 0) b.ellipsoid('flower', [Math.cos(angle) * 0.12, length, Math.sin(angle) * 0.12], [0.045, 0.035, 0.045], 2);
      if (id === 'G07' && lod < 2 && i % 2 === 0) b.ellipsoid('reed', [Math.cos(angle) * 0.04, length * 0.92, Math.sin(angle) * 0.04], [0.035, 0.1, 0.035], 2);
    }
  }
}

function mushroom(id, variant, lod, b) {
  if (id === 'M03') {
    for (let i = 0; i < (lod === 2 ? 1 : 3); i++) b.ellipsoid('fungus', [i * 0.13, 0.15 + i * 0.11, 0], [0.2, 0.06, 0.14], 2);
    return;
  }
  const count = id === 'M02' && lod < 2 ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const x = i * 0.2 - (count - 1) * 0.1, h = (0.18 + i * 0.07) * (1 + variant * 0.08);
    b.cylinder('fungusUnder', h / 2, h, 0.055, 0.035, x);
    b.ellipsoid('fungusUnder', [x, h + 0.015, 0], [0.2, 0.04, 0.19], 2);
    b.ellipsoid('fungus', [x, h + 0.07, 0], [0.24, 0.11, 0.22], 2);
  }
}

function stone(id, variant, lod, b) {
  if (id === 'R01') b.smoothRock('stone', [0, 0.24, 0], [1.08 + variant * 0.1, 0.72, 0.84], variant * 0.8);
  else if (id === 'R02') b.boulder('stonePale', [0, 0.4, 0], [0.9 + variant * 0.08, 0.82, 0.72], true);
  else if (id === 'R03') for (let i = 0; i < (lod === 2 ? 2 : 4); i++) b.cylinder(i % 2 ? 'stone' : 'stonePale', -0.02 + i * 0.14, 0.16, 1.05 - i * 0.13, 0.96 - i * 0.12, i * 0.035, 0, lod === 0 ? 7 : 5);
  else for (let i = 0; i < (lod === 2 ? 2 : 4); i++) b.boulder('stone', [Math.cos(i * 2.4) * 0.24, 0.07, Math.sin(i * 2.4) * 0.2], [id === 'R05' ? 0.17 : 0.26, 0.11, id === 'R05' ? 0.13 : 0.22], true);
}

function debris(id, variant, lod, b) {
  const count = id === 'D01' ? lod === 2 ? 1 : 3 : lod === 2 ? 2 : 4;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4 + variant * 0.2;
    const x = Math.cos(angle) * 0.18, z = Math.sin(angle) * 0.16;
    if (id === 'D01') b.blade('litter', [x, 0.012, z], 0.26, 0.11, 0.11, angle + 1);
    else if (id === 'D02') b.cone('deadWood', x, 0.065, z, 0.06, 0.13, lod === 0 ? 6 : 4);
    else b.ellipsoid('litter', [x, 0.045, z], [0.055, 0.045, 0.08], 2);
  }
}

function finalise(id, variant, lod, parts) {
  const box = new THREE.Box3();
  const used = new Set(), byRole = new Map(), components = []; let triangleCount = 0;
  for (const part of parts) {
    part.geometry.computeBoundingBox();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...part.rotation));
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...part.position), q, new THREE.Vector3(...part.scale));
    box.union(part.geometry.boundingBox.clone().applyMatrix4(matrix));
    const triangles = (part.geometry.index?.count ?? part.geometry.getAttribute('position').count) / 3;
    triangleCount += triangles;
    components.push({ materialRole: part.materialRole, position: part.position, rotation: part.rotation, scale: part.scale, triangles });
    used.add(part.materialRole);
    const baked = (part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone()).applyMatrix4(matrix);
    // Tree parts keep one normal per triangle. Shared vertex normals make the
    // same low-poly mesh read as rounded foliage after GLB export and instancing.
    if (id.startsWith('T')) baked.computeVertexNormals();
    if (!byRole.has(part.materialRole)) byRole.set(part.materialRole, { positions: [], normals: [], colors: [] });
    const target = byRole.get(part.materialRole);
    for (const [attribute, destination] of [['position', target.positions], ['normal', target.normals]]) {
      const data = baked.getAttribute(attribute).array;
      for (let i = 0; i < data.length; i++) destination.push(data[i]);
    }
    if (id.startsWith('T')) {
      const positions=baked.getAttribute('position'),normals=baked.getAttribute('normal');
      for(let i=0;i<positions.count;i+=3){
        const cx=(positions.getX(i)+positions.getX(i+1)+positions.getX(i+2))/3;
        const cy=(positions.getY(i)+positions.getY(i+1)+positions.getY(i+2))/3;
        const cz=(positions.getZ(i)+positions.getZ(i+1)+positions.getZ(i+2))/3;
        const side=.085*normals.getX(i)+.035*normals.getY(i)-.055*normals.getZ(i);
        const facet=.13*Math.sin(cx*3.7+cy*2.3+cz*4.1);
        const tint=Math.max(.78,Math.min(1.22,1+side+facet));
        for(let j=0;j<3;j++)target.colors.push(tint,tint,tint);
      }
    }
    baked.dispose(); part.geometry.dispose();
  }
  const mergedParts = [];
  for (const [materialRole, data] of byRole) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
    if (id.startsWith('T')) geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
    if (surfaceTextureStyle(materialRole)) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(
      textureCoordinates(materialRole, data.positions, data.normals), 2));
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    mergedParts.push({ geometry, materialRole, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  }
  const materialRoles = Object.fromEntries([...used].map(role => [role, MATERIAL_ROLES[role]]));
  const bounds = { min: { x: round(box.min.x), y: round(box.min.y), z: round(box.min.z) }, max: { x: round(box.max.x), y: round(box.max.y), z: round(box.max.z) } };
  const radius = round(Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z)));
  const tree = id.startsWith('T'), large = tree || id === 'R01' || id === 'R02' || id === 'R03' || id === 'W01' || id === 'W02';
  const baseProxy = proxyForFamily(id) || { shape: 'cylinder', radius: tree ? Math.min(radius, 0.52) : radius,
    height: round(box.max.y - Math.max(0, box.min.y)), blocksWalk: large,
    blocksPlacementFor: large ? ['nature', 'light', 'structure'] : [], blocksCable: large, occludesLight: large };
  const proxy = treeProxyForVariant(id,variant,baseProxy);
  const anchors = tree ? { trunk: { position: [0, round(Math.min(box.max.y * 0.3, 2)), 0], stable: true, role: 'sign-support' } } : {};
  const signature = `${id}:${components.length}:${bounds.min.x},${bounds.max.x},${bounds.max.y}`;
  return { familyId: id, variant, lod,
    assetVersion: REFERENCE_NATURE_IDS.includes(id) ? 'reference-sculpt-1' : id === 'T01' ? 'lowpoly-draft-5' : ['T02','T03'].includes(id) ? 'lowpoly-draft-4' : id.startsWith('T') ? 'tri-facet-draft-2' :
      ['R01','R02','W01','W02','G01','G04'].includes(id) ? 'lowpoly-draft-1' : 'procedural-draft-1',
    status: 'procedural-draft',
    geometry: mergedParts.map(part => part.geometry), parts: mergedParts, components, materialRoles, bounds, proxy, anchors, triangleCount: Math.round(triangleCount), signature };
}

/** Return cached geometry draft. variant 0–2 for T01–03, 0–1 otherwise; LOD 0–2. */
function clearingPlant(id,lod,b){
  if(id!=='T14' && id!=='G12')return false;
  const palm=id==='T14';
  if(palm)b.lowpolyTaper('barkRidge',[[0,0,0],[.04,1.8,0],[.36,3.55,.09],[.52,4.7,.16]],.23,.12);
  const leaves=palm?10:17,faces=[];
  for(let i=0;i<leaves;i++){
    const angle=i*2.39996,cos=Math.cos(angle),sin=Math.sin(angle);
    const spread=palm?1.8+.35*Math.sin(i):.40+.53*(i/leaves);
    const origin=palm?[.52,4.7,.16]:[0,.05,0];
    const point=(r,y,w=0)=>[origin[0]+r*cos-w*sin,origin[1]+y,origin[2]+r*sin+w*cos];
    const base=point(0,0),tip=point(spread,palm?-.32+.2*Math.cos(i):1.24-.7*i/leaves);
    const mid=point(spread*.52,palm?.54:.42),width=palm?.26:.11;
    const left=point(spread*.5,palm?.37:.36,width),right=point(spread*.5,palm?.37:.36,-width);
    faces.push([base,mid,left],[left,mid,tip],[base,right,mid],[mid,right,tip]);
    if(palm && lod<2){
      for(let j=1;j<=5;j++){
        const f=j/6,root=point(spread*f,.52*Math.sin(f*Math.PI)-.26*f);
        for(const side of [-1,1])faces.push([root,point(spread*(f+.07),root[1]-origin[1],side*.09),
          point(spread*(f+.19),root[1]-origin[1]-.25,side*.44*(1-.45*f))]);
      }
    }
  }
  // Thin leaves are visible from the path below and from aerial shots.
  b.flatFaces(palm?'fernMatureLeaf':'fernYoungLeaf',faces.concat(faces.map(face=>[...face].reverse())));
  return true;
}

export function createAsset(familyId, { variant = 0, lod = 0, woodland = false } = {}) {
  if (!FAMILY_IDS.includes(familyId)) throw new RangeError(`Unknown nature family: ${familyId}`);
  if (!Number.isInteger(lod) || lod < 0 || lod > 2) throw new RangeError('lod must be 0, 1 or 2');
  const variants = ['T01', 'T02', 'T03'].includes(familyId) ? 3 : REFERENCE_NATURE_IDS.includes(familyId) ? 1 : 2;
  if (!Number.isInteger(variant) || variant < 0 || variant >= variants) throw new RangeError(`variant must be 0–${variants - 1}`);
  const key = `${familyId}:${variant}:${lod}:${woodland}`;
  if (cache.has(key)) return cache.get(key);
  const b = builder(lod);
  if (clearingPlant(familyId,lod,b) || buildReferenceNature(familyId,lod,b,woodland) || buildLowPolyProps(familyId,variant,lod,b) || buildLowPolyGround(familyId,variant,lod,b)) { /* Dedicated low-poly families. */ }
  else if (familyId.startsWith('T')) tree(familyId, variant, lod, b);
  else if (familyId.startsWith('W')) wood(familyId, variant, lod, b);
  else if (familyId.startsWith('S')) shrub(familyId, variant, lod, b);
  else if (familyId.startsWith('G')) grass(familyId, variant, lod, b);
  else if (familyId.startsWith('M')) mushroom(familyId, variant, lod, b);
  else if (familyId.startsWith('R')) stone(familyId, variant, lod, b);
  else debris(familyId, variant, lod, b);
  const asset = finalise(familyId, variant, lod, b.parts);
  cache.set(key, asset);
  return asset;
}

export function disposeAssetCache() {
  for (const asset of cache.values()) for (const geometry of asset.geometry) geometry.dispose();
  cache.clear();
}
