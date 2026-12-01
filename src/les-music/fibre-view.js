import {queryWalk,queryLightOccluders} from '../les-v2/spatial.js';

// Pick a near-bank fibre from the actual layout and check both the lens
// position and its sight line against the same forest used by the fly-through.
export function closeFibreView(registry,wide,index) {
  const {position,target}=wide;
  const dx=target.x-position.x,dz=target.z-position.z,len=Math.hypot(dx,dz)||1;
  const nx=dx/len,nz=dz/len;
  const ranked=[];
  for(const p of registry){
    if(!p.position || p.status!=='used')continue;
    const x=p.position.x-position.x,z=p.position.z-position.z;
    const along=x*nx+z*nz;
    if(along<0)continue;
    ranked.push({p:p.position,rank:Math.abs(x*nz-z*nx)*.8+Math.abs(along-3)*.35});
  }
  ranked.sort((a,b)=>a.rank-b.rank);
  for(const {p} of ranked.slice(0,120)){
    const x=p.x-.95*nx,z=p.z-.95*nz;
    const y=Math.max(index.terrainSampler(x,z)+.29,p.y+.30);
    const eye={x,y,z},tip={x:p.x,y:p.y+.15,z:p.z};
    if(!index.isKnown(x,z,.08) || queryWalk(index,{x,y:y-.06,z},{radius:.08,height:.12}).blockers.length)continue;
    if(!queryLightOccluders(index,[eye,tip]).ok)continue;
    let clear=true;
    for(let i=1;i<10;i++){const t=i/10;if(y+(tip.y-y)*t<index.terrainSampler(x+(tip.x-x)*t,z+(tip.z-z)*t)+.01){clear=false;break;}}
    if(clear)return {position:eye,target:tip,fov:43};
  }
  return null;
}
