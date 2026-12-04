import {treeSparks} from './tree-sparks.js';
// The sky samples one baked panorama; each clearing uses one ground-detail mesh.
import * as THREE from 'three';
import {queryWalk} from '../les-v2/spatial.js';
import {shadeGround,tintForestFloor} from './depth-forest.js?v=forest-soil2';
import {snowSurfaceMaterial} from '../les-v2/snow-surfaces.js';

const tau=Math.PI*2;
function smooth(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

function twilight(compact){
  const canvas=document.createElement('canvas');
  canvas.width=compact?512:1024;canvas.height=canvas.width/2;
  const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(canvas.width,canvas.height);
  for(let x=0;x<canvas.width;x++){
    const az=tau*x/canvas.width;
    const west=Math.pow((1+Math.cos(az-.7))*.5,3);
    const ridge=.033+.016*Math.sin(3*az)+.009*Math.cos(7*az)+.003*Math.sin(19*az);
    const fold=.024*Math.sin(3*az)+.013*Math.cos(7*az+.5);
    for(let y=0;y<canvas.height;y++){
      const altitude=(.5-y/(canvas.height-1))*Math.PI;
      const air=Math.exp(-Math.max(0,altitude)*2.4);
      const glow=west*Math.exp(-Math.abs(altitude-.095)*5);
      const band=altitude-fold-.043*Math.sin(2*az+altitude*4);
      const cloud=smooth(.045,.085,band)*(1-smooth(.13,.22,band))*(.40+.25*Math.cos(az+band*12));
      const veil=smooth(.23,.29,band)*(1-smooth(.33,.46,band))*(.23+.17*Math.sin(az*2));
      const land=1-smooth(ridge-.008,ridge+.009,altitude);
      const shade=1-cloud-veil;
      const i=(y*canvas.width+x)*4;
      pixels.data[i]=(11+26*air+48*glow)*shade*(1-land)+19*land;
      pixels.data[i+1]=(21+35*air+14*glow)*shade*(1-land)+45*land;
      pixels.data[i+2]=(40+32*air+7*glow)*shade*(1-land)+54*land;
      pixels.data[i+3]=255;
    }
  }
  ctx.putImageData(pixels,0,0);
  const sky=new THREE.CanvasTexture(canvas);
  sky.wrapS=THREE.RepeatWrapping;sky.colorSpace=THREE.SRGBColorSpace;
  return sky;
}

function twilightDome(texture){
  const material=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    uniforms:{panorama:{value:texture},drift:{value:new THREE.Vector3()},tone:{value:1}},
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      #include <common>
      uniform sampler2D panorama;
      uniform vec3 drift;
      uniform float tone;
      varying vec3 direction;
      void main(){
        vec3 ray=normalize(direction);
        vec2 uv=equirectUv(ray);
        // Keep the ridge still; shift only the broad layers above it.
        float air=smoothstep(.055,.18,ray.y);
        uv.x+=air*(.012*drift.x+.008*ray.y*drift.y);
        uv.y+=air*.0025*drift.y*ray.z;
        vec3 color=texture2D(panorama,uv).rgb;
        float lilac=drift.y*(.6+.4*ray.x);
        float teal=drift.x*(.6+.4*ray.z);
        color*=1.+air*(lilac*vec3(.13,-.035,.065)+teal*vec3(-.055,.07,.045)
                       +drift.z*vec3(.055,.018,-.018));
        gl_FragColor=vec4(color*.39685*tone,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),material);
  mesh.frustumCulled=false;mesh.renderOrder=1000;
  return mesh;
}

export function groundCover(site,ground,random,material,index,countPatches){
  const positions=[],colors=[];
  const foliage=new THREE.Color(),highlight=new THREE.Color();
  const sockets=site.registry.filter(p=>p.position && p.status==='used');
  function triangle(a,b,c,tint,tip=tint){
    positions.push(...a,...b,...c);colors.push(tint.r,tint.g,tint.b,tint.r,tint.g,tint.b,tip.r,tip.g,tip.b);
  }
  for(let patch=0;patch<countPatches;patch++){
    const socket=sockets.length && sockets[Math.floor(random()*sockets.length)].position;
    const near=patch%3!==0 && socket;
    const x=near?socket.x+(random()-.5)*7:site.x+(random()-.5)*34;
    const z=near?socket.z+(random()-.5)*7:site.z-5+(random()-.5)*34;
    const type=random(),spread=.25+random()*1.45;
    const count=type<.44?10:type<.7?5:3;
    for(let j=0;j<count;j++){
      const px=x+(random()-.5)*spread,pz=z+(random()-.5)*spread;
      const angle=tau*random(),dx=Math.cos(angle),dz=Math.sin(angle);
      const size=.08+random()*.15;
      // Include the longest tip, so even a slanted leaf or twig stays outside bark.
      if(queryWalk(index,{x:px,y:ground(px,pz),z:pz},{radius:size*2.15,height:.33}).blockers.length)continue;
      const point=(s,w,h)=>{
        const vx=px+s*dx-w*dz,vz=pz+s*dz+w*dx;
        return [vx,ground(vx,vz)+.005+h,vz];
      };
      if(type<.44){ // Folded leaves, warm litter and cooler undersides.
        foliage.set(random()<.5?'#73634e':'#675940').multiplyScalar(.68+random()*.55);
        highlight.copy(foliage).multiplyScalar(1.55);
        const root=point(0,0,0),tip=point(size,0,.018),rib=point(size*.5,0,.034);
        for(const side of [-1,1]){
          const edge=point(size*.4,side*size*.26,.012);
          triangle(root,edge,rib,foliage,highlight);triangle(rib,edge,tip,foliage);
        }
      }else if(type<.70){ // Sedge fans with a shared root and bent tips.
        foliage.set('#52684d');highlight.set('#a2a989');
        for(let blade=0;blade<5;blade++){
          const w=(blade-2)*size*.27,tip=point(size*(.25+random()*.6),w,size*(.35+random()));
          triangle(point(0,-.011,0),point(0,.011,0),tip,foliage,highlight);
        }
      }else if(type<.87){ // Short forked twigs lying on the terrain.
        foliage.set('#675b4f');highlight.set('#847363');
        const end=point(size*2.1,0,.028);
        triangle(point(0,-.018,.012),point(0,.018,.012),end,foliage,highlight);
        triangle(point(size,-.013,.019),point(size,.014,.019),point(size*1.65,size*.44,.036),foliage);
      }else{ // Low moss cushions, each with a slightly uneven silhouette.
        foliage.set('#526249').multiplyScalar(.7+random()*.42);highlight.copy(foliage).multiplyScalar(1.55);
        const top=point(.01,0,size*.35);
        for(let k=0;k<6;k++){
          const a=k*tau/6,b=(k+1)*tau/6;
          triangle(point(size*Math.cos(a),size*.7*Math.sin(a),0),point(size*Math.cos(b),size*.7*Math.sin(b),0),top,foliage,highlight);
        }
      }
    }
  }
  // Bake open sprays into the existing ground-cover batch.
  const floorVertices=positions.length/3;
  if(sockets.length){
    // Preserve the reviewed WR-09 layout while giving each clearing its own seed.
    let state=5723+((Number(site.id.slice(-2))||9)-9)*7919;
    const r=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    let planted=0;
    for(let n=0;n<150 && planted<(countPatches<60?10:17);n++){
      const anchor=sockets[Math.floor(r()*sockets.length)].position,a=r()*tau,d=1.4+3*r();
      const x=anchor.x+Math.cos(a)*d,z=anchor.z+Math.sin(a)*d,y=ground(x,z);
      const kind=planted%3,h=[.33,.68,1.12][kind]*(.85+.30*r()),w=[.66,.47,.42][kind];
      if(sockets.some(p=>(p.position.x-x)**2+(p.position.z-z)**2<(w+.34)**2)
        || !queryWalk(index,{x,y,z},{radius:w+.12,height:h}).ok)continue;
      planted++;
      for(let j=0;j<[12,15,10][kind];j++){
        const a=tau*(j*.618+r()*.13),dx=Math.cos(a),dz=Math.sin(a),reach=w*(.5+.5*r()),rise=h*(.55+.45*r());
        const pos=(u,side,lift)=>[x+dx*reach*u-dz*side,y+rise*u**.78+lift,z+dz*reach*u+dx*side];
        foliage.set('#665547');triangle(pos(0,-.013,0),pos(0,.013,0),pos(1,0,0),foliage);
        for(let l=0;l<6;l++){
          const u=.29+l*.105,side=l%2?1:-1,breadth=(.10+.07*r())*(1.15-u*.58);
          foliage.set(l%3?'#667455':'#4c6048');highlight.copy(foliage).multiplyScalar(1.55);
          const base=pos(u,0,0),tip=pos(u+.11,side*breadth,.035),rib=pos(u+.08,side*breadth*.48,.052);
          triangle(base,pos(u-.02,side*breadth*.55,.018),rib,foliage,highlight);
          triangle(rib,pos(u-.02,side*breadth*.55,.018),tip,foliage,highlight);
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.userData.floorVertices=floorVertices;
  geo.computeVertexNormals();geo.computeBoundingSphere();
  return new THREE.Mesh(geo,material);
}

export function woodlandBackdrop(scene,ground,sites,index,skyEnergy,skylight,toneStrength=()=>.45,trees=[],readRoles=()=>null,compact=false){
  const motes=treeSparks(trees);scene.add(motes.points);
  const sky=twilight(compact),dome=twilightDome(sky),previous=scene.background;
  scene.background=null;scene.add(dome);
  const drift=dome.material.uniforms.drift.value;
  const baseLight=skylight.color.clone(),baseFog=scene.fog.color.clone();
  const reflected=new THREE.Color();
  const bounce={sky:{value:new THREE.Color()},ground:{value:new THREE.Color()}};
  let lastTime=null,seconds=0,phrase=0,leafActivity=0;
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  let snowMaterial;
  let seed=93761;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const patches=Array.from(sites.values(),site=>groundCover(site,ground,random,material,index,compact?48:105));
  scene.add(...patches);
  return {bounce,shadeGround,tintForestFloor,
    setSnowOnSurfaces(enabled){
      if(enabled && !snowMaterial)snowMaterial=snowSurfaceMaterial(material,'groundCover');
      for(const patch of patches)patch.material=enabled?snowMaterial:material;
    },
    captureSkyLight(){baseLight.copy(skylight.color);baseFog.copy(scene.fog.color);},
    reset(){},tick(now,eye){
      if(eye)for(const patch of patches){
        // Vertices are in world coordinates. Keep a full clearing visible
        // until even its nearest details are beyond the foreground.
        const {center,radius}=patch.geometry.boundingSphere;
        const dx=center.x-eye.x,dz=center.z-eye.z;
        patch.visible=dx*dx+dz*dz<(radius+28)**2;
      }
      const dt=lastTime===null?0:Math.min(.25,Math.max(0,(now-lastTime)/1000));
      lastTime=now;seconds+=dt;
      const amount=toneStrength(),roles=readRoles();
      const energy=skyEnergy();
      const activity=Math.min(1,energy*1.45+.4*(roles?.tree??0));
      leafActivity+=(activity-leafActivity)*(-Math.expm1(-dt/(activity>leafActivity?.45:1.4)));
      motes.update(seconds,leafActivity);
      phrase+=(energy-phrase)*(-Math.expm1(-dt/3.5));
      drift.set(Math.sin(seconds*tau/94)*amount,(Math.sin(seconds*tau/137)+1.8*(roles?.tint??0))*amount,phrase*amount);
      const tone=1+amount*(.13*Math.sin(seconds*tau/41)+.07*Math.sin(seconds*tau/67)+.13*phrase+.85*(roles?.sky??0));
      dome.material.uniforms.tone.value=tone;
      // The hemisphere light and distant haze share the dome's lilac, teal
      // and warm components. Modulate their base colours without accumulating tint.
      reflected.setRGB(1+.13*drift.y-.055*drift.x+.055*drift.z,
        1-.035*drift.y+.07*drift.x+.018*drift.z,
        1+.065*drift.y+.045*drift.x-.018*drift.z);
      skylight.color.copy(baseLight).multiply(reflected).multiplyScalar(tone);
      bounce.sky.value.copy(skylight.color);
      bounce.ground.value.copy(skylight.groundColor).multiplyScalar(tone);
      scene.fog.color.copy(baseFog).multiply(reflected).multiplyScalar(tone).lerp(baseFog,.35);
      return true;
    },
    dispose(){scene.remove(motes.points);motes.dispose();scene.background=previous;scene.remove(dome);dome.geometry.dispose();dome.material.dispose();sky.dispose();scene.remove(...patches);for(const patch of patches)patch.geometry.dispose();material.dispose();snowMaterial?.dispose();}};
}
