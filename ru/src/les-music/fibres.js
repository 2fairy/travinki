import * as THREE from 'three';

// Keep the socket at its installation coordinate. The exposed strand can lean
// across it, turn again above its knee, and end at a different height.
export function hollowFibre(index, position, heading) {
  function noise(salt) {
    let bits = Math.imul(index + 1, 0x85ebca6b) ^ Math.imul(salt, 0xc2b2ae35);
    bits = Math.imul(bits ^ bits >>> 16, 0x27d4eb2d);
    return ((bits ^ bits >>> 15) >>> 0) / 4294967296;
  }
  const row = Math.floor(index/100);
  const field = .95*Math.sin(row*2.4 + position.z*.7) + .58*Math.sin(position.x*1.8);
  return {
    yaw: Number.isFinite(heading) ? heading+.42*field+(noise(1)-.5)*1.12 :
      field+(noise(1)-.5)*3.4+(noise(2)<.14?Math.PI:0),
    height: .80 + .42*noise(3), sweep: .36 + 1.22*noise(4),
    kink: (noise(5)-.5)*.127, knee: .39 + .38*noise(6),
    lean: (noise(7)-.5)*.43,
  };
}

// Sample the centreline used by the music vertex shader, in installation metres.
// The socket transform includes the individual fibre's height, yaw and lean.
export function fibrePointAt(u,bend,slot,matrix,out){
  const y=2*(1-u)*u*.12+u*u*.18,h=y/.18;
  const x=2*(1-u)*u*.005+u*u*.075+((bend?.getX(slot)??1)-1)*.075*h*h;
  const knee=bend?.getZ(slot)??.5,hinge=Math.max(0,(h-knee)/(1-knee));
  return out.set(x,y,(bend?.getY(slot)??0)*hinge*hinge).applyMatrix4(matrix);
}

export function configureMusicFibres({project,geometry,material,placed,bufferHeight},{live=false,bind,bounce,emissionGain}={}) {
  if (!live && project.reference?.id!=='WR-01') return;
  // Append one camera-facing cut-face glint per strand to the existing batch.
  // Angle and curvature share the vertex transform, keeping it on the actual tip.
  const count=geometry.attributes.position.count;
  const tip=[.075,geometry.userData.centrelineHeightMetres,0];
  for (const [name,attribute] of Object.entries(geometry.attributes)) {
    const array=new Float32Array(attribute.array.length+6*attribute.itemSize);
    array.set(attribute.array);
    if (name==='position') for(let i=0;i<6;i++)array.set(tip,(count+i)*3);
    geometry.setAttribute(name,new THREE.BufferAttribute(array,attribute.itemSize));
  }
  const corners=new Float32Array((count+6)*2);
  corners.set([-1,-1,1,-1,1,1,-1,-1,1,1,-1,1],count*2);
  geometry.setAttribute('cutCorner',new THREE.BufferAttribute(corners,2));
  // Neighbours lean with the laid cable. Individual sweep and kink keep the
  // patch loose without flipping adjacent fibres at random in a straight run.
  const shapes=placed.map(({index,pixel},i)=>{
    const neighbour=j=>placed[j]?.pixel.stripId===pixel.stripId?placed[j]?.pixel.position:null;
    const a=neighbour(i-1)??pixel.position,b=neighbour(i+1)??pixel.position;
    const heading=live && pixel.stripId && a!==b?Math.atan2(a.z-b.z,b.x-a.x):undefined;
    return hollowFibre(index,pixel.position,heading);
  });
  geometry.setAttribute('fibreBend',new THREE.InstancedBufferAttribute(
    Float32Array.from(shapes.flatMap(s=>[s.sweep,s.kink,s.knee])),3));
  const levels=new THREE.InstancedBufferAttribute(new Float32Array(placed.length*4).fill(1),4);
  levels.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('strandLevels',levels);
  const first=placed[0]?.index??0;
  const contiguous=placed.every((entry,i)=>entry.index===first+i);
  bind?.(profile=>{
    if(contiguous){
      levels.array.set(profile.subarray(first*4,(first+placed.length)*4));
      levels.needsUpdate=true;
      return;
    }
    for(let i=0;i<placed.length;i++){
      const offset=placed[i].index*4;
      levels.setXYZW(i,profile[offset],profile[offset+1],profile[offset+2],profile[offset+3]);
    }
    levels.needsUpdate=true;
  });
  material.transparent=true;
  material.depthWrite=false;
  material.blending=THREE.NormalBlending;
  material.onBeforeCompile=shader=>{
    shader.uniforms.bufferHeight=bufferHeight;
    shader.uniforms.emissionGain=emissionGain??{value:1};
    shader.uniforms.skyBounce=bounce?.sky??{value:new THREE.Color('#9bbccc')};
    shader.uniforms.groundBounce=bounce?.ground??{value:new THREE.Color('#4f7580')};
    shader.vertexShader='attribute vec2 cutCorner; attribute vec3 fibreBend; attribute vec4 strandLevels; varying float strandLight, bounceHeight; uniform float bufferHeight; varying vec2 cutUV; varying float isCut, coverage, daylight; varying vec3 fibreNormal, fibreView;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float h=clamp(position.y/.18,0.,1.);
      float hinge=max(0.,(h-fibreBend.z)/(1.-fibreBend.z));
      transformed.x+=(fibreBend.x-1.)*.075*h*h;
      transformed.z+=fibreBend.y*hinge*hinge;
      isCut=step(.5,abs(cutCorner.x));
      cutUV=cutCorner;
      float depth=clamp((1.-h)*3.,0.,3.);
      strandLight=depth<1.?mix(strandLevels.x,strandLevels.y,depth):
        depth<2.?mix(strandLevels.y,strandLevels.z,depth-1.):mix(strandLevels.z,strandLevels.w,depth-2.);
      if(isCut>.5)strandLight=strandLevels.x;
      vec4 eye=modelViewMatrix*instanceMatrix*vec4(transformed,1.);
      float metresPerPixel=2.*max(.001,-eye.z)/(projectionMatrix[1][1]*bufferHeight);
      float radius=max(.0035,.70*metresPerPixel);
      transformed+=rodRadial*(radius-.0035);
      coverage=.0035/radius;
      vec3 surfaceNormal=mat3(modelMatrix)*mat3(instanceMatrix)*normal;
      fibreNormal=mat3(viewMatrix)*surfaceNormal;
      fibreView=-eye.xyz;
      vec3 worldEye=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      bounceHeight=.5+.5*reflect(normalize(worldEye-cameraPosition),normalize(surfaceNormal+vec3(.00001))).y;
      daylight=.35+.65*max(dot(normalize(surfaceNormal+vec3(.00001)),normalize(vec3(-.4,.84,.36))),0.);
    `).replace('#include <common>', '#include <common>\nattribute vec3 rodRadial;')
      .replace('#include <project_vertex>',`
        #include <project_vertex>
        if(isCut>.5){
          float radius=max(.006,2.2*metresPerPixel);
          mvPosition.xy+=cutCorner*radius;
          gl_Position=projectionMatrix*mvPosition;
        }
      `);
    shader.fragmentShader='uniform float emissionGain; uniform vec3 skyBounce, groundBounce; varying float strandLight, bounceHeight; varying vec2 cutUV; varying float isCut, coverage, daylight; varying vec3 fibreNormal, fibreView;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.rgb*=1.65*emissionGain*strandLight*strandLight;
      float signal=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
      diffuseColor.rgb*=mix(1.7,1.16,smoothstep(.06,.95,signal));
      float power=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));

      if(isCut>.5){
        float distanceFromCentre=length(cutUV);
        if(distanceFromCentre>=1. || power<.001) discard;
        float core=1.-smoothstep(.18,.75,distanceFromCentre);
        float halo=1.-smoothstep(.28,1.,distanceFromCentre);
        // Keep the luminous cut face legible when adaptive rendering makes the shaft subpixel.
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(power),.24*core)*(2.8*core+.38*halo);
        diffuseColor.a=halo*max(.72,sqrt(coverage));
      } else {
        // Transmit the background through the core; catch ambient light at grazing angles.
        float facing=abs(dot(normalize(fibreNormal),normalize(fibreView)));
        float rim=pow(1.-clamp(facing,0.,1.),2.);
        float opacity=.13+.37*rim;
        vec3 surroundings=mix(groundBounce,skyBounce,clamp(bounceHeight,0.,1.));
        vec3 reflection=(vec3(.15,.18,.19)+.13*surroundings)*daylight*(.48+rim);
        // Source-alpha blending attenuates the reflection; LED emission stays additive.
        diffuseColor.rgb=reflection+diffuseColor.rgb*(.67/opacity);
        diffuseColor.a=coverage*opacity;
      }
    `);
  };
  return (object,slot)=>{
    const shape=shapes[slot];
    object.rotation.set(0,shape.yaw,shape.lean);
    object.scale.set(1,shape.height,1);
  };
}
