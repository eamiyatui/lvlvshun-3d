// Screen-preview finishes, not manufacturer-certified paint or material codes.
// Asset provenance and limitations: docs/DOOR_FINISH_REFERENCES.md.
const WOOD_MAPS=Object.freeze({
  wood:true,
  texture:'./assets/finishes-wood/ash_veneer_diff_1k.jpg',
  textureNormal:'./assets/finishes-wood/ash_veneer_nor_gl_1k.jpg',
  textureRoughness:'./assets/finishes-wood/ash_veneer_rough_1k.jpg',
});

export const FINISH_NOTICE='屏幕效果仅供选款，实际颜色请以实物色板为准。';
export const FINISH_GROUPS=Object.freeze({classic:'经典金属',color:'风格配色',wood:'木纹饰面'});
export const FRAME_FINISHES=Object.freeze([
  {id:'graphite',name:'曜石黑',group:'classic',hex:0x343c40,roughness:.35,metalness:.72,note:'深色哑光，适合细边框与通透玻璃。'},
  {id:'bronze',name:'香槟棕',group:'classic',hex:0xa28767,roughness:.38,metalness:.68,note:'温润香槟棕，可搭配茶色玻璃和暖色空间。'},
  {id:'silver',name:'雾银灰',group:'classic',hex:0xadb4b8,roughness:.43,metalness:.72,note:'低调雾面金属，适合简洁明亮的空间。'},
  {id:'ivory',name:'暖象牙',group:'classic',hex:0xe4ddd0,roughness:.58,metalness:.08,note:'柔和暖白，可搭配清玻、长虹和浅木家具。'},
  {id:'coffee',name:'深咖啡',group:'classic',hex:0x59483f,roughness:.48,metalness:.36,note:'沉稳深棕，适合中古风与暖木色家具。'},
  {id:'titanium',name:'钛灰',group:'classic',hex:0x737776,roughness:.4,metalness:.68,note:'中性灰金属，适合大面积推拉门。'},
  {id:'corbusier-blue',name:'柯布群青',group:'color',hex:0x426893,roughness:.57,metalness:.08,note:'取建筑群青的沉静蓝调为灵感，并非指定品牌色号。'},
  {id:'klein-blue',name:'克莱因蓝',group:'color',hex:0x173dcb,roughness:.54,metalness:.04,note:'鲜明高饱和蓝调的屏幕近似，适合强调门扇轮廓。'},
  {id:'muted-blue',name:'雾霭蓝',group:'color',hex:0x798f9c,roughness:.61,metalness:.05,note:'柔和灰蓝，适合浅色墙面和自然木色。'},
  {id:'burgundy',name:'中古酒红',group:'color',hex:0x713f43,roughness:.55,metalness:.07,note:'偏深的酒红，适合暖白、胡桃木和茶玻组合。'},
  {id:'moss',name:'苔藓绿',group:'color',hex:0x69715b,roughness:.62,metalness:.04,note:'自然灰绿，可搭配木纹与暖色灯光。'},
  {id:'cream',name:'奶油米',group:'color',hex:0xe9d9ba,roughness:.6,metalness:.03,note:'比暖象牙更偏米黄，适合柔和的奶油风空间。'},
  {id:'terracotta',name:'陶土棕',group:'color',hex:0xa76750,roughness:.62,metalness:.04,note:'温暖陶土色，可作为中古风的小面积点缀。'},
  {id:'mustard',name:'复古芥黄',group:'color',hex:0xae8d48,roughness:.59,metalness:.04,note:'低饱和复古黄，可搭配深木色与深咖啡。'},
  {id:'wood-ash',name:'日式浅木',group:'wood',hex:0xfff6e3,roughness:.7,metalness:0,note:'浅暖细木纹，适合日式、原木和简约风。',...WOOD_MAPS},
  {id:'wood-oak',name:'自然橡木色',group:'wood',hex:0xf7dcb2,roughness:.68,metalness:0,note:'自然暖米色木纹，可搭配暖白墙面。',...WOOD_MAPS},
  {id:'wood-honey',name:'蜜蜡木色',group:'wood',hex:0xd3a168,roughness:.63,metalness:0,note:'暖金棕色木纹，可搭配磨砂或茶色玻璃。',...WOOD_MAPS},
  {id:'wood-walnut',name:'中古胡桃色',group:'wood',hex:0x8a6450,roughness:.6,metalness:0,note:'深暖棕色木纹，适合中古风和复古分格。',...WOOD_MAPS},
].map(finish=>Object.freeze(finish)));

export const FINISH_BY_ID=Object.freeze(Object.fromEntries(FRAME_FINISHES.map(finish=>[finish.id,finish])));
