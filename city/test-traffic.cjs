const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
global.window=global;global.self=global;require('./city-transmission.js');
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx}),createElementNS:()=>{const e={};return {width:1024,height:1024,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const THREE=require('../engine-2.js');global.THREE=THREE;require('../engine-3.js');
require('./city-collision.js');require('./city-lighting.js');require('./city-trees.js');require('./city-lamps.js');require('./city-generator.js');require('./city-tint.js');require('./city-traffic.js');require('./city-damage.js');
const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'city-map.json'),'utf8'));
function parse(f){const b=fs.readFileSync(path.join(__dirname,f));return new Promise((res,rej)=>new THREE.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',res,rej));}
function intersects(a,b){
 const px=b.p.x-a.p.x,pz=b.p.z-a.p.z;if(Math.hypot(px,pz)>(a.type.L+b.type.L)/2+1.5)return false;
 const axes=[[a.p.dx,a.p.dz],[-a.p.dz,a.p.dx],[b.p.dx,b.p.dz],[-b.p.dz,b.p.dx]];
 const rad=(v,dx,dz)=>(v.type.L*.5-.08)*Math.abs(dx*v.p.dx+dz*v.p.dz)+(v.type.W*.5-.08)*Math.abs(-dx*v.p.dz+dz*v.p.dx);
 return axes.every(([dx,dz])=>Math.abs(px*dx+pz*dz)<rad(a,dx,dz)+rad(b,dx,dz));
}
// Exercise the actual E/KIRISH adapter with real assets and the base enter/exit
// functions (no GPU required). Capture all six types without losing any car.
function testTrafficEntry(city,assets){
 const sim=CityTraffic.createSimulation(city.layout,{seed:370,free:(x,z,r)=>!city.collision.blocked(x,z,r)});
 const view=CityTraffic.createRenderer(THREE,assets,sim.agents,'auto');
 const parked=Array.from({length:9},(_,i)=>{const g=new THREE.Group();g.position.set(10000+i*10,0,10000);return {g,m:{n:'Original '+i,W:2,L:5},h:0,speed:0};});
 const cars=[...parked],P=new THREE.Vector3(),node={style:{}},scene=new THREE.Group();
 const reports=[];const env=vm.createContext({window:{CityTransmission,cityPoliceReport:kind=>reports.push(kind)},THREE,CityTraffic,CityPhysics,streetTraffic:sim,trafficAssets:assets,trafficView:view,city:scene,cars,P,MAPM:2,boarding:null,taxiMotion:null,procedural:true,big:false,mode:'walk',cur:null,me:{visible:true},gh:city.heightAt,pa:0,yaw:0,pit:0,lastLook:0,cameraMode:'',M:false,vy:0,performance,walkVehicleRadius:()=>.32,walkingBlocked:()=>false,CityDriver:{attach(){},detach(){}},toast(){},document:{body:{classList:{add(){},remove(){}}}},$:()=>node});
 const core=fs.readFileSync(path.join(__dirname,'../engine-4.js'),'utf8'),adapter=fs.readFileSync(path.join(__dirname,'../engine-5.js'),'utf8');
 vm.runInContext(core.slice(core.indexOf('function nearCar(){'),core.indexOf("$('go').onclick=()=>"))+'\n'+adapter.slice(adapter.indexOf(' const oldToggle=toggleCar;'),adapter.indexOf(' // Ignore the initial synthetic event')),env);
 const run=code=>vm.runInContext(code,env);
 // A stop can be cancelled; a moving vehicle may never be taken directly.
 const cancel=sim.agents[0];assert(!sim.take(cancel));assert(sim.requestStop(cancel));
 sim.update(.1);assert(sim.cancelStop(cancel));assert(!cancel.stopRequested);
 let captured=0;
 for(const type of CityTraffic.FLEET){
  const a=sim.agents.find(a=>!a.taken&&a.type.id===type.id);
  const positionNear=()=>{const pose=CityTraffic.renderPose(a,sim.alpha()),offset=type.W/2+.45,x=pose.x+Math.cos(pose.yaw)*offset,z=pose.z-Math.sin(pose.yaw)*offset;P.set(x,city.heightAt(x,z),z);};
  // Damage the actual AI car before boarding. Its unique deformed visual
  // replaces one instance and the damage state survives capture.
  const ap=CityTraffic.renderPose(a,sim.alpha()),attacker={m:{W:2,L:4,H:1.4},speed:30};
  const bp={x:ap.x-Math.sin(ap.yaw)*(type.L/2+1.98),z:ap.z-Math.cos(ap.yaw)*(type.L/2+1.98),yaw:ap.yaw};
  const impact=CityDamage.strike(attacker,a,bp,ap,CityPhysics.transform(CityPhysics.rectangle(2,4),bp.x,bp.z,bp.yaw),CityPhysics.transform(CityPhysics.rectangle(type.W,type.L),ap.x,ap.z,ap.yaw));
  assert(impact&&a.damage.health<100);
  view.update({x:ap.x,z:ap.z},city.heightAt,sim.alpha());assert.equal(view.damagedCount(),1);assert(a.damageFootprint?.length>=3);
  const health=a.damage.health;
  positionNear();assert.equal(run('trafficCandidate()'),a,'select actual '+type.id);
  run('toggleCar()');assert(a.stopRequested||a.taken);assert(!a.taken||a.speed<=.25);
  for(let i=0;i<60&&!a.taken;i++){sim.update(.025);positionNear();run('updatePendingTraffic(.025)');}
  assert(a.taken,'stopped & boarded '+type.id);captured++;
  const c=env.cur,p=CityTraffic.renderPose(a,sim.alpha());assert(c&&c.trafficId===a.id);assert.equal(env.mode,'car');assert.equal(c.m.n,type.label);assert.equal(c.g.userData.sourceModel,type.id);assert.equal(c.speed,0);assert.equal(c.damage.health,health);assert.equal(view.damagedCount(),0);assert(Math.hypot(c.g.position.x-p.x,c.g.position.z-p.z)<.1);
  const actual=[];c.g.traverse(o=>{if(o.isMesh)actual.push(o);});assert.equal(actual.length,assets.get(type.id).parts.length);assert(c.g.userData.damageRevision>0);assert(actual.some(o=>!assets.get(type.id).parts.some(p=>p.geo===o.geometry)));
  for(let i=0;i<actual.length;i++)assert(assets.get(type.id).parts.some(part=>part.name===actual[i].name&&part.material===actual[i].material));
  assert(CityPhysics.carPolygon(c,THREE).length>=3);assert(Number.isFinite(c.g.position.y));assert(!sim.take(a),'no duplicate transfer');
  const before=a.distance;sim.update(.1);assert.equal(a.distance,before);
  view.update(P,city.heightAt,sim.alpha());assert.equal(view.visible(),sim.activeAgents().filter(o=>Math.hypot(o.p.x-P.x,o.p.z-P.z)<=650).length);
  run('toggleCar()');assert.equal(env.mode,'walk');assert(c.g.visible&&cars.includes(c));
  run('toggleCar()');assert.equal(env.cur,c,'re-enter the same retained vehicle');run('toggleCar()');
  assert.equal(cars.length+sim.activeAgents().length,parked.length+sim.agents.length);
  console.log('PASS moving traffic capture, exit, re-entry:',type.id);
 }
 assert.deepEqual(reports,Array(6).fill('theft'));assert.equal(sim.stats().taken,6);assert(parked.every((c,i)=>cars[i]===c));
 assert.equal(cars.length,15);assert.equal(sim.activeAgents().length,62);
}
(async()=>{
 const tree=CityTrees.prepare(await parse('tree.glb'),THREE,new THREE.Texture({width:512,height:512})),lamps=CityLamps.prepare(await parse('street-lamps.glb'),THREE);
 const assets=new Map();
 for(const t of CityTraffic.FLEET){
  const asset=CityTraffic.prepare(THREE,t,await parse('../assets/traffic/'+t.id+'.glb'));assets.set(t.id,asset);
  const bb=new THREE.Box3();for(const p of asset.parts){bb.union(p.geo.boundingBox);assert(p.geo.attributes.position.array.every(Number.isFinite));}
  const size=bb.getSize(new THREE.Vector3());assert(Math.abs(size.x-t.W)<.001&&Math.abs(size.y-t.H)<.001&&Math.abs(size.z-t.L)<.001);
  assert(Math.abs(bb.min.y)<.001);console.log('PASS GLB',t.id,asset.parts.length,'mesh parts,',asset.parts.filter(p=>p.pivot).length,'spinning wheel parts');
 }
 for(const quality of ['auto','low']){
  const city=CityGenerator.generate(raw,THREE,quality,tree,lamps);
  // Any point accepted by the new flat-road shortcut must match complete
  // underside grounding on the real city and all six imported car types.
  let accepted=0,checked=0;
  for(const lane of CityTraffic.graph(city.layout).lanes)for(const at of [lane.len*.25,lane.len*.55,lane.len*.82]){
    const pos=lane.at(at);
    for(const asset of assets.values()){
      const r=asset.ground.samples.reduce((n,p)=>Math.max(n,Math.hypot(p[0],p[2])),0)+.03;
      const flat=city.flatTrafficHeight(pos.x,pos.z,r);checked++;
      if(flat==null)continue;
      const full=CityPhysics.groundPose(asset.ground,pos.x,pos.z,pos.yaw,city.heightAt);
      assert(Math.abs(full.y-(flat-asset.ground.minY+.018))<1e-7);
      assert(Math.abs(full.pitch)<1e-8&&Math.abs(full.roll)<1e-8);accepted++;
    }
  }
  assert(accepted>checked*.15,'flat-road shortcut too restrictive');console.log('PASS exact flat grounding for',accepted,'/',checked,'road/model cases');
  if(quality==='auto')testTrafficEntry(city,assets);
  // Parked cars near road shoulders plus pedestrian at the original spawn.
  const obstacles=[{x:raw.spawn.x,z:raw.spawn.z,W:2.2,L:5.6,yaw:raw.spawn.heading},{x:raw.spawn.x+38,z:raw.spawn.z-13,W:2.1,L:4.9,yaw:-Math.PI/2}];
  const sim=CityTraffic.createSimulation(city.layout,{free:(x,z,r)=>!city.collision.blocked(x,z,r),obstacles,seed:370});
  const view=CityTraffic.createRenderer(THREE,assets,sim.agents,quality);
  assert.equal(sim.agents.length,68);assert.equal(sim.agents.length+2,70);
  let clashes=0,checkPairs=0,bridgeVisits=0,blocked=0,intersectionTransitions=0;
  for(let i=0;i<12000;i++){
   sim.update(.05,obstacles);
   if(i%20===0){
    for(const a of sim.agents){if(city.collision.blocked(a.p.x,a.p.z,a.type.W/2))blocked++;if(city.collision.bridgeAt(a.p.x,a.p.z)&&city.heightAt(a.p.x,a.p.z)>1)bridgeVisits++;}
    for(let j=0;j<sim.agents.length;j++)for(let k=j+1;k<sim.agents.length;k++){checkPairs++;if(intersects(sim.agents[j],sim.agents[k]))clashes++;}
   }
   if(i%300===0){view.update({x:raw.spawn.x,z:raw.spawn.z},city.heightAt,sim.alpha());view.group.traverse(m=>{if(m.isInstancedMesh)assert(m.instanceMatrix.array.every(Number.isFinite));});}
  }
  const stats=sim.stats(),minDistance=Math.min(...sim.agents.map(a=>a.distance));assert.equal(stats.moved,68);assert(minDistance>1800,'all vehicles continue moving: '+minDistance);assert(stats.turns>1200);assert(bridgeVisits>100);assert.equal(blocked,0);
  // A few small transient overlaps can occur when an unusually long body sweeps a turn.
  // No persistent jams or collisions with city geometry are acceptable.
  assert(clashes/checkPairs<.001,'vehicle overlap samples '+clashes+'/'+checkPairs);
  console.log('PASS traffic',quality,JSON.stringify(stats),'minimum metres',Math.round(minDistance),'bridge visits',bridgeVisits,'overlaps',clashes,'/',checkPairs,'visible',view.visible());
  const a=sim.agents[0],p={x:a.p.x,z:a.p.z};assert(sim.resolve(p,.5));assert(Math.hypot(p.x-a.p.x,p.z-a.p.z)>.5);
 }
})().catch(e=>{console.error(e);process.exitCode=1});
