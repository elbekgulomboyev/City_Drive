/* Verify the live roster and traffic setup without requiring a WebGL device. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
const core=fs.readFileSync(path.join(root,'engine-4.js'),'utf8'),adapter=fs.readFileSync(path.join(root,'engine-5.js'),'utf8');
const extract=(src,a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i,a);return src.slice(i,j);};
const config=extract(core,'const MODELS=[','const wG=');
const startup=extract(core,'const cars=[];','const npcs=[];');
const extra=extract(core,' const choices=MODELS.filter',' const paint=new Map();');
const traffic=extract(adapter,' function initTraffic(){',' let shadows=null;');
const createCar=m=>({m,g:{visible:true,position:{set(x,y,z){Object.assign(this,{x,y,z})}},rotation:{y:0}}});
for(const quality of ['auto','low','high']){
 const ctx=vm.createContext({procedural:false,night:false,CARP:[[20,24,0,0],[20,36,0,0]],mkCar:createCar,gh:()=>0,collide:()=>false,$:()=>({value:quality}),traffic:[],pedAgents:[],pedAssets:[{id:'man'},{id:'woman'},{id:'casual'},{id:'business'}],pedNetwork:null,pedRoutes:[],THREE:{},CityPedestrians:{setNight(){},create:(_,asset)=>({g:{visible:false},asset}),network:()=>null},peds:Array.from({length:10},()=>({g:{visible:false}})),models:new Map(),city:{add(){}},norm:()=>({})});
 const report=vm.runInContext(config+'\n'+startup+'\n'+extra+'\n'+traffic+'\ninitTraffic(); ({names:cars.map(c=>c.m.n),total:cars.length,traffic:traffic.length,pedestrians:pedAgents.length})',ctx);
 assert.deepEqual(Array.from(report.names),['Ford Mustang Shelby GT500','Lamborghini Aventador']);
 assert.equal(report.total,2); assert.equal(report.traffic,0); assert.equal(report.pedestrians,({low:24,auto:40,high:56})[quality]);
 console.log('PASS',quality,report.total+' vehicles',report.traffic+' AI traffic',report.pedestrians+' pedestrian agents');
}
assert(adapter.includes('cars.map(c=>carFiles[c.m.n]).filter(Boolean)'),'Unused vehicle assets must not be fetched');
// Exercise actual placement code on the JSON map; use the same collision engine.
global.window=global;
require('./city-collision.js');
const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'city-map.json'),'utf8'));
const layout=CityCollision.validate(raw),collision=new CityCollision.CityCollision(layout);
const roadSegments=layout.roads.flatMap(r=>Array.from({length:Math.ceil(r.len/80)},(_,i,a)=>{
 const n=Math.ceil(r.len/80),t=i/n,t1=(i+1)/n;
 return {x:r.a.x+(r.b.x-r.a.x)*t,z:r.a.z+(r.b.z-r.a.z)*t,x1:r.a.x+(r.b.x-r.a.x)*t1,z1:r.a.z+(r.b.z-r.a.z)*t1,dx:r.dx,dz:r.dz,len:r.len/n,w:r.width,k:r.lanes===4?0:1,name:r.name};
}));
const P={set(x,y,z){Object.assign(this,{x,y,z})}};
const cars=['Ford Mustang Shelby GT500','Lamborghini Aventador'].map(n=>({m:{n},g:{visible:true,position:{set(x,y,z){Object.assign(this,{x,y,z})}},rotation:{set(){}}}}));
const place=extract(adapter,' function placeCars(){',' function initTraffic(){');
vm.runInContext(place+'\nplaceCars()',vm.createContext({
 cars,roadSegments,procedural:true,photo:false,startingCarName:'Ford Mustang Shelby GT500',generated:{layout,collision},chunks:new Map(),key:()=>'',P,pa:0,yaw:0,pit:0,
 boxFree:(x,z,r)=>!collision.blocked(x,z,r),collideCity:(p,r)=>collision.resolve(p,r),gh:(x,z)=>collision.heightAt(x,z),
 settleWalker(){},closestRoad:()=>({a:roadSegments[0]}),roadHeading:a=>Math.atan2(a.dx,a.dz),me:{position:{copy(){}}},cam:{position:{set(){}},lookAt(){}}
}));
assert(cars.every(c=>c.g.visible&&!collision.blocked(c.g.position.x,c.g.position.z,2)));
assert(Math.hypot(cars[0].g.position.x-cars[1].g.position.x,cars[0].g.position.z-cars[1].g.position.z)>16);
assert.equal(cars[0].g.position.x,raw.spawn.x);assert.equal(cars[0].g.position.z,raw.spawn.z);
console.log('PASS Riverside placement: Mustang at spawn, Lamborghini safely parked separately.');
