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
root.CityMobile={landscape,install};
if(root.document)install(root.document,root.screen||{});
})(typeof window!=='undefined'?window:globalThis);
