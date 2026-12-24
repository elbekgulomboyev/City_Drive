/* The live shadow update must use the exact rendered pose, including AI interpolation,
   even at low quality and at high speed. No GPU required. */
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),path=require('node:path');
const T=require('../engine-2.js');global.window=global;require('./city-traffic.js');
const engine=fs.readFileSync(path.join(__dirname,'../engine-5.js'),'utf8'),core=fs.readFileSync(path.join(__dirname,'../engine-4.js'),'utf8');
const makeCar=(x,z,yaw)=>({g:{position:new T.Vector3(x,0,z),rotation:{y:yaw},visible:true},m:{W:2,L:5},speed:55});
const car=makeCar(0,0,0),old=makeCar(10,5,.2),aa={taken:false,p:{x:50,z:30,yaw:1},prev:{x:40,z:26,yaw:.8},type:{W:2,L:5},speed:32};
const shadows={count:0,instanceMatrix:{needsUpdate:false},matrices:[],setMatrixAt(i,m){this.matrices[i]=m.clone();}};
const env=vm.createContext({THREE:T,CityTraffic,shadows,cars:[car],traffic:[old],streetTraffic:{agents:[aa],alpha:()=>.30},pedAgents:[],P:new T.Vector3(),dummy:new T.Object3D(),window:{cityQualityProfile:()=>({traffic:320,shadowRate:4})},gh:()=>0});
vm.runInContext(engine.slice(engine.indexOf(' function tickShadows(){'),engine.indexOf(' window.cityMovingShadow=')),env);
const xyz=i=>new T.Vector3().setFromMatrixPosition(shadows.matrices[i]);
for(let k=0;k<30;k++){
 car.g.position.set(k*1.7,0,k*2.6);old.g.position.z+=1.1;
 aa.prev={...aa.p};aa.p.x+=2.5;aa.p.z+=1.3;
 shadows.instanceMatrix.needsUpdate=false;vm.runInContext('tickShadows()',env);
 assert(shadows.instanceMatrix.needsUpdate&&shadows.count===3);
 assert(Math.abs(xyz(0).x-car.g.position.x)<1e-6&&Math.abs(xyz(0).z-car.g.position.z)<1e-6,'player shadow cannot lag');
 assert(Math.abs(xyz(1).z-old.g.position.z)<1e-6,'other car shadow cannot lag');
 const pose=CityTraffic.renderPose(aa,.3);assert(Math.abs(xyz(2).x-pose.x)<1e-6&&Math.abs(xyz(2).z-pose.z)<1e-6,'AI shadow uses identical interpolation');
}
const sh={enabled:true,needsUpdate:false},state=vm.createContext({R:{shadowMap:sh},started:true,mode:'car',cur:{speed:50},window:{},shadowFrame:0,hadMovingShadow:false,governor:{profile:{shadowEvery:6}}});
vm.runInContext(core.slice(core.indexOf('window.cityShadowTick=()=>'),core.indexOf("$('quality').onchange",core.indexOf('window.cityShadowTick=()=>'))),state);
for(let f=0;f<30;f++){sh.needsUpdate=false;vm.runInContext('window.cityShadowTick()',state);assert(sh.needsUpdate,'high quality real shadow refreshed every moving frame');}
state.cur.speed=0;sh.needsUpdate=false;vm.runInContext('window.cityShadowTick()',state);assert(sh.needsUpdate,'final settled shadow refreshed');
sh.enabled=false;sh.needsUpdate=false;vm.runInContext('window.cityShadowTick()',state);assert(!sh.needsUpdate,'low quality does not enable expensive shadow pass');
console.log('PASS synchronous player, traffic and interpolated AI shadows on every rendered frame; final real shadow refresh and low-quality bypass');
