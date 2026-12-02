// Each destination keeps its electrical order, even when two strips differ in length.
export function createLineMap(site){
  const indices=new Map();
  site.registry.forEach((point,i)=>{
    if(!point.stripId || point.status!=='used' || !point.position)return;
    if(!indices.has(point.stripId))indices.set(point.stripId,[]);
    indices.get(point.stripId).push(i);
  });
  const lines=[];
  for(const object of site.local.objects)for(const strip of object.strips){
    const id=strip.stripId??strip.id,pixels=indices.get(id);
    if(!pixels)continue;
    pixels.sort((a,b)=>site.registry[a].address-site.registry[b].address);
    lines.push({id,name:strip.name||id,pixels});
  }
  let moves=[],rgbCopy,profileCopy;
  const identity=()=>lines.map((_,i)=>i);
  let order=identity();
  function restore(value){
    order=Array.isArray(value)&&value.length===lines.length&&new Set(value).size===lines.length&&
      value.every(i=>Number.isInteger(i)&&i>=0&&i<lines.length)?value.slice():identity();
    moves=[];
    order.forEach((source,destination)=>{
      if(source===destination)return;
      const from=lines[source].pixels,to=lines[destination].pixels;
      to.forEach((index,i)=>moves.push([index,from[Math.round(i*(from.length-1)/Math.max(1,to.length-1))]]));
    });
  }
  return {lines,restore,get order(){return order;},
    swap(a,b){const next=order.slice();[next[a],next[b]]=[next[b],next[a]];restore(next);},
    routeMask(mask){
      if(!moves.length)return;
      const source=mask.slice(site.offset,site.offset+site.registry.length);
      for(const [to,from] of moves)mask[site.offset+to]=source[from];
    },
    apply(rgb,profile){
      if(!moves.length)return;
      const start=site.offset,end=start+site.registry.length;
      rgbCopy??=new Uint8Array(site.registry.length*3);profileCopy??=new Float32Array(site.registry.length*4);
      rgbCopy.set(rgb.subarray(start*3,end*3));profileCopy.set(profile.subarray(start*4,end*4));
      for(const [to,from] of moves){
        for(let c=0;c<3;c++)rgb[(start+to)*3+c]=rgbCopy[from*3+c];
        for(let c=0;c<4;c++)profile[(start+to)*4+c]=profileCopy[from*4+c];
      }
    }};
}

// Keep existing shows' saved strip routing independent of the read-only analyser.
export function createSavedLineRouting(){
  const maps=new Map(),storage='les-line-routing-v1';
  let saved={};
  try{
    const previous=JSON.parse(localStorage.getItem(storage));
    if(previous&&typeof previous==='object'&&!Array.isArray(previous))saved=previous;
  }catch{}
  function persist(){try{localStorage.setItem(storage,JSON.stringify(saved));}catch{}}
  return {
    load(site){
      if(maps.has(site.id))return;
      const map=createLineMap(site);
      map.restore(saved[site.id]);
      maps.set(site.id,map);
    },
    apply(rgb,profile){for(const map of maps.values())map.apply(rgb,profile);},
    routeMask(mask){for(const map of maps.values())map.routeMask(mask);},
    get saved(){return saved;},
    restore(value){
      saved=value||{};
      for(const [id,map] of maps)map.restore(saved[id]);
      persist();
    }
  };
}

export function createFrequencyScope({toggle,panel,close,caption,list,level,keys,destination,voiceAtBand,swap,locked,edges,onFocusBand}){
  const help=document.getElementById('scope-help'),hint='Выберите эффект справа или перетащите частоту на другую строку.';
  const descriptions={
    bank:'Усиливает волну света поперёк поляны.',ribbon:'Проявляет светящуюся линию вдоль волокон.',
    spark:'Добавляет короткие искры на волокнах.',crest:'Усиливает передний край светового импульса.',
    width:'Расширяет световую волну.',hue:'Сдвигает оттенок светящихся волокон.',
    tree:'Усиливает искры рядом с деревьями.',sky:'Поднимает яркость леса.',tint:'Меняет тон неба.',
    travel:'Приближает камеру к её цели.',lift:'Приподнимает камеру.',lens:'Сужает угол обзора.'
  };
  let selected=null,dragged=null;
  function select(index){
    if(index===selected)return;
    selected=index;
    list.classList.toggle('isolating',index!==null);
    bars.forEach(({row},i)=>row.classList.toggle('selected',i===index));
    onFocusBand(index);
  }
  const format=value=>String(value).replace('.',',');
  const bars=edges.slice(1).map((upper,i)=>{
    const row=document.createElement('div'),label=document.createElement('span');
    const track=document.createElement('div'),fill=document.createElement('i');
    const unit=edges[i]>=1000?1000:1;
    label.textContent=format(edges[i]/unit)+'–'+format(upper/unit)+(unit===1?' Гц':' кГц');
    row.tabIndex=0;label.draggable=true;row.draggable=true;
    row.ondragstart=e=>{
      if(locked()){e.preventDefault();return;}
      dragged=i;e.dataTransfer.setData('text/plain',String(i));e.dataTransfer.effectAllowed='move';
    };
    row.ondragover=e=>{if(dragged!==null&&!locked())e.preventDefault();};
    row.ondrop=e=>{e.preventDefault();if(dragged!==null&&!locked())swap(dragged,i);dragged=null;};
    row.ondragend=()=>{dragged=null;};
    row.onpointerenter=e=>{if(e.pointerType!=='touch')select(i);};
    row.onpointerleave=e=>{if(e.pointerType!=='touch')select(null);};
    row.onpointerdown=e=>{if(e.pointerType==='touch'&&!e.target.closest('select')){e.preventDefault();select(selected===i?null:i);}};
    row.onfocus=()=>select(i);row.onblur=()=>select(null);
    track.className='scope-track';
    const target=document.createElement('select');target.className='scope-target';
    target.setAttribute('aria-label',label.textContent);
    for(const [key,name] of keys)target.add(new Option(name,key));
    target.onfocus=()=>select(i);target.onblur=()=>select(null);
    target.onchange=()=>{
      const other=bars.findIndex((_,j)=>destination(j)===target.value);
      if(other>=0)swap(i,other);
    };
    const voice=document.createElement('small');voice.className='scope-voice';
    track.append(fill);row.append(label,voice,track,target);list.append(row);
    return {row,fill,target,voice};

  });
  toggle.onclick=()=>{
    for(const popup of document.querySelectorAll(':popover-open'))popup.hidePopover();
    panel.showModal();
    toggle.setAttribute('aria-expanded','true');
  };
  close.onclick=()=>panel.close();
  panel.addEventListener('close',()=>{
    dragged=null;select(null);
    toggle.setAttribute('aria-expanded','false');
    toggle.focus({preventScroll:true});
  });
  return (frame,now,name)=>{
    if(!panel.open)return;
    if(caption.dataset.source!==name){caption.dataset.source=name;caption.textContent=name;}
    const detail=selected===null?hint:descriptions[destination(selected)];
    if(help.dataset.detail!==detail){help.dataset.detail=detail;help.textContent=detail;}

    const db=frame?.rawRms>0?Math.round(20*Math.log10(frame.rawRms)):'−∞';
    const reading=db+' дБFS';
    if(level.dataset.reading!==reading){level.dataset.reading=reading;level.textContent=reading;}
    bars.forEach(({fill,target,voice},i)=>{
      const name=destination(i);
      if(target.value!==name)target.value=name;
      target.disabled=locked();
      const sound=voiceAtBand(i);if(voice.dataset.sound!==sound){voice.dataset.sound=sound;voice.textContent=sound;}
      fill.style.transform='scaleX('+Math.sqrt(Math.min(1,Math.max(0,frame?.bands[i]||0)))+')';
    });
  };
}
