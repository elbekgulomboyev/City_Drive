const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.window=global;global.self=global;
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
global.document={
 createElement:()=>({width:0,height:0,getContext:()=>ctx}),
 // GLTFLoader parses real binary geometry + textures; stub only the browser's image decode.
 createElementNS:(ns,tag)=>{
  const events={};return {width:1024,height:1024,addEventListener:(k,f)=>events[k]=f,removeEventListener:(k)=>delete events[k],set src(v){setImmediate(()=>events.load?.call(this));}};
 }
};
const THREE=require('../engine-2.js');global.THREE=THREE;require('../engine-3.js');
require('./city-home.js');require('./city-collision.js');require('./city-lighting.js');require('./city-trees.js');require('./city-lamps.js');require('./city-generator.js');require('./city-taxi.js');
const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'city-map.json'),'utf8'));
async function main(){
 const binary=fs.readFileSync(path.join(__dirname,'tree.glb'));
 const gltf=await new Promise((resolve,reject)=>new THREE.GLTFLoader().parse(binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.byteLength),'',resolve,reject));
 const lampBinary=fs.readFileSync(path.join(__dirname,'street-lamps.glb'));
 const lampGltf=await new Promise((resolve,reject)=>new THREE.GLTFLoader().parse(lampBinary.buffer.slice(lampBinary.byteOffset,lampBinary.byteOffset+lampBinary.byteLength),'',resolve,reject));
 const lamps=CityLamps.prepare(lampGltf,THREE);
 for(const [n,t] of Object.entries(lamps.types)){assert.equal(t.parts.length,3);assert.equal(t.lights.length,n==='3'?2:1);assert(t.lights.every(v=>v.y>2));}
 const far=new THREE.Texture({width:512,height:512});const tree=CityTrees.prepare(gltf,THREE,far);
 assert(tree.triangles[0]>tree.triangles[1]&&tree.triangles[1]>tree.triangles[2]);
 for(let i=0;i<tree.levels.length;i++){const level=tree.levels[i];assert.equal(level.length,i===2?1:3);for(const p of level){assert(p.material.map,'embedded texture missing '+p.name);assert(p.geometry.attributes.position.array.every(Number.isFinite));}}
 for(const quality of ['low','auto']){
  const g=CityGenerator.generate(raw,THREE,quality,tree,lamps);let count=0,buildings=0,treeMeshes=0;
  const taxi=CityTaxi.create(g.layout,{free:(x,z,r)=>!g.collision.blocked(x,z,r),random:()=>.4});assert(taxi.places.length>50);for(const point of [raw.spawn,...g.layout.nodes.values()]){assert(taxi.start({},point),'Taxi service near every real generated junction');assert(taxi.job.fare<=50);taxi.cancel();}
  g.group.traverse(o=>{if(o.isInstancedMesh){if(o.name.startsWith('tree-fbx-')){treeMeshes++;}else{count+=o.count;}if(o.name.includes('|bld:'))buildings+=o.count;assert(o.instanceMatrix.array.every(Number.isFinite),'instance transform '+o.name);assert(!o.name.includes('|trunk')&&!o.name.includes('|foliage'),'old placeholders still present');}if(o.isMesh)assert(o.geometry.attributes.position.array.every(Number.isFinite),'finite geometry');});
  assert.equal(buildings,raw.buildings.length-1);assert(g.home);const home=g.home.layout;assert(!g.collision.blocked(home.spawn.x,home.spawn.z,.32));assert(!g.collision.blocked(home.car.x,home.car.z,1.25));assert(g.collision.blocked(home.x-home.w,home.z,.32));assert(g.collision.blocked(home.gate.x,home.gate.z,.35),'closed garage door has collider');const dummyCar={m:{W:1.8,L:4.5},h:Math.PI,speed:4,g:{visible:true,position:{x:home.gate.x,y:0,z:home.gate.z+4}}};for(let k=0;k<60;k++)g.home.tick(1/60,{player:dummyCar.g.position,vehicle:dummyCar,cars:[dummyCar]});assert(g.home.door.progress>.999&&!g.home.door.blocked,'approach opens garage');for(let z=home.car.z;z>home.z+home.front-30;z-=.5)assert(!g.collision.blocked(home.car.x,z,1.25),'open garage path '+z);g.home.tick(.016,{player:home.spawn,walking:true});assert(g.home.roof.visible===true);for(let k=0;k<180;k++)g.home.tick(1/60,{player:{x:0,z:0}});assert(g.home.roof.visible===true&&g.home.door.blocked&&g.home.door.progress===0,'roof remains; gate closes after clearance');assert(g.stats.buildingBatches<buildings);assert.equal(count,g.stats.instances);
  assert.equal(treeMeshes,7);assert(g.stats.trees>400);
  assert.equal(g.treeSystem.placements.length,g.collision.boxes.filter(b=>b.id==='tree').length,'tree row/collider count');
  for(const p of g.treeSystem.placements)assert(g.collision.blocked(p.x,p.z,.15),'tree trunk collision');
  assert(!g.collision.blocked(raw.spawn.x,raw.spawn.z,1.8));
  for(const r of g.layout.bridges){const z=r.a.z;for(let x=r.a.x;x<=r.b.x;x+=1)assert(!g.collision.blocked(x,z,1.8),'bridge center clear after objects');}
  for(const r of g.layout.roads)assert(!g.collision.blocked((r.a.x+r.b.x)/2,(r.a.z+r.b.z)/2,1),'road center after objects: '+r.id);
  for(const p of [{x:raw.spawn.x,z:raw.spawn.z},{x:0,z:0},{x:500,z:400},{x:-500,z:-400}]){
   g.treeSystem.update(p,true);const t=g.treeSystem.stats();
   assert.equal(t.lodCounts.reduce((s,n)=>s+n,0),g.stats.trees,'one LOD or fog culling per tree');
   assert(t.renderedTriangles<g.stats.trees*tree.triangles[0],'LOD optimization');
   const lod=g.treeSystem.placements.map(p=>p.lod);assert(lod.every(n=>n>=0&&n<=3));
  }
  assert(g.stats.trees>700&&g.stats.trees<=725);
  assert(g.stats.lampCounts.every(n=>n>0));assert.equal(g.stats.lamps,g.collision.boxes.filter(b=>b.id.startsWith('lamp-')).length);
  assert(g.lampPositions.every(p=>p.area==='street'?p.type===2:p.type!==2));
  assert(g.stats.walkRoutes>200&&g.stats.sidewalkMetres>5000);
  let clear=0,total=0;
  for(const w of g.sidewalks){const r=w.r,t=(w.start+w.end)/2,x=r.a.x+r.dx*t-r.dz*(r.width/2+1),z=r.a.z+r.dz*t+r.dx*(r.width/2+1);assert(Math.abs(g.heightAt(x,z)-g.collision.heightAt(x,z)-.15)<.001);}
  for(const q of g.walkRoutes)for(let t=.5;t<q.len-.5;t+=3){total++;if(!g.collision.blocked(q.x+q.dx*t,q.z+q.dz*t,.35))clear++;}
  for(const p of raw.parks){
    const ls=g.lampPositions.filter(l=>l.area==='park'&&Math.abs(l.x-p.x)<p.width/2&&Math.abs(l.z-p.z)<p.depth/2);
    assert(ls.some(l=>l.type===1)&&ls.some(l=>l.type===3),'Both lamps per park: '+p.name+' '+p.x+' '+p.z+' '+ls.length);
  }
  assert(clear/total>.95,'walk paths clear: '+clear+'/'+total);console.log('walk path clearance',clear,total);
  g.setNight(true);g.tick(.4,{x:raw.spawn.x,z:raw.spawn.z});assert(lamps.lenses.every(m=>m.emissiveIntensity>2));g.setNight(false);g.tick(.4,{x:0,z:0});assert(lamps.lenses.every(m=>m.emissiveIntensity===0));
  const p={x:raw.spawn.x,z:raw.spawn.z},all=g.stats.instances;g.setRenderProfile({fog:340,tree:[12,38,360],lights:2},p);
  const visible=g.stats.renderedStaticInstances;assert(visible>0&&visible<all*.8,'low profile must cull static instances');
  assert(g.treeSystem.stats().renderedTriangles<g.stats.trees*tree.triangles[0]/20);
  g.setRenderProfile({fog:2000,tree:[80,175,790],lights:7},p);
  assert.equal(g.stats.renderedStaticInstances,all,'restore every static instance without rebuilding');
  console.log('PASS static instance LOD',visible,'of',all,'rendered in low profile, all restored');
  assert(g.data.buildings.every(b=>b[2].length===8));assert(g.data.areas[0][1].length===raw.river.points.length*4);
  console.log('PASS',quality,JSON.stringify(g.stats),'colliders',g.collision.boxes.length);
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
