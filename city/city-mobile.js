/* Fullscreen + orientation lock only on a user's Play/Rotate tap; browser
   policies can reject either one, so a manual rotation fallback is provided. */
(function(root){
'use strict';
async function landscape(doc,screen){
 const element=doc.documentElement;
 const full=element.requestFullscreen||element.webkitRequestFullscreen;
 try{if(full&&!doc.fullscreenElement&&!doc.webkitFullscreenElement)await full.call(element);}catch(e){/* embedded browsers may prohibit fullscreen */}
 try{if(screen.orientation?.lock){await screen.orientation.lock('landscape');return true;}}catch(e){/* iOS and unsupported/embedded browsers */}
 return false;
}
function install(doc,screen){
 const mobile=doc.body.classList.contains('m')||/Android|iPhone|iPad|Mobi/i.test(root.navigator?.userAgent||'')||root.matchMedia?.('(pointer:coarse)').matches;
 if(!mobile)return;
 doc.body.classList.add('m');
 const go=doc.getElementById('go'),rotate=doc.getElementById('rotateRetry');
 const request=()=>{landscape(doc,screen).catch(()=>{});};
 // Capturing listener executes within the original Play click before the
 // asynchronous game load. No second tap is required on supported browsers.
 go?.addEventListener('click',request,{capture:true});
 rotate?.addEventListener('click',request);

}
// Analog, spring-centred wheel. Reuse the driving axis already used by the
// walking joystick; gas, brake and keyboard continue through their own inputs.
function installSteering(doc,onInput){
 const wheel=doc.getElementById('steeringWheel'),rotor=doc.getElementById('steeringWheelRotor');
 if(!wheel||!rotor)return null;
 const MAX=135;let pointer=null,angle=0,previous=null,startX=0,linear=false;
 const active=()=>['m','play','car'].every(c=>doc.body.classList.contains(c))&&
  doc.body.getAttribute('data-steering')==='wheel'&&
  !['mapbig','defeated','city-settings-open'].some(c=>doc.body.classList.contains(c))&&
  !root.cityEconomyPaused&&!root.cityDefeated&&!root.cityLoading&&!root.cityBoardingBusy&&!root.cityTaxiBoarding&&!doc.hidden;
 const polar=e=>{const r=wheel.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;return {a:Math.atan2(x,-y)*180/Math.PI,r:Math.hypot(x,y),width:Math.min(r.width,r.height)};};
 const render=()=>{rotor.style.transform='rotate('+angle+'deg)';};
 const apply=value=>{angle=Math.max(-MAX,Math.min(MAX,value));render();onInput(angle/MAX);};
 const release=()=>{
  if(pointer===null)return;
  const old=pointer;pointer=null;previous=null;linear=false;wheel.removeAttribute('data-held');
  try{if(wheel.hasPointerCapture?.(old))wheel.releasePointerCapture(old);}catch(_){}
  apply(0);
 };
 wheel.addEventListener('pointerdown',event=>{
  if(!active()||pointer!==null||(event.pointerType==='mouse'&&event.button!==0))return;
  const p=polar(event);if(!p.width)return;
  event.preventDefault();pointer=event.pointerId;startX=event.clientX;linear=p.r<p.width*.2;previous=linear?null:p.a;
  wheel.setAttribute('data-held','');try{wheel.setPointerCapture?.(pointer);}catch(_){}
  apply(0);
 });
 wheel.addEventListener('pointermove',event=>{
  if(pointer!==event.pointerId)return;
  if(!active()){release();return;}
  event.preventDefault();const p=polar(event);if(!p.width){release();return;}
  if(linear){apply((event.clientX-startX)/Math.max(1,p.width*.42)*MAX);return;}
  // Ignore the central dead zone, and handle the ±180° seam without a jump.
  if(p.r<p.width*.15){previous=null;return;}
  if(previous!==null){const delta=((p.a-previous+540)%360)-180;apply(angle+delta);}
  previous=p.a;
 });
 for(const kind of ['pointerup','pointercancel','lostpointercapture'])wheel.addEventListener(kind,event=>{if(event.pointerId===pointer)release();});
 root.addEventListener?.('blur',release);root.addEventListener?.('orientationchange',release);doc.addEventListener('visibilitychange',()=>{if(doc.hidden)release();});
 if(root.MutationObserver)new root.MutationObserver(()=>{if(pointer!==null&&!active())release();}).observe(doc.body,{attributes:true,attributeFilter:['class','data-steering']});
 return {release,value:()=>angle/MAX};
}
root.CityMobile={landscape,install,installSteering};
if(root.document){
 install(root.document,root.screen||{});
 if(typeof joy!=='undefined'){
  const wheel=installSteering(root.document,value=>{joy.x=value;joy.y=0;});
  const reset=root.cityResetTouch;
  root.cityResetTouch=()=>{reset?.();wheel?.release();};
 }
}
})(typeof window!=='undefined'?window:globalThis);
