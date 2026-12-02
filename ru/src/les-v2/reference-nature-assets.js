export const REFERENCE_NATURE_IDS = Object.freeze(['T11','T12','T13','R06','G09','R07','W07','R08','G10','G11']);

export const REFERENCE_NATURE_SOLIDS = Object.freeze({
  T11: {shape:'cylinder', radius:.56, height:8.2},
  T12: {shape:'cylinder', radius:.40, height:8.0},
  T13: {shape:'cylinder', radius:.20, height:4.7},
  R06: {shape:'box', radius:1.37, width:2.65, depth:2.12, height:.97},
  R07: {shape:'box', radius:.67, width:1.22, depth:.95, height:.40},
  R08: {shape:'box', radius:1.39, width:2.65, depth:2.12, height:1.56},
  W07: {shape:'compound', radius:1.82, height:.64, parts:[
    {shape:'capsule',a:[-1.44,.30,-.05],b:[1.48,.25,.13],radius:.33},
  ]},
});

// Separate boughs share the existing foliage and underside batches. The same
// branch tips anchor every LOD; only the number of rim facets changes.
export const woodlandTreeFamilies = new Set(['T11','T12','T13']);
function bough(b,role,x,y,z,rx,rz,height,angle,lod){
  // Each spray narrows to a hanging tip. The gaps between neighbouring
  // sprays remain in the silhouette even when the foliage texture mips out.
  const count=[7,6,4][lod],faces=[],under=[];
  const axis=[x,y+.76*height,z],base=[x,y+.19*height,z];
  const point=(a,r,h)=>[x+Math.cos(a)*rx*r,y+h*height,z+Math.sin(a)*rz*r];
  for(let i=0;i<count;i++){
    const a=angle+i*2*Math.PI/count;
    const spread=.88+.16*Math.cos(3*a+angle);
    const fork=.90*Math.PI/count;
    const left=point(a-fork,.54,.22),right=point(a+fork,.56,.27);
    const tip=point(a+.06,spread,-.03+.16*Math.sin(3*a));
    faces.push([axis,right,tip],[axis,tip,left]);
    under.push([base,tip,right],[base,left,tip]);
  }
  b.flatFaces(role,faces);b.flatFaces('foliageUnder',under);
}

function pine(b,lod,woodland) {
  const bark='barkRidge';
  b.lowpolyTaper(bark,[[0,0,0],[.05,2.4,0],[.48,5.1,.10],[.86,6.96,.35]],.52,.19,woodland);
  b.lowpolyTaper(bark,[[.24,3.35,.06],[1.07,4.68,.03],[2.35,5.66,-.62],[3.13,6.39,-.62]],.26,.045);
  b.lowpolyTaper(bark,[[.48,4.82,.14],[-.41,5.28,.27],[-1.65,6.05,.31],[-2.56,6.56,.48]],.21,.038);
  b.lowpolyTaper(bark,[[.36,4.16,.08],[.38,5.10,.52],[.43,5.77,1.43],[.4,6.46,2.13]],.18,.035);
  if(woodland){
    bough(b,'foliagePine',-1.95,6.12,.42,1.58,1.35,1.03,.22,lod);
    bough(b,'foliagePine',2.45,5.94,-.55,1.54,1.27,1.16,.83,lod);
    bough(b,'foliagePine',.66,6.79,.65,2.13,1.70,1.27,1.44,lod);
    return;
  }
  b.lowpolyCrown('foliagePine',{x:.61,z:.19,bottom:6.18,height:1.62,rx:3.60,rz:2.38,rotation:.18,sides:13,profile:4,undersideRole:'foliageUnder'});
}

function spruce(b, lod,woodland) {
  b.lowpolyTaper('barkRidge',[[0,0,0],[.03,2.2,0],[-.14,5.4,.03],[.11,7.64,.06]],.33,.05,woodland);
  const tiers=[[1.62,2.51,2.12],[3.24,2.04,1.73],[4.73,1.80,1.27],[6.03,1.83,.92]];
  tiers.forEach(([bottom,height,radius],i)=>{
    const facets=lod===0?9:lod===1?7:6;
    const rim=Array.from({length:facets},(_,j)=>{
      const angle=i*.43 + j*Math.PI*2/facets;
      const irregular=1+.16*Math.cos(angle*3+i*.8)+.10*Math.sin(angle*5+i);
      const droop=woodland ? .34*radius*Math.cos(3*angle+i):0;
      const reach=woodland?1+.16*Math.cos(3*angle+i):1;
      return [Math.cos(angle)*radius*irregular*reach,bottom+.22*Math.sin(angle*2+i)-droop,Math.sin(angle)*radius*.80*irregular*reach];
    });
    const tip=[.10*Math.sin(i+1),bottom+height,.08*Math.cos(i)];
    const underside=[0,bottom+.20,0];
    const faces=[], lower=[];
    for(let j=0;j<facets;j++){
      const a=rim[j], c=rim[(j+1)%facets];
      lower.push([underside,a,c]);
      if(lod===2){faces.push([a,tip,c]);continue;}
      const shoulder=[(a[0]+c[0])*.22, (a[1]+c[1])*.15+tip[1]*.7, (a[2]+c[2])*.22];
      faces.push([a,shoulder,c],[a,tip,shoulder],[shoulder,tip,c]);
    }
    b.flatFaces('foliageFir',faces);
    b.flatFaces('foliageUnder',lower);
  });
}

function birch(b, lod,woodland) {
  const bark='barkSilver';
  const taper=(points,root,tip,flare=false)=>b.lowpolyTaper(bark,points.map(([x,y,z])=>[x,y*.77,z]),root,tip,flare);
  const rings=taper([[0,0,0],[-.16,1.32,.02],[-.40,3.7,-.05],[-.37,5.28,.08]],.154,.028,woodland);
  taper([[-.24,2.60,-.02],[-.52,3.36,-.05],[-1.03,4.24,-.13],[-1.10,5.02,-.15]],.087,.021);
  taper([[-.34,3.50,.01],[-.23,4.0,.06],[.41,4.56,.10],[.62,5.06,.18]],.059,.016);
  taper([[-.65,3.81,-.10],[-.91,4.03,-.06],[-1.46,4.38,.23],[-1.83,4.79,.28]],.048,.012);
  if(woodland){
    bough(b,'foliageBirch',-1.54,3.55,.29,.90,.76,.98,.31,lod);
    bough(b,'foliageBirch',.41,3.62,.11,.99,.85,1.07,1.16,lod);
    bough(b,'foliageBirch',-.53,4.12,-.16,1.10,.96,.96,.68,lod);
  }else b.lowpolyCrown('foliageBirch',{x:-.55,z:.09,bottom:3.73,height:.86,rx:1.88,rz:1.57,rotation:.26,sides:12,profile:6,undersideRole:'foliageUnder'});

  if (lod === 2) return;
  const faces=[];
  const sides=rings[0].length;
  for(let i=0;i<(lod===0?21:12);i++){
    const t=(.075+.039*i)*(rings.length-1), band=Math.floor(t);
    const j=(i*5+Math.floor(i/3))%sides, k=(j+1)%sides;
    const sample=(u,level)=>{
      const height=Math.max(.01,Math.min(.99,t-band+level));
      return rings[band][j].map((value,axis)=>{
        const left=value+(rings[band+1][j][axis]-value)*height;
        const right=rings[band][k][axis]+(rings[band+1][k][axis]-rings[band][k][axis])*height;
        return left+(right-left)*u + (axis===0?.003*Math.cos((j+.5)*2*Math.PI/sides):axis===2?.003*Math.sin((j+.5)*2*Math.PI/sides):0);
      });
    };
    faces.push([sample(.08,-.026), sample(.17,.064), sample(.90,.005)]);
  }
  b.flatFaces('barkScar',faces);
}

function slab(b, lod) {
  const bottom=[[-1.20,-.10,-.52],[-.74,-.12,-.93],[.36,-.12,-.86],[1.22,-.10,-.32],
    [.94,-.10,.74],[-.36,-.10,.93],[-.98,-.12,.54]];
  const middle=[[-1.28,.21,-.43],[-.78,.24,-.95],[.42,.28,-.90],[1.23,.17,-.24],
    [.99,.16,.80],[-.27,.38,.98],[-1.10,.27,.53]];
  const ridge=[[-.83,.48,-.26],[-.58,.78,-.63],[.24,.85,-.62],[.73,.66,-.22],
    [.50,.57,.39],[-.25,.81,.55],[-.86,.49,.28]];
  const foot=[0,-.10,0], crest=[-.10,.94,-.15];
  const faces=[];
  for(let i=0;i<bottom.length;i++){
    const j=(i+1)%bottom.length;
    faces.push([foot,bottom[i],bottom[j]],[ridge[i],crest,ridge[j]]);
    if(lod===2) faces.push([bottom[i],ridge[i],ridge[j],bottom[j]]);
    else faces.push([bottom[i],middle[i],middle[j],bottom[j]],[middle[i],ridge[i],ridge[j],middle[j]]);
  }
  b.flatFaces('stoneSlab',faces);
}

const fernForms={
 G09:{
  fronds:[[.15,.40,.43],[1.53,.32,.48],[2.81,.46,.36],[4.12,.37,.46],[5.20,.42,.29]],
  byLod:[5,4,3],span:.10,material:'fernLeaf',
 },
 G10:{
  fronds:[[.42,.36,.37],[2.08,.33,.47],[3.56,.41,.30]],
  byLod:[3,3,2],span:.081,material:'fernYoungLeaf',
 },
 G11:{
  fronds:[[.42,.58,.47],[1.55,.46,.53],[2.71,.56,.38],[3.77,.44,.57],
   [4.73,.53,.45],[5.76,.56,.38],[.98,.33,.36]],
  byLod:[7,5,4],span:.115,material:'fernMatureLeaf',
 },
};

function fern(b,lod,{fronds,byLod,span:leafSpan,material}) {
  const tops=[], undersides=[];
  for(const [angle,length,height] of fronds.slice(0,byLod[lod])){
    const dx=Math.cos(angle), dz=Math.sin(angle), sx=-dz, sz=dx;
    const point=(t,side=0,rise=0)=>[dx*length*t+sx*side,height*(1.56*t-.62*t*t)+rise,dz*length*t+sz*side];
    const segments=[5,4,3][lod], leafCount=[7,5,4][lod];
    for(let i=0;i<segments;i++)b.branch('fernStem',point(i/segments),point((i+1)/segments),.009-i*.0015,.006-i*.0011);
    for(let i=0;i<leafCount;i++){
      const t=.19+.72*i/leafCount;
      const span=leafSpan*Math.sin(Math.PI*(.14+.75*t))*(1-.55*t);
      for(const sign of [-1,1]){
        const origin=point(t,0), tip=point(t+.09,span*sign,.006);
        const front=point(t+.087,span*sign*.53,.015), back=point(t+.009,span*sign*.54,.003);
        const center=point(t+.055,span*sign*.50,.024);
        const ring=sign>0?[origin,front,tip,back]:[origin,back,tip,front];
        for(let j=0;j<ring.length;j++){
          const next=ring[(j+1)%ring.length];
          tops.push([ring[j],center,next]);
          undersides.push([next,center,ring[j]]);
        }
      }
    }
  }
  b.flatFaces(material,tops);
  b.flatFaces('fernUnder',undersides);
}

function chip(b,lod) {
  const foot=[[-.58,-.06,-.18],[-.23,-.08,-.42],[.38,-.06,-.34],[.59,-.07,.04],[.18,-.06,.42],[-.45,-.05,.26]];
  const rim=[[-.49,.12,-.18],[-.18,.24,-.35],[.35,.15,-.28],[.52,.055,.04],[.13,.22,.31],[-.37,.14,.21]];
  const crest=[-.16,.35,-.07], faces=[];
  for(let i=0;i<foot.length;i++){
    const j=(i+1)%foot.length;
    faces.push([[0,-.06,0],foot[i],foot[j]]);
    if(lod===2)faces.push([foot[i],crest,foot[j]]);
    else faces.push([foot[i],rim[i],rim[j],foot[j]],[rim[i],crest,rim[j]]);
  }
  b.flatFaces('stoneChip',faces);
}

function outcrop(b,lod) {
  const foot=[[-1.17,-.47,-.53],[-.64,-.54,-1.02],[.44,-.47,-.93],[1.29,-.40,-.26],
    [1.03,-.46,.72],[-.27,-.52,1.03],[-1.14,-.45,.49]];
  const shoulder=[[-1.02,.43,-.54],[-.52,.85,-.88],[.54,1.29,-.78],[1.15,1.26,-.19],
    [.89,1.40,.59],[.15,.69,.82],[-.97,.48,.50]];
  const top=[.40,1.52,-.16], base=[0,-.52,0], faces=[];
  const seam=shoulder.map(([x,y,z],i)=>[x*1.012,(y+foot[i][1])*(.35+.09*(i%4)),z*1.025]);
  for(let i=0;i<foot.length;i++){
    const j=(i+1)%foot.length;
    faces.push([base,foot[i],foot[j]],[shoulder[i],top,shoulder[j]]);
    if(lod===2)faces.push([foot[i],shoulder[i],shoulder[j],foot[j]]);
    else faces.push([foot[i],seam[i],seam[j],foot[j]],[seam[i],shoulder[i],shoulder[j],seam[j]]);
  }
  b.flatFaces('stoneSlab',faces);
}

function felledLog(b,lod) {
  const count=[10,8,6][lod], radii=[.28,.255,.22];
  const centers=[[-1.46,.285,-.06],[-.29,.27,.025],[1.50,.235,.12]];
  const rings=centers.map(([x,y,z],i)=>Array.from({length:count},(_,j)=>{
    const angle=j*Math.PI*2/count;
    const r=radii[i]*(1+.10*Math.sin(3*angle+i*.6));
    return [x+.038*Math.sin(angle+i),y+r*Math.cos(angle),z+r*Math.sin(angle)];
  }));
  const skin=[], ringsOnCut=[], endFaces=[];
  const endRing=(center, point, scale)=>center.map((value,axis)=>value+(point[axis]-value)*scale);
  for(let j=0;j<count;j++){
    const k=(j+1)%count;
    for(let i=0;i<rings.length-1;i++)skin.push([rings[i][j],rings[i][k],rings[i+1][k],rings[i+1][j]]);
    for(const end of [0,2]){
      const ring=rings[end], center=centers[end];
      const a=end===0?ring[k]:ring[j], c=end===0?ring[j]:ring[k];
      const inside=endRing(center,a,.68), next=endRing(center,c,.68);
      endFaces.push([center,inside,next]);
      ringsOnCut.push([inside,a,c,next]);
    }
  }
  b.flatFaces('fallenBark',skin);
  b.flatFaces('woodHeart',endFaces);
  b.flatFaces('woodRings',ringsOnCut);
}

export function buildReferenceNature(id, lod, builder, woodland=false) {
  if(id==='T11') pine(builder,lod,woodland);
  else if(id==='T12') spruce(builder,lod,woodland);
  else if(id==='T13') birch(builder,lod,woodland);
  else if(id==='R06') slab(builder,lod);
  else if(Object.hasOwn(fernForms,id)) fern(builder,lod,fernForms[id]);
  else if(id==='R07') chip(builder,lod);
  else if(id==='W07') felledLog(builder,lod);
  else if(id==='R08') outcrop(builder,lod);
  else return false;
  return true;
}
