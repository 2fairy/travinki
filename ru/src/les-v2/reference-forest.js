const profiles = {
  'hollow-1': {
    base: .90, distant: [11, 31, .67],
    groves: [[-9,-9,5,12,1.5], [9,-11,5,13,1.45], [-4,-27,7,11,1.6], [9,-30,9,10,1.5]],
  },
  'hollow-2': {
    base: .90, distant: [9, 28, .53],
    groves: [[-9,-9,5,12,1.5], [9,-11,5,13,1.45], [-5,-27,7,11,1.6], [10,-30,9,10,1.5]],
    models: {T01:['T11',.42],T02:['T12',.33],T03:['T13',.55]},
  },
  'birch-islands-1': {
    base:.85, distant:[14,37,.70],
    groves:[[-8,-10,5,12,1.18],[10,-11,6,13,1.30],[-4,-29,10,10,1.2],[7,-26,6,9,1.35]],
    models:{T01:['T11',.55],T02:['T12',.24],T03:['T13',.80]},
  },
  'diagonal-ridge-1': {
    base:.63, distant:[11,32,.63],
    groves:[[-10,-13,7,12,1.33],[12,-13,7,11,1.17],[2,-29,13,9,1.40]],
    models:{T01:['T11',.56],T02:['T12',.64],T03:['T13',.65]},
  },
  'terrace-banks-1': {
    base:.70, distant:[14,35,.67],
    groves:[[-9,-9,5,13,1.25],[12,-15,6,13,1.20],[-4,-28,10,9,1.16],[8,-33,7,11,1.0]],
    models:{T01:['T11',.55],T02:['T12',.62],T03:['T13',.67]},
  },
  'stone-1': {
    base: .68, distant: [13, 33, .63],
    groves: [[-8,-15,5,10,1.1], [10,-17,6,11,1.2], [-3,-34,11,7,1.25]],
  },
  'stone-2': {
    base: .62, distant: [10, 32, .56],
    groves: [[-9,-12,5,10,1.15], [10,-16,6,11,1.20], [-4,-32,10,9,1.30], [6,-38,9,8,1.15]],
    models: {T01:['T11',.70],T02:['T12',.65],T03:['T13',.75]},
  },
  'ravine-1': {
    base: .70, distant: [10, 29, .63],
    groves: [[-10,-9,5,9,1.05], [11,-8,5,12,1.27], [-10,-26,7,11,1.45], [5,-31,9,10,1.28]],
  },
  'ravine-2': {
    base: .58, distant: [10, 29, .51],
    groves: [[-10,-11,5,11,1.14], [12,-10,6,11,1.21], [-9,-29,8,10,1.42], [5,-33,11,10,1.20]],
    models: {T01:['T11',.70],T02:['T12',.55],T03:['T13',.72]},
  },
  'root-groves-1': {
    base:.58, distant:[10,32,.56],
    groves:[[-10,-8,5,10,1.18],[10,-12,6,12,1.33],[-5,-30,9,8,1.34],[7,-32,8,10,1.32]],
    models:{T01:['T11',.74],T02:['T12',.66],T03:['T13',.70],G04:['G10',.56]},
  },
  'meadow-rim-1': {
    base:.57, distant:[12,33,.56],
    groves:[[-12,-10,5,12,1.15],[13,-14,6,12,1.22],[-10,-31,10,8,1.45],[9,-37,12,8,1.48]],
    models:{T01:['T11',.68],T02:['T12',.59],T03:['T13',.61],G04:['G10',.60]},
  },
  'deadwood-glade-1': {
    base:.56, distant:[10,30,.61],
    groves:[[-10,-9,5,10,1.2],[11,-10,5,11,1.13],[-5,-23,9,6,1.30],[9,-29,8,12,1.33]],
    models:{T01:['T11',.74],T02:['T12',.73],T03:['T13',.70],G04:['G11',.45]},
  },
  'saddle-ridges-1': {
    base:.53, distant:[12,33,.48],
    groves:[[-12,-11,6,13,1.22],[13,-10,7,12,1.18],[-12,-28,8,13,1.5],[9,-34,11,11,1.40],[-1,-44,17,8,1.36]],
    models:{T01:['T11',.64],T02:['T12',.69],T03:['T13',.58],G04:['G10',.62]},
  },
};

const calibratedProfiles = {
  'hollow-3': {...profiles['hollow-2'], distant:[10,31,.53],
    groves:[[-10,-12,5,11,1.49],[10,-13,5,11,1.36],[-7,-30,9,11,1.62],[9,-33,10,10,1.55]],
    gaps:[[-8,-5,3.6,5,.43],[8,-4,4,5,.32],[0,-15,4.6,9,.30]]},
  'birch-islands-2': {...profiles['birch-islands-1'], distant:[16,35,.70],
    groves:[[-7,-13,6,10,1.37],[9,-14,6,10,1.41],[-4,-27,11,9,1.52],[6,-30,6,10,1.37]],
    gaps:[[-9,-3,3.5,5,.32],[9,-3,4,5,.27],[.2,-11,4,7,.30]]},
  'diagonal-ridge-2': {...profiles['diagonal-ridge-1'], distant:[10,30,.57],
    groves:[[-11,-15,6,10,1.20],[13,-19,8,11,1.23],[2,-30,13,10,1.31]],
    gaps:[[-7,-4,4,6,.42],[10,-8,5,7,.40]]},
  'stone-3': {...profiles['stone-2'], distant:[12,35,.57],
    groves:[[-9,-13,5,9,1.19],[9,-16,6,10,1.23],[-5,-25,9,9,1.42],[7,-35,8,11,1.34]],
    gaps:[[-8,-3,4,6,.33],[7,-3,4,6,.31],[0,-13,3.5,7,.36]]},
  'terrace-banks-2': {...profiles['terrace-banks-1'], base:.57, distant:[12,32,.61],
    groves:[[-10,-15,5,9,1.19],[12,-16,6,12,1.20],[-4,-26,10,10,1.35],[9,-33,7,11,1.05]],
    gaps:[[-9,-6,4.8,7,.55],[9,-7,4.3,7,.32],[0,-15,4,7,.22]]},
  'root-groves-2': {...profiles['root-groves-1'], base:.54,
    groves:[[-10,-12,4,8,1.15],[9,-16,5,10,1.43],[-6,-28,9,9,1.50],[7,-33,8,10,1.44]],
    gaps:[[-8,-5,5,6,.55],[0,-14,5,7,.40]]},
  'meadow-rim-2': {...profiles['meadow-rim-1'], distant:[11,29,.48],
    groves:[[-12,-12,5,10,1.21],[13,-17,6,10,1.27],[-9,-29,11,8,1.64],[8,-34,12,9,1.63]],
    gaps:[[-8,-7,5,7,.34],[9,-10,5,6,.30]]},
  'ravine-3': {...profiles['ravine-2'], distant:[10,33,.52],
    groves:[[-11,-12,6,10,1.15],[12,-15,5,10,1.29],[-8,-27,9,10,1.44],[6,-32,11,11,1.46]],
    gaps:[[8,-6,5,6,.48],[-8,-3,4,5,.42],[0,-13,4,7,.27]]},
  'deadwood-glade-2': {...profiles['deadwood-glade-1'], base:.48, distant:[11,31,.56],
    groves:[[-11,-13,5,9,1.13],[11,-15,5,9,1.19],[-7,-24,9,8,1.64],[8,-30,10,10,1.50]],
    gaps:[[-7,-6,5,7,.55],[8,-6,4.5,6,.42],[1,-12,4.3,6,.28]]},
  'saddle-ridges-2': {...profiles['saddle-ridges-1'], distant:[12,33,.49],
    groves:[[-12,-14,5,11,1.21],[13,-13,7,10,1.16],[-13,-28,9,12,1.63],[10,-35,12,11,1.64],[0,-46,18,11,1.73]],
    gaps:[[-8,-6,4.5,7,.47],[8,-8,4.5,7,.36],[0,-17,4,8,.30]]},
};

export function referenceForestProfile(id) {
  if (Object.hasOwn(calibratedProfiles,id)) return calibratedProfiles[id];
  return Object.hasOwn(profiles, id) ? profiles[id] : null;
}

function strongestEllipse(zones, x, z) {
  let strength = 0;
  for (const [cx, cz, width, length, weight] of zones) {
    const distance = ((x-cx)/width)**2 + ((z-cz)/length)**2;
    strength = Math.max(strength, weight * Math.exp(-distance));
  }
  return strength;
}

// Keep buoyant masses and softer gaps distinct while blending the edges of both.
// The largest overlapping ellipse sets each influence.
export function canopyCoverage(profile, x, z) {
  const density = profile.base + strongestEllipse(profile.groves,x,z);
  return profile.gaps ? density * (1 - strongestEllipse(profile.gaps,x,z)) : density;
}

export function canopyDepthScale(profile, z) {
  const [start, end, scale] = profile.distant;
  const t = Math.max(0, Math.min(1, (-z - start) / (end - start)));
  return 1 + (scale - 1) * t*t*(3 - 2*t);
}
