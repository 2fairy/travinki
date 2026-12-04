const roles = {
  bark:'bark', barkPale:'beresta', deadWood:'bark', stone:'slate', stonePale:'slate',
  barkRidge:'bark', barkSilver:'beresta', foliagePine:'needles',
  foliageFir:'needles', foliageBirch:'leaves', foliageUnder:'needles', stoneSlab:'slate',
  fernLeaf:'leaves', fernYoungLeaf:'leaves', fernMatureLeaf:'leaves', fernUnder:'leaves', fallenBark:'bark', woodHeart:'beresta',
  woodRings:'beresta', stoneChip:'slate',
};

export function surfaceTextureStyle(role) { return roles[role]; }

const settings = {
  bark: {bands:[12,3], grain:.24, contrast:.16, tint:[.95,1,1.02]},
  beresta: {bands:[5,12], grain:.12, contrast:.14, tint:[.99,1.02,1.01]},
  needles: {bands:[12,9], grain:.20, contrast:.24, tint:[.92,.99,1.04]},
  leaves: {bands:[8,11], grain:.20, contrast:.22, tint:[.96,1.05,1.00]},
  slate: {bands:[7,12], grain:.19, contrast:.26, tint:[.96,.99,1.05]},
  snow: {bands:[8,5], grain:.12, contrast:.30, tint:[1,1,1]},
  soil: {bands:[6,6], grain:.22, contrast:.18, tint:[.94,1.01,1.02]},
};

function sample(x, y, salt) {
  let hash=Math.imul(x+123,19349663)^Math.imul(y+73,83492791)^salt;
  hash=Math.imul(hash^(hash>>>16),0x45d9f3b);
  return ((hash^(hash>>>16))>>>0)/0x100000000;
}

function pattern(u, v, cols, rows, salt) {
  const x=u*cols, y=v*rows, i=Math.floor(x), j=Math.floor(y);
  const a=x-i, b=y-j, c=a*a*(3-2*a), d=b*b*(3-2*b);
  const point=(dx,dy)=>sample((i+dx)%cols,(j+dy)%rows,salt);
  return (point(0,0)*(1-c)+point(1,0)*c)*(1-d)+(point(0,1)*(1-c)+point(1,1)*c)*d;
}

// Two independent noise fields and a litter mask share one mipmapped tile.
function forestFloorTexture(){
  const size=256,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,i=(y*size+x)*4;
    data[i]=255*(.72*pattern(u,v,5,7,419)+.28*pattern(u,v,13,11,811));
    data[i+1]=255*(.66*pattern(u,v,11,9,1421)+.34*sample(x,y,761));
    data[i+3]=255;
  }
  for(let n=0;n<640;n++){
    const x=sample(n,0,1241)*size,y=sample(n,1,723)*size;
    const angle=sample(n,2,1751)*2.5+3*pattern(x/size,y/size,4,4,131),dx=Math.cos(angle),dy=Math.sin(angle);
    const leaf=n%6===0,length=leaf?3+sample(n,3,677)*4:2+sample(n,3,677)*6,width=leaf?2.45:.65;
    for(let j=Math.floor(y-length);j<=y+length;j++)for(let k=Math.floor(x-length);k<=x+length;k++){
      const along=((k-x)*dx+(j-y)*dy)/length,across=(-(k-x)*dy+(j-y)*dx)/width;
      const taper=leaf?Math.max(.05,1-Math.abs(along)):.86;
      const ink=Math.max(0,1-along*along-(across/taper)**2);
      const i=(((j+size)%size)*size+(k+size)%size)*4+2;
      data[i]=Math.max(data[i],Math.round(ink*220));
    }
  }
  return {data,size};
}

// Tileable, deterministic albedo data. Three uses the same mipmapped tile
// across all instances of a surface rather than sampling per-tree noise.
export function makeSurfaceTexture(style) {
  if(style==='forestFloor')return forestFloorTexture();
  if(style==='woodland'){
    const size=128, data=new Uint8Array(size*size*4);
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const u=i/size,v=j/size;
      const tone=.65*pattern(u,v,6,7,811)+.35*pattern(u,v,19,21,733);
      const offset=(j*size+i)*4;
      data[offset]=Math.round(255*tone);
      // Directional fissures share the detail tile with the foliage mask.
      const ridge=pattern(u,v,24,3,471)+.24*pattern(u,v,47,9,639);
      data[offset+1]=Math.round(255*Math.min(1,ridge));
      data[offset+3]=255;
    }
    return {data,size};
  }
  const spec=settings[style];
  if(!spec) throw RangeError(`Unknown surface texture: ${style}`);
  const size=128, data=new Uint8Array(size*size*4), [cols, rows]=spec.bands;
  for(let j=0;j<size;j++) for(let i=0;i<size;i++){
    const u=(i+.5)/size, v=(j+.5)/size;
    const coarse=pattern(u,v,cols,rows,911);
    const fine=pattern(u,v,32,29,1541);
    const grain=sample(i,j,8134)-.5;
    const tone=.90+spec.contrast*(coarse*.74+fine*.26-.5)+spec.grain*grain;
    const offset=(j*size+i)*4;
    for(let c=0;c<3;c++)data[offset+c]=Math.round(255*Math.max(.42,Math.min(1,tone*spec.tint[c])));
    data[offset+3]=255;
  }
  return {data,size};
}

// Project each flat triangle onto its dominant plane. Bark is stretched
// along the trunk; stone and foliage retain two comparable surface axes.
export function textureCoordinates(role, positions, normals) {
  const vertical = role==='barkRidge'||role==='barkSilver';
  const uv=[];
  for(let i=0;i<positions.length;i+=9){
    const [x,y,z]=normals.slice(i,i+3).map(Math.abs);
    const axis=y>=x&&y>=z?1:x>=z?0:2;
    for(let j=i;j<i+9;j+=3){
      const horizontal=positions[j+(axis===0?2:0)];
      const elevation=positions[j+(axis===1?2:1)];
      uv.push(horizontal*(vertical?1.9:.65),elevation*(vertical?.47:.65));
    }
  }
  return uv;
}
