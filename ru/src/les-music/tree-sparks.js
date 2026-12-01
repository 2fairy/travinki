import * as THREE from 'three';

// A single point batch with origins fixed on actual tree descriptors.
export function treeSparks(trees){
  const positions=[],seeds=[],ranks=[];
  const trunks=trees.filter(tree=>/^T/.test(tree.familyId));
  const capacity=trunks.length*6;
  // Each prefix visits trees across the grove, so density changes stay distributed.
  for(let layer=0;layer<6;layer++){
    for(const tree of trunks){
      ranks.push(seeds.length/Math.max(1,capacity));
      positions.push(tree.x,tree.y+1.2*tree.scale,tree.z);
      seeds.push((positions.length*.61803398875)%1);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('seed',new THREE.Float32BufferAttribute(seeds,1));
  geometry.setAttribute('rank',new THREE.Float32BufferAttribute(ranks,1));
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{time:{value:0},strength:{value:0}},
    vertexShader:`attribute float seed,rank;uniform float time,strength;varying float glow,tilt;
      void main(){float t=fract(time*(.16+.09*seed)+seed),a=seed*97.;vec3 p=position;
        p.xz+=vec2(cos(a),sin(a))*(.45+2.4*t);p.y+=seed*1.6+(1.-t)*(1.2+seed);
        p.x+=.22*sin(t*9.+a);tilt=a+.9*sin(time*.8+a);
        vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(52./max(1.,-mv.z),1.5,8.);
        glow=(.22+.56*strength)*smoothstep(0.,.09,.18+.82*strength-rank)*sin(t*3.14159)*(1.-smoothstep(6.,27.,-mv.z));}`,
    fragmentShader:`varying float glow,tilt;void main(){
      vec2 uv=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*(gl_PointCoord-.5)*2.;
      float d=abs(uv.y)*2.3+uv.x*uv.x;
      gl_FragColor=vec4(.55,.70,.50,glow*(1.-smoothstep(.12,1.,d)));}`
  });
  const points=new THREE.Points(geometry,material);points.frustumCulled=false;points.visible=false;
  return {points,update(time,strength){const density=.18+.82*strength;
    geometry.setDrawRange(0,Math.ceil(capacity*density));
    points.visible=strength>.012;material.uniforms.time.value=time;material.uniforms.strength.value=strength;},
    dispose(){geometry.dispose();material.dispose();}};
}
