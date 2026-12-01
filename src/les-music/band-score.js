// One primary destination per band. Advancing five places visits every
// destination in twelve phrases, including with a single sounding band.
export const destinations=[
  ['bank','Световая волна'],['ribbon','Линия волокон'],['spark','Искры волокон'],
  ['crest','Фронт удара'],['width','Ширина волны'],['hue','Цвет волокон'],
  ['tree','Искры от деревьев'],['sky','Яркость леса'],['tint','Цвет неба'],
  ['travel','Ход камеры'],['lift','Высота камеры'],['lens','Угол обзора']
];
export function createBandScore(seed=1,startOffset=0,previousField=null){
  const order=destinations.map((_,i)=>i),levels=new Float32Array(12);
  let random=seed>>>0;
  for(let i=11;i>0;i--){
    random=(Math.imul(random,1664525)+1013904223)>>>0;
    const j=Math.floor((random/4294967296)*(i+1));
    [order[i],order[j]]=[order[j],order[i]];
  }
  const field=Object.fromEntries(destinations.map(([key])=>[key,0]));
  if(previousField)Object.assign(field,previousField);
  let age=0,sinceAttack=Infinity,offset=Number.isInteger(startOffset) && startOffset>=0 && startOffset<12?startOffset:0;
  function destination(band){return destinations[order[(band+offset)%12]];}
  return {field,destination,levels,get offset(){return offset;},
    tick(input,dt,shuffle,cadence,phraseBoundary,onset=false){
      const step=Math.min(.5,Math.max(0,dt)),gain=input.character?.gain??1;
      let loudest=0;
      for(let i=0;i<12;i++){
        const value=Math.min(1,Math.sqrt(input.bands[i])*gain);
        levels[i]=value;loudest=Math.max(loudest,value);
      }
      if(shuffle && loudest>.04){
        age+=Math.max(0,dt);
        sinceAttack=onset?0:sinceAttack+step;
        if(age>=cadence && (phraseBoundary || (sinceAttack>=1 && age>=cadence+1))){
          offset=(offset+5)%12;age=0;
        }
      }
      for(let i=0;i<12;i++){
        const [key]=destination(i),target=levels[i];
        const tau=key==='sky'||key==='tint'||key==='lift'||key==='lens'||key==='travel'?1.25:target>field[key]?.12:.48;
        field[key]+=(target-field[key])*(-Math.expm1(-step/tau));
      }
      return field;
    }
  };
}
