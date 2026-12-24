const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.window=global;global.self=global;
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx}),createElementNS:()=>{const e={};return {width:256,height:256,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const T=require('../engine-2.js');global.THREE=T;require('../engine-3.js');
require('./city-collision.js');require('./city-lighting.js');require('./city-trees.js');require('./city-lamps.js');require('./city-generator.js');require('./city-traffic.js');require('./city-police.js');
const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'city-map.json'),'utf8'));
const parse=async f=>{const b=fs.readFileSync(path.join(__dirname,f));return new Promise((ok,no)=>new T.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',ok,no))};
(async()=>{
 const tree=CityTrees.prepare(await parse('tree.glb'),T,new T.Texture({width:512,height:512})),lamps=CityLamps.prepare(await parse('street-lamps.glb'),T);
 const city=CityGenerator.generate(raw,T,'auto',tree,lamps);
 const policeAsset=CityTraffic.prepare(T,CityPolice.TYPE,await parse('../assets/traffic/police.glb'));
 const box=new T.Box3();for(const part of policeAsset.parts){box.union(part.geo.boundingBox);assert(part.geo.attributes.position.array.every(Number.isFinite));}
 const size=box.getSize(new T.Vector3());assert(Math.abs(size.x-2)<.001&&Math.abs(size.z-4.8)<.001&&Math.abs(box.min.y)<.001);
 assert(policeAsset.parts[0].material.map,'original texture must be retained');
 console.log('PASS original police GLB texture and normalized dimensions');
 const fleet=[...CityTraffic.FLEET,CityPolice.TYPE];
 const sim=CityTraffic.createSimulation(city.layout,{fleet,seed:370,free:(x,z,r)=>!city.collision.blocked(x,z,r),signalPhase:city.signals?.phase,obstacles:[{...raw.spawn,W:2.2,L:5.6,yaw:raw.spawn.heading}],allowPartial:true});
 assert.equal(sim.agents.length,83);
 assert.equal(sim.stats().types.police,15);assert.equal(sim.activeAgents().length,83);
 const police=CityPolice.create(sim);assert.equal(police.patrols.length,15);
 assert(!sim.requestStop(police.patrols[0]));assert(!sim.take(police.patrols[0]));
 const assets=new Map();
 for(const type of fleet){assets.set(type.id,type.id==='police'?policeAsset:CityTraffic.prepare(T,type,await parse('../assets/traffic/'+type.id+'.glb')));}
 const renderer=CityTraffic.createRenderer(T,assets,sim.agents,'auto'),lights=CityPolice.createLights(T,police.patrols);
 renderer.update(raw.spawn,city.heightAt,sim.alpha());assert(renderer.group.children.some(m=>m.name.startsWith('uploaded-traffic-police-')));
 let maxChaseSpeed=0,now=0;
 for(const [i,reason] of ['impact','shot','theft'].entries()){
  police.clear();const p=i===0?{x:raw.spawn.x,z:raw.spawn.z}:sim.net.lanes[12*i].at(24);
  const obstacles=[{x:p.x,z:p.z,W:.7,L:.7,yaw:0}];
  assert(police.report(reason,now));
  police.update(p,obstacles,now+1);assert.equal(police.status(now+1).phase,'dispatch');
  police.report(reason,now+1.2); // repeated events must not reset the first timer
  police.update(p,obstacles,now+2.6);
  let state=police.status(now+2.6);assert.equal(state.phase,'chase');
  assert(state.delay<=5);assert.equal(state.responding,3);assert.equal(state.count,15);
  const near=Math.min(...police.responders().map(a=>Math.hypot(a.p.x-p.x,a.p.z-p.z)));
  assert(near<=80,'response unit not near player: '+near);
  for(let f=0;f<500;f++){
   now+=.05;police.update(p,obstacles,now+2.6);sim.update(.05,obstacles);
   for(const a of police.responders()){maxChaseSpeed=Math.max(maxChaseSpeed,a.speed);assert(!city.collision.blocked(a.p.x,a.p.z,a.type.W/2),'police drove into solid structure');}
   if(f%50===0){renderer.update(p,city.heightAt,sim.alpha());lights.update(p,city.heightAt,sim.alpha(),now);renderer.group.traverse(m=>{if(m.isInstancedMesh)assert(m.instanceMatrix.array.every(Number.isFinite));});}
  }
  assert.equal(sim.stats().types.police,15);
  console.log('PASS',reason,'response',state.delay.toFixed(1)+' s','nearest patrol',near.toFixed(1)+' m; all 15 retained');
  now+=4;
 }
 assert(maxChaseSpeed>25,'no high-speed pursuit: '+maxChaseSpeed);
 console.log('PASS rapid road pursuit, max tested speed',Math.round(maxChaseSpeed*3.6)+' km/h');
 police.clear();assert(police.patrols.every(a=>!a.pursuit));assert.equal(police.status(now).phase,'idle');
 console.log('PASS police light instances, map collision and normal patrol reset');
 // The 150 m threshold is checked against the closest actual pursuer.
 // Another unrelated patrol nearby must not cancel a valid escape.
 const driver={x:raw.spawn.x,z:raw.spawn.z};
 police.report('theft',now+1);police.update(driver,[],now+3.6,true);
 const team=police.responders();assert.equal(team.length,3);
 for(let i=0;i<team.length;i++)team[i].p={...team[i].p,x:driver.x+200+i*20,z:driver.z};
 team[0].p.x=driver.x+149;assert.equal(police.update(driver,[],now+3.7,true),undefined);assert.equal(police.status().phase,'chase');
 team[0].p.x=driver.x+150;
 const other=police.patrols.find(a=>!team.includes(a));other.p={...other.p,x:driver.x+3,z:driver.z};
 assert.equal(police.update(driver,[],now+3.8,true),'escaped');
 assert.equal(police.status().phase,'idle');assert(police.patrols.every(a=>!a.pursuit));
 assert.equal(police.update(driver,[],now+4,true),undefined);assert.equal(police.patrols.length,15);
 console.log('PASS 149 m pursuit persists, exact 150 m driver escape, one success event, 15 patrols retained');
 police.report('shot',now+5);police.update(driver,[],now+7.6,false);
 for(const a of police.responders())a.p={...a.p,x:driver.x+160,z:driver.z};
 assert.equal(police.update(driver,[],now+8,false),undefined);assert.equal(police.status().phase,'chase');
 assert.equal(police.update(driver,[],now+30,false),'escaped');
 console.log('PASS prior on-foot escape rule and fresh crime after getaway');

})().catch(e=>{console.error(e);process.exitCode=1});
