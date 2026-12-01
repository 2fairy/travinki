// The field has three instruments of control: cross a cell, stretch a pair,
// or place a third finger for a chord. Only cell/interval crossings make notes.
export function bindMantraGestures(grid,{note,hold}){
  const hands=new Map();
  let initialSpan=0,lastPitchStep=0,lastPinchNote=-Infinity;
  const clamp=n=>Math.max(0,Math.min(.999999,n));
  function point(event){
    const bounds=grid.getBoundingClientRect();
    return {x:clamp((event.clientX-bounds.left)/bounds.width),y:clamp((event.clientY-bounds.top)/bounds.height)};
  }
  function cell(p,offset=0){
    const rows=Number(grid.dataset.rows),cols=Number(grid.dataset.cols);
    const col=Math.max(0,Math.min(cols-1,Math.floor(p.x*cols)+offset));
    return grid.children[Math.floor(p.y*rows)*cols+col];
  }
  function span(){
    const [a,b]=hands.values();
    return Math.max(12,Math.hypot((a.x-b.x)*grid.clientWidth,(a.y-b.y)*grid.clientHeight));
  }
  function centre(){
    const all=[...hands.values()];
    return {x:all.reduce((v,p)=>v+p.x,0)/all.length,y:all.reduce((v,p)=>v+p.y,0)/all.length};
  }
  function cancelHolds(){for(const hand of hands.values())clearTimeout(hand.timer);}
  function release(e){
    const hand=hands.get(e.pointerId);if(!hand)return;
    clearTimeout(hand.timer);hands.delete(e.pointerId);
    if(hands.size===2){initialSpan=span();lastPitchStep=0;}
  }
  grid.addEventListener('pointerdown',e=>{
    if(e.button!==0 || hands.size>=3 || !e.target.closest('button'))return;
    const p=point(e),pad=cell(p),hand={...p,pad,start:p,last:performance.now()};
    hands.set(e.pointerId,hand);grid.setPointerCapture(e.pointerId);
    const count=hands.size;
    if(count===1){
      const at=note(pad,'tap',0,p);
      hand.timer=setTimeout(()=>hold(pad,at),550);
    }else{
      cancelHolds();
      if(count===2){
        initialSpan=span();lastPitchStep=0;lastPinchNote=-Infinity;
        note(pad,'tap',0,p);
      }else{
        const pads=new Map([...hands.values()].map(h=>[cell(h),h]));
        let i=0;for(const [voice,point] of pads)note(voice,'chord',.026*i++,point);
      }
    }
  });
  grid.addEventListener('pointermove',e=>{
    const hand=hands.get(e.pointerId);if(!hand)return;
    Object.assign(hand,point(e));
    const p={x:hand.x,y:hand.y},now=performance.now();
    if(hands.size===1){
      if(Math.hypot((hand.start.x-p.x)*grid.clientWidth,(hand.start.y-p.y)*grid.clientHeight)>9)clearTimeout(hand.timer);
      const next=cell(p);
      if(next!==hand.pad && now-hand.last>=60){
        hand.pad=next;hand.last=now;note(next,'cross',0,p);
      }
    }else if(hands.size===2){
      const midpoint=centre(),zoom=Math.max(-1,Math.min(1,Math.log2(span()/initialSpan)));
      const steps=zoom*4;
      if(Math.abs(steps-lastPitchStep)>=.85 && now-lastPinchNote>=140){
        lastPitchStep=Math.round(steps);lastPinchNote=now;
        note(cell(midpoint,lastPitchStep),'pinch',0,midpoint);
      }
    }
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])grid.addEventListener(event,release);
  grid.oncontextmenu=e=>e.preventDefault();
  return ()=>{cancelHolds();hands.clear();};
}
