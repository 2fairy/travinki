// One finger is owned by steering/orbit. Once two touch, keep that interaction
// suspended until both leave, including when the OS cancels one contact.
export function bindSceneGestures(canvas,{mode,zoom,setZoom,flightZoom=()=>1,setFlightZoom,travel}){
  const points=new Map();
  let pair=null,locked=false;
  function sample(){
    const [a,b]=points.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function record(e){points.set(e.pointerId,{x:e.clientX,y:e.clientY});}
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch')return;
    record(e);
    canvas.setPointerCapture(e.pointerId);
    if(points.size===2 && !locked){
      locked=true;
      pair={...sample(),mode:mode(),zoom:zoom(),flightZoom:flightZoom(),pinching:false,time:e.timeStamp};
    }else if(points.size>2)pair=null;
  },true);
  function track(e){
    if(!points.has(e.pointerId))return;
    record(e);
    if(!pair)return;
    if(pair.mode!==mode()){pair=null;return;}
    const current=sample();
    if(pair.mode==='orbit' && pair.span>8)setZoom(pair.zoom*current.span/pair.span);
    if(pair.mode==='travel' && pair.span>8){
      const ratio=current.span/pair.span;
      if(Math.abs(Math.log(Math.max(.01,ratio)))>.10)pair.pinching=true;
      if(pair.pinching && setFlightZoom){
        const rect=canvas.getBoundingClientRect();
        setFlightZoom(pair.flightZoom*ratio,2*(current.x-rect.left)/rect.width-1,1-2*(current.y-rect.top)/rect.height);
      }else if(!pair.pinching && Math.abs(current.y-pair.y)>42)pair=null;
    }
  }
  canvas.addEventListener('pointermove',track,true);
  function finish(e){
    if(!points.has(e.pointerId))return;
    let step=0;
    if(e.type==='pointerup' && pair){
      track(e);
      if(pair?.mode==='travel' && !pair.pinching){
        const dx=sample().x-pair.x,distance=Math.abs(dx),width=canvas.clientWidth;
        if(distance>Math.min(115,width*.22) || (distance>38 && distance/Math.max(1,e.timeStamp-pair.time)>.48))step=dx<0?1:-1;
      }
    }
    pair=null;points.delete(e.pointerId);
    if(!points.size)locked=false;
    if(step)travel(step);
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,finish,true);
  function clear(){pair=null;points.clear();locked=false;}
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
  return ()=>locked;
}
