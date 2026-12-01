export const shapes=['cross','circle','square','triangle','diamond','star','chevron','wave','sunrise','right','left','fork'];
export const voices=['sustain','flow','echo'];
const tau=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),fract=v=>((v%1)+1)%1;
const initial=[{shape:'cross',ring:true,voice:'sustain',offset:0,cycles:2,tone:0},{shape:'right',ring:false,voice:'flow',offset:.23,cycles:3,tone:1},{shape:'left',ring:true,voice:'echo',offset:.57,cycles:4,tone:2}];
export const defaults={duration:25,colors:['#F52B13','#FF841F','#FFE7A0'],groups:[{parts:initial}]};
function part(value,i,id){const p=value&&typeof value==='object'?value:{},d=initial[i%3];return {id:typeof p.id==='string'&&/^s\d+$/.test(p.id)?p.id:id,shape:shapes.includes(p.shape)?p.shape:d.shape,ring:typeof p.ring==='boolean'?p.ring:d.ring,voice:voices.includes(p.voice)?p.voice:d.voice,offset:Number.isFinite(p.offset)?fract(p.offset):d.offset,cycles:Number.isFinite(p.cycles)?clamp(Math.round(p.cycles),1,5):d.cycles,tone:Number.isFinite(p.tone)?clamp(Math.round(p.tone),0,2):d.tone};}
export function normalize(value={}){
 const v=value&&typeof value==='object'?value:{},source=Array.isArray(v.groups)&&v.groups.length?v.groups.slice(0,24):[{parts:(Array.isArray(v.parts)?v.parts:initial).slice(0,Number.isFinite(v.columns)?clamp(Math.round(v.columns),1,3):3)}];
 let nextId=1;const seen=new Set();
 const groups=source.map(group=>({parts:(Array.isArray(group?.parts)&&group.parts.length?group.parts:initial.slice(0,1)).slice(0,3).map((raw,i)=>{let p=part(raw,i,`s${nextId++}`);if(seen.has(p.id))p.id=`s${nextId++}`;seen.add(p.id);nextId=Math.max(nextId,Number(p.id.slice(1))+1);return p;})}));
 return {duration:Number.isFinite(v.duration)?clamp(v.duration,12.5,50):25,colors:Array.isArray(v.colors)&&v.colors.length===3&&v.colors.every(c=>/^#[0-9a-f]{6}$/i.test(c))?[...v.colors]:[...defaults.colors],groups,nextId:Math.max(nextId,Number.isSafeInteger(v.nextId)?v.nextId:1)};
}
export function sequence(state){let order=0;return state.groups.flatMap((group,groupIndex)=>group.parts.map((part,slotIndex)=>({id:part.id,groupIndex,slotIndex,order:++order,shape:part.shape})));}
export function generate(count,random){
 let seed=random>>>0;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 return Array.from({length:clamp(Math.round(count),1,3)},(_,i)=>({shape:shapes[Math.floor(next()*shapes.length)],ring:next()>.4,voice:voices[i%3],offset:fract(i/3+next()*.16),cycles:2+Math.floor(next()*3),tone:i%3}));
}
// Integer harmonics share a 25-second score, so independent phrases meet at the loop seam.
export function sample(part,phase,position,branch=0){
 const t=fract(phase),local=t*part.cycles-part.offset-branch*.14;
 const breath=.5-.5*Math.cos(tau*local),arc=.5+.5*Math.sin(tau*(t-part.offset));
 const direction=part.shape==='left'?-1:1;
 const travel=.5+.5*Math.cos(tau*(direction*position-local));
 let light=part.voice==='sustain'?.12+.88*Math.pow(breath,1.5):part.voice==='flow'?Math.pow(travel,4)*(.22+.78*arc):Math.pow(breath,7)*(.3+.7*travel);
 light*=.35+.65*(.5-.5*Math.cos(tau*(t-.08)));
 return {light,colour:fract(position+t+part.tone/3+branch*.19)};
}
export function shapePaths(part){
 const lines=[],polygon=(n,start=-Math.PI/2,r=.78)=>Array.from({length:n+1},(_,i)=>[r*Math.cos(start+tau*i/n),r*Math.sin(start+tau*i/n)]);
 if(part.shape==='cross')lines.push([[-.76,-.76],[.76,.76]],[[-.76,.76],[.76,-.76]]);
 if(part.shape==='right'||part.shape==='left'){const d=part.shape==='right'?1:-1;lines.push([[-d*.9,0],[d*.9,0]],[[d*.22,-.65],[d*.9,0],[d*.22,.65]]);}
 if(part.shape==='fork')lines.push([[0,.9],[0,0],[.8,-.7]],[[0,0],[-.8,-.7]]);
 if(part.shape==='square')lines.push(polygon(4,-Math.PI/4,.82));
 if(part.shape==='triangle')lines.push(polygon(3,-Math.PI/2,.86));
 if(part.shape==='diamond')lines.push(polygon(4,-Math.PI/2,.85));
 if(part.shape==='star')lines.push(Array.from({length:11},(_,i)=>{const r=i%2?.35:.82,a=-Math.PI/2+tau*i/10;return [r*Math.cos(a),r*Math.sin(a)];}));
 if(part.shape==='chevron')lines.push([[-.72,-.62],[0,.48],[.72,-.62]]);
 if(part.shape==='wave')lines.push(Array.from({length:33},(_,i)=>[-.85+i*1.7/32,.4*Math.sin(i*tau/16)]));
 if(part.shape==='sunrise'){lines.push([[-.85,.44],[.85,.44]]);lines.push(Array.from({length:33},(_,i)=>[.65*Math.cos(Math.PI+Math.PI*i/32),.44+.65*Math.sin(Math.PI+Math.PI*i/32)]));lines.push([[0,-.65],[0,-.84]],[[-.65,-.31],[-.8,-.43]],[[.65,-.31],[.8,-.43]]);}
 if(part.shape==='circle'||part.ring)lines.push(Array.from({length:65},(_,i)=>[.65*Math.cos(tau*i/64),.65*Math.sin(tau*i/64)]));
 return lines;
}
export function draw(ctx,width,height,state,phase,zoom=1){
 ctx.fillStyle='#050606';ctx.fillRect(0,0,width,height);
 const count=state.parts.length,gap=width/(count+.35),radius=Math.min(gap*.44,height*.31)*zoom;
 const rgb=state.colors.map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)));
 ctx.lineCap='round';ctx.lineJoin='round';
 state.parts.forEach((part,i)=>{
  const cx=width/2+(i-(count-1)/2)*gap*zoom,cy=height*.5;
  shapePaths(part).forEach((points,branch)=>{
   ctx.beginPath();points.forEach(([x,y],j)=>j?ctx.lineTo(cx+x*radius,cy+y*radius):ctx.moveTo(cx+x*radius,cy+y*radius));
   ctx.strokeStyle='#20231f';ctx.lineWidth=Math.max(1,radius*.025);ctx.stroke();
   const segments=[];
   for(let j=1;j<points.length;j++){
    const a=points[j-1],b=points[j],steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*20));
    for(let k=0;k<steps;k++)segments.push([[a[0]+(b[0]-a[0])*k/steps,a[1]+(b[1]-a[1])*k/steps],[a[0]+(b[0]-a[0])*(k+1)/steps,a[1]+(b[1]-a[1])*(k+1)/steps]]);
   }
   const colors=segments.map((_,j)=>{const f=sample(part,phase,j/segments.length,branch),u=f.colour*3,a=Math.floor(u)%3,b=(a+1)%3,m=u-Math.floor(u);return rgb[a].map((v,k)=>Math.round((v+(rgb[b][k]-v)*m)*Math.sqrt(f.light)));});
   for(const glow of [true,false]){ctx.lineWidth=Math.max(glow?3:1.5,radius*(glow?.065:.024));ctx.globalAlpha=glow?.24:1;
    segments.forEach(([a,b],j)=>{ctx.strokeStyle=`rgb(${colors[j].join(',')})`;ctx.beginPath();ctx.moveTo(cx+a[0]*radius,cy+a[1]*radius);ctx.lineTo(cx+b[0]*radius,cy+b[1]*radius);ctx.stroke();});
   }
   ctx.globalAlpha=1;
  });
 });
}
