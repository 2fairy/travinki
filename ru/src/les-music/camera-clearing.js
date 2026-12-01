// A one-minute field-first camera score. All locations come from the installed
// addresses; the existing ribbon planner supplies obstacle-checked camera rails.
export const clearingTakes=Object.freeze([
  {family:'fibres',seconds:6.5},
  {family:'arc',seconds:7.5},
  {family:'walk',seconds:8},
  {family:'fibres',seconds:7},
  {family:'arc',seconds:8},
  {family:'sky',seconds:6.5},
  {family:'walk',seconds:8},
  {family:'arc',seconds:8.5},
]);

const families=['fibres','arc','walk','sky'];
const minute=clearingTakes.reduce((sum,take)=>sum+take.seconds,0);
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const ease=t=>t*t*(3-2*t);

function installationGroups(site){
  const groups=new Map();
  for(let i=0;i<site.registry.length;i++){
    const pixel=site.registry[i];
    if(pixel.status!=='used' || !pixel.position)continue;
    const key=(pixel.stripId??pixel.objectId??'field')+':'+Math.floor((pixel.address-1)/25);
    let group=groups.get(key);
    if(!group)groups.set(key,group={key,indices:[],points:[],centre:{x:0,y:0,z:0}});
    group.indices.push(i);group.points.push(pixel.position);
    for(const axis of ['x','y','z'])group.centre[axis]+=pixel.position[axis];
  }
  return [...groups.values()].map(group=>{
    for(const axis of ['x','y','z'])group.centre[axis]/=group.points.length;
    return group;
  });
}

function rankedGroups(groups,rgb,ordinal,previous){
  const ranked=[];
  const hasRGB=rgb && rgb.length>=3*Math.max(0,...groups.flatMap(g=>g.indices))+3;
  for(let i=0;i<groups.length;i++){
    const group=groups[i];
    let energy=0,peak=0,weight=0,x=0,y=0,z=0;
    if(hasRGB)for(let k=0;k<group.indices.length;k++){
      const index=3*group.indices[k];
      const light=Math.max(rgb[index],rgb[index+1],rgb[index+2])/255;
      energy+=light*light;peak=Math.max(peak,light);
      const w=light*light;weight+=w;
      x+=group.points[k].x*w;y+=group.points[k].y*w;z+=group.points[k].z*w;
    }
    const activity=group.indices.length ? .72*energy/group.indices.length+.28*peak*peak : 0;
    const gap=previous?Math.hypot(group.centre.x-previous.x,group.centre.z-previous.z):Infinity;
    const novelty=previous?1-.34*Math.exp(-gap*gap/9):1;
    const score=activity*novelty;
    ranked.push({group,anchor:weight>.0001?{x:x/weight,y:y/weight,z:z/weight}:group.centre,
      score,provisional:false});
  }
  ranked.sort((a,b)=>b.score-a.score || a.group.key.localeCompare(b.group.key));
  if(ranked[0]?.score>=.002)return ranked.filter(item=>item.score>=ranked[0].score*.35).slice(0,8);
  const group=groups[(ordinal*7)%groups.length];
  return [{group,anchor:group.centre,score:0,provisional:true}];
}

/**
 * @param {object} site music-world clearing with its local registry
 * @param {Function} ribbon existing createRibbonCoverage resolver
 * @param {Function} ground world terrain sampler (x,z) => y
 * @returns {{at:Function,reset:Function}} at(seconds, localRgb, {speed,smoothness,reducedMotion,shotSeconds})
 */
export function createClearingCamera(site,ribbon,ground){
  if(!site?.registry || typeof ribbon!=='function' || typeof ground!=='function')
    throw new TypeError('Expected clearing, ribbon resolver and terrain sampler');
  const groups=installationGroups(site),plans=new Map();
  if(!groups.length)throw new Error('Clearing has no installed addresses');
  function resolve(seconds,shotSeconds){
    const safe=Math.max(0,Number.isFinite(seconds)?seconds:0);
    if([6,12,18].includes(shotSeconds)){
      const ordinal=Math.floor(safe/shotSeconds),index=ordinal%clearingTakes.length;
      return {cycle:Math.floor(ordinal/clearingTakes.length),index,start:ordinal*shotSeconds,
        elapsed:safe-ordinal*shotSeconds,take:{family:clearingTakes[index].family,seconds:shotSeconds}};
    }
    const cycle=Math.floor(safe/minute),within=safe-cycle*minute;
    let start=0;
    for(let i=0;i<clearingTakes.length;i++){
      const end=start+clearingTakes[i].seconds;
      if(within<end || i===clearingTakes.length-1)return {cycle,index:i,start,elapsed:within-start,take:clearingTakes[i]};
      start=end;
    }
  }
  return {
    reset(){plans.clear();},
    at(seconds,rgb,{speed=1,smoothness=.75,reducedMotion=false,shotSeconds=0,familyShift=0}={}){
      const {cycle,index,start,elapsed,take}=resolve(seconds,shotSeconds);
      const ordinal=cycle*clearingTakes.length+index;
      const family=families[(families.indexOf(take.family)+familyShift)%families.length];
      const key=`${familyShift}:${shotSeconds}:${ordinal}`;
      let plan=plans.get(key);
      if(!plan || (plan.provisional && rgb?.some(value=>value>=12))){
        const previous=plans.get(`${familyShift}:${shotSeconds}:${ordinal-1}`)?.anchor;
        let selected,shot,anchor,best=-Infinity;
        for(const candidate of rankedGroups(groups,rgb,index,previous)){
          const point={...candidate.anchor,y:ground(candidate.anchor.x,candidate.anchor.z)+.17};
          const rail=ribbon(family,ordinal,point);
          const gaps=[0,.5,1].map(t=>{
            const target=rail.at(t).target;
            return Math.hypot(target.x-point.x,target.z-point.z);
          });
          // A bright knot at the edge of the opening frame is not useful if
          // the dolly immediately leaves it behind for the rest of the take.
          const gap=.3*gaps[0]+.4*gaps[1]+.3*gaps[2];
          const rank=candidate.provisional ? 1 : candidate.score*(.08+.92*Math.exp(-gap*gap/12.5));
          if(rank>best){best=rank;selected=candidate;shot=rail;anchor=point;}
        }
        plan={shot,anchor,group:selected.group.key,provisional:selected.provisional};
        plans.set(key,plan);
        while(plans.size>16)plans.delete(plans.keys().next().value);
      }
      const u=clamp(elapsed/take.seconds,0,1);
      const paced=clamp(u*clamp(speed,.5,1.6),0,1);
      const eased=paced+(ease(paced)-paced)*clamp(smoothness,0,1);
      const progress=reducedMotion ? .5 : eased;
      const pose=plan.shot.at(progress);
      return {...pose,family,take:index,group:plan.group,
        anchor:plan.anchor,progress,seconds:start+elapsed};
    }
  };
}
