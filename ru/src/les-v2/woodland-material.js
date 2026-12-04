// Fixed world coordinates keep surface features in place when tree LODs change.
export function addWoodlandDetail(material, kind, texture, skyReturn = 1) {
  const fill = skyReturn.toFixed(2);
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => previousKey + '|woodland:' + kind + ':' + skyReturn;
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
    const floorDetail = `
      vec2 floorUV = woodlandPoint.xz;
      vec2 terrainPatch = texture2D(woodlandTile, floorUV * .016 + vec2(.37,.13)).rg;
      vec2 bent = floorUV + (terrainPatch - .5) * 2.8;
      vec3 a = texture2D(woodlandTile, mat2(.87,.49,-.49,.87) * bent * .42).rgb;
      vec3 b = texture2D(woodlandTile, mat2(.45,-.89,.89,.45) * floorUV * .68 + vec2(.21,.57)).rgb;
      float moss = smoothstep(.29,.72,terrainPatch.r*.72 + a.r*.28);
      float litter = max(a.b * (1.-.72*moss), b.b*(.25+.60*moss));
      float humus = a.r*.40 + b.g*.35 + terrainPatch.g*.25;
      float grain = .20 + humus*.48 + moss*.19 + litter*.24;
      vec3 bed = mix(vec3(1.02,.84,.73),vec3(.86,1.08,.82),moss);
      bed = mix(bed,vec3(1.22,1.01,.76),litter*.62);
      diffuseColor.rgb *= bed * (.72 + humus*.52 + litter*.36);`;
    const detailChannel=kind==='bark'?'g':'r';
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 p = woodlandPoint;
      ${kind === 'soil' ? floorDetail : `float grain = texture2D(woodlandTile, (${coordinates}) * .45).${detailChannel};`}
      ${kind==='bark'?'diffuseColor.rgb *= .70 + .43*smoothstep(.22,.80,grain);':''}
      ${gaps}`);

    if (kind === 'crown') {
      if (skyReturn > 1) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float skyFacing = dot(normal, normalize(mat3(viewMatrix)*vec3(-.44,.78,.45)));
        float nightNeed = 1. - smoothstep(.025,.19,dot(outgoingLight,vec3(.2126,.7152,.0722)));
        outgoingLight += vec3(.015,.021,.020) * ${(skyReturn - 1).toFixed(2)} * nightNeed * (.20 + .80*max(0.,skyFacing)) * (.45 + grain);
        #include <opaque_fragment>`);
      return;
    }
    // A weak cool sky return on exposed faces. Ground vertex colours include
    // the existing contact shade beneath trunks and stones.
    const tint = kind === 'soil' ? 'vec3(.009, .011, .012) * vColor.rgb'
      : kind === 'bark' ? 'vec3(.010, .013, .015)' : 'vec3(.015, .018, .020)';
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float skyFacing = dot(normal, normalize(mat3(viewMatrix)*vec3(-.44,.78,.45)));
      ${kind === 'soil' ? `outgoingLight += ${tint} * ${fill} * (.08 + .92*max(0.,skyFacing)) * grain * grain;` : `float nightNeed = 1. - smoothstep(.025,.19,dot(outgoingLight,vec3(.2126,.7152,.0722)));\n      outgoingLight += ${tint} * ${fill} * nightNeed * (.28 + .72*max(0.,skyFacing)) * (.16 + 1.85*smoothstep(.22,.78,grain));`}
      #include <opaque_fragment>`);
  };
}
