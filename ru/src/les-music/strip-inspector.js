// Keep electrical address order inside each strip and group strips by the authored figure.
export function createStripInspector({canvas,list,detail,onEdit,multiTouch}){
  let groups=[],selected,angle=0,pitch=.5,zoom=1,drag,active=false,lastDraw=-Infinity,lastBytes=null;
  const rows=new Map();
  function select(group){
    lastBytes=null;lastDraw=-Infinity;zoom=1;selected=group;detail.hidden=!group;list.hidden=!!group;
    if(group){
      detail.querySelector('h3').textContent=group.name;
      detail.querySelector('.selected-rows').replaceChildren(...group.strips.map(strip=>rows.get(strip).canvas));
      onEdit(group);
    }else{
      for(const [strip,row] of rows)row.host.append(row.canvas);
    }
  }
  function load(project,registry){
    lastBytes=null;lastDraw=-Infinity;detail.querySelector('.selected-rows').replaceChildren();
    rows.clear();list.replaceChildren();selected=null;list.hidden=false;detail.hidden=true;
    const byId=new Map(),byName=new Map();
    registry.forEach((p,index)=>{
      if(!p.stripId || !p.position || p.status!=='used')return;
      if(!byId.has(p.stripId))byId.set(p.stripId,[]);
      byId.get(p.stripId).push(index);
    });
    for(const object of project.objects)for(const strip of object.strips){
      const id=strip.stripId??strip.id,indices=byId.get(id);if(!indices?.length)continue;
      indices.sort((a,b)=>registry[a].address-registry[b].address);
      if(!byName.has(strip.name))byName.set(strip.name,{name:strip.name,strips:[],points:[]});
      const g=byName.get(strip.name);g.strips.push(id);
      for(const i of indices)g.points.push(registry[i].position);
    }
    groups=[...byName.values()];
    for(const g of groups){
      const centre={x:0,y:0,z:0};
      for(const p of g.points)for(const axis of ['x','y','z'])centre[axis]+=p[axis]/g.points.length;
      g.centre=centre;g.radius=Math.max(1,...g.points.map(p=>Math.hypot(p.x-centre.x,p.z-centre.z)));
      const button=document.createElement('button');button.type='button';button.className='led-group';
      const label=document.createElement('span');label.textContent=g.name;button.append(label);
      for(const id of g.strips){
        const pixels=byId.get(id),c=document.createElement('canvas');
        c.width=Math.min(32,pixels.length);c.height=Math.ceil(pixels.length/c.width);c.setAttribute('aria-hidden','true');
        const ctx=c.getContext('2d'),image=ctx.createImageData(c.width,c.height);
        for(let i=3;i<pixels.length*4;i+=4)image.data[i]=255;
        rows.set(id,{canvas:c,ctx,image,pixels,host:button});button.append(c);
      }
      button.onclick=()=>select(g);list.append(button);
    }
  }
  function draw(bytes,now){
    if(!active || !bytes || bytes===lastBytes || now-lastDraw<75)return;
    lastBytes=bytes;
    lastDraw=now;
    for(const [id,row] of rows){
      if(selected && !selected.strips.includes(id))continue;
      row.pixels.forEach((p,i)=>{
        const offset=i*4;
        for(let k=0;k<3;k++)row.image.data[offset+k]=bytes[p*3+k];
      });
      row.ctx.putImageData(row.image,0,0);
    }
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!active || !selected || !e.isPrimary || e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(multiTouch()){drag=null;return;}
    if(!active || !drag || drag.id!==e.pointerId)return;
    angle-=(e.clientX-drag.x)*.015;
    pitch=Math.max(.16,Math.min(1.35,pitch+(e.clientY-drag.y)*.011));
    drag.x=e.clientX;drag.y=e.clientY;
  });
  for(const event of ['lostpointercapture','pointerup','pointercancel'])canvas.addEventListener(event,()=>{drag=null});
  return {load,draw,back:()=>select(null),get selected(){return selected;},
    get zoom(){return zoom;},setZoom(value){zoom=Math.max(.6,Math.min(3,value));},
    setActive(value){if(value && !active){lastDraw=-Infinity;lastBytes=null;}active=value;if(!value)drag=null;},
    pose(ground,aspect,visibleFraction,dt,auto){
      if(!selected)return null;
      if(active && !drag && !multiTouch() && auto)angle+=dt*.085;
      const fit=Math.max(.24,Math.min(1,aspect*visibleFraction));
      const distance=1.16*selected.radius/(Math.tan(Math.PI/6)*fit*zoom);
      const target={...selected.centre,y:selected.centre.y+.22};
      const x=target.x+distance*Math.cos(pitch)*Math.sin(angle),z=target.z+distance*Math.cos(pitch)*Math.cos(angle);
      return {target,position:{x,z,y:Math.max(ground(x,z)+.5,target.y+distance*Math.sin(pitch))},fov:54};
    }};
}
