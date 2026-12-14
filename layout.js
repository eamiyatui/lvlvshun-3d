// Preview geometry only. These values are not production or pricing rules.
export const CONFIGURATIONS=Object.freeze({
  single:{name:'单开门',family:'single',limits:[700,1200],width:900,height:1900,count:1,note:'单扇侧开，围绕侧边铰链旋转；900 × 1900 为展示外框默认尺寸。'},
  double:{name:'双开门',family:'double',limits:[1100,2400],width:1600,count:2,note:'双扇对开，左右门扇向两侧打开。'},
  asymmetric:{name:'子母门',family:'asymmetric',limits:[1100,2200],width:1400,count:2,note:'大小门扇对开，宽度按 65 : 35 分配。'},
  sliding:{name:'双轨两扇',family:'sliding',limits:[1400,3200],width:1800,count:2,rails:2,groups:1,note:'两扇分处两轨，完整相向交错：半程中央会合，走完整程交换左右；这是行程展示，不表示最大开口。也可单侧收拢。'},
  'sliding-center':{name:'双轨四扇 · 中分',family:'sliding',limits:[2200,4800],width:3200,count:4,rails:2,groups:2,note:'中间两扇同时向两边滑动，分别叠到两端固定扇。'},
  'sliding-triple':{name:'三轨三扇 · 联动',family:'sliding',limits:[1800,4200],width:3000,count:3,rails:3,groups:1,note:'两扇活动门同步联动，以不同行程叠向一端固定扇。'},
  'sliding-triple-center':{name:'三轨六扇 · 中分',family:'sliding',limits:[3000,6000],width:4500,count:6,rails:3,groups:2,note:'左右各三扇，两组同时向两端收拢，中央留出通道。'},
  'sliding-quad':{name:'四轨四扇 · 联动',family:'sliding',limits:[2400,5600],width:3800,count:4,rails:4,groups:1,note:'三扇活动门分处三条轨道，同步叠向第四条轨道的固定扇。'},
  folding:{name:'四扇折叠 · 2+2',family:'folding',limits:[1800,3600],width:2600,count:4,foldSides:[1,-1],note:'四扇 2+2 折叠：两侧成对收拢，活动端沿轨道移动。'},
  'folding-2':{name:'单侧两扇 · 2',family:'folding',limits:[1000,2200],width:1600,count:2,foldCount:2,note:'两扇成对折叠，可向左或向右收拢；末端沿上轨移动。'},
  'folding-3':{name:'单侧三扇 · 2+1',family:'folding',limits:[1400,3600],width:2400,count:3,foldCount:3,note:'前两扇沿轨成对折叠，末扇随动侧开；可向左或向右收拢，末扇自由端不沿轨。'},
  'folding-4':{name:'单侧四扇 · 4',family:'folding',limits:[1800,4600],width:3000,count:4,foldCount:4,note:'四扇交替折叠到同一侧，两组成对门扇的端部沿上轨移动。'},
  'folding-5':{name:'单侧五扇 · 4+1',family:'folding',limits:[2200,5600],width:3800,count:5,foldCount:5,note:'前四扇沿轨交替折叠，末扇随动侧开；可向左或向右收拢，末扇自由端不沿轨。'},
  'folding-left':{name:'两扇折叠 · 左收',family:'folding',legacy:true,limits:[1000,2200],width:1600,count:2,foldSides:[1],note:'两扇成对折向左侧，折点相连，活动端沿轨道移动。'},
  'folding-right':{name:'两扇折叠 · 右收',family:'folding',legacy:true,limits:[1000,2200],width:1600,count:2,foldSides:[-1],note:'两扇成对折向右侧，折点相连，活动端沿轨道移动。'},
});
export const TYPE_NAMES=Object.fromEntries(Object.entries(CONFIGURATIONS).map(([id,c])=>[id,c.name]));
export const LIMITS=Object.fromEntries(Object.entries(CONFIGURATIONS).map(([id,c])=>[id,c.limits]));
export const DEFAULT_WIDTHS=Object.fromEntries(Object.entries(CONFIGURATIONS).map(([id,c])=>[id,c.width]));
// Presentation defaults, not limits: each switch resets BOTH dimensions.
export const DEFAULT_DIMENSIONS=Object.fromEntries(Object.entries(CONFIGURATIONS).map(([id,c])=>[id,Object.freeze({width:c.width,height:c.height??(c.family==='sliding'||id==='folding'||c.foldCount>2?2400:2200)})]));
export const MOTION_NOTES=Object.fromEntries(Object.entries(CONFIGURATIONS).map(([id,c])=>[id,c.note]));

export function layoutDoor(type,widthMm,heightMm,{stackSide=type==='sliding'?'center':'right',hingeSide='left',hingedOpenSide='outward'}={}){
  if(!Object.hasOwn(LIMITS,type))throw new Error('Unknown door type');
  if(![widthMm,heightMm].every(Number.isFinite))throw new Error('Dimensions must be finite');
  const [min,max]=LIMITS[type];
  if(widthMm<min||widthMm>max||heightMm<1800||heightMm>2800)throw new Error('Dimensions outside preview range');
  if(!['left','right'].includes(stackSide)&&!(type==='sliding'&&stackSide==='center'))throw new Error('Invalid stacking side');
  if(!['left','right'].includes(hingeSide))throw new Error('Invalid hinge side');
  if(!['inward','outward'].includes(hingedOpenSide))throw new Error('Invalid hinged opening side');
  const config=CONFIGURATIONS[type];
  const width=widthMm/1000,height=heightMm/1000,frame=.055,gap=.006,innerWidth=width-2*frame;
  const mode=config.family==='sliding'?'sliding':config.family==='folding'?'folding':'hinged';
  const baseY=mode==='sliding'?.044:mode==='folding'?.03:.012;
  const leafHeight=height-frame-baseY-(mode==='hinged'?0:.016);
  const base={type,mode,width,height,frame,gap,innerWidth,baseY,leafDepth:.054,frameDepth:mode==='sliding'?.19:.125};
  if(mode==='sliding'){
    const usable=innerWidth-2*gap,overlap=.045,centerGap=config.groups===2?.008:0;
    const span=(usable-centerGap)/config.groups,n=config.rails,leafWidth=(span+(n-1)*overlap)/n,step=leafWidth-overlap;
    const trackSpacing=.094,tracks=Array.from({length:n},(_,i)=>((n-1)/2-i)*trackSpacing),leaves=[];
    if(type==='sliding'&&stackSide==='center'){
      // Exactly two leaves on distinct tracks: each travels the full initial
      // centre separation. They meet at half progress, then exchange positions.
      // Array order stays visual left/right, matching the right-stacking mode.
      for(const [i,direction] of [1,-1].entries()){
        const center=-direction*step/2,centerX=direction*leafWidth/2;
        leaves.push({width:leafWidth,height:leafHeight,direction,centerX,bodyZ:0,hingeX:center-centerX,hingeZ:tracks[i],travel:direction*step,track:i,group:0,fixed:false,handle:true});
      }
      return {...base,frameDepth:trackSpacing+.096,overlap,travel:step,tracks,stackSide,groups:1,pairedMotion:true,meetingProgress:.5,endState:'swapped',leaves};
    }
    const sides=config.groups===2?[-1,1]:[stackSide==='right'?1:-1];
    for(const [group,direction] of sides.entries())for(let i=0;i<n;i++){
      const groupCenter=config.groups===2?direction*(span+centerGap)/2:0;
      const center=groupCenter+direction*(-span/2+leafWidth/2+i*step);
      const centerX=direction*leafWidth/2;
      leaves.push({width:leafWidth,height:leafHeight,direction,centerX,bodyZ:0,hingeX:center-centerX,hingeZ:tracks[i],travel:direction*(n-1-i)*step,track:i,group,fixed:i===n-1,handle:i===0});
    }
    return {...base,frameDepth:(n-1)*trackSpacing+.096,overlap,travel:Math.abs(leaves[0].travel),tracks,stackSide,groups:config.groups,leaves};
  }
  if(mode==='folding'){
    if(config.foldCount){
      // Alternate hinge faces, not coplanar repeated pairs: each connecting
      // link spans the panel plus its physical thickness clearance. This keeps
      // adjacent pairs apart even at the maximum accordion-fold angle.
      const hingeOffset=.044,edgeClearance=.052,jointGap=.008;
      const pitch=(innerWidth-2*edgeClearance)/config.foldCount;
      const direction=stackSide==='left'?1:-1;
      const hingeX=-direction*(innerWidth/2-edgeClearance),hingeZ=hingeOffset;
      const leaves=Array.from({length:config.foldCount},(_,member)=>{
        const bodyZ=member%2===0?-hingeOffset:hingeOffset;
        return {width:pitch-jointGap,height:leafHeight,direction,
          centerX:direction*pitch/2,bodyZ,hingeX,hingeZ,pitch,member,
          closedX:hingeX+direction*pitch*(member+.5),
          endJointX:direction*pitch,endJointZ:2*bodyZ,
          guideEnd:member%2===1,terminalSwing:member===config.foldCount-1&&config.foldCount%2===1,
          handle:member===config.foldCount-1};
      });
      return {...base,pitch,hingeOffset,jointGap,foldCount:config.foldCount,
        foldSides:[direction],foldChain:true,stackSide,maxFoldAngle:82,
        tracks:[hingeZ],leaves};
    }
    // Hinge axes behind panel faces keep the two thick slabs apart when folded.
    const hingeOffset=.044,edgeClearance=.052,centerClearance=.012,jointGap=.008;
    const pitch=(innerWidth-2*edgeClearance-(config.count===4?centerClearance:0))/config.count,leaves=[];
    for(const direction of config.foldSides)for(let member=0;member<2;member++)leaves.push({width:pitch-jointGap,height:leafHeight,direction,centerX:direction*pitch/2,bodyZ:hingeOffset,hingeX:direction===1?-innerWidth/2+edgeClearance:innerWidth/2-edgeClearance,hingeZ:-hingeOffset,pitch,member,guideEnd:member===1,endJointX:direction*pitch,endJointZ:0,handle:member===1});
    return {...base,pitch,hingeOffset,jointGap,maxFoldAngle:82,tracks:[-hingeOffset],leaves};
  }
  const ratios=type==='single'?[1]:type==='double'?[.5,.5]:[.65,.35],usable=innerWidth-gap*(ratios.length+1);
  const leaves=ratios.map((ratio,i)=>{
    const direction=type==='single'?(hingeSide==='left'?1:-1):(i===0?1:-1);
    return {width:usable*ratio,height:leafHeight,hingeX:-direction*(innerWidth/2-gap),hingeZ:0,direction,centerX:direction*usable*ratio/2,bodyZ:0,handle:true};
  });
  return {...base,hingedOpenSide,...(type==='single'?{hingeSide}:{}),leaves};
}

export function leafPoses(layout,progress){
  if(!Number.isFinite(progress))throw new Error('Opening progress must be finite');
  const p=Math.max(0,Math.min(1,progress));
  if(layout.foldChain){
    const angle=layout.maxFoldAngle*Math.PI/180*p;
    let x=layout.leaves[0].hingeX,z=layout.leaves[0].hingeZ;
    return layout.leaves.map(leaf=>{
      const yaw=(leaf.member%2===0?-1:1)*leaf.direction*angle;
      const pose={x,y:layout.baseY,z,yaw};
      x+=Math.cos(yaw)*leaf.endJointX+Math.sin(yaw)*leaf.endJointZ;
      z+=-Math.sin(yaw)*leaf.endJointX+Math.cos(yaw)*leaf.endJointZ;
      return pose;
    });
  }
  return layout.leaves.map(leaf=>{
    const pose={x:leaf.hingeX,y:layout.baseY,z:leaf.hingeZ,yaw:0};
    if(layout.mode==='sliding')pose.x+=leaf.travel*p;
    else if(layout.mode==='folding'){
      const angle=layout.maxFoldAngle*Math.PI/180*p;
      if(leaf.member===0)pose.yaw=-leaf.direction*angle;
      else{pose.x+=leaf.direction*leaf.pitch*Math.cos(angle);pose.z+=leaf.pitch*Math.sin(angle);pose.yaw=leaf.direction*angle;}
    }else pose.yaw=-leaf.direction*105*Math.PI/180*p*(layout.hingedOpenSide==='inward'?-1:1);
    return pose;
  });
}
