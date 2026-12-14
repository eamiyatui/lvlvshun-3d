// Preview assembly assumptions, not verified extrusion or production sections.
export const SECTION_DEFAULTS=Object.freeze({leafDepth:.054,infillDepth:.008,barSizeMm:12,barWebWidth:.003});
export const SECTION_NOTICE='嵌板按 8 mm、盖条按 12 方展示；连接腹板为示意，实际截面及安装请以实物为准。';

export function getSections({leafDepth=SECTION_DEFAULTS.leafDepth,barSizeMm=SECTION_DEFAULTS.barSizeMm}={}){
  if(!Number.isFinite(leafDepth)||leafDepth<.04||leafDepth>.08)throw new Error('Invalid leaf section depth');
  if(!Number.isFinite(barSizeMm)||barSizeMm<6||barSizeMm>16)throw new Error('Invalid preview bar size');
  const barFaceWidth=barSizeMm/1000,barCapDepth=barFaceWidth;
  return {leafDepth,infillDepth:SECTION_DEFAULTS.infillDepth,infillCenterZ:0,
    barFaceWidth,barCapDepth,barFrontZ:(leafDepth-barCapDepth)/2,barBackZ:-(leafDepth-barCapDepth)/2,
    barWebWidth:SECTION_DEFAULTS.barWebWidth,barWebDepth:leafDepth-2*barCapDepth};
}
