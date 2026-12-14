// Single-door opening names use the same outside-looking-in convention as layout.js.
// The lock edge is opposite the hinge edge; interior/exterior lock control is not
// an extra option here. This registry only maps the four requested openings.
export const SINGLE_OPENING_OPTIONS=Object.freeze([
  Object.freeze({id:'left-lock-right-inward',label:'左锁右内开',hingeSide:'right',hingedOpenSide:'inward'}),
  Object.freeze({id:'left-lock-right-outward',label:'左锁右外开',hingeSide:'right',hingedOpenSide:'outward'}),
  Object.freeze({id:'right-lock-left-inward',label:'右锁左内开',hingeSide:'left',hingedOpenSide:'inward'}),
  Object.freeze({id:'right-lock-left-outward',label:'右锁左外开',hingeSide:'left',hingedOpenSide:'outward'}),
]);

export const DEFAULT_SINGLE_OPENING_ID='right-lock-left-outward';

// Invalid values are not silently reinterpreted as a different opening.
export function singleOpeningFromId(id){
  return SINGLE_OPENING_OPTIONS.find(option=>option.id===id)??null;
}

export function singleOpeningId(configuration){
  if(!configuration||typeof configuration!=='object')return null;
  const {hingeSide,hingedOpenSide}=configuration;
  return SINGLE_OPENING_OPTIONS.find(option=>option.hingeSide===hingeSide&&option.hingedOpenSide===hingedOpenSide)?.id??null;
}
