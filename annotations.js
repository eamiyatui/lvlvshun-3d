// Screen-space presentation dimensions; never production or machining data.
import * as THREE from './vendor/three.module.js';

const clamp=(value,min,max)=>Math.min(Math.max(value,min),Math.max(min,max));
const finite=point=>point&&[point.x,point.y,point.z].every(Number.isFinite);
const round=value=>Math.round(value*100)/100;
const textWidth=text=>18+[...text].reduce((sum,char)=>sum+(char.charCodeAt(0)>255?12.5:7),0);
const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
const within=(a,b)=>a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&a.bottom<=b.bottom;

function safeRect(width,height,insets={}){
  const left=clamp(insets.left??16,4,Math.max(4,width/4));
  const right=width-clamp(insets.right??16,4,Math.max(4,width/4));
  const top=clamp(insets.top??180,4,Math.max(4,height-155));
  const bottom=height-clamp(insets.bottom??55,4,Math.max(4,Math.min(height/4,height-top-88)));
  return {left,right,top,bottom};
}

function labelAt(text,x,y,rotation=0){
  const width=textWidth(text),height=24;
  const rotated=Math.abs(rotation)===90,bw=rotated?height:width,bh=rotated?width:height;
  return {text,x,y,width,height,rotation,box:{left:x-bw/2,right:x+bw/2,top:y-bh/2,bottom:y+bh/2}};
}

function projectFactory(camera,width,height){
  camera.updateMatrixWorld();
  return point=>{
    if(!finite(point))return null;
    const eye=new THREE.Vector3(point.x,point.y,point.z).applyMatrix4(camera.matrixWorldInverse);
    if(eye.z>=-camera.near)return null;
    const ndc=eye.applyMatrix4(camera.projectionMatrix);
    if(![ndc.x,ndc.y,ndc.z].every(Number.isFinite))return null;
    return {x:(ndc.x*.5+.5)*width,y:(-.5*ndc.y+.5)*height};
  };
}

// Same stile-centre convention as hardware.js. Actual group world positions may
// be supplied instead, so annotation placement remains correct if hardware evolves.
export function lockWorldAnchors(layout,poses,lockHeightMm){
  if(!layout?.leaves||!Number.isFinite(lockHeightMm)||lockHeightMm<=0||lockHeightMm>=layout.height*1000)return [];
  return layout.leaves.flatMap((leaf,index)=>{
    const pose=poses?.[index];
    if(!leaf.handle||leaf.fixed||!pose||![pose.x,pose.z,pose.yaw].every(Number.isFinite))return [];
    const localX=leaf.centerX+leaf.direction*(leaf.width/2-.028),localZ=leaf.bodyZ||0;
    const cos=Math.cos(pose.yaw),sin=Math.sin(pose.yaw);
    return [{x:pose.x+cos*localX+sin*localZ,y:lockHeightMm/1000,z:pose.z-sin*localX+cos*localZ}];
  });
}

function dimensionPath(anchors,axis,rail,safe){
  if(!anchors.every(Boolean))return '';
  const [start,end]=anchors.map(point=>({x:clamp(point.x,safe.left,safe.right),y:clamp(point.y,safe.top,safe.bottom)}));
  const p=(x,y)=>`${round(x)},${round(y)}`;
  if(axis==='x')return `M${p(start.x,start.y)}L${p(start.x,rail)}M${p(end.x,end.y)}L${p(end.x,rail)}M${p(start.x,rail)}L${p(end.x,rail)}M${p(start.x,rail-4)}L${p(start.x,rail+4)}M${p(end.x,rail-4)}L${p(end.x,rail+4)}`;
  return `M${p(start.x,start.y)}L${p(rail,start.y)}M${p(end.x,end.y)}L${p(rail,end.y)}M${p(rail,start.y)}L${p(rail,end.y)}M${p(rail-4,start.y)}L${p(rail+4,start.y)}M${p(rail-4,end.y)}L${p(rail+4,end.y)}`;
}

/**
 * layout and poses are metre-based layoutDoor / leafPoses data. lockHeightMm is
 * measured from world y=0, NOT from leaf bottom. lockAnchors are world positions.
 * This function only reads model data. Its result is also the export overlay data.
 */
export function computeDimensionAnnotations({camera,layout,poses,viewportWidth,viewportHeight,lockHeightMm,showHardware=true,hasLock=true,enabled=true,moving=false,insets,lockAnchors,compactBehavior='labels',textStyle='full'}={}){
  const empty={visible:false,annotations:[],viewportWidth,viewportHeight,compact:false};
  if(!enabled||moving)return {...empty,reason:moving?'moving':'disabled'};
  if(!camera?.isCamera||!layout||![layout.width,layout.height,viewportWidth,viewportHeight].every(value=>Number.isFinite(value)&&value>0)||viewportWidth<80||viewportHeight<100)return {...empty,reason:'unavailable'};
  const safe=safeRect(viewportWidth,viewportHeight,insets),project=projectFactory(camera,viewportWidth,viewportHeight);
  const w=layout.width,h=layout.height,z=(layout.frameDepth||.125)/2;
  const point=(x,y,z)=>project({x,y,z});
  const groundLeft=point(-w/2,0,z),groundRight=point(w/2,0,z),topLeft=point(-w/2,h,z);
  const corners=[];
  for(const x of [-w/2,w/2])for(const y of [0,h])for(const depth of [-z,z])corners.push(point(x,y,depth));
  const valid=corners.filter(Boolean);
  const bounds=valid.length?{left:Math.min(...valid.map(p=>p.x)),right:Math.max(...valid.map(p=>p.x)),top:Math.min(...valid.map(p=>p.y)),bottom:Math.max(...valid.map(p=>p.y))}:null;
  const annotations=[
    {id:'width',valueMm:Math.round(w*1000),text:`外框宽 ${Math.round(w*1000)} mm`,anchors:[groundLeft,groundRight]},
    {id:'height',valueMm:Math.round(h*1000),text:`外框高 ${Math.round(h*1000)} mm`,anchors:[groundLeft,topLeft]},
  ];
  const locks=showHardware&&hasLock?(lockAnchors??lockWorldAnchors(layout,poses,lockHeightMm)).filter(anchor=>finite(anchor)&&anchor.y>0&&anchor.y<h):[];
  const projectedLocks=locks.map(anchor=>({anchor,screen:project(anchor)})).filter(item=>item.screen).sort((a,b)=>b.screen.x-a.screen.x);
  if(locks.length){
    // Prefer the rightmost visible lock, with a floor point directly beneath it.
    const chosen=projectedLocks[0]||{anchor:locks[0],screen:null},valueMm=Math.round(chosen.anchor.y*1000);
    annotations.push({id:'lock',valueMm,text:`锁高 ${valueMm} mm（距地）`,worldAnchor:{...chosen.anchor},anchors:[project({...chosen.anchor,y:0}),chosen.screen]});
  }
  if(textStyle==='minimal')for(const item of annotations)item.text=String(item.valueMm);
  let compact=!bounds||valid.length!==8||viewportWidth<460;
  if(!compact){
    const widthRail=bounds.bottom+22,heightRail=bounds.left-22,lockRail=bounds.right+22;
    for(const item of annotations){
      if(item.id==='width'){
        item.label=labelAt(item.text,(bounds.left+bounds.right)/2,widthRail+17);
        item.path=dimensionPath(item.anchors,'x',widthRail,safe);
      }else{
        const rail=item.id==='height'?heightRail:lockRail;
        const y=item.anchors.every(Boolean)?(item.anchors[0].y+item.anchors[1].y)/2:(bounds.top+bounds.bottom)/2;
        item.label=labelAt(item.text,rail+(item.id==='height'?-17:17),y,-90);
        item.path=dimensionPath(item.anchors,'y',rail,safe);
      }
      if(!within(item.label.box,safe)||overlap(item.label.box,bounds))compact=true;
    }
  }
  if(compact){
    if(compactBehavior==='hide')return {...empty,reason:'insufficient-rail-space',bounds,safe};
    // Zoomed-in/narrow views cannot promise a clear exterior rail. Keep all
    // values readable in one reserved edge band rather than laying them over
    // the model centre or pretending clipped extension lines are measurements.
    const available=safe.right-safe.left,gap=6,rows=[];
    let row=[],used=0;
    for(const item of annotations){
      const width=Math.min(textWidth(item.text),available);
      if(row.length&&used+gap+width>available){rows.push(row);row=[];used=0;}
      row.push({item,width});used+=(used?gap:0)+width;
    }
    if(row.length)rows.push(row);
    const totalHeight=rows.length*28-4,roomAbove=bounds?safe.top+totalHeight+8<=bounds.top:false;
    const roomBelow=bounds?bounds.bottom+8+totalHeight<=safe.bottom:false;
    const top=roomBelow?safe.bottom-totalHeight:roomAbove?safe.top:safe.bottom-totalHeight;
    for(const [rowIndex,entries] of rows.entries()){
      const rowWidth=entries.reduce((sum,entry)=>sum+entry.width,0)+gap*(entries.length-1);
      let x=safe.left+(available-rowWidth)/2;
      for(const {item,width} of entries){
        item.label=labelAt(item.text,x+width/2,top+rowIndex*28+12);
        item.label.width=width;item.label.box={left:x,right:x+width,top:top+rowIndex*28,bottom:top+rowIndex*28+24};
        item.label.textLength=width<textWidth(item.text)?Math.max(20,width-16):null;
        item.path='';x+=width+gap;
      }
    }
  }
  return {visible:true,viewportWidth,viewportHeight,compact,safe,bounds,annotations};
}

const SVG_NS='http://www.w3.org/2000/svg';
const set=(node,attributes)=>{for(const [name,value] of Object.entries(attributes))node.setAttribute(name,String(value));};
function ensure(svg,id,tag){
  let node=svg.querySelector(`#${id}`);
  if(!node){node=svg.ownerDocument.createElementNS(SVG_NS,tag);node.id=id;svg.appendChild(node);}
  return node;
}

// All paint/text attributes are inline so a serialized copy paints identically
// when composited over the WebGL canvas during image export.
export function updateDimensionOverlay(svg,options){
  const result=computeDimensionAnnotations(options);
  svg.style.display=result.visible?'block':'none';
  svg.setAttribute('data-annotation-mode',result.visible?(result.compact?'compact':'rails'):'hidden');
  if(!result.visible)return result;
  set(svg,{viewBox:`0 0 ${result.viewportWidth} ${result.viewportHeight}`,width:result.viewportWidth,height:result.viewportHeight,xmlns:SVG_NS});
  const order=[];
  for(const id of ['width','height','lock']){
    const item=result.annotations.find(entry=>entry.id===id),line=ensure(svg,`${id}-line`,'path'),bg=ensure(svg,`${id}-bg`,'rect'),text=ensure(svg,`${id}-text`,'text');
    for(const node of [line,bg,text])node.style.display=item?'':'none';
    if(!item)continue;
    const label=item.label,transform=label.rotation?`rotate(${label.rotation} ${label.x} ${label.y})`:'';
    set(line,{d:item.path,fill:'none',stroke:'#426456','stroke-width':1,'vector-effect':'non-scaling-stroke'});
    set(bg,{x:label.x-label.width/2,y:label.y-label.height/2,width:label.width,height:label.height,rx:5,fill:'#fffffff2',stroke:'#d8e3dd','stroke-width':.7,transform});
    set(text,{x:label.x,y:label.y,fill:'#294f3e','font-family':'Segoe UI, Microsoft YaHei, sans-serif','font-size':12.5,'font-weight':500,'text-anchor':'middle','dominant-baseline':'central',transform});
    // Existing page-level CSS must not change export or fixture typography.
    text.style.fontSize='12.5px';text.style.fontWeight='500';text.style.fill='#294f3e';text.style.letterSpacing='0px';text.style.fontFamily='Segoe UI, Microsoft YaHei, sans-serif';
    bg.style.fill='#fffffff2';bg.style.fillOpacity='1';line.style.stroke='#426456';line.style.strokeWidth='1px';line.style.opacity='1';
    if(options.textStyle==='minimal'){
      bg.style.display='none';const color=id==='lock'?'#33749c':'#34433e';
      text.style.fill=color;text.style.fontWeight='400';line.style.stroke=color;
      text.setAttribute('aria-label',`${id==='width'?'宽':id==='height'?'高':'锁高'} ${item.valueMm} mm`);
    }
    if(label.textLength)set(text,{textLength:label.textLength,lengthAdjust:'spacingAndGlyphs'});
    else{text.removeAttribute('textLength');text.removeAttribute('lengthAdjust');}
    text.textContent=item.text;order.push({line,bg,text});
  }
  // Leaders behind every background; labels remain crisp at crossing points.
  for(const key of ['line','bg','text'])for(const nodes of order)svg.appendChild(nodes[key]);
  return result;
}
