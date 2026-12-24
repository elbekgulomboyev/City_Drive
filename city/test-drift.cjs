const assert=require('node:assert/strict');global.window=global;
const T=require('../engine-2.js');require('./city-drift.js');require('./city-transmission.js');
const D=CityDrift,Tx=CityTransmission,dt=.025;
for(const [mobile,brake,handbrake,speed,expected] of [[true,true,false,15,true],[true,false,false,25,true],[true,false,false,12,false],[false,false,true,18,true],[false,true,false,18,true],[true,false,true,18,true],[false,false,false,25,false],[true,true,false,4,false]]){
 const c={speed,h:0,m:{max:55,ac:12}};
 assert.equal(D.requested(c,1,{mobile,brake,handbrake}),expected);
 assert(!D.requested(c,0,{mobile,brake,handbrake}),'steering required');
 assert(!D.requested(c,1,{mobile,brake,handbrake,air:true}));
 if(expected){
  for(let i=0;i<20;i++){D.steer(c,dt,1,true);D.traction(c,dt,brake);}
  assert(c.drifting&&Math.abs(c.slip)>.2&&Math.abs(c.slip)<.87);
  assert(Math.abs(c.motionHeading-c.h)>.2,'body yaw must differ from momentum');
  for(let i=0;i<100;i++)D.steer(c,dt,0,false);
  assert.equal(c.motionHeading,undefined,'traction restored smoothly');
  assert(c.speed>0,'braking drift cannot reverse');
 }
}
console.log('PASS mobile brake+turn and high-speed corner, PC Space+turn, low-speed control, no midair drift, smooth grip recovery');
const marks=D.createMarks(T,{capacity:8,wheelPoints:()=>[[-.8,-1.5],[.8,-1.5]]});
const car={drifting:true,slip:.5,speed:15,h:0,g:{position:{x:0,y:0,z:0}}};
const ground=(x,z)=>x*.1+z*.02;
for(let i=0;i<16;i++){car.g.position.z=i*.7;marks.update(car,ground);}
assert.equal(marks.stats().segments,8);assert.equal(marks.stats().vertices,48);
const pos=marks.mesh.geometry.attributes.position.array;
for(let i=0;i<pos.length;i+=3)assert(Math.abs(pos[i+1]-ground(pos[i],pos[i+2])-.026)<.00002);
const snapshot=pos.slice();car.bridgeFlight={};car.g.position.z+=1;marks.update(car,ground);assert.deepEqual(pos,snapshot);
delete car.bridgeFlight;car.drifting=false;car.g.position.z+=1;marks.update(car,ground);assert.deepEqual(pos,snapshot);
assert(!marks.mesh.frustumCulled);console.log('PASS dual rear tyre marks, conform to ground, persist after sliding, no midair marks, bounded mesh memory');

// Exercise the actual shared drive loop, not just the steering predicate.
for(const mobile of [true,false]){
 const make=()=>({speed:24,h:0,m:{max:50,ac:12}});
 const ordinary=make(),hand=make();
 for(let i=0;i<18;i++){
  D.drive(ordinary,dt,1,{mobile,brake:1});
  D.drive(hand,dt,1,{mobile,handbrake:true,gas:1});
 }
 assert(ordinary.drifting&&hand.drifting,'both brake controls remain capable of drifting');
 assert(hand.speed<ordinary.speed&&hand.gas===0,'handbrake overrides acceleration and slows harder');
 assert(hand.handbraking);
 const front=new T.Group(),rear=new T.Group(),frontSpin=new T.Group(),rearSpin=new T.Group();
 front.add(frontSpin);rear.add(rearSpin);
 assert(!D.wheelLocked(hand,{fr:[front]},frontSpin));assert(D.wheelLocked(hand,{fr:[front]},rearSpin));
 for(let j=0;j<180;j++)D.drive(hand,dt,0,{mobile,gas:1,handbrake:true});
 assert.equal(hand.speed,0,'held handbrake stops even with accelerator pressed');
 assert.equal(hand.gas,0);assert(hand.handbraking);
 D.drive(hand,dt,0,{mobile,gas:1});assert(hand.speed>0&&!hand.handbraking,'release restores acceleration');
}
const back={speed:-8,h:0,m:{max:50,ac:12}};Tx.reset(back);
for(let i=0;i<150;i++)D.drive(back,dt,0,{mobile:true,gas:1,handbrake:true});
assert.equal(back.speed,0);assert.equal(Tx.direction(back),'R');
assert(marks.smoke.stats().active>0,'drifting creates tyre smoke');
for(let i=0;i<60;i++)marks.update(null,ground,dt);
assert.equal(marks.smoke.stats().active,0);assert(!marks.smoke.mesh.visible);
console.log('PASS independent handbrake and normal brake drift, rear wheel lock, throttle priority, reverse gear preservation, reusable fading smoke');

for(const mobile of [true,false]){
 const c={speed:25,h:0,m:{max:50,ac:12}};
 for(let i=0;i<12;i++)D.drive(c,dt,1,{mobile,gas:1,brake:1});
 assert(c.drifting);
 D.drive(c,dt,1,{mobile,gas:1,brake:1,enabled:false});
 assert(!c.drifting&&!c.slip&&c.motionHeading===undefined);
 for(let i=0;i<10;i++)D.drive(c,dt,1,{mobile,handbrake:true,gas:1,enabled:false});
 assert(!c.drifting&&c.handbraking&&c.gas===0);
}
const saved={speed:25,h:0,m:{max:50,ac:12}};
global.CitySettings={get:k=>k==='drift'?false:undefined};
assert.equal(D.drive(saved,dt,1,{mobile:true,gas:1}),false);
assert.equal(D.requested(saved,1,{mobile:true,brake:true,enabled:false}),false);
global.CitySettings.get=()=>true;
assert.equal(D.drive(saved,dt,1,{mobile:true,gas:1}),true);
console.log('PASS persistent live drift switch disables sliding while retaining brakes, re-enables both devices');
