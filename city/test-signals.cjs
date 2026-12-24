/* Real owner-supplied model, all crossings, lens colors, and signal-aware AI. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.window=global;global.self=global;
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx}),createElementNS:()=>{const e={};return {width:1024,height:1024,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const T=require('../engine-2.js');global.THREE=T;require('../engine-3.js');require('./city-collision.js');require('./city-lighting.js');require('./city-trees.js');require('./city-lamps.js');require('./city-signals.js');require('./city-generator.js');require('./city-tint.js');require('./city-traffic.js');
const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'city-map.json'),'utf8'));
function parse(f){const b=fs.readFileSync(path.join(__dirname,f));return new Promise((res,rej)=>new T.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',res,rej));}
(async()=>{
 const asset=CitySignals.prepare(await parse('traffic-light.glb'),T);
 assert.deepEqual(asset.triangleCount,[1297,24,24,24]);assert(asset.material.map);assert.equal(asset.footprint.length>=3,true);
 const tree=CityTrees.prepare(await parse('tree.glb'),T,new T.Texture({width:512,height:512})),lamps=CityLamps.prepare(await parse('street-lamps.glb'),T);
 const c=CityGenerator.generate(raw,T,'auto',tree,lamps,asset),s=c.signals;
 console.log('junctions',s.junctions.size,'signals',s.placements.length,'missing',s.unplaced);
 assert.equal(s.junctions.size,42);assert.equal(s.placements.length,146);assert.equal(s.unplaced.length,0);
 assert.equal(s.group.children.length,4);
 for(const p of s.placements){
  const direction=new T.Vector3(0,0,1).applyAxisAngle(new T.Vector3(0,1,0),p.yaw);
  assert(direction.x*p.dx+direction.z*p.dz<-.999,'wrong-facing signal');
  assert(c.collision.blocked(p.x,p.z,.02),'missing exact base collider');
  assert.equal(p.y,c.heightAt(p.x,p.z));
  assert((3.385+.014)*p.scale>3.9,'insufficient bus clearance');
 }
 console.log('PASS all 42 actual junctions, 146 incoming approaches; exact pole contacts and facing');
 const previewTime=[0,2,7,12,15,17,23,29,32,34];
 const seen=new Set();
 for(const t of previewTime){
  s.update(t);const states=s.states();let i=0;
  for(const p of s.placements){
   const state=s.phase(p.nodeId,p.roadId,t);seen.add(state);assert.equal(states[i],state);
   const colors=s.lamps.map(m=>{const c=new T.Color();m.getColorAt(i,c);return c.r+c.g+c.b;});
   assert.equal(colors.indexOf(Math.max(...colors)),['red','yellow','green'].indexOf(state),'wrong active lens');
   i++;
  }
 }
 assert.equal(seen.size,3);
 for(const n of s.junctions.values())for(let t=0;t<34;t+=.25){
  const go=n.approaches.filter(a=>s.phase(n.id,a.road.id,t)!=='red');
  assert(new Set(go.map(a=>a.axis)).size<=1,'conflicting signal directions');
 }
 console.log('PASS red/yellow/green actual lens faces, exclusive phases and all-red clearance');
 const sim=CityTraffic.createSimulation(c.layout,{free:(x,z,r)=>!c.collision.blocked(x,z,r),obstacles:[{x:raw.spawn.x,z:raw.spawn.z,W:2.2,L:5.6,yaw:raw.spawn.heading}],seed:370,signalPhase:s.phase});
 let haltedRed=0,redEntry=0,committed=0,turns=0;
 // Ten minutes of fixed steps; observe stop bars and newly entered connectors.
 for(let i=0;i<24000;i++){
  const before=sim.agents.map(a=>({turn:a.turn,lane:a.lane,s:a.s,lock:a.lock,speed:a.speed}));
  sim.update(.025,[]);
  for(let j=0;j<sim.agents.length;j++){
   const a=sim.agents[j],b=before[j],phase=s.phase(b.lane.to.id,b.lane.road.id,sim.time()),gap=b.lane.len-b.s-a.type.L/2-3.7;
   if(!b.turn&&phase==='red'&&!a.turn&&a.speed<.1&&Math.abs(gap)<.25)haltedRed++;
   if(!b.turn&&a.turn){
    turns++;
    if(phase==='red'){redEntry++;assert(b.lock===b.lane.to&&gap<=0,'car entered red without prior commitment');committed++;}
   }
  }
 }
 const stats=sim.stats(),min=Math.min(...sim.agents.map(a=>a.distance));
 console.log('Traffic',stats,'minimum',Math.round(min),'red stop samples',haltedRed,'red committed',committed,'turns',turns);
 assert.equal(stats.count,68);assert.equal(stats.moved,68);assert(min>300);assert(turns>700);assert(haltedRed>100);assert(redEntry<turns*.05);
 console.log('PASS all 68 traffic vehicles continue, stop on red, and clear junctions only when allowed');
})().catch(e=>{console.error(e);process.exitCode=1});
