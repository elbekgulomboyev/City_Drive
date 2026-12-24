const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
global.window=global;global.self=global;
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx}),createElementNS:()=>{const e={};return {width:1024,height:1024,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const THREE=require('../engine-2.js');global.THREE=THREE;require('../engine-3.js');
require('./city-collision.js');require('./city-lighting.js');require('./city-trees.js');require('./city-lamps.js');require('./city-generator.js');require('./city-traffic.js');require('./city-popup-lights.js');require('./city-tint.js');require('./city-garage.js');require('./city-driver.js');require('./city-transmission.js');require('./city-drift.js');require('./city-speedometer.js');
const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'city-map.json'),'utf8'));
function parse(f){const b=fs.readFileSync(path.join(__dirname,f));return new Promise((res,rej)=>new THREE.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',res,rej));}
const core=fs.readFileSync(path.join(__dirname,'../engine-4.js'),'utf8'),adapter=fs.readFileSync(path.join(__dirname,'../engine-5.js'),'utf8');
const extract=(src,a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
(async()=>{
 const newCars=[];
 for(const t of CityGarage.VEHICLES){
  const c=CityGarage.prepare(THREE,t,await parse('../assets/garage/'+t.id+'.glb'));newCars.push(c);
  const box=new THREE.Box3().setFromObject(c.g),size=box.getSize(new THREE.Vector3());
  assert(Math.abs(size.x-t.W)<.002&&Math.abs(size.y-t.H)<.002&&Math.abs(size.z-t.L)<.002,'dimensions '+t.n);
  assert(Math.abs(box.min.y)<.002,'ground '+t.n);assert(c.m.ac>0&&c.m.max>0);
  c.g.traverse(o=>{assert(!o.isLight&&!o.isCamera);if(o.isMesh)assert(o.geometry.attributes.position.array.every(Number.isFinite));});
  assert.equal(c.g.userData.wh.sp.length,t.id==='humvee'?0:4,'wheel count '+t.n);
  assert.equal(c.g.userData.wh.fr.length,t.id==='humvee'?0:2,'steering axle '+t.n);
  for(const w of c.g.userData.wh.sp)w.rotation.x+=1;
  for(const w of c.g.userData.wh.fr)w.rotation.y=.3;
  c.g.updateMatrixWorld(true);
  console.log('PASS GLB',t.n,'wheels',c.g.userData.wh.sp.length,'front',c.g.userData.wh.fr.length);
 }
 const tree=CityTrees.prepare(await parse('tree.glb'),THREE,new THREE.Texture({width:512,height:512})),lamps=CityLamps.prepare(await parse('street-lamps.glb'),THREE);
 const city=CityGenerator.generate(raw,THREE,'auto',tree,lamps);
 const roads=city.layout.roads.flatMap(r=>Array.from({length:Math.ceil(r.len/80)},(_,i)=>{
  const n=Math.ceil(r.len/80),t=i/n,t1=(i+1)/n;return {x:r.a.x+(r.b.x-r.a.x)*t,z:r.a.z+(r.b.z-r.a.z)*t,x1:r.a.x+(r.b.x-r.a.x)*t1,z1:r.a.z+(r.b.z-r.a.z)*t1,dx:r.dx,dz:r.dz,len:r.len/n,w:r.width,k:r.lanes===4?0:1,name:r.name};
 }));
 const cars=[['Ford Mustang Shelby GT500',5.6,2.2],['Lamborghini Aventador',4.9,2.1]].map(([n,L,W])=>({m:{n,L,W},g:new THREE.Group(),h:0,speed:0})).concat(newCars);
 const P=new THREE.Vector3(),ctx=vm.createContext({THREE,CityPhysics,mode:'walk',window:{cityBounds:raw.bounds},bb:[],vy:0,collide:(p,r)=>city.resolve(p,r),cars,roadSegments:roads,procedural:true,photo:false,generated:city,chunks:new Map(),key:()=>'',P,pa:0,yaw:0,pit:0,startingCarName:cars[0].m.n,boxFree:(x,z,r)=>!city.collision.blocked(x,z,r),collideCity:(p,r)=>city.resolve(p,r),gh:city.heightAt,closestRoad:()=>({a:roads[0]}),roadHeading:a=>Math.atan2(a.dx,a.dz),me:{position:new THREE.Vector3()},cam:{position:new THREE.Vector3(),lookAt(){}}});
 vm.runInContext(extract(core,'let worldTrafficPolygons=()=>[];','// ---- input')+'\n'+extract(adapter,' function placeCars(){',' function trafficObstacles(){'),ctx);
 // All nine choices use the actual position function, with selectable car at spawn.
 for(const selected of cars){
  ctx.startingCarName=selected.m.n;vm.runInContext('placeCars()',ctx);
  assert(cars.every(c=>c.g.visible),'all nine cars visible');assert.equal(selected.g.position.x,raw.spawn.x);assert.equal(selected.g.position.z,raw.spawn.z);
  for(let i=0;i<cars.length;i++){
   const a=cars[i];assert(!city.collision.blocked(a.g.position.x,a.g.position.z,a.m.W/2+.3),'parked on an object '+a.m.n);
   for(let j=i+1;j<cars.length;j++)assert(a.g.position.distanceTo(cars[j].g.position)>15,'parking gap');
  }
  // Use the actual game nearCar() to prove the player can enter the selected model.
  const nearest=vm.runInContext(extract(core,'function nearCar(){','function toggleCar(')+'\nnearCar()',ctx);
  assert.equal(nearest.m.n,selected.m.n);
  if(selected.uploaded){
   let speedState=null;const hud=new Map(),driveContext=vm.createContext({
    THREE,CityDriver,CityPhysics,M:false,cars:[selected],P:P.clone(),cur:null,mode:'walk',me:{visible:true},pa:0,yaw:selected.h,night:false,
    K:{KeyW:true},pad:{},joy:{x:0,y:0},npcs:[],lastLook:0,now:2000,clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),
    document:{body:{classList:{add(){},remove(){}}}},$:id=>{if(!hud.has(id))hud.set(id,{style:{},textContent:''});return hud.get(id);},
    limitPosition(){},collide:(p,r)=>city.resolve(p,r),gh:city.heightAt,vy:0,toast(){},window:{cityBounds:raw.bounds,CityTransmission,CityDrift,CitySpeedometer:{update(speed,health){speedState=CitySpeedometer.gaugeState(speed,health);}}},bb:[],staticBlocked:poly=>city.collision.blockedPolygon(poly)
   });
   const near=extract(core,'function nearCar(){',"$('go').onclick=()=>");
   const move=extract(core,'let worldTrafficPolygons=()=>[];','// ---- input');
   const drive=extract(core,'else{const c=cur;CityDriver.attach(THREE,c);let gas=','\nfor(const c of cars)if(c.g.visible&&c!==cur');
   vm.runInContext(near+'\n'+move+'\nworldCarBlocked=poly=>staticBlocked(poly);\nfunction drive(dt){let tp,d,hg,now=2000;if(false){}'+drive+'}\ntoggleCar();',driveContext);
   assert.equal(driveContext.mode,'car');assert.equal(driveContext.cur,selected);
   const start=selected.g.position.clone();
   for(let n=0;n<16;n++)vm.runInContext('drive(.05)',driveContext);
   assert(selected.speed>1&&selected.g.position.distanceTo(start)>1,'actual input acceleration '+selected.m.n);
   assert.equal(speedState.kmh,Math.round(Math.abs(selected.speed)*3.6));
   vm.runInContext('toggleCar()',driveContext);assert.equal(driveContext.mode,'walk');assert(driveContext.me.visible);
   selected.speed=0;
  }
 }
 console.log('PASS 9 driveable cars, all selectable and valid spawn points');
 // Actual placement with first-run ownership: eight locked cars are hidden,
 // and even a stale starting-car selection cannot bypass the licence.
 const owned=new Set(['Nissan 180MX 1994']);
 ctx.window.CityEconomy={owns:n=>owned.has(n)};
 ctx.startingCarName='Ford Mustang Shelby GT500';vm.runInContext('placeCars()',ctx);
 assert.deepEqual(cars.filter(c=>c.g.visible).map(c=>c.m.n),['Nissan 180MX 1994']);
 assert.equal(vm.runInContext('nearCar()',ctx).m.n,'Nissan 180MX 1994');
 owned.add('Toyota AE86');ctx.startingCarName='Toyota AE86';vm.runInContext('placeCars()',ctx);
 assert.equal(cars.filter(c=>c.g.visible).length,2);assert.equal(vm.runInContext('nearCar()',ctx).m.n,'Toyota AE86');
 delete ctx.window.CityEconomy;
 console.log('PASS locked personal cars never spawn; only starter and purchased cars are driveable');

 // 9 parked player vehicles must not permanently block the 68 AI traffic cars.
 ctx.startingCarName=cars[0].m.n;vm.runInContext('placeCars()',ctx);
 const obstacles=cars.map(c=>({x:c.g.position.x,z:c.g.position.z,L:c.m.L,W:c.m.W,yaw:c.h}));
 const sim=CityTraffic.createSimulation(city.layout,{free:(x,z,r)=>!city.collision.blocked(x,z,r),obstacles,seed:370});
 for(let i=0;i<12000;i++)sim.update(.05,obstacles);
 assert.equal(sim.agents.length,68);assert.equal(sim.stats().moved,68);const min=Math.min(...sim.agents.map(a=>a.distance));assert(min>1800,'traffic after adding parked cars: '+min);
 console.log('PASS 77 vehicles; all AI travelling after 10 minutes, minimum distance',Math.round(min),'m');
})().catch(e=>{console.error(e);process.exitCode=1});
