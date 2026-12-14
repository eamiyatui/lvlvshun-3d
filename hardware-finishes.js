// Local display finishes; not a manufacturer's physical colour chart.
export const HARDWARE_FINISHES=Object.freeze([
  Object.freeze({id:'graphite',name:'哑光黑',hex:0x252b2d,metalness:.48,roughness:.4}),
  Object.freeze({id:'silver',name:'拉丝银',hex:0xbcc4ca,metalness:.88,roughness:.3}),
  Object.freeze({id:'champagne',name:'香槟金',hex:0xb6a17c,metalness:.82,roughness:.3}),
  Object.freeze({id:'bronze',name:'古铜色',hex:0x795740,metalness:.78,roughness:.35}),
]);
export const HARDWARE_FINISH_BY_ID=Object.freeze(Object.fromEntries(HARDWARE_FINISHES.map(item=>[item.id,item])));
export function applyHardwareFinish(material,id){
  const finish=HARDWARE_FINISH_BY_ID[id];
  if(!finish||!material?.isMeshStandardMaterial)throw new Error('Invalid hardware finish');
  material.color.setHex(finish.hex);material.metalness=finish.metalness;material.roughness=finish.roughness;
}
