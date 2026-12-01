import {queryWalk} from '../les-v2/spatial.js';

// Speaker positions belong to the installation. Selecting a camera destination
// never moves them. Reserve a small footprint alongside the corresponding line.
export function placeForestSpeakers(world){
  const speakers=[];
  const sockets=world.registry.filter(p=>p.status==='used' && p.position).map(p=>p.position);
  for(const site of world.sites.values()){
    site.speakerBanks=[false,false,false];
    const number=Number(site.id.slice(-2));
    const banks=number===1?[0,1,2]:[(number-2)%3];
    for(const bank of banks){
      const anchor=site.score.centres[bank];
      if(!anchor)continue;
      let placed=false;
      for(let ring=0;ring<12 && !placed;ring++){
        const radius=.85+.55*ring;
        for(let step=0;step<12;step++){
          const angle=bank*Math.PI*2/3+step*Math.PI/6;
          const x=anchor.x+radius*Math.cos(angle),z=anchor.z+radius*Math.sin(angle);
          const y=world.ground(x,z);
          if(!queryWalk(world.index,{x,y,z},{radius:.32,height:.75}).ok)continue;
          if(sockets.some(p=>(p.x-x)**2+(p.z-z)**2<.50**2))continue;
          if(speakers.some(p=>(p.x-x)**2+(p.z-z)**2<1.8**2))continue;
          speakers.push({site:site.id,bank,x,y:y+.38,z,yaw:Math.atan2(anchor.x-x,anchor.z-z)});
          site.speakerBanks[bank]=true;placed=true;break;
        }
      }
    }
  }
  return speakers;
}

// Approximate the energy of distributed loudspeakers without summing multiple
// full-volume copies of the score. Close cabinets dominate smoothly.
export function forestMix(speakers,seed,eye,target,rightAxis){
  const result=new Float32Array(21),weights=[0,0,0];
  const fx=target.x-eye.x,fy=target.y-eye.y,fz=target.z-eye.z;
  const h=Math.hypot(fx,fz)||1,f=Math.hypot(fx,fy,fz)||1;
  const rightward=rightAxis??{x:-fz/h,y:0,z:fx/h};
  for(const s of speakers){
    const group=(s.bank+3-seed%3)%3;
    const dx=s.x-eye.x,dy=s.y-eye.y,dz=s.z-eye.z;
    const distance=Math.max(.01,Math.hypot(dx,dy,dz));
    const pan=Math.max(-.97,Math.min(.97,(rightward.x*dx+rightward.y*dy+rightward.z*dz)/distance));
    const facing=Math.max(-1,Math.min(1,(fx*dx+fy*dy+fz*dz)/(f*distance)));
    const gain=1/(1+Math.max(0,distance-2)*.105);
    const weight=gain**4,energy=weight*gain*gain;
    weights[group]+=weight;
    const left=energy*(1-pan),right=energy*(1+pan);
    const front=.5+.47*facing,rear=1-front;
    result[group*2]+=left;result[group*2+1]+=right;
    const q=6+group*4;
    result[q]+=left*front;result[q+1]+=right*front;
    result[q+2]+=left*rear;result[q+3]+=right*rear;
    result[18+group]+=weight*(.20+.80*gain)*(.74+.26*facing);
  }
  for(let g=0;g<3;g++){
    if(!weights[g])continue;
    for(const index of [2*g,2*g+1,6+4*g,7+4*g,8+4*g,9+4*g])result[index]=Math.sqrt(result[index]/weights[g]);
    result[18+g]/=weights[g];
  }
  return result;
}
