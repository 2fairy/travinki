// Fixed world coordinates keep surface features in place when tree LODs change.
export function addWoodlandDetail(material, kind, texture) {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => previousKey + '|woodland:' + kind;
  material.onBeforeCompile = shader => {
    previous.call(material, shader);
    shader.uniforms.woodlandTile = {value: texture};
    shader.vertexShader = 'varying vec3 woodlandPoint;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 woodlandLocal = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        woodlandLocal = instanceMatrix * woodlandLocal;
      #endif
      woodlandPoint = (modelMatrix * woodlandLocal).xyz;`);
    shader.fragmentShader = 'uniform sampler2D woodlandTile; varying vec3 woodlandPoint;\n' + shader.fragmentShader;
    const coordinates = kind === 'bark' ? 'vec2(p.x + .72*p.z, .19*p.y)'
      : 'p.xz + vec2(.43, .28)*p.y';
    const gaps = kind === 'crown' ? `
      diffuseColor.a *= smoothstep(.25, .53, grain);
      if (diffuseColor.a < .045) discard;` : '';
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 p = woodlandPoint;
      float grain = texture2D(woodlandTile, (${coordinates}) * .45).r;
      ${gaps}`);
    if (kind === 'crown') return;
    // A weak cool sky return on exposed faces. Ground vertex colours include
    // the existing contact shade beneath trunks and stones.
    const tint = kind === 'soil' ? 'vec3(.009, .011, .012) * vColor.rgb'
      : kind === 'bark' ? 'vec3(.010, .013, .015)' : 'vec3(.015, .018, .020)';
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float skyFacing = dot(normal, normalize(mat3(viewMatrix)*vec3(-.44,.78,.45)));
      outgoingLight += ${tint} * (.08 + .92*max(0.,skyFacing)) * grain * grain;
      #include <opaque_fragment>`);
  };
}
