// Appearance templates only: no order, price or manufacturing data.
import {getSections,SECTION_DEFAULTS} from './sections.js';
export const STYLE_LIBRARY = Object.freeze([
  Object.freeze({id:'straight', name:'直线分格', category:'grid', note:'利落的横竖线条，可选择整面、横档或四格。', icon:'M8 3h32v64H8ZM8 35h32M24 3v64'}),
  Object.freeze({id:'s-curve', name:'S 弯板式', category:'board', mirror:true, note:'S 形实心板搭配曲边玻璃，可左右镜像。', icon:'M8 3h32v64H8ZM24 67C44 45 4 25 24 3', fill:'M8 3H24C4 25 44 45 24 67H8Z'}),
  Object.freeze({id:'arch-panel',name:'标准拱洞',category:'board',source:'standard',note:'参考雕弯「标准」板型：上圆下直的拱洞，四周保留板面。'}),
  Object.freeze({id:'square-panel',name:'方洞板式',category:'board',source:'square',note:'参考雕弯「无圆」板型：直角长方洞配玻璃，保留完整板边。'}),
  Object.freeze({id:'capsule-panel',name:'跑道圆头',category:'board',source:'track',note:'参考雕弯「轨道」板型：上下圆弧、两侧直线的长圆洞。'}),
  Object.freeze({id:'double-round',name:'双圆头',category:'board',source:'doubleRound',note:'参考雕弯「双圆头」：上下两块独立玻璃，中间以实心板分隔。'}),
  Object.freeze({id:'circle-holes',name:'三圆孔',category:'board',source:'holes',note:'参考雕弯圆孔板：三处独立圆形玻璃孔，孔径随门扇宽度适配。'}),
  Object.freeze({id:'square-holes',name:'三方孔',category:'board',source:'holes',note:'参考雕弯方孔板：三个方形玻璃窗，形成简洁的竖向节奏。'}),
  Object.freeze({id:'offset-arch',name:'偏圆洞',category:'board',source:'offsetArch',mirror:true,note:'参考雕弯「偏圆洞」的偏侧圆弧语言；此处保留矩形外门框，可镜像。'}),
  Object.freeze({id:'rounded-frame',name:'圆角回框',category:'grid',note:'细圆角框围出长方形内景，四周通透，适合简约门扇。'}),
  Object.freeze({id:'arch-grid',name:'拱顶格栅',category:'grid',note:'圆拱框搭配竖条与横档，保留通透玻璃，呼应视频里的拱形格栅。'}),
  Object.freeze({id:'diamond-grid',name:'菱形格条',category:'grid',source:'triangle',note:'参考雕弯「三角菱形格条」：中心菱形搭配上下线条。'}),
  Object.freeze({id:'lower-panel',name:'下板上格',category:'grid',note:'下部实心护板，上部通透分格玻璃，形成上下分区。'}),
  Object.freeze({id:'shoji-grid',name:'井字细格',category:'grid',note:'三列四行的细框分格，玻璃保持通透，适合展示规整的竖向格栅。'}),
  Object.freeze({id:'side-lite',name:'偏侧竖窗',category:'board',mirror:true,note:'实心板一侧留出窄长玻璃窗，板面与采光形成偏侧对比，可左右镜像。'}),
  Object.freeze({id:'twin-lite',name:'双竖长窗',category:'board',note:'两条独立窄长玻璃窗并列，中间和四周均保留实心板面。'}),
  Object.freeze({id:'transom-grid',name:'横楣通透',category:'grid',note:'上方双格小窗搭配下方整幅玻璃，横楣位置偏高，留出完整主视面。'}),
  Object.freeze({id:'stepped-lite',name:'阶梯采光',category:'board',note:'采光洞口上下收窄、中部展开，以直角阶梯构成对称轮廓。'}),
  Object.freeze({id:'moon-panel',name:'满月圆窗',category:'board',note:'上部单个圆形玻璃窗搭配大块实心板，圆孔保持正圆比例。'}),
  Object.freeze({id:'offset-grid',name:'错位横格',category:'grid',mirror:true,note:'四层横向玻璃错位分格，竖档左右交替，可镜像调整分格节奏。'}),
]);
export const STYLE_NAMES = Object.fromEntries(STYLE_LIBRARY.map(style=>[style.id,style.name]));
export const STYLE_BY_ID=Object.fromEntries(STYLE_LIBRARY.map(style=>[style.id,style]));
export function leafAppearance(style='straight', mirror=false, division='grid') {
  if(!Object.hasOwn(STYLE_NAMES,style))throw new Error('Unknown leaf style');
  if(!['minimal','crossbar','grid'].includes(division))throw new Error('Unknown straight division');
  return {style,mirror:Boolean(mirror),division};
}
// Generate two complementary, closed polygon regions. Thickness is independent
// of door dimensions. The border stays comfortably inside even a narrow leaf.
export function sCurveRegions(width,height,mirror=false,segments=96) {
  if(![width,height].every(v=>Number.isFinite(v)&&v>0))throw new Error('Invalid infill dimensions');
  if(!Number.isInteger(segments)||segments<16||segments>512)throw new Error('Invalid curve resolution');
  const edge=Array.from({length:segments+1},(_,i)=>{
    const t=i/segments;
    return {x:width*(.5+.33*Math.sin(t*Math.PI*2)),y:height*t};
  });
  const board=[{x:0,y:0},...edge,{x:0,y:height}];
  const glass=[...edge,{x:width,y:height},{x:width,y:0}];
  const reflect=points=>points.map(({x,y})=>({x:mirror?width-x:x,y}));
  return {board:reflect(board),glass:reflect(glass),edge:reflect(edge),boardDepth:SECTION_DEFAULTS.infillDepth,glassDepth:SECTION_DEFAULTS.infillDepth};
}

const point=(x,y)=>({x,y});
const rect=(x,y,w,h)=>[point(x,y),point(x+w,y),point(x+w,y+h),point(x,y+h)];
function arc(cx,cy,rx,ry,start,end,segments=40){return Array.from({length:segments+1},(_,i)=>{const a=start+(end-start)*i/segments;return point(cx+rx*Math.cos(a),cy+ry*Math.sin(a));});}
function arch(x,y,w,h){const r=w/2;return [point(x,y),point(x+w,y),...arc(x+r,y+h-r,r,r,0,Math.PI)];}
function roundedRect(x,y,w,h,r){return [
  ...arc(x+w-r,y+r,r,r,-Math.PI/2,0,16),...arc(x+w-r,y+h-r,r,r,0,Math.PI/2,16),
  ...arc(x+r,y+h-r,r,r,Math.PI/2,Math.PI,16),...arc(x+r,y+r,r,r,Math.PI,Math.PI*1.5,16),
].filter((p,i,all)=>i===0||Math.hypot(p.x-all[i-1].x,p.y-all[i-1].y)>1e-9);}

// A strip of constant physical width, with bounded miter joins. All artwork
// stays inside the infill; neither track spacing nor panel thickness is scaled.
export function strokeOutline(points,width,closed=false){
  const half=width/2,n=points.length;
  const offset=(side)=>points.map((p,i)=>{
    const a=points[(i+n-1)%n],b=points[(i+1)%n];
    const normal=(from,to)=>{const dx=to.x-from.x,dy=to.y-from.y,l=Math.hypot(dx,dy);if(l<1e-10)throw new Error('Duplicate stroke point');return point(-dy/l,dx/l);};
    const prev=!closed&&i===0?normal(p,b):normal(a,p),next=!closed&&i===n-1?prev:normal(p,b);
    let nx=prev.x+next.x,ny=prev.y+next.y,l=Math.hypot(nx,ny);nx/=l;ny/=l;
    const length=Math.min(half*2.8,half/Math.max(.1,nx*next.x+ny*next.y));
    return point(p.x+side*nx*length,p.y+side*ny*length);
  });
  const left=offset(1),right=offset(-1);
  if(!closed)return {outer:[...left,...right.reverse()],holes:[]};
  const area=ps=>Math.abs(ps.reduce((s,p,i)=>{const q=ps[(i+1)%ps.length];return s+p.x*q.y-p.y*q.x;},0));
  // Start closed rings at the upper edge, away from Earcut's leftward hole
  // bridge. A mirrored circle beginning at that bridge can otherwise produce
  // overlapping cap triangles; cyclic rotation leaves the contour unchanged.
  const fromTop=ps=>{const start=ps.reduce((best,p,i)=>p.y>ps[best].y?i:best,0);return [...ps.slice(start),...ps.slice(0,start)];};
  return area(left)>area(right)?{outer:fromTop(left),holes:[fromTop(right)]}:{outer:fromTop(right),holes:[fromTop(left)]};
}

// Each pane matches a board hole exactly; no full rectangular glass sheet is
// hidden under the opaque board. These proportions are display templates only.
export function styleDesign(id,width,height,{mirror=false,division='grid',leafDepth=SECTION_DEFAULTS.leafDepth,barSizeMm=SECTION_DEFAULTS.barSizeMm}={}){
  leafAppearance(id,mirror,division);
  if(![width,height].every(v=>Number.isFinite(v)&&v>.1))throw new Error('Invalid template dimensions');
  const w=width,h=height,sections=getSections({leafDepth,barSizeMm}),result={panes:[],boards:[],bars:[],sections};
  // Distinct 12-square face caps sit at the frame surface. The narrow carrier
  // links them to the central 8 mm infill; it is not a 54 mm deep square bar.
  const assembly=(face,web)=>result.bars.push(
    {...face,depth:sections.barCapDepth,centerZ:sections.barFrontZ,role:'bar-front'},
    {...face,depth:sections.barCapDepth,centerZ:sections.barBackZ,role:'bar-back'},
    {...web,depth:sections.barWebDepth,centerZ:0,role:'bar-web'},
  );
  const bar=(points,closed=false)=>{
    const clean=points.filter((p,i)=>i===0||Math.hypot(p.x-points[i-1].x,p.y-points[i-1].y)>1e-9);
    if(closed&&Math.hypot(clean[0].x-clean.at(-1).x,clean[0].y-clean.at(-1).y)<1e-9)clean.pop();
    assembly(strokeOutline(clean,sections.barFaceWidth,closed),strokeOutline(clean,sections.barWebWidth,closed));
  };
  const openings=panes=>{
    result.panes=panes;result.boards.push({outer:rect(0,0,w,h),holes:panes,depth:sections.infillDepth,centerZ:sections.infillCenterZ});
    // Every board/glass seam receives the same cover, including curved holes.
    for(const pane of panes)bar(pane,true);
  };
  // A single connected mesh joins the mullions: no overlapping coplanar strips
  // at the intersections. Cap and carrier each retain their own physical size.
  const gridCells=cells=>{
    const section=thickness=>({outer:rect(0,0,w,h),holes:cells.map(([x0,y0,x1,y1])=>{
        const left=x0+(x0===0?thickness:thickness/2),right=x1-(x1===w?thickness:thickness/2);
        const bottom=y0+(y0===0?thickness:thickness/2),top=y1-(y1===h?thickness:thickness/2);
        return rect(left,bottom,right-left,top-bottom);
      })});
    result.panes=[rect(0,0,w,h)];assembly(section(sections.barFaceWidth),section(sections.barWebWidth));
  };
  if(id==='s-curve'){
    const s=sCurveRegions(w,h);result.panes=[s.glass];result.boards=[{outer:s.board,holes:[],depth:s.boardDepth,centerZ:0}];bar(s.edge);
  }else if(id==='arch-panel')openings([arch(.13*w,.08*h,.74*w,.84*h)]);
  else if(id==='square-panel')openings([rect(.13*w,.08*h,.74*w,.84*h)]);
  else if(id==='capsule-panel')openings([roundedRect(.13*w,.08*h,.74*w,.84*h,.37*w)]);
  else if(id==='double-round'){
    const upper=arch(.13*w,.55*h,.74*w,.37*h);
    openings([upper,upper.map(p=>point(p.x,h-p.y))]);
  }else if(id==='circle-holes'||id==='square-holes'){
    const r=Math.min(.30*w,.105*h);
    openings([.24,.5,.76].map(y=>id==='circle-holes'?arc(w/2,h*y,r,r,0,Math.PI*2,64).slice(0,-1):rect(w/2-r,h*y-r,r*2,r*2)));
  }else if(id==='offset-arch'){
    const x=.13*w,y=.08*h,bw=.74*w,bh=.84*h,r=Math.min(bw,bh*.7);
    openings([[point(x,y),point(x+bw,y),point(x+bw,y+bh),point(x+r,y+bh),...arc(x+r,y+bh-r,r,r,Math.PI/2,Math.PI).slice(1)]]);
  }else if(id==='side-lite'){
    openings([roundedRect(.62*w,.09*h,.24*w,.82*h,Math.min(.025,.12*w))]);
  }else if(id==='twin-lite'){
    openings([.18,.60].map(x=>roundedRect(x*w,.09*h,.22*w,.82*h,Math.min(.020,.10*w))));
  }else if(id==='stepped-lite'){
    openings([[[.32,.10],[.68,.10],[.68,.20],[.84,.20],[.84,.73],[.68,.73],[.68,.88],[.32,.88],[.32,.73],[.16,.73],[.16,.20],[.32,.20]].map(([x,y])=>point(x*w,y*h))]);
  }else if(id==='moon-panel'){
    const r=Math.min(.36*w,.28*h);openings([arc(w/2,.62*h,r,r,0,Math.PI*2,80).slice(0,-1)]);
  }else if(id==='shoji-grid'){
    const xs=[0,w*.32,w*.68,w],ys=[0,h*.22,h*.48,h*.74,h],cells=[];
    for(let row=0;row<ys.length-1;row++)for(let col=0;col<xs.length-1;col++)cells.push([xs[col],ys[row],xs[col+1],ys[row+1]]);
    gridCells(cells);
  }else if(id==='transom-grid'){
    gridCells([[0,0,w,h*.76],[0,h*.76,w*.5,h],[w*.5,h*.76,w,h]]);
  }else if(id==='offset-grid'){
    const ys=[0,h*.23,h*.5,h*.77,h],cells=[];
    for(let row=0;row<ys.length-1;row++){
      const split=w*(row%2===0?.35:.65);
      cells.push([0,ys[row],split,ys[row+1]],[split,ys[row],w,ys[row+1]]);
    }
    gridCells(cells);
  }else if(id==='lower-panel'){
    const base=.30*h;result.boards=[{outer:rect(0,0,w,base),holes:[],depth:sections.infillDepth,centerZ:0}];result.panes=[rect(0,base,w,h-base)];
    bar([point(0,base),point(w,base)]);bar([point(w/2,base),point(w/2,h)]);bar([point(0,.65*h),point(w,.65*h)]);
  }else{
    result.panes=[rect(0,0,w,h)];
    if(id==='straight'){
      if(division==='crossbar')gridCells([[0,0,w,.47*h],[0,.47*h,w,h]]);
      if(division==='grid')gridCells([[0,0,w/2,.47*h],[w/2,0,w,.47*h],[0,.47*h,w/2,h],[w/2,.47*h,w,h]]);
    }else if(id==='rounded-frame')bar(roundedRect(.13*w,.07*h,.74*w,.86*h,Math.min(.08,.18*w)),true);
    else if(id==='arch-grid'){
      const x=.12*w,y=.07*h,bw=.76*w,bh=.86*h,r=bw/2,cy=y+bh-r;
      bar(arch(x,y,bw,bh),true);
      for(const f of [.34,.66]){const px=w*f,top=cy+Math.sqrt(Math.max(0,r*r-(px-w/2)**2));bar([point(px,y),point(px,top)]);}
      for(const f of [.32,.58])bar([point(x,h*f),point(x+bw,h*f)]);
    }else if(id==='diamond-grid'){
      bar([point(w/2,.25*h),point(.83*w,.5*h),point(w/2,.75*h),point(.17*w,.5*h)],true);
      bar([point(w/2,0),point(w/2,.25*h)]);bar([point(w/2,.75*h),point(w/2,h)]);
      bar([point(0,.5*h),point(.17*w,.5*h)]);bar([point(.83*w,.5*h),point(w,.5*h)]);
    }
  }
  const reflect=ps=>{
    const clean=ps.filter((p,i)=>i===0||Math.hypot(p.x-ps[i-1].x,p.y-ps[i-1].y)>1e-9);
    if(clean.length>1&&Math.hypot(clean[0].x-clean.at(-1).x,clean[0].y-clean.at(-1).y)<1e-9)clean.pop();
    return clean.map(p=>point(mirror?w-p.x:p.x,p.y));
  };
  result.panes=result.panes.map(reflect);
  for(const mesh of [...result.boards,...result.bars]){mesh.outer=reflect(mesh.outer);mesh.holes=mesh.holes.map(reflect);}
  return result;
}

export function styleThumbnail(id){
  const scale=64/2.1,left=(48-.8*scale)/2;
  const design=styleDesign(id,.8,2.1),path=ps=>ps.map((p,i)=>`${i?'L':'M'}${(left+p.x*scale).toFixed(2)} ${(67-p.y*scale).toFixed(2)}`).join('')+'Z';
  let svg=`<path d="${path(rect(0,0,.8,2.1))}"/>`;
  for(const mesh of design.boards)svg+=`<path class="style-fill" fill-rule="evenodd" d="${path(mesh.outer)+mesh.holes.map(path).join('')}"/>`;
  for(const mesh of design.boards)for(const hole of mesh.holes)svg+=`<path d="${path(hole)}"/>`;
  for(const mesh of design.bars.filter(mesh=>mesh.role==='bar-front'))svg+=`<path class="style-solid" fill-rule="evenodd" d="${path(mesh.outer)+mesh.holes.map(path).join('')}"/>`;
  return svg;
}
