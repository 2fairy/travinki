import {wr01Scene} from './world-reference-wr01.js';
import {referenceScenesA} from './world-reference-a.js';
import {referenceScenesB} from './world-reference-b.js';

export const referenceScenes = {'WR-01':wr01Scene, ...referenceScenesA, ...referenceScenesB};
export const terrainKey = id => referenceScenes[id]?.terrain ?? id.toLowerCase().replace('-', '');
export const referenceHeights = {...Object.fromEntries(
  Object.entries(referenceScenes).flatMap(([id, scene]) => [
    [terrainKey(id), scene.height], ...Object.entries(scene.previousTerrains ?? {}),
  ])
)};
export const referenceSurfaceLooks = Object.fromEntries(Object.entries(referenceScenes)
  .filter(([, scene])=>scene.surfaceLook)
  .map(([id, scene])=>[terrainKey(id),scene.surfaceLook]));

export function savedTerrainKey(id, terrain) {
  if (id === 'WR-01' && terrain === 'wr01') return terrain;
  return Object.hasOwn(referenceScenes[id]?.previousTerrains ?? {}, terrain) ? terrain : terrainKey(id);
}
