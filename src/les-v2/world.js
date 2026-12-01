import {treeVariantForDescriptor, treeProxyForVariant} from './tree-variants.js';
import {referenceHeights} from './reference-scenes.js';
import {canopyCoverage, canopyDepthScale, referenceForestProfile} from './reference-forest.js';
import {REFERENCE_NATURE_SOLIDS} from './reference-nature-assets.js';
import {wr01Height,sampleTerrainTriangles} from './reference-terrain.js';
/** Deterministic R1 logical forest. Coordinates and radii are metres; bounds are half-open. */

const encoder = new TextEncoder();
const TAU = Math.PI * 2;
const clamp = value => Math.max(0, Math.min(1, value));
const mm = value => Math.round(value * 1000);

// MurmurHash3 x86 32, seed 0. JSON arrays and UTF-8 define the stable key encoding.
export function hash32(parts) {
  const data = encoder.encode(JSON.stringify(parts));
  let hash = 0;
  let offset = 0;
  while (offset + 4 <= data.length) {
    let k = (data[offset] | data[offset + 1] << 8 | data[offset + 2] << 16 | data[offset + 3] << 24) >>> 0;
    k = Math.imul(k, 0xcc9e2d51); k = k << 15 | k >>> 17; k = Math.imul(k, 0x1b873593);
    hash ^= k; hash = hash << 13 | hash >>> 19; hash = (Math.imul(hash, 5) + 0xe6546b64) >>> 0;
    offset += 4;
  }
  let k = 0;
  switch (data.length - offset) {
    case 3: k ^= data[offset + 2] << 16;
    case 2: k ^= data[offset + 1] << 8;
    case 1: k ^= data[offset]; k = Math.imul(k, 0xcc9e2d51); k = k << 15 | k >>> 17; k = Math.imul(k, 0x1b873593); hash ^= k;
  }
  hash ^= data.length; hash ^= hash >>> 16; hash = Math.imul(hash, 0x85ebca6b); hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35); hash ^= hash >>> 16;
  return hash >>> 0;
}

const unit = (key, channel) => hash32([...key, channel]) / 0x100000000;
const field = (x, z, seed, tag) => {
  const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j;
  const smooth = t => t * t * (3 - 2 * t);
  const v = (di, dj) => unit(['les-v2-field-1', String(seed), tag, i + di, j + dj], 'value');
  const s = smooth(a), t = smooth(b);
  return (v(0, 0) * (1 - s) + v(1, 0) * s) * (1 - t) + (v(0, 1) * (1 - s) + v(1, 1) * s) * t;
};

/** R1 is flat. `fixture` is a deterministic synthetic slope/lowland test field. */
export function terrainHeight(x, z, seed = 0, terrain = 'flat') {
  if (terrain === 'wr01') return wr01Height(x,z);
  if (Object.hasOwn(referenceHeights,terrain)) return sampleTerrainTriangles(x,z,referenceHeights[terrain]);
  if (terrain === 'reference') {
    const hills=1.1*Math.exp(-((x-7)**2/24+(z+5)**2/110))+.85*Math.exp(-((x+7)**2/28+(z+9)**2/150));
    return Math.round((hills+.085*Math.sin(x*.65+z*.18)*Math.cos(z*.35))*1000)/1000;
  }
  if (terrain !== 'fixture') return 0;
  return Math.round((2 * (field(x / 70, z / 70, seed, 'high') - 0.5) + 0.4 * (field(x / 20, z / 20, seed, 'detail') - 0.5)) * 1000) / 1000;
}

export function terrainSample(x, z, seed = 0, terrain = 'flat') {
  const height = terrainHeight(x, z, seed, terrain), step = 0.25;
  const dx = (terrainHeight(x + step, z, seed, terrain) - terrainHeight(x - step, z, seed, terrain)) / (2 * step);
  const dz = (terrainHeight(x, z + step, seed, terrain) - terrainHeight(x, z - step, seed, terrain)) / (2 * step);
  const norm = Math.hypot(dx, 1, dz);
  return { height, normal: { x: -dx / norm, y: 1 / norm, z: -dz / norm }, slope: Math.hypot(dx, dz) };
}

// The sixteen pilot families. Values describe logical placement proxies, not asset geometry.
const families = {
  T01: [0.48, 12, 2.6], T02: [0.58, 11, 1.7], T03: [0.4, 10, 0.9],
  R01: [0.95, 1.8, 0.22], R02: [0.72, 1.5, 0.22],
  W01: [0.38, 0.7, 0.25], W02: [0.42, 0.5, 0.2], W03: [0.18, 0.35, 0.3], W04: [0.22, 0.2, 0.2],
  S01: [0.68, 1.1, 0.7], S04: [0.45, 0.7, 0.5],
  G01: [0.2, 0.17, 1.6], G04: [0.34, 0.55, 0.6], G05: [0.28, 0.15, 0.8],
  M01: [0.1, 0.16, 0.25], D01: [0.17, 0.04, 0.6],
};
export const R1_FAMILIES = Object.freeze(Object.keys(families));
Object.assign(families, {
  T04: [0.6, 10, 0.16], T05: [0.5, 8, 0.18], T06: [0.3, 10, 0.32],
  T07: [0.48, 8.7, 0.24], T08: [0.34, 6.3, 0.28], T09: [0.4, 9, 0.09], T10: [0.45, 5.3, 0.1],
  W05: [0.3, 0.12, 0.24], W06: [1.2, 0.6, 0.14],
  S02: [0.8, 1.9, 0.5], S03: [0.6, 1.1, 0.38], S05: [0.65, 1.1, 0.26],
  G02: [0.25, 0.56, 0.7], G03: [0.26, 0.5, 0.55], G06: [0.2, 0.38, 0.25],
  G07: [0.22, 0.9, 0.42], G08: [0.32, 0.9, 0.35],
  M02: [0.2, 0.35, 0.28], M03: [0.2, 0.25, 0.16],
  R03: [1.2, 0.65, 0.2], R04: [0.28, 0.18, 0.36], R05: [0.2, 0.12, 0.34],
  D02: [0.13, 0.13, 0.4], D03: [0.13, 0.1, 0.26],
});
export const R2_FAMILIES = Object.freeze(Object.keys(families));
families.G09 = [.19,.43,0];
families.G10 = [.16,.47,0];
families.G11 = [.23,.57,0];
/** Conservative local-space logical solids, independent of render LOD.
 * Dimensions are metres before descriptor scale; W02 has two swept branches.
 */
export const SOLID_PROXY_PROFILES = Object.freeze({
  ...REFERENCE_NATURE_SOLIDS,
  T01: { shape: 'cylinder', radius: 0.5, height: 13.5 },
  T02: { shape: 'cylinder', radius: 0.48, height: 12.5 },
  T03: { shape: 'cylinder', radius: 0.36, height: 13 },
  T04: { shape: 'cylinder', radius: 0.65, height: 13.5 },
  T05: { shape: 'cylinder', radius: 0.55, height: 11 },
  T06: { shape: 'cylinder', radius: 0.34, height: 14 },
  T07: { shape: 'cylinder', radius: 0.52, height: 11.5 },
  T08: { shape: 'cylinder', radius: 0.38, height: 8.5 },
  T09: { shape: 'cylinder', radius: 0.5, height: 11.5 },
  T10: { shape: 'cylinder', radius: 0.58, height: 7 },
  W01: { shape: 'cylinder', radius: 0.65, height: 0.9 },
  W02: { shape: 'compound', radius: 2.35, height: 1.2, parts: [
    { shape: 'capsule', a: [-1.58, 0.32, 0], b: [1.58, 0.26, 0.15], radius: 0.4 },
    { shape: 'capsule', a: [0.45, 0.38, 0.1], b: [1.05, 0.92, 0.7], radius: 0.14 },
  ] },
  W06: { shape: 'compound', radius: 2.2, height: 0.7, parts: [
    { shape: 'capsule', a: [-1.25, 0.2, 0], b: [1.25, 0.3, 0.1], radius: 0.18 },
    { shape: 'capsule', a: [-0.4, 0.2, -0.7], b: [0.6, 0.3, 0.7], radius: 0.18 },
  ] },
  R01: { shape: 'cylinder', radius: 1.45, height: 1.1 },
  R02: { shape: 'box', radius: 1.3, width: 2.1, depth: 1.8, height: 1.35 },
  R03: { shape: 'box', radius: 1.4, width: 2.4, depth: 2.2, height: 0.65 },
});
export function proxyForFamily(familyId) {
  const source = SOLID_PROXY_PROFILES[familyId];
  if (!source) return null;
  return { ...source, ...(source.parts ? { parts: source.parts.map(part => ({ ...part, a: part.a?.slice(), b: part.b?.slice() })) } : {}),
    blocksWalk: true, blocksPlacementFor: ['nature', 'light', 'structure'], blocksCable: true, occludesLight: true };
}
export function descriptorProxy(item) {
  const base = proxyForFamily(item.familyId);
  if (!base) {
    if (item.proxy || !families[item.familyId]) return item.proxy;
    const [radius, height] = families[item.familyId];
    return { shape: 'cylinder', radius, height, blocksWalk: false,
      blocksPlacementFor: [], blocksCable: false, occludesLight: false };
  }
  if (!['T01','T02','T03'].includes(item.familyId)) return item.proxy || base;
  // Saved installations may carry an intentionally overridden blocking shape.
  if (item.proxy && (item.proxy.shape !== base.shape || item.proxy.radius !== base.radius || item.proxy.height !== base.height)) return item.proxy;
  return treeProxyForVariant(item.familyId, treeVariantForDescriptor(item), item.proxy || base);
}
const layers = [
  { id: 'canopy', cell: 4, slots: 3, families: ['T01', 'T02', 'T03', 'R01', 'R02'], density: 0.32, conflict: true },
  { id: 'wood', cell: 5, slots: 2, families: ['W01', 'W02', 'W03', 'W04'], density: 0.38, conflict: true, reach: 2 },
  { id: 'understory', cell: 3, slots: 2, families: ['S01', 'S04'], density: 0.42, conflict: true },
  { id: 'ground', cell: 2, slots: 2, families: ['G01', 'G04', 'G05', 'M01', 'D01'], density: 0.55, conflict: false },
];
const layersR2 = [
  { id: 'canopy', cell: 4, slots: 3, families: ['T01','T02','T03','T04','T05','T06','T07','T08','T09','T10','R01','R02','R03'], density: 0.32, conflict: true, reach: 3 },
  { id: 'wood', cell: 5, slots: 2, families: ['W01','W02','W03','W05','W06'], density: 0.38, conflict: true, reach: 2 },
  { id: 'understory', cell: 3, slots: 2, families: ['S01','S02','S03','S04','S05'], density: 0.42, conflict: true },
  { id: 'ground', cell: 2, slots: 2, families: ['G01','G02','G03','G04','G05','G06','G07','G08','M01','M02','R04','R05','D01','D02','D03'], density: 0.55, conflict: false },
];

export function habitatSample(x, z, seed = 0, { biome = 'pine-clearing', terrain = 'flat' } = {}) {
  const center = terrainHeight(x,z,seed,terrain);
  const neighbors = [[8,0],[-8,0],[0,8],[0,-8]].map(([dx,dz]) => terrainHeight(x+dx,z+dz,seed,terrain));
  const lowland = clamp((neighbors.reduce((a,b)=>a+b,0)/4-center)/1.2);
  const offset = biome === 'wet-lowland' ? 0.23 : biome === 'mixed-edge' ? 0.07 : -0.08;
  const moisture = clamp(0.2 + 0.65*field(x/28,z/36,seed,'habitat-moisture') + 0.28*lowland + offset);
  const openness = clamp(0.2 + 0.65*field(x/32,z/22,seed,'habitat-open') +
    (biome === 'pine-clearing' ? 0.1 : biome === 'wet-lowland' ? -0.08 : 0));
  return { moisture, openness, lowland, slope: terrainSample(x,z,seed,terrain).slope };
}

const habitatTags = {
  T01:'dry',T02:'shade',T03:'open',T04:'edge',T05:'wet',T06:'edge',T07:'wet',T08:'edge',T09:'dry',T10:'dry',
  W01:'shade',W02:'shade',W03:'shade',W04:'shade',W05:'shade',W06:'shade',
  S01:'edge',S02:'edge',S03:'dry',S04:'shade',S05:'open',
  G01:'open',G02:'edge',G03:'wet',G04:'shade',G05:'shade',G06:'open',G07:'wet',G08:'wet',
  M01:'shade',M02:'wet',M03:'shade',R01:'edge',R02:'dry',R03:'wet',R04:'dry',R05:'wet',
  D01:'shade',D02:'dry',D03:'edge',
};

function chooseFamily(layer, key, x, z, seed, catalogPhase, biome, terrain) {
  const patch = field(x / 22, z / 32, seed, 'patch');
  const dominant = clamp((patch - 0.38) / 0.3);
  const habitat = catalogPhase === 'R2' ? habitatSample(x,z,seed,{biome,terrain}) : null;
  const weights = layer.families.map((familyId, index) => {
    const tree = familyId.startsWith('T');
    const base = families[familyId][2];
    const preference = tree ? familyId === 'T01' ? 2.4 - 1.7*dominant
      : familyId === 'T02' ? 0.24 + 1.9*dominant
      : familyId === 'T03' ? 0.32 + 0.2*(1-Math.abs(dominant-0.5)*2)
      : 1 : 1;
    const referenceSpecies = biome === 'reference-birch' && tree
      ? familyId === 'T03' ? 6 : familyId === 'T01' ? .3 : .15 : 1;
    if (!habitat) return base * preference * referenceSpecies;
    const {moisture,openness,slope}=habitat;
    const match = { wet: 0.05 + 2*moisture**3, dry: 0.05 + 2*(1-moisture)**2,
      open: 0.1 + 1.8*openness**2, shade: 0.1 + 1.8*(1-openness)**2,
      edge: 0.35 + 1.3*(1-Math.abs(openness-0.5)*2) }[habitatTags[familyId]] ?? 1;
    const incline = familyId.startsWith('T') || familyId.startsWith('R') && Number(familyId.slice(1)) <= 3
      ? clamp(1 - slope / 0.35) : 1;
    return base * preference * referenceSpecies * match * incline;
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  let choice = unit(key, 'family') * sum;
  for (let n = 0; n < weights.length; n++) if ((choice -= weights[n]) < 0) return layer.families[n];
  return layer.families.at(-1);
}

function candidate(layer, i, j, slot, seed, layoutDomain, terrain, catalogPhase, biome, forestProfile) {
  const key = [layoutDomain, String(seed), layer.id, i, j, slot];
  const x = (mm((i + unit(key, 'jitter-x')) * layer.cell)) / 1000;
  const z = (mm((j + unit(key, 'jitter-z')) * layer.cell)) / 1000;
  const species = chooseFamily(layer, key, x, z, seed, catalogPhase, biome, terrain);
  const model = forestProfile?.models?.[species];
  const familyId = model && unit(key,'model') < model[1] ? model[0] : species;
  const scaleRange = biome.startsWith('reference-') && familyId.startsWith('T')
    ? [0.62, 0.36] : [0.8, 0.4];
  const tree = familyId.startsWith('T');
  const depthScale = forestProfile && tree ? canopyDepthScale(forestProfile, z) : 1;
  const scale = Math.round((scaleRange[0] + unit(key, 'scale') * scaleRange[1]) * depthScale * 1000) / 1000;
  const y = terrainHeight(x, z, seed, terrain);
  const id = JSON.stringify(key);
  const proxy = descriptorProxy({familyId,id});
  // For an authored grove, keep a cell's density draw stable while seed varies
  // the selected species, position and size. Broad changes stay in the profile.
  const densityKey = forestProfile && tree ? [layoutDomain, layer.id, i, j, slot] : key;
  return { id, familyId, x, y, z, scale,
    rotation: Math.round(unit(key, 'rotation') * TAU * 1000) / 1000, proxy,
    _priority: hash32([...key, 'priority']), _density: unit(densityKey, 'density'), _i: i, _j: j, _layer: layer.id };
}

const distanceSq = (a, b) => (mm(a.x) - mm(b.x)) ** 2 + (mm(a.z) - mm(b.z)) ** 2;
const footprintRadius = item => item.proxy.radius * (item.scale ?? 1);
const conflict = (a, b) => distanceSq(a, b) < (mm(footprintRadius(a)) + mm(footprintRadius(b))) ** 2;
const pointInPoly = (x, z, polygon) => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[i], [bx, bz] = polygon[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
  }
  return inside;
};
const segmentDistance = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};
const footprintInZone = (item, zone) => {
  const poly = zone.polygon || [], r = footprintRadius(item);
  if (poly.length < 3) return false;
  const touches = pointInPoly(item.x, item.z, poly) || poly.some((p, i) => segmentDistance(item.x, item.z, ...p, ...poly[(i + 1) % poly.length]) < r);
  if (!touches) return false;
  // The hole releases a footprint only if the whole base fits inside it.
  return !(zone.holes || []).some(hole => pointInPoly(item.x, item.z, hole) && hole.every((p, i) => segmentDistance(item.x, item.z, ...p, ...hole[(i + 1) % hole.length]) >= r));
};

function isMasked(item, zones, paths, manual) {
  const r = footprintRadius(item);
  if (manual.some(other => other.proxy && conflict(item, other))) return true;
  for (const path of paths) {
    const points = path.points || [];
    if (path.blocksNature ?? true) {
      if (points.some((p, i) => i > 0 && segmentDistance(item.x, item.z, ...points[i - 1], ...p) < (path.width || 0) / 2 + r)) return true;
      if ((path.rectangles || []).some(rect => {
        const dx = Math.max(rect.minX - item.x, 0, item.x - rect.maxX);
        const dz = Math.max(rect.minZ - item.z, 0, item.z - rect.maxZ);
        return dx * dx + dz * dz < r * r || item.x >= rect.minX && item.x <= rect.maxX && item.z >= rect.minZ && item.z <= rect.maxZ;
      })) return true;
    }
  }
  for (const zone of zones) {
    if (!(zone.blocksNature || zone.blocksPlacementFor?.includes('nature'))) continue;
    if (item.y < (zone.maxY ?? Infinity) && item.y + item.proxy.height * (item.scale ?? 1) > (zone.minY ?? -Infinity) && footprintInZone(item, zone)) return true;
  }
  return false;
}

/** Generate logical descriptors for a requested world rectangle; chunk size and query order do not affect them. */
export function generateWorld({ seed = 0, bounds, density = 1, overrides = {}, zones = [], paths = [], terrain = 'flat',
  layoutDomain = 'les-v2-r1', catalogPhase = 'R1', biome = 'pine-clearing', forestProfile } = {}) {
  if (!bounds || ![bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ].every(Number.isFinite)) throw new TypeError('Finite bounds required');
  if (bounds.minX >= bounds.maxX || bounds.minZ >= bounds.maxZ) return [];
  if (catalogPhase !== 'R1' && catalogPhase !== 'R2') throw new RangeError('catalogPhase must be R1 or R2');
  const patch = typeof overrides === 'object' && overrides !== null ? overrides : {};
  const manual = Object.values(patch).filter(value => value?.manual || value?.pinned).map(value => value.descriptor || value)
    .filter(value => Number.isFinite(value.x) && Number.isFinite(value.z))
    .map(value => {
      const source = families[value.familyId] || [0.25, 0.5];
      return { ...value, proxy: descriptorProxy(value) || { shape: 'cylinder', radius: source[0], height: source[1], blocksWalk: true, blocksPlacementFor: ['nature', 'light', 'structure'], blocksCable: true, occludesLight: true } };
    });
  const result = [];
  const composition = referenceForestProfile(forestProfile);
  const canopyHosts = manual.filter(item => item.familyId.startsWith('T'));
  const woodHosts = manual.filter(item => ['W01','W02','W06'].includes(item.familyId));
  const candidateDomain = catalogPhase === 'R2' ? `${layoutDomain}:catalog-R2` : layoutDomain;
  for (const layer of catalogPhase === 'R2' ? layersR2 : layers) {
    const reach = layer.reach ?? 1;
    const halo = layer.conflict ? layer.cell * reach : 0;
    const minI = Math.floor((bounds.minX - halo) / layer.cell), maxI = Math.ceil((bounds.maxX + halo) / layer.cell);
    const minJ = Math.floor((bounds.minZ - halo) / layer.cell), maxJ = Math.ceil((bounds.maxZ + halo) / layer.cell);
    const all = [], buckets = new Map();
    for (let i = minI; i < maxI; i++) for (let j = minJ; j < maxJ; j++) for (let slot = 0; slot < layer.slots; slot++) {
      const item = candidate(layer, i, j, slot, seed, candidateDomain, terrain, catalogPhase, biome, composition);
      if (isMasked(item, zones, paths, manual)) continue;
      all.push(item);
      const bucketKey = `${i},${j}`;
      if (!buckets.has(bucketKey)) buckets.set(bucketKey, []);
      buckets.get(bucketKey).push(item);
    }
    for (const item of all) {
      if (layer.conflict) {
        let defeated = false;
        for (let di = -reach; di <= reach && !defeated; di++) for (let dj = -reach; dj <= reach && !defeated; dj++) {
          for (const other of buckets.get(`${item._i + di},${item._j + dj}`) || []) {
            if (other === item || !conflict(item, other)) continue;
            if (other._priority < item._priority || other._priority === item._priority && other.id < item.id) { defeated = true; break; }
          }
        }
        if (defeated) continue;
      }
      if (catalogPhase === 'R2' && item.familyId === 'D02' && !canopyHosts.some(host => ['T01','T02'].includes(host.familyId) && Math.hypot(host.x-item.x,host.z-item.z) <= 6)) continue;
      if (catalogPhase === 'R2' && item.familyId === 'D03' && !canopyHosts.some(host => host.familyId === 'T04' && Math.hypot(host.x-item.x,host.z-item.z) <= 6)) continue;
      const rule = patch[item.id];
      if (rule?.deleted || rule?.suppress || rule?.manual || rule?.pinned) continue;
      const soft = layer.id === 'canopy'
        ? 0.15 + 1.5*clamp((field(item.x/32,item.z/20,seed,'grove')-0.3)/0.45)
        : 0.75 + 0.25 * field(item.x / 12, item.z / 18, seed, `${layer.id}-soft`);
      const layerDensity = typeof density === 'number' ? density : density[layer.id] ?? 1;
      // The editable reference glade favours slim tree trunks through its
      // middle distance and keeps shrubs away from the light composition.
      // This explicit biome leaves the standard R1/R2 forest distribution intact.
      const referenceDepth = biome.startsWith('reference-') && Math.abs(item.x) < 14 && item.z < 0 && item.z > -40;
      const sceneFactor = referenceDepth ? layer.id === 'canopy' ? item.familyId.startsWith('T') ? 2.25 : 0.5
        : layer.id === 'understory' ? 0.3 : 1 : 1;
      const distribution = composition && item.familyId.startsWith('T')
        ? canopyCoverage(composition, item.x, item.z) * (.9 + .2*field(item.x/9,item.z/11,seed,'grove-local'))
        : soft * sceneFactor;
      if (item._density >= clamp(layerDensity * layer.density * distribution)) continue;
      if (catalogPhase === 'R2') {
        if (layer.id === 'canopy' && item.familyId.startsWith('T') && item.x >= bounds.minX-6 && item.x < bounds.maxX+6 && item.z >= bounds.minZ-6 && item.z < bounds.maxZ+6) canopyHosts.push(item);
        if (layer.id === 'wood' && ['W01','W02','W06'].includes(item.familyId) && item.x >= bounds.minX-1 && item.x < bounds.maxX+1 && item.z >= bounds.minZ-1 && item.z < bounds.maxZ+1) woodHosts.push(item);
      }
      if (item.x < bounds.minX || item.x >= bounds.maxX || item.z < bounds.minZ || item.z >= bounds.maxZ) continue;
      const { _priority, _density, _i, _j, _layer, ...descriptor } = item;
      result.push(descriptor);
    }
  }
  if (catalogPhase === 'R2') {
    const groundDensity = typeof density === 'number' ? density : density.ground ?? 1;
    const woodDensity = typeof density === 'number' ? density : density.wood ?? 1;
    for (const host of canopyHosts) {
      const key = [host.id, 'W04', 0], id = JSON.stringify(key);
      if (patch[id]?.deleted || patch[id]?.suppress || unit(key,'density') >= clamp(woodDensity * 0.12)) continue;
      const child = { id, familyId: 'W04', hostId: host.id, x: host.x, y: host.y, z: host.z,
        scale: Math.round((host.scale ?? 1) * 1000) / 1000, rotation: host.rotation,
        proxy: { shape: 'cylinder', radius: families.W04[0], height: families.W04[1], blocksWalk: false,
          blocksPlacementFor: [], blocksCable: false, occludesLight: false } };
      if (child.x < bounds.minX || child.x >= bounds.maxX || child.z < bounds.minZ || child.z >= bounds.maxZ ||
          isMasked(child,zones,paths,manual.filter(item => item.id !== host.id))) continue;
      result.push(child);
    }
    for (const host of woodHosts) {
      const key = [host.id, 'M03', 0], id = JSON.stringify(key);
      if (patch[id]?.deleted || patch[id]?.suppress || unit(key,'density') >= clamp(groundDensity * 0.28)) continue;
      const angle = host.rotation + unit(key,'angle') * TAU;
      const distance = (host.familyId === 'W01' ? 0.32 : 0.42) * (host.scale ?? 1);
      const child = { id, familyId: 'M03', hostId: host.id,
        x: Math.round((host.x + Math.cos(angle)*distance)*1000)/1000,
        y: Math.round((host.y + 0.24*(host.scale ?? 1))*1000)/1000,
        z: Math.round((host.z + Math.sin(angle)*distance)*1000)/1000,
        scale: Math.round((0.8 + unit(key,'scale')*0.35)*1000)/1000,
        rotation: Math.round(angle*1000)/1000,
        proxy: { shape: 'cylinder', radius: families.M03[0], height: families.M03[1], blocksWalk: false, blocksPlacementFor: [], blocksCable: false, occludesLight: false } };
      if (child.x < bounds.minX || child.x >= bounds.maxX || child.z < bounds.minZ || child.z >= bounds.maxZ ||
          isMasked(child,zones,paths,manual.filter(item => item.id !== host.id))) continue;
      result.push(child);
    }
  }
  for (const item of manual) {
    if (item.x < bounds.minX || item.x >= bounds.maxX || item.z < bounds.minZ || item.z >= bounds.maxZ) continue;
    const { id, familyId, x, y = terrainHeight(item.x, item.z, seed, terrain), z, scale = 1, rotation = 0 } = item;
    if (!id || !familyId) continue;
    result.push({ id, familyId, x, y, z, scale, rotation, proxy: item.proxy });
  }
  return result.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
