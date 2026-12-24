const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('./city-collision.js');require('./city-taxi.js');
const layout=CityCollision.validate(require('./city-map.json')),collision=new CityCollision.CityCollision(layout),car={},payments=[],notices=[];
const taxi=CityTaxi.create(layout,{free:(x,z,r)=>!collision.blocked(x,z,r),onPay:(fare,job)=>payments.push({fare,job}),onNotice:s=>notices.push(s),random:()=>.37});
assert(taxi.places.length>100);
for(const stop of taxi.places){assert(!stop.road.bridge&&!collision.blocked(stop.x,stop.z,1.25)&&!collision.blocked(stop.passenger.x,stop.passenger.z,.4));}
const step=(position,speed=0,extra={})=>{for(let i=0;i<16;i++)taxi.tick(.05,{car,position,speed,...extra});};
assert(taxi.start(car,layout.raw.spawn));const job=taxi.job;
assert(job.metres>=250&&job.metres<=950&&job.fare<=50);assert.equal(job.fare,CityTaxi.fareFor(job.metres));
assert(!taxi.start(car,layout.raw.spawn));
step(job.drop);assert.equal(job.stage,'pickup');assert.equal(payments.length,0);
step(job.pickup,10);assert.equal(job.stage,'pickup');
step(job.pickup,0,{airborne:true});assert.equal(job.stage,'pickup');
step(job.pickup);assert.equal(job.stage,'dropoff');
step(job.pickup);assert.equal(payments.length,0);
step(job.drop,5);assert.equal(payments.length,0);
step(job.drop);assert.equal(taxi.job,null);assert.equal(payments.length,1);assert.equal(payments[0].fare,job.fare);
step(job.drop);assert.equal(payments.length,1);
assert.equal(CityTaxi.fareFor(200),10);assert.equal(CityTaxi.fareFor(600),30);assert.equal(CityTaxi.fareFor(1000),50);assert.equal(CityTaxi.fareFor(8000),50);
assert(taxi.start(car,job.drop));step(taxi.job.pickup,0,{wanted:true});assert.equal(taxi.job,null);assert.equal(payments.length,1);
assert(taxi.start(car,job.drop));step(taxi.job.pickup,0,{car:{}});assert.equal(taxi.job,null);assert.equal(payments.length,1);
assert(taxi.start(car,job.drop));step(taxi.job.pickup,0,{defeated:true});assert.equal(taxi.job,null);assert.equal(payments.length,1);
assert(taxi.start(car,job.drop));assert(taxi.cancel());assert(!taxi.cancel());assert.equal(payments.length,1);
for(const point of [layout.raw.spawn,...layout.nodes.values()]){
 const t=CityTaxi.create(layout,{free:(x,z,r)=>!collision.blocked(x,z,r),random:()=>.42});
 assert(t.start(car,point),'reachable ride near '+JSON.stringify(point));
 const j=t.job;assert(j.route.length>=2&&j.fare<=50&&Number.isFinite(j.metres));
}
console.log('PASS taxi pickup, real connected city road distance, bounded $50 fare, drop-off, no duplicate pay, cancellation, all city junctions served');
