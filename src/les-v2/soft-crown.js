import {Vector3} from 'three';

// Flat-shaded assets repeat vertices across faces. Join those positions for
// the averaging calculation only, retaining the original UVs, colours and indices.
export function softenCrown(source){
  const geometry=source.clone(),position=geometry.attributes.position;
  const vertices=[],byPosition=new Map(),ids=[];
  for(let i=0;i<position.count;i++){
    const point=new Vector3().fromBufferAttribute(position,i);
    const key=[point.x,point.y,point.z].map(v=>Math.round(v*10000)).join(',');
    if(!byPosition.has(key)){
      byPosition.set(key,vertices.length);
      vertices.push({point,neighbours:new Map(),normal:new Vector3()});
    }
    ids.push(byPosition.get(key));
  }
  const index=geometry.index;
  const vertexAt=i=>ids[index?index.getX(i):i];
  const count=index?.count??position.count;
  function edge(a,b){
    const links=vertices[a].neighbours;
    links.set(b,(links.get(b)??0)+1);
  }
  for(let i=0;i<count;i+=3){
    const a=vertexAt(i),b=vertexAt(i+1),c=vertexAt(i+2);
    if(a===b||a===c||b===c)continue;
    edge(a,b);edge(b,a);edge(b,c);edge(c,b);edge(c,a);edge(a,c);
  }
  for(const v of vertices){
    v.rounded=v.point.clone();
    // Preserve the shared rim between a crown and its separate underside.
    if(!v.neighbours.size || [...v.neighbours.values()].some(n=>n!==2))continue;
    const mean=new Vector3();
    for(const id of v.neighbours.keys())mean.add(vertices[id].point);
    v.rounded.lerp(mean.divideScalar(v.neighbours.size),.20);
  }
  // Use tree-local coordinates shared by all material parts and LODs. This
  // keeps the underside attached even when it lives in a separate mesh.
  for(const {point,rounded} of vertices){
    const radius=Math.hypot(point.x,point.z);
    const angle=Math.atan2(point.z,point.x);
    const lobe=Math.sin(3*angle+.6)+.55*Math.cos(5*angle-.3);
    const weight=Math.min(1,radius/2);
    const spread=1+weight*(.09*lobe-.07);
    rounded.x*=spread;
    rounded.z*=spread;
    rounded.y+=weight*radius*.12*lobe;
  }
  const face=new Vector3(),side=new Vector3();
  for(let i=0;i<count;i+=3){
    const a=vertices[vertexAt(i)],b=vertices[vertexAt(i+1)],c=vertices[vertexAt(i+2)];
    face.subVectors(b.rounded,a.rounded).cross(side.subVectors(c.rounded,a.rounded));
    a.normal.add(face);b.normal.add(face);c.normal.add(face);
  }
  for(const v of vertices)v.normal.normalize();
  const normal=geometry.attributes.normal,color=geometry.attributes.color,n=new Vector3();
  ids.forEach((id,i)=>{
    const v=vertices[id];position.setXYZ(i,v.rounded.x,v.rounded.y,v.rounded.z);
    // The source stores a different neutral tint on every triangle.
    if(color)color.setXYZ(i, .8+.2*color.getX(i), .8+.2*color.getY(i), .8+.2*color.getZ(i));
    if(v.normal.lengthSq()){
      n.fromBufferAttribute(normal,i).lerp(v.normal,.94).normalize();
      normal.setXYZ(i,n.x,n.y,n.z);
    }
  });
  geometry.computeBoundingSphere();geometry.computeBoundingBox();
  return geometry;
}
