const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
global.window=global;global.self=global;
global.document={createElementNS:()=>{const e={};return {width:1024,height:1024,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const T=require('../engine-2.js');global.THREE=T;require('../engine-3.js');require('./city-popup-lights.js');require('./city-tint.js');require('./city-garage.js');require('./city-collision.js');
const core=fs.readFileSync(path.join(__dirname,'../engine-4.js'),'utf8');
const extras=core.slice(core.indexOf('function extras(dt)'),core.indexOf('// 2.0:',core.indexOf('function extras(dt)')));
const shown=o=>{for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;};
function rayToLens(c){
 c.g.updateMatrixWorld(true);
 const lenses=[];c.g.traverse(o=>{if(o.isMesh&&c.popupLights.lenses.includes(o.material))lenses.push(o)});
 for(const o of lenses){
  const center=new T.Box3().setFromObject(o).getCenter(new T.Vector3()),eye=new T.Vector3(center.x,center.y+.04,5);
  const hits=new T.Raycaster(eye,center.clone().sub(eye).normalize()).intersectObject(c.g,true).filter(h=>shown(h.object));
  // Dark housing flutes and lens cover are part of the same pop-up unit.
  const inUnit=h=>{for(let p=h?.object;p;p=p.parent)if(c.popupLights.hinges.some(x=>x.pivot===p))return true;return false};
  if(c.popupLights.amount===1)assert(inUnit(hits[0]),'front ray did not see open lamp '+c.m.n);
  else if(c.popupLights.amount===0)assert(!inUnit(hits[0])||hits[0].object.name==='Original hood skin','closed lamp is still exposed '+c.m.n);
 }
}
function parse(b){return new Promise((res,rej)=>new T.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',res,rej))}
(async()=>{
 const cars=[];
 for(const m of CityGarage.VEHICLES){
  const data=fs.readFileSync(path.join(__dirname,'../assets/garage',m.id+'.glb'));
  const c=CityGarage.prepare(T,m,await parse(data));cars.push(c);
  assert.equal(!!c.popupLights,['ae86','nissan180','rx7'].includes(m.id));
 }
 // Compare every visible closed panel against the untouched owner-supplied
 // model, including both far corners where a rectangular box previously
 // could poke through the hood.
 const toyota=cars.find(c=>c.m.id==='ae86'),saved=global.CityPopupLights;
 global.CityPopupLights=undefined;
 const original=CityGarage.prepare(T,toyota.m,await parse(fs.readFileSync(path.join(__dirname,'../assets/garage/ae86.glb'))));
 global.CityPopupLights=saved;
 function cast(car,origin,direction){
  car.g.updateMatrixWorld(true);
  return new T.Raycaster(origin,direction).intersectObject(car.g,true).find(h=>shown(h.object));
 }
 for(const sign of [-1,1])for(let x=.23;x<=.64;x+=.011)for(let z=1.58;z<=2.034;z+=.011){
  const o=new T.Vector3(sign*x,3,z),d=new T.Vector3(0,-1,0),a=cast(original,o,d),b=cast(toyota,o,d);
  if(a&&b)assert(Math.abs(a.point.y-b.point.y)<.001,'closed AE86 hood no longer matches the original');
  else assert.equal(!!a,!!b,'closed AE86 hood gained a hole');
 }
 for(const h of toyota.popupLights.hinges){
  assert(!h.housing.visible,'hidden headlight shell must not protrude in daylight');
  assert.equal(h.housing.children.length,3,'unbatched lamp body');
  assert.equal(h.housing.position.length(),0,'housing must rotate with the lid without sliding');
  const lid=h.pivot.children.find(o=>o.name==='Original hood skin');
  assert.equal(lid.geometry.attributes.position.count,24,'must use exactly eight model-native headlight cap triangles');
  assert(h.anchor&&Math.abs(h.anchor.position.x)>.47&&Math.abs(h.anchor.position.x)<.49&&h.anchor.position.z>1.82&&h.anchor.position.z<1.85,'hinge is not on the factory cover seam');
 }
 console.log('PASS exact original closed AE86 hood across both panels; hidden shell and single rigid hinge');
 const env=vm.createContext({window:{CityPopupLights},cars,mode:'walk',cur:null,night:false,punk(){},sound(){},hl:{intensity:0}});
 vm.runInContext(extras,env);const tick=(dt)=>vm.runInContext('extras('+dt+')',env);
 for(const c of cars.filter(c=>c.popupLights)){
  const p=c.popupLights;assert.equal(p.hinges.length,2);assert.equal(p.progress,0);assert(p.lenses.every(m=>m.emissiveIntensity===0));assert.equal(CityPopupLights.beam(c),0);
  for(const {pivot,closed,hideClosed} of p.hinges){assert.equal(pivot.rotation.x,closed);assert.equal(pivot.visible,!hideClosed);assert(pivot.children.length>0);}
  rayToLens(c);
  if(c.m.id==='ae86'){
   // The closed lid actually reconstructs the upper hood cut from the atlas.
   c.g.updateMatrixWorld(true);
   const hits=new T.Raycaster(new T.Vector3(.48,3,1.90),new T.Vector3(0,-1,0)).intersectObject(c.g,true);
   assert.equal(hits[0].object.name,'Original hood skin');
   assert(hits[0].point.y>.74&&hits[0].point.y<.83);
  }
 }
 // Check that the first frame has no suddenly protruding light geometry.
 const hoodPoints=[[.54,1.71],[.694,1.842],[.584,1.842],[.46,1.82],[.46,1.91],[.48,2.016],[.36,2.0],[.596,1.99]];
 function topY(c){c.g.updateMatrixWorld(true);return hoodPoints.map(([x,z])=>new T.Raycaster(new T.Vector3(x,3,z),new T.Vector3(0,-1,0)).intersectObject(c.g,true).find(h=>shown(h.object))?.point.y||0);}
 const beforeHood=cars.filter(c=>c.popupLights).map(c=>[c,topY(c)]);
 env.night=true;tick(.05);
 for(const [c,before] of beforeHood){const now=topY(c);assert(now.every((y,i)=>y-before[i]<.016),'opening jumps at first frame '+c.m.n);}
 for(let i=0;i<7;i++)tick(.05);
 for(const c of cars.filter(c=>c.popupLights)){
  const p=c.popupLights;assert(p.progress>.2&&p.progress<.4);assert(p.hinges.every(h=>h.pivot.visible&&h.pivot.rotation.x!==h.open&&h.pivot.rotation.x!==h.closed));
 }
 for(let i=0;i<30;i++)tick(.05);
 for(const c of cars.filter(c=>c.popupLights)){
  const p=c.popupLights;assert.equal(p.progress,1);assert.equal(p.beam,1);assert(p.lenses.every(m=>m.emissiveIntensity>2));
  for(const h of p.hinges){assert.equal(h.pivot.rotation.x,h.open);}
  c.g.updateMatrixWorld(true);
  rayToLens(c);
  if(c.m.id==='nissan180'){
   assert(!c.g.getObjectByName('Original-paint recessed headlight cover'),'stale static cover clips the opening');
   assert.equal(p.kind,'nissan-integrated');
   for(const unit of p.hinges){
    const lens=unit.housing.children.find(o=>o.name==='Nissan rectangular headlight lens'),shell=unit.housing.children.find(o=>o.name==='Nissan sealed pop-up side housing'),
      lid=unit.pivot.children.find(o=>o.name==='Nissan moving body-colour headlight lid');
    assert(lens&&shell&&lid,'complete integrated Nissan pop-up');
    assert(!lens.material.userData.cabinTint&&lens.material.emissiveIntensity>2,'headlight was mistaken for a cabin window');
    const b=new T.Box3().setFromObject(lens),bodyBox=new T.Box3().setFromObject(shell),w=b.max.x-b.min.x,h=b.max.y-b.min.y;
    assert(w>.18&&w<.27&&h>.075&&h<.22&&w/h>1.1,'Nissan rectangular lens geometry');
    assert(bodyBox.min.z<unit.anchor.position.z+.025&&bodyBox.max.z>=b.min.z&&bodyBox.max.y>=b.max.y,'continuous lamp sidewalls');
    for(const u of [.2,.5,.8])for(const v of [.18,.5,.82]){
     const x=b.min.x+w*u,y=b.min.y+h*v,eye=new T.Vector3(x,y,5);
     const hit=cast(c,eye,new T.Vector3(0,0,-1));
     assert(hit&&(hit.object===lens||hit.object.name==='Nissan lens flutes'),'Nissan headlamp rectangle hidden by red cover, sidewall or tint');
    }
   }
   console.log('PASS Nissan complete moving lid, sidewall and illuminated rectangular lens visible across all nine front samples');
  }
  if(c.m.id==='ae86')for(const unit of p.hinges){
   const lens=unit.housing.children.find(o=>o.name==='AE86 rectangular glass lens'),body=unit.housing.children.find(o=>o.name==='AE86 tapered integrated housing'),lid=unit.pivot.children.find(o=>o.name==='Original hood skin');
   assert(lens&&body&&lid&&unit.housing.visible,'missing integrated lamp');
   const pos=lens.geometry.attributes.position,points=[];
   for(let i=0;i<pos.count;i++)points.push(new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(lens.matrixWorld));
   assert(Math.max(...points.map(v=>v.z))-Math.min(...points.map(v=>v.z))<.025,'open lens must face almost straight forward along the actual slanted front edge');
   const bounds=new T.Box3().setFromPoints(points);
   const w=bounds.max.x-bounds.min.x,h=bounds.max.y-bounds.min.y;
   assert(w>.20&&w<.24&&h>.12&&h<.17&&w/h>1.25&&w/h<1.85,'incorrect stock lens proportions');
   assert(Math.abs((bounds.min.x+bounds.max.x)/2)>.46&&Math.abs((bounds.min.x+bounds.max.x)/2)<.50&&bounds.min.z>1.99&&bounds.max.z<2.04,'lens is not above the factory amber turn signal');
   // Each lens has a connected, fully modelled shell from bezel back to its
   // hood hinge, not a box balanced above a separate flap.
   const shell=body.geometry.attributes.position,verts=[];
   for(let i=0;i<shell.count;i++)verts.push(new T.Vector3().fromBufferAttribute(shell,i).applyMatrix4(body.matrixWorld));
   const box=new T.Box3().setFromPoints(verts);
   assert(box.min.z<unit.anchor.position.z+.015&&box.max.z>=bounds.max.z-.004);
   assert(box.max.y>=bounds.max.y+.006&&box.min.y<bounds.min.y);
   assert(unit.housing.position.length()===0);
  }
  const b=new T.Box3().setFromObject(c.g);assert(b.min.y>-.01&&b.max.z<c.m.L/2+.10);
  console.log('PASS',c.m.n,'day to night, both lamps, original geometry, illuminated lenses');
 }
 env.night=false;tick(.05);for(const c of cars.filter(c=>c.popupLights)){assert(c.popupLights.progress<1&&c.popupLights.progress>.9);assert(c.popupLights.beam===0)}
 // Reverse the switch mid-animation; no snap to either end.
 for(let i=0;i<10;i++)tick(.05);
 const before=cars.find(c=>c.popupLights).popupLights.progress;
 env.night=true;tick(.05);assert(cars.find(c=>c.popupLights).popupLights.progress>before&&cars.find(c=>c.popupLights).popupLights.progress<1);
 env.night=false;for(let i=0;i<40;i++)tick(.05);
 for(const c of cars.filter(c=>c.popupLights)){assert.equal(c.popupLights.progress,0);assert.equal(c.popupLights.beam,0);for(const h of c.popupLights.hinges)assert.equal(h.pivot.rotation.x,h.closed);}
 console.log('PASS smooth closing, reversal without snapping, unchanged other four vehicles');
})().catch(e=>{console.error(e);process.exitCode=1});
