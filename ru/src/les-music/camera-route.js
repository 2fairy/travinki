import {queryWalk} from '../les-v2/spatial.js';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

// Use a small camera body at the actual lens height. Test the whole displacement:
// a clear endpoint alone can still be on the other side of a trunk.
export function clearCameraMove(index,ground,from,to,clearance=.15){
  const distance=Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z);
  const steps=Math.max(1,Math.ceil(distance/.22));
  let last=from;
  for(let i=1;i<=steps;i++){
    const t=i/steps,x=from.x+(to.x-from.x)*t,z=from.z+(to.z-from.z)*t;
    const y=Math.max(ground(x,z)+clearance,from.y+(to.y-from.y)*t);
    if(!queryWalk(index,{x,y:y-.08,z},{radius:.20,height:.18}).ok)break;
    last={x,y,z};
  }
  return last;
}

export function createRouteVariation(seed,saved={}){
  let state=seed>>>0;
  function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;}
  // Distinct, slow periods prevent two consecutive laps from tracing the same curve.
  const phaseA=random()*2*Math.PI,phaseB=random()*2*Math.PI;
  const rateA=.07+.07*random(),rateB=.035+.06*random(),span=.65+.9*random();
  const handedness=random()<.5?-1:1;
  let {side=0,lift=0,reach=0,aim=0,pulse=0,serial=null,voice=0,pinch=0,
    flow=handedness,heading=handedness,flowSerial=null}=saved;
  const tempo=.84+random()*.28;
  return {
    seed,
    snapshot(){return {side,lift,reach,aim,pulse,serial,voice,pinch,flow,heading,flowSerial};},
    advance(dt,{seconds,interactive,gesture,energy,reduced}){
      if(reduced)return 1;
      let target=handedness*tempo*(1+.16*Math.sin(phaseB+seconds*rateB));
      if(interactive){
        if(gesture && gesture.serial!==flowSerial){
          flowSerial=gesture.serial;
          if(gesture.kind==='chord')heading=gesture.x<0?-1:1;
          else if(gesture.kind==='cross' && Math.abs(gesture.x)>.55)heading=Math.sign(gesture.x);
        }
        target=heading*(.55+.30*((gesture?.y??0)+1)/2+.48*clamp(energy,0,1));
      }else{flowSerial=null;heading=handedness;}
      flow+=(target-flow)*(-Math.expm1(-dt/1.4));
      return flow;
    },
    apply(base,{seconds,dt,ground,index,mode,gesture,interactive=false,energy=0,reduced=false}){
      const a=Math.sin(phaseA+seconds*rateA),b=Math.sin(phaseB+seconds*rateB);
      const p=base.position,q=base.target,dx=q.x-p.x,dz=q.z-p.z;
      const len=Math.max(.001,Math.hypot(dx,dz)),fx=dx/len,fz=dz/len;
      const walk=mode==='walk',intro=Math.min(1,seconds/5);
      const gain=reduced?0:interactive?1:intro;
      let nextSide=gain*span*(a+.35*b),nextLift=walk?0:gain*(.45+.36*b+.25*a);
      let nextReach=gain*.8*b,nextAim=0;
      if(!interactive && !walk){
        const heightWave=.5+.5*Math.sin(phaseB+seconds*(rateA+.21));
        nextLift+=gain*(mode==='sky'?2.8:1.45)*heightWave;
      }
      if(interactive){
        if(gesture && gesture.serial!==serial){
          serial=gesture.serial;
          // A chord opens the orbit; crossing pads bends the arc toward the phrase.
          voice=gesture.kind==='chord'?handedness:gesture.kind==='cross'?-handedness:gesture.x;
          if(gesture.kind==='pinch')pinch=clamp(gesture.zoom,-1,1);
        }
        const x=gesture?.x??0,y=gesture?.y??0;
        pulse+=(clamp(energy,0,1)-pulse)*(-Math.expm1(-dt/.85));
        nextSide=gain*(1.15*a+1.1*x+voice*(.35+pulse));
        nextReach=gain*(.65*b+pinch*.95+pulse*.5);
        nextLift=gain*(.65+.55*b+y*.65+pulse*.65);
        nextAim=gain*x*Math.min(1.4,len*.14);
      }else{serial=null;pinch=0;voice=0;pulse=0;}
      const smooth=-Math.expm1(-dt/.85);
      side+=(nextSide-side)*smooth;lift+=(nextLift-lift)*smooth;
      reach+=(nextReach-reach)*smooth;aim+=(nextAim-aim)*smooth;
      const x=p.x-fz*side+fx*reach,z=p.z+fx*side+fz*reach;
      const height=Math.max(walk?1.8:.2,p.y-ground(p.x,p.z)+lift);
      const desired={x,y:ground(x,z)+height,z};
      const safe=clearCameraMove(index,ground,p,desired,walk?1.8:.15);
      return {position:safe,target:{x:q.x-fz*aim,y:q.y,z:q.z+fx*aim},fov:base.fov};
    }
  };
}

// Reframe around the midpoint of the pinch. Keeping the rail position intact
// makes repeated zooms reversible even underneath a low canopy.
export function createPinchLens(){
  let wanted=1,amount=1,x=0,y=0,focusX=0,focusY=0;
  return {
    get zoom(){return wanted;},
    set(scale,cx,cy){wanted=clamp(scale,.78,1.85);x=clamp(cx,-1,1);y=clamp(cy,-1,1);},
    reset(){wanted=amount=1;x=y=focusX=focusY=0;},
    apply(pose,dt,aspect){
      const k=-Math.expm1(-dt/.22);
      amount+=(wanted-amount)*k;focusX+=(x-focusX)*k;focusY+=(y-focusY)*k;
      if(Math.abs(amount-1)<.0001)return pose;
      const eye=pose.position,target=pose.target;
      const dx=target.x-eye.x,dy=target.y-eye.y,dz=target.z-eye.z;
      const dist=Math.hypot(dx,dy,dz),h=Math.hypot(dx,dz);
      if(h<1e-6 || dist<1e-6)return pose;
      const tan=Math.tan(pose.fov*Math.PI/360);
      const offset=tan*dist*(1-1/amount),right=focusX*aspect*offset,up=focusY*offset;
      return {position:eye,target:{
        x:target.x-dz/h*right-dx/h*dy/dist*up,
        y:target.y+h/dist*up,
        z:target.z+dx/h*right-dz/h*dy/dist*up
      },fov:2*Math.atan(tan/amount)*180/Math.PI};
    }
  };
}
