import {spaceStaticCue} from './reference-layout.js';
import {referenceScenes, terrainKey} from './reference-scenes.js';
import {createProject,createLightObject,validateProject} from './domain.js';
import {terrainHeight,proxyForFamily} from './world.js';
export const WR01_CAMERA = referenceScenes['WR-01'].camera;

export function createWorldReference(id='WR-01') {
  if (!Object.hasOwn(referenceScenes,id)) throw Error('Reference fixture not implemented: '+id);
  return projectFromConfiguration(id, referenceScenes[id]);
}

export function referenceChoices() {
  return Object.entries(referenceScenes).map(([id, scene]) => [id, scene.choiceName ?? scene.name]);
}

function projectFromConfiguration(id, scene) {
  const prefix = id.toLowerCase().replace('-', '');
  const terrain = terrainKey(id), seed = scene.seed ?? prefix + '-v1';
  const ground = (x,z) => terrainHeight(x,z,seed,terrain);
  const clearings = scene.clearings.map((opening,i) => ({
    id:opening.id ?? prefix+'-opening-'+i, blocksNature:true, polygon:opening.polygon ?? opening,
  }));
  const project = createProject({name:id+' · '+scene.name,seed,world:{
    terrain,biome:scene.biome||'reference-clearing',density:scene.density,clearings,overrides:{},
    ...(scene.forestProfile ? {forestProfile:scene.forestProfile} : {}),
  }});
  for (const [name,familyId,x,z,scale,rotation,variant] of scene.anchors) {
    const key = prefix+'-'+name;
    const descriptor = {id:key,familyId,x,y:ground(x,z),z,scale,rotation,proxy:proxyForFamily(familyId)};
    if (variant !== undefined) descriptor.variant = variant;
    project.world.overrides[key] = {pinned:true,descriptor};
  }
  const regions = scene.regions.flatMap(region => Array.from({length: Math.ceil(region.strips.length / 15)}, (_,part) => ({
    ...region, id: region.id && (part ? region.id+'-'+(part+1) : region.id),
    name: region.strips.length > 15 ? region.name + " · " + (part + 1) : region.name, strips: region.strips.slice(part*15,part*15+15)
  })));
  project.objects = regions.map(({id: regionId,name,color,strips,initiallyDark,staticSpacing}, i) => {
    const object = createLightObject('shape',{id:regionId ?? prefix+'-region-'+i,name,stripCount:strips.length,connectionLengthMetres:.35});
    object.color = color;
    object.strips.forEach((strip,j) => {
      if (strips[j].length !== 100) throw Error('Invalid strip in '+id);
      strip.pixels.forEach((pixel,k) => {
        const [x,z] = strips[j][k];
        if (initiallyDark?.(x,z,pixel.address)) pixel.color = '#000000';
        Object.assign(pixel,{status:'used',positionSource:'authored',position:{x,y:ground(x,z),z}});
      });
    });
    if (staticSpacing) spaceStaticCue(object.strips, staticSpacing);
    return object;
  });
  project.views = [{id:prefix+'-camera',name:id,camera:structuredClone(scene.camera)}];
  project.reference = {id,status:'visual-match-pending',version:scene.version ?? 1};
  const check = validateProject(project);
  if (!check.valid || check.physical.exceeded) throw Error('Invalid physical layout in '+id);
  return project;
}
