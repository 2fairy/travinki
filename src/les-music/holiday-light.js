// Each installed contour gets its own colours. Keep its authored amplitude,
// note attacks, dark addresses and travel direction, including the TD output.
const cranberry=[255,54,69], fir=[53,255,124], gold=[255,188,84], candle=[255,229,182];
const pairs=[[cranberry,gold],[fir,candle],[gold,fir],[fir,cranberry],[cranberry,candle]];

export function holidayInks(registry){
  const inks=new Uint8Array(registry.length*3);
  registry.forEach((point,i)=>{
    const group=point.groups?.find(id=>id.startsWith('music-contour/'))??point.stripId??'';
    // Physical strips in the same drawn figure share an object. A handful of
    // warm accents interrupt the longer red and evergreen passages.
    let hash=2166136261;
    for(const c of (point.objectId??'')+group)hash=Math.imul(hash^c.charCodeAt(0),16777619);
    const seed=hash>>>0, pair=pairs[seed%pairs.length];
    const along=((point.address??1)-1)/100;
    const phase=along*1.35+(seed%97)/97;
    const wave=Math.cos(phase*2*Math.PI);
    const weight=Math.max(0,Math.min(1,(wave-.30)*3));
    const blend=weight*weight*(3-2*weight);
    const color=pair[0].map((v,c)=>v+(pair[1][c]-v)*blend);
    const scale=255/Math.max(...color);
    for(let c=0;c<3;c++)inks[i*3+c]=Math.round(color[c]*scale);
  });
  return inks;
}

export function applyHolidayInks(rgb,inks){
  for(let i=0;i<rgb.length;i+=3){
    const power=Math.max(rgb[i],rgb[i+1],rgb[i+2])/255;
    rgb[i]=Math.round(inks[i]*power);
    rgb[i+1]=Math.round(inks[i+1]*power);
    rgb[i+2]=Math.round(inks[i+2]*power);
  }
}
