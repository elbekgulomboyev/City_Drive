/* The mobile dial reads the same signed m/s value used by the simulation.
   Cache DOM updates so unchanged speed and body health are inexpensive. */
(function(root){
'use strict';
const MAX_SPEED=260;
function gaugeState(speed,health=100){
 const kmh=Math.round(Math.abs(Number.isFinite(speed)?speed:0)*3.6);
 const arc=Math.min(1,kmh/MAX_SPEED)*270;
 const body=Math.round(Math.min(100,Math.max(0,Number.isFinite(health)?health:100)));
 return {kmh,arc,needle:arc-135,body};
}
let lastSpeed=-1,lastHealth=-1,lastGear="";
let dial,reading,condition,gearLabel;
function update(speed,health,gear="D1"){
 const state=gaugeState(speed,health);
 if(!dial){
  dial=root.document?.getElementById('mobileSpeedometer');
  reading=root.document?.getElementById('gaugeSpeed');
  condition=root.document?.getElementById('gaugeHealth');
  gearLabel=root.document?.getElementById('gaugeGear');
 }
 if(!dial||!reading||!condition||!gearLabel)return;
 if(gear!==lastGear){gearLabel.textContent=gear;lastGear=gear;}
 if(state.kmh!==lastSpeed){
  dial.style.setProperty('--speed-angle',state.arc+'deg');
  dial.style.setProperty('--needle-angle',state.needle+'deg');
  reading.textContent=String(state.kmh);
  lastSpeed=state.kmh;
 }
 if(state.body!==lastHealth){
  condition.hidden=state.body===100;
  condition.textContent='Kuzov '+state.body+'%';
  lastHealth=state.body;
 }
}
root.CitySpeedometer={update,gaugeState};
})(typeof window!=='undefined'?window:globalThis);
