import * as THREE from 'three';

const ASSET_ROOT='./assets/showroom-polyhaven/';
const modelFiles=[
  ['sofa','Sofa_01/Sofa_01_1k.gltf'],
  ['table','modern_coffee_table_01/modern_coffee_table_01_1k.gltf'],
  ['plant','potted_plant_01/potted_plant_01_1k.gltf'],
  ['lamp','../kenney-furniture/lampRoundFloor.glb'],
];
let assetTemplates=null,surfaceTextures=null,assetPromise=null;
// Optional local-only detail. Loading never blocks the simple room, and retries
// are allowed after failure. Cached geometry/textures are immutable templates.
export async function loadShowroomAssets(){
  if(assetTemplates&&surfaceTextures)return true;
  if(assetPromise)return assetPromise;
  assetPromise=(async()=>{
    const loaded=[],textures=[];
    try{
      const {GLTFLoader}=await import('./vendor/GLTFLoader.js');
      const loader=new GLTFLoader(),textureLoader=new THREE.TextureLoader();
      for(const [name,file] of modelFiles){
        const gltf=await loader.loadAsync(new URL(ASSET_ROOT+file,import.meta.url).href);
        gltf.scene.traverse(obj=>{if(obj.material)for(const mat of Array.isArray(obj.material)?obj.material:[obj.material])for(const value of Object.values(mat))if(value?.isTexture)value.anisotropy=4;});
        loaded.push([name,gltf.scene]);
      }
      const surfaces={};
      for(const [name,folder] of [['wood','wood_floor'],['plaster','plastered_wall_04'],['fabric','fabric_pattern_07']]){
        surfaces[name]={};
        for(const [slot,file] of [['map','color'],['normalMap','normal'],['roughnessMap','roughness']]){
          // Keep the woven normal/roughness, not the bright red source colour.
          if(name==='fabric'&&slot==='map')continue;
          const tex=await textureLoader.loadAsync(new URL(`${ASSET_ROOT}${folder}/${file}.jpg`,import.meta.url).href);
          tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;
          if(slot==='map')tex.colorSpace=THREE.SRGBColorSpace;
          textures.push(tex);surfaces[name][slot]=tex;
        }
      }
      assetTemplates=new Map(loaded);surfaceTextures=surfaces;return true;
    }catch{
      // These objects were never published to a displayed room.
      for(const [,scene] of loaded)disposeShowroom(scene,{releaseTextures:true});
      for(const texture of textures)texture.dispose();
      assetPromise=null;return false;
    }
  })();
  return assetPromise;
}
function surface(kind,options){
  return new THREE.MeshStandardMaterial({...surfaceTextures?.[kind],...options});
}
function furnitureInstance(name,{width,height,x=0,z=0,rotation=0,floorY=0}={}){
  const instance=assetTemplates.get(name).clone(true);instance.name=`furniture-${name}`;
  instance.traverse(obj=>{
    if(!obj.isMesh)return;
    obj.geometry=obj.geometry.clone();
    const clone=material=>{
      const copy=material.clone();
      // Share immutable cached textures, but geometry/material lifetime is local.
      copy.envMapIntensity=.65;
      if(name==='lamp'){copy.color.setHex(copy.color.getHex()===0xffffff?0xebe0c6:0x625c51);copy.roughness=.72;}
      return copy;
    };
    obj.material=Array.isArray(obj.material)?obj.material.map(clone):clone(obj.material);
    obj.castShadow=true;obj.receiveShadow=true;
  });
  instance.rotation.y=rotation;
  const bounds=new THREE.Box3().setFromObject(instance),size=bounds.getSize(new THREE.Vector3());
  const scale=height?height/size.y:width/size.x;
  instance.scale.multiplyScalar(scale);
  const fitted=new THREE.Box3().setFromObject(instance),center=fitted.getCenter(new THREE.Vector3());
  instance.position.add(new THREE.Vector3(x-center.x,floorY-fitted.min.y,z-center.z));return instance;
}
// Metre-based projection: plank/plaster pattern scale stays constant across
// narrow/wide wall segments rather than stretching one image per wall piece.
function worldBoxUV(geometry,x,y,z,tile=2){
  const p=geometry.attributes.position,n=geometry.attributes.normal,uv=geometry.attributes.uv;
  for(let i=0;i<p.count;i++){
    if(Math.abs(n.getY(i))>.5)uv.setXY(i,(p.getX(i)+x)/tile,(p.getZ(i)+z)/tile);
    else if(Math.abs(n.getX(i))>.5)uv.setXY(i,(p.getZ(i)+z)/tile,(p.getY(i)+y)/tile);
    else uv.setXY(i,(p.getX(i)+x)/tile,(p.getY(i)+y)/tile);
  }
  uv.needsUpdate=true;return geometry;
}

// A single room in metres. Only the opening and prop placement adapt;
// never scale the room, furniture, profile sections or the door as a group.
export const ROOM=Object.freeze({width:8.6,height:3.35,depth:4.2});
// Fixed exterior apron. Ground remains below the moving door leaves; layered
// visible surfaces have distinct heights instead of coplanar decal overlays.
export const SHOWROOM_GROUND=Object.freeze({
  width:ROOM.width,depth:4.2,columns:8,rows:4,joint:.003,
  tileTop:-.002,jointTop:-.006,interiorTop:.004,thresholdTop:.006,
});
export function showroomPlan(width,height){
  if(![width,height].every(Number.isFinite)||width<=0||width>6||height<1.8||height>2.8)throw new Error('Invalid showroom opening');
  const opening=width+.008,top=height+.008;
  return {opening,top,wing:(ROOM.width-opening)/2,revealClearance:.08,plantX:Math.min(ROOM.width/2-.55,width/2+.6)};
}
export function buildShowroom(width,height){
  const group=new THREE.Group(),plan=showroomPlan(width,height);group.name='fixed-showroom';
  const detailed=Boolean(assetTemplates&&surfaceTextures);
  const materials={
    // Retain the existing plaster relief, not the weathered yellow colour map.
    wall:surface('plaster',{map:null,color:0xd7d6d0,roughness:.9,normalScale:new THREE.Vector2(.09,.09),envMapIntensity:.45}),
    back:surface('plaster',{map:null,color:0xa3a69f,roughness:.92,normalScale:new THREE.Vector2(.08,.08),envMapIntensity:.4}),
    floor:surface('wood',{color:0xf3eee6,roughness:.74,normalScale:new THREE.Vector2(.16,.16),envMapIntensity:.6}),
    stoneA:surface('plaster',{map:null,color:0x9b9e98,roughness:.82,normalScale:new THREE.Vector2(.045,.045),envMapIntensity:.35}),
    stoneB:surface('plaster',{map:null,color:0x959992,roughness:.84,normalScale:new THREE.Vector2(.045,.045),envMapIntensity:.35}),
    stoneJoint:new THREE.MeshStandardMaterial({color:0x71776f,roughness:1}),
    threshold:new THREE.MeshStandardMaterial({color:0x91988f,roughness:.65,envMapIntensity:.5}),
    wood:new THREE.MeshStandardMaterial({color:0x71563d,roughness:.65}),
    dark:new THREE.MeshStandardMaterial({color:0x534f43,roughness:.7}),
    fabric:surface('fabric',{color:0xd7cbb6,roughness:1,normalScale:new THREE.Vector2(.35,.35)}),
    pot:new THREE.MeshStandardMaterial({color:0xc2b6a4,roughness:1}),
    green:new THREE.MeshStandardMaterial({color:0x627d5d,roughness:.85}),
    trim:new THREE.MeshStandardMaterial({color:0xeee8dc,roughness:.58}),
    art:new THREE.MeshStandardMaterial({color:0xd8cdb5,roughness:1}),
    artGreen:new THREE.MeshStandardMaterial({color:0x7d8b79,roughness:1}),
    artClay:new THREE.MeshStandardMaterial({color:0xab7c64,roughness:1}),
    rugEdge:new THREE.MeshStandardMaterial({color:0xbfb099,roughness:1}),
    glow:new THREE.MeshStandardMaterial({color:0xffe6b9,emissive:0xffd18a,emissiveIntensity:.45,roughness:1}),
  };
  function block(w,h,d,x,y,z,material,{tile=2,shadow=true}={}){
    const geometry=worldBoxUV(new THREE.BoxGeometry(w,h,d),x,y,z,tile);
    const mesh=new THREE.Mesh(geometry,materials[material]);mesh.position.set(x,y,z);
    mesh.castShadow=shadow;mesh.receiveShadow=true;group.add(mesh);return mesh;
  }
  // Keep the exact front opening, but splay its inside reveals slightly so a
  // 105-degree inward leaf does not enter the back corner of the thick wall.
  // Only the opening jambs change; room footprint and door dimensions do not.
  function wallPrism(points,bottom,height,name){
    const shape=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,z)));
    const geometry=new THREE.ExtrudeGeometry(shape,{depth:height,steps:1,bevelEnabled:false});
    geometry.rotateX(Math.PI/2);geometry.translate(0,bottom+height,0);worldBoxUV(geometry,0,0,0);
    const mesh=new THREE.Mesh(geometry,materials.wall);mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
  }
  const front=plan.opening/2,back=front+plan.revealClearance;
  for(const side of [-1,1])wallPrism([[side*front,0],[side*ROOM.width/2,0],[side*ROOM.width/2,-.26],[side*back,-.26]],0,ROOM.height,`opening-wall-${side<0?'left':'right'}`);
  wallPrism([[-front,0],[front,0],[back,-.26],[-back,-.26]],plan.top,ROOM.height-plan.top,'opening-wall-header');
  block(ROOM.width,ROOM.height,.15,0,ROOM.height/2,-ROOM.depth,'back');
  for(const side of [-1,1])block(.15,ROOM.height,ROOM.depth,side*ROOM.width/2,ROOM.height/2,-ROOM.depth/2,'wall');
  block(ROOM.width,.018,ROOM.depth,0,-.005,-ROOM.depth/2,'floor',{shadow:false}).name='interior-oak-floor';

  // 32 large matte tiles, with real narrow joints over a recessed mortar bed.
  // No extra textures, bevel subdivisions, shadows or display-only scaling.
  const apron=new THREE.Group();apron.name='exterior-stone-ground';group.add(apron);
  function groundBlock(...args){const mesh=block(...args);apron.add(mesh);return mesh;}
  const ground=SHOWROOM_GROUND,cw=ground.width/ground.columns,cd=ground.depth/ground.rows;
  groundBlock(ground.width,.03,ground.depth,0,ground.jointTop-.015,ground.depth/2,'stoneJoint',{shadow:false}).name='stone-joint-bed';
  for(let row=0;row<ground.rows;row++)for(let col=0;col<ground.columns;col++){
    const x=-ground.width/2+(col+.5)*cw,z=(row+.5)*cd;
    const mesh=groundBlock(cw-ground.joint,.012,cd-ground.joint,x,ground.tileTop-.006,z,(row+col)%3?'stoneA':'stoneB',{shadow:false});
    mesh.name=`stone-tile-${row}-${col}`;
  }
  const threshold=block(plan.opening-.026,.02,.44,0,ground.thresholdTop-.01,0,'threshold',{shadow:false});threshold.name='stone-threshold-transition';

  // Small construction details provide depth without altering the opening or
  // putting furniture in the door travel zone (the first 1.4 m inside is clear).
  block(ROOM.width-.15,.12,.026,0,.064,-ROOM.depth+.092,'trim');
  for(const side of [-1,1]){
    block(.026,.12,ROOM.depth-.2,side*(ROOM.width/2-.089),.064,-ROOM.depth/2,'trim');
    block(plan.wing,.12,.025,side*(plan.opening/2+plan.wing/2),.064,.014,'trim');
  }
  block(ROOM.width-.15,.07,.14,0,ROOM.height-.15,-ROOM.depth+.16,'trim');
  block(ROOM.width-.18,.012,.04,0,ROOM.height-.19,-ROOM.depth+.22,'glow',{shadow:false});
  block(2.86,.012,1.8,0,.012,-2.7,'rugEdge',{shadow:false});
  block(2.74,.012,1.68,0,.017,-2.7,'fabric',{tile:.28,shadow:false});

  if(detailed){
    group.add(furnitureInstance('sofa',{width:2.25,z:-3.57,floorY:.025}));
    group.add(furnitureInstance('table',{width:1.08,z:-2.4,rotation:Math.PI/2,floorY:.025}));
    group.add(furnitureInstance('lamp',{height:1.65,x:1.55,z:-3.5}));
    group.add(furnitureInstance('plant',{height:1.42,x:-plan.plantX,z:.69}));
  }else{
    block(1.65,.12,.57,0,.48,-3.25,'fabric');
    block(1.65,.45,.13,0,.72,-3.5,'fabric');
    for(const x of [-.65,.65])for(const z of [-3.05,-3.44])block(.045,.42,.045,x,.21,z,'dark');
    const pot=new THREE.Mesh(new THREE.CylinderGeometry(.19,.14,.36,16),materials.pot);
    pot.position.set(-plan.plantX,.18,.65);pot.castShadow=true;group.add(pot);
    block(.026,.85,.026,-plan.plantX,.7,.65,'wood');
    for(let i=0;i<6;i++){
      const angle=i*Math.PI*2/6,leaf=new THREE.Mesh(new THREE.SphereGeometry(.18,10,8),materials.green);
      leaf.scale.set(.8,1.9,.35);leaf.rotation.set(.18,angle,(i%2?1:-1)*.42);
      leaf.position.set(-plan.plantX+Math.cos(angle)*.14,.93+(i%3)*.12,.65+Math.sin(angle)*.14);leaf.castShadow=true;group.add(leaf);
    }
  }
  // Two framed, simple colour studies, without borrowed artworks or AI assets.
  block(1.42,.92,.035,0,2.03,-ROOM.depth+.103,'wood');
  block(1.34,.84,.012,0,2.03,-ROOM.depth+.128,'art');
  block(.55,.55,.008,-.25,1.92,-ROOM.depth+.137,'artGreen');
  block(.37,.37,.009,.32,2.18,-ROOM.depth+.138,'artClay');
  block(.53,.76,.035,plan.plantX,1.85,.025,'wood');
  block(.45,.68,.012,plan.plantX,1.85,.05,'art');
  block(.25,.33,.007,plan.plantX+.03,1.79,.06,'artGreen');

  // Slightly warm, not amber: the root scene owns the main daylight/shadows.
  const fill=new THREE.PointLight(0xfff4e4,6,7,2);fill.name='showroom-neutral-fill';fill.position.set(0,2.7,-2.2);group.add(fill);
  const lampLight=new THREE.PointLight(0xffdfb5,.55,2.2,2);lampLight.name='showroom-lamp-accent';lampLight.position.set(1.55,1.48,-3.5);group.add(lampLight);
  const used=new Set();group.traverse(obj=>{if(obj.material)for(const mat of Array.isArray(obj.material)?obj.material:[obj.material])used.add(mat);});
  for(const mat of Object.values(materials))if(!used.has(mat))mat.dispose();
  group.userData.dimensions={...ROOM};group.userData.opening={width,height};
  group.userData.ground={...SHOWROOM_GROUND};
  group.userData.detail=detailed?'polyhaven':'fallback';
  group.userData.assetResolution=detailed?'1K':'';
  return group;
}
export function disposeShowroom(group,{releaseTextures=false}={}){
  const materials=new Set(),geometries=new Set(),textures=new Set();
  group.traverse(obj=>{
    if(obj.geometry)geometries.add(obj.geometry);
    if(obj.material)for(const material of Array.isArray(obj.material)?obj.material:[obj.material])materials.add(material);
  });
  for(const geometry of geometries)geometry.dispose();
  for(const material of materials){
    if(releaseTextures)for(const value of Object.values(material))if(value?.isTexture)textures.add(value);
    material.dispose();
  }
  // Only failed, unpublished source loads may release shared textures. Displayed
  // room disposal never touches cached images needed by subsequent toggles.
  if(releaseTextures){const images=new Set();for(const texture of textures){if(texture.image)images.add(texture.image);texture.dispose();}for(const image of images)image.close?.();}
}
