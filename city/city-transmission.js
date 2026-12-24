/* Six forward automatic ratios and a driver-selected reverse mode.
   The direction selector is independent of the vehicle's signed velocity. */
(function(root){
'use strict';
const UPSHIFT=[.18,.34,.51,.68,.84];
const TORQUE=[1,.94,.87,.80,.73,.67];
const SHIFT_TIME=.19,REVERSE_MAX=10,STOP_LIMIT=.25;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
function ratio(car){return Math.max(0,(Number.isFinite(car.speed)?car.speed:0)/Math.max(1,car.m?.max||1));}
function idealGear(sp){let g=1;while(g<6&&sp>=UPSHIFT[g-1])g++;return g;}
function direction(car){return car.transmission?.mode==='R'?'R':'D';}
function label(car){return direction(car)==='R'?'R':'D'+(car.transmission?.gear||1);}
function reset(car){
 // A stopped car starts in D. A car still rolling backwards on entry
 // retains that direction until the player stops it.
 const mode=car.speed< -STOP_LIMIT?'R':'D';
 car.transmission={mode,gear:mode==='R'?1:idealGear(ratio(car)),remaining:0};
 return car.transmission;
}
function select(car,mode){
 if(mode!=='D'&&mode!=='R')return false;
 const s=car.transmission||reset(car);
 if(s.mode===mode)return true;
 if(Math.abs(car.speed)>STOP_LIMIT)return false;
 car.speed=0;s.mode=mode;s.gear=1;s.remaining=0;return true;
}
function step(car,dt){
 const s=car.transmission||reset(car),sp=ratio(car);
 s.remaining=Math.max(0,s.remaining-clamp(Number.isFinite(dt)?dt:0,0,.25));
 if(s.mode==='R'||car.speed<STOP_LIMIT){s.gear=1;s.remaining=0;return s;}
 const prev=s.gear;
 if(!s.remaining){
  if(s.gear<6&&sp>=UPSHIFT[s.gear-1])s.gear++;
  else if(s.gear>1&&sp<UPSHIFT[s.gear-2]-.047){
   while(s.gear>1&&sp<UPSHIFT[s.gear-2]-.047)s.gear--;
  }
  if(s.gear!==prev)s.remaining=SHIFT_TIME;
 }
 return s;
}
function driveFactor(car){
 const s=car.transmission||reset(car);
 return (s.mode==='R'?1:TORQUE[s.gear-1])*(s.remaining>0?.32:1);
}
function applyPedals(car,dt,gas,brake,condition=1,handbrake=false){
 // Brake has priority and always moves speed toward zero, never through it.
 const s=car.transmission||reset(car),m=car.m;
 const sign=s.mode==='R'?-1:1;
 dt=clamp(Number.isFinite(dt)?dt:0,0,.25);
 let speed=Number.isFinite(car.speed)?car.speed:0;
 car.gas=brake>.05||handbrake?0:clamp(gas,0,1);
 if(brake>.05){
  speed=Math.sign(speed)*Math.max(0,Math.abs(speed)-30*dt);
 }else if(car.gas>.05){
  const acceleration=m.ac*condition*car.gas*(sign===-1?.6:driveFactor(car));
  if(speed*sign<0){
   // A residual opposite momentum must come to rest first.
   speed=Math.sign(speed)*Math.max(0,Math.abs(speed)-acceleration*dt);
  }else{
   const max=(sign===-1?REVERSE_MAX:m.max)*condition;
   speed=sign*Math.min(max,Math.abs(speed)+acceleration*dt);
  }
 }else{
  speed*=Math.exp(-.5*dt);
 }
 if(handbrake)speed*=Math.exp(-4*dt);
 if((brake>.05||handbrake||gas<=.05)&&Math.abs(speed)<.025)speed=0;
 car.speed=speed;
 return speed;
}
// Desktop uses W/S as directional pedals. Brake opposing momentum first;
 // the selector is automatic and never needs a key or button.
function applyKeyboard(car,dt,forward,backward,condition=1,handbrake=false){
 if(handbrake)return applyPedals(car,dt,0,forward>.05&&backward>.05?1:0,condition,true);
 const f=forward>.05,b=backward>.05;
 if(f&&b)return applyPedals(car,dt,0,1,condition,handbrake);
 if(!f&&!b)return applyPedals(car,dt,0,0,condition,handbrake);
 const wanted=f?'D':'R',sign=f?1:-1;
 if((car.speed||0)*sign<-.0001){
  // Do not flip direction while the vehicle is moving the other way.
  const speed=applyPedals(car,dt,0,1,condition,handbrake);
  if(speed===0)select(car,wanted);
  return speed;
 }
 if(direction(car)!==wanted&&!select(car,wanted)){
  return applyPedals(car,dt,0,1,condition,handbrake);
 }
 return applyPedals(car,dt,f?forward:backward,0,condition,handbrake);
}
function rpm(car,throttle=0){
 const s=car.transmission||reset(car),th=clamp(throttle,0,1);
 const speed=Math.abs(car.speed);
 if(speed<.5)return 900+th*2100;
 if(s.mode==='R')return clamp(1100+speed*410+th*500,900,6500);
 const g=s.gear,upper=g===6?1:UPSHIFT[g-1],lower=g===1?0:UPSHIFT[g-2]*.66;
 const load=clamp((ratio(car)-lower)/Math.max(.1,upper-lower),0,1);
 return clamp(1150+load*4800+th*400,900,6600);
}
function renderSelector(car){
 const mode=direction(car);
 root.document?.getElementById?.('gearD')?.setAttribute('aria-pressed',String(mode==='D'));
 root.document?.getElementById?.('gearR')?.setAttribute('aria-pressed',String(mode==='R'));
}
root.CityTransmission={reset,select,direction,step,label,applyPedals,applyKeyboard,driveFactor,rpm,renderSelector};
})(typeof window!=='undefined'?window:globalThis);
