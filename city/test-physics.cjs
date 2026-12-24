/* Regression tests: the four reported bugs, using original GLB geometry and
   the actual gameplay movement functions rather than simplified substitutes. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
global.window=global;global.self=global;
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx}),createElementNS:()=>{const e={};return{width:1024,height:1024,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const T=require('../engine-2.js');global.THREE=T;require('../engine-3.js');require('./city-collision.js');require('./city-lighting.js');require('./city-trees.js');require('./city-lamps.js');require('./city-generator.js');require('./city-traffic.js');require('./city-popup-lights.js');require('./city-tint.js');require('./city-garage.js');require('./city-driver.js');require('./city-combat.js');require('./city-damage.js');
const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'city-map.json'),'utf8')),F=CityPhysics;
const parse=f=>{const b=fs.readFileSync(path.join(__dirname,f));return new Promise((res,rej)=>new T.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',res,rej))};
const core=fs.readFileSync(path.join(__dirname,'../engine-4.js'),'utf8'),moveSource=core.slice(core.indexOf('let worldTrafficPolygons=()=>[];'),core.indexOf('// ---- input',core.indexOf('let worldTrafficPolygons=()=>[];')));
const updateSource=core.slice(core.indexOf('let jumpHeld=false;function update(dt)'),core.indexOf('function world(dt)'));
const toggleSource=core.slice(core.indexOf('function nearCar(){'),core.indexOf("$('go').onclick=()=>",core.indexOf('function toggleCar(')));
function env(cars,staticMap=null){
 const e=vm.createContext({THREE:T,CityPhysics,CityDriver,cars,mode:'walk',cur:null,P:new T.Vector3(),pa:0,vy:0,ph:0,yaw:0,pit:.42,M:true,MAPM:2,K:{},pad:{},joy:{x:0,y:1},npcs:[],performance:{now:()=>0},anim(){},me:{visible:true,position:new T.Vector3(),rotation:{y:0}},window:{cityBounds:[-1000,-1000,1000,1000]},bb:[],gh:()=>0,limitPosition(){},collide:(p,r)=>staticMap?staticMap.resolve(p,r):false,staticBlocked:poly=>staticMap?staticMap.blockedPolygon(poly):false,ai:[],pedestrianGroups:[],toast(){},document:{body:{classList:{add(){},remove(){}}}},$:()=>({style:{}})});
 vm.runInContext(moveSource+'\n'+toggleSource+'\n'+updateSource+'\nworldCarBlocked=staticBlocked;worldTrafficPolygons=()=>ai.slice();worldPedestrians=()=>pedestrianGroups;',e);return e;
}
const run=(e,s)=>vm.runInContext(s,e),box=(x,z,w,l,id='test')=>F.transform(F.rectangle(w,l),x,z);
function boundsNear(a,b,eps=.035){assert(Math.abs(a-b)<eps,`contact gap ${a-b}m`)}
(async()=>{
 const cars=[];for(const model of CityGarage.VEHICLES)cars.push(CityGarage.prepare(T,model,await parse('../assets/garage/'+model.id+'.glb')));
 for(const [key,n,offset,scale,L,W] of [['var MUS','Ford Mustang Shelby GT500',[0,.49,-2.285],.78,5.6,2.2],['function mkLambo','Lamborghini Aventador',[19.5,0,38],.01,4.9,2.1]]){
  const b=Buffer.from(core.slice(core.indexOf(key)).match(/atob\("([^"]+)"\)/)[1],'base64');
  const model=await new Promise((res,rej)=>new T.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',res,rej));
  const g=new T.Group(),inner=new T.Group();model.scene.position.set(...offset);inner.scale.setScalar(scale);inner.add(model.scene);g.add(inner);cars.push({g,m:{n,L,W},h:0,speed:0});
 }
 for(const car of cars){
  // Actual solid walking collision from front, back and both sides.
  car.g.position.set(0,0,0);car.h=0;car.g.rotation.set(0,0,0);const p=F.carPolygon(car,T),b=F.aabb(p),e=env([car]);
  for(const [x,z,dx,dz,axis,limit] of [[b.x1+3,0,-8,0,'x',b.x1],[b.x0-3,0,8,0,'x',b.x0],[0,b.z1+3,0,-8,'z',b.z1],[0,b.z0-3,0,8,'z',b.z0]]){
   e.P.set(x,0,z);e.dx=dx;e.dz=dz;run(e,'CityPhysics.walk(P,dx,dz,walkingBlocked)');
   assert(!F.walkerContact(e.P,e.pa,.32,p),'walking penetration '+car.m.n);assert(Math.sign(e.P[axis]-limit)===Math.sign((axis==='x'?x:z)-limit),'ped crossed the car '+car.m.n);
   assert(Math.abs(e.P[axis]-limit)<.32,'pedestrian stopped too far away');assert(F.walkerContact({x:e.P.x+Math.sign(dx)*.003,z:e.P.z+Math.sign(dz)*.003},e.pa,.32,p),'pedestrian did not walk up to body');
  }
  e.P.set(0,0,b.z0-1);run(e,'toggleCar()');assert.equal(e.mode,'car');run(e,'toggleCar()');assert.equal(e.mode,'walk');assert(!F.walkerContact(e.P,e.pa,.32,p),'exit inside car');
  // Recover if the player is already inside the car, even with no movement.
  car.g.position.set(147,0,-63);car.h=1.13;car.g.rotation.set(0,car.h,0);
  const translated=F.carPolygon(car,T);e.P.copy(car.g.position);run(e,'settleWalker()');
  assert(!F.walkerContact(e.P,e.pa,.32,translated),'failed to recover from inside '+car.m.n);
  assert(Math.hypot(e.P.x-147,e.P.z+63)<4,'recovery moved too far');
  // Repeated small mobile joystick steps against a rotated real car.
  const [approach]=F.transform([[0,F.aabb(F.carShape(car,T)).z0-3]],147,-63,car.h);
  e.P.set(approach[0],0,approach[1]);e.yaw=car.h;
  for(let i=0;i<30;i++)run(e,'update(.05)');
  assert(!F.walkerContact(e.P,e.pa,.32,translated),'touch joystick penetrated '+car.m.n);assert(e.me.position.distanceTo(e.P)<.0001,'visible walking model follows collision position');
  assert(Math.hypot(e.P.x-147,e.P.z+63)>1.7,'touch walked through '+car.m.n);
 }
 console.log('PASS all 9 models: walking, mobile joystick, rotated world coordinates, inside-car recovery, and enter/exit');
 // Use a genuine lamp model base, not a padded invisible box.
 const lamps=CityLamps.prepare(await parse('street-lamps.glb'),T),layout=CityCollision.validate(raw),city=CityGenerator.generate(raw,T,'auto',CityTrees.prepare(await parse('tree.glb'),T,new T.Texture({width:512,height:512})),lamps);
 const street=lamps.types[2].footprint;assert(street.length>=3);
 const realLamp=F.transform(street.map(([x,z])=>[x*1.35,z*1.35]),0,0),lampB=F.aabb(realLamp);
 console.log('actual street lamp base metres',lampB.x1-lampB.x0,lampB.z1-lampB.z0);
 const staticMap={blockedPolygon:poly=>F.overlapping(poly,realLamp),resolve:()=>false},nissan=cars[1],carB=F.aabb(F.carShape(nissan,T));
 nissan.g.position.set(0,0,-8);nissan.g.rotation.set(0,0,0);nissan.h=0;nissan.speed=60;
 const e=env([nissan],staticMap);e.mode='car';e.cur=nissan;
 for(let i=0;i<4&&nissan.speed>0;i++)run(e,'moveCar(cur,.05)');
 assert.equal(nissan.speed,0);const contact=F.carPolygon(nissan,T);assert(!F.overlapping(contact,realLamp));const front=F.aabb(contact).z1;
 // Lamp at the centre hits the actual front bumper, not at the old multi-metre radius.
 boundsNear(front,lampB.z0,.07);
 // Car can pass close to the pole when body is clear.
 nissan.g.position.set(lampB.x1-carB.x0+.10,0,-5);nissan.g.rotation.set(0,0,0);nissan.h=0;nissan.speed=40;
 for(let i=0;i<6;i++)run(e,'moveCar(cur,.05)');assert(nissan.speed>0&&nissan.g.position.z>5,'phantom pole collision');
 console.log('PASS precise lamp contact at 216 km/h and close pass without phantom collision');
 // Drive nose-to-nose and side-by-side with parked GLBs; exact dimensions,
 // no previous fixed 3.6m centre-distance collision.
 const target=cars[2];target.g.position.set(0,0,0);target.h=Math.PI/2;target.g.rotation.set(0,target.h,0);
 const tB=F.aabb(F.carPolygon(target,T));nissan.g.position.set(0,0,-9);nissan.g.rotation.set(0,0,0);nissan.h=0;nissan.speed=52;const e2=env([nissan,target]);e2.mode='car';e2.cur=nissan;
 for(let i=0;i<4&&nissan.speed>0;i++)run(e2,'moveCar(cur,.05)');
 assert.equal(nissan.speed,0);assert(!F.overlapping(F.carPolygon(nissan,T),F.carPolygon(target,T)));
 boundsNear(F.aabb(F.carPolygon(nissan,T)).z1,tB.z0,.15);
 nissan.g.position.set(tB.x1-carB.x0+.10,0,-5);nissan.g.rotation.set(0,0,0);nissan.h=0;nissan.speed=35;
 for(let i=0;i<7;i++)run(e2,'moveCar(cur,.05)');assert(nissan.speed>0&&nissan.g.position.z>6,'phantom parked car collision');
 console.log('PASS car/car contact and nearby non-contact pass');
 const aiType=CityTraffic.FLEET.find(t=>t.id==='bus'),bus=CityTraffic.prepare(T,aiType,await parse('../assets/traffic/bus.glb')),pose=CityTraffic.renderPose({prev:{x:0,z:0,yaw:0},p:{x:0,z:1,yaw:0}},.5);
 const busPoly=F.transform(bus.footprint,pose.x,pose.z,pose.yaw);e2.ai=[busPoly];target.g.visible=false;nissan.g.position.set(0,0,-11);nissan.h=0;nissan.g.rotation.set(0,0,0);nissan.speed=50;
 for(let i=0;i<5&&nissan.speed>0;i++)run(e2,'moveCar(cur,.05)');assert.equal(nissan.speed,0);assert(!F.overlapping(F.carPolygon(nissan,T),busPoly));boundsNear(F.aabb(F.carPolygon(nissan,T)).z1,F.aabb(busPoly).z0,.15);
 console.log('PASS moving AI bus footprint at interpolated visible position');
 e2.mode='walk';e2.cur=null;nissan.g.visible=false;e2.P.set(pose.x,0,pose.z);run(e2,'settleWalker()');assert(!F.walkerContact(e2.P,e2.pa,.32,busPoly),'moving bus overlap recovery');console.log('PASS stationary player pushed clear of moving AI vehicle');
 // All nine real cars stop at an actual visible NPC centre/radius. Forward,
 // reverse and close pass prove that the person is solid without a broad gap.
 const pedestrian=new T.Group();pedestrian.position.set(0,0,0);
 for(const c of cars){
  c.g.visible=true;c.h=0;c.g.rotation.set(0,0,0);c.g.position.set(0,0,-9);c.speed=60;
  const test=env([c]);test.mode='car';test.cur=c;test.pedestrianGroups=[pedestrian];
  for(let i=0;i<6&&c.speed>0;i++)run(test,'moveCar(cur,.05)');
  assert.equal(c.speed,0,'NPC forward collision '+c.m.n);
  let poly=F.carPolygon(c,T),b=F.aabb(poly);
  assert(!F.circleContact(pedestrian.position,.52,poly),'car overlapped NPC '+c.m.n);
  assert(F.circleContact({x:0,z:-.04},.52,poly),'stopped too far from NPC '+c.m.n);
  c.g.position.set(0,0,9);c.speed=-10;
  for(let i=0;i<40&&c.speed<0;i++)run(test,'moveCar(cur,.05)');
  assert.equal(c.speed,0,'NPC reverse collision '+c.m.n);assert(!F.circleContact(pedestrian.position,.52,F.carPolygon(c,T)));
  const shape=F.aabb(F.carShape(c,T));c.g.position.set(.52-shape.x0+.1,0,-8);c.speed=50;
  for(let i=0;i<8;i++)run(test,'moveCar(cur,.05)');
  assert(c.speed>0&&c.g.position.z>8,'NPC near miss should pass '+c.m.n);
  // A hidden/recycled NPC must not introduce a phantom obstacle.
  pedestrian.visible=false;c.g.position.set(0,0,-8);c.speed=50;
  for(let i=0;i<8;i++)run(test,'moveCar(cur,.05)');
  assert(c.speed>0&&c.g.position.z>8,'hidden NPC blocked '+c.m.n);pedestrian.visible=true;
 }
 console.log('PASS all 9 vehicles: high-speed and reverse NPC collision, close near-miss and hidden NPC');
 // The new arcade reaction runs only at the first confirmed NPC contact.
 // It must not trigger past solid scenery, during near misses, or while
 // merely walking around a stationary vehicle.
 const impacted=new T.Group();impacted.userData.citizen='man';impacted.userData.citizenRadius=.30;
 for(const car of cars){
  CityCombat.reset(impacted);impacted.visible=true;impacted.position.set(0,0,0);
  car.g.visible=true;car.h=0;car.g.rotation.set(0,0,0);car.g.position.set(0,0,-7);car.speed=24;
  const reports=[];const game=env([car]);game.window.CityCombat=CityCombat;game.window.cityPoliceReport=kind=>reports.push(kind);game.mode='car';game.cur=car;game.pedestrianGroups=[impacted];
  for(let i=0;i<12&&!impacted.userData.combatDown;i++)run(game,'moveCar(cur,.05)');
  assert(impacted.userData.combatDown,'actual contact did not trigger NPC fall: '+car.m.n);assert.deepEqual(reports,['impact']);
  assert(car.speed>0&&car.speed<24,'virtual impact must slow car but allow continuing');
  assert(!F.circleContact(impacted.position,.30,F.carPolygon(car,T)),'impact began after overlapping the NPC');
  for(let i=0;i<12;i++)CityCombat.advanceDown(impacted,.05);assert(Math.abs(impacted.rotation.x+Math.PI/2)<.01);
  for(let i=0;i<30;i++)run(game,'moveCar(cur,.05)');
  assert(car.g.position.z>5,'fallen NPC remained a phantom barrier');
  CityCombat.reset(impacted);impacted.position.set(0,0,0);car.g.position.set(0,0,-7);car.g.rotation.set(0,0,0);car.h=0;car.speed=24;
  game.ai=[F.transform(F.rectangle(4,1),0,-2)];
  for(let i=0;i<15&&car.speed>0;i++)run(game,'moveCar(cur,.05)');
  assert(!impacted.userData.combatDown&&car.speed===0,'car/solid obstacle did not block impact behind it');
  game.ai=[];CityCombat.reset(impacted);impacted.position.set(0,0,0);
  const cb=F.aabb(F.carShape(car,T));car.g.position.set(.30-cb.x0+.1,0,-7);car.g.rotation.set(0,0,0);car.h=0;car.speed=24;
  for(let i=0;i<15;i++)run(game,'moveCar(cur,.05)');
  assert(!impacted.userData.combatDown&&car.speed>0,'near pass falsely knocked down NPC');assert.deepEqual(reports,['impact'],'no false police reports');
 }
 console.log('PASS all 9 driveable cars trigger NPC fall at contact, retain solid-world blocking and permit near misses');
 // Player must stop at the body of each visible NPC, recover if overlapping,
 // and move freely once that person has left.
 const npcContact=env([]);npcContact.pedestrianGroups=[pedestrian];pedestrian.position.set(0,0,0);pedestrian.userData.citizenRadius=.33;
 npcContact.P.set(0,0,-3);run(npcContact,'CityPhysics.walk(P,0,6,walkingBlocked)');
 assert(npcContact.P.z<-.45&&npcContact.P.z>-.8,'player tunneled through NPC or stopped too far');
 assert(!run(npcContact,'walkingBlocked(P)'),'player overlaps NPC at npcContact');
 npcContact.P.set(0,0,0);run(npcContact,'settleWalker()');assert(!run(npcContact,'walkingBlocked(P)'),'player overlap recovery failed');
 pedestrian.visible=false;npcContact.P.set(0,0,-3);run(npcContact,'CityPhysics.walk(P,0,6,walkingBlocked)');assert(npcContact.P.z>2.9,'invisible NPC blocked walking');pedestrian.visible=true;
 console.log('PASS player vs visible NPC swept npcContact, overlap recovery and hidden NPC');

 // Exercise the actual Riverside walking step: an NPC approaching the car
 // remains outside the geometry and resumes walking once the car moves away.
 const adapter=fs.readFileSync(path.join(__dirname,'../engine-5.js'),'utf8');
 const pedStep=adapter.slice(adapter.indexOf(' function advancePedestrian('),adapter.indexOf(' window.realCityTick='));
 const car=cars[2];car.g.position.set(0,0,0);car.g.rotation.set(0,0,0);car.h=0;
 const ped=env([car]);ped.mode='car';ped.clamp=(v,a,b)=>Math.max(a,Math.min(b,v));ped.a={g:pedestrian,a:{x:0,z:-6,dx:0,dz:1,len:12,w:2,walk:true},t:0,side:1,speed:2,phase:0};
 pedestrian.position.set(0,0,-6);ped.t=0;ped.walkOff=()=>0;ped.roadHeading=()=>0;ped.boxFree=()=>true;ped.collideCity=()=>false;ped.recycle=()=>{throw Error('unexpected recycle')};
 vm.runInContext(pedStep,ped);
 for(let i=0;i<70;i++)run(ped,'advancePedestrian(a,.05)');
 assert(!F.circleContact(pedestrian.position,.52,F.carPolygon(car,T)),'NPC walked into parked car');
 assert(pedestrian.position.z<-2,'NPC crossed car');
 car.g.position.x=12;
 for(let i=0;i<70;i++)run(ped,'advancePedestrian(a,.05)');
 assert(pedestrian.position.z>2,'NPC failed to resume after car moved away');
 console.log('PASS Riverside NPC waits at real car body then resumes');
 // Reverse direction: NPC must also stop when the player is in its path.
 const meet=env([]);meet.clamp=ped.clamp;meet.a={g:pedestrian,a:{x:0,z:-3,dx:0,dz:1,len:8,w:0,walk:true},t:0,side:1,speed:2,phase:0};
 pedestrian.position.set(0,0,-3);meet.P.set(0,0,0);meet.t=0;meet.walkOff=()=>0;meet.roadHeading=()=>0;meet.boxFree=()=>true;meet.collideCity=()=>false;
 vm.runInContext(pedStep,meet);
 for(let i=0;i<35;i++)run(meet,'advancePedestrian(a,.05)');
 assert(pedestrian.position.z<-.4&&pedestrian.position.z>-.9,'NPC walked into player or stopped too far');
 meet.P.x=10;for(let i=0;i<45;i++)run(meet,'advancePedestrian(a,.05)');assert(pedestrian.position.z>2,'NPC did not resume');
 console.log('PASS NPC vs player contact and movement resumes');


 // All bridge rail batches end where the asphalt bridge itself starts/ends.
 const rails=city.group.getObjectByName('shared|bridge-rail'),deck=city.group.getObjectByName('shared|bridge-deck'),mt=new T.Matrix4(),v=new T.Vector3();
 assert(rails&&deck);const sorted=(m,r)=>{let lo=Infinity,hi=-Infinity;for(let i=0;i<m.count;i++){m.getMatrixAt(i,mt);v.setFromMatrixPosition(mt);const along=(v.x-r.a.x)*r.dx+(v.z-r.a.z)*r.dz,side=-(v.x-r.a.x)*r.dz+(v.z-r.a.z)*r.dx;if(Math.abs(side)>r.width/2+3||along<-5||along>r.len+5)continue;for(const s of [-.5,.5]){v.set(0,0,s).applyMatrix4(mt);const a=(v.x-r.a.x)*r.dx+(v.z-r.a.z)*r.dz;lo=Math.min(lo,a);hi=Math.max(hi,a);}}return [lo,hi]};
 for(const r of city.layout.bridges){const rail=sorted(rails,r),road=sorted(deck,r);boundsNear(rail[0],r.bridge.start);boundsNear(rail[1],r.bridge.end);boundsNear(road[0],rail[0]);boundsNear(road[1],rail[1]);assert(r.bridge.start>0&&r.bridge.end<r.len);
  const off=r.width/2+2.05,mid=(r.bridge.start+r.bridge.end)/2;
  assert(city.collision.blocked(r.a.x+r.dx*mid-r.dz*off,r.a.z+r.dz*mid+r.dx*off,.04),'real rail collider');
  assert(!city.collision.boxes.some(b=>b.id==='bridge-rail'&&F.circleContact({x:r.a.x-r.dz*off,z:r.a.z+r.dx*off},.2,b.poly)),'invisible rail extends into crossing');
 }
 console.log('PASS all 3 bridge rails and deck endpoints match, junctions clear');
 const water=city.group.getObjectByName('terrain-water'),land=city.group.getObjectByName('terrain-grass'),bank=city.group.getObjectByName('terrain-concrete');
 assert(water&&land&&bank);water.geometry.computeBoundingBox();assert(Math.abs(water.geometry.boundingBox.max.y-city.waterY)<.001);assert(city.waterY<-3);
 // Vertical ray from the ground above river lands on actual water, not a grass plane.
 city.group.updateMatrixWorld(true);const z=-30,x=city.collision.riverCenter(z),ray=new T.Raycaster(new T.Vector3(x,10,z),new T.Vector3(0,-1,0));
 const hits=ray.intersectObjects([land,water,bank]);assert.equal(hits[0].object,water);assert(Math.abs(hits[0].point.y-city.waterY)<.001);
 const shore=city.collision.riverEdges(z)[1];assert(city.heightAt(shore+.5,z)<-2.5);assert(city.heightAt(shore+5,z)>.02&&city.heightAt(shore+5,z)<.03);assert(city.collision.blocked(x,z,.32));
 console.log('PASS real lowered river water, open terrain channel, continuous bank heights, water exclusion');
 // Real collision sweep + original models: test all nine, including the two
 // embedded models. Keep mesh checks independent of the GPU.
 for(let i=0;i<cars.length;i++){
  const a=cars[i],b=cars[(i+1)%cars.length];a.g.visible=b.g.visible=true;
  const meshBytes=new Map();a.g.traverse(o=>{if(o.isMesh&&o.geometry.attributes?.position)meshBytes.set(o,o.geometry);});
  a.g.position.set(0,0,-12);a.h=0;a.g.rotation.set(0,0,0);a.speed=24;
  b.g.position.set(0,0,0);b.h=0;b.g.rotation.set(0,0,0);b.speed=0;
  const e=env([a,b]);e.window.CityDamage=CityDamage;e.mode='car';e.cur=a;
  const healthA=CityDamage.health(a),healthB=CityDamage.health(b);
  for(let f=0;f<20&&a.speed>0;f++)run(e,'moveCar(cur,.05)');
  assert.equal(a.speed,0);assert(CityDamage.health(a)<healthA&&CityDamage.health(b)<healthB,'both damaged '+a.m.n);
  assert([...meshBytes].some(([o,geo])=>o.geometry!==geo)||a.g.userData.damageRevision>1,'damage geometry '+a.m.n);
  assert(a.damage.dents.some(d=>d.nz>.5),'front damage direction');
  a.g.traverse(o=>{if(o.isMesh&&o.geometry.attributes?.position)assert(o.geometry.attributes.position.array.every(Number.isFinite),'finite dent geometry');});
  const rev=a.damage.revision;run(e,'moveCar(cur,.05)');assert.equal(a.damage.revision,rev,'no repeated damage at rest');
  assert(!F.overlapping(F.carPolygon(a,T),F.carPolygon(b,T)),'keeps solid collision');
  console.log('PASS two-car damage',a.m.n,CityDamage.health(a)+'%, '+b.m.n,CityDamage.health(b)+'%');
 }
 // Damage strength scales naturally with normal closing velocity; tangent
 // contact, matching traffic velocity and a tiny parking bump do not damage.
 const mk=speed=>({speed,m:{W:2,L:4,H:1.5}}),aa={x:0,z:0,yaw:0},bb2={x:0,z:3.99,yaw:0},aaPoly=F.transform(F.rectangle(2,4),0,0),bbPoly=F.transform(F.rectangle(2,4),0,3.99);
 const slow=mk(5),fast=mk(24),other=mk(0);
 assert(CityDamage.strike(slow,mk(0),aa,bb2,aaPoly,bbPoly,1));
 assert(CityDamage.strike(fast,other,aa,bb2,aaPoly,bbPoly,1));assert(CityDamage.health(fast)<CityDamage.health(slow));
 assert(!CityDamage.strike(mk(1),mk(0),aa,bb2,aaPoly,bbPoly,1));assert(!CityDamage.strike(mk(10),mk(10),aa,bb2,aaPoly,bbPoly,1));
 assert(!CityDamage.strike(fast,other,aa,bb2,aaPoly,bbPoly,1.1),'pair cooldown');
 console.log('PASS scaled damage, low-speed threshold, matching speed and repeated impact cooldown');
 const sideCar=mk(18),sideTarget=mk(0),sidePose={x:-2.99,z:0,yaw:Math.PI/2},targetPose={x:0,z:0,yaw:0};
 const sideHit=CityDamage.strike(sideCar,sideTarget,sidePose,targetPose,F.transform(F.rectangle(2,4),sidePose.x,sidePose.z,sidePose.yaw),F.rectangle(2,4),2);
 assert(sideHit&&sideTarget.damage.dents[0].nx<-.9,'side damage on struck flank');
 assert(sideCar.damage.dents[0].nz>.9,'front of approaching car');
 assert(other.damage.dents[0].nz<-.9,'rear hit on other car');
 assert(CityDamage.performanceFactor(fast)<CityDamage.performanceFactor(slow));
 console.log('PASS direction-dependent front, side, rear damage and reduced vehicle performance');
 // Run the same mobile control/update branch used in gameplay, without
 // adding a drift button. Verify actual path, slip and skid mesh updates.
 require('./city-transmission.js');require('./city-drift.js');
 for(const [speed,brake] of [[20,true],[28,false]]){
  const c=cars[1];c.g.position.set(0,0,0);c.g.rotation.set(0,0,0);c.h=0;c.speed=speed;c.st=0;CityDrift.reset(c);CityTransmission.reset(c);
  const e=env([c]);e.mode='car';e.cur=c;e.joy={x:0,y:0};e.pad={r:1,brake:brake?1:0,gas:brake?0:1};e.lastLook=0;e.clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  e.window.CityTransmission=CityTransmission;e.window.CityDrift=CityDrift;e.window.citySkidMarks=CityDrift.createMarks(T);
  let peakSlip=0;
  for(let f=0;f<24;f++){run(e,'update(.025)');peakSlip=Math.max(peakSlip,Math.abs(c.slip||0));}
  assert(peakSlip>.18&&c.speed>0,'mobile steering should produce real drift without reversing');
  assert(e.window.citySkidMarks.stats().segments>0,'real driver should lay rear tyre marks');
  assert(Math.abs(c.g.position.x)>.3&&c.g.position.z>2,'drift changes world trajectory');
 }
 console.log('PASS real mobile car controls: brake-turn and fast-turn slide with persistent tyre marks');



})().catch(e=>{console.error(e);process.exitCode=1});
