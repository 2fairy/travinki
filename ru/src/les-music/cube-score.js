import {cosmicScore,readAmbient} from './cosmic-score.js';

export const steps=16, lanes=4;
const kinds=['crystal','key','lead','choir'];
export function cubePhrase(settings,cycle){
  const scene=readAmbient(settings);
  const score=cosmicScore({...scene,seed:1+(scene.seed-1+cycle*43)%999999,seconds:30});
  const grid=Array(steps*lanes).fill(0);
  const voices=score.filter(n=>kinds.includes(n.kind)&&n.t>=1.65);
  const start=voices[0]?.t??0;
  for(const n of voices){
    const step=Math.round((n.t-start)*2);
    if(step>=steps)break;
    const lane=kinds.indexOf(n.kind);
    grid[step*lanes+lane]=Math.round(69+12*Math.log2(n.hz/440));
  }
  return grid;
}
export function readCubeLoop(value){
  return Array.isArray(value)&&value.length===steps*lanes&&value.every(n=>Number.isInteger(n)&&(n===0||n>=24&&n<=108))?[...value]:null;
}
