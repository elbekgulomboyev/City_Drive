/* Home camera and bidirectional automatic garage shutter, real city collision.
   Run without WebGL. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.window=global;const T=require('../engine-2.js');require('./city-home.js');require('./city-collision.js');
const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'city-map.json'),'utf8')),layout=CityCollision.validate(raw),coll=new CityCollision.CityCollision(layout),home=CityHome.create(T,raw,coll),h=home.layout,g=h.gate;
const car={g:{visible:true,position:new T.Vector3(g.x,0,g.z+7)},m:{W:2.35,L:5.4,H:2.05},h:Math.PI,speed:5};
const step=(n,state)=>{for(let i=0;i<n;i++){home.tick(1/60,state);assert(home.roof.visible);}};
const gateSolid=()=>coll.boxes.filter(b=>b.id==='home-garage-door').length;
assert.equal(gateSolid(),1);assert(coll.blocked(g.x,g.z,.32));
const away={player:{...h.spawn,y:0},walking:true,cars:[car]};step(90,away);assert.equal(home.door.progress,0,'closed when parked in garage');
function approach(from,heading,speed){
 home.door.reset();car.g.position.set(g.x,0,g.z+from*5.2);car.h=heading;car.speed=speed;
 const st={player:car.g.position,vehicle:car,cars:[car]};step(25,st);
 assert(home.door.progress>0&&home.door.progress<1&&home.door.blocked,'door rises smoothly, blocked until safe');
 step(40,st);assert.equal(home.door.progress,1);assert.equal(gateSolid(),0);assert(!coll.blocked(g.x,g.z,1.25));
 car.g.position.z=g.z;car.speed=0;step(160,st);assert.equal(home.door.progress,1,'car stopped under door keeps it open');
 car.g.position.z=g.z-from*6;car.speed=speed;step(150,st);assert.equal(home.door.progress,0,'door closes after car clears');assert.equal(gateSolid(),1);assert(coll.blocked(g.x,g.z,1.25));
}
approach(1,Math.PI,5);approach(-1,0,5);approach(1,0,-5);approach(-1,Math.PI,-5);
car.g.position.z=g.z;home.door.reset();step(90,{player:h.spawn,walking:true,cars:[car]});assert.equal(home.door.progress,1,'parked car across door prevents closing even without driver');
car.g.position.z=g.z+6;step(150,{player:h.spawn,walking:true,cars:[car]});assert.equal(home.door.progress,0);
step(65,{player:{x:g.x,z:g.z+.8,y:0},walking:true,cars:[car]});assert.equal(home.door.progress,1,'person can use garage without getting trapped');
step(150,{player:{x:g.x,z:g.z-5,y:0},walking:true,cars:[car]});assert.equal(home.door.progress,0);
const shutter=home.group.getObjectByName('Avtomatik garaj eshigi');assert(shutter.children.every(o=>o.visible),'all shutter slats visible when closed');
step(70,{player:{x:g.x,z:g.z+.2,y:0},walking:true});assert(shutter.children.every(o=>!o.visible),'all slats retracted into housing when open');
for(const p of [{...h.spawn,y:0},{...h.car,y:0},{x:h.x+h.w-.4,z:h.z,y:1.15}]){
 for(const driving of [false,true])for(const pitch of [.08,.3,.9]){
  const cp=home.cameraProfile(p,driving,10,pitch,1.6);assert(cp.indoor&&cp.dist<=4.25);
  const cameraY=p.y+cp.hg+Math.sin(cp.elev)*cp.dist;assert(cameraY<3.02,'camera stays below permanent roof');
  const q=home.limitCamera(p,new T.Vector3(h.x+200,9,h.z-200));assert(q.y<=2.94&&Math.abs(q.x-h.x)<h.w&&Math.abs(q.z-h.z)<h.d);
 }
}
const outside={x:h.x+40,y:0,z:h.z};assert(!home.cameraProfile(outside,true,8.5,.3,1.1).indoor);
assert(home.roof.visible,'roof stays visible inside and outside');
const paths=[];home.group.updateMatrixWorld(true);home.group.traverse(o=>{if(o.userData.privatePath)paths.push(new T.Box3().setFromObject(o));});
assert.equal(paths.length,2,'only one garage driveway and one pedestrian path');
const road=layout.roads.find(r=>r.id==='r1_2_2_2'),sidewalkEdge=road.a.z+road.width/2+3;
for(const box of paths){
 assert(box.min.z>sidewalkEdge+.02,'private path cannot overlap adjacent sidewalk or main street');
 assert(box.min.z<sidewalkEdge+.10,'private path reaches the inside edge without a large gap');
 assert(Math.abs(box.max.z-g.z)<.001,'path begins exactly at house entrance');
}
const wider={...road,width:road.width+4};
assert(Math.abs(CityHome.pathEnd(h,[wider],g.x,g.width,29)-(sidewalkEdge+2+.045))<.001,'driveway adapts to actual street width');

console.log('PASS real garage collision, opening from both directions and reverse, protected stalled vehicle, pedestrian, smooth slats, always-visible roof and bounded lower camera');
