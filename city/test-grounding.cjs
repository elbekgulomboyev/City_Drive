/* Real model regression: original wheel/underbody meshes over ramps and banks. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
global.window=global;global.self=global;
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx}),createElementNS:()=>{const e={};return{width:1024,height:1024,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const T=require('../engine-2.js');global.THREE=T;require('../engine-3.js');require('./city-collision.js');require('./city-lighting.js');require('./city-trees.js');require('./city-lamps.js');require('./city-generator.js');require('./city-popup-lights.js');require('./city-tint.js');require('./city-garage.js');require('./city-traffic.js');
const F=CityPhysics,core=fs.readFileSync(path.join(__dirname,'../engine-4.js'),'utf8'),raw=JSON.parse(fs.readFileSync(path.join(__dirname,'city-map.json'),'utf8'));
const parse=b=>new Promise((res,rej)=>new T.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',res,rej));
const load=f=>parse(fs.readFileSync(path.join(__dirname,f)));
function clearance(car,height){
 car.g.updateMatrixWorld(true);const v=new T.Vector3();let lowest=Infinity;
 car.g.traverse(o=>{if(!o.isMesh)return;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);lowest=Math.min(lowest,v.y-height(v.x,v.z));
 }});
 return lowest;
}
(async()=>{
 const city=CityGenerator.generate(raw,T,'auto',CityTrees.prepare(await load('tree.glb'),T,new T.Texture({width:512,height:512})),CityLamps.prepare(await load('street-lamps.glb'),T));
 const cars=[];for(const model of CityGarage.VEHICLES)cars.push(CityGarage.prepare(T,model,await load('../assets/garage/'+model.id+'.glb')));
 for(const [key,n,offset,scale,L,W] of [['var MUS','Ford Mustang Shelby GT500',[0,.49,-2.285],.78,5.6,2.2],['function mkLambo','Lamborghini Aventador',[19.5,0,38],.01,4.9,2.1]]){
  const gltf=await parse(Buffer.from(core.slice(core.indexOf(key)).match(/atob\("([^"]+)"\)/)[1],'base64'));
  const g=new T.Group(),inner=new T.Group();gltf.scene.position.set(...offset);inner.scale.setScalar(scale);inner.add(gltf.scene);g.add(inner);
  const wh=g.userData.wh={sp:[],fr:[]};for(const side of ['FL','FR','RL','RR']){const w=gltf.scene.getObjectByName('wg_'+side),spin=gltf.scene.getObjectByName('sp_'+side);if(w&&spin){wh.sp.push(spin);if(side[0]==='F')wh.fr.push(w);}}
  cars.push({g,m:{n,L,W},h:0,speed:0});
 }
 const flat=()=>.025,plane=(x,z)=>.31*x+.23*z+.2,crest=(x,z)=>-.75*Math.abs(x)-.13*Math.abs(z),curb=(x,z)=>x>=0?.175:.025;
 const r=city.layout.bridges[0],at=t=>[r.a.x+r.dx*t,r.a.z+r.dz*t],z=-30,shore=city.collision.riverEdges(z)[1];
 const tests=[['flat',flat,0,0],['diagonal slope',plane,3,2],['sharp crest',crest,0,0],['sidewalk',curb,0,0],['bank top',city.heightAt,shore+city.layout.bankWidth,z],['bank slope',city.heightAt,shore+1.7,z],['bridge approach',city.heightAt,...at(r.bridge.ramp)],['bridge entry',city.heightAt,...at(r.width/2)]];
 let worst=Infinity;
 for(const car of cars){
  const profile=F.carGroundProfile(car,T);assert(profile.samples.length>30);assert(profile.wheels.length===4);
  let low=Infinity;
  for(const [name,height,x,z] of tests)for(const yaw of [0,.47,Math.PI/2,2.5]){
   car.g.position.set(x,0,z);car.h=yaw;const pose=F.fitCarGround(car,T,height);
   const min=clearance(car,height);low=Math.min(low,min);worst=Math.min(worst,min);
   assert(Number.isFinite(pose.y)&&Number.isFinite(pose.roll)&&Number.isFinite(pose.pitch));
   assert(min>-.035,car.m.n+' '+name+' yaw '+yaw+' penetrated '+min);
   if(name==='flat'||name==='diagonal slope')assert(min<.16,car.m.n+' '+name+' floated '+min);
   if(name==='flat'){assert(Math.abs(pose.pitch)+Math.abs(pose.roll)<1e-8);assert(Math.abs(min-.018)<.004);}
   if(name==='diagonal slope')assert(Math.abs(pose.pitch)+Math.abs(pose.roll)>.25);
  }
  // Steering/spinning wheels use the cached neutral-position profile.
  const wh=car.g.userData.wh;
  if(wh?.sp.length)for(const a of [.4,1.2,2.9]){
   wh.sp.forEach(w=>w.rotation.x=a);wh.fr.forEach(w=>w.rotation.y=.48);
   for(const [name,height,x,z] of tests.slice(0,6)){car.g.position.set(x,0,z);car.h=.47;F.fitCarGround(car,T,height);const d=clearance(car,height);
    assert(d>-.055,car.m.n+' spinning/steering '+name+' penetrated '+d);
   }
  }
  wh?.sp.forEach(w=>w.rotation.x=0);wh?.fr.forEach(w=>w.rotation.y=0);
  console.log('PASS',car.m.n,profile.samples.length,'underside samples; worst clearance',low.toFixed(3),'m');
 }
 // Exercise the actual movement function against the real Riverside bank.
 const car=cars.at(-1);car.g.position.set(shore+7,0,z);car.h=-Math.PI/2;car.g.rotation.set(0,car.h,0);car.speed=5;
 const src=core.slice(core.indexOf('let worldTrafficPolygons=()=>[];'),core.indexOf('// ---- input',core.indexOf('let worldTrafficPolygons=()=>[];')));
 const env=vm.createContext({THREE:T,CityPhysics:F,cars:[car],mode:'car',cur:car,P:car.g.position.clone(),gh:city.heightAt,limitPosition(){},window:{cityBounds:raw.bounds},bb:[]});
 vm.runInContext(src+'\nworldCarBlocked=poly=>false;',env);
 for(let i=0;i<35;i++){vm.runInContext('moveCar(cur,.035)',env);assert(clearance(car,city.heightAt)>-.035,'Lamborghini entered riverbank while driving');}
 console.log('PASS actual Lamborghini movement over bank, minimum static clearance',worst.toFixed(3),'m');
 require('./city-vehicle-jump.js');
 env.window.CityVehicleJump=CityVehicleJump;env.window.cityBridgeLayout=city.layout;
 env.blockedBridge=poly=>city.collision.blockedPolygon(poly);
 vm.runInContext('worldCarBlocked=blockedBridge;',env);
 for(const bridge of city.layout.bridges)for(const direction of [1,-1])for(const kind of ["uphill","downhill"]){
  for(const speed of [18,36]){
   const c=car,entry=direction>0?bridge.bridge.ramp:bridge.len-bridge.bridge.ramp,crest=kind==="uphill"?entry:bridge.len-entry;
   const at=crest-direction*6,offset=direction*3.2;
   c.g.position.set(bridge.a.x+bridge.dx*at-bridge.dz*offset,0,bridge.a.z+bridge.dz*at+bridge.dx*offset);
   c.h=Math.atan2(bridge.dx*direction,bridge.dz*direction);c.speed=speed;delete c.bridgeFlight;delete c.motionHeading;
   F.fitCarGround(c,T,city.heightAt);let launched=false,landed=false,peak=0,frames=0;
   for(let i=0;i<110;i++){
    vm.runInContext('moveCar(cur,.025)',env);
    const above=c.g.position.y-F.groundPose(F.carGroundProfile(c,T),c.g.position.x,c.g.position.z,c.h,city.heightAt).y;
    if(c.bridgeFlight){assert.equal(c.bridgeFlight.kind,kind);launched=true;frames++;peak=Math.max(peak,above);}
    else if(launched){landed=true;break;}
    assert(c.speed>0,'unexpected static collision during bridge crossing');
   }
   if(speed===18)assert(!launched,'normal driving must not jump');
   else{assert(launched&&landed,'bridge crest should launch then land');assert(peak>.9&&frames>12,'visible airborne arc');assert(clearance(c,city.heightAt)>-.04,'landed car entered deck');}
   console.log('PASS',bridge.name,direction,kind,speed*3.6+' km/h',launched?'jump '+peak.toFixed(2)+' m, landed':'grounded');
  }
 }

 // The height index must still match the original unindexed sidewalk function.
 const original=(x,z)=>{let h=city.collision.heightAt(x,z);for(const s of city.sidewalks){const r=s.r,px=x-r.a.x,pz=z-r.a.z,t=px*r.dx+pz*r.dz,side=Math.abs(-px*r.dz+pz*r.dx);if(t>=s.start&&t<=s.end&&side>=r.width/2&&side<=r.width/2+s.width)h=Math.max(h,city.collision.heightAt(x,z)+.15*Math.max(0,Math.min(1,Math.min(t-s.start,s.end-t)/2)));}return h;};
 for(const s of city.sidewalks)for(const side of [-1,1])for(const t of [s.start+.4,(s.start+s.end)/2,s.end-.4]){const r=s.r,o=side*(r.width/2+s.width/2),x=r.a.x+r.dx*t-r.dz*o,z=r.a.z+r.dz*t+r.dx*o;assert(city.heightAt(x,z)+1e-6>=original(x,z));}
 console.log('PASS spatial height index');
})().catch(e=>{console.error(e);process.exitCode=1});
