import {rgb8} from '../les-v2/light.js';
import {createReferenceDemoLight} from '../les-v2/reference-demo-light.js';

import {createHollowScore} from './hollow-score.js';

export function reactiveScore(project, registry) {
  const hollow = project.reference?.id==='WR-01' ? createHollowScore(project,registry) : null;
  const score = hollow ? null : createReferenceDemoLight(project, registry);
  let region, offsets = [];
  return (phase, bass, sensitivity, accent) => {
    const amount = sensitivity / 100;
    const frame = hollow ? hollow(phase,bass,amount) : score.frameAt(phase);
    const gain = 1 + amount * (1.7*bass - .30);
    for (let i=0;i<frame.length;i++) frame[i]=Math.min(255,Math.round(frame[i]*gain));
    if (accent.region) {
      if (region !== accent.region) {
        region = accent.region;
        offsets = [];
        registry.forEach((p,i)=>{if(p.objectId===region && p.status==='used' && p.position) offsets.push(3*i);});
      }
      const color=rgb8(accent.color);
      for (const i of offsets) {
        const value=Math.max(frame[i],frame[i+1],frame[i+2])/255;
        for (let ch=0;ch<3;ch++) frame[i+ch]=Math.round(value*color[ch]);
      }
    }
    return frame;
  };
}

export function cameraSpeed(previous, energy, sensitivity, dt) {
  const target=1+energy*sensitivity/100*2.4;
  const smoothing = target > previous ? .32 : 1.2;
  return target + (previous - target) * Math.exp(-dt / smoothing);
}
