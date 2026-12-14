// Display assembly only: pockets and lock sections are not production drilling.
import * as THREE from './vendor/three.module.js';

export const HARDWARE_LIBRARY=Object.freeze([
  Object.freeze({id:'standard',name:'经典拉手',note:'平开使用 80 × 160 mm 齐平锁板与凸出拉手；推拉和折叠使用薄型扣拉。'}),
  Object.freeze({id:'square',name:'小方锁',note:'方锁板与边框齐平；外侧钥匙孔，内侧旋钮，拉手单独凸出。'}),
  Object.freeze({id:'slim',name:'细长锁',note:'窄长锁板嵌入边框；内外侧分别显示旋钮与钥匙、拉手。'}),
  Object.freeze({id:'none',name:'隐藏五金',note:'隐藏展示五金并还原完整边框，不改变门扇开合。'}),
]);
const IDS=new Set(HARDWARE_LIBRARY.map(item=>item.id));
// Centralized display cutout/body dimensions, not a measured lock machining
// template. The 80 x 160 faceplate overlaps this opening by 15 mm per edge.
export const STANDARD_LOCK_BODY_PREVIEW=Object.freeze({width:.050,height:.130,depth:.016});
const rectangle=(w,h,x=0,y=0)=>[
  new THREE.Vector2(x-w/2,y-h/2),new THREE.Vector2(x+w/2,y-h/2),
  new THREE.Vector2(x+w/2,y+h/2),new THREE.Vector2(x-w/2,y+h/2),
];
function keyPoints(y=0){
  const points=[new THREE.Vector2(-.0014,y-.005),new THREE.Vector2(.0014,y-.005)];
  for(let i=0;i<=24;i++){const a=-Math.PI/3+i/24*Math.PI*5/3;points.push(new THREE.Vector2(.0028*Math.cos(a),y+.0012+.0028*Math.sin(a)));}
  return points;
}

// Lock plates may overlap the board/glass visually. They never widen the
// existing uprights or shrink/move the board/glass opening to make room.
export function leafStileLayout({leaf,mode,style='standard',railWidth=.047}={}){
  if(!IDS.has(style))throw new Error('Unknown hardware style');
  if(!['hinged','sliding','folding'].includes(mode))throw new Error('Unknown hardware motion mode');
  if(!leaf||![leaf.width,leaf.centerX,railWidth].every(Number.isFinite)||leaf.width<.1||railWidth<=0||![1,-1].includes(leaf.direction))throw new Error('Invalid stile layout dimensions');
  const leftWidth=railWidth,rightWidth=railWidth;
  const infillWidth=leaf.width-leftWidth-rightWidth-.01;
  if(infillWidth<=0)throw new Error('Stiles leave no positive infill opening');
  return {leftWidth,rightWidth,infillCenterX:leaf.centerX+(leftWidth-rightWidth)/2,infillWidth};
}

// lockFace names the orientation of the lock's INNER face, not a request to
// remove the other face: inside => inner at -Z; outside => inner at +Z.
// lockHeightMm is the absolute height above finished floor (model Y=0).
export function hardwareMounting({leaf,mode,leafDepth=.054,style='standard',lockHeightMm=1000,baseY=0,lockFace='inside'}={}){
  if(!IDS.has(style))throw new Error('Unknown hardware style');
  if(!['hinged','sliding','folding'].includes(mode))throw new Error('Unknown hardware motion mode');
  if(!leaf)throw new Error('Hardware leaf is required');
  if(!['inside','outside'].includes(lockFace))throw new Error('Invalid inner lock face');
  if(![leaf.width,leaf.height,leaf.centerX,leafDepth,lockHeightMm,baseY].every(Number.isFinite)||leaf.width<.1||leaf.height<.3||leafDepth<=.02||leafDepth>.06||![1,-1].includes(leaf.direction))throw new Error('Invalid hardware dimensions');
  const dimensions=style==='standard'?(mode==='hinged'?[.080,.160]:[.020,.180]):style==='square'?[.034,.046]:[.024,.170];
  const enabled=style!=='none'&&!leaf.fixed&&Boolean(leaf.handle),centerY=lockHeightMm/1000-baseY;
  const wideStandard=enabled&&style==='standard'&&mode==='hinged';
  const edgeInset=wideStandard?.045:.028;
  if(enabled&&(centerY-dimensions[1]/2<.05||centerY+dimensions[1]/2>leaf.height-.05))throw new Error('Lock height outside leaf mounting area');
  const result={enabled,style,mode,leafDepth,centerX:leaf.centerX+leaf.direction*(leaf.width/2-edgeInset),centerY,
    lockHeightMm,baseY,lockFace,insideSign:lockFace==='inside'?-1:1,
    plateWidth:dimensions[0],plateHeight:dimensions[1],recessDepth:.008};
  result.infillCutout=wideStandard?{centerX:result.centerX,centerY,width:STANDARD_LOCK_BODY_PREVIEW.width,height:STANDARD_LOCK_BODY_PREVIEW.height}:null;
  result.recesses=enabled?[-1,1].map(face=>({face,centerX:result.centerX,centerY,width:result.plateWidth+.001,height:result.plateHeight+.001,depth:result.recessDepth,faceZ:face*leafDepth/2})):[];
  return result;
}

// Replace only the two upright stile boxes with this helper. A Shape opening
// and retained middle layer make genuine shallow front/back pockets, without
// CSG. Wide plates cross the infill: clip the pocket to the unchanged stile,
// and use an open-sided notch instead of a degenerate hole touching its edge.
// The caller may apply physicalUVs to each returned geometry for wood finishes.
export function buildLockPocketStile({leaf,centerX,railWidth=.047,material,...options}={}){
  const mount=hardwareMounting({leaf,...options}),depth=mount.leafDepth;
  if(!Number.isFinite(centerX)||!Number.isFinite(railWidth)||railWidth<=0||!material?.isMaterial)throw new Error('Invalid stile parameters');
  const group=new THREE.Group();group.name='lock-pocket-stile';group.userData.mounting=mount;
  const add=(geometry,x,y,z,name)=>{const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);return mesh;};
  const pocket=mount.recesses[0],left=centerX-railWidth/2,right=centerX+railWidth/2;
  if(!pocket||pocket.centerX+pocket.width/2<=left||pocket.centerX-pocket.width/2>=right){
    add(new THREE.BoxGeometry(railWidth,leaf.height,depth),centerX,leaf.height/2,0,'full-stile');return group;
  }
  const cutLeft=Math.max(left,pocket.centerX-pocket.width/2),cutRight=Math.min(right,pocket.centerX+pocket.width/2);
  const bottom=pocket.centerY-pocket.height/2,top=pocket.centerY+pocket.height/2;
  const openLeft=cutLeft<=left,openRight=cutRight>=right;let shape;
  const polygon=points=>new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
  if(openLeft&&openRight){
    add(new THREE.BoxGeometry(railWidth,bottom,depth),centerX,bottom/2,0,'stile-below-lock-opening');
    add(new THREE.BoxGeometry(railWidth,leaf.height-top,depth),centerX,(leaf.height+top)/2,0,'stile-above-lock-opening');
  }else if(openLeft)shape=polygon([[left,0],[right,0],[right,leaf.height],[left,leaf.height],[left,top],[cutRight,top],[cutRight,bottom],[left,bottom]]);
  else if(openRight)shape=polygon([[left,0],[right,0],[right,bottom],[cutLeft,bottom],[cutLeft,top],[right,top],[right,leaf.height],[left,leaf.height]]);
  else{
    shape=new THREE.Shape(rectangle(railWidth,leaf.height,centerX,leaf.height/2));
    shape.holes=[new THREE.Path(rectangle(cutRight-cutLeft,pocket.height,(cutLeft+cutRight)/2,pocket.centerY))];
  }
  if(shape){
    const geometry=new THREE.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:false});geometry.translate(0,0,-depth/2);
    add(geometry,0,0,0,'stile-with-lock-opening');
  }
  const backing=(x0,y0,x1,y1,name='pocket-middle-backing')=>{
    if(x1-x0<=1e-10||y1-y0<=1e-10)return;
    add(new THREE.BoxGeometry(x1-x0,y1-y0,depth-2*mount.recessDepth),(x0+x1)/2,(y0+y1)/2,0,name);
  };
  const body=mount.infillCutout;
  const bodyLeft=body?Math.max(cutLeft,body.centerX-body.width/2):0,bodyRight=body?Math.min(cutRight,body.centerX+body.width/2):0;
  const bodyBottom=body?Math.max(bottom,body.centerY-body.height/2):0,bodyTop=body?Math.min(top,body.centerY+body.height/2):0;
  if(body&&bodyRight>bodyLeft&&bodyTop>bodyBottom){
    // Rectangle minus its actual intersection: no hidden backing remains
    // across the through-body opening, including at the open stile edge.
    backing(cutLeft,bottom,bodyLeft,top,'pocket-backing-left');
    backing(bodyRight,bottom,cutRight,top,'pocket-backing-right');
    backing(bodyLeft,bottom,bodyRight,bodyBottom,'pocket-backing-bottom');
    backing(bodyLeft,bodyTop,bodyRight,top,'pocket-backing-top');
  }else backing(cutLeft,bottom,cutRight,top);
  group.userData.pocketKind=openLeft&&openRight?'through-width':openLeft?'left-open':openRight?'right-open':'closed';
  group.userData.pocketBounds={left:cutLeft,right:cutRight,bottom,top};
  group.userData.hasLockPocket=true;return group;
}

// Panel-local geometry: do not apply leaf.bodyZ here a second time.
// The caller owns every supplied material and disposes returned geometry only.
export function buildHardware({leaf,mode,leafDepth=.054,style='standard',materials,lockHeightMm=1000,baseY=0,lockFace='inside'}={}){
  const mount=hardwareMounting({leaf,mode,leafDepth,style,lockHeightMm,baseY,lockFace}),group=new THREE.Group();
  group.name=`door-hardware-${style}`;group.userData={hardwareStyle:style,hardwareMode:mode,mount:'flush-recess',mounting:mount};
  if(!mount.enabled)return group;
  if(!materials?.metal?.isMaterial||!materials?.dark?.isMaterial)throw new Error('Shared metal and dark materials are required');
  if(materials.plate!=null&&!materials.plate.isMaterial)throw new Error('Shared plate material must be a Three.js material');
  const {metal,dark}=materials,plateMaterial=materials.plate??metal,surface=leafDepth/2;group.position.set(mount.centerX,mount.centerY,0);
  let currentRole='body';
  const mesh=(geometry,x,y,z,material,name)=>{const object=new THREE.Mesh(geometry,material);object.name=name;object.position.set(x,y,z);object.castShadow=object.receiveShadow=true;object.userData.lockRole=currentRole;group.add(object);return object;};
  const box=(w,h,d,x,y,z,material,name)=>mesh(new THREE.BoxGeometry(w,h,d),x,y,z,material,name);
  const cylinder=(radius,length,x,y,z,material,name,normal=false)=>{const object=mesh(new THREE.CylinderGeometry(radius,radius,length,16),x,y,z,material,name);if(normal)object.rotation.x=Math.PI/2;return object;};
  const extrude=(shape,depth,x,y,z,material,name)=>{const geometry=new THREE.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:false});geometry.translate(0,0,-depth/2);return mesh(geometry,x,y,z,material,name);};
  const plate=(face,holes=[],name='flush-baseplate')=>{
    const shape=new THREE.Shape(rectangle(mount.plateWidth,mount.plateHeight));shape.holes=holes.map(points=>new THREE.Path(points));
    const object=extrude(shape,.003,0,0,face*(surface-.0015),plateMaterial,name);object.userData.flushPlate=true;return object;
  };
  const keyBacking=(face,y)=>extrude(new THREE.Shape(keyPoints()),.0008,0,y,face*(surface-.0055),dark,'keyhole');
  const thumbturn=(face,y,thin=false)=>{
    if(thin)box(.014,.007,.004,0,y,face*(surface+.002),metal,'inset-square-latch');
    else{cylinder(.004,.014,0,y,face*(surface+.007),metal,'thumbturn-stem',true);box(.019,.007,.006,0,y,face*(surface+.016),metal,'square-thumbturn');}
  };
  const recess=(face,innerW,innerH,innerY,keyY)=>{
    const holes=[rectangle(innerW,innerH,0,innerY)];if(keyY!==null)holes.push(keyPoints(keyY));
    plate(face,holes,'recess-bezel');
    box(mount.plateWidth,mount.plateHeight,.0015,0,0,face*(surface-.007),plateMaterial,'recess-baseplate');
    box(innerW,innerH,.0004,0,innerY,face*(surface-.0061),dark,'recess-pocket');
    if(keyY!==null)keyBacking(face,keyY);
  };

  if(mount.infillCutout){
    const body=box(STANDARD_LOCK_BODY_PREVIEW.width,STANDARD_LOCK_BODY_PREVIEW.height,STANDARD_LOCK_BODY_PREVIEW.depth,0,0,0,plateMaterial,'lock-body');
    body.userData.displayAssumption=true;
  }

  for(const face of [-1,1]){
    const inside=face===mount.insideSign;currentRole=inside?'inside':'outside';const z=offset=>face*(surface+offset);
    const keyY=style==='standard'?(mode==='hinged'?-.060:-.119):style==='square'?-.013:-.057;
    if(mode==='hinged'){
      plate(face,inside?[]:[keyPoints(keyY)],`${style}-baseplate`);if(!inside)keyBacking(face,keyY);
      if(style==='standard'){
        cylinder(.009,.110,0,.016,face*.077,metal,'long-pull');
        for(const y of [-.020,.050])box(.014,.014,.077-surface,0,y,face*(surface+(.077-surface)/2),metal,'pull-post');
        if(inside)thumbturn(face,keyY);
      }else if(style==='square'){
        if(inside)thumbturn(face,.008);
        else{box(.006,.028,.006,0,.007,z(.012),metal,'square-outside-pull');for(const y of [-.003,.017])box(.006,.005,.012,0,y,z(.006),metal,'square-pull-post');}
      }else if(inside)thumbturn(face,.020);
      else{
        cylinder(.005,.080,0,.020,z(.031),metal,'short-vertical-pull');
        for(const y of [-.010,.050])cylinder(.0035,.031,0,y,z(.0155),metal,'slim-pull-post',true);
      }
    }else if(style==='standard'){
      // This pull-only plate has no key cylinder; the inset lips differ by face.
      recess(face,.012,.137,0,null);
      box(.0025,inside?.078:.115,.003,-leaf.direction*.0037,0,z(.0015),metal,'inset-grip-lip');
    }else if(style==='square'){
      recess(face,.022,.022,.007,inside?null:keyY);
      if(inside)thumbturn(face,.007,true);else box(.011,.008,.003,0,.007,z(.0015),metal,'square-outside-latch');
    }else{
      recess(face,.014,.100,.020,inside?null:keyY);
      if(inside)thumbturn(face,.020,true);else box(.0025,.080,.003,-leaf.direction*.0047,.020,z(.0015),metal,'inset-slim-grip');
    }
  }
  return group;
}
