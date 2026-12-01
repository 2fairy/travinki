export function installMenuHints(panel){
  const hint=document.createElement('div');
  hint.className='menu-hint';hint.hidden=true;hint.setAttribute('aria-hidden','true');
  panel.append(hint);
  let active,timer;
  function hide(){clearTimeout(timer);active=null;hint.hidden=true;}
  function show(event){
    const item=event.target.closest('[data-hint],button[title],input[title]');
    if(!item || !panel.contains(item)){hide();return;}
    const content=item.dataset.hint || item.title;
    if(!content)return;
    hide();active=item;hint.textContent=content;hint.hidden=false;
    const anchor=item.getBoundingClientRect(),box=hint.getBoundingClientRect(),bounds=panel.getBoundingClientRect();
    const x=Math.max(6,Math.min(bounds.width-box.width-6,anchor.left-bounds.left+(anchor.width-box.width)/2));
    const below=anchor.bottom-bounds.top+4;
    hint.style.left=x+'px';
    hint.style.top=(below+box.height<bounds.height?below:Math.max(4,anchor.top-bounds.top-box.height-4))+'px';
    if(event.type==='click' && matchMedia('(hover:none)').matches)timer=setTimeout(hide,3500);
  }
  for(const type of ['focusin','pointerover','click'])panel.addEventListener(type,show);
  panel.addEventListener('focusout',hide);
  panel.addEventListener('pointerout',event=>{if(!active?.contains(event.relatedTarget))hide();});
  panel.addEventListener('keydown',event=>{
    if(event.key==='Escape' && !hint.hidden){event.preventDefault();hide();}
  });
  panel.addEventListener('toggle',hide);panel.addEventListener('scroll',hide,true);
}
