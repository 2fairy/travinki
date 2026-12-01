// A passing viewer briefly lifts the existing light along one physical strip.
export function createWalkResponse(registry){
  const reach=2.6, lifetime=1.15, strips=new Map(),cells=new Map();
  const cellKey=(x,z)=>x+','+z;
  registry.forEach((led,index)=>{
    if(led.status!=='used' || !led.position || led.stripId==null)return;
    if(!strips.has(led.stripId))strips.set(led.stripId,[]);
    const strip=strips.get(led.stripId);
    const point={...led.position,index,address:led.address,strip,distance:0};
    strip.push(point);
    const key=cellKey(Math.floor(point.x/reach),Math.floor(point.z/reach));
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(point);
  });
  for(const strip of strips.values()){
    strip.sort((a,b)=>a.address-b.address);
    for(let i=1;i<strip.length;i++){
      const a=strip[i-1],b=strip[i];
      b.distance=a.distance+Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
    }
  }

  let previous=null,travel=0,origin=null,age=0;
  function reset(){previous=null;travel=0;origin=null;age=0;}
  function nearest(eye){
    const x=Math.floor(eye.x/reach),z=Math.floor(eye.z/reach);
    let best=reach*reach,hit=null;
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      const points=cells.get(cellKey(x+dx,z+dz));
      if(!points)continue;
      for(const p of points){
        const distance=(p.x-eye.x)**2+(p.z-eye.z)**2+(p.y-eye.y)**2;
        if(distance<best){best=distance;hit=p;}
      }
    }
    return hit;
  }
  function apply(frame,eye,dt,strength){
    if(!eye || !(dt>0 && dt<=.25 && strength>0)){reset();return;}
    const moved=previous?Math.hypot(eye.x-previous.x,eye.y-previous.y,eye.z-previous.z):Infinity;
    previous={x:eye.x,y:eye.y,z:eye.z};
    if(moved>Math.max(.16,dt*7)){origin=null;age=0;travel=0;return;}
    travel=Math.min(1.4,travel+moved);
    if(origin && (age+=dt)>=lifetime)origin=null;
    if(!origin && moved>.001 && travel>=.65){
      origin=nearest(eye);
      if(origin){age=0;travel=0;}
    }
    if(!origin)return;
    const envelope=(1-age/lifetime)*Math.min(strength,1);
    for(const p of origin.strip){
      const front=Math.abs(p.distance-origin.distance)-age*2.1;
      const wave=Math.max(0,1-Math.abs(front)/.55)*envelope;
      if(!wave)continue;
      const i=p.index*3;
      const peak=Math.max(frame.rgb[i],frame.rgb[i+1],frame.rgb[i+2]);
      if(!peak)continue;
      const gain=1+Math.min(255/peak-1,2.5*wave);
      for(let c=0;c<3;c++)frame.rgb[i+c]=Math.round(frame.rgb[i+c]*gain);
    }
  }
  return {reset,apply};
}
