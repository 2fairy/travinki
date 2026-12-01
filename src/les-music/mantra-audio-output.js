// Preserve quiet attacks, then smoothly round dense peaks into a fixed ceiling.
// Web Audio clamps WaveShaper input outside [-1,1] to the curve endpoints.
export function createMantraOutput(ctx,analyser){
  const input=ctx.createGain(),shape=ctx.createWaveShaper(),volume=ctx.createGain(),gate=ctx.createGain();
  const curve=new Float32Array(4097),knee=.24,ceiling=.52;
  for(let i=0;i<curve.length;i++){
    const x=2*i/(curve.length-1)-1,magnitude=Math.abs(x);
    curve[i]=magnitude<=knee?x:Math.sign(x)*(knee+(ceiling-knee)*Math.tanh((magnitude-knee)/(ceiling-knee)));
  }
  input.gain.value=.78;shape.curve=curve;
  input.connect(shape).connect(volume).connect(gate).connect(analyser).connect(ctx.destination);
  let closing;
  return {input,volume,close(){
    if(closing)return closing;
    const t=ctx.currentTime;
    gate.gain.setValueAtTime(1,t);
    gate.gain.linearRampToValueAtTime(0,t+.03);
    closing=new Promise(resolve=>setTimeout(resolve,45)).then(async()=>{
      input.disconnect();gate.disconnect();
      if(ctx.state!=='closed')await ctx.close();
    }).catch(()=>{});
    return closing;
  }};
}
