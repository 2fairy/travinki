import {islandStrip} from './reference-layout.js';
import {valleyWithShelf, wr01Composed, wr01Hollow} from './reference-terrain.js';

const river = [
  [-2.92, .07, 2.91, 1.55, .18, .55], [-3.08, -1.58, 2.84, 1.57, .10, 3.14],
  [-.92, -3.24, 2.74, 1.54, .13, 5.32], [.08, -5.15, 2.43, 1.59, -.18, 1.47],
  [-.22, -7.32, 2.36, 1.62, -.20, 4.53], [-.65, -9.86, 2.23, 1.85, .25, 2.17],
  [1.65, -12.8, 2.07, 1.82, .44, 5.84], [4.15, -15.8, 2.15, 1.80, .42, .82],
  [7.05, -19.8, 2.20, 1.87, .4, 3.66],
];
const rightBankOffset = [1.4, 0, 0, 3, 2.6, 0, 0];
const bankTrees = [];
for (let i = 0; i < 7; i++) {
  for (const side of [-1, 1]) {
    if (i===0&&side<0) continue;
    const family = ['T02', 'T01', 'T03'][i % 3];
    const x = side * (5.6 + i * .24 + (side === 1 ? rightBankOffset[i] : 0));
    bankTrees.push([`depth-${side}-${i}`, family, x, -5 - i * 4, .8 - i * .042, side * .4 + i * .7]);
  }
}

export const wr01Scene = {
  name: 'световая ложбина', choiceName:'Ложбина', seed: 'wr01-v1', version: 5, density: .42, forestProfile:'hollow-3',
  fibreGain: 2.12,
  surfaceLook: {ground:'#366773',horizon:'#114b57',skyLight:1.58,moonlight:1.73,fog:.035},
  camera: {mode:'edit',position:{x:-.1024,y:1.8,z:6},target:{x:-.0908,y:2.75,z:-20.0004},fov:56.1111},
  height: wr01Composed, terrain:'wr01-composed', previousTerrains:{'wr01-shelf':valleyWithShelf,'wr01-hollow':wr01Hollow},
  clearings: [
    {id:'wr01-foreground', polygon:[[-9,5],[8,5],[8,-7],[3,-7],[-3,-8],[-8,-5]]},
    {id:'wr01-light-corridor', polygon:[[-6,5],[5,5],[7,-8],[8,-14],[10,-22],[8,-28],[3,-29],[-1,-23],[-4,-15],[-5,-7]]},
  ],
  regions: [
    {id:'wr01-amber', name:'Янтарная полоса', color:'#ffb775',
      strips:river.map(footprint => islandStrip(...footprint)),
      staticSpacing:z => .43 - .17*Math.max(0,Math.min(1,-z/20)),
    },
    {id:'wr01-pink', name:'Розовый остров', color:'#ef9dac',
      strips:[islandStrip(3.66,-2.90,1.98,1.32,.18,3.37)], staticSpacing:() => .30,
    },
  ],
  anchors: [
    ['pine-left','T11',-7.09,-5.06,.96,.14], ['birch-right','T13',3.9,1.02,1.0,.07],
    ['spruce-left','T12',-5.93,-.48,.85,.37], ['spruce-right','T12',5.14,1.09,.58,.9],
    ['rock-front','R06',-2.37,3.12,.53,.38], ['log-front','W07',2.78,2.35,.66,.35],
    ...bankTrees,
    ['horizon-a','T11',-2.98,-27.8,.51,.3], ['horizon-b','T12',.86,-32.6,.46,1.2],
    ['horizon-c','T01',5.5,-39,.68,2], ['horizon-d','T03',-1.9,-47,.62,.6],
    ['second-pine','T11',-7.18,-9.65,.74,-.30],
    ['young-birch-left','T13',-7.85,-8.75,.81,1.1], ['young-birch-right','T13',6.03,-2.72,.79,-.47],
    ['fern-left','G11',-2.05,3.77,1.12,.2], ['fern-left-young','G10',-2.74,4.02,.68,1.36],
    ['fern-near','G10',1.42,1.69,.92,.8], ['fern-log','G09',3.08,2.86,1.05,1.7],
    ['fern-left-bank','G10',-3.90,1.1,1.04,.92],
    ['stone-right','R07',1.92,3.12,.83,1.2], ['stone-bank','R07',-5.25,-3.64,1.16,.5],
  ],
};
