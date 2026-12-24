const assert=require('node:assert/strict'),fs=require('node:fs');
global.window=global;
require('./city-collision.js');require('./city-damage.js');require('./city-traffic.js');require('./city-police.js');
const raw=JSON.parse(fs.readFileSync(__dirname+'/city-map.json','utf8'));
const layout=CityCollision.validate(raw);
const P=CityPhysics;
let starts=0,respawns=0,count=[];
const defeat=CityPolice.createDefeat({onStart:()=>starts++,onTick:n=>count.push(n),onRespawn:()=>respawns++});
assert(defeat.trigger(100));assert(!defeat.trigger(102));assert.equal(defeat.remaining(103),7);
for(let s=100;s<110;s++)assert(defeat.update(s));assert(!defeat.update(110));assert.equal(respawns,1);assert.equal(starts,1);assert.deepEqual(count,[10,9,8,7,6,5,4,3,2,1,0]);
assert(defeat.trigger(115));assert(!defeat.update(125));assert.equal(respawns,2);
console.log('PASS defeat triggers once, 10-second countdown, repeatable respawn');
const fleet=[{...CityPolice.TYPE,count:1}], city=new CityCollision.CityCollision(layout);
function scenario(kind,{offset=0,wall=false,real=false}={}){
 let player,hits=0,wrong=0,wallPoly;
 const car={m:{L:4.8,W:2,H:1.5},speed:0};
 const sim=CityTraffic.createSimulation(layout,{fleet,seed:370,
  free:(x,z,r)=>(!real||!city.blocked(x,z,r))&&(!wallPoly||!P.circleContact({x,z},r,wallPoly)),
  blockedPolygon:poly=>(real&&city.blockedPolygon(poly))||!!wallPoly&&P.overlapping(poly,wallPoly),
  onPoliceContact:(a,o,pose,poly,now)=>{
   if(o!==player||!a.pursuit){wrong++;return false;}
   assert(!wallPoly||!P.overlapping(poly,wallPoly));
   if(kind==='walk'){assert(P.walkerContact(o,o.yaw,o.W/2,poly));hits++;a.pursuit=false;return true;}
   const hit=CityDamage.strike(a,car,pose,o.pose,poly,o.poly,now,true);if(hit)hits++;return true;
  }
 });
 const a=sim.agents[0],lane=sim.net.lanes.find(l=>l.len>50&&(!real||!city.blockedPolygon(P.transform(P.rectangle(2,4.8),l.at(10).x,l.at(10).z,l.at(10).yaw))));
 assert(sim.relocatePatrol(a,lane,10));
 const pos=lane.at(32),x=pos.x+lane.dz*offset,z=pos.z-lane.dx*offset;
 if(real)assert(!city.blocked(x,z,.4));
 player={x,z,y:0,W:kind==='walk'?.65:2,L:kind==='walk'?.65:4.8,yaw:pos.yaw,player:true,kind};
 if(kind==='car'){player.pose={x,z,yaw:pos.yaw};player.poly=P.transform(P.rectangle(2,4.8),x,z,pos.yaw);}
 if(wall){const mid=lane.at(23);wallPoly=P.transform(P.rectangle(9,1),mid.x,mid.z,mid.yaw);}
 a.pursuit=true;a.pursuitTarget=player;a.chaseCosts=new Map();
 for(let i=0;i<1600&&(!hits||kind==='car'&&car.damage.health>0);i++)sim.update(.025,[player]);
 assert.equal(wrong,0);
 if(wall)assert.equal(hits,0,'collision cannot happen through a wall');
 else if(kind==='walk')assert.equal(hits,1,'pursuing police must reach actual character');
 else{assert(hits>=2,'multiple police rams expected: '+hits);assert.equal(CityDamage.health(car),0,'car should be disabled after repeated rams');assert(car.damage.dents.length>0);}
 console.log('PASS',kind,wall?'blocked by wall':offset?'sidewalk pursuit':'direct contact',hits,'impacts, health',CityDamage.health(car));
}
scenario('walk');scenario('walk',{offset:4});scenario('car');scenario('walk',{wall:true});scenario('car',{real:true});scenario('walk',{real:true,offset:3});
