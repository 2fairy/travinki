import * as THREE from 'three';
import {makeSurfaceTexture} from '../les-v2/reference-materials.js';
import {createTrackedSnowGeometry} from './snow-tracks.js';
import {sampleTerrainTriangles} from '../les-v2/reference-terrain.js';
import {fibrePointAt} from './fibres.js';

export const snowDepth=.10;
// Wind-scoured hollows and thicker pockets share the terrain's triangle grid.
function driftOffset(x,z){
  return .049*Math.sin(.83*x+.32*z+.85*Math.sin(.41*z))
    +.021*Math.sin(.46*z-.54*x);
}
export function localSnowDepth(x,z){
  return snowDepth+sampleTerrainTriangles(x,z,driftOffset);
}

const footprint=.36;

// A bent tip can dip back into a bank. Find the first emergence, or the
// shallowest part of the buried shaft if it never breaks the surface.
function surfaceContact(bend,slot,matrix,sampleGround,out){
  const clearanceAt=u=>{
    fibrePointAt(u,bend,slot,matrix,out);
    return out.y-sampleGround(out.x,out.z)-snowDepth;
  };
  let shallowest=-Infinity,best=0;
  for(let i=1;i<=12;i++){
    const u=i/12,clearance=clearanceAt(u);
    if(clearance>=0){
      let lo=(i-1)/12,hi=u;
      for(let j=0;j<5;j++){
        const mid=(lo+hi)/2;
        if(clearanceAt(mid)<0)lo=mid;else hi=mid;
      }
      fibrePointAt((lo+hi)/2,bend,slot,matrix,out);
      return 0;
    }
    if(clearance>shallowest){shallowest=clearance;best=u;}
  }
  fibrePointAt(best,bend,slot,matrix,out);
  return -shallowest;
}

// Accumulate overlapping irradiance in plan view. The terrain reads it in
// world coordinates, so it follows its triangles even on a steep bank. Each
// clearing shares the rods' live linear RGB and four shaft levels on the GPU.
function makeLightMap(rods,sampleGround,renderer,compact){
  const field=new THREE.Scene(),camera=new THREE.Camera(),box=new THREE.Box2();
  const matrix=new THREE.Matrix4(),point=new THREE.Vector3(),xz=new THREE.Vector2();
  const batches=new Map();
  for(const {mesh,slot} of rods){
    let batch=batches.get(mesh);
    if(!batch){
      batch={positions:new Float32Array(mesh.count*4),clearances:new Float32Array(mesh.count*2),slopes:new Float32Array(mesh.count*2)};
      batches.set(mesh,batch);
    }
    const {positions,clearances,slopes}=batch;
    const bend=mesh.geometry.attributes.fibreBend;
    mesh.getMatrixAt(slot,matrix);
    clearances[2*slot+1]=surfaceContact(bend,slot,matrix,sampleGround,point);
    positions[4*slot]=point.x;positions[4*slot+1]=point.z;
    // Estimate the tangent plane across the illuminated patch. Distances on
    // banks are longer than their plan projection and uphill light is closer.
    const {x,z}=point,delta=.035;
    slopes[2*slot]=(sampleGround(x+delta,z)-sampleGround(x-delta,z))/(2*delta);
    slopes[2*slot+1]=(sampleGround(x,z+delta)-sampleGround(x,z-delta))/(2*delta);
    box.expandByPoint(xz.set(x,z));
    fibrePointAt(1,bend,slot,matrix,point);
    positions[4*slot+2]=point.x;positions[4*slot+3]=point.z;
    clearances[2*slot]=point.y-sampleGround(point.x,point.z)-snowDepth;
  }
  box.expandByScalar(footprint+.12);
  const size=box.getSize(new THREE.Vector2());
  const rect=new THREE.Vector4(box.min.x,box.min.y,1/size.x,1/size.y);
  const texel=Math.max(compact ? .045 : .028,Math.max(size.x,size.y)/renderer.capabilities.maxTextureSize);
  const target=new THREE.WebGLRenderTarget(Math.ceil(size.x/texel),Math.ceil(size.y/texel),{
    type:THREE.HalfFloatType,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter
  });
  const material=new THREE.ShaderMaterial({
    uniforms:{rect:{value:rect},reach:{value:footprint}},
    depthTest:false,depthWrite:false,transparent:true,blending:THREE.AdditiveBlending,
    vertexShader:`uniform vec4 rect; uniform float reach;
      attribute vec2 depths, surfaceSlope; attribute vec4 contactTip, strandLevels; attribute vec3 rodColor;
      varying vec2 depth, slope; varying vec2 offset,tipOffset; varying vec3 emission; varying vec2 strength;
      void main(){
        offset=position.xy*reach; tipOffset=contactTip.zw-contactTip.xy;
        emission=rodColor; depth=depths; slope=surfaceSlope;
        strength=vec2(dot(strandLevels.yzw*strandLevels.yzw,vec3(.30,.48,.22)),strandLevels.x*strandLevels.x);
        vec2 uv=(contactTip.xy+offset-rect.xy)*rect.zw;
        gl_Position=vec4(uv*2.-1.,0.,1.);
        if(max(emission.r,max(emission.g,emission.b))<.00001)gl_Position=vec4(2.,2.,0.,1.);
      }`,
    fragmentShader:`varying vec2 depth, slope; varying vec2 offset,tipOffset; varying vec3 emission; varying vec2 strength;
      void main(){
        // A narrow exit spot over a weak diffusion shoulder. For a buried
        // cut face the light spreads further and loses contrast with depth.
        float buried=depth.y;
        float rise=dot(slope,offset);
        float r2=dot(offset,offset)+rise*rise;
        float width=.042+buried;
        float contact=exp(-r2/(width*width));
        float shoulder=exp(-r2/.010);
        vec2 d=offset-tipOffset;
        float sourceHeight=.040+abs(depth.x);
        float separation=sourceHeight-dot(slope,d);
        float squaredRange=max(.0016,dot(d,d)+separation*separation);
        float normalY=inversesqrt(1.+dot(slope,slope));
        float tip=min(.16,.0024*normalY*sourceHeight*sourceHeight/(squaredRange*sqrt(squaredRange)));
        float transfer=exp(-buried/.046)*(.22*contact+.024*shoulder)*strength.x
                     +exp(min(depth.x,0.)/.046)*tip*strength.y;
        gl_FragColor=vec4(emission*transfer*(1.-smoothstep(.29,.36,length(offset))),1.);
      }`
  });
  const quad=new THREE.PlaneGeometry(2,2);
  for(const [mesh,{positions,clearances,slopes}] of batches){
    const geometry=new THREE.InstancedBufferGeometry();
    geometry.setIndex(quad.index);geometry.setAttribute('position',quad.attributes.position);
    geometry.setAttribute('contactTip',new THREE.InstancedBufferAttribute(positions,4));
    geometry.setAttribute('depths',new THREE.InstancedBufferAttribute(clearances,2));
    geometry.setAttribute('surfaceSlope',new THREE.InstancedBufferAttribute(slopes,2));
    geometry.setAttribute('rodColor',mesh.instanceColor);
    geometry.setAttribute('strandLevels',mesh.geometry.attributes.strandLevels);
    geometry.instanceCount=mesh.count;
    const patch=new THREE.Mesh(geometry,material);patch.frustumCulled=false;field.add(patch);
  }
  const clearColor=new THREE.Color();
  return {rect,texture:target.texture,
    draw(){
      const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),auto=renderer.autoClear;
      renderer.getClearColor(clearColor);
      try{
        renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.autoClear=true;
        renderer.render(field,camera);
      }finally{
        renderer.setRenderTarget(previous);renderer.setClearColor(clearColor,alpha);renderer.autoClear=auto;
      }
    },
    dispose(){
      for(const patch of field.children){
        // These attributes belong to the live fibres.
        patch.geometry.deleteAttribute('rodColor');patch.geometry.deleteAttribute('strandLevels');
        patch.geometry.dispose();
      }
      quad.dispose();material.dispose();target.dispose();
    }
  };
}

function snowMaterial(lightMap){
  const {data,size}=makeSurfaceTexture('snow');
  const crust=new THREE.DataTexture(data,size,size);
  crust.wrapS=crust.wrapT=THREE.RepeatWrapping;
  crust.repeat.set(108,108);crust.magFilter=THREE.LinearFilter;
  crust.minFilter=THREE.LinearMipmapLinearFilter;crust.generateMipmaps=true;crust.needsUpdate=true;
  const material=new THREE.MeshLambertMaterial({color:'#c3cfda',vertexColors:true,map:crust,bumpMap:crust,bumpScale:.017});
  material.addEventListener('dispose',()=>crust.dispose());
  material.onBeforeCompile=shader=>{
    shader.uniforms.snowField={value:lightMap.texture};shader.uniforms.snowRect={value:lightMap.rect};
    shader.vertexShader='varying vec2 snowXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n snowXZ=vec2(position.x,-position.y);');
    shader.fragmentShader='varying vec2 snowXZ; uniform sampler2D snowField; uniform vec4 snowRect;\n'+shader.fragmentShader
      .replace('#include <color_fragment>', 'diffuseColor.rgb*=dot(vColor.rgb,vec3(.22,.70,.08));')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        vec2 snowUV=(snowXZ-snowRect.xy)*snowRect.zw;
        totalEmissiveRadiance+=texture2D(snowField,snowUV).rgb;`)
      .replace('#include <opaque_fragment>',`// Snow returns more broad-spectrum skylight than the green forest floor.
        vec3 ambient=reflectedLight.indirectDiffuse;
        float luminance=dot(ambient,vec3(.2126,.7152,.0722));
        // Open snow catches diffuse sky even in the dark troughs of the forest grade.
        // Retain contact shading, crust grain and the separate live RGB spill.
        float exposure=dot(vColor.rgb,vec3(.22,.70,.08));
        vec3 skyFill=vec3(.017,.024,.033)*diffuseColor.rgb*smoothstep(.03,.65,exposure);
        // Keep the snowy background low, before the live diode spill.
        outgoingLight=totalEmissiveRadiance+.42*(outgoingLight-totalEmissiveRadiance
          +.91*(vec3(.94,1.,1.12)*luminance-ambient)+skyFill);
        #include <opaque_fragment>`);
  };
  return material;
}

export function createSnowCover(view,sampleGround,compact,world){
  const {ground,rods}=view.fibrePickScene(),soil=ground.material,baseY=ground.position.y;
  const originalTerrain=ground.geometry;
  let active=false,lightMap,material,trackedTerrain,dirty=true;
  return {
    setEnabled(enabled){
      if(active===enabled)return;
      if(enabled && !material){
        const driftGround=world?(x,z)=>sampleGround(x,z)+localSnowDepth(x,z)-snowDepth:sampleGround;
        lightMap=makeLightMap(rods,driftGround,view.renderer,compact);
        material=snowMaterial(lightMap);
        if(world){
          trackedTerrain=createTrackedSnowGeometry(originalTerrain,world);
          const {position,normal}=trackedTerrain.attributes;
          const n=new THREE.Vector3(),e=.025;
          for(let i=0;i<position.count;i++){
            const x=position.getX(i),z=-position.getY(i);
            position.setZ(i,position.getZ(i)+localSnowDepth(x,z)-snowDepth);
            n.fromBufferAttribute(normal,i);
            n.x-=n.z*(localSnowDepth(x+e,z)-localSnowDepth(x-e,z))/(2*e);
            n.y+=n.z*(localSnowDepth(x,z+e)-localSnowDepth(x,z-e))/(2*e);
            n.normalize();normal.setXYZ(i,n.x,n.y,n.z);
          }
          trackedTerrain.computeBoundingSphere();trackedTerrain.computeBoundingBox();
        }
      }
      active=enabled;
      ground.geometry=enabled && trackedTerrain?trackedTerrain:originalTerrain;
      ground.material=enabled?material:soil;
      ground.position.y=baseY+(enabled?snowDepth:0);ground.updateMatrixWorld();dirty=true;
    },
    frameChanged(){dirty=true;},
    updateLight(){if(active && dirty){lightMap.draw();dirty=false;}},
    dispose(){
      ground.geometry=originalTerrain;ground.material=soil;ground.position.y=baseY;
      trackedTerrain?.dispose();lightMap?.dispose();material?.dispose();
    }
  };
}
