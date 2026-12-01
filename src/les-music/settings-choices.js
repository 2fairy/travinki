// Render choices inside the scrolling panel so a platform picker cannot dismiss it.
export function setupChoices(panel){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let expanded;
  function animateList(list,opening){
    const height=list.getBoundingClientRect().height;
    const folded={height:'0px',paddingBlock:'0px',opacity:0};
    const unfolded={height:height+'px',paddingBlock:'4px',opacity:1};
    list.style.overflow='clip';
    return list.animate(opening?[folded,unfolded]:[unfolded,folded],
      {duration:opening?190:130,easing:'cubic-bezier(.2,.7,.2,1)'});
  }
  function close(restoreFocus=false){
    if(!expanded)return;
    const {trigger,list}=expanded;
    expanded=null;
    list.inert=true;
    if(!reduced.matches && list.isConnected && list.getBoundingClientRect().height){
      animateList(list,false).finished.then(()=>list.remove(),()=>list.remove());
    }else list.remove();
    trigger.setAttribute('aria-expanded','false');
    if(restoreFocus)trigger.focus({preventScroll:true});
  }
  for(const select of panel.querySelectorAll('.setting select')){
    const label=select.parentElement,caption=label.querySelector('span');
    const row=document.createElement('div'),trigger=document.createElement('button');
    row.className='setting choice-row';
    label.replaceWith(row);
    row.append(caption,select,trigger);
    caption.id=select.id+'-caption';
    select.tabIndex=-1;
    select.setAttribute('aria-hidden','true');
    trigger.type='button';
    trigger.className='choice-trigger';
    trigger.setAttribute('aria-labelledby',caption.id);
    const value=document.createElement('span');
    value.className='sr';value.id=select.id+'-selection';row.append(value);
    const syncValue=()=>{value.textContent=select.selectedOptions[0]?.textContent??'';};
    syncValue();select.addEventListener('change',syncValue);
    trigger.addEventListener('focus',syncValue);
    trigger.setAttribute('aria-describedby',value.id);
    if(select.title)trigger.dataset.hint=select.title;
    trigger.setAttribute('aria-expanded','false');
    trigger.onclick=()=>{
      const same=expanded?.trigger===trigger;
      close();
      if(same || select.disabled)return;
      const list=document.createElement('div');
      list.className='choice-list';
      list.setAttribute('role','group');
      list.setAttribute('aria-labelledby',caption.id);
      for(const option of select.options){
        if(option.hidden)continue;
        const button=document.createElement('button');
        button.type='button';
        button.textContent=option.text;
        button.disabled=option.disabled;
        button.setAttribute('aria-pressed',String(option.selected));
        button.onclick=()=>{
          select.value=option.value;
          select.dispatchEvent(new Event('change',{bubbles:true}));
          close(true);
        };
        list.append(button);
      }
      row.after(list);
      expanded={trigger,list};
      if(!reduced.matches)animateList(list,true);
      trigger.setAttribute('aria-expanded','true');
      (list.querySelector('[aria-pressed=true]') ?? list.querySelector('button'))?.focus();
    };
    trigger.disabled=select.disabled;
    new MutationObserver(()=>{trigger.disabled=select.disabled;}).observe(select,{attributes:true,attributeFilter:['disabled']});
  }
  panel.addEventListener('keydown',event=>{
    if(expanded && expanded.list.contains(event.target) && ['ArrowUp','ArrowDown','Home','End'].includes(event.key)){
      const items=Array.from(expanded.list.querySelectorAll('button:enabled'));
      const index=items.indexOf(event.target);
      const next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;
      event.preventDefault();items[next]?.focus();return;
    }
    if(expanded && event.key==='Escape'){event.preventDefault();event.stopPropagation();close(true);}
  });
  panel.addEventListener('settingspagechange',()=>close());
  panel.addEventListener('toggle',event=>{if(event.target===panel && event.newState==='closed')close();});
  panel.addEventListener('click',event=>{if(event.target.closest('summary'))close();});
}
