// Shared mesh lattice: visual surface and physical queries use identical triangles.
export const TERRAIN_SIZE=220;
export const TERRAIN_SEGMENTS=128;
const valleyHeight=(x,z)=>1.8*(1-Math.exp(-x*x/35))+.38*Math.sin(z*.34+x*.19)+.18*Math.cos(x*.8+z*.31);
export function valleyWithShelf(x,z){
 // Low oblique shelf across the foreground, tapering into the valley sides.
 const lip=z-4.55-.14*x-.38*Math.sin(x*.76);
 const shelf=.26*Math.exp(-lip*lip/1.28-x*x/44);
 return valleyHeight(x,z)+shelf;
}

const ease = (start, end, value) => {
 const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
 return t*t*(3 - 2*t);
};

export function wr01HollowAxis(z) {
 return -1.5*Math.exp(-(((z+2)/5.8)**2)) + 4.8*ease(7, 24, -z);
}

export function makeHollowHeight({axis, bankHeight, bankWidth, floor, shelf}) {
 return (x, z) => {
  const across = x - axis(z);
  const bank = bankHeight * (1 - Math.exp(-(across*across)/(bankWidth*bankWidth)));
  const shelfDistance = z - shelf.z - shelf.slant*x;
  const lip = shelf.height * Math.exp(-((shelfDistance/shelf.depth)**2 + (across/shelf.width)**2));
  return floor(across, z) + bank + lip;
 };
}

export const wr01Hollow = makeHollowHeight({
 axis: wr01HollowAxis, bankHeight: 1.62, bankWidth: 5.7,
 floor: (across,z) => .23*Math.sin(z*.31+across*.18) + .13*Math.cos(across*.64+z*.22)
  - .32*ease(7,19,-z) + .62*ease(29,48,-z),
 shelf: {z:4.1, slant:.18, height:.42, depth:1.35, width:7.1},
});

export function wr01Composed(x,z) {
 const foreground=z-3.65-.22*x;
 const shoulder=z-1.12+.16*x;
 return wr01Hollow(x,z)
  + .14*Math.exp(-(foreground*foreground/1.1+x*x/38))
  - .12*Math.exp(-(shoulder*shoulder/1.5+x*x/26));
}

export function wr01Height(x,z){return sampleTerrainTriangles(x,z,valleyHeight);}
export function sampleTerrainTriangles(x,z,raw){
 const step=TERRAIN_SIZE/TERRAIN_SEGMENTS,half=TERRAIN_SIZE/2;
 const ix=Math.floor((x+half)/step),iz=Math.floor((z+half)/step);
 const x0=ix*step-half,z0=iz*step-half,u=(x-x0)/step,v=(z-z0)/step;

 const a=raw(x0,z0),b=raw(x0+step,z0),c=raw(x0,z0+step),d=raw(x0+step,z0+step);
 return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
}

/** A straight XZ trace laid on the actual terrain, split at mesh edges. */
export function traceTerrainSegment(from, to, ground) {
 const step = TERRAIN_SIZE / TERRAIN_SEGMENTS;
 const grid = v => (v + TERRAIN_SIZE/2) / step;
 const ax = grid(from.x), az = grid(from.z), bx = grid(to.x), bz = grid(to.z);
 const crossings = [];
 // The third grid family describes the diagonals u + v = 1 in every cell.
 for (const [a, b] of [[ax,bx], [az,bz], [ax+az,bx+bz]]) {
  for (let line = Math.floor(Math.min(a,b)) + 1; line < Math.max(a,b); line++) {
   const t = (line - a) / (b - a);
   if (t > 1e-9 && t < 1 - 1e-9) crossings.push(t);
  }
 }
 crossings.sort((a,b) => a-b);
 const bends = [];
 let previous = 0;
 for (const t of crossings) {
  if (t - previous <= 1e-9) continue;
  const x = from.x + t*(to.x-from.x), z = from.z + t*(to.z-from.z);
  bends.push({x, y:ground(x,z), z});
  previous = t;
 }
 return [from, ...bends, to];
}
