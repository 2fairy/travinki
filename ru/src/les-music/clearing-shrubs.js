// Site-specific understory in the gaps around the installation. These low
// decorative plants are rendered separately from the solid trunk/camera index.
export function clearingShrubs(world){
  const result=[];
  let seed=54751;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const lights=new Set(),walk=new Set(),wood=new Set();
  const key=(x,z)=>Math.floor(x*2)+','+Math.floor(z*2);
  const reserve=(set,x,z,r)=>{for(let a=Math.floor((x-r)*2);a<=Math.floor((x+r)*2);a++)
    for(let b=Math.floor((z-r)*2);b<=Math.floor((z+r)*2);b++)set.add(a+','+b);};
  for(const s of world.sites.values()){
    for(const p of s.registry)if(p.position)reserve(lights,p.position.x,p.position.z,1.15);
    for(let i=0;i<96;i++){const p=s.route(i/96).position;reserve(walk,p.x,p.z,1.2);}
  }
  for(const d of world.descriptors)if(/^[TWS]/.test(d.familyId))reserve(wood,d.x,d.z,.7*(d.scale??1));
  for(const s of world.sites.values()){
    const points=s.registry.filter(p=>p.position).map(p=>p.position);
    const center=points.reduce((c,p)=>[c[0]+p.x/points.length,c[1]+p.z/points.length],[0,0]);
    for(const [family,scale,count] of [['S01',.48,7],['S05',.90,4],['S02',1.18,3]]){
      let placed=0;
      for(let k=0;k<200 && placed<count;k++){
        const anchor=points[Math.floor(rand()*points.length)],angle=rand()*Math.PI*2,dist=2+rand()*5;
        const x=anchor.x+dist*Math.cos(angle),z=anchor.z+dist*Math.sin(angle),cell=key(x,z);
        if(lights.has(cell)||walk.has(cell)||wood.has(cell))continue;
        if(family==='S02' && Math.hypot(x-center[0],z-center[1])<5)continue;
        result.push({id:s.id+'-understory-'+family+'-'+placed++,familyId:family,x,z,y:world.ground(x,z),
          rotation:rand()*Math.PI*2,scale:scale*(.78+.4*rand())});
        reserve(wood,x,z,scale*.88);
      }
    }
  }
  return result;
}
