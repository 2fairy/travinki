import {softenCrown} from './soft-crown.js';
import {CompactBloomPass} from './compact-bloom.js';
import {referenceHeights, referenceScenes, referenceSurfaceLooks} from './reference-scenes.js';
import {treeVariantForDescriptor as variantFor} from './tree-variants.js';
import {createOpticalRodGeometry} from './optical-rod.js';
import {TERRAIN_SIZE,TERRAIN_SEGMENTS} from './reference-terrain.js';
import * as THREE from '../../vendor/three/build/three.module.js';
import { OrbitControls } from '../../vendor/three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from '../../vendor/three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../../vendor/three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../../vendor/three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../../vendor/three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from '../../vendor/three/examples/jsm/postprocessing/ShaderPass.js';
import { FXAAShader } from '../../vendor/three/examples/jsm/shaders/FXAAShader.js';
import { GLTFLoader } from '../../vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { buildLightGroups, chooseLod } from './scene-data.js';
import { createAsset, MATERIAL_ROLES, R1_FAMILY_IDS, disposeAssetCache } from './assets.js?v=forest-bough2';
import {REFERENCE_NATURE_IDS} from './reference-nature-assets.js?v=forest-bough2';
import {addWoodlandDetail} from './woodland-material.js?v=night-detail-4';
import {makeSurfaceTexture, surfaceTextureStyle} from './reference-materials.js?v=night-detail-4';
import {snowSurfaceMaterial} from './snow-surfaces.js';
import { legacyPathRectangles } from './export.js';
import { terrainHeight } from './world.js';
import {lensBias, lensDisplayPoint, lensShader, lensSourcePoint} from './reference-lens.js?v=wide-1';

const referenceFXAA = {
 ...FXAAShader,
 uniforms: {...FXAAShader.uniforms, worldGrade:{value:new THREE.Vector2()}, lensStrength: {value: 0}, lensSide: {value: 0}, centeredLens:{value:false}, immersiveLens:{value:false}},
 fragmentShader: "uniform vec2 worldGrade;\n" + lensShader + FXAAShader.fragmentShader.replace(
  'ApplyFXAA( tDiffuse, resolution.xy, vUv )',
  `ApplyFXAA( tDiffuse, resolution.xy, sourceUV(vUv) );
  if(worldGrade.y>0.){
    vec3 rgb=gl_FragColor.rgb, axis=normalize(vec3(1.));
    float angle=worldGrade.x;
    vec3 rotated=rgb*cos(angle)+cross(axis,rgb)*sin(angle)+axis*dot(axis,rgb)*(1.-cos(angle));
    float l=dot(rgb,vec3(.2126,.7152,.0722));
    vec3 graded=mix(rgb,rotated,.82*(1.-smoothstep(.48,.95,l)));
    gl_FragColor.rgb=clamp((graded-.16)*(1.+worldGrade.y*.25)+.16,0.,1.);
  }`
 ),
};
// Keep the original FXAA kernel on the subject. In the periphery four bilinear
// taps replace FXAA's neighbourhood and edge search in the same final pass.
const focusFXAA={
 ...referenceFXAA,
 uniforms:{...referenceFXAA.uniforms,focusAmount:{value:0}},
 fragmentShader:'uniform float focusAmount;\n'+referenceFXAA.fragmentShader.replace('void main() {', `
  vec4 focusSample(vec2 screenUV){
    vec2 uv=sourceUV(screenUV);
    vec2 p=(screenUV-.5)*vec2(1.85,2.);
    float outside=smoothstep(.38,1.10,length(p));
    float blur=outside*focusAmount;
    if(blur<.025)return ApplyFXAA(tDiffuse,resolution.xy,uv);
    vec2 radius=resolution.xy*(.35+1.85*blur);
    vec2 a=radius*vec2(.86,.50), b=radius*vec2(-.50,.86);
    return .25*(texture(tDiffuse,uv+a)+texture(tDiffuse,uv-a)+texture(tDiffuse,uv+b)+texture(tDiffuse,uv-b));
  }
  void main() {`).replace('ApplyFXAA( tDiffuse, resolution.xy, sourceUV(vUv) )','focusSample(vUv)')
};
export function createScene(canvas,{onPick=()=>{},onPickNature=()=>{},onGround=()=>{},onAssetStatus=()=>{},configureFibres,createBackdrop,sampleGround,beforeSceneRender,onDispose,centerMobileLens=false,immersiveLens=false,focusLens=false,softCrowns=false,compactRender=false,initialPixelRatio=Math.min(devicePixelRatio,1.5),ambientScale=1,nightNatureReturn=1,spillScale=1,spillReach=1}={}) {
 const renderer=new THREE.WebGLRenderer({canvas,antialias:!compactRender,preserveDrawingBuffer:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(initialPixelRatio);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
 const scene=new THREE.Scene();const skyCanvas=document.createElement('canvas');skyCanvas.width=2;skyCanvas.height=256;const skyContext=skyCanvas.getContext('2d'),skyGradient=skyContext.createLinearGradient(0,0,0,256);skyGradient.addColorStop(0,'#142537');skyGradient.addColorStop(.24,'#20394e');skyGradient.addColorStop(.48,'#2d4b61');skyGradient.addColorStop(1,'#2d4b61');skyContext.fillStyle=skyGradient;skyContext.fillRect(0,0,2,256);const skyTexture=new THREE.CanvasTexture(skyCanvas);skyTexture.colorSpace=THREE.SRGBColorSpace;scene.background=skyTexture;scene.fog=new THREE.FogExp2('#2d4b61',.027);
 const defaultFov=58;
 const camera=new THREE.PerspectiveCamera(defaultFov,1,.05,240);camera.position.set(0,1.7,6);camera.layers.enable(1);
 const plan=new THREE.OrthographicCamera(-24,24,18,-18,.1,240);plan.position.set(0,100,0);plan.up.set(0,0,-1);plan.lookAt(0,0,0);plan.layers.enable(1);
 let active=camera,mode='edit';const controls=new OrbitControls(camera,canvas);controls.target.set(0,1.15,-9);controls.maxDistance=90;controls.maxPolarAngle=Math.PI*.55;controls.update();const planControls=new OrbitControls(plan,canvas);planControls.enableRotate=false;planControls.mouseButtons.LEFT=THREE.MOUSE.PAN;planControls.mouseButtons.RIGHT=THREE.MOUSE.PAN;planControls.minZoom=.35;planControls.maxZoom=6;planControls.enabled=false;planControls.update();
 const skylight=new THREE.HemisphereLight('#9bbccc','#395563',2.05);scene.add(skylight);const moon=new THREE.DirectionalLight('#b5d5e6',2.3);moon.position.set(-9,21,14);scene.add(moon);
 const material=color=>new THREE.MeshLambertMaterial({color});
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(TERRAIN_SIZE,TERRAIN_SIZE,TERRAIN_SEGMENTS,TERRAIN_SEGMENTS),material('#314857'));ground.material.vertexColors=true;ground.geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(ground.geometry.attributes.position.count*3).fill(1),3));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
 const smoothGroundGeometry = ground.geometry;
 let facetedGroundGeometry, unshadedGroundColors;
 const forest=new THREE.Group(),shadowOccluders=new THREE.Group(),objects=new THREE.Group(),editorOverlays=new THREE.Group(),selectionOverlay=new THREE.Group(),gameOverlays=new THREE.Group();scene.add(forest,shadowOccluders,objects,editorOverlays,selectionOverlay,gameOverlays);
 const crownGeometries=new Map();
 const assetGeometries=new Set(),assetMaterials=new Map(),snowMaterials=new Map(),labelTextures=new Map(),loadedAssets=new Map(),pendingAssets=new Map(),failedAssets=new Set(),gltfLoader=new GLTFLoader();
 let snowOnSurfaces=false;
 function natureMaterial(base,role){
  if(!snowOnSurfaces)return base;
  if(!snowMaterials.has(base))snowMaterials.set(base,snowSurfaceMaterial(base,role));
  return snowMaterials.get(base);
 }
 function setSnowOnSurfaces(enabled){
  snowOnSurfaces=Boolean(enabled);
  forest.traverse(mesh=>{if(!mesh.userData.snowBase)return;mesh.material=natureMaterial(mesh.userData.snowBase,mesh.userData.snowRole);});
  backdrop?.setSnowOnSurfaces?.(snowOnSurfaces);
  need=true;
 }
 const surfaceMaps=new Map();
 function surfaceMap(style) {
  if(!surfaceMaps.has(style)){
   const {data,size}=makeSurfaceTexture(style);
   const map=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
   map.wrapS=map.wrapT=THREE.RepeatWrapping;
   map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;
   map.generateMipmaps=true;
   if(style==='soil')map.repeat.set(70,70);
   map.needsUpdate=true;
   surfaceMaps.set(style,map);
  }
  return surfaceMaps.get(style);
 }
 if(softCrowns)addWoodlandDetail(ground.material,'soil',surfaceMap('forestFloor'));
 let assetGeneration=0,disposed=false;const assetStatus={state:'procedural',pending:0,loaded:0,failed:[]};
 const trunkMat=material('#587585'),leafMat=material('#2f5965'),stoneMat=material('#55717d'),grassMat=material('#51727a');
 leafMat.emissive.set('#133842');leafMat.emissiveIntensity=.27;
 const geometry={trunk:new THREE.CylinderGeometry(.1,.19,1,7),crown:new THREE.SphereGeometry(1,10,6),rock:new THREE.IcosahedronGeometry(1,1),grass:new THREE.ConeGeometry(.12,.45,4),shadowProxy:new THREE.CylinderGeometry(1,1,1,8),shadowBox:new THREE.BoxGeometry(1,1,1),shadowSphere:new THREE.SphereGeometry(1,8,6),gameRing:new THREE.TorusGeometry(.58,.018,4,40)};
 const shadowMaterial=new THREE.MeshBasicMaterial({color:'#ffffff',colorWrite:false,depthWrite:false,side:THREE.DoubleSide});
 const composer=new EffectComposer(renderer);const renderPass=new RenderPass(scene,camera);composer.addPass(renderPass);
 const bloom=compactRender?new CompactBloomPass():new UnrealBloomPass(new THREE.Vector2(1,1),.36,.65,.45);
 composer.addPass(bloom);composer.addPass(new OutputPass());const fxaa=new ShaderPass(focusLens?focusFXAA:referenceFXAA);composer.addPass(fxaa);
 fxaa.uniforms.immersiveLens.value=immersiveLens;
 const viewDirection = new THREE.Vector3();
 const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
 reducedMotion.addEventListener('change', requestRender);
 function requestRender(){need=true;}
 const usesLens = () => active === camera && Object.hasOwn(referenceHeights, terrainKind);
 const mobileViewport = matchMedia('(max-width: 620px), (pointer: coarse) and (max-height: 620px)');
 const gazeBias = () => centerMobileLens && mobileViewport.matches ? null : lensBias(camera.getWorldDirection(viewDirection).x, camera.position.x, reducedMotion.matches);
 // Compact rendering keeps coloured spill and bloom while omitting the point-light shadow maps.
 const lights=Array.from({length:8},()=>{const l=new THREE.PointLight('#ffb965',0,8,1.5);l.castShadow=!compactRender;l.shadow.mapSize.set(128,128);l.shadow.camera.near=.05;l.shadow.camera.far=14;l.shadow.camera.layers.set(1);l.shadow.bias=-.0005;l.shadow.normalBias=.04;l.shadow.radius=2.5;l.shadow.autoUpdate=false;scene.add(l);return l;});
 const gameLight=new THREE.PointLight('#ffdba2',0,4,2);gameLight.castShadow=false;scene.add(gameLight);
 const dummy=new THREE.Object3D(),ray=new THREE.Raycaster(),mouse=new THREE.Vector2(),lodCheckPosition=new THREE.Vector3();let rods=[],signMarkers=[],lightGroups=[],selection=null,descriptors=[],natureById=new Map(),lodById=new Map(),renderedNature=new Set(),lastLodCheck=0,frame=null,need=true,frameDirty=true,selectable=new Map(),slotCount=0,physicalSlotCount=0,lastProject=null,lastGameTargets=null,gameSignature='null',terrainSeed=0,terrainKind='flat',belowGround=[];
 const rodBufferHeight = {value: 1};
 const groundY=sampleGround??((x,z)=>terrainHeight(x,z,terrainSeed,terrainKind));
 const backdrop=createBackdrop?.(scene,groundY,skylight);
 let baseFog=scene.fog.density;
 function setTerrain({seed=0,terrain='flat'}={}, {refreshProject=true}={}){if(typeof seed!=='string'&&(!Number.isFinite(seed)||typeof seed!=='number'))throw new Error('Invalid terrain seed');if(!['flat','fixture','reference','wr01'].includes(terrain)&&!Object.hasOwn(referenceHeights,terrain))throw new Error('Invalid terrain type');if(seed===terrainSeed&&terrain===terrainKind)return;terrainSeed=seed;terrainKind=terrain;
 const referenceLook=terrain==='wr01'||Object.hasOwn(referenceHeights,terrain);
 const look=referenceSurfaceLooks[terrain];
 // A dim blue-green sky keeps unlit rock faces distinct from local LED spill.
 skylight.color.set(referenceLook?'#70a7af':'#9bbccc');
 skylight.groundColor.set(look?'#4f7580':'#395563');
 skylight.intensity = (look?.skyLight ?? (referenceLook ? 1.45 : 2.05))*ambientScale;
 moon.color.set(referenceLook?'#8bb9bb':'#b5d5e6');
 moon.intensity = (look?.moonlight ?? (referenceLook ? 1.50 : 2.30))*ambientScale;
 // The reference sky brightens toward the horizon. Use the same horizon
 // colour for distance fog so silhouettes recede without a seam.
 const skyColors=referenceLook?['#0d303d','#0d3642',look?.horizon??'#12505d']:['#142537','#20394e','#2d4b61'];
 if(ambientScale!==1)for(let i=0;i<skyColors.length;i++)skyColors[i]=new THREE.Color(skyColors[i]).multiplyScalar(ambientScale).getStyle();
 const gradient=skyContext.createLinearGradient(0,0,0,256);gradient.addColorStop(0,skyColors[0]);gradient.addColorStop(referenceLook ? .25 : .24,skyColors[1]);gradient.addColorStop(referenceLook ? .56 : .48,skyColors[2]);gradient.addColorStop(1,skyColors[2]);skyContext.fillStyle=gradient;skyContext.fillRect(0,0,2,256);skyTexture.needsUpdate=true;scene.fog.color.set(skyColors[2]);
 backdrop?.captureSkyLight?.();
 scene.fog.density = baseFog = (look?.fog ?? (terrain === 'wr01-hollow' ? .035 : .027))*(backdrop ? .76 : 1);
 const faceted=referenceLook && !backdrop?.shadeGround;
 if (faceted && !facetedGroundGeometry) facetedGroundGeometry = smoothGroundGeometry.toNonIndexed();
 ground.geometry = faceted ? facetedGroundGeometry : smoothGroundGeometry;
 ground.material.color.set(look?.ground ?? (referenceLook?'#295d68':'#314857'));
 ground.material.map = look && !softCrowns ? surfaceMap('soil') : null;
 ground.material.flatShading=faceted;ground.material.needsUpdate=true;const attr=ground.geometry.attributes.position;const colors=ground.geometry.attributes.color;for(let i=0;i<attr.count;i++){const x=attr.getX(i),z=-attr.getY(i);attr.setZ(i,groundY(x,z));const variation=.93+.065*Math.sin(x*.48+z*.17)*Math.cos(z*.27)+.025*Math.sin(x*1.1-z*.4);const broad=variation*(look?.groundShade?.(x,z)??1);colors.setXYZ(i,broad*.98,broad,broad*1.015);}if (faceted) {
   const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
   const facetContrast = look?.facetContrast ?? 1;
   for (let i = 0; i < attr.count; i += 3) {
     a.fromBufferAttribute(attr, i);
     b.fromBufferAttribute(attr, i + 1).sub(a);
     c.fromBufferAttribute(attr, i + 2).sub(a);
     const normal = b.cross(c).normalize();
     const tint = 1 + facetContrast * (.8 * normal.x - .65 * normal.y);
     for (let j = i; j < i + 3; j++) {
       colors.setXYZ(j, colors.getX(j)*tint, colors.getY(j)*tint, colors.getZ(j)*tint);
     }
   }
 }
 if(backdrop?.shadeGround){
   backdrop.tintForestFloor?.(ground.geometry,seed);
   unshadedGroundColors=colors.array.slice();
   backdrop.shadeGround(ground.geometry,unshadedGroundColors,descriptors);
 }
 colors.needsUpdate=true;attr.needsUpdate=true;ground.geometry.computeVertexNormals();ground.geometry.computeBoundingSphere();ground.geometry.computeBoundingBox();if(lastProject && refreshProject)setProject(lastProject);if(lastGameTargets){gameSignature='';setGameTargets(lastGameTargets);}need=true;}
 function disposeGroup(g){g.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry&&!Object.values(geometry).includes(o.geometry)&&!assetGeometries.has(o.geometry))o.geometry.dispose();if(o.material&&!Array.isArray(o.material)&&![trunkMat,leafMat,stoneMat,grassMat,shadowMaterial].includes(o.material)&&![...assetMaterials.values()].includes(o.material)&&![...snowMaterials.values()].includes(o.material))o.material.dispose();});g.clear();}
 function ensureLegacySurfaceUV(geometry, role) {
  if (geometry.hasAttribute('uv') || !surfaceTextureStyle(role)) return;
  const positions=geometry.getAttribute('position'), normals=geometry.getAttribute('normal');
  const uv=new Float32Array(positions.count*2), vertical=role.startsWith('bark')||role==='deadWood';
  for(let i=0;i<positions.count;i++){
   const x=positions.getX(i), y=positions.getY(i), z=positions.getZ(i);
   const nx=Math.abs(normals.getX(i)), ny=Math.abs(normals.getY(i)), nz=Math.abs(normals.getZ(i));
   if(vertical){uv[i*2]=(nx>nz?z:x)*1.9;uv[i*2+1]=y*.47;}
   else if(ny>=nx&&ny>=nz){uv[i*2]=x*.65;uv[i*2+1]=z*.65;}
   else if(nx>=nz){uv[i*2]=z*.65;uv[i*2+1]=y*.65;}
   else{uv[i*2]=x*.65;uv[i*2+1]=y*.65;}
  }
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
 }
 function assetMaterial(role, vertexColors, crown=false) {
  const key=role+(vertexColors?':vertex':'')+(crown?':crown':'');
  if(assetMaterials.has(key))return assetMaterials.get(key);
  const spec=MATERIAL_ROLES[role],style=surfaceTextureStyle(role);
  const mat=new THREE.MeshLambertMaterial({color:spec.color,vertexColors,map:style?surfaceMap(style):null,
   side:spec.side==='double'?THREE.DoubleSide:THREE.FrontSide});
  if(crown){
   mat.transparent=true;mat.opacity=.64;mat.forceSinglePass=true;
   mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <fog_vertex>', `
     #include <fog_vertex>
     #ifdef USE_FOG
      vFogDepth *= 1.0 + 0.20 * smoothstep(24.0, 48.0, vFogDepth);
     #endif
    `);
   };
  }
  if(softCrowns && role==='barkScar')mat.color.lerp(new THREE.Color(MATERIAL_ROLES.barkSilver.color),.24);
  if(softCrowns && role==='barkSilver')mat.color.multiplyScalar(.85);
  if(role.startsWith('foliage')){
   mat.emissive.set(role==='foliageUnder'?'#285962':spec.color);
   mat.emissiveIntensity=(role==='foliageUnder'?.28:.20)*ambientScale;
  }
  if(['fernLeaf','fernYoungLeaf','fernMatureLeaf'].includes(role)){
   mat.emissive.set(spec.color);
   mat.emissiveIntensity=.26*ambientScale;
  }
  if(softCrowns){
   const kind=crown?'crown':role.startsWith('stone')?'stone':role.startsWith('bark')||role==='fallenBark'?'bark':null;
   if(kind)addWoodlandDetail(mat,kind,surfaceMap('woodland'),nightNatureReturn);
  }
  assetMaterials.set(key,mat);
  return mat;
 }

 const shadowRockFamilies = new Set(['R01','R02','R06','R07','R08']);
 function rendersNature(d){if(mode==='plan'||d.familyId.startsWith('T')||['W01','W02','W03','W07'].includes(d.familyId)||shadowRockFamilies.has(d.familyId))return true;return Math.hypot(d.x-camera.position.x,d.z-camera.position.z)<(renderedNature.has(d.id)?32:28);}
 function lodFor(d){const distance=Math.hypot(d.x-camera.position.x,d.z-camera.position.z),lod=chooseLod(distance,lodById.get(d.id));lodById.set(d.id,lod);return lod;}
 function rebuildShadowOccluders(){disposeGroup(shadowOccluders);const rockBatches=new Map(),batches={cylinder:[],box:[],sphere:[]},up=new THREE.Vector3(0,1,0);function add(kind,position,rotation,size){dummy.position.copy(position);dummy.quaternion.copy(rotation);dummy.scale.copy(size);dummy.updateMatrix();batches[kind].push(dummy.matrix.clone());}
  for(const d of descriptors){const proxy=d.proxy;if(!proxy?.occludesLight)continue;const s=d.scale??1,a=d.rotation??0,c=Math.cos(a),sn=Math.sin(a);if(shadowRockFamilies.has(d.familyId)){const variant=variantFor(d),asset=createAsset(d.familyId,{variant,lod:1});dummy.position.set(d.x,d.y??0,d.z);dummy.quaternion.setFromAxisAngle(up,a);dummy.scale.setScalar(s);dummy.updateMatrix();const root=dummy.matrix.clone();asset.parts.forEach((part,i)=>{assetGeometries.add(part.geometry);const key=d.familyId+':'+variant+':'+i;if(!rockBatches.has(key))rockBatches.set(key,{geometry:part.geometry,matrices:[]});const local=new THREE.Matrix4().compose(new THREE.Vector3(...part.position),new THREE.Quaternion().setFromEuler(new THREE.Euler(...part.rotation)),new THREE.Vector3(...part.scale));rockBatches.get(key).matrices.push(root.clone().multiply(local));});continue;}const transform=v=>new THREE.Vector3(d.x+s*(c*v[0]+sn*v[2]),(d.y??0)+s*v[1],d.z+s*(-sn*v[0]+c*v[2]));for(const part of proxy.shape==='compound'?proxy.parts||[]:[proxy]){if(part.occludesLight===false)continue;if(part.shape==='capsule'){if(!Array.isArray(part.a)||!Array.isArray(part.b))continue;const from=transform(part.a),to=transform(part.b),radius=(part.radius??0)*s,axis=to.clone().sub(from),len=axis.length();if(radius<=0)continue;if(len>1e-5)add('cylinder',from.clone().add(to).multiplyScalar(.5),new THREE.Quaternion().setFromUnitVectors(up,axis.normalize()),new THREE.Vector3(radius,len,radius));add('sphere',from,new THREE.Quaternion(),new THREE.Vector3(radius,radius,radius));add('sphere',to,new THREE.Quaternion(),new THREE.Vector3(radius,radius,radius));continue;}const offset=part.offset||[0,0,0],center=transform(offset),minY=(d.y??0)+(part.minY??offset[1])*s,maxY=(d.y??0)+(part.maxY??(offset[1]+(part.height??proxy.height??0)))*s,height=maxY-minY;if(height<=0)continue;center.y=(minY+maxY)/2;if(part.shape==='box'){const width=(part.width??0)*s,depth=(part.depth??0)*s;if(width>0&&depth>0)add('box',center,new THREE.Quaternion().setFromAxisAngle(up,a+(part.rotation??0)),new THREE.Vector3(width,height,depth));}else{const radius=(part.radius??proxy.radius??0)*s;if(radius>0)add('cylinder',center,new THREE.Quaternion(),new THREE.Vector3(radius,height,radius));}}}
  for(const [kind,matrices] of Object.entries(batches)){if(!matrices.length)continue;const mesh=new THREE.InstancedMesh(kind==='box'?geometry.shadowBox:kind==='sphere'?geometry.shadowSphere:geometry.shadowProxy,shadowMaterial,matrices.length);mesh.layers.set(1);mesh.castShadow=true;matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));mesh.computeBoundingSphere();shadowOccluders.add(mesh);}
  for(const {geometry:rockGeometry,matrices} of rockBatches.values()){const mesh=new THREE.InstancedMesh(rockGeometry,shadowMaterial,matrices.length);mesh.layers.set(1);mesh.castShadow=true;matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));mesh.computeBoundingSphere();shadowOccluders.add(mesh);}
  for(const zone of lastProject?.zones||[]){if(!zone.occludesLight||!Array.isArray(zone.polygon)||zone.polygon.length<3)continue;const minY=Number.isFinite(zone.minY)?zone.minY:-20,maxY=Number.isFinite(zone.maxY)?zone.maxY:30;if(maxY<=minY)continue;const shape=new THREE.Shape();zone.polygon.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();for(const ring of zone.holes||[]){const hole=new THREE.Path();ring.forEach(([x,z],i)=>i?hole.lineTo(x,-z):hole.moveTo(x,-z));hole.closePath();shape.holes.push(hole);}const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:maxY-minY,bevelEnabled:false,curveSegments:1}),shadowMaterial);mesh.rotation.x=-Math.PI/2;mesh.position.y=minY;mesh.layers.set(1);mesh.castShadow=true;shadowOccluders.add(mesh);}
  lights.forEach(l=>l.shadow.needsUpdate=true);need=true;}
 function drawWorld(list){descriptors=list;natureById=new Map(list.map(d=>[d.id,d]));disposeGroup(forest);const batches=new Map(),rootMatrix=new THREE.Matrix4(),partMatrix=new THREE.Matrix4(),trans=new THREE.Vector3(),quat=new THREE.Quaternion(),scale=new THREE.Vector3(),partQuat=new THREE.Quaternion(),nextRendered=new Set();
 for(const d of list){if(!rendersNature(d))continue;nextRendered.add(d.id);const variant=variantFor(d),lod=lodFor(d),key=`${d.familyId}-v${variant}-l${lod}`;let asset;try{asset=loadedAssets.get(key)??createAsset(d.familyId,{variant,lod});}catch{continue;}trans.set(d.x,d.y||0,d.z);quat.setFromAxisAngle(new THREE.Vector3(0,1,0),d.rotation||0);scale.setScalar(d.scale||1);rootMatrix.compose(trans,quat,scale);
  asset.parts.forEach((part,i)=>{assetGeometries.add(part.geometry);const key=`${d.familyId}:${variant}:${lod}:${i}`;if(!batches.has(key))batches.set(key,{part,role:part.materialRole,matrices:[],positions:[],ids:[],familyId:d.familyId});const batch=batches.get(key);if(part.assetMatrix)partMatrix.copy(part.assetMatrix);else{partQuat.setFromEuler(new THREE.Euler(...part.rotation));partMatrix.compose(new THREE.Vector3(...part.position),partQuat,new THREE.Vector3(...part.scale));}batch.matrices.push(rootMatrix.clone().multiply(partMatrix));batch.positions.push(trans.clone());batch.ids.push(d.id);});selectable.set(d.id,[{x:d.x,y:d.y||0,z:d.z}]);}
 for(const batch of batches.values()){
  const original=batch.part.geometry;ensureLegacySurfaceUV(original,batch.role);const crown=softCrowns && batch.familyId.startsWith('T') && batch.role.startsWith('foliage');
  if(crown && !crownGeometries.has(original)){
    const rounded=softenCrown(original);crownGeometries.set(original,rounded);assetGeometries.add(rounded);
  }
  const baseMaterial=assetMaterial(batch.role,original.hasAttribute('color'),crown);
  const mesh=new THREE.InstancedMesh(crown?crownGeometries.get(original):original,
    natureMaterial(baseMaterial,batch.role),batch.matrices.length);
  if(crown)mesh.renderOrder=-1;
  mesh.castShadow=false;mesh.receiveShadow=true;mesh.userData.nature=true;mesh.userData.snowBase=baseMaterial;mesh.userData.snowRole=batch.role;mesh.userData.ids=batch.ids;batch.matrices.forEach((matrix,i)=>{const p=batch.positions[i];
   if(crown){
    // Vary the footprint per tree while keeping its top and underside paired.
    const shape=Math.sin(p.x*4.17+p.z*2.36);
    matrix.scale(scale.set(1+.12*shape,1,1-.10*shape));
   }
   mesh.setMatrixAt(i,matrix);const v=.9+.12*Math.sin(p.x*.37+p.z*.19);mesh.setColorAt(i,new THREE.Color().setRGB(v,v*(.98+.04*Math.sin(p.z)),v*1.03));});mesh.computeBoundingSphere();forest.add(mesh);}
 renderedNature=nextRendered;need=true;}
 function loadPreparedAsset(key){if(pendingAssets.has(key))return pendingAssets.get(key);const url=new URL(`../../assets/les-v2/${key}.glb`,import.meta.url).href;const promise=gltfLoader.loadAsync(url).then(gltf=>{const parts=[],geometries=new Set();gltf.scene.updateMatrixWorld(true);gltf.scene.traverse(node=>{if(node.isMesh){geometries.add(node.geometry);parts.push({geometry:node.geometry,materialRole:node.name,assetMatrix:node.matrixWorld.clone()});}});if(!parts.length||parts.some(p=>!MATERIAL_ROLES[p.materialRole])||disposed){geometries.forEach(g=>g.dispose());if(disposed)return null;throw Error(`Invalid prepared asset ${key}`);}const asset={parts};loadedAssets.set(key,asset);return asset;}).catch(error=>{if(!disposed)failedAssets.add(key);throw error;}).finally(()=>pendingAssets.delete(key));pendingAssets.set(key,promise);return promise;}
 function setWorld(list){if(disposed)return;const worldChanged=list!==descriptors;if(worldChanged)lodById.clear();drawWorld(list);
 // Shadow shapes are independent of visual LOD and prepared mesh loading.
 if(worldChanged){
   if(unshadedGroundColors)backdrop.shadeGround(ground.geometry,unshadedGroundColors,list);
   if(!compactRender)rebuildShadowOccluders();
 }lodCheckPosition.copy(camera.position);lastLodCheck=performance.now();const generation=++assetGeneration;// GLBs are exports of the same procedural parts already in the first frame.
  const keys=compactRender?[]:[...new Set(list.filter(d=>(R1_FAMILY_IDS.includes(d.familyId)||REFERENCE_NATURE_IDS.includes(d.familyId))&&lodFor(d)<=1&&rendersNature(d)).map(d=>`${d.familyId}-v${variantFor(d)}-l${lodFor(d)}`))].filter(key=>!loadedAssets.has(key)&&!failedAssets.has(key));
  if(!keys.length){assetStatus.state=failedAssets.size?'partial-error':'ready';assetStatus.pending=0;assetStatus.failed=[...failedAssets];onAssetStatus({...assetStatus});return;}
  assetStatus.state='loading';assetStatus.pending=keys.length;onAssetStatus({...assetStatus});
  Promise.allSettled(keys.map(loadPreparedAsset)).then(()=>{if(disposed)return;assetStatus.loaded=loadedAssets.size;assetStatus.failed=[...failedAssets];if(generation!==assetGeneration)return;assetStatus.pending=0;assetStatus.state=failedAssets.size?'partial-error':'ready';drawWorld(list);onAssetStatus({...assetStatus});});
 }
 function addProjectOverlays(project){
  for(const zone of project.zones||[]){const ring=zone.polygon||[];if(ring.length<3)continue;const shape=new THREE.Shape();ring.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();const fillGeometry=new THREE.ShapeGeometry(shape);const fillPositions=fillGeometry.attributes.position;for(let i=0;i<fillPositions.count;i++)fillPositions.setZ(i,groundY(fillPositions.getX(i),-fillPositions.getY(i))+.025);fillGeometry.computeVertexNormals();const fill=new THREE.Mesh(fillGeometry,new THREE.MeshBasicMaterial({color:'#57a4aa',transparent:true,opacity:.13,depthWrite:false,side:THREE.DoubleSide}));fill.rotation.x=-Math.PI/2;fill.userData.id=zone.id;editorOverlays.add(fill);const pts=ring.map(([x,z])=>new THREE.Vector3(x,groundY(x,z)+.04,z));const edge=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:'#73c2c7',transparent:true,opacity:.75}));edge.userData.id=zone.id;editorOverlays.add(edge);selectable.set(zone.id,pts.map(p=>({x:p.x,y:p.y,z:p.z})));}
  for(const path of project.paths||[]){let verts=[],indices=[],selectionPoints=[];const pushGroundVertex=(x,z)=>verts.push(x,groundY(x,z)+.031,z);const cells=legacyPathRectangles(path);if(cells.length){for(const rect of cells){const i=verts.length/3;pushGroundVertex(rect.minX,rect.minZ);pushGroundVertex(rect.maxX,rect.minZ);pushGroundVertex(rect.maxX,rect.maxZ);pushGroundVertex(rect.minX,rect.maxZ);indices.push(i,i+1,i+2,i,i+2,i+3);const x=(rect.minX+rect.maxX)/2,z=(rect.minZ+rect.maxZ)/2;selectionPoints.push({x,y:groundY(x,z)+.04,z});}}
   else{const points=path.points||[],width=Math.max(.2,path.width||1.5);if(points.length<2)continue;for(let i=0;i<points.length;i++){const [x,z]=points[i],prev=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)];const dx=next[0]-prev[0],dz=next[1]-prev[1],len=Math.hypot(dx,dz)||1;pushGroundVertex(x-dz/len*width/2,z+dx/len*width/2);pushGroundVertex(x+dz/len*width/2,z-dx/len*width/2);if(i){const a=(i-1)*2,b=i*2;indices.push(a,a+1,b,b,a+1,b+1);}}selectionPoints=points.map(([x,z])=>({x,y:groundY(x,z)+.04,z}));}
   const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setIndex(indices);geo.computeVertexNormals();const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:'#7c786a',roughness:1,transparent:true,opacity:.75,side:THREE.DoubleSide}));mesh.userData.id=path.id;objects.add(mesh);selectable.set(path.id,selectionPoints);}
  for(const obj of project.objects||[]){if(obj.type!=='power'||!obj.position)continue;const p=obj.position;const marker=new THREE.Mesh(new THREE.CylinderGeometry(.25,.34,.45,8),material('#7ea8ad',.55));marker.position.set(p.x,p.y+.22,p.z);marker.userData.id=obj.id;editorOverlays.add(marker);}
  function illustrated(entry,kind){const source=entry.position??entry.displayPosition;if(!source)return;const p={x:source.x,y:source.y??0,z:source.z};if(!Number.isFinite(p.x)||!Number.isFinite(p.z))return;const ring=new THREE.Mesh(new THREE.TorusGeometry(.38,.022,5,20),new THREE.MeshBasicMaterial({color:kind==='Знак'?'#b6a5cf':'#9fbcc8',transparent:true,opacity:.78}));ring.rotation.x=-Math.PI/2;ring.position.set(p.x,p.y+.05,p.z);ring.userData.id=entry.id;editorOverlays.add(ring);selectable.set(entry.id,[p]);const text=`${kind} · схема`;let texture=labelTextures.get(text);if(!texture){const c=document.createElement('canvas');c.width=256;c.height=48;const ctx=c.getContext('2d');ctx.fillStyle='rgba(12,38,48,.78)';ctx.fillRect(0,0,256,48);ctx.font='22px system-ui';ctx.fillStyle='#d8e6e8';ctx.fillText(text,14,32);texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;labelTextures.set(text,texture);}const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false}));sprite.position.set(p.x,p.y+.62,p.z);sprite.scale.set(1.9,.36,1);sprite.userData.id=entry.id;editorOverlays.add(sprite);}
  function signGeometry(shape,size){const h=size/2,a=size*.15;if(shape==='circle')return new THREE.CircleGeometry(h,32);const s=new THREE.Shape();if(shape==='triangle'){s.moveTo(0,h);s.lineTo(-h,-h);s.lineTo(h,-h);}else{s.moveTo(-a,-h);s.lineTo(a,-h);s.lineTo(a,-a);s.lineTo(h,-a);s.lineTo(h,a);s.lineTo(a,a);s.lineTo(a,h);s.lineTo(-a,h);s.lineTo(-a,a);s.lineTo(-h,a);s.lineTo(-h,-a);s.lineTo(-a,-a);}s.closePath();return new THREE.ShapeGeometry(s);}
  (project.signs||[]).forEach((sign,i)=>{const p=sign.position;if(!p||![p.x,p.y,p.z].every(Number.isFinite)){illustrated(sign,'Знак');return;}const presentation=sign.presentationMode===true,requestedSize=presentation?sign.displaySizeMetres:sign.productSizeMetres,size=Number.isFinite(requestedSize)&&requestedSize>0?requestedSize:(presentation?0.4:0.25);const mesh=new THREE.Mesh(signGeometry(sign.shape,Math.max(.05,size)),new THREE.MeshBasicMaterial({color:sign.color||'#ffffff',side:THREE.DoubleSide,transparent:true,opacity:.96}));mesh.position.set(p.x,p.y,p.z);if(!presentation)mesh.rotation.y=Number.isFinite(sign.rotationY)?sign.rotationY:0;mesh.userData.id=sign.id;objects.add(mesh);signMarkers.push({mesh,index:physicalSlotCount+i,baseColor:new THREE.Color(sign.color||'#ffffff'),presentation});selectable.set(sign.id,[p]);});
  for(const source of project.powerSources||[])illustrated(source,'Питание');
 }
 function setProject(project){backdrop?.reset(project);lastProject=project;disposeGroup(objects);disposeGroup(editorOverlays);rods=[];signMarkers=[];belowGround=[];selectable=new Map();let ordinal=0;const placed=[];for(const obj of project.objects||[]){const positions=[];for(const strip of obj.strips||[]){const base=ordinal;ordinal+=100;for(const pixel of strip.pixels||[]){const index=base+pixel.address-1;if(pixel.position&&index>=base&&index<base+100){placed.push({obj,pixel,index});positions.push(pixel.position);if(pixel.position.y<groundY(pixel.position.x,pixel.position.z)-.02)belowGround.push({objectId:obj.id,stripId:strip.id,address:pixel.address,position:{...pixel.position}});}}}if(!positions.length&&obj.position)positions.push(obj.position);selectable.set(obj.id,positions);}physicalSlotCount=ordinal;slotCount=ordinal+(project.signs?.length||0);
 // Give a subpixel fibre a finite sampling footprint. Scale emitted energy
 // by its coverage so black TD pixels stay black and distant fibres stay dim.
 const clusters=new Map();
 for(const entry of placed){
   const key=entry.obj.clearingId??'local';
   if(!clusters.has(key))clusters.set(key,[]);
   clusters.get(key).push(entry);
 }
 lightGroups=[];
 for(const batch of clusters.values()){
 const rodGeometry = createOpticalRodGeometry({variant:1,lod:project.musicWorld?1:0});
 const rodMaterial = new THREE.MeshBasicMaterial({color:0xffffff});
 configureFibreBlending(rodMaterial, mode==='demo');
 rodMaterial.onBeforeCompile = shader => {
   shader.uniforms.bufferHeight = rodBufferHeight;
   shader.uniforms.rodRadius = {value: rodGeometry.userData.radiusMetres};
   shader.vertexShader = 'attribute vec3 rodRadial; uniform float bufferHeight, rodRadius; varying float rodCoverage, rodEmission;\n' + shader.vertexShader;
   shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
     #include <begin_vertex>
     vec4 clip = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
     float pixelSize = 2. * max(.001, clip.w) / (projectionMatrix[1][1] * bufferHeight);
     // Give emitting fibres subpixel coverage. Dark addresses are still in
     // the document and registry, but the fragment shader hides them.
     float emission = max(instanceColor.r, max(instanceColor.g, instanceColor.b));
     rodEmission = emission;
     float lightCoverage = smoothstep(0., .025, emission);
     float sampleRadius = mix(rodRadius, max(rodRadius, .85 * pixelSize), lightCoverage);
     transformed += rodRadial * (sampleRadius - rodRadius);
     rodCoverage = rodRadius / sampleRadius;
   `);
   shader.fragmentShader = 'varying float rodCoverage, rodEmission;\n' + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n if (rodEmission < .001) discard;\n diffuseColor.rgb *= rodCoverage;');
 };
 const placed=batch;
 const fibreTransform = configureFibres?.({project, geometry:rodGeometry, material:rodMaterial, placed, bufferHeight:rodBufferHeight});
 const mesh = new THREE.InstancedMesh(rodGeometry,rodMaterial,placed.length);mesh.userData.ids=[];
 const firstRod=rods.length;
 placed.forEach(({obj,pixel,index},slot)=>{const p=pixel.position;dummy.position.set(p.x,p.y,p.z);dummy.scale.set(1,1,1);const yaw = project.reference?.id === 'WR-01' ? .22*Math.sin(p.z*.4)+.32*Math.sin(index*2.399) : (Math.sin(index*1.73)>0?0:Math.PI)+Math.sin(index*2.399)*.65;dummy.rotation.set(0,yaw,0);fibreTransform?.(dummy,slot);dummy.updateMatrix();mesh.setMatrixAt(slot,dummy.matrix);mesh.setColorAt(slot,new THREE.Color());mesh.userData.ids.push(obj.id);rods.push({mesh,slot,lastRGB:-1,linearColor:new THREE.Color(),position:new THREE.Vector3(p.x,p.y,p.z),index,enabled:pixel.status==='used',objectId:obj.id});});mesh.computeBoundingSphere();objects.add(mesh);
 const groups=buildLightGroups(batch.map(entry=>entry.pixel.position),{cellSize:3,maxGroups:lights.length});
 for(const g of groups){g.indices=g.indices.map(i=>firstRod+i);lightGroups.push(g);}
 }
 addProjectOverlays(project);rebuildShadowOccluders();select(selection);
 lights.forEach(l=>{l.intensity=0;l.shadow.needsUpdate=true;});frameDirty=true;need=true;}
 function setFrame(rgb){if(rgb===null){if(frame!==null){frame=null;frameDirty=true;need=true;}return;}if(!(rgb instanceof Uint8Array)||rgb.length!==slotCount*3)throw new Error('Expected full RGB8 Uint8Array');if(frame?.length===rgb.length&&frame.every((v,i)=>v===rgb[i]))return;frame=rgb.slice();frameDirty=true;need=true;}
 const emitter=new THREE.Color();
 const linearByte=Float64Array.from({length:256},(_,i)=>new THREE.Color().setRGB(i/255,0,0,THREE.SRGBColorSpace).r);
 function updateLights(){
  const sceneRecipe = referenceScenes[lastProject?.reference?.id];
  const recipe = sceneRecipe?.version === lastProject?.reference?.version ? sceneRecipe : null;
  const gain = (recipe?.fibreGain ?? 1.3)*(mode==='demo'?1.6:1);
  const spillGain = (recipe?.spillGain ?? 1)*spillScale;
  for(const rod of rods){
    const i=rod.index*3;
    const r=rod.enabled?(frame?.[i]??255):0,g=rod.enabled?(frame?.[i+1]??170):0,b=rod.enabled?(frame?.[i+2]??85):0;
    const packed=(r<<16)|(g<<8)|b;
    if(rod.lastRGB===packed)continue;
    rod.lastRGB=packed;
    const c=rod.linearColor;c.r=linearByte[r];c.g=linearByte[g];c.b=linearByte[b];
    const peak=Math.max(c.r,c.g,c.b);
    emitter.setRGB(Math.max(0,peak+(c.r-peak)*1.25),Math.max(0,peak+(c.g-peak)*1.25),Math.max(0,peak+(c.b-peak)*1.25)).multiplyScalar(gain);
    rod.mesh.setColorAt(rod.slot,emitter);rod.mesh.instanceColor.needsUpdate=true;
  }
  for(const marker of signMarkers){const i=marker.index*3;if(frame)marker.mesh.material.color.setRGB(frame[i]/255,frame[i+1]/255,frame[i+2]/255,THREE.SRGBColorSpace);else marker.mesh.material.color.copy(marker.baseColor);}
 if(lastProject?.musicWorld)lightGroups.sort((a,b)=>camera.position.distanceToSquared(a.center)-camera.position.distanceToSquared(b.center));
 lights.forEach((l,i)=>{const group=lightGroups[i];if(!group){l.intensity=0;return;}let r=0,g=0,b=0;for(const index of group.indices){const color=rods[index].linearColor;r+=color.r;g+=color.g;b+=color.b;}const max=Math.max(r,g,b);if(max<.001){l.intensity=0;return;}if(l.userData.group!==group){l.shadow.needsUpdate=true;l.userData.group=group;}l.position.set(group.center.x,group.center.y+.9,group.center.z);l.distance=spillReach*Math.min(6.6,Math.max(4.2,group.radius*1.5+2));l.color.setRGB(Math.max(0,max+(r-max)*1.25)/max,Math.max(0,max+(g-max)*1.25)/max,Math.max(0,max+(b-max)*1.25)/max);l.intensity=spillGain*Math.min(6.4,max*.22);});frameDirty=false;}
 function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);rodBufferHeight.value=canvas.height;composer.setSize(w,h);fxaa.uniforms.resolution.value.set(1/(w*renderer.getPixelRatio()),1/(h*renderer.getPixelRatio()));camera.aspect=w/h;camera.updateProjectionMatrix();plan.left=-25*w/h;plan.right=25*w/h;plan.top=25;plan.bottom=-25;plan.updateProjectionMatrix();need=true;}
 function setRenderPixelRatio(ratio){
  if(renderer.getPixelRatio()===ratio)return;
  renderer.setPixelRatio(ratio);
  composer.setPixelRatio(ratio);
  rodBufferHeight.value=canvas.height;
  fxaa.uniforms.resolution.value.set(1/canvas.width,1/canvas.height);
  need=true;
 }
 const ro=new ResizeObserver(resize);ro.observe(canvas);controls.addEventListener('change',()=>need=true);planControls.addEventListener('change',()=>need=true);
 function setRay(clientX, clientY) {
  const box = canvas.getBoundingClientRect();
  const x = (clientX - box.left) / box.width * 2 - 1;
  const y = 1 - (clientY - box.top) / box.height * 2;
  const point = usesLens() ? lensSourcePoint(x, y, gazeBias(),immersiveLens) : {x, y};
  mouse.set(point.x, point.y);
  active.updateMatrixWorld();
  ray.setFromCamera(mouse, active);
 }
 function projectPoint(p) {
  if (!p || ![p.x,p.y,p.z].every(Number.isFinite)) return null;
  active.updateMatrixWorld();
  const q = new THREE.Vector3(p.x,p.y,p.z).project(active);
  if (q.z < -1 || q.z > 1) return null;
  const point = usesLens() ? lensDisplayPoint(q.x, q.y, gazeBias(),immersiveLens) : q;
  return {x:(point.x + 1) * canvas.clientWidth / 2, y:(1 - point.y) * canvas.clientHeight / 2};
 }
 function groundPoint(clientX,clientY){setRay(clientX,clientY);const hit=ray.intersectObject(ground)[0];return hit?{x:hit.point.x,y:hit.point.y,z:hit.point.z}:null;}
 let down;canvas.addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]);canvas.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4||mode==='walk'||mode==='demo')return;setRay(e.clientX,e.clientY);const hit=ray.intersectObjects([...objects.children,...editorOverlays.children,...forest.children])[0];if(hit){const id=hit.object.userData.ids?.[hit.instanceId]??hit.object.userData.id;if(hit.object.userData.nature)onPickNature(id,natureById.get(id));else onPick(id);}else{const p=groundPoint(e.clientX,e.clientY);if(p)onGround(p);}});
 // During a fade an emitting subpixel fibre adds radiance to the surface
 // behind it. An opaque near-black footprint would draw a dark stripe.
 function configureFibreBlending(material, additive){
  material.transparent=additive;
  material.depthWrite=!additive;
  material.blending=additive?THREE.AdditiveBlending:THREE.NormalBlending;
 }
 function setMode(next){const rebuildNature=(next==='plan')!==(mode==='plan');if ((next==='demo')!==(mode==='demo') && rods.length) {for(const rod of rods){rod.lastRGB=-1;if(rod.slot===0)configureFibreBlending(rod.mesh.material,next==='demo');}frameDirty=true;}
 mode=next;active=next==='plan'?plan:camera;renderPass.camera=active;controls.enabled=next==='edit';planControls.enabled=next==='plan';selectionOverlay.visible=editorOverlays.visible=next==='edit'||next==='plan';if(next==='walk'){camera.position.set(0,1.65,14);controls.target.set(0,1.65,-10);camera.lookAt(controls.target);}if(rebuildNature&&descriptors.length)drawWorld(descriptors);need=true;}
 function setGameTargets(targets){const signature=JSON.stringify(targets?.map(({id,position,treePosition,state})=>[id,position,treePosition,state])??null);if(signature===gameSignature)return;if(targets!=null){if(!Array.isArray(targets)||targets.length>3)throw new Error('Expected up to three game targets');for(const target of targets){const p=target?.position,t=target?.treePosition;if(!p||![p.x,p.y,p.z,t?.x,t?.y,t?.z].every(Number.isFinite)||!['seeking','ready','feedback','complete'].includes(target.state))throw new Error('Invalid game target');}}lastGameTargets=targets;gameSignature=signature;disposeGroup(gameOverlays);gameLight.intensity=0;if(targets!=null){for(const target of targets){const p=target.position,t=target.treePosition;const color=target.state==='feedback'?'#ffdb9a':target.state==='ready'?'#bce9d1':target.state==='complete'?'#6b8f8a':'#83b5b6';const ring=new THREE.Mesh(geometry.gameRing,new THREE.MeshBasicMaterial({color,transparent:true,opacity:target.state==='complete'?.32:.78,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.set(p.x,groundY(p.x,p.z)+.05,p.z);ring.userData.id=target.id;gameOverlays.add(ring);if(target.state==='feedback'){gameLight.position.set(t.x,t.y+1.8,t.z);gameLight.intensity=2.4;}}}need=true;}
 const previousDemoRotation=new THREE.Quaternion();
 function setDemoPose({position,target,fov,focus=0,frameShift=0,motionStep,smoothing=0,roll=0}){
  if(focusLens)fxaa.uniforms.focusAmount.value=focus;
  previousDemoRotation.copy(camera.quaternion);
  camera.position.copy(position);
  controls.target.copy(target);
  camera.lookAt(controls.target);
  if(roll)camera.rotateZ(roll);
  if(immersiveLens)fov+=6;
  if(Number.isFinite(motionStep)){
   const angle=previousDemoRotation.angleTo(camera.quaternion);
   const blend=Math.min(-Math.expm1(-motionStep/(.16+.65*smoothing)),motionStep*(1.15-.52*smoothing)/Math.max(angle,.00001));
   camera.quaternion.copy(previousDemoRotation.slerp(camera.quaternion,blend));
   fov=camera.fov+(fov-camera.fov)*(-Math.expm1(-motionStep/.55));
  }
  const shift=2*frameShift*camera.getFilmWidth()*camera.aspect*Math.tan(fov*Math.PI/360);
  if(camera.fov!==fov || camera.filmOffset!==shift){camera.fov=fov;camera.filmOffset=shift;camera.updateProjectionMatrix();}
  need=true;
 }
 function getCameraView(viewMode=mode){
  const {x,y,z}=viewMode==='plan'?plan.position:camera.position;
  const {target}=viewMode==='plan'?planControls:controls;
  return{position:{x,y,z},target:{x:target.x,y:target.y,z:target.z},mode:viewMode,
   ...(viewMode==='plan'?{zoom:plan.zoom}:camera.fov!==defaultFov?{fov:camera.fov}:{})};
 }
 function setCameraView(view){
  const position=view?.position,target=view?.target;
  if(!['edit','plan'].includes(view?.mode)||![position?.x,position?.y,position?.z,target?.x,target?.y,target?.z].every(Number.isFinite))throw new Error('Invalid camera view');
  if(new THREE.Vector3(position.x,position.y,position.z).distanceToSquared(new THREE.Vector3(target.x,target.y,target.z))<.0001)throw new Error('Camera cannot coincide with target');
  if(view.mode==='plan'&&(Math.abs(position.x-target.x)>1e-6||Math.abs(position.z-target.z)>1e-6||position.y<=target.y))throw new Error('Plan camera must face straight down');
  if(view.zoom!==undefined&&(!Number.isFinite(view.zoom)||view.zoom<=0))throw new Error('Invalid camera zoom');
  if(view.fov!==undefined&&(!Number.isFinite(view.fov)||view.fov<35||view.fov>85))throw new Error('Invalid field of view');
  setMode(view.mode);
  active.position.set(position.x,position.y,position.z);
  const control=view.mode==='plan'?planControls:controls;
  control.target.set(target.x,target.y,target.z);
  if(view.mode==='plan'){
   if(view.zoom!==undefined){plan.zoom=view.zoom;plan.updateProjectionMatrix();}
  }else{
   camera.fov=view.fov??defaultFov;
   camera.updateProjectionMatrix();
  }
  control.update();need=true;
 }
 function setPose(p,yaw=0){const nextY=p.y+1.65;if(camera.position.x===p.x&&camera.position.y===nextY&&camera.position.z===p.z&&camera.rotation.y===yaw)return;camera.position.set(p.x,nextY,p.z);camera.rotation.set(0,yaw,0);need=true;}
 function select(id){selection=id;disposeGroup(selectionOverlay);const positions=selectable.get(id)||[];if(positions.length){const pts=positions.length===1?Array.from({length:24},(_,i)=>{const a=i/24*Math.PI*2;return new THREE.Vector3(positions[0].x+Math.cos(a)*.65,positions[0].y+.08,positions[0].z+Math.sin(a)*.65);}):positions.map(p=>new THREE.Vector3(p.x,p.y+.11,p.z));const outline=new THREE.Line(positions.length===1?new THREE.BufferGeometry().setFromPoints([...pts,pts[0]]):new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:'#8ed9e8',transparent:true,opacity:.9,depthTest:false}));selectionOverlay.add(outline);}need=true;}
 function compileShaders(){
  if(!renderer.extensions.has('KHR_parallel_shader_compile'))return;
  // The scene pass draws into a linear target before tone mapping.
  const target=renderer.getRenderTarget();
  renderer.setRenderTarget(composer.readBuffer);
  try{return renderer.compileAsync(scene,active);}
  finally{renderer.setRenderTarget(target);}
 }
 function render(){if(backdrop?.tick(performance.now(),active.position))need=true;if(active===camera&&descriptors.length&&performance.now()-lastLodCheck>500&&camera.position.distanceToSquared(lodCheckPosition)>16){lastLodCheck=performance.now();lodCheckPosition.copy(camera.position);const changed=descriptors.some(d=>{const previous=lodById.get(d.id);return lodFor(d)!==previous||rendersNature(d)!==renderedNature.has(d.id);});if(changed)setWorld(descriptors);}
  if (need) {
   if (frameDirty) updateLights();
   beforeSceneRender?.();
   for (const marker of signMarkers) if (marker.presentation) marker.mesh.quaternion.copy(active.quaternion);
   const lensActive = usesLens();
   fxaa.uniforms.lensStrength.value = lensActive ? 1 : 0;
   const side=lensActive?gazeBias():0;
   fxaa.uniforms.centeredLens.value=side===null;
   fxaa.uniforms.lensSide.value=side??0;
   composer.render();
   need = false;
  }
  return renderer.info;
 }
 function gradeWorld(angle,strength){
   fxaa.uniforms.worldGrade.value.set(angle,strength);
   scene.fog.density=baseFog*(1-.20*strength);
   need=true;
 }
 function fibrePickScene(){
  return {forest,ground,rods,camera:active,lens:usesLens(),bias:gazeBias(),immersive:immersiveLens,
    cover:scene.children.filter(mesh=>mesh.isMesh && mesh!==ground && mesh.material.depthWrite && mesh.visible)};
 }
 return {fibrePickScene,gradeWorld,setWorld,setProject,setTerrain,setGameTargets,setFrame,setMode,setPose,setDemoPose,setSnowOnSurfaces,getCameraView,setCameraView,select,compileShaders,render,resize,setRenderPixelRatio,projectPoint,groundPoint,camera,renderer,get terrainDiagnostics(){return{seed:terrainSeed,terrain:terrainKind,belowGroundCount:belowGround.length,belowGround:[...belowGround]};},get shadowDiagnostics(){return{lights:lights.length,shadowCastingLights:lights.filter(l=>l.castShadow).length,shadowMapSize:128,proxyCount:shadowOccluders.children.reduce((n,o)=>n+(o.isInstancedMesh?o.count:1),0),active:lights.filter(l=>l.intensity>0).map(l=>({intensity:l.intensity,position:l.position.toArray(),distance:l.distance}))};},get assetStatus(){return{...assetStatus};},setBloom:enabled=>{bloom.enabled=enabled;need=true;},dispose(){onDispose?.();backdrop?.dispose();disposed=true;assetGeneration++;ro.disconnect();reducedMotion.removeEventListener('change',requestRender);controls.dispose();planControls.dispose();disposeGroup(forest);disposeGroup(shadowOccluders);disposeGroup(objects);disposeGroup(editorOverlays);disposeGroup(selectionOverlay);disposeGroup(gameOverlays);skyTexture.dispose();smoothGroundGeometry.dispose();facetedGroundGeometry?.dispose();ground.material.dispose();Object.values(geometry).forEach(g=>g.dispose());[trunkMat,leafMat,stoneMat,grassMat,shadowMaterial].forEach(m=>m.dispose());assetMaterials.forEach(m=>m.dispose());for(const [base,snow] of snowMaterials)if(snow!==base)snow.dispose();labelTextures.forEach(t=>t.dispose());surfaceMaps.forEach(t=>t.dispose());for(const asset of loadedAssets.values())for(const part of asset.parts)part.geometry.dispose();loadedAssets.clear();for(const geo of crownGeometries.values())geo.dispose();crownGeometries.clear();disposeAssetCache();bloom.dispose();fxaa.dispose();composer.dispose();renderer.dispose();}};
}
