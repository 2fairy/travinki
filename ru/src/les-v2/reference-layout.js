// Lay one physical strip in alternating rows, with a continuous turn at each end.
export function serpentine({x=0, z=0, columns=10, pitch=.2, rowPitch=pitch, angle=0, warp}) {
  if (!Number.isInteger(columns) || columns < 1 || columns > 100) throw new RangeError('Invalid strip columns');
  const rows = Math.ceil(100 / columns);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return Array.from({length:100}, (_, address) => {
    const row = Math.floor(address / columns);
    const col = row % 2 ? columns - 1 - address % columns : address % columns;
    const u = (col - (columns-1)/2) * pitch, v = (row - (rows-1)/2) * rowPitch;
    const [a,b] = warp ? warp(u,v) : [u,v];
    return [x+a*cos-b*sin,z+a*sin+b*cos];
  });
}

// Distribute addresses by distance along a continuous, lobed spiral. The broad
// footprint follows the bank, while bends between consecutive bases stay short.
export function islandStrip(x,z,width,depth,angle,phase,turns=2.8) {
 const path=[],distance=[0],cos=Math.cos(angle),sin=Math.sin(angle);
 for(let i=0;i<=420;i++){
  const t=i/420,theta=phase+t*Math.PI*2*turns;
  const r=(.09+.91*t)*(1+.12*Math.sin(3*theta+phase)+.07*Math.cos(2*theta));
  const u=width*r*Math.cos(theta),v=depth*r*Math.sin(theta);
  path.push([x+u*cos-v*sin,z+u*sin+v*cos]);
  if(i)distance.push(distance[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]));
 }
 let end=1;
 return Array.from({length:100},(_,i)=>{
  const d=distance.at(-1)*i/99;
  while(end<420&&distance[end]<d)end++;
  const f=(d-distance[end-1])/(distance[end]-distance[end-1]);
  return path[end-1].map((v,axis)=>v+f*(path[end][axis]-v)+.018*Math.sin(i*2.17+axis+phase));
 });
}

// Place whole strip footprints along a bank, easing their inner edges away
// from the path while keeping address order and local turns intact.
export function bankStrips(path, halfWidth, side, footprints) {
 return footprints.map(([depth, offset, width, length, angle, phase]) =>
  islandStrip(side * offset, depth, width, length, angle, phase, 2.06).map(([x,z]) => {
   const edge = halfWidth(z);
   const clearance = edge + .33 * Math.log1p(Math.exp((side*x-edge)/.33));
   return [path(z)+side*clearance,z];
  }));
}

// The static cue thins out overlapping footprints in metres. Every address
// remains physically mounted and available to other cues and TouchDesigner.
export function spaceStaticCue(strips, minimumSpacing) {
 const candidates = strips.flatMap((strip, s) => strip.pixels.map(pixel => {
  const {x, z} = pixel.position;
  const priority = Math.sin(pixel.address*2.417 + s*1.71 + x*.52 - z*.23);
  return {pixel, x, z, priority};
 })).sort((a, b) => b.priority - a.priority);
 const lit = [];
 for (const candidate of candidates) {
  const {pixel, x, z} = candidate;
  const distance = minimumSpacing(z);
  if (lit.some(other => Math.hypot(x - other.x, z - other.z) < Math.max(distance, other.distance))) {
   pixel.color = '#000000';
  } else {
   lit.push({x, z, distance});
  }
 }
}
