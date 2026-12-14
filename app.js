import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
import {RoomEnvironment} from './vendor/RoomEnvironment.js';
import {layoutDoor,leafPoses,TYPE_NAMES,LIMITS,DEFAULT_DIMENSIONS,CONFIGURATIONS} from './layout.js';
import {STYLE_LIBRARY,STYLE_NAMES,STYLE_BY_ID,leafAppearance,styleDesign,styleThumbnail} from './styles.js';
import {buildShowroom,disposeShowroom,loadShowroomAssets} from './showroom.js';
import {FRAME_FINISHES,FINISH_BY_ID} from './finishes.js';
import {GLASS_LIBRARY,GLASS_BY_ID,glassNormalData} from './glass.js';
import {LIGHTING_PRESETS,physicalUVs,prepareFinishMaterial,setFinishResponse} from './surface-rendering.js';
import {createMaterialDetail} from './material-detail.js';
import {HARDWARE_LIBRARY,buildHardware,buildLockPocketStile,leafStileLayout} from './hardware.js';
import {HARDWARE_FINISHES,HARDWARE_FINISH_BY_ID,applyHardwareFinish} from './hardware-finishes.js';
import {createInfillGeometry} from './infill-cutout.js';
import {getSections} from './sections.js';
import {updateDimensionOverlay} from './annotations.js';
import {createDoorCycle,createDoorTransition,sampleDoorMotion,attachDoorInteraction} from './motion-controls.js';
import {SINGLE_OPENING_OPTIONS,singleOpeningFromId,singleOpeningId} from './opening-config.js';

const $=id=>document.getElementById(id);
const state={type:'double',width:1600,height:2200,color:'graphite',glass:'reeded',appearances:[],target:'all',stackSide:'right',slidingPairSide:'center',progress:0,playing:false,dimensions:true,showroom:false,lighting:'neutral',hardware:'standard',hardwarePlate:'graphite',hardwareHandle:'silver',lockHeightMm:1000,lockFace:'inside',hingeSide:'left',hingedOpenSide:'outward'};
const colors=FINISH_BY_ID;
const glassNames=Object.fromEntries(GLASS_LIBRARY.map(p=>[p.id,p.name]));
let renderer,scene,camera,controls,model,leaves=[],modelLayout,dirty=true,lastTime=0,view='front';
let activeMotion=null,doorInteraction=null,manipulating=false,hoveredDoor=null,hotspots=[],lastAnnotationResult=null;
let showroom,showroomKey='',sceneLoadTicket=0,cameraGesture=false,sizeEditing=false,cameraQuietUntil=0;
let materialPageAlive=true,sunLight,fillLight,rimLight,materialDetail,activePanel='',cameraTween=null;
let cameraZoomTarget=null,showroomFarDistance=18,showroomDoorFront=0;
const SHOWROOM_ORBIT_LIMIT=THREE.MathUtils.degToRad(70);
const finishTextureSets=new Map(),glassNormals=new Map();
const stage=$('stage'),host=$('canvas-host');
const materialCache=[];
function showError(message){$('error-message').textContent=message;$('error-message').hidden=false;$('load-message').hidden=true;}
function mat(options){const m=new THREE.MeshStandardMaterial(options);materialCache.push(m);return m;}
function box(parent,w,h,d,x,y,z,material){const geometry=new THREE.BoxGeometry(w,h,d);if(material===frameMat||material===glassMat)physicalUVs(geometry,material===glassMat?'glass':'wood');const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
function cylinder(parent,radius,length,x,y,z,material){const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,length,16),material);mesh.position.set(x,y,z);mesh.castShadow=true;parent.add(mesh);return mesh;}
let frameMat,trimMat,lockPlateMat,handleMat,rubberMat,glassMat;
function infillMesh(parent,points,depth,x,y,material,width,height,holes=[],centerZ=0,cutout=null){
  const geometry=createInfillGeometry({outer:points,holes,depth,cutout});
  if(!geometry.getAttribute('position')?.count){geometry.dispose();return;}
  // Metre-based UVs keep glass flute pitch and wood grain stable across shapes.
  physicalUVs(geometry,material===glassMat?'glass':'wood');
  const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,centerZ-depth/2);mesh.castShadow=material!==glassMat;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function buildInfill(panel,leaf,appearance,width,height,centerX=leaf.centerX,mounting=null){
  const x=centerX-width/2,y=(leaf.height-height)/2,sections=getSections({leafDepth:modelLayout?.leafDepth??.054});
  const cut=mounting?.infillCutout,cutout=cut?{...cut,centerX:cut.centerX-x,centerY:cut.centerY-y}:null;
  const capCutout=cutout?{...cutout,width:mounting.plateWidth,height:mounting.plateHeight}:null;
  const design=styleDesign(appearance.style,width,height,{...appearance,leafDepth:sections.leafDepth});
  for(const item of design.boards)infillMesh(panel,item.outer,item.depth,x,y,frameMat,width,height,item.holes,item.centerZ??0,cutout);
  for(const pane of design.panes)infillMesh(panel,pane,sections.infillDepth,x,y,glassMat,width,height,[],0,cutout);
  for(const item of design.bars)infillMesh(panel,item.outer,item.depth,x,y,frameMat,width,height,item.holes,item.centerZ??0,capCutout);
}
function targetIndices(){return state.target==='all'?state.appearances.map((_,i)=>i):[Number(state.target)];}
function syncAppearanceUI(){
  const indices=targetIndices(),chosen=indices.map(i=>state.appearances[i]),first=chosen[0];
  const mixed=chosen.some(a=>a.style!==first.style);
  for(const button of document.querySelectorAll('[data-style]')){const selected=!mixed&&button.dataset.style===first.style;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));}
  $('division-row').hidden=mixed||first.style!=='straight';
  $('mirror-style').disabled=!chosen.some(a=>STYLE_BY_ID[a.style].mirror);
  const mixedDivision=chosen.some(a=>a.division!==first.division);
  $('decoration').value=mixedDivision?'':first.division;
  $('leaf-target').value=state.target;
  document.body.dataset.leafStyles=JSON.stringify(state.appearances);
}
function refreshLeafTargets(){
  const closed=leafPoses(modelLayout,0);
  const order=modelLayout.leaves.map((leaf,i)=>({i,x:closed[i].x+leaf.centerX})).sort((a,b)=>a.x-b.x);
  $('leaf-target').replaceChildren(new Option('全部','all'),...order.map(({i},n)=>new Option(`第 ${n+1} 扇${modelLayout.leaves[i].fixed?' · 固定':''}`,String(i))));
  if(state.target!=='all'&&Number(state.target)>=state.appearances.length)state.target='all';
  syncAppearanceUI();
}
function buildMaterials(){
  frameMat=prepareFinishMaterial(new THREE.MeshPhysicalMaterial({color:colors[state.color].hex,metalness:.72,roughness:.32}));materialCache.push(frameMat);
  trimMat=mat({color:0x77745f,metalness:.8,roughness:.28});
  lockPlateMat=mat({});handleMat=mat({});setHardwareMaterials();
  rubberMat=mat({color:0x242e2c,roughness:.85});
  for(const preset of GLASS_LIBRARY){
    const tile=glassNormalData(preset.id);if(!tile)continue;
    const texture=new THREE.DataTexture(tile.data,tile.width,tile.height,THREE.RGBAFormat);
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.magFilter=texture.minFilter=THREE.LinearFilter;texture.repeat.set(...preset.repeat);texture.needsUpdate=true;
    glassNormals.set(preset.id,texture);
  }
  glassMat=new THREE.MeshPhysicalMaterial({metalness:0,thickness:.008,ior:1.48,envMapIntensity:1.1,normalScale:new THREE.Vector2(.2,.2)});materialCache.push(glassMat);
}
function finishTextureSet(finish){
  if(!finish.wood||!finish.texture)return null;
  const key=finish.texture;if(finishTextureSets.has(key))return finishTextureSets.get(key);
  const record={status:'loading',textures:[]};finishTextureSets.set(key,record);
  const paths=[finish.texture,finish.textureNormal,finish.textureRoughness];
  Promise.allSettled(paths.map(path=>path?new THREE.TextureLoader().loadAsync(new URL(path,import.meta.url).href):Promise.resolve(null))).then(results=>{
    const textures=results.map(r=>r.status==='fulfilled'?r.value:null);
    if(!materialPageAlive||results.some(r=>r.status==='rejected')){textures.forEach(t=>t?.dispose());record.status='failed';}
    else{
      textures.forEach((texture,i)=>{if(!texture)return;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.colorSpace=i===0?THREE.SRGBColorSpace:THREE.NoColorSpace;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());texture.needsUpdate=true;});
      record.textures=textures;record.status='ready';
    }
    if(materialPageAlive&&colors[state.color].texture===key)setMaterials();
  });
  return record;
}
function setMaterials(){
  const finish=colors[state.color],glazing=GLASS_BY_ID[state.glass],wood=finishTextureSet(finish);
  frameMat.color.setHex(finish.hex);frameMat.roughness=finish.roughness;frameMat.metalness=finish.metalness;
  frameMat.map=wood?.textures[0]||null;frameMat.normalMap=wood?.textures[1]||null;frameMat.roughnessMap=wood?.textures[2]||null;setFinishResponse(frameMat,finish,wood?.status==='ready');frameMat.needsUpdate=true;
  trimMat.color.copy(frameMat.color).lerp(new THREE.Color(0xbeb4a0),.18);
  glassMat.normalMap=glassNormals.get(state.glass)||null;glassMat.normalScale.setScalar(glazing.strength||0);
  glassMat.roughness=glazing.roughness;glassMat.transmission=glazing.transmission;glassMat.color.setHex(glazing.hex);glassMat.needsUpdate=true;
  glassMat.ior=glazing.ior;glassMat.specularIntensity=glazing.specularIntensity;glassMat.attenuationColor.setHex(glazing.attenuationColor);glassMat.attenuationDistance=glazing.attenuationDistance;
  $('detail-finish-name').textContent=finish.name;
  document.body.dataset.finishId=state.color;document.body.dataset.glassId=state.glass;document.body.dataset.finishTextureStatus=wood?.status||'solid';
  dirty=true;
}
function setHardwareMaterials(){
  for(const [part,material] of [['plate',lockPlateMat],['handle',handleMat]]){
    const id=state[part==='plate'?'hardwarePlate':'hardwareHandle'];applyHardwareFinish(material,id);
    const control=$(`hardware-${part}-color`);control.value=id;
    $(`hardware-${part}-swatch`).style.backgroundColor=`#${material.color.getHexString()}`;
  }
  document.body.dataset.hardwareFinishes=JSON.stringify({plate:state.hardwarePlate,handle:state.hardwareHandle,plateHex:lockPlateMat.color.getHexString(),handleHex:handleMat.color.getHexString()});
  dirty=true;
}
function buildModel(){
  setPlaying(false);doorInteraction?.cancel('rebuild');
  const next=layoutDoor(state.type,state.width,state.height,{stackSide:state.type==='sliding'?state.slidingPairSide:state.stackSide,hingeSide:state.hingeSide,hingedOpenSide:state.hingedOpenSide});
  if(model){scene.remove(model);model.traverse(obj=>{if(obj.geometry)obj.geometry.dispose();});}
  model=new THREE.Group();leaves=[];modelLayout=next;
  state.appearances=next.leaves.map((leaf,i)=>state.appearances[i]||leafAppearance(state.appearances[0]?.style||'straight',leaf.direction<0,state.appearances[0]?.division||'grid'));
  const {width:w,height:h,frame:f,frameDepth}=next;
  for(const x of [-w/2+f/2,w/2-f/2]){box(model,f,h,frameDepth,x,h/2,0,frameMat);box(model,.009,h-.018,.008,x-f/2+.013,h/2,frameDepth/2+.004,trimMat);}
  box(model,w,f,frameDepth,0,h-f/2,0,frameMat);
  box(model,w,.014,frameDepth+.015,0,.003,0,trimMat);
  box(model,w-.02,.008,.008,0,h-.012,frameDepth/2+.004,trimMat);
  for(const z of next.tracks||[]){box(model,next.innerWidth,.013,.013,0,.023,z,trimMat);box(model,next.innerWidth,.018,.02,0,h-f-.005,z,trimMat);}
  for(const [index,leaf] of next.leaves.entries()){
    const pivot=new THREE.Group();model.add(pivot);
    const panel=new THREE.Group();panel.position.z=leaf.bodyZ;pivot.add(panel);
    const center=leaf.centerX,rail=.047,lh=leaf.height,lw=leaf.width;
    const stiles=leafStileLayout({leaf,mode:next.mode,style:state.hardware,railWidth:rail});
    for(const [x,railWidth] of [[center-lw/2+stiles.leftWidth/2,stiles.leftWidth],[center+lw/2-stiles.rightWidth/2,stiles.rightWidth]]){
      const stile=buildLockPocketStile({leaf,centerX:x,railWidth,leafDepth:next.leafDepth,mode:next.mode,style:state.hardware,lockHeightMm:state.lockHeightMm,baseY:next.baseY,lockFace:state.lockFace,material:frameMat});
      stile.traverse(part=>{if(part.geometry)physicalUVs(part.geometry,'wood');});panel.add(stile);
    }
    for(const y of [rail/2,lh-rail/2])box(panel,lw,rail,next.leafDepth,center,y,0,frameMat);
    const hardware=buildHardware({leaf,mode:next.mode,leafDepth:next.leafDepth,style:state.hardware,lockHeightMm:state.lockHeightMm,baseY:next.baseY,lockFace:state.lockFace,materials:{metal:handleMat,plate:lockPlateMat,dark:rubberMat}});
    const mounting=hardware.userData.mounting,cut=mounting.infillCutout;
    for(const x of [center-lw/2+stiles.leftWidth+.003,center+lw/2-stiles.rightWidth-.003]){
      const cutout=cut?{...cut,centerX:cut.centerX-x,centerY:cut.centerY-rail}:null;
      infillMesh(panel,[{x:-.0035,y:0},{x:.0035,y:0},{x:.0035,y:lh-rail*2},{x:-.0035,y:lh-rail*2}],.033,x,rail,rubberMat,.007,lh-rail*2,[],0,cutout);
    }
    const glassWidth=stiles.infillWidth,glassHeight=lh-rail*2-.01;
    buildInfill(panel,leaf,state.appearances[index],glassWidth,glassHeight,stiles.infillCenterX,mounting);panel.add(hardware);
    if(next.mode!=='sliding')for(const y of [lh*.14,lh*.5,lh*.86])cylinder(pivot,.011,.082,0,y,0,trimMat);
    if(next.mode==='folding'&&(leaf.guideEnd??leaf.member===1))cylinder(pivot,.012,.036,leaf.endJointX??leaf.direction*leaf.pitch,lh+.008,leaf.endJointZ??0,trimMat);
    leaves.push({pivot,panel,hardware});
  }
  scene.add(model);refreshLeafTargets();syncText();syncShowroom();setOpening(state.progress);dirty=true;
  document.body.dataset.leafCount=String(leaves.length);document.body.dataset.doorType=state.type;
  document.body.dataset.trackCount=String(next.mode==='sliding'?next.tracks.length:0);
  document.body.dataset.hardwareId=state.hardware;document.body.dataset.sectionSpec=JSON.stringify(getSections({leafDepth:next.leafDepth}));
  document.body.dataset.hardwareMounts=JSON.stringify(leaves.map(({hardware})=>hardware.userData.mounting));
  for(const id of ['hardware-plate-color','hardware-handle-color','lock-height'])$(id).disabled=state.hardware==='none';
}
function updateTrackPreview(poses){
  const sliding=modelLayout.mode==='sliding';$('track-preview').hidden=!sliding;if(!sliding)return;
  const {innerWidth,tracks,leaves:parts}=modelLayout,pad=12,scale=216/innerWidth;
  const x=v=>pad+(v+innerWidth/2)*scale,y=t=>16+t*18;
  $('track-map').setAttribute('viewBox',`0 0 240 ${tracks.length*18+18}`);
  $('track-map').innerHTML=tracks.map((_,i)=>`<path class="track-line" d="M12 ${y(i)}H228"/>`).join('')+parts.map((leaf,i)=>{
    const cx=poses[i].x+leaf.centerX;
    return `<path class="track-leaf ${leaf.fixed?'fixed':''}" d="M${x(cx-leaf.width/2)} ${y(leaf.track)}H${x(cx+leaf.width/2)}"/>`;
  }).join('');
  $('track-map').setAttribute('aria-label',`${tracks.length}轨${parts.length}扇`);
}
function setOpening(value){
  state.progress=Math.min(1,Math.max(0,value));const poses=leafPoses(modelLayout,state.progress);
  for(let i=0;i<leaves.length;i++){const pose=poses[i];leaves[i].pivot.position.set(pose.x,pose.y,pose.z);leaves[i].pivot.rotation.y=pose.yaw;}
  const hinged=modelLayout.mode==='hinged',amount=Math.round(state.progress*(hinged?105:100));
  $('angle').value=String(amount);$('angle-value').value=`${amount}${hinged?'°':'%'}`;dirty=true;
  updateTrackPreview(poses);updateMotionState();
}
function syncText(){
  for(const key of ['width','height']){$(key).value=state[key];$(`${key}-value`).value=state[key];}
  const styles=[...new Set(state.appearances.map(a=>a.style))];
  $('color-name').value=colors[state.color].name;$('model-title').textContent=`${styles.length===1?STYLE_NAMES[styles[0]]:'混搭'} · ${TYPE_NAMES[state.type]}`;
  $('motion-label').textContent=modelLayout.mode==='sliding'?'推拉进度':modelLayout.mode==='folding'?'折叠进度':'开门角度';$('angle').max=modelLayout.mode==='hinged'?'105':'100';
  $('lock-height').value=String(state.lockHeightMm);
  $('single-opening-row').hidden=state.type!=='single';$('single-opening').value=singleOpeningId(state);
  $('hinged-open-row').hidden=modelLayout.mode!=='hinged'||state.type==='single';$('hinged-open-side').value=state.hingedOpenSide;
  updateOpeningDiagram();
}
function syncShowroom(){
  const key=`${state.width}x${state.height}`;
  if(state.showroom&&key!==showroomKey){
    if(showroom){scene.remove(showroom);disposeShowroom(showroom);}
    showroom=buildShowroom(state.width/1000,state.height/1000);scene.add(showroom);showroomKey=key;
  }
  if(showroom)showroom.visible=state.showroom;
  applyLighting();
  controls.enableZoom=true;controls.enablePan=!state.showroom;
  controls.minAzimuthAngle=state.showroom?-SHOWROOM_ORBIT_LIMIT:-Infinity;controls.maxAzimuthAngle=state.showroom?SHOWROOM_ORBIT_LIMIT:Infinity;
  controls.minPolarAngle=state.showroom?1.1:.2;
  for(const id of ['width','height','reset-size'])$(id).disabled=state.showroom;
  $('showroom').checked=state.showroom;
  $('scene-status').textContent='';
  document.body.dataset.sceneMode=state.showroom?'showroom':'free';
  document.body.dataset.roomDimensions=showroom?JSON.stringify(showroom.userData.dimensions):'';
  document.body.dataset.sceneDetail=showroom?.userData.detail||'fallback';
  dirty=true;
}
function resetDimensions(){Object.assign(state,DEFAULT_DIMENSIONS[state.type]);}
function toggleShowroom(enabled){
  const ticket=++sceneLoadTicket;
  setPlaying(false);
  // The showroom inherits the current door dimensions; only live size editing is disabled.
  state.showroom=enabled;buildModel();fitCamera(view,true);
  if(enabled){
    $('scene-status').textContent='加载中…';
    loadShowroomAssets().then(loaded=>{
      if(ticket!==sceneLoadTicket||!state.showroom)return;
      if(loaded){showroomKey='';syncShowroom();}
      else $('scene-status').textContent='陈设加载失败';
    }).catch(()=>{if(ticket===sceneLoadTicket&&state.showroom)$('scene-status').textContent='陈设加载失败';});
  }
}
function updateMotionState(){
  const moving=state.playing||manipulating;
  document.body.dataset.motionState=JSON.stringify({progress:state.progress,playing:state.playing,manipulating,kind:activeMotion?.kind??null});
  $('play').setAttribute('aria-pressed',String(state.playing));$('play').setAttribute('aria-label',state.playing?'停止':'播放');$('play').title=state.playing?'停止':'播放';
  $('play-icon').innerHTML=state.playing?'<path d="M7 5H10V19H7ZM14 5H17V19H14Z"/>':'<path d="M8 5L19 12L8 19Z"/>';
  $('snapshot').disabled=moving;dirty=true;
}
function setPlaying(playing){
  activeMotion=null;state.playing=Boolean(playing);
  if(playing){doorInteraction?.cancel('play');activeMotion=createDoorCycle({startedAt:performance.now(),reducedMotion:matchMedia('(prefers-reduced-motion:reduce)').matches});setOpening(0);}
  updateMotionState();
}
function moveDoorTo(value){
  setPlaying(false);
  if(Math.abs(state.progress-value)<.001)return;
  activeMotion=createDoorTransition({from:state.progress,to:value,startedAt:performance.now(),reducedMotion:matchMedia('(prefers-reduced-motion:reduce)').matches});
  state.playing=true;updateMotionState();
}
function fitCamera(mode=view,animate=false){
  cameraZoomTarget=null;
  // Finish accumulated orbit/pan deltas before establishing an exact named view.
  const damping=controls.enableDamping;controls.enableDamping=false;controls.update();controls.enableDamping=damping;
  view=mode;model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model),target=bounds.getCenter(new THREE.Vector3());
  // Fit the current door (including its opened leaves), not the full room shell.
  // Reserve title/tools and dimension labels; furniture/room dimensions stay fixed.
  bounds.expandByVector(new THREE.Vector3(.1,.075,.03));
  const direction=(mode==='front'?new THREE.Vector3(0,0,1):state.showroom?new THREE.Vector3(.26,.13,.956):new THREE.Vector3(.36,.16,.92)).normalize();
  const right=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),direction).normalize(),up=new THREE.Vector3().crossVectors(direction,right).normalize();
  const h=Math.max(1,host.clientHeight),w=Math.max(1,host.clientWidth),top=52,bottom=state.showroom?24:65;
  const usableY=Math.max(.4,(h-top-bottom)/h),usableX=Math.max(.58,(w-100)/w),tanV=Math.tan(THREE.MathUtils.degToRad(camera.fov)/2),tanH=tanV*camera.aspect;
  let distance=1.6;
  for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
    const p=new THREE.Vector3(x,y,z).sub(target),depth=p.dot(direction);
    distance=Math.max(distance,depth+Math.abs(p.dot(right))/(tanH*usableX),depth+Math.abs(p.dot(up))/(tanV*usableY));
  }
  distance*=1.025;
  // Orbit around the actual door centre. Reserve toolbar space with projection
  // offset in showroom mode, not by moving the rotation target above the door.
  if(state.showroom)camera.setViewOffset(w,h,0,-(top-bottom)/2,w,h);
  else{camera.clearViewOffset();target.addScaledVector(up,(top-bottom)/h*distance*tanV);}
  const position=target.clone().addScaledVector(direction,distance);
  cameraTween=animate&&document.body.dataset.ready==='true'&&!matchMedia('(prefers-reduced-motion:reduce)').matches?{from:camera.position.clone(),fromTarget:controls.target.clone(),to:position,target,start:performance.now()}:null;
  if(!cameraTween){controls.target.copy(target);camera.position.copy(position);controls.update();}
  showroomFarDistance=Math.max(12,distance*2.2);controls.minDistance=state.showroom?1.05:.8;controls.maxDistance=showroomFarDistance;camera.far=Math.max(40,distance*5);camera.updateProjectionMatrix();scene.fog.near=Math.max(9,distance*1.6);scene.fog.far=Math.max(22,distance*5);
  $('view-front').classList.toggle('selected',mode==='front');$('view-perspective').classList.toggle('selected',mode!=='front');document.body.dataset.cameraFit='door';dirty=true;
}
function constrainShowroomCamera(){
  if(!state.showroom)return;
  // All allowed views stay in front of both the wall and the current opened
  // leaves. Angle-dependent clearance permits close frontal inspection without
  // letting an oblique view cut through a leaf or the front wall.
  model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model),offset=camera.position.clone().sub(controls.target);
  showroomDoorFront=bounds.max.z;
  const radius=offset.length(),frontFactor=Math.max(.1,offset.z/Math.max(radius,.001));
  const min=Math.max(1.05,(bounds.max.z+.42-controls.target.z)/frontFactor);
  controls.minDistance=min;controls.maxDistance=Math.max(showroomFarDistance,min+.5);
  if(cameraZoomTarget!==null)cameraZoomTarget=THREE.MathUtils.clamp(cameraZoomTarget,min,controls.maxDistance);
  const safe=THREE.MathUtils.clamp(radius,min,controls.maxDistance);
  if(Math.abs(safe-radius)>.00001){camera.position.copy(controls.target).add(offset.setLength(safe));camera.lookAt(controls.target);dirty=true;}
}
function zoomShowroom(event){
  if(!state.showroom||!controls.enabled)return;
  event.preventDefault();event.stopImmediatePropagation();cameraTween=null;
  constrainShowroomCamera();
  const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?host.clientHeight:1);
  const radius=cameraZoomTarget??camera.position.distanceTo(controls.target);
  cameraZoomTarget=THREE.MathUtils.clamp(radius*Math.exp(THREE.MathUtils.clamp(delta,-1200,1200)*.001),controls.minDistance,controls.maxDistance);
  if(matchMedia('(prefers-reduced-motion:reduce)').matches){camera.position.sub(controls.target).setLength(cameraZoomTarget).add(controls.target);cameraZoomTarget=null;}
  dirty=true;
}
function updateCameraTelemetry(){
  if(!state.showroom){document.body.dataset.showroomCamera='';return;}
  // Read-only acceptance data; no camera object or editable scene is exposed.
  document.body.dataset.showroomCamera=JSON.stringify({target:controls.target.toArray(),position:camera.position.toArray(),distance:camera.position.distanceTo(controls.target),azimuth:controls.getAzimuthalAngle(),minDistance:controls.minDistance,maxDistance:controls.maxDistance,frontClearance:camera.position.z-showroomDoorFront,modelScale:model.scale.toArray(),roomScale:showroom?.scale.toArray()});
}
function project(x,y,z){const p=new THREE.Vector3(x,y,z).project(camera);return {x:(p.x*.5+.5)*host.clientWidth,y:(-.5*p.y+.5)*host.clientHeight};}
function visualMoving(){return state.playing||manipulating||cameraGesture||sizeEditing||cameraTween!==null||cameraZoomTarget!==null||performance.now()<cameraQuietUntil;}
function updateDimensions(){
  const lockAnchors=[];
  if(state.hardware!=='none')for(const item of leaves)if(item.hardware.children.length){const point=item.hardware.getWorldPosition(new THREE.Vector3());lockAnchors.push({x:point.x,y:point.y,z:point.z});}
  const moving=visualMoving(),front=camera.position.clone().sub(controls.target).normalize().dot(new THREE.Vector3(0,0,1))>.9995;
  lastAnnotationResult=updateDimensionOverlay($('dimension-overlay'),{camera,layout:modelLayout,poses:leafPoses(modelLayout,state.progress),viewportWidth:host.clientWidth,viewportHeight:host.clientHeight,lockHeightMm:state.lockHeightMm,lockAnchors,showHardware:state.hardware!=='none',enabled:!state.showroom&&view==='front'&&front,moving,compactBehavior:'hide',textStyle:'minimal',insets:{top:46,bottom:12,left:12,right:12}});
  document.body.dataset.annotationState=JSON.stringify({front,moving,view,showroom:state.showroom,reason:lastAnnotationResult.reason??null});
  const points=[];for(const x of [-modelLayout.width/2,modelLayout.width/2])for(const y of [0,modelLayout.height])for(const z of [-modelLayout.frameDepth/2,modelLayout.frameDepth/2])points.push(project(x,y,z));
  document.body.dataset.projectedDoorBounds=JSON.stringify({left:Math.min(...points.map(p=>p.x)),right:Math.max(...points.map(p=>p.x)),top:Math.min(...points.map(p=>p.y)),bottom:Math.max(...points.map(p=>p.y))});
  document.body.dataset.visualMoving=String(moving);document.body.dataset.annotationView=state.showroom?'showroom':view;
  for(const item of document.querySelectorAll('[data-static-only]'))item.hidden=moving;
  $('snapshot').disabled=moving;
  updateHotspots();
}
function resize(){const {clientWidth:w,clientHeight:h}=host;if(!w||!h)return;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();fitCamera();dirty=true;}
function tick(time){requestAnimationFrame(tick);if(document.hidden)return;if(time-lastTime<1000/60)return;lastTime=time;if(activeMotion){const sample=sampleDoorMotion(activeMotion,time);setOpening(sample.progress);if(sample.done){activeMotion=null;state.playing=false;updateMotionState();}}if(cameraTween){const t=Math.min(1,(time-cameraTween.start)/320),ease=t*t*(3-2*t);camera.position.lerpVectors(cameraTween.from,cameraTween.to,ease);controls.target.lerpVectors(cameraTween.fromTarget,cameraTween.target,ease);if(t===1)cameraTween=null;dirty=true;}if(state.showroom&&cameraZoomTarget!==null){const radius=camera.position.distanceTo(controls.target),next=THREE.MathUtils.lerp(radius,cameraZoomTarget,.22);camera.position.sub(controls.target).setLength(next).add(controls.target);if(Math.abs(next-cameraZoomTarget)<.0005){camera.position.sub(controls.target).setLength(cameraZoomTarget).add(controls.target);cameraZoomTarget=null;}dirty=true;}const moved=controls.update();if(document.body.dataset.visualMoving!==String(visualMoving()))dirty=true;if(state.showroom&&(dirty||moved||state.playing))constrainShowroomCamera();if(dirty||moved||state.playing){renderer.render(scene,camera);if(activePanel==='detail')materialDetail?.render();updateDimensions();updateCameraTelemetry();dirty=false;}}
function applyLighting(){
  const light=LIGHTING_PRESETS[state.lighting];
  renderer.toneMappingExposure=light.exposure;scene.environmentIntensity=light.environment;
  sunLight.color.setHex(light.key);sunLight.intensity=light.sun;
  fillLight.color.setHex(light.fill);fillLight.groundColor.setHex(light.ground);fillLight.intensity=light.ambient;
  rimLight.intensity=light.rim;
  document.body.dataset.lightingId=state.lighting;dirty=true;
}
function togglePanel(name,{focus=true}={}){
  const previous=activePanel;activePanel=activePanel===name?'':name;
  for(const button of document.querySelectorAll('[data-view-panel]'))button.setAttribute('aria-expanded',String(button.dataset.viewPanel===activePanel));
  for(const panel of document.querySelectorAll('[data-floating-panel]'))panel.hidden=panel.dataset.floatingPanel!==activePanel;
  if(activePanel==='detail'){
    try{materialDetail??=createMaterialDetail($('material-detail-canvas'),frameMat);materialDetail.render();}
    catch{$('material-detail-canvas').textContent='加载失败';}
  }
  if(focus&&activePanel)document.querySelector(`[data-floating-panel="${activePanel}"] button, [data-floating-panel="${activePanel}"] input`)?.focus({preventScroll:true});
  else if(focus&&previous)document.querySelector(`[data-view-panel="${previous}"]`)?.focus({preventScroll:true});
  dirty=true;
}

function hardwarePoint(index,pose,face=1){
  const leaf=modelLayout.leaves[index],part=leaves[index];
  const local=part.hardware.children.length?part.hardware.position.clone():new THREE.Vector3(leaf.centerX+leaf.direction*(leaf.width/2-.028),state.lockHeightMm/1000-modelLayout.baseY,0);
  local.z+=part.panel.position.z+face*(modelLayout.leafDepth/2+.007);
  return local.applyAxisAngle(new THREE.Vector3(0,1,0),pose.yaw).add(new THREE.Vector3(pose.x,pose.y,pose.z));
}
function screenPoint(point){
  const p=point.clone().project(camera);return {x:(p.x*.5+.5)*host.clientWidth,y:(-.5*p.y+.5)*host.clientHeight,z:p.z};
}
function updateHotspots(){
  const layer=$('interaction-hotspots');layer.hidden=visualMoving();hotspots=[];
  if(layer.hidden){layer.replaceChildren();document.body.dataset.doorHotspots='[]';return;}
  const current=leafPoses(modelLayout,state.progress),closed=leafPoses(modelLayout,0),open=leafPoses(modelLayout,1),rect=host.getBoundingClientRect();
  for(let i=0;i<leaves.length;i++){
    const leaf=modelLayout.leaves[i];if(leaf.fixed||!leaf.handle)continue;
    const center=hardwarePoint(i,current[i],0),normal=new THREE.Vector3(0,0,1).applyAxisAngle(new THREE.Vector3(0,1,0),current[i].yaw),face=camera.position.clone().sub(center).dot(normal)>=0?1:-1;
    const point=hardwarePoint(i,current[i],face),p=screenPoint(point);
    if(p.z< -1||p.z>1||p.x<20||p.x>host.clientWidth-20||p.y<46||p.y>host.clientHeight-25)continue;
    // Reject genuinely occluded handles, including a rear leaf behind an opaque front leaf.
    const ray=new THREE.Raycaster();const delta=point.clone().sub(camera.position);ray.set(camera.position,delta.clone().normalize());ray.far=Math.max(.01,delta.length()-.025);
    const ownHardware=object=>{for(let node=object;node;node=node.parent)if(node===leaves[i].hardware)return true;return false;};
    const blockers=ray.intersectObject(model,true).filter(hit=>hit.object.isMesh&&!ownHardware(hit.object)&&(hit.object.material.transmission??0)<.8);
    if(blockers.length)continue;
    const a=screenPoint(hardwarePoint(i,closed[i],face)),b=screenPoint(hardwarePoint(i,open[i],face)),dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
    const spot={id:i,x:p.x,y:p.y,clientX:rect.left+p.x,clientY:rect.top+p.y,axisX:length>5?dx/length:-leaf.direction,axisY:length>5?dy/length:0,travelPixels:Math.max(70,length)};
    hotspots.push(spot);
  }
  layer.replaceChildren(...hotspots.map(spot=>{const dot=document.createElement('span');dot.className='door-hotspot'+(hoveredDoor===spot.id?' is-near':'');dot.dataset.leaf=spot.id;dot.style.left=spot.x+'px';dot.style.top=spot.y+'px';return dot;}));
  document.body.dataset.doorHotspots=JSON.stringify(hotspots);
}
function hitDoor({clientX,clientY,pointerType}){
  if(state.playing||activePanel)return null;
  const radius=pointerType==='touch'?32:25,rect=host.getBoundingClientRect();
  // Page scrolling changes client coordinates without changing the 3D projection.
  return hotspots.map(hit=>({...hit,clientX:rect.left+hit.x,clientY:rect.top+hit.y,distance:Math.hypot(rect.left+hit.x-clientX,rect.top+hit.y-clientY)})).filter(hit=>hit.distance<radius).sort((a,b)=>a.distance-b.distance)[0]??null;
}
function updateOpeningDiagram(){
  const hinged=modelLayout.mode==='hinged',folding=modelLayout.mode==='folding';
  const w=modelLayout.width,scale=220/w,x=value=>150+value*scale,zScale=(hinged?48:23)/Math.max(...modelLayout.leaves.map(l=>l.width),.3),y=value=>38+value*zScale;
  const poses=leafPoses(modelLayout,hinged?.22:folding?.65:0);
  const leftJamb=x(-modelLayout.innerWidth/2),rightJamb=x(modelLayout.innerWidth/2);
  let markup='<text x="150" y="9" text-anchor="middle">室内</text><text x="150" y="75" text-anchor="middle">室外</text>';
  markup+='<path class="opening-closed" d="M'+leftJamb+' 38H'+rightJamb+'"/>';
  markup+='<path class="opening-jamb" d="M'+leftJamb+' 31V45M'+rightJamb+' 31V45"/>';
  modelLayout.leaves.forEach((leaf,i)=>{
    const pose=poses[i],point=local=>({x:pose.x+Math.cos(pose.yaw)*local+Math.sin(pose.yaw)*(leaf.bodyZ||0),z:pose.z-Math.sin(pose.yaw)*local+Math.cos(pose.yaw)*(leaf.bodyZ||0)});
    const a=point(leaf.centerX-leaf.width/2),b=point(leaf.centerX+leaf.width/2);
    markup+='<path class="opening-leaf" d="M'+x(a.x)+' '+y(a.z)+'L'+x(b.x)+' '+y(b.z)+'"/>';
    if(leaf.handle&&!leaf.fixed&&state.hardware!=='none'){
      const tip=point(leaf.centerX+leaf.direction*leaf.width/2);
      markup+='<rect class="opening-tip" x="'+(x(tip.x)-2)+'" y="'+(y(tip.z)-2)+'" width="4" height="4"/>';
    }
  });
  $('opening-map').innerHTML=markup;
  if(state.type==='single')$('opening-map').setAttribute('aria-label',singleOpeningFromId(singleOpeningId(state)).label);
  else $('opening-map').setAttribute('aria-label',TYPE_NAMES[state.type]);
}
async function saveSnapshot(){
  if(visualMoving())return;
  const button=$('snapshot'),filename='铝铝顺-'+TYPE_NAMES[state.type]+'-'+state.width+'x'+state.height+'.png';button.disabled=true;
  try{
    renderer.render(scene,camera);updateDimensions();
    const output=document.createElement('canvas');output.width=renderer.domElement.width;output.height=renderer.domElement.height;
    const ctx=output.getContext('2d');ctx.drawImage(renderer.domElement,0,0);
    if(lastAnnotationResult?.visible){
      const data=new XMLSerializer().serializeToString($('dimension-overlay')),url=URL.createObjectURL(new Blob([data],{type:'image/svg+xml;charset=utf-8'}));
      try{const picture=new Image();picture.src=url;await picture.decode();ctx.drawImage(picture,0,0,output.width,output.height);}finally{URL.revokeObjectURL(url);}
    }
    const blob=await new Promise(resolve=>output.toBlob(resolve,'image/png'));if(!blob)throw Error('image conversion failed');
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  }catch(error){console.error(error);showError('图片保存失败，请重试。');}finally{button.disabled=visualMoving();}
}

function bindUI(){
  for(const [id,key] of [['hardware-plate-color','hardwarePlate'],['hardware-handle-color','hardwareHandle']]){
    $(id).replaceChildren(...HARDWARE_FINISHES.map(finish=>new Option(finish.name,finish.id)));
    $(id).value=state[key];$(id).addEventListener('change',e=>{if(!Object.hasOwn(HARDWARE_FINISH_BY_ID,e.target.value))return;state[key]=e.target.value;setHardwareMaterials();});
  }
  for(const button of document.querySelectorAll('[data-view-panel]'))button.addEventListener('click',()=>togglePanel(button.dataset.viewPanel));
  for(const button of document.querySelectorAll('[data-close-panel]'))button.addEventListener('click',()=>togglePanel(''));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&activePanel){togglePanel('');e.preventDefault();}});
  document.addEventListener('pointerdown',e=>{if(activePanel&&!e.target.closest('[data-floating-panel], [data-view-panel]'))togglePanel('',{focus:false});});
  for(const button of document.querySelectorAll('[data-lighting]'))button.addEventListener('click',()=>{
    state.lighting=button.dataset.lighting;for(const b of document.querySelectorAll('[data-lighting]'))b.setAttribute('aria-pressed',String(b===button));applyLighting();
  });
  for(const button of document.querySelectorAll('[data-hardware]'))button.addEventListener('click',()=>{
    state.hardware=button.dataset.hardware;for(const b of document.querySelectorAll('[data-hardware]'))b.setAttribute('aria-pressed',String(b===button));buildModel();
  });
  for(const button of document.querySelectorAll('[data-type]'))button.addEventListener('click',()=>{
    if(CONFIGURATIONS[state.type].family!==button.dataset.type)changeConfiguration(button.dataset.type);
  });
  $('configuration').addEventListener('change',e=>changeConfiguration(e.target.value));
  $('stack-side').addEventListener('change',e=>{
    const selected=CONFIGURATIONS[state.type];
    const pair=state.type==='sliding',nextSide=e.target.value,previous=pair?state.slidingPairSide:state.stackSide;
    if(!((selected.family==='sliding'&&selected.groups===1)||selected.foldCount)||!['left','right',...(pair?['center']:[])].includes(nextSide))return;
    if(nextSide===previous)return;
    // Direction changes motion, not the user's left-to-right appearance design.
    if((previous==='left')!==(nextSide==='left')){
      state.appearances.reverse();
      if(state.target!=='all')state.target=String(state.appearances.length-1-Number(state.target));
    }
    setPlaying(false);state.progress=0;if(pair)state.slidingPairSide=nextSide;else state.stackSide=nextSide;syncConfigurationUI();buildModel();
  });
  for(const button of document.querySelectorAll('[data-opening]'))button.addEventListener('click',()=>moveDoorTo(Number(button.dataset.opening)));
  $('showroom').addEventListener('change',e=>toggleShowroom(e.target.checked));
  $('reset-size').addEventListener('click',()=>{if(state.showroom)return;resetDimensions();buildModel();fitCamera();});
  for(const button of document.querySelectorAll('[data-style-category]'))button.addEventListener('click',()=>{
    for(const b of document.querySelectorAll('[data-style-category]'))b.setAttribute('aria-pressed',String(b===button));
    for(const card of document.querySelectorAll('[data-style]'))card.hidden=button.dataset.styleCategory!=='all'&&STYLE_BY_ID[card.dataset.style].category!==button.dataset.styleCategory;
    $('style-library').scrollTop=0;
  });
  for(const key of ['width','height'])$(key).addEventListener('input',e=>{if(state.showroom){syncText();return;}state[key]=Number(e.target.value);buildModel();fitCamera();});
  for(const button of document.querySelectorAll('[data-color]'))button.addEventListener('click',()=>{state.color=button.dataset.color;const finish=colors[state.color];if(finishTextureSets.get(finish.texture)?.status==='failed')finishTextureSets.delete(finish.texture);for(const b of document.querySelectorAll('[data-color]')){b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));}setMaterials();syncText();});
  for(const button of document.querySelectorAll('[data-finish-group]'))button.addEventListener('click',()=>{
    for(const b of document.querySelectorAll('[data-finish-group]'))b.setAttribute('aria-pressed',String(b===button));
    for(const card of document.querySelectorAll('[data-color]'))card.hidden=button.dataset.finishGroup!=='all'&&colors[card.dataset.color].group!==button.dataset.finishGroup;
    $('finish-library').scrollTop=0;
  });
  for(const button of document.querySelectorAll('[data-config-jump]'))button.addEventListener('click',()=>document.querySelector(`.${button.dataset.configJump}`).scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'}));
  $('glass').addEventListener('change',e=>{state.glass=e.target.value;setMaterials();syncText();});
  $('leaf-target').addEventListener('change',e=>{state.target=e.target.value;syncAppearanceUI();});
  for(const button of document.querySelectorAll('[data-style]'))button.addEventListener('click',()=>{
    for(const i of targetIndices())state.appearances[i]={...state.appearances[i],style:button.dataset.style};
    buildModel();fitCamera(view,true);
  });
  $('decoration').addEventListener('change',e=>{if(!e.target.value)return;for(const i of targetIndices())state.appearances[i]={...state.appearances[i],division:e.target.value};buildModel();});
  $('mirror-style').addEventListener('click',()=>{for(const i of targetIndices())if(STYLE_BY_ID[state.appearances[i].style].mirror)state.appearances[i].mirror=!state.appearances[i].mirror;buildModel();});
  $('angle').addEventListener('input',e=>{setPlaying(false);setOpening(Number(e.target.value)/Number(e.target.max));});$('play').addEventListener('click',()=>setPlaying(!state.playing));
  $('view-front').addEventListener('click',()=>fitCamera('front',true));$('view-perspective').addEventListener('click',()=>fitCamera('perspective',true));$('fit-view').addEventListener('click',()=>fitCamera(view,true));
  $('snapshot').addEventListener('click',saveSnapshot);
  $('lock-height').addEventListener('change',e=>{const value=Number(e.target.value);if(!Number.isFinite(value)||value<700||value>1400){e.target.value=String(state.lockHeightMm);return;}state.lockHeightMm=value;buildModel();});
  $('single-opening').addEventListener('change',e=>{const option=singleOpeningFromId(e.target.value);if(state.type!=='single'||!option)return;state.hingeSide=option.hingeSide;state.hingedOpenSide=option.hingedOpenSide;state.progress=0;buildModel();});
  $('hinged-open-side').addEventListener('change',e=>{if(modelLayout.mode!=='hinged'||state.type==='single'||!['inward','outward'].includes(e.target.value))return;state.hingedOpenSide=e.target.value;state.progress=0;buildModel();});
  doorInteraction=attachDoorInteraction({element:renderer.domElement,controls,hitTest:hitDoor,getProgress:()=>state.progress,setProgress:setOpening,onToggle:()=>moveDoorTo(state.progress<.5?1:0),onManipulating:value=>{if(value){setPlaying(false);cameraTween=null;cameraZoomTarget=null;}manipulating=value;updateMotionState();},onHover:hit=>{hoveredDoor=hit?.id??null;renderer.domElement.style.cursor=hit?'ew-resize':'';dirty=true;}});
  const endSizeEdit=()=>{sizeEditing=false;dirty=true;};
  for(const id of ['width','height']){
    $(id).addEventListener('pointerdown',()=>{if(!state.showroom){sizeEditing=true;dirty=true;}});
    $(id).addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key)){sizeEditing=true;dirty=true;}});
    $(id).addEventListener('keyup',endSizeEdit);$(id).addEventListener('change',endSizeEdit);
  }
  window.addEventListener('pointerup',endSizeEdit);window.addEventListener('pointercancel',endSizeEdit);
  window.addEventListener('blur',()=>{cameraGesture=false;endSizeEdit();setPlaying(false);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)setPlaying(false);});
}
function syncConfigurationUI(){
  const selected=CONFIGURATIONS[state.type],family=selected.family;
  for(const b of document.querySelectorAll('[data-type]')){const active=b.dataset.type===family;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));}
  const choices=Object.entries(CONFIGURATIONS).filter(([id,c])=>c.family===family&&!['folding-left','folding-right'].includes(id));
  $('configuration').replaceChildren(...choices.map(([id,c])=>new Option(c.name,id)));$('configuration').value=state.type;
  $('configuration-row').hidden=choices.length<2;$('configuration').disabled=choices.length<2;
  const directional=(family==='sliding'&&selected.groups===1)||Boolean(selected.foldCount);
  const pair=state.type==='sliding';
  $('stack-side').replaceChildren(...[...(pair?[new Option('相向','center')]:[]),new Option('向右','right'),new Option('向左','left')]);
  $('stack-side-label').textContent='方向';
  $('stack-side-row').hidden=!directional;$('stack-side').value=pair?state.slidingPairSide:state.stackSide;
  document.querySelector('.motion-section').hidden=!directional&&!['single','double','asymmetric'].includes(family);
}
function changeConfiguration(type){
  if(type===state.type)return;
  setPlaying(false);state.progress=0;state.type=type;const [min,max]=LIMITS[type];resetDimensions();$('width').min=min;$('width').max=max;
  syncConfigurationUI();buildModel();fitCamera(view,true);
}
try{
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'default'});renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=1;host.appendChild(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();setPlaying(false);showError('显示中断，请刷新。');});renderer.domElement.addEventListener('webglcontextrestored',()=>location.reload());
  scene=new THREE.Scene();scene.background=new THREE.Color(0xeeeee7);scene.fog=new THREE.Fog(0xeeeee7,9,22);
  camera=new THREE.PerspectiveCamera(36,1,.05,40);controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.1;controls.maxPolarAngle=Math.PI*.49;controls.minPolarAngle=.2;
  controls.addEventListener('change',()=>{cameraQuietUntil=performance.now()+160;dirty=true;});
  controls.addEventListener('start',()=>{cameraGesture=true;cameraTween=null;cameraZoomTarget=null;dirty=true;});
  controls.addEventListener('end',()=>{cameraGesture=false;dirty=true;});
  renderer.domElement.addEventListener('wheel',zoomShowroom,{capture:true,passive:false});
  const environment=new RoomEnvironment();const pmrem=new THREE.PMREMGenerator(renderer);const envTarget=pmrem.fromScene(environment,.04);scene.environment=envTarget.texture;environment.dispose();pmrem.dispose();
  fillLight=new THREE.HemisphereLight(0xf4f7ff,0xb6b7b1,1.05);scene.add(fillLight);const sun=sunLight=new THREE.DirectionalLight(0xfffaf3,2.15);sun.position.set(-3.5,6,4.5);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-5;sun.shadow.camera.right=5;sun.shadow.camera.top=6;sun.shadow.camera.bottom=-5;sun.shadow.normalBias=.012;sun.shadow.bias=-.00015;sun.shadow.radius=3;scene.add(sun);
  rimLight=new THREE.DirectionalLight(0xe7efff,.65);rimLight.position.set(4,3,-2);scene.add(rimLight);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(70,70),new THREE.MeshStandardMaterial({color:0xe4e7dc,roughness:.95}));floor.rotation.x=-Math.PI/2;floor.position.y=-.014;floor.receiveShadow=true;scene.add(floor);
  $('style-count').textContent=`${STYLE_LIBRARY.length} 款`;
  $('finish-count').textContent=`${FRAME_FINISHES.length} 色`;
  $('glass').replaceChildren(...GLASS_LIBRARY.map(p=>new Option(p.name,p.id)));$('glass').value=state.glass;
  $('single-opening').replaceChildren(...SINGLE_OPENING_OPTIONS.map(p=>new Option(p.label,p.id)));
  for(const hardware of HARDWARE_LIBRARY){const button=document.createElement('button');button.type='button';button.dataset.hardware=hardware.id;button.setAttribute('aria-pressed',String(hardware.id===state.hardware));button.textContent=hardware.name;$('hardware-options').appendChild(button);}
  for(const [id,light] of Object.entries(LIGHTING_PRESETS)){const button=document.createElement('button');button.type='button';button.dataset.lighting=id;button.setAttribute('aria-pressed',String(id===state.lighting));button.textContent=light.name;$('lighting-options').appendChild(button);}
  for(const finish of FRAME_FINISHES){
    const button=document.createElement('button');button.type='button';button.className='finish-card'+(finish.wood?' wood-finish':'');button.dataset.color=finish.id;button.title=finish.name;button.setAttribute('aria-label',finish.name);button.setAttribute('aria-pressed',String(finish.id===state.color));button.classList.toggle('active',finish.id===state.color);
    button.style.setProperty('--finish-color','#'+finish.hex.toString(16).padStart(6,'0'));
    const chip=document.createElement('i');chip.setAttribute('aria-hidden','true');const name=document.createElement('span');name.textContent=finish.name;button.append(chip,name);$('finish-library').appendChild(button);
  }
  for(const style of STYLE_LIBRARY){
    const button=document.createElement('button');button.type='button';button.className='style-card';button.dataset.style=style.id;button.setAttribute('aria-pressed','false');
    button.title=style.name;button.innerHTML=`<svg viewBox="0 0 48 70" aria-hidden="true">${styleThumbnail(style.id)}</svg><span>${style.name}</span>`;
    $('style-library').appendChild(button);
  }
  syncConfigurationUI();buildMaterials();setMaterials();buildModel();bindUI();new ResizeObserver(resize).observe(host);resize();renderer.render(scene,camera);updateDimensions();$('load-message').hidden=true;document.body.dataset.ready='true';requestAnimationFrame(tick);
  window.addEventListener('pagehide',()=>{sceneLoadTicket++;materialPageAlive=false;setPlaying(false);doorInteraction?.dispose();controls.dispose();materialDetail?.dispose();glassNormals.forEach(t=>t.dispose());finishTextureSets.forEach(r=>r.textures.forEach(t=>t?.dispose()));materialCache.forEach(m=>m.dispose());if(showroom)disposeShowroom(showroom);envTarget.dispose();renderer.dispose();});
}catch(error){console.error(error);showError('加载失败，请刷新或开启浏览器硬件加速。');}
