// A material-only dusting: the same instanced geometry, LODs and shadows are
// retained. Snow sits on upward faces, with broad deterministic gaps.
const weights={
  foliage:.62,foliageDark:.54,foliageLight:.66,foliagePine:.61,
  foliageFir:.66,foliageBirch:.54,bark:.28,barkPale:.31,barkRidge:.26,
  barkSilver:.30,barkScar:.15,deadWood:.54,fallenBark:.57,
  woodHeart:.32,woodRings:.30,stone:.66,stonePale:.68,
  stoneSlab:.72,stoneChip:.61,fernLeaf:.48,fernYoungLeaf:.42,
  fernMatureLeaf:.46,fernStem:.15,reed:.28,berry:.33,
  flower:.43,fungus:.57,litter:.55,groundCover:.48
};

export function snowSurfaceWeight(role){return weights[role]??0;}

export function snowSurfaceMaterial(base,role){
  const weight=snowSurfaceWeight(role);
  if(!weight)return base;
  const material=base.clone(),previous=base.onBeforeCompile;
  const strength={value:weight};
  material.onBeforeCompile=shader=>{
    previous.call(base,shader);
    shader.uniforms.snowStrength=strength;
    shader.vertexShader='varying vec3 snowWorldPoint; varying float snowUp;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <normal_vertex>',`#include <normal_vertex>
      snowUp=dot(normalize(transformedNormal),normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz));`);
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vec4 snowPoint=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        snowPoint=instanceMatrix*snowPoint;
      #endif
      snowWorldPoint=(modelMatrix*snowPoint).xyz;`);
    shader.fragmentShader='uniform float snowStrength; varying vec3 snowWorldPoint; varying float snowUp;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float snowFace=smoothstep(.22,.78,snowUp)*float(gl_FrontFacing);
      float snowDrift=.56+.27*sin(snowWorldPoint.x*5.7+sin(snowWorldPoint.z*3.1))
        +.17*sin(snowWorldPoint.z*9.3-snowWorldPoint.y*4.6);
      float snowPatch=smoothstep(.37,.74,snowDrift);
      float snowCover=snowStrength*snowFace*snowPatch;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.52,.56,.61),snowCover);`);
    shader.fragmentShader=shader.fragmentShader.replace(
      'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
      `vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
       // Snow returns broad-spectrum skylight that dark foliage and stone absorb.
       float snowSky=dot(reflectedLight.indirectDiffuse,vec3(.2126,.7152,.0722));
       vec3 snowReturn=vec3(.88,.96,1.08)*max(.061,snowSky);
       outgoingLight+=snowCover*max(vec3(0.),snowReturn-reflectedLight.indirectDiffuse);`);
  };
  material.customProgramCacheKey=()=>`${base.customProgramCacheKey()}|snow:1`;
  return material;
}
