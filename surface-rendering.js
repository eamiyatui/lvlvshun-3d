import * as THREE from 'three';

// Product-preview values, not calibrated paint or lighting measurements.
export const LIGHTING_PRESETS=Object.freeze({
  neutral:Object.freeze({name:'自然柔光',note:'中性柔光，优先看清颜色和材质。',key:0xfffaf3,fill:0xf4f7ff,ground:0xb6b7b1,sun:2.15,ambient:1.05,rim:.65,exposure:1,environment:.62}),
  studio:Object.freeze({name:'展厅侧光',note:'加强侧面反射，观察金属边缘和木纹起伏。',key:0xfffcf5,fill:0xf0f4ff,ground:0x979d9c,sun:2.65,ambient:.68,rim:1.1,exposure:.96,environment:.55}),
  warm:Object.freeze({name:'暖居灯光',note:'偏暖的家居搭配效果，颜色会随灯光变化。',key:0xffe0b9,fill:0xfff1df,ground:0xb6a697,sun:1.85,ambient:1.1,rim:.55,exposure:1,environment:.6}),
});
export const WOOD_SURFACE=Object.freeze({length:1.6,width:.68,contrast:1.7,normal:.3});

// A wider physical grain interval survives the 8–20px frame width of a full-door
// view. It stays metre-based; changing the door width does not stretch the map.
export function physicalUVs(geometry,kind){
  geometry.computeBoundingBox();const extent=geometry.boundingBox.getSize(new THREE.Vector3()).toArray();
  const main=extent.indexOf(Math.max(...extent)),positions=geometry.getAttribute('position'),normals=geometry.getAttribute('normal'),uv=geometry.getAttribute('uv');
  for(let i=0;i<uv.count;i++){
    const p=[positions.getX(i),positions.getY(i),positions.getZ(i)],n=[normals.getX(i),normals.getY(i),normals.getZ(i)].map(Math.abs),face=n.indexOf(Math.max(...n));
    if(kind==='glass'){const axes=face===2?[0,1]:face===0?[2,1]:[0,2];uv.setXY(i,p[axes[0]],p[axes[1]]);}
    else{const cross=[0,1,2].find(axis=>axis!==main&&axis!==face)??(main+1)%3;const along=face===main?[0,1,2].find(axis=>axis!==main&&axis!==cross):main;uv.setXY(i,p[along]/WOOD_SURFACE.length,p[cross]/WOOD_SURFACE.width);}
  }
  uv.needsUpdate=true;return geometry;
}

export function prepareFinishMaterial(material){
  const uniforms={woodContrast:{value:1},woodDesaturate:{value:0}};
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.fragmentShader='uniform float woodContrast;\nuniform float woodDesaturate;\n'+shader.fragmentShader;
    const mapChunk=THREE.ShaderChunk.map_fragment.replace('diffuseColor *= sampledDiffuseColor;',`
      float grainLuma = max(dot(sampledDiffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.015);
      sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, vec3(grainLuma), woodDesaturate);
      sampledDiffuseColor.rgb *= clamp(pow(grainLuma / 0.35, woodContrast - 1.0), 0.45, 1.65);
      diffuseColor *= sampledDiffuseColor;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',mapChunk);
  };
  material.customProgramCacheKey=()=> 'lvlvshun-surface-v1';
  material.userData.finishUniforms=uniforms;return material;
}
export function setFinishResponse(material,finish,woodReady){
  material.roughness=finish.roughness;material.metalness=finish.metalness;
  material.clearcoat=finish.wood?.16:finish.group==='color'?.12:.05;
  material.clearcoatRoughness=finish.wood?.52:.4;
  material.envMapIntensity=finish.wood?.58:finish.group==='color'?.72:1;
  material.normalScale.setScalar(finish.wood?WOOD_SURFACE.normal:0);
  material.userData.finishUniforms.woodContrast.value=woodReady?WOOD_SURFACE.contrast:1;
  material.userData.finishUniforms.woodDesaturate.value=woodReady?.35:0;
}
