/* Verify all nine driveable and six traffic model types receive opaque
   cabin glass, maintaining original paint, lamp materials and indices. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.window=global;global.self=global;global.document={createElementNS:()=>{const e={};return{width:1024,height:1024,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const T=require('../engine-2.js');global.THREE=T;require('../engine-3.js');require('./city-collision.js');require('./city-tint.js');require('./city-mustang-seals.js');require('./city-popup-lights.js');require('./city-garage.js');require('./city-traffic.js');require('./city-driver.js');
const core=fs.readFileSync(path.join(__dirname,'../engine-4.js'),'utf8'),parse=b=>new Promise((r,j)=>new T.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',r,j)),file=(folder,id)=>parse(fs.readFileSync(path.join(__dirname,'../assets',folder,id+'.glb')));
function count(parts){let glass=0,paint=0;for(const {geo,material} of parts){const mats=Array.isArray(material)?material:[material],n=geo.index?.count||geo.attributes.position.count;
 const groups=Array.isArray(material)?geo.groups:[{start:0,count:n,materialIndex:0}];assert.equal(groups.reduce((s,g)=>s+g.count,0),n);
 for(const g of groups){const m=mats[g.materialIndex];if(m.userData?.cabinTint){glass+=g.count/3;assert.equal(m.transparent,false);assert.equal(m.opacity,1);assert.equal(m.depthWrite,true);assert(m.color.getHex()<=0x060606);}else paint+=g.count/3;}
 }return {glass,paint}}
function meshes(group){const parts=[];group.traverse(o=>{if(o.isMesh)parts.push({geo:o.geometry,material:o.material,name:o.name})});return parts}
(async()=>{
 for(const m of CityGarage.VEHICLES){const c=CityGarage.prepare(T,m,await file('garage',m.id));const {glass,paint}=count(meshes(c.g));assert(glass>0&&paint>0,m.id+' tint missing');assert(c.g.userData.tintedCabin);assert(!CityDriver.hasTransparentCabin(c));console.log('PASS',m.id,glass,'tinted triangles; original paint/lamp triangles',paint);}
 for(const m of CityTraffic.FLEET){const a=CityTraffic.prepare(T,m,await file('traffic',m.id));const {glass,paint}=count(a.parts);assert(glass>0&&paint>0,m.id+' tint missing');assert(a.parts.filter(p=>p.wheel).every(p=>!p.material.userData?.cabinTint));console.log('PASS',m.id,glass,'tinted traffic triangles');}
 for(const [id,key] of [['mustang','var MUS'],['lambo','function mkLambo']]){
  const b=Buffer.from(core.slice(core.indexOf(key)).match(/atob\("([^"]+)"\)/)[1],'base64'),model=(await parse(b)).scene;
  model.traverse(o=>{if(!o.isMesh)return;if(id==='mustang'){const name=o.material.name;if(CityTint.mustangCabin(o.name,name))o.material=CityTint.cabinMaterial(T);else o.material.side=T.DoubleSide;}else if(/Glass/.test(o.name))o.material=CityTint.lamboGlass(T,o);});
  const {glass,paint}=count(meshes(model));assert(glass>0&&paint>0);
  if(id==='mustang'){
   const before=new T.Box3().setFromObject(model);const seal=CityMustangSeals.install(T,model);assert(seal.geometry.attributes.position.count>0);assert.equal(seal.material.side,T.DoubleSide);const after=new T.Box3().setFromObject(model);assert(before.min.distanceTo(after.min)<.001&&before.max.distanceTo(after.max)<.001,'seam beyond model bounds');
   assert(meshes(model).filter(p=>/Bumper|Body|Hood|Door|Fender|Trunk/.test(p.name)).every(p=>p.material.side===T.DoubleSide),'original double-sided Mustang materials');
  }else{
   const glassMesh=meshes(model).find(p=>/Glass/.test(p.name));assert(Array.isArray(glassMesh.material));assert(glassMesh.material.some(m=>m.name==='Original headlamp glass'&&m.transparent));assert(glassMesh.material.some(m=>m.userData.cabinTint));
   const g=glassMesh.geo,index=g.index,pos=g.attributes.position,tint=g.groups.find(g=>glassMesh.material[g.materialIndex].userData.cabinTint);for(let i=tint.start;i<tint.start+tint.count;i++)assert(pos.getY(index.getX(i))>74,'headlight tinted');
  }
  console.log('PASS',id,glass,'tinted triangles; original headlamp material preserved');
 }
})().catch(e=>{console.error(e);process.exitCode=1});
