// Only installed sockets enter the graph. Along a contour, travel time follows
// the cable. Between figures the front can jump at the closest sampled pair.
export function createAddressFront(points){
  const runs=new Map();
  for(let i=0;i<points.length;i++){
    const pixel=points[i].p,key=pixel.stripId??pixel.objectId;
    if(!runs.has(key))runs.set(key,[]);
    runs.get(key).push(i);
  }
  const edges=points.map(()=>[]),paths=[];
  const distance=(i,j)=>{
    const a=points[i].p.position,b=points[j].p.position;
    return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  };
  function connect(i,j,gap=0){
    const length=Math.max(.01,distance(i,j))+gap;
    edges[i].push([j,length,gap>0]);edges[j].push([i,length,gap>0]);
  }
  let lastIndex=-1,lastCount=0;
  for(const run of runs.values()){
    run.sort((a,b)=>points[a].p.address-points[b].p.address);
    const tag=points[run[0]].p.groups?.find(key=>key.startsWith('music-contour/'))?.split('/');
    const index=Number(tag?.[1]),count=Number(tag?.[2]);
    if(index>0 && index===lastIndex+1 && count===lastCount)paths.at(-1).push(...run);
    else paths.push(run);
    lastIndex=index;lastCount=count;
  }
  for(const path of paths)for(let i=1;i<path.length;i++)connect(path[i-1],path[i]);
  // Sparse sampling bounds setup cost on the phone. Always keep both ends.
  const samples=paths.map(path=>path.filter((_,i)=>i%10===0 || i===path.length-1));
  for(let a=0;a<samples.length;a++)for(let b=a+1;b<samples.length;b++){
    let closest=Infinity,from,to;
    for(const i of samples[a])for(const j of samples[b]){
      const d=distance(i,j);
      if(d<closest){closest=d;from=i;to=j;}
    }
    connect(from,to,.45);
  }
  const arrivals=new Float32Array(points.length);
  function start(index,variant=0,output=arrivals){
    if(!points.length)return output;
    output.fill(Infinity);output[index]=0;
    // Most vertices have two neighbours. The sorted frontier stays small.
    const queue=[[index,0]];
    while(queue.length){
      const [i,at]=queue.pop();
      if(at>output[i]+.0001)continue;
      for(const [j,weight,across] of edges[i]){
        // Let the neighbouring figure answer after the parent contour has begun.
        const t=Math.fround(at+weight+(across && variant===1?3:0));
        if(t>=output[j])continue;
        output[j]=t;
        let k=queue.length;
        while(k>0 && queue[k-1][1]<t)k--;
        queue.splice(k,0,[j,t]);
      }
    }
    const reach=output.reduce((max,t)=>Math.max(max,t),.01);
    for(let i=0;i<output.length;i++)output[i]/=reach;
    return output;
  }
  return {start};
}
