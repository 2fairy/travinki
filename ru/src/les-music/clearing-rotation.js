// Draw without replacement. The last clearing of one round cannot open the next.
export function createClearingRotation(ids,history=[],random=Math.random){
  const visited=new Set(Array.isArray(history)?history.filter(id=>ids.includes(id)):[]);
  function visit(id){
    if(ids.includes(id))visited.add(id);
  }
  function next(current){
    if(visited.size===ids.length)visited.clear();
    const remaining=ids.filter(id=>!visited.has(id));
    const alternatives=remaining.filter(id=>id!==current);
    const pool=alternatives.length?alternatives:remaining;
    const id=pool[Math.floor(random()*pool.length)];
    visit(id);
    return id;
  }
  return {next,visit,history:()=>[...visited]};
}
