// WR06–10 are parameterised compositions over the shared layout/terrain pipeline.
// Coordinates are calibration hypotheses in metres, not measurements from the images.
import { bankStrips, islandStrip } from './reference-layout.js';
const amber='#ffc478',pink='#ef9dac',cyan='#38e5ed';
const rect=(x0,z0,x1,z1)=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
const undulate=(x,z)=>.12*Math.sin(x*.45+z*.24)+.09*Math.cos(z*.51-x*.16);
const smooth=t=>{const q=Math.max(0,Math.min(1,t));return q*q*(3-2*q);};
const mound=(x,z,cx,cz,sx,sz,h)=>h*Math.exp(-(((x-cx)/sx)**2+((z-cz)/sz)**2));
// Each arc strip is one complete physical strand; no jump across its dark centre.
function arc(cx,cz,radius,start,end,count){
 return Array.from({length:count},(_,i)=>{
  const theta=start+(end-start)*(i+.5)/count;
  const phase=theta+i*.83;
  const footprint=islandStrip(0,0,1.69+.27*Math.sin(phase),1.07+.23*Math.cos(phase),.12*Math.sin(phase),phase);
  return footprint.map(([u,v])=>{
   const a=theta+u/radius;
   const r=radius+v+.30*Math.sin(2*a+cx);
   return [cx+Math.cos(a)*r,cz+Math.sin(a)*r*.94];
  });
 });
}
const grovePath=z=>.65*Math.sin(z*.27)+.13;
const meadowPath=z=>.81+1.54*Math.sin(z*.47+.38)+.35*Math.cos(z*.25);
const saddlePath=z=>-.20+1.62*Math.sin(1.75-z*.44)*Math.exp(-((z/16)**2));
const meadowHalfWidth=z=>.86+.53*smooth((z+8)/12);
const saddleHalfWidth=z=>.86+.48*smooth((z+9)/13);
function trailShade(axis, halfWidth, farEnd) {
 return (x,z)=>{
  const distance=Math.abs(x-axis(z))/halfWidth(z);
  const edge=smooth((distance-.33)/.91);
  const length=smooth((z+farEnd)/8)*smooth((11-z)/4);
  return 1-.30*(1-edge)*length;
 };
}
const h06Legacy=(x,z)=>.22*Math.sin(z*.21)+.35*(1-Math.exp(-x*x/32))+undulate(x,z);
const h06=(x,z)=>.65*h06Legacy(x,z)-mound(x,z,.3,-6,3.5,7,.17)
 +mound(x,z,-4.74,1.02,3.4,3.7,.30)+mound(x,z,5.16,1.14,3.4,4,.34);
const h07Legacy=(x,z)=>.035*(-z)+.18*Math.sin(x*.28)+undulate(x,z);
const h07=(x,z)=>.56*h07Legacy(x,z)+mound(x,z,-5.4,-8.3,6,8,.32)
 +mound(x,z,7.1,-10.5,6,7.5,.51)-mound(x,z,meadowPath(z),-2.6,2.0,12,.22);
const ravineAxisLegacy=z=>.30*z+1.5+.68*Math.sin(z*.36+.5);
const h08Legacy=(x,z)=>{
 const offset=x-ravineAxisLegacy(z), width=2.24+.26*Math.cos(z*.47);
 const floor=Math.exp(-(Math.abs(offset/width)**2.7));
 return .64-.036*z-1.14*floor+.20*Math.sin(x*.58+z*.32)+undulate(x,z)*.75;
};
const ravineAxis=z=>.23*z+1.72+.59*Math.sin(z*.32+.72);
const h08=(x,z)=>{
 const across=x-ravineAxis(z), side=Math.sign(across);
 // A shallow far crossing connects the two trails above the steep foreground cut.
 const inner=.68+.15*Math.sin(z*.48+side);
 const breadth=(side>0?1.64:2.12)+.27*Math.cos(z*.55+side*2.5);
 const wall=smooth((Math.abs(across)-inner)/breadth);
 const crown=(side>0?1.83:1.45)+.22*Math.sin(z*.28+side*.9);
 const toe=.14*smooth((Math.abs(across)-.32)/.75)*Math.cos(z*.92+side);
 const rise=(side>0?1.02:.60)*smooth((Math.abs(across)-2.65)/5.8)*smooth((5-z)/7);
 const ramp=.98*(1-smooth((Math.abs(z+18.7)-1.25)/4.2));
 return -.92-.023*z+.058*Math.sin(z*.64)+toe+wall*(crown+undulate(x,z)*.65)+rise+ramp*(1-wall);
};
function ravineDebris(name,z,side,rocks){
 return rocks.map(([dz,offset,scale,rotation],i)=>{
  const depth=z+dz;
  return [name+'-'+i,'R07',ravineAxis(depth)+side*offset,depth,scale,rotation];
 });
}
const h09Legacy=(x,z)=>.22*Math.sin(z*.29)+.15*Math.sin(x*.42)+undulate(x,z)*.5;
const h09=(x,z)=>.65*h09Legacy(x,z)+mound(x,z,-4,-9,4.2,6,.35)
 +mound(x,z,5.2,-6.1,4.7,5.8,.39)-mound(x,z,grovePath(z),-2.3,3.2,10,.24);
const h10Legacy=(x,z)=>1.3*(1-Math.exp(-x*x/28))+.7*Math.tanh((z+12)/9)+undulate(x,z)*.6;
const h10=(x,z)=>{
 const across=x-saddlePath(z);
 const shoulders=1.38*(1-Math.exp(-((across/5.2)**2)));
 const descent=.73*Math.tanh((z+10)/9);
 const ridges=mound(x,z,-17,-43,15,10,2.75)+mound(x,z,17,-49,18,13,3.40)
  +mound(x,z,.4,-67,29,13,2.65);
 return shoulders+descent+ridges+.64*undulate(x,z);
};
// A sequence of overlapping lobes runs along each shoulder. The offsets follow
// the bend of the dry channel; a second row widens the field away from the lip.
function followRavineLip(strip,side){
 // Ease inward bends onto the shoulder, preserving address order and an open bed.
 return strip.map(([x,z])=>{
  const axis=ravineAxis(z),distance=(x-axis)*side;
  const lip=side<0?2.42:2.18;
  const shoulder=lip+.40*Math.log1p(Math.exp((distance-lip)/.40));
  return [axis+side*shoulder,z];
 });
}
function ravineBank(side,placements){
 return placements.map(([z,offset,phase])=>followRavineLip(islandStrip(
  ravineAxis(z)+side*offset,z,2.06,1.66,.28+side*.14*Math.cos(z),phase
 ),side));
}

function spacedLights(name,color,strips,near=.31,far=.234){
 return {name,color,strips,staticSpacing:z=>near+(far-near)*Math.max(0,Math.min(1,-z/13))};
}

// A sparse static cue leaves each address available to a full TouchDesigner frame.
function gladeLights(name,color,strips,threshold=.89) {
 return {name,color,strips,initiallyDark(x,z,address){
  const pattern=Math.sin(address*2.17+x*.8)+.55*Math.cos(address*.75+z*1.4);
  return pattern<=threshold;
 }};
}

export const referenceScenesB={
 'WR-06':{
  name:'Острова вокруг стволов',
  camera:{mode:'edit',position:{x:.5076,y:2.4443,z:10.7013},target:{x:-.5148,y:2.4933,z:-16.5347},fov:45.0168},
  height:h06,terrain:'wr06-groves',previousTerrains:{wr06:h06Legacy},version:2,
  density:.33,forestProfile:'root-groves-2',fibreGain:1.88,spillGain:.64,
  surfaceLook:{ground:'#35626b',horizon:'#104751',skyLight:1.57,moonlight:1.64,fog:.033,facetContrast:.69},
  clearings:[[[-10.4,6.4],[10.6,6.4],[10.8,-7],[6.8,-13],[4.4,-22],[-4.3,-21],[-7,-13],[-10.5,-10]]],
  anchors:[
   ['pine-frame','T11',-4.74,1.02,.92,.24],['birch-frame','T13',5.16,1.14,1.07,2.91],
   ['spruce-middle','T12',3.56,-6.43,.84,.46],['pine-middle','T11',-5.56,-8.94,.76,.74],
   ['pine-west','T11',-8.14,-3.25,.72,.34],['birch-east','T13',6.35,-7.39,.82,2.61],
   ['rock-mid','R06',-3.62,-5.42,.54,.43],['rock-front','R06',2.30,4.76,.63,-.3],
   ['log-front','W07',-3.13,4.64,.78,.42],['fern-left','G11',-4.45,4.72,1.06,.4],
   ['fern-left-log','G10',-3.66,5.33,.72,1.0],['fern-right','G09',3.22,5.15,1.00,.65],
   ['fern-mid','G10',-2.84,-4.93,.96,.45],
   ['rock-back','R07',1.93,-6.33,.65,.72],['pine-back','T11',-3.62,-15,.68,.35],
   ['spruce-back','T12',1.64,-24,.57,.55],['birch-back','T13',-1.57,-29,.68,1.1],
  ],
  regions:[spacedLights('Янтарная дуга',amber,arc(-4.74,1.02,2.52,-.84,Math.PI*1.58,6),.36,.27),
   spacedLights('Розовая дуга',pink,arc(5.16,1.14,2.51,-.13,Math.PI*1.75,6),.35,.27),
   spacedLights('Дальний циан',cyan,[islandStrip(-1.10,-18.14,1.86,1.17,.08,1.84),islandStrip(1.51,-18.88,1.83,1.05,-.19,3.74)],.30,.27)],

 },
 'WR-07':{
  name:'Световое поле и S-проход',
  camera:{mode:'edit',position:{x:1.0249,y:2.1359,z:11.01},target:{x:-2.1504,y:1.6332,z:-18.176},fov:43},
  height:h07,terrain:'wr07-meadow',previousTerrains:{wr07:h07Legacy},version:2,
  density:.33,forestProfile:'meadow-rim-2',fibreGain:1.89,spillGain:.66,
  surfaceLook:{ground:'#3b6b74',horizon:'#135561',skyLight:1.61,moonlight:1.72,fog:.030,facetContrast:.69,
   groundShade:trailShade(meadowPath,meadowHalfWidth,27)},
  clearings:[[[-12,6.6],[11.9,6.6],[12.5,-17.8],[8.3,-22],[-6.7,-23],[-12.5,-17.6]]],
  anchors:[
   ['pine-frame','T11',-5.08,1.98,.82,.32],['birch-frame','T13',5.08,1.99,1.03,2.90],
   ['spruce-middle','T12',-5.25,-8.80,.80,.48],['pine-middle','T11',-8.67,-8.42,.68,.25],
   ['pine-deep','T11',-3.09,-17.63,.54,1.01],['birch-mid-right','T13',7.6,-16.59,.86,2.61],
   ['rock-left','R06',-3.72,4.98,.72,.37],['log-left','W07',-2.35,5.02,.78,.30],
   ['rock-right','R06',4.51,5.02,.73,-.52],['rock-right-chip','R07',3.49,5.22,.56,.54],
   ['fern-right','G11',5.27,5.9,1.11,.45],['fern-right-twin','G10',5.69,5.29,.70,1.1],
   ['fern-rock-left','G11',-3.79,5.98,.92,1.1],['fern-log-left','G10',-2.35,5.47,.95,1.7],
   ['fern-mid-left','G10',-4.64,-.49,.91,.7],
   ['skyline-fir','T12',-4.1,-30,.50,1.47],['skyline-pine','T11',4.44,-32.7,.44,1.1],
  ],
  regions:[spacedLights('Большое янтарное поле',amber,[
   ...bankStrips(meadowPath,meadowHalfWidth,-1,[[2.43,2.94,2.40,1.77,.26,2],[.06,5.35,2.92,1.84,.34,1.1],[-2.95,2.64,2.53,2.14,-.43,5.1],[-5.84,5.68,3.07,2.05,.08,3.4],[-9.31,4.09,3.10,1.99,.24,4.6],[-13.56,5.13,3.10,1.78,-.16,1.7]]),
   ...bankStrips(meadowPath,meadowHalfWidth,1,[[2.49,3.19,2.13,1.71,-.34,2.7],[.06,5.17,2.61,2.08,.12,4.1],[-3.83,3.45,2.69,1.91,.27,.5],[-7.11,5.07,2.91,2.10,-.27,3.9]]),
  ],.37,.19),spacedLights('Дальний розовый склон',pink,
   bankStrips(meadowPath,meadowHalfWidth,1,[[-10.85,3.25,2.2,1.43,.13,2],[-12.04,6.28,2.71,1.51,.07,4.1],[-14.95,8.68,2.49,1.62,.24,1.4],[-15.14,12.15,2.69,1.46,-.14,4.8]]),.29,.22)],
 },
 'WR-08':{
  name:'Сухой овраг',camera:{mode:'edit',position:{x:-1.0332,y:1.8725,z:9.6625},target:{x:1.2012,y:2.7117,z:-17.5329},fov:46},
  terrain:'wr08-cut',height:h08,previousTerrains:{wr08:h08Legacy},density:.37,forestProfile:'ravine-3',version:3,
  fibreGain:1.88,spillGain:.70,surfaceLook:{ground:'#3b6973',skyLight:1.60,moonlight:1.73,fog:.033,facetContrast:.43},
  clearings:[rect(-11,6,11,-22)],
  anchors:[
   ['pine-frame','T11',-5.16,2.69,.73,.05],['birch-frame','T13',7.02,-1.0,1.19,2.93],
   ['spruce-middle','T12',4.89,-9.52,.86,.7],['pine-middle','T11',-3.66,-9.88,.69,.4],
   ['birch-near-right','T13',6.09,-6.73,.98,2.7],['birch-back-right','T13',8.58,-11.18,.79,.3],
   ['rock-near','R06',-3.58,4.91,.76,.4],['rock-cyan','R06',-6.05,-4.15,.56,.7],
   ['rock-pink','R06',5.60,-.53,.81,.3],['rock-mid-amber','R07',-3.14,3.26,.70,.7],
   ...ravineDebris('near-talus',3.76,1,[[.00,.83,.76,.42],[.78,1.04,.49,.97],[-.53,.60,.36,.21]]),
   ...ravineDebris('middle-talus',-.83,1,[[0,.75,.67,1.1],[-.92,.94,.55,.47],[-1.49,.55,.32,.28]]),
   ...ravineDebris('far-talus',-6.7,-1,[[0,.68,.44,.80],[-.58,.58,.31,.77],[-2.7,.60,.53,1.2]]),
   ['horizon-left','T11',-3.65,-24.7,.65,.4],['horizon-right','T12',1.85,-29.7,.60,1.35],
   ['horizon-birch','T13',-.7,-33.6,.77,.7],['fern-bank','G10',5.02,2.10,1.05,.8],
   ['fern-amber-rock','G11',-2.73,5.59,1.01,.38],['fern-amber-small','G10',-2.31,5.57,.66,1.4],
   ['fern-pine','G09',-4.46,2.38,1.05,1.1],['fern-pink-rock','G10',6.69,-1.18,.97,1.43],
   ['fern-mid-bank','G09',3.63,-3.04,.95,.69],
  ],
  regions:[
   spacedLights('Циановая бровка',cyan,ravineBank(-1,[[-5.1,3.76,1.4],[-8.56,4.09,3.5],[-11.91,3.80,5.25],[-7.10,6.95,4.5],[-12.99,6.30,2]])),
   spacedLights('Розовая бровка',pink,ravineBank(1,[[-2.68,3.20,1.9],[-5.71,3.82,.55],[-9.08,3.61,4.6],[-12.36,3.20,2.22],[-4.13,6.03,4.25],[-7.51,6.56,3.14],[-11.04,6.01,1.65]])),
   spacedLights('Янтарный передний склон',amber,[islandStrip(-.86,3.58,2.20,1.33,.41,1.4),islandStrip(-3.76,1.21,2.27,1.38,.45,3.55),islandStrip(-6.28,.36,2.16,1.31,.26,5.2),islandStrip(-1.64,-.65,2.06,1.23,.39,.46)].map(strip=>followRavineLip(strip,-1)))],

 },
 'WR-09':{
  name:'Редкие группы среди валежника',
  camera:{mode:'edit',position:{x:.0406,y:1.5841,z:9.2338},target:{x:-.1574,y:2.2172,z:-17.5612},fov:47.1994},
  height:h09,terrain:'wr09-deadwood',previousTerrains:{wr09:h09Legacy},version:2,
  density:.30,forestProfile:'deadwood-glade-2',fibreGain:1.89,spillGain:.62,
  surfaceLook:{ground:'#34636b',horizon:'#104955',skyLight:1.57,moonlight:1.69,fog:.033,facetContrast:.65},
  clearings:[[[-10.2,6.2],[10.5,6.2],[10.5,-9],[7.4,-13],[4.5,-20],[-4.6,-20],[-8.1,-13],[-10.1,-10]]],
  anchors:[
   ['pine-frame','T11',-4.91,1.86,.81,.28],['birch-frame','T13',5.01,.87,1.07,2.89],
   ['spruce-middle','T12',3.07,-5.96,.93,.63],['pine-middle','T11',-6.74,-7.66,.72,.26],
   ['spruce-west','T12',-5.22,-13.8,.62,.52],['birch-east','T13',7.43,-9.44,.89,2.70],
   ['log-left','W07',-2.80,2.55,.98,.49],['log-right','W07',3.16,-2.31,.90,.55],
   ['stump-front','W01',.81,3.47,.87,.20],['stump-mid','W01',-2.86,-5.66,.71,.60],
   ['rock-left','R06',-4.33,.26,.65,.42],['rock-right','R06',4.14,3.73,.70,-.20],
   ['rock-mid','R07',-.77,-3.16,.79,.50],['rock-back','R07',4.55,-6.89,.79,.80],
   ['fern-front','G09',-.66,2.50,1.14,.45],['fern-rock','G11',5.12,4.27,1.08,.52],
   ['fern-rock-young','G10',4.76,4.78,.73,.96],['fern-log','G11',-3.70,3.80,1.18,.25],
   ['fern-log-young','G10',-4.17,3.92,.68,1.25],['fern-middle','G10',.18,-3.5,1.04,.45],
   ['fern-back','G10',-3.4,-7.6,1.02,1.10],['fern-right','G09',4.55,-1.22,.99,.23],
   ['horizon-left','T12',-2.9,-24.6,.62,.75],['horizon-pine','T11',1.54,-28.24,.57,1.35],
   ['horizon-right','T13',3.12,-32.7,.67,-.24],
  ],
  regions:[gladeLights('Разрозненные янтарные группы',amber,[
    islandStrip(-2.55,4.42,1.45,.48,.12,.6),islandStrip(4.43,-.36,1.34,.64,.04,1.8),
    islandStrip(.61,-5.13,1.91,.75,.26,3.3),islandStrip(-5.22,-12.15,2.32,.94,.25,4.2)],.93),
   gladeLights('Розовые островки',pink,[
    islandStrip(2.20,3.48,.92,.69,.26,2.7),islandStrip(-3.77,-3.11,1.55,.71,.2,4.8)],.90),
   gladeLights('Дальний циановый остров',cyan,[islandStrip(.26,-17.13,2.04,.98,-.17,1.68)],.85)],

 },
 'WR-10':{
  name:'Два световых поля на седловине',
  camera:{mode:'edit',position:{x:.449,y:2.6624,z:10.4272},target:{x:.025,y:2.6758,z:-20.5489},fov:46.475},
  height:h10,terrain:'wr10-saddle',previousTerrains:{wr10:h10Legacy},version:2,
  density:.38,forestProfile:'saddle-ridges-2',fibreGain:1.87,spillGain:.67,
  surfaceLook:{ground:'#467581',horizon:'#104954',skyLight:1.60,moonlight:1.71,fog:.022,facetContrast:.71,
   groundShade:trailShade(saddlePath,saddleHalfWidth,34)},
  clearings:[[[-11.8,6.3],[11.8,6.3],[11.9,-8.8],[8.1,-16],[4.8,-27],[-4.9,-29],[-9.3,-19],[-12.2,-10]]],
  anchors:[
   ['pine-frame','T11',-4.81,.37,.85,.33],['birch-frame','T13',5.82,1.21,1.06,2.97],
   ['spruce-middle','T12',6.11,-7.43,.87,.44],['pine-middle','T11',-8.82,-6.74,.67,.29],
   ['spruce-left','T12',-5.49,-11.42,.52,.32],['birch-east','T13',8.76,-6.83,.79,2.88],
   ['rock-left','R06',-6.65,-3.03,.60,.64],['rock-right','R06',4.55,3.40,.74,.37],
   ['rock-near-chip','R07',1.63,4.57,.77,.35],['log-front','W07',-2.63,5.48,.80,-.30],
   ['fern-right','G11',5.06,4.28,1.07,.52],['fern-right-sprout','G10',5.40,4.31,.76,1.42],
   ['fern-log','G09',-3.67,5.88,1.10,.61],['fern-middle','G10',-6.05,-2.51,.78,1.2],
   ['horizon-fir','T12',1.13,-27.7,.48,.62],['horizon-pine','T11',-2.74,-34.9,.55,1.16],
  ],
  regions:[spacedLights('Янтарное левое поле',amber,
   bankStrips(saddlePath,saddleHalfWidth,-1,[[3.35,3.24,2.55,1.58,-.14,2.9],[.79,5.54,2.79,1.93,.37,4.2],[-3.80,3.3,2.56,2.16,-.36,5.6],[-7.11,6.10,3.09,1.98,.24,.5],[-12.64,3.80,2.85,2.40,.36,2.3]]),.37,.21),
   spacedLights('Циановое правое поле',cyan,
    bankStrips(saddlePath,saddleHalfWidth,1,[[1.30,3.08,2.16,1.65,.22,5.7],[-.92,6.45,2.96,1.93,.23,2.1],[-4.01,4.03,3.01,2.10,.41,4.4],[-7.90,7.08,2.85,2.04,.17,1.3],[-12.05,4.01,2.86,2.31,-.12,3.9]]),.35,.20),
   spacedLights('Розовый дальний остров',pink,[islandStrip(-1.62,-22.45,2.16,1.10,.15,.20),islandStrip(1.14,-23.80,2.04,1.06,-.17,3.1)],.26,.23)],
 },
};
