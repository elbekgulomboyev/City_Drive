/* Driveable owner-supplied GLB vehicles. Visuals are baked into metre-sized,
   forward-facing (+Z) meshes while materials and textures remain unchanged.
   Separate wheel objects receive real spin and steering pivots. */
(function(root){
'use strict';
const VEHICLES=Object.freeze([
 {id:'challenger',n:'Dodge Challenger 2015',L:5.03,W:1.96,H:1.46,max:50,ac:20,c:0x8b2926,yaw:0,wheels:'wheel'},
 {id:'nissan180',n:'Nissan 180MX 1994',L:4.52,W:1.76,H:1.29,max:43,ac:15,c:0x8f342a,yaw:0,wheels:'cylinder'},
 {id:'charger',n:'Dodge Charger',L:5.08,W:1.96,H:1.46,max:47,ac:19,c:0xd23c28,yaw:0,wheels:'circle'},
 {id:'humvee',n:'Humvee',L:4.85,W:2.35,H:2.05,max:29,ac:10,c:0x9e947c,yaw:Math.PI/2,wheels:null},
 {id:'ae86',n:'Toyota AE86',L:4.21,W:1.66,H:1.35,max:37,ac:14,c:0xd9d9d4,yaw:0,wheels:'wheel'},
 {id:'gtr',n:'Nissan GT-R',L:4.65,W:1.89,H:1.36,max:57,ac:23,c:0x285cbd,yaw:0,wheels:'circle'},
 {id:'rx7',n:'Mazda RX-7',L:4.30,W:1.76,H:1.23,max:49,ac:19,c:0xdedede,yaw:0,wheels:'wheel'}
]);
function isWheel(name,type){
 const n=name.replace(/[^a-z0-9]/gi,'').toLowerCase();
 if(type==='cylinder')return /^(cylinder|cylinder001|cylinder002|cylinder005)$/.test(n);
 if(type==='circle')return /^circle(00[1-4])?$/.test(n);
 if(type==='wheel')return /^(wheel(00[1-4]|[1-4])?|[fr][lr]wheel)$/.test(n);
 return false;
}
function prepare(THREE,model,gltf){
 gltf.scene.updateMatrixWorld(true);
 const rotation=new THREE.Matrix4().makeRotationY(model.yaw),bounds=new THREE.Box3(),parts=[];
 gltf.scene.traverse(o=>{
  if(!o.isMesh)return;
  const geo=o.geometry.clone();geo.applyMatrix4(o.matrixWorld);geo.applyMatrix4(rotation);geo.computeBoundingBox();bounds.union(geo.boundingBox);
  let wheel=null;for(let p=o;p&&p!==gltf.scene;p=p.parent)if(isWheel(p.name,model.wheels)){wheel=p.name;break;}
  parts.push({geo,material:o.material,wheel,name:o.name});
 });
 if(!parts.length||bounds.isEmpty())throw Error('Avtomobil modeli bo‘sh: '+model.n);
 const size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 if(size.x<.001||size.y<.001||size.z<.001)throw Error('Avtomobil o‘lchamlari noto‘g‘ri: '+model.n);
 const transform=new THREE.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z);
 transform.premultiply(new THREE.Matrix4().makeScale(model.W/size.x,model.H/size.y,model.L/size.z));
 const wheelBounds=new Map();for(const p of parts){
  p.geo.applyMatrix4(transform);p.geo.computeBoundingBox();p.geo.computeBoundingSphere();
  if(p.wheel){if(!wheelBounds.has(p.wheel))wheelBounds.set(p.wheel,new THREE.Box3());wheelBounds.get(p.wheel).union(p.geo.boundingBox);}
  if(p.material.map)p.material.map.anisotropy=4;
 }
 // Wheel axle points use the normalized wheel bounding boxes, not the raw FBX object transforms.
 const group=new THREE.Group(),body=new THREE.Group(),wheels=new Map(),wh={sp:[],fr:[],radii:[]};group.add(body);
 for(const [key,box] of wheelBounds){
  const pivot=box.getCenter(new THREE.Vector3()),steer=new THREE.Group(),spin=new THREE.Group();
  steer.name=key+'-steer';spin.name=key+'-spin';steer.position.copy(pivot);steer.add(spin);group.add(steer);
  wh.sp.push(spin);wh.radii.push(Math.max(.16,(box.max.y-box.min.y)/2));if(pivot.z>0)wh.fr.push(steer);
  wheels.set(key,{pivot,spin});
 }
 for(const p of parts){
  const w=wheels.get(p.wheel);if(w)p.geo.translate(-w.pivot.x,-w.pivot.y,-w.pivot.z);
  const mesh=new THREE.Mesh(p.geo,p.material);mesh.name=p.name;mesh.castShadow=mesh.receiveShadow=true;
  (w?w.spin:body).add(mesh);
 }
 group.name='Driveable '+model.n;group.userData.wh=wh;group.userData.sourceModel=model.id;
 // Physics uses real metre dimensions, but the menu should preserve the
 // artist's original GLB proportions. Record the inverse normalization,
 // relative to length so the preview can apply one common overall scale.
 group.userData.showroomOriginalScale=[
  (size.x/model.W)/(size.z/model.L),
  (size.y/model.H)/(size.z/model.L),
  1
 ];
 const c={g:group,m:{...model},h:0,speed:0,st:0,uploaded:true};
 root.CityPopupLights?.install(THREE,c);
 root.CityTint?.garage(THREE,c);
 return c;
}
// Share the decoded garage models between the preview and the game.
const modelCache=new Map();
function loadOne(THREE,model,base='assets/garage/'){
 const key=base+model.id;if(!modelCache.has(key)){
  const promise=new Promise((res,rej)=>new THREE.GLTFLoader().load(key+'.glb',res,undefined,rej)).then(gltf=>prepare(THREE,model,gltf));
  modelCache.set(key,promise);promise.catch(()=>{if(modelCache.get(key)===promise)modelCache.delete(key);});
 }return modelCache.get(key);
}
async function load(THREE,base='assets/garage/'){return Promise.all(VEHICLES.map(model=>loadOne(THREE,model,base)));}
root.CityGarage={VEHICLES,prepare,loadOne,load};
})(typeof window!=='undefined'?window:globalThis);
