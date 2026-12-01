// Choreography in installation coordinates. Only brightness is animated; every
// visible fibre keeps the physical slot and hue of its region.
import {rgb8} from './light.js';

const TAU = 2 * Math.PI;
const fraction = value => value - Math.floor(value);
const smooth = value => {
  const x = Math.max(0, Math.min(1, value));
  return x*x*(3-2*x);
};
const pulse = (phase, width) => smooth(1 - Math.abs(fraction(phase + .5) - .5) / width);

// Each score bakes spatial coordinates once, then evaluates its own motif on
// the common loop clock. All cycle frequencies are integers to close the loop.
const scores = {
  'WR-01': {
    // A current travels down the hollow. The separate rose pool opens in rings.
    bake: p => p.region === 1 ? p.radius * .32 : -p.z * .082 + .035*p.x,
    light: (p,t) => p.region === 1 ? pulse(p.u - t*4, .44)
      : Math.max(pulse(p.u - t*4, .24), .64*pulse(p.u - t*4 + .26, .16)),
  },
  'WR-02': {
    // Each birch island blooms from its own centre; adjacent blooms overlap.
    bake: p => p.radius * .075 + [0,.20,.53,.36,.70][p.region % 5],
    light: (p,t) => pulse(t*3 - p.u, .34),
  },
  'WR-03': {
    // Three diagonal lines are drawn in counterpoint, reversing the pen on the middle lane.
    bake: p => (p.region % 2 ? -1 : 1) * (p.x*.049 + p.z*.016) + p.region*.22,
    light: (p,t) => smooth(1 - Math.abs(fraction(p.u - 3*t + .5) - .5) / .32)
      * (.78 + .22*pulse(p.u - 3*t + .11, .09)),
  },
  'WR-04': {
    // Calls cross the rocky pass from wall to wall, with a shorter reflected echo.
    bake: p => -.019*p.centerZ + (p.centerX > 0 ? .43 : 0) + p.radius*.052,
    light: (p,t) => Math.max(pulse(4*t - p.u, .23), .70*pulse(4*t - p.u - .28, .13)),
  },
  'WR-05': {
    // A tide fills the terraces from bottom to top, holds, then drains.
    bake: p => .12 + p.region*.29 + (p.x - p.centerX)*.033 + (p.z - p.centerZ)*.055,
    light: (p,t) => smooth((.5 - .5*Math.cos(TAU*3*t) - p.u)*5 + .45),
  },
  'WR-06': {
    // Two counter-rotating arcs wrap the trunks. Blue at the rear pulses radially.
    bake: p => p.region >= 2 ? p.radius*.14 :
      Math.atan2(p.z-p.anchorZ, p.x-p.anchorX)/TAU * (p.region ? -1 : 1),
    light: (p,t) => Math.max(pulse(p.u-4*t, .27), .62*pulse(p.u-4*t+.5, .15)),
  },
  'WR-07': {
    // Ranks of shallow V-shaped waves unfold away from the winding meadow path.
    bake: p => -.069*p.z - .085*Math.abs(p.x - (.81+1.54*Math.sin(p.z*.47+.38)+.35*Math.cos(p.z*.25))),
    light: (p,t) => Math.max(pulse(p.u-4*t, .23), .54*pulse(p.u-4*t+.32, .13)),
  },
  'WR-08': {
    // The two lips of the ravine carry currents in opposite directions; a fan
    // of amber expands from the foreground where the banks first separate.
    bake: p => p.region === 2 ? Math.hypot(p.x+1.4,p.z-2.8)*.11 :
      -.077*p.z*(p.region === 1 ? -1 : 1) + (p.x-p.centerX)*.018,
    light: (p,t) => Math.max(pulse(p.u-3*t, .31), .46*pulse(p.u-3*t+.24, .17)),
  },
  'WR-09': {
    // Sparse firefly clusters around the logs trade slow glows and short, local answers.
    bake: p => fraction(.137*p.centerX - .071*p.centerZ) + p.radius*.038,
    light: (p,t) => Math.max(pulse(p.u-4*t, .29),
      (.44 + .43*p.texture)*pulse(p.u + .06*p.texture - 7*t + .24, .16)),
  },
  'WR-10': {
    // The two fields open and close like wings; when they meet, the far pink island answers.
    bake: p => Math.min(1, Math.abs(p.x + .2-1.62*Math.sin(1.75-p.z*.44)*Math.exp(-((p.z/16)**2)))/10),
    light: (p,t) => {
      const reach = .5 - .5*Math.cos(TAU*3*t);
      return p.region === 2 ? pulse(t*3-.5-p.radius*.04,.28) :
        smooth(1 - Math.abs(p.u - reach)/.37);
    },
  },
};

export function createReferenceDemoLight(project, registry) {
  const id = project.reference?.id, score = scores[id];
  if (!score) throw Error('Unknown reference demo ' + id);

  const regions = new Map(project.objects.map((object, index) => {
    const region = id === 'WR-01' ? Number(object.id === 'wr01-pink')
      : Number(object.id.match(/-region-(\d+)/)?.[1] ?? index);
    return [object.id, {region, color:rgb8(object.color)}];
  }));
  const centers = new Map();
  for (const pixel of registry) {
    if (pixel.kind !== 'pixel' || !pixel.position || pixel.status !== 'used') continue;
    const center = centers.get(pixel.stripId) ?? {x:0, z:0, count:0};
    center.x += pixel.position.x; center.z += pixel.position.z; center.count++;
    centers.set(pixel.stripId, center);
  }
  for (const center of centers.values()) { center.x /= center.count; center.z /= center.count; }

  const bytes = new Uint8Array(registry.length * 3);
  const points = [];
  registry.forEach((pixel, slot) => {
    if (pixel.status !== 'used' || !pixel.position) return;
    if (pixel.kind !== 'pixel') { bytes.set(pixel.baseColor, slot*3); return; }
    const {x,z} = pixel.position, center = centers.get(pixel.stripId);
    const {region,color} = regions.get(pixel.objectId);
    const anchor = id === 'WR-06' && project.world.overrides[
      region === 0 ? 'wr06-pine-frame' : 'wr06-birch-frame']?.descriptor;
    const texture = fraction(Math.sin(x*15.13 + z*2.17 + pixel.address*9.73)*4136.7);
    const staticLit = pixel.baseColor.some(n=>n>0);
    const point = {
      x,z,region,centerX:center.x,centerZ:center.z,
      radius:Math.hypot(x-center.x,z-center.z), texture,
      anchorX:anchor?.x ?? center.x, anchorZ:anchor?.z ?? center.z,
      // Keep a dispersed, legible constellation between accents. Sparse static
      // cues provide the spacing; their black neighbours can light at a crest.
      floor: staticLit ? .46 + .31*texture : .045,
      peak: staticLit ? 1 : .39 + .48*texture,
      color: staticLit ? pixel.baseColor : color,
      offset:slot*3,
    };
    point.u = score.bake(point);
    points.push(point);
  });

  return {
    frameAt(phase) {
      if (!Number.isFinite(phase)) throw Error('Invalid demo phase');
      const t = fraction(phase);
      for (const point of points) {
        const gain = point.floor + (point.peak-point.floor)*score.light(point,t);
        for (let c=0;c<3;c++) bytes[point.offset+c] = Math.round(point.color[c]*gain);
      }
      return bytes;
    },
  };
}
