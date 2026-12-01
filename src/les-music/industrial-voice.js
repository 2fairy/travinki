import {instrumentGroup} from './tree-orchestra.js';
const tau=2*Math.PI;

export function addInstrumentModes(voices,e,sampleRate,depth){
    const pan=e.pan, L=Math.sqrt((1-pan)*.5), R=Math.sqrt((1+pan)*.5);
    const group=instrumentGroup(e.type);
    const mode=(hz,level,time,type='tone',sweep=0)=>{
      voices.push({group,phase:0,step:tau*hz/sampleRate,amp:level,fall:Math.exp(-6/(time*sampleRate)),
        attack:0,rise:1-Math.exp(-1/(sampleRate*(type==='rub'?.16:type==='breath'?.065:type==='bow'?.19:.0025))),L,R,type,sweep,
        bend:Math.exp(-1/(sampleRate*.033)),bus:({kick:"rhythm",bass:"rhythm",tick:"mechanics",grain:"mechanics",pluck:"mechanics",friction:"mechanics"})[e.type]||"metal",left:Math.ceil(time*sampleRate)});
    };
    switch(e.type){
      case 'celesta':
        // A soft struck metal bar: short upper partials, longer pure centre.
        mode(e.hz,e.level*.82,1.05);
        mode(e.hz*2,e.level*.19,.39);
        mode(e.hz*3.93,e.level*.09,.16);
        break;
      case 'bell':
        mode(e.hz*.5,e.level*.62,2.9);
        mode(e.hz,e.level,2.1);
        mode(e.hz*1.19,e.level*.42,1.2);
        mode(e.hz*2.38,e.level*.27,.55);
        break;
      case 'bowl':
        // Two close modes make the rim beat naturally even without reverb.
        mode(e.hz,e.level*.85,4.4,'bow');
        mode(e.hz+1.7,e.level*.64,4.0,'bow');
        mode(e.hz*2.72,e.level*.27,2.4);
        break;
      case 'flute':
        mode(e.hz,e.level*1.25,1.65,'breath');
        mode(e.hz*2,e.level*.24,1.35,'breath');
        mode(e.hz*3,e.level*.12,.78,'breath');
        break;
      case 'pluck':
        mode(e.hz,e.level,.44);
        mode(e.hz*2,e.level*.42,.19);
        mode(e.hz*3,e.level*.22,.085,'knock');
        break;
      case 'mallet':
        mode(e.hz,e.level*1.14,.68);
        mode(e.hz*3.99,e.level*(.23+.07*e.touch),.14);
        if(e.hz*9.76<sampleRate*.45)mode(e.hz*9.76,e.level*.11,.048,'knock');
        break;
      case 'pin':
        mode(e.hz,e.level,.26);
        mode(e.hz*2.63,e.level*(.12+.13*e.touch),.085);
        break;
      case 'wire':
        mode(e.hz,e.level*.7,.62);
        mode(e.hz*1.006,e.level*.32,.49);
        break;
      case 'grain':
        mode(e.hz,e.level,.12,'knock');
        mode(e.hz*1.59,e.level*.21,.17);
        break;
      case 'kick': mode(e.hz,e.level,.44,'tone',tau*102/sampleRate);break;
      case 'bass': mode(e.hz,e.level,.58);mode(e.hz*2,e.level*.23,.35);break;
      case 'tick': mode(e.hz,e.level,.09,'noise');break;
      case 'friction': mode(e.hz,e.level,1.65,'rub');mode(e.hz*2.414,e.level*.43,1.1,'rub');break;
      default:{
        const rod=e.type==='rod', shell=e.type==='shell';
        const hardness=(.45+.5*e.touch)*(1.12-.42*depth);
        mode(e.hz,e.level,rod?2.2:1.6);
        mode(e.hz*(shell?1.59:2.414),e.level*.49*hardness,shell?.55:.87);
        mode(e.hz*3.83,e.level*.26*hardness,.43);
        mode(e.hz*5.18,e.level*.12*hardness,.24);
        mode(e.hz*(shell?.43:.51),e.level*(.32+.35*depth),shell?.28:.075,'knock');

      }
    }
}

export function nextInstrumentSample(n,t,noise){
        n.phase+=n.step+n.sweep;n.sweep*=n.bend;n.attack+=(1-n.attack)*n.rise;
        let wave=Math.sin(n.phase);
        if(n.type==='noise')wave*=noise;
        if(n.type==='breath')wave*=.94+.06*noise;
        if(n.type==='rub')wave*=.6+.28*Math.sin(t*29)+.12*noise;
        if(n.type==='knock')wave=.8*wave+.2*noise;
        const s=wave*n.amp*n.attack;n.amp*=n.fall;
  return s;
}
