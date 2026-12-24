/* Adaptive rendering independent of full city simulation. */
(function(root){
'use strict';
const profiles=[
 {name:'Yengil',ratio:1,mobileRatio:1.55,pixels:850000,shadows:false,shadowEvery:12,fog:245,tree:[10,26,260],traffic:245,ped:'low',lights:2,shadowRate:4},
 {name:'Muvozanat',ratio:1.25,mobileRatio:1.85,pixels:1250000,shadows:false,shadowEvery:8,fog:400,tree:[24,65,420],traffic:400,ped:'auto',lights:3,shadowRate:3},
 {name:'Yuqori',ratio:1.75,mobileRatio:2.25,pixels:3200000,shadows:true,shadowEvery:6,fog:630,tree:[55,135,670],traffic:620,ped:'auto',lights:5,shadowRate:2},
 {name:'Ultra',ratio:Infinity,mobileRatio:Infinity,pixels:8294400,shadows:true,shadowEvery:3,fog:750,tree:[80,175,790],traffic:750,ped:'high',lights:7,shadowRate:1}
];
function initial(mobile,mem,cores){return !mobile?2:((mem>=6&&cores>=6)?1:0);}
// Draw more physical pixels on mobile without increasing scene complexity.
function pixelRatio(quality,dpr,width,height,mobile,level,scale=1){
 const native=Math.max(1,Number(dpr)||1),p=profiles[level??(quality==='low'||quality==='sharp'?0:quality==='high'?3:initial(mobile))];
 const limit=quality==='sharp'?Infinity:mobile?(quality==='low'?1.45:p.mobileRatio):p.ratio;
 const budget=quality==='sharp'?(mobile?1500000:3200000):p.pixels;
 const target=Math.min(native,limit,Math.sqrt(budget/Math.max(1,width*height)));
 const adaptive=mobile?Math.max(.58,Math.min(1,scale)):1;
 return Math.max(.65,target*adaptive);
}
function controller({mobile=false,memory,cores,quality='auto'}={}){
 let level=quality==='low'||quality==='sharp'?0:quality==='high'?3:initial(mobile,memory,cores),slow=0,fast=0,recover=0,cooldown=0,renderScale=1;
 function sample(fps){
  if((!mobile&&quality!=='auto')||!Number.isFinite(fps)||fps<=0)return false;
  if(cooldown>0)cooldown--;
  slow=fps<29?slow+1:0;fast=fps>=53?fast+1:0;recover=fps>=44?recover+1:0;
  const changed=()=>{slow=fast=recover=0;cooldown=3;return true;};
  if(level>0&&slow>=2){level--;renderScale=1;return changed();}
  // At minimum detail, adapt resolution only if performance stays low.
  if(mobile&&level===0&&(slow>=2||fps<19)&&cooldown===0&&renderScale>.58){renderScale=Math.max(.58,renderScale-(fps<24?.16:.09));return changed();}
  // Restore clarity before adding more distant objects and shadows.
  if(renderScale<1&&recover>=6&&cooldown===0){renderScale=Math.min(1,renderScale+.08);return changed();}
  if((quality==='auto'||quality==='high')&&level<3&&renderScale===1&&fast>=7&&cooldown===0){level++;return changed();}
  return false;
 }
 return {sample,get level(){return level;},get renderScale(){return renderScale;},get profile(){return profiles[level];}};
}
root.CityQuality={pixelRatio,controller,profiles,initial};
})(typeof window!=='undefined'?window:globalThis);
