// Precompute short relays between physically close fibres, including neighbours
// on different strips. The square buckets only accelerate the radius search.
export function laySwell(points){
  const cell=.55,bins=new Map(),claimed=new Set();
  const key=(x,z)=>x+','+z;
  for(const p of points){
    const {x,z}=p.p.position,k=key(Math.floor(x/cell),Math.floor(z/cell));
    if(!bins.has(k))bins.set(k,[]);
    bins.get(k).push(p);
  }
  for(const seed of points){
    if(claimed.has(seed))continue;
    const {x,z}=seed.p.position;
    const cx=Math.floor(x/cell),cz=Math.floor(z/cell),near=[];
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      for(const q of bins.get(key(cx+i,cz+j))??[]){
        const v=q.p.position;
        if(!claimed.has(q) && (v.x-x)**2+(v.z-z)**2<cell*cell)near.push(q);
      }
    }
    // A broad ripple gets ahead in some patches and stalls in others.
    let arrival=(.8*x+.6*z)/1.18+.41*Math.sin(1.7*z+.55*x)+.22*Math.sin(2.2*x-.7*z);
    let current=seed;
    const limit=3+Math.floor(seed.grain*5);
    for(let i=0;i<limit && current;i++){
      current.swellArrival=arrival;
      current.swellRise=.60+.30*current.grain;
      current.swellTail=1.05+.28*seed.grain+.17*current.grain;
      claimed.add(current);
      const at=current.p.position;
      let next=null,best=.44**2;
      for(const q of near){
        if(claimed.has(q))continue;
        const v=q.p.position,d=(v.x-at.x)**2+(v.z-at.z)**2;
        if(d<best){best=d;next=q;}
      }
      arrival+=.045+.15*Math.sqrt(best)+.033*current.grain;
      current=next;
    }
  }
}

export function swellLevel(point,clock){
  const cycle=8/1.18,elapsed=clock-point.swellArrival;
  const age=elapsed-Math.floor(elapsed/cycle)*cycle;
  if(age<point.swellRise){
    const u=age/point.swellRise;
    return u*u*(3-2*u);
  }
  const u=Math.max(0,1-(age-point.swellRise)/point.swellTail);
  // Leave the crest gently so adjacent fibres overlap as they fade.
  return u*u*(3-2*u);
}
