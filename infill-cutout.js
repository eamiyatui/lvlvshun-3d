import * as THREE from './vendor/three.module.js';

const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const signedArea=points=>points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p.x*q.y-p.y*q.x;},0)/2;
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const reverseRing=ring=>[ring[0],...ring.slice(1).reverse()];

function cleanRing(points,epsilon){
  if(!Array.isArray(points)||points.some(p=>!Number.isFinite(p?.x)||!Number.isFinite(p?.y)))throw new Error('Invalid infill contour');
  const clean=points.map(p=>({x:p.x,y:p.y})).filter((p,i,all)=>i===0||Math.hypot(p.x-all[i-1].x,p.y-all[i-1].y)>epsilon);
  if(clean.length>1&&Math.hypot(clean[0].x-clean.at(-1).x,clean[0].y-clean.at(-1).y)<=epsilon)clean.pop();
  for(let i=clean.length-1;i>=0&&clean.length>3;i--){
    const a=clean[(i+clean.length-1)%clean.length],b=clean[i],c=clean[(i+1)%clean.length];
    if(Math.abs(cross(a,b,c))<=epsilon*Math.hypot(c.x-a.x,c.y-a.y)&&(b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y)>=0)clean.splice(i,1);
  }
  if(clean.length<3||Math.abs(signedArea(clean))<=epsilon*epsilon)throw new Error('Empty infill contour');
  return clean;
}

function clipHalfPlane(polygon,axis,limit,sign,epsilon){
  const result=[];
  for(let i=0;i<polygon.length;i++){
    const a=polygon[i],b=polygon[(i+1)%polygon.length],da=sign*(a[axis]-limit),db=sign*(b[axis]-limit);
    if(da>=0)result.push(a);
    if((da<0&&db>0)||(da>0&&db<0)){
      const intersection=mix(a,b,da/(da-db));intersection[axis]=limit;result.push(intersection);
    }
  }
  const clean=result.filter((p,i)=>i===0||Math.hypot(p.x-result[i-1].x,p.y-result[i-1].y)>epsilon);
  if(clean.length>1&&Math.hypot(clean[0].x-clean.at(-1).x,clean[0].y-clean.at(-1).y)<=epsilon)clean.pop();
  return clean.length>=3&&Math.abs(signedArea(clean))>epsilon*epsilon?clean:[];
}

// Partition, rather than overlap, the four outside half-planes. Each original
// triangle contributes only real top/bottom material, even at a concave edge.
function subtractRectangle(triangle,planes,epsilon){
  const result=[];let remaining=triangle;
  for(const [axis,limit,sign] of planes){
    if(!remaining.length)break;
    const outside=clipHalfPlane(remaining,axis,limit,-sign,epsilon);
    if(outside.length)result.push(outside);
    remaining=clipHalfPlane(remaining,axis,limit,sign,epsilon);
  }
  return result;
}

function onSegment(p,a,b,epsilon){
  const length=Math.hypot(b.x-a.x,b.y-a.y);
  return Math.abs(cross(a,b,p))<=epsilon*length&&p.x>=Math.min(a.x,b.x)-epsilon&&p.x<=Math.max(a.x,b.x)+epsilon&&p.y>=Math.min(a.y,b.y)-epsilon&&p.y<=Math.max(a.y,b.y)+epsilon;
}
function ringContains(p,ring,epsilon){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[j],b=ring[i];
    if(onSegment(p,a,b,epsilon))return 0;
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside?1:-1;
}
function splitSegment(a,b,parameters,epsilon){
  const length=Math.hypot(b.x-a.x,b.y-a.y);
  const ts=[0,1,...parameters.filter(t=>t>0&&t<1)].sort((x,y)=>x-y);
  const unique=ts.filter((t,i)=>i===0||(t-ts[i-1])*length>epsilon);
  return unique.slice(1).map((t,i)=>[mix(a,b,unique[i]),mix(a,b,t)]).filter(([p,q])=>Math.hypot(q.x-p.x,q.y-p.y)>epsilon);
}
function segmentIntersectionParameters(a,b,c,d,epsilon){
  const dx=b.x-a.x,dy=b.y-a.y,ex=d.x-c.x,ey=d.y-c.y,denominator=dx*ey-dy*ex;
  const length=Math.hypot(dx,dy),otherLength=Math.hypot(ex,ey);
  if(Math.abs(denominator)>epsilon*Math.max(length,otherLength)){
    const t=((c.x-a.x)*ey-(c.y-a.y)*ex)/denominator,u=((c.x-a.x)*dy-(c.y-a.y)*dx)/denominator;
    return u>=-epsilon/otherLength&&u<=1+epsilon/otherLength?[t]:[];
  }
  if(Math.abs(cross(a,b,c))>epsilon*length)return [];
  return [c,d].map(p=>((p.x-a.x)*dx+(p.y-a.y)*dy)/(length*length));
}

function triangulateRings(rings,epsilon){
  const expected=Math.abs(signedArea(rings[0]))-rings.slice(1).reduce((sum,ring)=>sum+Math.abs(signedArea(ring)),0);
  // A bridge landing exactly on a rounded ring's start can upset Earcut.
  // Rotate cyclic indexing only; never alter a contour or accept excess area.
  for(let shift=0;shift<4;shift++){
    const capRings=rings.map(ring=>{const reverse=reverseRing(ring),start=shift%ring.length;return [...reverse.slice(start),...reverse.slice(0,start)];});
    const vertices=capRings.flat(),vectors=capRings.map(ring=>ring.map(p=>new THREE.Vector2(p.x,p.y)));
    const faces=THREE.ShapeUtils.triangulateShape(vectors[0],vectors.slice(1));
    const actual=faces.reduce((sum,indices)=>sum+Math.abs(signedArea(indices.map(index=>vertices[index]))),0);
    if(Math.abs(actual-expected)<=Math.max(1,expected)*epsilon*10)return {vertices,faces};
  }
  throw new Error('Unable to triangulate infill contour without overlapping faces');
}

/** A through-cut in local XY; the solid retains its original Z = 0..depth. */
export function createInfillGeometry({outer,holes=[],depth,cutout}){
  if(!Number.isFinite(depth)||depth<=0)throw new Error('Invalid infill depth');
  const scale=Math.max(1,...[outer,...holes].flat().map(p=>Math.max(Math.abs(p?.x??0),Math.abs(p?.y??0))));
  const epsilon=scale*1e-10;
  const contour=cleanRing(outer,epsilon),voids=holes.map(hole=>cleanRing(hole,epsilon));
  if(cutout!=null&&(!['centerX','centerY','width','height'].every(key=>Number.isFinite(cutout[key]))||cutout.width<=0||cutout.height<=0))throw new Error('Invalid infill cutout');
  const left=cutout?cutout.centerX-cutout.width/2:0,right=cutout?cutout.centerX+cutout.width/2:0,bottom=cutout?cutout.centerY-cutout.height/2:0,top=cutout?cutout.centerY+cutout.height/2:0;
  // Material is on the left of every boundary, including existing holes.
  const rings=[signedArea(contour)>0?contour:reverseRing(contour),...voids.map(ring=>signedArea(ring)<0?ring:reverseRing(ring))];
  const planes=cutout?[['x',left,1],['x',right,-1],['y',bottom,1],['y',top,-1]]:[];
  const {vertices,faces}=triangulateRings(rings,epsilon);
  const positions=[],uvs=[];
  const triangle=(a,b,c)=>{
    for(const p of [a,b,c]){positions.push(p.x,p.y,p.z);uvs.push(p.x,p.y);}
  };
  for(const indices of faces){
    const source=indices.map(index=>vertices[index]);if(signedArea(source)<0)source.reverse();
    for(const polygon of cutout?subtractRectangle(source,planes,epsilon):[source])for(let i=1;i<polygon.length-1;i++){
      const [a,b,c]=[polygon[0],polygon[i],polygon[i+1]];
      if(cross(a,b,c)<=epsilon*epsilon)continue;
      triangle({...a,z:depth},{...b,z:depth},{...c,z:depth});
      triangle({...c,z:0},{...b,z:0},{...a,z:0});
    }
  }
  const capVertexCount=positions.length/3;
  const boundaries=[];
  // Only original contour edges and the rectangular cut can produce side
  // walls. In particular, cap triangulation edges never become internal walls.
  for(const ring of rings)for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],parameters=[];
    if(!cutout){boundaries.push([a,b]);continue;}
    for(const [axis,limit] of planes)if(Math.abs(b[axis]-a[axis])>epsilon)parameters.push((limit-a[axis])/(b[axis]-a[axis]));
    for(const [p,q] of splitSegment(a,b,parameters,epsilon)){
      const midpoint=mix(p,q,.5);
      if(planes.some(([axis,limit,sign])=>sign*(midpoint[axis]-limit)<-epsilon)){boundaries.push([p,q]);continue;}
      // A coincident edge remains only if its material-facing normal points
      // outside the cut. The original edge owns it, avoiding duplicate walls.
      const normal={x:-(q.y-p.y),y:q.x-p.x};
      if(planes.some(([axis,limit,sign])=>Math.abs(midpoint[axis]-limit)<=epsilon&&sign*normal[axis]<-epsilon))boundaries.push([p,q]);
    }
  }
  const cutRing=[{x:left,y:bottom},{x:left,y:top},{x:right,y:top},{x:right,y:bottom}];
  for(let i=0;cutout&&i<4;i++){
    const a=cutRing[i],b=cutRing[(i+1)%4],parameters=[];
    for(const ring of rings)for(let j=0;j<ring.length;j++)parameters.push(...segmentIntersectionParameters(a,b,ring[j],ring[(j+1)%ring.length],epsilon));
    for(const [p,q] of splitSegment(a,b,parameters,epsilon)){
      const midpoint=mix(p,q,.5);
      if(ringContains(midpoint,rings[0],epsilon)===1&&rings.slice(1).every(ring=>ringContains(midpoint,ring,epsilon)===-1))boundaries.push([p,q]);
    }
  }
  for(const [a,b] of boundaries){
    triangle({...a,z:0},{...b,z:0},{...b,z:depth});
    triangle({...a,z:0},{...b,z:depth},{...a,z:depth});
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.addGroup(0,capVertexCount,0);geometry.addGroup(capVertexCount,positions.length/3-capVertexCount,1);
  geometry.computeVertexNormals();
  if(positions.length){geometry.computeBoundingBox();geometry.computeBoundingSphere();}
  else{geometry.boundingBox=new THREE.Box3(new THREE.Vector3(),new THREE.Vector3());geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(),0);}
  return geometry;
}
