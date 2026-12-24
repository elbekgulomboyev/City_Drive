const assert=require('node:assert/strict');
require('./city-transmission.js');
const tx=CityTransmission;
const dt=.025;
function frame(c,gas,brake,n=1,condition=1,handbrake=false){
 for(let i=0;i<n;i++){tx.applyPedals(c,dt,gas,brake,condition,handbrake);tx.step(c,dt);}
}
for(const max of [18,29,37,50,62]){
 const c={m:{max,ac:16},speed:0};
 tx.reset(c);assert.equal(tx.label(c),'D1');
 frame(c,0,1,400);assert.equal(c.speed,0,'long brake cannot reverse');
 const gears=new Set([tx.label(c)]);let shifted=false;
 for(let i=0;i<2000;i++){
  frame(c,1,0);gears.add(tx.label(c));
  assert(Number.isFinite(tx.rpm(c,1)));
  if(c.transmission.remaining>0){assert(tx.driveFactor(c)<.4);shifted=true;}
 }
 assert.deepEqual([...gears],['D1','D2','D3','D4','D5','D6']);
 assert.equal(c.speed,max);assert(shifted,'torque dip during shift');
 assert.equal(tx.select(c,'R'),false,'do not switch direction at speed');assert.equal(tx.direction(c),'D');
 frame(c,1,1,400);assert.equal(c.speed,0,'brake has priority even with held gas');
 assert.equal(tx.label(c),'D1');
 assert(tx.select(c,'R'));assert.equal(tx.label(c),'R');
 frame(c,0,0,100);assert.equal(c.speed,0);assert.equal(tx.label(c),'R','R persists at rest');
 frame(c,1,0,400);assert.equal(c.speed,-10);assert.equal(tx.label(c),'R');
 assert.equal(tx.select(c,'D'),false);assert.equal(tx.direction(c),'R');
 frame(c,0,1,400);assert.equal(c.speed,0,'brake stops backwards car without travelling forward');
 assert.equal(tx.label(c),'R','brake does not change R');
 assert(tx.select(c,'D'));assert.equal(tx.label(c),'D1');
 frame(c,1,0,15);assert(c.speed>0,'accelerator drives forwards after D');
 frame(c,0,1,400);assert.equal(c.speed,0);
 c.speed=.6*max;tx.reset(c);assert.equal(tx.label(c),'D4');
 c.speed=.181*max;tx.reset(c);assert.equal(tx.label(c),'D2');
 c.speed=.165*max;for(let i=0;i<15;i++)tx.step(c,dt);assert.equal(tx.label(c),'D2');
}
const c={m:{max:50,ac:16},speed:8.9};tx.reset(c);const rpm1=tx.rpm(c,1);
c.speed=9.1;tx.step(c,.025);assert.equal(tx.label(c),'D2');assert(tx.rpm(c,1)<rpm1);
const d={style:{setProperty(){}}},r={},h={},g={},buttonD={setAttribute(k,v){this[k]=v}},buttonR={setAttribute(k,v){this[k]=v}};
global.document={getElementById:id=>({mobileSpeedometer:d,gaugeSpeed:r,gaugeHealth:h,gaugeGear:g,gearD:buttonD,gearR:buttonR}[id])};
require('./city-speedometer.js');
CitySpeedometer.update(10,82,'D2');assert.equal(r.textContent,'36');assert.equal(g.textContent,'D2');assert.equal(h.textContent,'Kuzov 82%');
c.speed=0;tx.reset(c);tx.renderSelector(c);assert.equal(buttonD['aria-pressed'],'true');assert.equal(buttonR['aria-pressed'],'false');
assert(tx.select(c,'R'));tx.renderSelector(c);assert.equal(buttonR['aria-pressed'],'true');assert.equal(buttonD['aria-pressed'],'false');
CitySpeedometer.update(0,100,tx.label(c));assert.equal(r.textContent,'0');assert.equal(g.textContent,'R');assert(h.hidden);
console.log('PASS D/R selector, stopped direction switch, independent brake, simultaneous gas/brake, reverse cap, all six forward gears, engine RPM and HUD indicator');

// Desktop: W/S automatically change direction only when stopped, while
// mobile applyPedals remains independent of the manual D/R selection.
{
 const car={m:{max:50,ac:16},speed:0};
 tx.reset(car);
 const key=(w,s,n=1,handbrake=false)=>{
  for(let i=0;i<n;i++){tx.applyKeyboard(car,dt,w,s,1,handbrake);tx.step(car,dt);}
 };
 key(0,1,200);assert.equal(car.speed,-10);assert.equal(tx.direction(car),'R');
 key(1,0);assert(car.speed<0&&car.speed>-10);assert.equal(tx.direction(car),'R');
 key(1,0,200);assert(car.speed>0);assert.equal(tx.direction(car),'D');
 const forwardSpeed=car.speed;
 key(0,1);assert(car.speed>0&&car.speed<forwardSpeed);assert.equal(tx.direction(car),'D');
 key(0,1,200);assert.equal(car.speed,-10);assert.equal(tx.direction(car),'R');
 key(1,1,200);assert.equal(car.speed,0,'both keys brake, not reverse');
 key(0,0,100);assert.equal(car.speed,0);
 key(1,0,100);assert(car.speed>0&&tx.direction(car)==='D');
 key(0,1,1000);assert.equal(car.speed,-10,'holding S automatically reverses after stopping');
 key(1,0,1000);assert.equal(car.speed,50,'holding W returns to forward automatically');
 console.log('PASS desktop W/S automatic forward and reverse, stop before switching, both-key brake, reverse cap and mobile isolation');
}
