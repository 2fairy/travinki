import * as THREE from '../../vendor/three/build/three.module.js';

// Opaque polygon fronds use the existing double-sided foliage role. No alpha cards.
export function buildLowPolyGround(id, variant, lod, b) {
  if (!['G01','G04'].includes(id)) return false;
  if (!Number.isInteger(lod) || lod < 0 || lod > 2 || !Number.isInteger(variant) || variant < 0) throw Error('Invalid ground asset variant/LOD');
  const positions=[];
  const tri=(a,c,d)=>positions.push(...a,...c,...d);
  const quad=(a,c,d,e)=>{tri(a,c,d);tri(a,d,e);};
  const rotate=(x,y,z,a)=>[x*Math.cos(a)-z*Math.sin(a),y,x*Math.sin(a)+z*Math.cos(a)];
  if(id==='G01'){
    const count=[4,3,2][lod];
    for(let i=0;i<count;i++){
      const a=i*2.399+variant*.37,h=.17*(.83+.17*Math.cos(i*1.7+variant)),lean=.065+.025*Math.sin(i+variant)**2;
      const p=(x,y,z)=>rotate(x,y,z,a),base=p(0,0,0),left=p(-.014,h*.5,lean*.32),ridge=p(0,h*.5,lean*.32+.004),right=p(.014,h*.5,lean*.32),tip=p(.003,h,lean);
      tri(base,left,ridge);tri(base,ridge,right);tri(left,tip,ridge);tri(ridge,tip,right);
    }
  }else{
    const count=[3,3,2][lod],pairs=[4,2,2][lod];
    for(let i=0;i<count;i++){
      const a=i*2.15+variant*.31,h=i===0?.55:.39+(i%2)*.065,reach=i===0?.12:.29;
      const p=(t,wing=0,lift=0)=>rotate(wing,h*t+lift,reach*t*t,a);
      for(let k=0;k<2;k++){const t=k*.5,u=(k+1)*.5;quad(p(t,-.008*(1-t*.5)),p(t,.008*(1-t*.5)),p(u,.008*(1-u*.5)),p(u,-.008*(1-u*.5)));}
      for(let k=0;k<pairs;k++){
        const t=.22+k*.16*(4/pairs),width=.09*(1-.45*t)*(1+.08*Math.sin(variant+k));
        for(const side of [-1,1]){
          // The leaflet root overlaps its rachis; tips rise rather than form a fan of needles.
          quad(p(t,side*.004),p(t+.025,side*width),p(t+.11,side*width*.9),p(t+.055,side*.004));
        }
      }
      tri(p(.85,-.022),p(1.0,0),p(.85,.022));
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
  b.add(geometry,'foliageLight');
  return true;
}
