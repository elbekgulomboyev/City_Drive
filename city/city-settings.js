/* Device-local, validated preferences shared by menu and game engine. */
(function(root){
'use strict';
const KEY='city-drive-settings-v1';
const defaults=Object.freeze({
 master:100,engine:100,effects:100,sensitivity:100,distance:'normal',invertY:false,
 controlSize:'normal',controlOpacity:100,fps:true,minimap:true,shadows:true,time:'day',weather:'clear',drift:true
});
const types={
 master:[0,100],engine:[0,100],effects:[0,100],sensitivity:[50,180],controlOpacity:[35,100],
 distance:['near','normal','far'],controlSize:['small','normal','large'],time:['day','night','auto'],weather:['clear','rain','storm','auto']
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
 return Object.fromEntries(Object.keys(defaults).map(key=>[key,clean(key,raw[key])]));
}
let current=load();
function get(key){return current[key];}
function persist(){try{root.localStorage?.setItem(KEY,JSON.stringify(current));}catch(_){}}
function applyDisplay(doc=root.document){
 const b=doc?.body;if(!b)return;
 b.classList.toggle('city-fps-off',!current.fps);
 b.classList.toggle('city-minimap-off',!current.minimap);
 b.setAttribute('data-control-size',current.controlSize);
 b.style.setProperty('--city-control-opacity',String(current.controlOpacity/100));
 const drift=doc.getElementById('driftToggle'),switchEl=doc.getElementById('setting-drift');
 if(drift){drift.setAttribute('aria-pressed',String(current.drift));drift.textContent=current.drift?'DRIFT: ON':'DRIFT: OFF';}
 if(switchEl)switchEl.checked=current.drift;
}
function set(key,value){
 if(!Object.prototype.hasOwnProperty.call(defaults,key))return false;
 const prev=current[key];current[key]=clean(key,value);persist();applyDisplay();
 if(key==='shadows'&&prev!==current[key])root.cityRefreshQuality?.();
 return true;
}
function reset(){current={...defaults};persist();applyDisplay();root.cityRefreshQuality?.();}
function volume(channel){return current.master/100*(current[channel]??100)/100;}
function sensitivity(){return current.sensitivity/100;}
function distance(){return current.distance==='near'?.78:current.distance==='far'?1.25:1;}
function bind(doc,quality){
 const controls=[];
 for(const key of ['shadows','fps','minimap','master','engine','effects','sensitivity','distance','invertY','controlSize','controlOpacity','time','weather','drift']){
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
root.CitySettings={get,set,reset,bind,volume,sensitivity,distance,defaults};
if(root.document)applyDisplay();
})(typeof window!=='undefined'?window:globalThis);
