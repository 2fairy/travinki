const flightPaces={
  calm:{travel:1,visits:2,shots:1},
  lively:{travel:1.24,visits:5,shots:1.25},
  energetic:{travel:1.58,visits:8,shots:1.55},
};
export function flightPace(intensity){
  return flightPaces[intensity]??flightPaces.lively;
}

// Linear cruise between two symmetric acceleration ramps.
export function passageDistance(length,progress){
  const u=Math.min(1,Math.max(0,progress)),ramp=.16;
  if(u<ramp)return length*u*u/(2*ramp*(1-ramp));
  if(u>1-ramp)return length*(1-(1-u)**2/(2*ramp*(1-ramp)));
  return length*(u-ramp/2)/(1-ramp);
}

export function passageDuration(length,reduced=false){
  return Math.max(2,length/(reduced?1.3:1.85));
}

const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
function blendPoint(a,b,t){
  return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t)};
}
export function blendPose(a,b,t){
  return {position:blendPoint(a.position,b.position,t),target:blendPoint(a.target,b.target,t),fov:mix(a.fov,b.fov,t)};
}

// Route keyframes are spaced by the author, not by travel distance.
export function paceRoute(route){
  const segments=240,distances=[0];
  let previous=route(0).position;
  for(let i=1;i<=segments;i++){
    const position=route(i/segments).position;
    distances.push(distances[i-1]+Math.hypot(position.x-previous.x,position.z-previous.z));
    previous=position;
  }
  return phase=>{
    const d=(phase-Math.floor(phase))*distances[segments];
    let low=0,high=segments;
    while(high-low>1){
      const mid=(low+high)>>1;
      if(distances[mid]<=d)low=mid;else high=mid;
    }
    return route((low+(d-distances[low])/Math.max(1e-8,distances[high]-distances[low]))/segments);
  };
}

// The pine clearing's reference track encircles a single trunk. Use its near
// side as a reversible tracking shot, easing to rest at both ends.
export function clearingPhase(id,phase){
  return id==='WR-06' ? .14*(1-Math.cos(2*Math.PI*phase)) : phase;
}

export function followPose(previous,desired,dt,travelling=false,softness=0){
  const smoothing=-Math.expm1(-dt/(.36+.34*softness));
  const next=blendPose(previous,desired,smoothing);
  if(!travelling){
    // A manual change from a close insert can put the next eye several metres away.
    const step=Math.hypot(next.position.x-previous.position.x,next.position.z-previous.position.z);
    const fraction=Math.min(1,3*dt/Math.max(1e-8,step));
    next.position.x=mix(previous.position.x,next.position.x,fraction);
    next.position.z=mix(previous.position.z,next.position.z,fraction);
    const rise=next.position.y-previous.position.y;
    next.position.y=previous.position.y+Math.max(-1.25*dt,Math.min(1.25*dt,rise));
  }
  // Aim from the displayed eye, including during a transition between two routes.
  const dx=desired.target.x-next.position.x,dz=desired.target.z-next.position.z;
  const before=Math.hypot(previous.target.x-previous.position.x,previous.target.z-previous.position.z);
  const radius=mix(before,Math.hypot(dx,dz),smoothing);
  const yaw=Math.atan2(previous.target.x-previous.position.x,previous.target.z-previous.position.z);
  const difference=Math.atan2(dx,dz)-yaw;
  const turn=Math.atan2(Math.sin(difference),Math.cos(difference));
  const distance=Math.hypot(next.position.x-previous.position.x,next.position.z-previous.position.z);
  // Near a strand, a small sideways step needs more parallax correction than in a wide shot.
  const limit=Math.min((travelling?1.1:.65)*dt,distance*(.45+2/Math.max(.22,radius)));
  const heading=yaw+Math.max(-limit,Math.min(limit,turn*smoothing));
  next.target.x=next.position.x+radius*Math.sin(heading);
  next.target.z=next.position.z+radius*Math.cos(heading);
  next.target.y=mix(previous.target.y,desired.target.y,smoothing);
  return next;
}

export function walkingMix(mode,seconds){
  if(mode==='walk')return 1;
  if(mode!=='auto')return 0;
  const t=seconds%100;
  return ease(Math.min(1,Math.max(0,(t-10)/8),Math.max(0,(62-t)/8)));
}

// Follow the authored horizontal track. Vary altitude continuously above its terrain.
export function flightPose(wide,close,ground,phase,mode,flightSeconds=0,guide=null){
  const angle=phase*Math.PI*2,wave=(1-Math.cos(angle))/2;
  const high=mode==='sky'?1:0;
  const eye={...wide.position},target={...wide.target};
  eye.y+=high*(3.7+.7*Math.sin(angle));
  let result={position:eye,target,fov:wide.fov+high*5};
  if(mode==='auto' || mode==='walk'){
    // Open above the clearing, then descend along the same track.
    const walking=walkingMix(mode,flightSeconds);
    const floor=ground(eye.x,eye.z);
    const opening=mode==='auto'?1-ease(Math.min(1,Math.max(0,(flightSeconds-5)/11))):0;
    eye.y=mix(Math.max(floor+2.4,eye.y+.65),floor+1.8,walking)+3.3*opening;
    // Keep the visible installation as the subject even when the path turns away.
    target.y=mix(target.y,ground(target.x,target.z)+.24,walking);
  }
  if(mode==='auto' && guide){
    const progress=ease(Math.min(1,flightSeconds/28));
    const weight=1-ease(Math.min(1,Math.max(0,(flightSeconds-26)/10)));
    const subject=blendPoint(guide.from,guide.to,progress);
    subject.y=ground(subject.x,subject.z)+.18;
    result.target=subject;
    eye.y+=guide.lift*weight;
  }
  if(mode==='fibres' && close){
    const dx=close.target.x-close.position.x,dz=close.target.z-close.position.z;
    const len=Math.hypot(dx,dz)||1;
    const side=.31*Math.sin(angle),along=.12*Math.cos(angle);
    const x=close.position.x+(dz*side+dx*along)/len,z=close.position.z+(-dx*side+dz*along)/len;
    const y=ground(x,z)+.15+.055*wave;
    const near={position:{x,y,z},target:{x:close.target.x+.18*dz/len,y:close.target.y+.09,z:close.target.z-.18*dx/len},fov:49};
    result=near;
  }
  result.position.y=Math.max(result.position.y,ground(result.position.x,result.position.z)+.12);
  return result;
}


// Offset in vertical FOV degrees. Close shots retain a narrower range than aerial shots.
export function musicLens(previous,signal,sensitivity,height,dt){
  const level=signal ? Math.min(1,signal.energy*.75+signal.bass*.40) : 0;
  const range=mix(2,7,ease(Math.min(1,Math.max(0,height/4))));
  const goal=range*level*sensitivity/100;
  const seconds=goal>previous ? .65 : 1.65;
  return mix(previous,goal,-Math.expm1(-dt/seconds));
}

// Ease the target in camera-relative coordinates so the same pad stays on
// the same side of the frame as the route turns.
export function createTouchCamera(){
  let sideways=0,vertical=0,yawOffset=0,pitchOffset=0,contact=null,lastSerial=null,weight=0;
  return {
    reset(){sideways=vertical=yawOffset=pitchOffset=weight=0;contact=lastSerial=null;},
    apply(pose,direction,strength,dt,gesture=null,reduced=false){
      if(gesture && gesture.serial!==lastSerial){
        lastSerial=gesture.serial;
        const hit=gesture.target;
        if(hit && [hit.x,hit.y,hit.z].every(Number.isFinite)){contact={...hit};weight=1;}
      }
      if(contact){
        const p=pose.position,q=pose.target;
        const yaw=Math.atan2(q.x-p.x,q.z-p.z);
        const pitch=Math.atan2(q.y-p.y,Math.hypot(q.x-p.x,q.z-p.z));
        const delta=Math.atan2(contact.x-p.x,contact.z-p.z)-yaw;
        const targetPitch=Math.atan2(contact.y-p.y,Math.hypot(contact.x-p.x,contact.z-p.z));
        const gain=reduced ? .18 : 1;
        const approach=-Math.expm1(-dt/.13);
        yawOffset+=(Math.max(-.52,Math.min(.52,Math.atan2(Math.sin(delta),Math.cos(delta))))*weight*gain-yawOffset)*approach;
        pitchOffset+=(Math.max(-.36,Math.min(.36,targetPitch-pitch))*weight*gain-pitchOffset)*approach;
        weight*=Math.exp(-dt/.7);
        if(weight>.002 || Math.abs(yawOffset)+Math.abs(pitchOffset)>.002){
          const r=Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z),angle=Math.max(-1.48,Math.min(1.48,pitch+pitchOffset));
          const h=r*Math.cos(angle);
          return {...pose,target:{x:p.x+h*Math.sin(yaw+yawOffset),y:p.y+r*Math.sin(angle),z:p.z+h*Math.cos(yaw+yawOffset)}};
        }
        contact=null;yawOffset=pitchOffset=0;
      }
      if(reduced)return pose;
      const ease=-Math.expm1(-dt/.25);
      sideways+=(direction.x*strength*.55-sideways)*ease;
      vertical+=(direction.y*strength*.32-vertical)*ease;
      const target={...pose.target};
      const dx=target.x-pose.position.x,dz=target.z-pose.position.z;
      const distance=Math.hypot(dx,dz)||1;
      target.x-=dz/distance*sideways;
      target.z+=dx/distance*sideways;
      target.y+=vertical;
      return {...pose,target};
    }
  };
}
