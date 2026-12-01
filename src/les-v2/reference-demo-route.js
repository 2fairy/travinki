import {createSpatialIndex, queryLightOccluders, queryWalk} from './spatial.js';
import {rgb8} from './light.js';

// Six beats around each closed track. Columns are eye X,Z, eye height above
// the terrain, and the X,Z centre of the composition, all in metres.
const tracks = {
  // Follow the winding amber river; turn towards the rose tributary on the return.
  'WR-01': [[0,6,2.15,-1,-3],[-2.5,1.3,2.35,-.2,-7],[-2.7,-5.8,2.8,1,-12],
    [.5,-9.7,3.2,4,-15],[2.5,-4.8,2.7,0,-9],[1.85,1.4,2.2,1,-4]],
  // Drift between the two birches, looking from one illuminated island to the next.
  'WR-02': [[0,7.7,2.6,-2,-1],[-2.25,3.1,2.45,2.8,-5],[-1.6,-2.7,2.7,3,-7.5],
    [-.7,-5.5,2.55,3.02,-7.50],[2.1,-2.5,2.65,3.02,-7.50],[2.25,3.6,2.5,-3.7,1.4]],
  // A broad lateral tracking shot reveals the slope's three diagonal bands.
  'WR-03': [[-1.8,6.1,2.7,-.5,-3],[-3.5,2.4,3.15,2,-5],[-2.9,-3.7,3.6,3.2,-9],
    [1.5,-6.0,3.65,5.5,-12],[2.75,-1.0,3.2,0,-6.8],[1.45,4.7,2.55,-2.7,-2]],
  // The narrow gap admits a lengthwise pass, with a glance into alternate pockets.
  'WR-04': [[.2,8.3,2.55,-1.5,2.1],[-.85,3.1,2.45,3.4,-2.0],[-.85,-3.2,2.7,2.7,-10.2],
    [.05,-7.1,3.15,-2.95,-12.7],[.95,-2.9,2.7,-2.9,-12.5],[1.05,3.7,2.45,-3.9,-2.5]],
  // Lift up the stairs, then glide along their contour on the descent.
  'WR-05': [[.9,7.6,2.7,.3,-3],[-2.6,3.5,2.75,1,-6.2],[-3.3,-3.4,3.2,3.4,-9],
    [-.7,-8.2,3.4,3.45,-11.9],[3.5,-4.15,3.35,-1,-8],[3.7,2.1,2.95,-.7,-4.7]],
  // Circle the amber collar around the pine; the opposite collar opens behind it.
  'WR-06': [[-.55,6.9,2.75,-4.3,1.1],[-4.7,5.1,2.65,-4.7,1],[-7.3,2.8,3.15,-4.3,.8],
    [-7.5,-1.5,3.1,-4.1,1],[-4.0,-3.5,2.85,-4.7,.9],[-.8,.2,2.45,-4.7,.9]],
  // The open S-shaped lane lets the camera follow the field from within.
  'WR-07': [[1,8.4,2.65,-1.8,-1],[-.65,3.8,2.5,-3.1,-5],[-1.7,-2.25,2.4,-3.5,-8],
    [.55,-8.9,3.3,-4.9,-13],[2.15,-4.3,2.9,-4,-9],[2.1,2.9,2.6,-2.5,-2.4]],
  // Swing over the cut at eye height above the banks; the far lip remains visible.
  'WR-08': [[-.6,7.4,3.05,-1.6,1.2],[-1.75,3.1,3.15,3,-4.3],[-1.3,-2.55,3.6,3,-8.1],
    [.45,-7.8,4.25,-3.2,-11.5],[2,-3.8,3.55,-3.7,-7.1],[1.85,2.1,3.35,-1.65,-.5]],
  // A lower glide past the deadwood, finishing on the near scattered lights.
  'WR-09': [[.4,7.9,2.3,-1.8,2.2],[-1.65,3.6,2.25,-3.4,-3.3],[-2.4,-2.2,2.55,.65,-5.4],
    [-3.1,-4.7,2.35,.61,-5.13],[1.25,-.95,2.35,.61,-5.13],[2.05,3.75,2.45,-3.3,-3.2]],
  // A figure-eight glance across the two fields while travelling along the saddle.
  'WR-10': [[.6,8.5,2.75,-1,0],[-1.15,3.7,2.55,-4.0,-3.8],[-2.1,-2.8,2.85,3,-7.1],
    [-.4,-9.4,3.35,.3,-21.5],[2.3,-4.8,3.05,-3.9,-10],[2.1,2.3,2.7,4.0,-3.8]],
};

// Periodic cubic interpolation preserves both position and velocity at the seam.
function cubic(a,b,c,d,t) {
  return b + .5*t*((c-a) + t*((2*a-5*b+4*c-d) + t*(3*(b-c)+d-a)));
}

function makeSampler(frames, fov) {
  return phase => {
    const u = (phase-Math.floor(phase))*frames.length;
    const i = Math.floor(u), count = frames.length;
    const rows = [-1,0,1,2].map(offset => frames[(i+count+offset)%count]);
    const [x,y,z,tx,ty,tz] = rows[0].map((_,j) => cubic(rows[0][j],rows[1][j],rows[2][j],rows[3][j],u-i));
    return {position:{x,y,z},target:{x:tx,y:ty,z:tz},fov};
  };
}

function canSeePattern({position:eye,target}, lights, index) {
  const vx = target.x-eye.x, vy = target.y-eye.y, vz = target.z-eye.z;
  const length = Math.hypot(vx,vy,vz);
  let first;
  // Test a small cone inside even a square viewport. Keep two distinct physical
  // sources so an isolated glint is insufficient to accept a composition.
  for (const p of lights) {
    if (first && Math.hypot(first.x-p.x,first.z-p.z)<.45) continue;
    const dx=p.x-eye.x, dy=p.y-eye.y, dz=p.z-eye.z, distance=Math.hypot(dx,dy,dz);
    if (distance>27 || distance<1.3 || (dx*vx+dy*vy+dz*vz)<.928*length*distance) continue;
    let visible = true;
    const steps=Math.ceil(distance*2);
    for (let step=1; step<steps; step++) {
      const t=step/steps;
      if (eye.y+t*dy<index.terrainSampler(eye.x+t*dx,eye.z+t*dz)+.025) { visible=false; break; }
    }
    if (!visible || queryLightOccluders(index,[eye,p]).blockers.length) continue;
    if (first) return true;
    first=p;
  }
  return false;
}

function flyable(sample, index, lights) {
  for (let i=0;i<180;i++) {
    const frame=sample(i/180), p=frame.position;
    if (p.y < index.terrainSampler(p.x,p.z)+1.2) return false;
    if (queryWalk(index,{...p,y:p.y-.32},{radius:.44,height:.64}).blockers.length) return false;
    if (!canSeePattern(frame,lights,index)) return false;
  }
  return true;
}

export function createReferenceDemoRoute(project, spatial) {
  const track=tracks[project.reference?.id];
  if (!track || !spatial) return null;
  const lights=[];
  for (const obj of project.objects) for (const strip of obj.strips || []) for (const pixel of strip.pixels) {
    const p=pixel.position;
    // These addresses keep a visible floor in every phase of the light score.
    if (pixel.status==='used' && Number.isFinite(p?.y) && Math.max(...rgb8(pixel.color ?? strip.color ?? obj.color))>=160) {
      lights.push({x:p.x,y:p.y+.15,z:p.z});
    }
  }
  if (!lights.length) return null;
  // The editorial spatial index also holds one zero-radius placement proxy per
  // LED. They cannot obstruct the camera; leave them out of visibility queries.
  const index=createSpatialIndex({objects:spatial.objects.filter(o=>spatial.shapeCache.get(o.id).some(shape=>shape.blocksWalk || shape.occludesLight)),
    zones:spatial.zones, isKnown:spatial.isKnown, terrainSampler:spatial.terrainSampler});
  const ground=index.terrainSampler;
  const fov=Math.max(52,project.views?.find(v=>v.name===project.reference.id)?.camera?.fov ?? 52);
  for (const lift of [0,.8,1.7]) {
    const frames=track.map(([x,z,height,fx,fz])=>[x,ground(x,z)+height+lift,z,fx,ground(fx,fz)+.56,fz]);
    const sample=makeSampler(frames,fov);
    if (flyable(sample,index,lights)) return sample;
  }
  return null;
}
