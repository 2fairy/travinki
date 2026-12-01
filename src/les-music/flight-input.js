// Steering is applied to the displayed pose only. The route keeps advancing underneath it.
export function bindFlightInput(canvas,inspect=()=>false){
  const keys=new Set();
  const directions=new Map([
    ['ArrowRight',[1,0]],['KeyD',[1,0]],['ArrowLeft',[-1,0]],['KeyA',[-1,0]],
    ['ArrowUp',[0,1]],['KeyW',[0,1]],['ArrowDown',[0,-1]],['KeyS',[0,-1]]
  ]);
  let aimX=0,aimY=0,linger=0;
  let drag=null,x=0,y=0;
  const clamp=value=>Math.max(-1,Math.min(1,value));
  function release(){
    keys.clear();
    if(drag && canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id);
    drag=null;
  }
  window.addEventListener('blur',release);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release();});
  document.addEventListener('focusin',event=>{
    if(event.target!==canvas)release();
  });
  window.addEventListener('keydown',event=>{
    const direction=directions.get(event.code);
    if(!direction || event.defaultPrevented ||
       event.metaKey || event.altKey || event.ctrlKey || document.querySelector('dialog[open],:popover-open'))return;
    if(event.target!==canvas && event.target!==document.body && !event.target.closest('.transport button,.scene-edge'))return;
    if(!keys.has(event.code)){
      // Register even taps that begin and end between two slow frames.
      aimX=clamp(aimX+.055*direction[0]);aimY=clamp(aimY+.055*direction[1]);
      linger=.32;
    }
    keys.add(event.code);
    event.preventDefault();
  });
  window.addEventListener('keyup',event=>keys.delete(event.code));
  canvas.addEventListener('pointerdown',event=>{
    if(inspect() || !event.isPrimary || event.button!==0 || drag)return;
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    drag={id:event.pointerId,sx:event.clientX,sy:event.clientY,x,y};
  });
  canvas.addEventListener('pointermove',event=>{
    if(inspect()){drag=null;return;}
    if(drag?.id!==event.pointerId)return;
    const reach=Math.min(canvas.clientWidth,canvas.clientHeight)*.36;
    x=clamp(drag.x+(drag.sx-event.clientX)/reach);
    y=clamp(drag.y+(event.clientY-drag.sy)/reach);
    aimX=x;aimY=y;linger=0;
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])
    canvas.addEventListener(name,event=>{if(drag?.id===event.pointerId)drag=null;});
  return (pose,dt)=>{
    if(!drag){
      if(keys.size){
        let horizontal=0,vertical=0;
        for(const code of keys){
          const [dx,dy]=directions.get(code);
          horizontal+=dx;vertical+=dy;
        }
        const span=Math.max(1,Math.hypot(horizontal,vertical));
        aimX=clamp(aimX+dt*1.55*horizontal/span);
        aimY=clamp(aimY+dt*1.55*vertical/span);
        linger=.32;
      }else if(linger>0)linger-=dt;
      else{
        const decay=Math.exp(-dt/.85);
        aimX*=decay;aimY*=decay;
      }
      const follow=-Math.expm1(-dt/.085);
      x+=(aimX-x)*follow;y+=(aimY-y)*follow;
    }
    if(Math.abs(x)+Math.abs(y)<.0001)return pose;
    const p=pose.position,t=pose.target,dx=t.x-p.x,dy=t.y-p.y,dz=t.z-p.z;
    const length=Math.hypot(dx,dy,dz);
    const yaw=Math.atan2(dx,-dz)+x*.62;
    const pitch=Math.max(-1.53,Math.min(1.53,Math.atan2(dy,Math.hypot(dx,dz))+y*.34));
    const horizontal=length*Math.cos(pitch);
    return {...pose,target:{x:p.x+Math.sin(yaw)*horizontal,y:p.y+Math.sin(pitch)*length,z:p.z-Math.cos(yaw)*horizontal}};
  };
}
