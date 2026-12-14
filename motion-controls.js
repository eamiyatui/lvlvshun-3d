// Normalized motion only: product geometry and leaf poses remain in layout.js.
const clamp01=value=>Math.max(0,Math.min(1,Number.isFinite(value)?value:0));
const positive=(value,fallback)=>Number.isFinite(value)&&value>0?value:fallback;
const smooth=t=>t*t*(3-2*t);

export function createDoorCycle({startedAt=0,durationMs=8000,reducedMotion=false}={}){
  const duration=positive(durationMs,8000);
  return Object.freeze({kind:'cycle',startedAt:Number.isFinite(startedAt)?startedAt:0,durationMs:reducedMotion?Math.min(duration,1200):duration});
}

export function createDoorTransition({from=0,to=1,startedAt=0,durationMs=1500,reducedMotion=false}={}){
  const duration=positive(durationMs,1500);
  return Object.freeze({kind:'transition',from:clamp01(from),to:clamp01(to),startedAt:Number.isFinite(startedAt)?startedAt:0,durationMs:reducedMotion?Math.min(duration,360):duration});
}

// A cycle reaches both exact end stops once and never loops after completion.
export function sampleDoorMotion(motion,now){
  if(!motion||!['cycle','transition'].includes(motion.kind))throw new TypeError('Unknown door motion');
  const elapsed=Math.max(0,(Number.isFinite(now)?now:motion.startedAt)-motion.startedAt);
  const t=clamp01(elapsed/motion.durationMs),done=t===1;
  if(motion.kind==='transition')return {progress:motion.from+(motion.to-motion.from)*smooth(t),done,phase:done?'complete':motion.to>=motion.from?'opening':'closing'};
  if(done)return {progress:0,done:true,phase:'complete'};
  if(t<.47)return {progress:smooth(t/.47),done:false,phase:'opening'};
  if(t<=.53)return {progress:1,done:false,phase:'open'};
  return {progress:1-smooth((t-.53)/.47),done:false,phase:'closing'};
}

/**
 * hitTest({clientX,clientY,pointerType,event}) returns null or:
 * {id, axisX, axisY, travelPixels, ...callerMetadata}.
 * Axis points towards OPEN in screen coordinates; pixels describe full travel.
 * Only handle hotspots take ownership. All other pointers remain OrbitControls'.
 * Root supplies projection/hit-testing and accessible keyboard/button controls.
 */
export function attachDoorInteraction({element,controls,hitTest,getProgress,setProgress,onToggle=()=>{},onManipulating=()=>{},onHover=()=>{},dragThreshold=6}){
  if(!element?.addEventListener||typeof hitTest!=='function'||typeof getProgress!=='function'||typeof setProgress!=='function')throw new TypeError('Door interaction requires an element, hitTest and progress callbacks');
  const ownerDocument=element.ownerDocument,view=ownerDocument?.defaultView;
  const threshold=positive(dragThreshold,6),listeners=[];
  let active=null,disposed=false,suppressClickUntil=0;
  const listen=(target,type,handler,options)=>{if(!target?.addEventListener)return;target.addEventListener(type,handler,options);listeners.push(()=>target.removeEventListener(type,handler,options));};
  const consume=event=>{if(event.cancelable!==false)event.preventDefault?.();event.stopImmediatePropagation?.();};
  const query=event=>hitTest({clientX:event.clientX,clientY:event.clientY,pointerType:event.pointerType||'mouse',event});

  function finish(reason,event){
    const session=active;if(!session)return;
    active=null;
    if(controls)controls.enabled=session.controlsEnabled;
    if(session.fallback){view?.removeEventListener('pointermove',onPointerMove,true);view?.removeEventListener('pointerup',onPointerUp,true);view?.removeEventListener('pointercancel',onPointerCancel,true);}
    try{if(element.hasPointerCapture?.(session.pointerId))element.releasePointerCapture(session.pointerId);}catch{/* Window teardown may already release capture. */}
    onManipulating(false,{hit:session.hit,reason});
    onHover(null);
    if(reason==='toggle')onToggle({hit:session.hit,event,progress:clamp01(getProgress())});
  }

  function onPointerDown(event){
    if(disposed)return;
    // A new physical gesture is never a compatibility click from the last one.
    suppressClickUntil=0;
    if(active){consume(event);return;}
    if(event.isPrimary===false||event.button>0||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
    const hit=query(event);if(!hit)return;
    const axisX=Number.isFinite(hit.axisX)?hit.axisX:1,axisY=Number.isFinite(hit.axisY)?hit.axisY:0,length=Math.hypot(axisX,axisY);
    if(length<.001||!Number.isFinite(hit.travelPixels)||hit.travelPixels<=0)return;
    consume(event);
    active={pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,startProgress:clamp01(getProgress()),hit,axisX:axisX/length,axisY:axisY/length,travelPixels:Math.max(40,hit.travelPixels),dragged:false,controlsEnabled:controls?.enabled,fallback:false};
    if(controls)controls.enabled=false;
    try{element.setPointerCapture(event.pointerId);}catch{
      active.fallback=true;
      view?.addEventListener('pointermove',onPointerMove,true);view?.addEventListener('pointerup',onPointerUp,true);view?.addEventListener('pointercancel',onPointerCancel,true);
    }
    onManipulating(true,{hit,reason:'pointerdown'});
    onHover(hit);
  }

  function onPointerMove(event){
    if(disposed)return;
    if(!active){if(event.pointerType!=='touch'&&!event.buttons)onHover(query(event));return;}
    consume(event);
    if(event.pointerId!==active.pointerId)return;
    const dx=event.clientX-active.startX,dy=event.clientY-active.startY;
    if(!active.dragged&&Math.hypot(dx,dy)<threshold)return;
    active.dragged=true;
    const progress=active.startProgress+(dx*active.axisX+dy*active.axisY)/active.travelPixels;
    setProgress(clamp01(progress),{hit:active.hit,source:'drag'});
  }

  function onPointerUp(event){
    if(!active)return;
    consume(event);if(event.pointerId!==active.pointerId)return;
    // Account for the release position, including low-rate touch pointer streams.
    onPointerMove(event);
    suppressClickUntil=Date.now()+500;
    finish(active.dragged?'drag':'toggle',event);
  }

  function onPointerCancel(event){if(!active||event.pointerId!==active.pointerId)return;consume(event);finish('cancel',event);}
  function onLostCapture(event){if(active&&event.pointerId===active.pointerId)finish('lostcapture',event);}
  function onBlur(){finish('blur');onHover(null);}
  function onVisibility(){if(ownerDocument?.hidden){finish('hidden');onHover(null);}}
  function onLeave(){if(!active)onHover(null);}
  function onClick(event){if(Date.now()<suppressClickUntil){consume(event);suppressClickUntil=0;}}
  function onWheel(event){if(active)consume(event);}

  // Capture phase runs before OrbitControls' bubble-phase pointer listener.
  listen(element,'pointerdown',onPointerDown,{capture:true,passive:false});
  listen(element,'pointermove',onPointerMove,{capture:true,passive:false});
  listen(element,'pointerup',onPointerUp,{capture:true,passive:false});
  listen(element,'pointercancel',onPointerCancel,{capture:true,passive:false});
  listen(element,'lostpointercapture',onLostCapture,true);
  listen(element,'pointerleave',onLeave,true);
  listen(element,'click',onClick,true);
  listen(element,'wheel',onWheel,{capture:true,passive:false});
  listen(view,'blur',onBlur);
  listen(ownerDocument,'visibilitychange',onVisibility);
  return {
    get isManipulating(){return !!active;},
    cancel(reason='cancel'){finish(reason);},
    dispose(){if(disposed)return;finish('dispose');disposed=true;for(const remove of listeners)remove();onHover(null);}
  };
}
