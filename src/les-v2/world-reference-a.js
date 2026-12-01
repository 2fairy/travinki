import {serpentine,islandStrip} from './reference-layout.js';

// Authored editable compositions; numerical layouts are not visual acceptance.
const amber='#ffc478',pink='#ef9dac',cyan='#22d5df',ivory='#ffe6ad';
const smooth=t=>{const q=Math.max(0,Math.min(1,t));return q*q*(3-2*q);};
const mound=(x,z,cx,cz,sx,sz,h)=>h*Math.exp(-(((x-cx)/sx)**2+((z-cz)/sz)**2));
const rect=(x0,z0,x1,z1)=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
function zones(name,color,footprints,spacing,makeStrip=islandStrip){
 return {name,color,strips:footprints.map(shape=>makeStrip(...shape)),staticSpacing:spacing};
}
const withDepth=(near,far,end)=>z=>near+(far-near)*smooth(-z/end);
function forestEdges(prefix,{birch=false,sculpted=false,left=-8,right=8,start=-7,count=8}={}){
 const anchors=[];
 const [pine,spruce,white]=sculpted?['T11','T12','T13']:['T01','T02','T03'];
 for(let i=0;i<count;i++)for(const side of [-1,1])anchors.push([`${prefix}-${side}-${i}`,birch?(i%4===2?pine:white):[pine,spruce,white][i%3],(side<0?left:right)+side*(i*.22+Math.sin(i*1.8)*.45),start-i*4.2,.72-i*.025,i*.71+side*.3]);
 return anchors;
}
const height02Legacy=(x,z)=>mound(x,z,-4,0,5,5,.7)+mound(x,z,4,-7,5,7,1)+mound(x,z,-5,-13,5,7,.9)+.035*Math.sin(x*.5+z*.2);
const height02=(x,z)=>height02Legacy(x,z)
 +mound(x,z,-7.4,-8,4.25,4.2,1.04)+mound(x,z,-.9,-19,3.15,5.1,.61)
 -mound(x,z,.35,-4.15,2.4,6.5,.17)+mound(x,z,-.6,4,6,1.7,.22);
const height03Legacy=(x,z)=>.23*x-.075*z+.13*Math.sin(z*.37+x*.18)
 +mound(x,z,4,-10,6,9,.55)-mound(x,z,-3,2,4,6,.20);
const height03=(x,z)=>height03Legacy(x,z)
 +mound(x,z,9,-11.8,9.5,7.2,.93)-.052*x*Math.exp(-((z-1)*(z-1))/34)
 +.13*Math.sin(z*.67+x*.24)*Math.exp(-x*x/180);
// Raised shoulders funnel into an open floor, with a lower saddle on the far side.
const height04Legacy=(x,z)=>.025*Math.max(0,-z)+1.45*smooth((Math.abs(x)-1.55)/4.6)
  +mound(x,z,-5,-4,3.2,6,.72)+mound(x,z,5,-6,3.8,7,.54)
  +.085*Math.sin(z*.6+x*.35)*smooth((Math.abs(x)-1)/3);
const height04Pass=(x,z)=>height04Legacy(x,z)
  +mound(x,z,-4.6,2.9,2.4,3.3,.52)+mound(x,z,4.7,1.15,2.7,4.2,.43)
  -mound(x,z,.30,-8,2.5,10,.21);
const passAxis=z=>-.28*Math.sin(z*.42)+.17*Math.sin(z*.16);
const height04=(x,z)=>{
 const across=x-passAxis(z);
 const bank=smooth((Math.abs(across)-2.7)/2.75);
 const shelves=mound(x,z,-5.4,.9,2.3,2.7,.82)+mound(x,z,-5.8,-6.9,2.5,3.3,.74)
  +mound(x,z,5.6,2.4,2.1,3.1,.63)+mound(x,z,5.8,-5.5,2.9,5.0,.84);
 return height04Pass(across,z)+bank*shelves;
};

// Winding, tapered outline along a continuous addressed strip in each rock pocket.
function cliffPocket(x,z,side,angle=0){
 return serpentine({x,z,angle,columns:7,pitch:.19,rowPitch:.19,warp:(u,v)=>{
  const t=v/1.33;
  return [u*(1-.38*t*t)+side*(.52*Math.sin(t*1.9)+.13*Math.cos(u*3+t)),v+.16*Math.sin(u*3+t)];
 }});
}
function pocket(name,color,x,z,side,angle){
 return {name,color,strips:[cliffPocket(x,z,side,angle)],
  staticSpacing:depth=>.22-.053*smooth(-depth/22)};
}
const height05Legacy=(x,z)=>{
 // Finite risers form real shelves; the left-hand route blends into a ramp.
 const depth=-z+.30*x+.50*Math.sin(x*.51);
 const terrace=.68*smooth((depth+2.35)/1.50)+1.10*smooth((depth-3.05)/1.65)+1.00*smooth((depth-10.30)/1.85);
 const ramp=Math.max(0,Math.min(2.78,(depth+4)*.15));
 const bank=smooth((x+4.45+.55*Math.sin(z*.45))/2.35);
 return ramp*(1-bank)+terrace*bank+.08*Math.sin(x*.71+z*.24)+.055*Math.cos(z*.76);

};

// The same curved depth coordinate builds the shelves and places each field.
const terraceShift=x=>.34*x+.32*Math.sin(x*.53);
const height05=(x,z)=>{
 const depth=terraceShift(x)-z;
 const treads=.73*smooth((depth+.65)/1.38)+.96*smooth((depth-3.85)/1.65)+1.11*smooth((depth-9.7)/1.95);
 const ramp=Math.max(0,Math.min(2.74,(depth+3.3)*.146));
 const bank=smooth((x+4.5+.46*Math.sin(z*.45))/2.55);
 return ramp*(1-bank)+treads*bank+.048*x+.071*Math.sin(x*.66+z*.26)+.042*Math.cos(z*.75);
};
function terraceLobe(x,depth,width,span,angle,phase){
 return islandStrip(x,0,width,span,angle,phase).map(([u,v])=>[u,terraceShift(u)-depth+v]);
}

export const referenceScenesA={
 'WR-02':{
  name:'Берёзовые световые острова',version:2,density:.32,biome:'reference-birch',forestProfile:'birch-islands-2',
  camera:{mode:'edit',position:{x:-.1587,y:2.6589,z:8.8052},target:{x:.2329,y:1.9661,z:-17.1895},fov:54.1272},
  terrain:'wr02-islands',height:height02,previousTerrains:{wr02:height02Legacy},fibreGain:1.89,
  surfaceLook:{ground:'#32606b',skyLight:1.63,moonlight:1.64,fog:.031},
  clearings:[[[-8.4,5.8],[9.7,5.8],[10.4,-5.5],[6.2,-10],[2.7,-23],[-3.8,-23],[-6,-12],[-10.2,-10.3]]],
  regions:[
   zones('Ближний тёплый остров',ivory,[[-3.67,1.38,2.96,1.60,-.25,.3]],()=>.29),
   zones('Правый розовый остров',pink,[[5.85,-2.16,3.55,1.52,.24,1.8]],()=>.30),
   zones('Левый розовый остров',pink,[[-8.18,-7.25,3.05,1.36,-.18,2.9]],()=>.27),
   zones('Средний тёплый остров',ivory,[[3.02,-7.50,2.65,1.42,.28,1.4]],()=>.27),
   zones('Дальний циановый остров',cyan,[[-.88,-19.7,2.02,1.3,-.18,2.3]],()=>.27),
  ],
  anchors:[
   ['birch-left','T13',-5.45,2.36,1.03,2.83],['birch-right','T13',5.49,1.82,1.04,.26],
   ['birch-middle-left','T13',-3.98,-6.07,1.05,2.55],['birch-middle-right','T13',4.96,-4.44,.98,.24],
   ['birch-bank','T13',-10.18,-9.78,.91,2.5],['pine-left','T11',-9.18,-9.7,.66,.4],
   ['pine-right-bank','T11',9.42,-13.25,.56,.70],['birch-twin','T13',-3.5,-10.1,.95,.8],
   ['rock-near-left','R06',-4.11,3.45,.56,.5],['rock-path','R07',1.47,-2.84,.88,.8],
   ['rock-right','R07',6.92,-8.76,.75,.9],['rock-front-right','R07',4.76,2.86,.72,.20],
   ['log-near','W07',3.72,2.63,.75,.35],['fern-left','G11',-4.73,4.18,1,.4],
   ['fern-log','G09',3.77,3.36,1.02,.8],['fern-path','G10',-1.66,-1.34,.86,.62],
   ...forestEdges('birch-depth',{birch:true,sculpted:true,left:-10.8,right:10.15,start:-14,count:7}),
  ],
 },
 'WR-03':{
  name:'Три полосы на диагональном склоне',version:2,density:.32,forestProfile:'diagonal-ridge-2',
  camera:{mode:'edit',position:{x:.5149,y:2.2102,z:9.3355},target:{x:-.9354,y:1.9395,z:-16.6438},fov:50.1113},
  terrain:'wr03-ridge',height:height03,previousTerrains:{wr03:height03Legacy},fibreGain:1.94,
  surfaceLook:{ground:'#3e6e78',skyLight:1.55,moonlight:1.74,fog:.033},
  clearings:[[[-9,6],[8,6],[14,-7],[15,-17],[8,-20],[-10,-16]]],
  regions:[
   zones('Нижняя янтарная полоса',amber,[[-4.30,-1.65,2.62,1.10,.13,1.7],[.43,-.52,2.71,1.14,.14,.5],[5.08,.55,2.67,1.02,.19,4.6]],withDepth(.46,.27,15)),
   zones('Средняя циановая полоса',cyan,[[-4.48,-7.85,2.90,1.10,.15,3.8],[1.38,-7.12,3.12,1.19,.18,.7],[7.45,-5.88,3.42,1.15,.19,2.3]],withDepth(.43,.26,17)),
   zones('Верхняя янтарная полоса',amber,[[1.9,-14.37,2.72,1.06,.20,3.3],[7.97,-13.04,2.91,1.14,.24,.82],[14.55,-11.60,2.93,1.12,.25,1.9]],withDepth(.41,.27,17)),
  ],
  anchors:[
   ['pine-left','T11',-6.48,.15,1.04,.25],['birch-right','T13',4.15,2.57,.97,.20],
   ['spruce-right','T12',3.91,-3.3,.71,.7],['birch-left-mid','T13',-5.85,-8.97,1.02,2.7],
   ['pine-upper','T11',4.15,-16.05,.70,.3],['spruce-mid','T12',-2.15,-11.55,.53,.8],
   ['pine-horizon','T11',-4.6,-25.2,.56,.45],['spruce-horizon','T12',.5,-28,.54,1.46],
   ['birch-horizon','T13',-1.2,-32.55,.73,.8],['pine-west','T11',-7.3,-15.25,.66,.64],
   ['rock-front','R06',-4.67,2.67,.82,.3],['rock-small','R07',-3.52,2.68,1.07,.6],
   ['rock-center','R07',-.43,-3.9,1.14,.8],['log-right','W07',2.54,3.62,.82,.35],
   ['fern-left','G11',-3.91,3.67,1.10,.7],['fern-left-chip','G10',-3.46,3.54,.64,1.4],
   ['fern-log','G09',3.09,4.12,.96,.5],
   ...forestEdges('slope-depth',{sculpted:true,left:-11.4,right:16.1,start:-14.5}),
  ],
 },
 'WR-04':{
  name:'Каменный проход со световыми карманами',
  camera:{mode:'edit',position:{x:.9674,y:2.2549,z:9.89},target:{x:-1.0577,y:3.3317,z:-16.2498},fov:46.5},
  height:height04, terrain:'wr04-outcrops', previousTerrains:{wr04:height04Legacy,'wr04-pass':height04Pass},
  density:.29,forestProfile:'stone-3',version:3,fibreGain:1.90,spillGain:.65,
  surfaceLook:{ground:'#315d67',horizon:'#114c56',skyLight:1.61,moonlight:1.67,fog:.033,facetContrast:.64},
  clearings:[rect(-8,6,8,-26)],
  regions:[
   pocket('Левый нижний янтарный карман',amber,-2.65,3.14,-1,-.57),
   pocket('Правый нижний розовый карман',pink,2.69,3.21,1,.63),
   pocket('Левый розовый карман',pink,-4.09,-2.75,-1,-.60),
   pocket('Правый янтарный карман',amber,4.75,-3.95,1,.54),
   pocket('Правый средний розовый карман',pink,2.75,-10.6,1,-.20),
   pocket('Левый дальний янтарный карман',amber,-2.95,-12.7,-1,.12),
   pocket('Дальний циановый просвет',cyan,-.45,-23.7,1,.89)
  ],
  anchors:[
   ['rock-wall-left','R08',-5.25,.36,1.58,2.46],['rock-wall-left-back','R08',-6.14,-3.25,1.41,2.72],
   ['rock-left-flank','R08',-5.45,2.85,1.10,2.63],['rock-left-shelf','R06',-3.45,-.32,.72,.92],
   ['rock-front-left','R06',-3.56,5.53,.82,.25],['rock-left-toe','R07',-1.68,4.33,.61,.95],
   ['rock-left-chip','R07',-2.82,-.67,.62,.79],['rock-left-depth','R06',-4.94,-8.60,.93,.73],
   ['rock-left-middle','R07',-3.64,-7.50,.75,-.4],
   ['rock-wall-right','R08',5.63,1.06,1.66,.47],['rock-right-flank','R08',4.76,2.21,1.11,-.62],
   ['rock-right-back','R08',7.42,-3.73,1.35,.4],['rock-right-shelf','R06',3.12,-.66,.72,-.85],
   ['rock-front-right','R06',3.64,5.35,.91,.92],['rock-right-toe','R07',1.81,4.60,.56,.50],
   ['rock-right-chip','R07',2.38,.34,.76,.27],['rock-right-depth','R06',4.52,-13.35,.98,.42],
   ['rock-right-middle','R07',2.46,-8.39,.78,.84],
   ['pine-left','T11',-4.94,-2.28,.85,.17],['birch-right','T13',5.39,-2.12,1.20,2.62],
   ['spruce-mid','T12',4.14,-7.44,.94,.64],['pine-back','T11',-3.72,-10.8,.69,.35],
   ['spruce-right-high','T12',7.2,-12.8,.67,.16],['birch-mid-left','T13',-4.3,-14.6,.77,.34],
   ['fern-left','G11',-2.71,5.33,1.08,.63],['fern-left-small','G10',-2.4,5.82,.74,1.2],
   ['fern-left-face','G09',-4.42,3.78,.91,2.5],['fern-right','G11',3.88,3.8,1.10,.2],
   ['fern-right-face','G10',3.71,2.35,.94,.8],['fern-right-scree','G10',4.46,4.28,.73,1.36],
   ['fern-toe','G09',-2.31,-0.49,.92,1.1],['fern-shelf','G10',2.03,-1.11,.91,.4],
   ...forestEdges('pass-depth',{sculpted:true,left:-6.0,right:7.0,start:-15,count:7})
  ]
 },
 'WR-05':{
  name:'Три световые террасы',version:2,density:.32,forestProfile:'terrace-banks-2',
  camera:{mode:'edit',position:{x:1.1543,y:3.0335,z:9.5467},target:{x:-.6335,y:3.2844,z:-16.3984},fov:49.5},
  terrain:'wr05-benches',height:height05,previousTerrains:{wr05:height05Legacy},fibreGain:1.94,
  surfaceLook:{ground:'#34616e',horizon:'#114853',skyLight:1.59,moonlight:1.72,fog:.035},
  clearings:[[[-7.65,5.6],[10.3,5.6],[13.8,-13.2],[11,-21],[-5.8,-20.4],[-10,-8.7]]],
  regions:[
   zones('Янтарная нижняя терраса',amber,[
    [-2.12,1.20,1.98,1.24,.02,.4],[.99,1.64,2.19,1.14,.09,2.5],
    [3.97,2.12,2.17,1.11,.09,4.3],[6.62,2.58,2.09,.94,.05,1.7],
   ],withDepth(.46,.28,17),terraceLobe),
   zones('Розовая средняя терраса',pink,[
    [-4.64,6.30,2.10,1.08,.09,3.7],[-.15,6.96,2.16,1.08,.07,1.5],
    [3.5,7.45,2.21,1.08,.06,5.9],[7.10,7.88,2.17,1.08,.08,2.7],
   ],withDepth(.42,.28,17),terraceLobe),
   zones('Циановая верхняя терраса',cyan,[
    [-.87,12.52,2.03,.92,.04,2.4],[3.46,12.85,2.15,.98,.12,5.2],[8.45,13.31,2.18,1.08,.16,.8],
   ],withDepth(.40,.25,17),terraceLobe),
  ],
  anchors:[
   ['pine-left','T11',-8.88,-2.72,.99,.23],['birch-right','T13',8.79,-2.52,1.14,.22],
   ['spruce-right-mid','T12',7.96,-9.65,.81,.42],['pine-mid-left','T11',-8.0,-8,.77,.72],
   ['birch-mid-right','T13',7.44,-13.35,.96,-.30],['pine-upper','T11',-3.55,-19,.65,.52],
   ['spruce-upper','T12',6.9,-17.65,.68,.4],['rock-front-left','R06',-4.89,2.04,.71,.49],
   ['rock-front-right','R06',4.55,2.95,.78,.79],['rock-middle','R07',6.55,-3.80,1.16,.44],
   ['rock-path','R07',-4.66,-4.15,.99,.65],['rock-upper','R07',-2.55,-11.10,.93,.3],
   ['fern-step','G10',1.14,-3.49,.9,.2],['fern-front','G11',-.48,3.6,1.14,.42],
   ['horizon-pine','T11',-1.45,-28,.58,1.58],['horizon-spruce','T12',3,-33,.53,1.47],
   ['horizon-birch','T13',.85,-37,.84,-.4],['horizon-west','T12',-6.25,-26,.59,.38],
   ['lower-fern','G10',.44,2.5,.86,.86],['bank-fern','G09',-3.35,-2.15,1,.56],
   ...forestEdges('terrace-depth',{sculpted:true,left:-10.25,right:11.40,start:-14}),
  ],
 }
};
