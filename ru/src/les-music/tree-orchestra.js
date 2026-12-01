// Left/right and distance are measured at the listener, in world metres.
export function listenerSpace(eye,target,source){
  const fx=target.x-eye.x,fz=target.z-eye.z,length=Math.hypot(fx,fz)||1;
  const dx=source.x-eye.x,dz=source.z-eye.z,horizontal=Math.hypot(dx,dz);
  const distance=Math.hypot(horizontal,source.y-eye.y);
  const side=(-fz*dx+fx*dz)/length,forward=(fx*dx+fz*dz)/length;
  const pan=.94*side/Math.max(1,horizontal);
  const gain=1/(1+Math.max(0,distance-3)*.06);
  return {side,forward,distance,left:gain*Math.sqrt(1-pan),right:gain*Math.sqrt(1+pan)};
}

export function assignTrees(trees,eye,target,seed){
  const candidates=trees.map(tree=>({tree,...listenerSpace(eye,target,tree)}));
  const used=[];
  // Prefer distinct silhouettes already near the middle or sides of the shot.
  for(const desired of [-.38,.38,0]){
    let best=null,lowest=Infinity;
    for(let i=0;i<candidates.length;i++){
      const c=candidates[i];
      if(used.includes(c.tree))continue;
      const angle=Math.atan2(c.side,c.forward);
      const spacing=used.reduce((sum,t)=>sum+Math.max(0,4-Math.hypot(t.x-c.tree.x,t.z-c.tree.z)),0);
      const jitter=(Math.imul(i+7,seed|1)>>>0)%101/101;
      const cost=8*Math.abs(angle-desired)+.13*Math.abs(c.distance-8)+spacing+jitter;
      if(cost<lowest){best=c.tree;lowest=cost;}
    }
    if(best)used.push(best);
  }
  return used;
}

export function instrumentGroup(type){
  if(type==='drone'||type==='kick'||type==='bass')return 0;
  if(type==='pluck'||type==='tick'||type==='grain'||type==='friction')return 2;
  return 1;
}
