import {showPhrase} from './show-phrase.js';

// Body, answering colour, and a short-lived highlight.
const palettes={
  path:[[185,224,42],[159,204,36]],
  dialogue:[[198,340,36],[179,18,47]],
  fibres:[[257,302,163],[238,273,175]],
  current:[[19,205,49],[35,183,12]],
};
export const patternFamily={trail:'path',chase:'path',taps:'path',banks:'dialogue',voices:'dialogue',
  peaks:'dialogue',bloom:'fibres',rings:'fibres',fireflies:'fibres',tide:'current'};
const clamp=v=>Math.max(0,Math.min(1,v));
const fract=v=>v-Math.floor(v);
const ridge=(x,width)=>clamp(1-Math.abs(x)/width);
const head=(x,width)=>ridge(fract(x+.5)-.5,width);

export function showLightCue(program,beat,mode,seed,reduced,notes,scene=0){
  if(!palettes[program])return null;
  const phrase=showPhrase(beat);
  const time=beat*(reduced?.37:1);
  const voices=[0,0,0];
  let anchor=0,latest=-Infinity;
  for(const bank of notes??[])for(const n of bank){
    const rise=clamp(n.phase*n.duration/.11);
    const energy=n.level*rise*(1-n.phase)**(n.group===2?2.3:1.2);
    voices[n.group]=Math.max(voices[n.group],energy);
    if(n.group===2 && n.start>latest){anchor=Math.floor(n.origin*9)%3;latest=n.start;}
  }
  const expanded=phrase.section==='development';
  return {program,mode,time,expanded,rest:phrase.section==='breath',section:phrase.section,reduced,
    colors:palettes[program][(seed+phrase.phrase+scene)%2],voices,anchor:reduced?0:anchor,
    call:.5+.5*Math.cos(Math.PI*time/8),reverse:Boolean((seed+scene+phrase.phrase)%2),
    sweep:time/(expanded?3.7:5.8),lift:.5-.5*Math.cos(time*.80)};
}

export function sampleShowLight(cue,point,u,flash,mix,out){
  const {program,mode,time,colors}=cue;
  const row=point.ledBank,bank=point.bank,field=point.coords.field;
  const along=cue.reverse?1-u:u;
  const bass=cue.voices[0]*mix, chord=cue.voices[1]*mix, keys=cue.voices[2]*mix;
  const note=flash*mix;
  let emission,hue,shaft,saturation=.85;
  if(program==='path'){
    // A compact head and a detached echo make the direction visible on curled paths.
    const lane=mode==='taps'?point.coords.strip:point.ledPosition;
    const pos=cue.reverse?1-lane:lane;
    const phase=fract(cue.sweep+row*.30-pos);
    // The chase runs two runners towards each other on alternating rows.
    const runner=fract(cue.sweep*1.48+(row%2?pos:-pos)+row*.13);
    const lead=mode==='chase'?Math.max(head(runner,.095),.70*head(runner-.46,.075)):head(phase,.079);
    const tail=clamp(1-(mode==='chase'?runner:phase)/(mode==='trail'?.43:.22));
    const echo=head((mode==='chase'?runner:phase)-.33,.065)*(.28+.55*keys);
    const gates=mode==='taps'?clamp((point.grain-.28)*4):1;
    emission=.105+gates*(.80*lead+.49*tail*tail+.65*echo)+note*.30;
    hue=lead>.46?colors[2]:echo>.15?colors[1]:colors[0];
    shaft=.28+.64*tail+.18*lead;
  }else if(program==='dialogue'){
    const reply=bank?1-cue.call:cue.call;
    const edge=.14+.72*reply;
    const distance=mode==='peaks'?point.row:bank?1-field:field;
    const tongue=ridge(distance-edge,.17+.14*chord);
    const voice=mode==='voices'?ridge(along-(.2+.55*cue.lift),.22):1;
    emission=.135+reply*(.33+.46*tongue)*voice+.28*note;
    const meeting=ridge(cue.call-.5,.22)*ridge(field-.5,.11);
    emission+=meeting*(.36+.32*keys);
    hue=meeting>.45?colors[2]:colors[bank];
    shaft=.28+.52*reply+.19*tongue;
  }else if(program==='fibres'){
    const radius=point.waveDistances[cue.anchor];
    const phase=fract(time/(cue.expanded?3.8:6.7));
    const petal=ridge(radius-phase*.99,.09+.045*chord);
    const inner=ridge(radius-phase*.67,.065);
    const glint=clamp((point.grain-.72)*4)*head(time*.17+point.grain*3,.20);
    const secondRadius=point.waveDistances[(cue.anchor+1)%3];
    const cluster=mode==='rings'?ridge(radius-(.18+.62*phase),.09+.025*bass):mode==='fireflies'?glint:petal;
    const core=mode==='rings'?ridge(secondRadius-(.72-.50*phase),.12):mode==='trail'?head(along-time*.16,.13):inner;
    emission=.09+.82*cluster+(mode==='rings'?.79:.32)*core+.28*glint*keys+.34*note;
    hue=mode==='rings' && core>cluster?colors[1]:cluster>.55?colors[2]:core>.30?colors[1]:colors[0];
    shaft=.22+.70*(mode==='rings'?Math.max(cluster,core):cluster)+.13*chord;
    saturation=.76;
  }else{
    const lane=cue.reverse?1-field:field;
    const crest=head(lane-cue.sweep*.72,.14+.08*bass);
    const undertow=head(lane+cue.sweep*.49+row*.05,.17);
    const foam=mode==='chase'?head(along-cue.sweep*1.35,.10):crest;
    emission=.11+.64*crest+.28*undertow+.25*foam*(.42+.58*keys)+.24*note;
    hue=crest>.45?colors[2]:undertow>.20?colors[1]:colors[0];
    shaft=.30+.56*crest+.20*undertow;
  }
  if(cue.rest){emission*=.46;shaft*=.78;}
  if(cue.reduced){emission=.13+.63*emission;shaft=.27+.59*shaft;}
  out.emission=clamp(emission);out.hue=hue;out.shaft=clamp(shaft);
  out.saturation=saturation-.13*clamp(note);
}
