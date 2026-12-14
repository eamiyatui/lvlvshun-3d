// Visual glazing presets, not measured optical properties or fabrication data.
export const GLASS_LIBRARY=Object.freeze([
  {id:'reeded',name:'长虹玻璃',hex:0xf2f7f4,roughness:.1,transmission:.94,ior:1.5,specularIntensity:1,attenuationColor:0xc5ddd2,attenuationDistance:.55,pattern:'reeded',repeat:[52,1],strength:.22,note:'细竖纹折射景物，保留玻璃反光，不把整片做成蒙砂。'},
  {id:'wide-reeded',name:'宽纹长虹',hex:0xf3f8f5,roughness:.075,transmission:.955,ior:1.5,specularIntensity:1,attenuationColor:0xc9e0d5,attenuationDistance:.6,pattern:'reeded',repeat:[22,1],strength:.3,note:'宽竖纹形成更清楚的起伏反光，纹间仍有通透层次。'},
  {id:'satin-reeded',name:'蒙砂长虹',hex:0xf5f7f4,roughness:.37,transmission:.88,ior:1.5,specularIntensity:.96,attenuationColor:0xd8e5dd,attenuationDistance:.5,pattern:'reeded',repeat:[48,1],strength:.2,note:'长虹起伏叠加柔和蒙砂，透光但弱化门后细节。'},
  {id:'frosted',name:'磨砂玻璃',hex:0xf6f7f5,roughness:.48,transmission:.87,ior:1.5,specularIntensity:.92,attenuationColor:0xdce6df,attenuationDistance:.5,pattern:'none',note:'均匀散射背景，保留明暗透光，不是白色不透明板。'},
  {id:'clear',name:'通透玻璃',hex:0xf3f8f5,roughness:.018,transmission:.975,ior:1.5,specularIntensity:1,attenuationColor:0xb9d8c9,attenuationDistance:.65,pattern:'none',note:'接近清透的轻微青绿底色，可清楚观察门后空间。'},
  {id:'ultra-clear',name:'超白通透',hex:0xfcfdfc,roughness:.012,transmission:.99,ior:1.5,specularIntensity:1,attenuationColor:0xf0f5f2,attenuationDistance:2,pattern:'none',note:'更少底色、更清晰的通透展示；不是指定品牌透光率。'},
  {id:'smoke',name:'烟灰玻璃',hex:0xe3e3e3,roughness:.03,transmission:.95,ior:1.5,specularIntensity:1,attenuationColor:0x858585,attenuationDistance:.032,pattern:'none',note:'中性烟灰保持清晰反射与透视，不带明显蓝色偏色。'},
  {id:'bronze-glass',name:'茶色玻璃',hex:0xf2e9dc,roughness:.035,transmission:.95,ior:1.5,specularIntensity:1,attenuationColor:0xb99162,attenuationDistance:.038,pattern:'none',note:'柔和暖茶色透视，可搭配香槟、咖啡和胡桃木。'},
  {id:'water-ripple',name:'水纹玻璃',hex:0xf3f7f4,roughness:.09,transmission:.945,ior:1.5,specularIntensity:1,attenuationColor:0xc9ded2,attenuationDistance:.6,pattern:'water',repeat:[9,9],strength:.24,note:'水纹折射与局部反光表现起伏，不把背景统一糊成一片。'},
].map(Object.freeze));
export const GLASS_BY_ID=Object.fromEntries(GLASS_LIBRARY.map(item=>[item.id,item]));

// Small deterministic normal tiles; no image generation, tessellation or external files.
export function glassNormalData(id,size=128){
  const preset=GLASS_BY_ID[id];
  if(!preset)throw new Error('Unknown glass preset');
  if(!Number.isInteger(size)||size<16||size>256)throw new Error('Invalid normal tile size');
  if(preset.pattern==='none')return null;
  const data=new Uint8Array(size*size*4),tau=Math.PI*2;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size*tau,v=y/size*tau;
    let nx,ny;
    if(preset.pattern==='reeded'){nx=Math.sin(u)*.82;ny=0;}
    else{nx=.35*Math.cos(u)*Math.sin(v)+.2*Math.cos(2*u+v);ny=.35*Math.sin(u)*Math.cos(v)+.1*Math.cos(2*u+v);}
    const nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny));
    data.set([Math.round((nx+1)*127.5),Math.round((ny+1)*127.5),Math.round((nz+1)*127.5),255],(y*size+x)*4);
  }
  return {data,width:size,height:size};
}
