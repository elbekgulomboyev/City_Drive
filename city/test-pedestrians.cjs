/* Exercise the actual four supplied models, their real baked skeletal clips,
   near-camera subdivision, collision safety and live Riverside route code. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
global.window=global;global.self=global;
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx}),createElementNS:()=>{let e={};return{width:1024,height:1024,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const T=require('../engine-2.js');global.THREE=T;require('../engine-3.js');require('./city-collision.js');require('./city-lighting.js');require('./city-trees.js');require('./city-lamps.js');require('./city-signals.js');require('./city-generator.js');require('./city-pedestrians.js');require('./city-combat.js');
const F=CityPhysics,C=CityPedestrians,parse=f=>{const b=fs.readFileSync(path.join(__dirname,f));return new Promise((r,j)=>new T.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',r,j));};
const source=fs.readFileSync(path.join(__dirname,'../engine-5.js'),'utf8'),walk=source.slice(source.indexOf(' function walkOff('),source.indexOf(' window.realCityTick='));
(async()=>{
 const assets=[];
 for(const spec of C.MODELS){
  const gltf=await parse('../assets/pedestrians/'+spec.id+'.glb');assert.equal(gltf.animations.length,2);
  const a=C.prepare(T,spec,gltf,true);assets.push(a);
  assert(a.geometry.index.count>1000);assert.equal(a.geometry.morphAttributes.position.length,C.WALK_FRAMES+C.IDLE_FRAMES);assert(a.height>1.6&&a.height<1.9);
  const normal=a.geometry.morphAttributes.normal,positions=a.geometry.morphAttributes.position;
  for(let i=0;i<positions.length;i++){const p=positions[i].array,n=normal[i].array;assert(p.every(Number.isFinite)&&n.every(Number.isFinite));let min=Infinity,max=0;for(let j=0;j<p.length;j+=3){min=Math.min(min,p[j+1]);max=Math.max(max,p[j+1]);}assert(Math.abs(min)<.0001&&max>1.45&&max<1.95);}
  const local=C.createPlayer(T,a,assets.length-1,new T.Color(0xffffff));
  assert(local&&local.g.userData.onlineSlot===assets.length-1);
  assert(local.g.getObjectByName('WristR'),'local online rig must support the existing hand animation');
  assert(local.g.getObjectByName('UpperArmR'),'local online rig must retain arm bones');
  const wrist=local.g.getObjectByName('WristR');
  local.actions.Idle_Neutral.play();local.mixer.update(.1);local.g.updateMatrixWorld(true);
  const wristBefore=wrist.getWorldPosition(new T.Vector3());local.actions.Idle_Neutral.stop();local.actions.Walk.play();local.mixer.update(.3);local.g.updateMatrixWorld(true);
  assert(wristBefore.distanceTo(wrist.getWorldPosition(new T.Vector3()))>.001,'skinned walking animation changes actual arm position');
  local.dispose();assert(!a.playerSource.inUse);
  const x=C.create(T,a,0),y=C.create(T,a,1);assert.equal(x.g.children.length,1);
  assert.notEqual(x.mesh.geometry,y.mesh.geometry);assert.equal(x.mesh.geometry.attributes.color,y.mesh.geometry.attributes.color);
  const base=x.mesh.geometry,pre=base.attributes.position.array.slice();C.animate(x,.2,.26,Infinity);
  assert(x.blend>.9);assert.notDeepEqual(base.attributes.position.array,pre);
  assert.equal(x.mesh.material.type,'MeshBasicMaterial');assert.equal(x.mesh.material.vertexColors,true);assert.equal(Object.keys(base.morphAttributes).length,0);
  const colors=base.attributes.color.array;assert(colors.every(Number.isFinite)&&colors.some(v=>v>.25),'visible original colors, not black');assert(new Set(colors).size>12,'varied skin and clothing colors');
  C.detail(T,x,'auto',5);assert(x.detailed&&x.mesh.geometry.index.count===a.geometry.index.count*4);
  assert(x.mesh.geometry.attributes.position.array.every(Number.isFinite));assert(x.mesh.geometry.attributes.color.array.some(v=>v>.25));
  C.detail(T,x,'low',5);assert(!x.detailed&&x.mesh.geometry===base);
  C.animate(x,.1,.13,a.idleRadius*x.size+.004);assert(x.blend<.01,'stride must shorten next to cars');
  C.setNight([a],true);assert(a.material.color.r>.4&&a.material.color.r<1);C.setNight([a],false);assert.equal(a.material.color.r,1);
  console.log('PASS',Math.max(...colors),spec.id,a.triangles,'triangles; visible shaded colors; smooth near LOD',a.detailGeometry.index.count/3,'walking/idle blend; body radius',x.g.userData.citizenRadius);

 }
 const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'city-map.json'),'utf8')),
  tree=CityTrees.prepare(await parse('tree.glb'),T,new T.Texture({width:512,height:512})),
  lamps=CityLamps.prepare(await parse('street-lamps.glb'),T),signals=CitySignals.prepare(await parse('traffic-light.glb'),T),
  city=CityGenerator.generate(raw,T,'low',tree,lamps,signals);
 const P=new T.Vector3(raw.spawn.x,0,raw.spawn.z),agents=Array.from({length:40},(_,i)=>C.create(T,assets[i%4],i)),routes=C.walkableRoutes(city.walkRoutes,(x,z,r)=>!city.collision.blocked(x,z,r)),net=C.network(routes);
 const test=vm.createContext({THREE:T,CityPhysics:F,CityPedestrians:C,CityCombat,procedural:true,nearSegments:[],nearWalkSegments:routes.filter(q=>Math.hypot((q.x+q.x1)/2-P.x,(q.z+q.z1)/2-P.z)<240),pedNetwork:net,pedAgents:agents,P,clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),gh:(x,z)=>city.heightAt(x,z),boxFree:(x,z,r)=>!city.collision.blocked(x,z,r),collideCity:(p,r)=>city.collision.resolve(p,r),NPC_RADIUS:.52,npcCarBlocked:()=>false,nearbyVehiclePolygons:()=>[],roadHeading:q=>Math.atan2(q.dx,q.dz)});
 vm.runInContext(walk+'\nfor(const a of pedAgents)recycle(a,true)',test);
 assert(agents.every(a=>a.a&&a.g.visible),'all 40 citizens populate Riverside');
 let walked=Array(agents.length).fill(0),moves=0;
 for(let i=0;i<1200;i++){
  const prev=agents.map(a=>a.g.position.clone());
  vm.runInContext('for(const a of pedAgents)advancePedestrian(a,.05)',test);
  agents.forEach((a,j)=>{
   const d=Math.hypot(a.g.position.x-prev[j].x,a.g.position.z-prev[j].z);walked[j]+=d;if(d>.005)moves++;
   assert(d<=a.speed*.05+.001,'NPC teleported at end of path');
   assert(!city.collision.blocked(a.g.position.x,a.g.position.z,.34),'NPC entered a static obstacle');
   for(let k=0;k<j;k++){const b=agents[k];assert(Math.hypot(a.g.position.x-b.g.position.x,a.g.position.z-b.g.position.z)+.001>=a.g.userData.citizenRadius+b.g.userData.citizenRadius,'citizen overlap');}
  });
 }
 assert(walked.every(d=>d>15),'citizens stopped walking '+walked.map(d=>d.toFixed(1)));
 assert(moves>agents.length*1200*.65,'continuous walking rate');
 console.log('PASS all 40 Riverside citizens, 60 seconds real routes, no teleport or static overlap, travelled metres',walked.map(d=>d.toFixed(1)));
 // Actual animated business person waits at a vehicle and resumes safely.
 const a=C.create(T,assets[3],0);a.g.visible=true;a.a={x:0,z:-5,x1:0,z1:5,dx:0,dz:1,len:10,w:0,walk:true};a.t=0;a.g.position.set(-.36,0,-5);
 const car=F.transform(F.rectangle(2,3),0,0),e=vm.createContext({THREE:T,CityPhysics:F,CityPedestrians:C,CityCombat,procedural:true,pedAgents:[a],pedNetwork:C.network([a.a]),P:new T.Vector3(),clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),gh:()=>0,boxFree:()=>true,collideCity:()=>false,NPC_RADIUS:.52,car:[car],a,roadHeading:q=>Math.atan2(q.dx,q.dz)});
 vm.runInContext('var nearbyVehiclePolygons=()=>car;var npcCarBlocked=p=>car.some(poly=>CityPhysics.circleContact(p,.52,poly));'+walk,e);
 for(let i=0;i<90;i++)vm.runInContext('advancePedestrian(a,.05)',e);
 assert(a.g.position.z<-1.95&&!F.circleContact(a.g.position,.52,car));assert(a.blend<.01,'stopped pedestrian animates walking');
 e.car=[];for(let i=0;i<90;i++)vm.runInContext('advancePedestrian(a,.05)',e);assert(a.g.position.z>2&&a.blend>.9,'pedestrian resumes moving');
 console.log('PASS animated walker waits for real car, shortens stride and resumes');
})().catch(e=>{console.error(e);process.exitCode=1});
