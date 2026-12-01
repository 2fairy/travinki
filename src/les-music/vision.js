// A shared score for the whole clearing. Compare attacks with the recent
// mix so a quiet piano can articulate the field even over a sustained bass.
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(from,to,dt,tau)=>from+(to-from)*(-Math.expm1(-dt/tau));
const ridge=(distance,width)=>{const v=clamp(1-Math.abs(distance)/width);return v*v;};

export function createVision(){
  const field={body:0,line:0,air:0,center:.5,phase:0,phrase:0,pulse:0,front:1,glint:0,liveGain:0};
  const previous=new Float32Array(12),floor=new Float32Array(3);
  let elapsed=0,lastBeat=-2,period=.55,beats=0,lastPhrase=-4,oldBalance=0;
  let quietSeconds=Infinity;
  return (levels,dt)=>{
    const step=Math.min(.4,Math.max(0,dt)),b=levels.bands;
    elapsed+=step;
    const weight=[0,0,0],flux=[0,0,0];
    let mass=0,moment=0;
    for(let i=0;i<b.length;i++){
      const group=i<3?0:i<8?1:2,amplitude=b[i];
      weight[group]=Math.max(weight[group],amplitude);
      flux[group]+=Math.max(0,amplitude-previous[i]);
      previous[i]=amplitude;
      if(group===1){mass+=amplitude**2;moment+=(i-3)/4*amplitude**2;}
    }
    const gain=levels.character?.gain??1;
    // The classifier gates new events. Let the last wave finish crossing
    // the clearing between notes, then black out after a sustained pause.
    if(levels.character?.gain>0)quietSeconds=0;
    else quietSeconds+=Math.max(0,dt);
    const release=Math.min(.8,Math.max(.35,period*1.35));
    field.liveGain=clamp(1-quietSeconds/release);
    for(const [i,key] of ['body','line','air'].entries()){
      floor[i]=smooth(floor[i],weight[i],step,2.4);
      const relative=weight[i]/(.20+floor[i]);
      const strength=(1-Math.exp(-1.35*relative))*gain;
      field[key]=smooth(field[key],strength,step,strength>field[key]?.07:.40);
    }
    if(mass>.0001)field.center=smooth(field.center,moment/mass,step,.13);
    const attack=(flux[0]+.65*flux[1]+.45*flux[2])*gain;
    const sinceBeat=elapsed-lastBeat;
    field.pulse*=Math.exp(-step/.25);
    field.glint=Math.max(field.glint*Math.exp(-step/.14),clamp(flux[2]*4)*gain);
    // The front finishes its passage in roughly one inter-onset interval.
    field.front=Math.min(1.2,field.front+step/period);
    const softMic=levels.inputGain>1;
    const threshold=softMic
      ? .018+.20*(floor[0]+floor[1])+.04*floor[2]
      : .055+.13*(floor[0]+floor[1]);
    const beatGap=Math.max(.2,.48*period);
    if(attack>threshold && sinceBeat>(softMic?Math.min(.24,beatGap):beatGap)){
      if(sinceBeat<1.3)period=smooth(period,sinceBeat,1,2);
      field.pulse=clamp(attack*3);field.front=0;lastBeat=elapsed;beats++;
    }
    const balance=(weight[1]+1.5*weight[2])/(.07+weight[0]+weight[1]+weight[2]);
    if(gain>0 && Math.max(...weight)>.01 && elapsed-lastPhrase>2.3 && (beats>=8 || (beats>=2 && Math.abs(balance-oldBalance)>.28))){
      field.phrase++;beats=0;lastPhrase=elapsed;
    }
    oldBalance=smooth(oldBalance,balance,step,2.5);
    field.phase=(field.phase+step*(.24+.9*field.body+.65*field.air))%(2*Math.PI);
    return field;
  };
}

export function visionLight(f,x,y){
  const direction=f.phrase%2?1-x:x;
  const sweep=.5+.36*Math.sin(f.phase);
  const arc=.25+.48*f.center+.22*Math.sin(4.2*direction+f.phase);
  const r=f.roles;
  const bank=(r?.bank??f.body)*ridge(direction-sweep,.17+.20*(r?.width??.3));
  const line=(r?.ribbon??f.line)*ridge(y-arc,.15)*(.32+.68*ridge(direction-sweep,.55));
  const front=ridge(direction+.16*(y-.5)-f.front,.19);
  const beat=front*(r?.crest??(.48*f.body+.45*f.line+f.pulse));
  const sparks=ridge(Math.sin(11*x+6*y+f.phase),.42)*(r?.spark??(f.air+.8*f.glint))*(.24+.76*y);
  const anchor=.35*Math.max(f.body,f.line,f.air)*ridge(y-arc,.21)*(.45+.55*ridge(direction-sweep,.65));
  return clamp(anchor+.008*(f.body+f.line+f.air)+1.3*bank+1.55*line+1.45*beat+sparks);
}
