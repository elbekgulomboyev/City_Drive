const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),vm=require('node:vm');
global.window=global;global.self=global;require('./city-transmission.js');
global.document={createElementNS:()=>{const e={};return {width:1024,height:1024,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const THREE=require('../engine-2.js');global.THREE=THREE;require('../engine-3.js');require('./city-collision.js');require('./city-driver.js');require('./city-popup-lights.js');require('./city-tint.js');require('./city-mustang-seals.js');require('./city-garage.js');require('./city-animations.js');require('./city-effects.js');
const core=fs.readFileSync(path.join(__dirname,'../engine-4.js'),'utf8');
const embedded=key=>Buffer.from(core.slice(core.indexOf(key)).match(/atob\("([^"]+)"\)/)[1],'base64');
const parse=b=>new Promise((res,rej)=>new THREE.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',res,rej));
(async()=>{
 const model=(await parse(embedded('// ---- Punk'))).scene;model.scale.setScalar(.92);
 const bones=[];model.traverse(o=>{if(o.isBone)bones.push([o,o.position.clone(),o.quaternion.clone()])});
 CityDriver.installAvatar(THREE,model);
 for(const [b,p,q] of bones){assert(b.position.distanceTo(p)<1e-8);assert(b.quaternion.angleTo(q)<.002);}
 const cars=[];
 for(const m of CityGarage.VEHICLES)cars.push(CityGarage.prepare(THREE,m,await parse(fs.readFileSync(path.join(__dirname,'../assets/garage',m.id+'.glb')))));
 for(const [id,n,offset,scale] of [['mustang','Ford Mustang Shelby GT500',[0,.49,-2.285],.78],['lambo','Lamborghini Aventador',[19.5,0,38],.01]]){
  const g=new THREE.Group(),inner=(await parse(embedded(id==='mustang'?'var MUS':'function mkLambo'))).scene;
  // Match the actual embedded-model material preparation in engine-4.js.
  inner.traverse(o=>{if(!o.isMesh)return;if(id==='lambo'&&/Glass/.test(o.name))o.material=CityTint.lamboGlass(THREE,o);else if(id==='mustang')o.material=CityTint.mustangCabin(o.name,o.material.name)?CityTint.cabinMaterial(THREE):new THREE.MeshLambertMaterial({color:0x23262e,side:THREE.DoubleSide});});
  if(id==='mustang')CityMustangSeals.install(THREE,inner);
  g.userData.tintedCabin=true;
  inner.position.set(...offset);const wrapper=new THREE.Group();wrapper.scale.setScalar(scale);wrapper.add(inner);g.add(wrapper);cars.push({g,m:{n,W:2.1,L:5},h:0,speed:0})
 }
 for(const car of cars){
  // Save the exact original glass/paint materials and atlas geometry.
  const originals=[];car.g.traverse(o=>{if(o.isMesh)originals.push([o,o.geometry,o.material,o.material.transparent,o.material.opacity,o.castShadow]);});
  const location=CityAnimations.doorLocation(THREE,car,1);assert(location.toArray().every(Number.isFinite));
  for(const side of [-1,1]){
    const door=CityAnimations.setDoor(THREE,car,side,.8);
    assert(door&&door.open&&door.group.visible&&door.original.length,'actual door geometry '+car.m.n);
    assert(door.copies.every(m=>m.geometry.attributes.position.array.every(Number.isFinite)));
    CityAnimations.closeDoors(THREE,car);assert(!door.group.visible&&door.original.every(m=>m.visible));
  }
  const spec=CityEffects.surface(THREE,car);assert(spec&&spec.sample&&spec.front.toArray().every(Number.isFinite),'actual windshield '+car.m.n);
  for(const side of [-1,1]){const fit=CityEffects.fittedSweep(THREE,spec,side);assert(fit&&fit.radius>.075,'fitted wiper '+car.m.n+' '+side);console.log(car.m.n,'wiper length',side,fit.radius.toFixed(3));for(const f of fit.frames)for(const [start,end] of [[fit.base,f.armEnd],[f.bladeStart,f.tip]])for(let j=0;j<=10;j++){const p=start.clone().lerp(end,j/10),local=p.clone().addScaledVector(spec.normal,-.012),[x,h]=spec.coords(local);const contact=spec.sample(x,h);assert(contact,'wiper remains on glass '+car.m.n);assert(Math.abs(contact.z-local.z)<.09,'wiper follows curved glass '+car.m.n);}}

  for(let i=0;i<61;i++){CityEffects.wipers(THREE,car,true,i/40);const blades=car.g.getObjectByName('Windshield effects').children.filter(o=>o.name==='Windshield wiper blade');assert(blades.length===2&&blades.every(o=>o.visible),'two moving blades '+car.m.n);for(const blade of blades){for(const f of [-.49,0,.49]){const p=new THREE.Vector3(0,0,f).multiply(blade.scale).applyQuaternion(blade.quaternion).add(blade.position).addScaledVector(spec.normal,-.012);const [x,h]=spec.coords(p);assert(spec.sample(x,h),'animated blade stays on windshield '+car.m.n);}}}assert(CityEffects.crack(THREE,car));assert(!CityEffects.crack(THREE,car));CityEffects.wipers(THREE,car,false,0);
  const scene=new THREE.Scene(),weather=CityAnimations.weather(THREE,scene,{quality:()=> 'low'});weather.set('rain');assert(weather.tick(.16,new THREE.Vector3(),null).rain);assert.equal(weather.rain.geometry.drawRange.count,200);weather.set('clear');assert(!weather.tick(.1,new THREE.Vector3()).rain);
  console.log('PASS door panels, original model restored, windshield, weather:',car.m.n);
  const expectedVisible=false;
  assert.equal(CityDriver.hasTransparentCabin(car),expectedVisible,'original glass mode '+car.m.n);
  const env=vm.createContext({window:{CityTransmission},THREE,CityDriver,CityPhysics,PLAYER_RADIUS:.32,walkVehicleRadius:()=>.32,walkingBlocked:()=>false,gh:()=>0,vy:0,cars:[car],mode:'walk',cur:null,me:{visible:true},P:new THREE.Vector3(),pa:0,collide(){},document:{body:{classList:{add(){},remove(){}}}},$:()=>({style:{}})});
  const src=core.slice(core.indexOf('function nearCar(){'),core.indexOf("$('go').onclick=()=>",core.indexOf('function toggleCar(')));
  vm.runInContext(src+'\ntoggleCar()',env);
  const driver=CityDriver.active();assert(driver&&driver.parent===car.g);assert.equal(driver.visible,expectedVisible,'opaque-shell avatar visibility');assert(!env.me.visible);assert(driver.children.length>8,'original Punk appearance used');
  const b=new THREE.Box3().setFromObject(driver),box=new THREE.Box3().setFromObject(car.g);
  let expected=CityDriver.seats[car.m.id]||CityDriver.seats[car.m.n];
  console.log(car.m.n,'driver bounds',b.min.toArray().map(x=>x.toFixed(2)),b.max.toArray().map(x=>x.toFixed(2)),'car roof',box.max.y.toFixed(2));
  assert(Math.abs(b.max.y-expected.top)<.002);assert(b.max.x<box.max.x+.02&&b.min.x>box.min.x-.02);assert(b.max.y<box.max.y&&b.min.y>box.min.y-.04);
  // No meshes, original paint/window materials, opacity, or atlas UVs change.
  for(const [mesh,geo,material,transparent,opacity,shadow] of originals){
   assert.equal(mesh.geometry,geo,'original geometry '+car.m.n);assert.equal(mesh.material,material,'original material '+car.m.n);
   assert.equal(mesh.material.transparent,transparent);assert.equal(mesh.material.opacity,opacity);assert.equal(mesh.castShadow,shadow);
  }
  // All cabins now have intentionally opaque tint. The driver still follows
  // the car and detaches normally but cannot protrude through an opaque roof.
  assert(!driver.visible,'tinted cabin driver cannot render through model');
  const p=driver.position.clone();car.g.position.set(16,2,-11);car.g.rotation.set(.12,1.4,0);car.g.updateMatrixWorld(true);
  assert(driver.getWorldPosition(new THREE.Vector3()).distanceTo(car.g.localToWorld(p))<.001);
  vm.runInContext('toggleCar()',env);assert(env.me.visible);assert.equal(driver.parent,null);assert.equal(CityDriver.active(),null);
  console.log('PASS enter, seated player follows vehicle, exit:',car.m.n)
 }
 console.log('PASS all 9 tinted cars retain working driver entry and exit');
})().catch(e=>{console.error(e);process.exitCode=1})
