/* Exercise live entry/exit state machine against original tinted vehicles without GPU.
   Check smooth approach, a consistent door, no raised standing avatar, and safe exit. */
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),vm=require('node:vm');
global.window=global;global.self=global;
global.document={createElementNS:()=>{const e={};return {width:1024,height:1024,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const THREE=require('../engine-2.js');global.THREE=THREE;require('../engine-3.js');require('./city-collision.js');require('./city-driver.js');require('./city-popup-lights.js');require('./city-tint.js');require('./city-garage.js');require('./city-animations.js');require('./city-mustang-seals.js');
const core=fs.readFileSync(path.join(__dirname,'../engine-4.js'),'utf8'),adapter=fs.readFileSync(path.join(__dirname,'../engine-5.js'),'utf8');
const old=core.slice(core.indexOf('function toggleCar(preferred='),core.indexOf("$('go').onclick=()=>",core.indexOf('function toggleCar(preferred=')));
const code=adapter.slice(adapter.indexOf(' function boardPosition(c,side){'),adapter.indexOf(' function boardTraffic(a){'));
const parse=b=>new Promise((res,rej)=>new THREE.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',res,rej));
(async()=>{
 const cars=[];
 for(const model of CityGarage.VEHICLES)cars.push(CityGarage.prepare(THREE,model,await parse(fs.readFileSync(path.join(__dirname,'../assets/garage',model.id+'.glb')))));
 for(const [id,n,offset,scale] of [['mustang','Ford Mustang Shelby GT500',[0,.49,-2.285],.78],['lambo','Lamborghini Aventador',[19.5,0,38],.01]]){
  const raw=Buffer.from(core.slice(core.indexOf(id==='mustang'?'var MUS':'function mkLambo')).match(/atob\("([^"]+)"\)/)[1],'base64'),inner=(await parse(raw)).scene;
  inner.traverse(o=>{if(!o.isMesh)return;if(id==='lambo'&&/Glass/.test(o.name))o.material=CityTint.lamboGlass(THREE,o);else if(id==='mustang')o.material=CityTint.mustangCabin(o.name,o.material.name)?CityTint.cabinMaterial(THREE):new THREE.MeshLambertMaterial({color:0x23262e,side:THREE.DoubleSide});});
  if(id==='mustang')CityMustangSeals.install(THREE,inner);
  const g=new THREE.Group(),wrapper=new THREE.Group();g.userData.tintedCabin=true;inner.position.set(...offset);wrapper.scale.setScalar(scale);wrapper.add(inner);g.add(wrapper);cars.push({g,m:{id,n,W:2.1,L:5},h:0,speed:0});
 }
 for(const car of cars){
  const model=car.m;car.g.position.set(15,0,26);car.h=.63;car.g.rotation.y=car.h;car.g.updateMatrixWorld(true);
  for(const side of [-1,1]){
   const door=car.g.localToWorld(CityAnimations.doorLocation(THREE,car,side)),start=car.g.localToWorld(new THREE.Vector3(side*(model.W/2+3.5),0,0));
   const me=new THREE.Group(),P=start.clone(),cam=new THREE.PerspectiveCamera(60,1,.1,100);me.position.copy(P);me.visible=true;cam.position.copy(P).add(new THREE.Vector3(0,1.6+Math.sin(.42)*5.8,-Math.cos(.42)*5.8));
   const originalMaterial=new THREE.MeshLambertMaterial({color:0x654321});const avatarMesh=new THREE.Mesh(new THREE.BoxGeometry(.2,1.6,.2),originalMaterial);me.add(avatarMesh);const notices=[],env=vm.createContext({window:{CityAnimations,cityResetTouch(){}},THREE,CityPhysics,CityDriver,car,me,P,cam,MAPM:2,mode:'walk',cur:null,pa:0,yaw:0,pit:.42,K:{KeyW:1},cameraMode:'walk',lastLook:0,performance,
    boarding:null,taxiMotion:null,vy:0,gh:()=>0,walkVehicleRadius:()=>.32,
    walkingBlocked:q=>CityPhysics.walkerContact(q,env.pa,.32,CityPhysics.carPolygon(car,THREE)),
    collideCity:()=>false,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),toast:t=>notices.push(t),
    document:{body:{classList:{add(){},remove(){}}}},$:()=>({style:{}})});
   vm.runInContext(old+'\nconst oldToggle=toggleCar;\n'+code,env);
   const run=src=>vm.runInContext(src,env);
   assert(run('beginBoarding(car,true)'),'entry path '+model.id+' '+side);
   assert(env.boarding.approach>.8,'real walking time');
   let last=me.position.clone(),lastVisible=true,lastCamera=cam.position.clone(),frames=0;
   while(env.boarding&&frames++<300){run('boardingTick(1/60)');if(me.visible&&lastVisible){assert(me.position.distanceTo(last)<.13,'no visible teleport '+model.id);assert(me.position.y<=.001,'avatar not raised onto roof');}assert(cam.position.distanceTo(lastCamera)<2,'camera moves gradually');last.copy(me.position);lastCamera.copy(cam.position);lastVisible=me.visible;}
   assert(!env.boarding&&env.mode==='car'&&!me.visible&&env.cur===car,'entered '+model.id);assert.equal(avatarMesh.material,originalMaterial);assert.equal(originalMaterial.opacity,1);assert(!car.g.getObjectByName('Animated side door'),'simple entry never splits car mesh');assert.equal(car.cityEntrySide,side);
   assert(run('beginBoarding(car,false)'),'exit path '+model.id);assert.equal(env.boarding.side,side,'same door used');
   const intended=env.boarding.door.clone();last.copy(me.position);lastVisible=false;frames=0;
   while(env.boarding&&frames++<300){run('boardingTick(1/60)');if(me.visible&&lastVisible){assert(me.position.distanceTo(last)<.13,'no exit teleport '+model.id);assert(me.position.y<=.001,'no exit from car roof');}last.copy(me.position);lastVisible=me.visible;}
   assert(!env.boarding&&env.mode==='walk'&&me.visible&&env.cur===null,'exited '+model.id);
   assert.equal(avatarMesh.material,originalMaterial);assert.equal(originalMaterial.opacity,1);assert(P.distanceTo(intended)<.001&&me.position.distanceTo(P)<.001&&!env.walkingBlocked(P),'safe door exit');
  }
  console.log('PASS smooth approach and exit left/right for',model.n);
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
