/* Device-local, validated preferences shared by menu and game engine. */
(function(root){
'use strict';
const KEY='city-drive-settings-v1';
const defaults=Object.freeze({
 master:100,engine:100,effects:100,sensitivity:100,distance:'normal',invertY:false,
 controlSize:'normal',controlOpacity:100,steering:'arrows',fps:true,minimap:true,shadows:true,time:'day',weather:'snow',drift:true
});
const types={
 master:[0,100],engine:[0,100],effects:[0,100],sensitivity:[50,180],controlOpacity:[35,100],
 distance:['near','normal','far'],steering:['arrows','wheel'],controlSize:['small','normal','large'],time:['day','night','auto'],weather:['snow','clear','rain','storm','auto']
};
function clean(key,value){
 const def=defaults[key],rules=types[key];
 if(typeof def==='boolean')return typeof value==='boolean'?value:def;
 if(typeof def==='number'){
  if((typeof value!=='number'&&typeof value!=='string')||value===''||!Number.isFinite(Number(value)))return def;
  return Math.round(Math.max(rules[0],Math.min(rules[1],Number(value))));
 }
 return rules?.includes(value)?value:def;
}
function load(){
 let raw={};try{raw=JSON.parse(root.localStorage?.getItem(KEY)||'{}')||{};}catch(_){}
 // Switch the old implicit clear-weather default to winter once; keep later explicit preferences.
 if(!raw.winterWeatherVersion&&(!raw.weather||raw.weather==='clear'))raw.weather='snow';
 return Object.fromEntries(Object.keys(defaults).map(key=>[key,clean(key,raw[key])]));
}
let current=load();
function get(key){return current[key];}
function persist(){try{root.localStorage?.setItem(KEY,JSON.stringify({...current,winterWeatherVersion:1}));}catch(_){}}
persist();
function applyDisplay(doc=root.document){
 const b=doc?.body;if(!b)return;
 b.classList.toggle('city-fps-off',!current.fps);
 b.classList.toggle('city-minimap-off',!current.minimap);
 b.setAttribute('data-control-size',current.controlSize);
 b.setAttribute('data-steering',current.steering);
 b.style.setProperty('--city-control-opacity',String(current.controlOpacity/100));
 const drift=doc.getElementById('driftToggle'),switchEl=doc.getElementById('setting-drift');
 if(drift){drift.setAttribute('aria-pressed',String(current.drift));drift.textContent=current.drift?'DRIFT: ON':'DRIFT: OFF';}
 if(switchEl)switchEl.checked=current.drift;
}
function set(key,value){
 if(!Object.prototype.hasOwnProperty.call(defaults,key))return false;
 const prev=current[key];current[key]=clean(key,value);if(key==='steering'&&prev!==current[key])root.cityResetTouch?.();persist();applyDisplay();refreshFields();
 if(key==='shadows'&&prev!==current[key])root.cityRefreshQuality?.();
 if((key==='time'||key==='weather')&&prev!==current[key])root.cityApplyLiveSetting?.(key,current[key]);
 return true;
}
function reset(){if(current.steering!==defaults.steering)root.cityResetTouch?.();current={...defaults};persist();applyDisplay();refreshFields();root.cityRefreshQuality?.();for(const key of ['time','weather'])root.cityApplyLiveSetting?.(key,current[key]);}
function volume(channel){return current.master/100*(current[channel]??100)/100;}
function sensitivity(){return current.sensitivity/100;}
function distance(){return current.distance==='near'?.78:current.distance==='far'?1.25:1;}
function refreshFields(doc=root.document){if(!doc)return;for(const key of Object.keys(defaults))doc.getElementById('setting-'+key)?.cityRefreshSetting?.();}
function bind(doc,quality){
 const controls=[];
 for(const key of ['shadows','fps','minimap','master','engine','effects','sensitivity','distance','invertY','controlSize','controlOpacity','steering','time','weather','drift']){
  const el=doc.getElementById('setting-'+key);
  if(!el)continue;
  controls.push(el);
  const output=doc.getElementById('value-'+key);
  const write=()=>{
   if(el.type==='checkbox')el.checked=current[key];
   else el.value=String(current[key]);
   if(output)output.textContent=current[key]+'%';
  };
  write();
  el.addEventListener(el.type==='range'?'input':'change',()=>{
   set(key,el.type==='checkbox'?el.checked:el.value);
   if(output)output.textContent=current[key]+'%';
  });
  el.cityRefreshSetting=write;
 }
 const live=doc.getElementById('driftToggle');
 if(live)live.addEventListener('click',()=>set('drift',!current.drift));
 const button=doc.getElementById('resetSettings');
 if(button){
  controls.push(button);
  button.addEventListener('click',()=>{
   reset();for(const el of controls)el.cityRefreshSetting?.();
   if(quality){quality.value='auto';quality.dispatchEvent(new Event('change'));}
  });
 }
 applyDisplay(doc);
 return controls;
}
function installGameDialog(doc){
 const button=doc.getElementById('gameSettingsOpen'),pane=doc.getElementById('gameSettingsDialog'),close=doc.getElementById('gameSettingsClose'),content=doc.getElementById('gameSettingsContent'),settings=doc.getElementById('menuSettings');
 if(!button||!pane||!close||!content||!settings)return;
 const originalParent=settings.parentNode,originalNext=settings.nextSibling;let open=false,keepAlive=null;
 const eligible=()=>doc.body.classList.contains('play')&&
  !['mapbig','defeated','city-mission-open','city-return-open','city-home-service-open'].some(c=>doc.body.classList.contains(c))&&
  !root.cityEconomyPaused&&!root.cityLoading&&!root.cityDefeated&&!root.cityBoardingBusy&&!root.cityTaxiBoarding&&
  !doc.documentElement.hasAttribute('data-cd-update-gate');
 const show=()=>{
  if(open||!eligible())return false;
  open=true;root.cityEconomyPaused=true;doc.body.classList.add('city-settings-open');
  root.cityMissionPause?.();content.appendChild(settings);settings.hidden=false;refreshFields(doc);
  pane.hidden=false;button.setAttribute('aria-expanded','true');close.focus?.();
  // A paused online player remains visible in the shared room.
  if(root.CityMultiplayer?.active()){root.CityMultiplayer.keepAlive?.();keepAlive=root.setInterval(()=>root.CityMultiplayer?.keepAlive?.(),1000);}
  return true;
 };
 const dismiss=()=>{
  if(!open)return false;
  open=false;if(keepAlive!==null){root.clearInterval(keepAlive);keepAlive=null;}
  pane.hidden=true;button.setAttribute('aria-expanded','false');settings.hidden=true;originalParent.insertBefore(settings,originalNext);
  doc.body.classList.remove('city-settings-open');root.cityEconomyPaused=false;root.cityMissionResume?.();if(doc.body.classList.contains('m'))button.focus?.();return true;
 };
 button.setAttribute('aria-expanded','false');button.addEventListener('click',show);close.addEventListener('click',dismiss);
 pane.addEventListener('click',event=>{if(event.target===pane)dismiss();});
 doc.addEventListener('keydown',event=>{
  if(!open)return;
  if(event.key==='Escape'){event.preventDefault();dismiss();}
  else if(event.key==='Tab'){
   const fields=[close,...Array.from(settings.querySelectorAll('button,select,input')).filter(e=>!e.disabled&&!e.hidden)];
   const index=fields.indexOf(doc.activeElement),next=index<0?(event.shiftKey?fields.length-1:0):(index+(event.shiftKey?-1:1)+fields.length)%fields.length;
   event.preventDefault();fields[next]?.focus();
  }else if(!pane.contains(doc.activeElement))event.preventDefault();
  event.stopImmediatePropagation(); // no driving, firing, mission or camera shortcuts through the dialog
 },true);
 return {show,dismiss};
}
root.CitySettings={get,set,reset,bind,volume,sensitivity,distance,defaults,refreshFields,installGameDialog};
if(root.document){applyDisplay();installGameDialog(root.document);}
})(typeof window!=='undefined'?window:globalThis);
