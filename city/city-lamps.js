/* The three Street.Lighting FBX models supplied by the project owner, converted to GLB.
   Shared meshes and replacement metal/opal glass materials; exact lens-center markers. */
(function(root){
'use strict';
const cache=new WeakMap();
function prepare(gltf,THREE){
 const types={1:{parts:[],lights:[]},2:{parts:[],lights:[]},3:{parts:[],lights:[]}},lenses=[];
 gltf.scene.updateMatrixWorld(true);
 gltf.scene.traverse(o=>{
  const marker=o.name.match(/^Lamp([123])_Light([01])$/);
  if(marker){types[marker[1]].lights.push(o.getWorldPosition(new THREE.Vector3()));return;}
  if(!o.isMesh)return;
  const m=o.material,match=m.name.match(/^Lamp([123])_(Black|Grey|Lens)$/);
  if(!match)return;
  const geo=o.geometry.clone();geo.applyMatrix4(o.matrixWorld);geo.computeBoundingSphere();
  const lens=match[2]==='Lens';
  if(lens){m.emissive.set(0);m.emissiveIntensity=0;lenses.push(m);}
  types[match[1]].parts.push({geometry:geo,material:m,lens,name:match[2]});
 });
 for(const n of [1,2,3])if(types[n].parts.length!==3||types[n].lights.length!==(n===3?2:1))throw Error('Street.Lighting.'+n+'.fbx modeli to‘liq emas');
 // Derive the pedestal and pole from the actual supplied geometry below
 // bumper/hood height, excluding overhanging lanterns.
 for(const t of Object.values(types))t.footprint=root.CityPhysics.footprint(t.parts.filter(p=>!p.lens).map(p=>({geometry:p.geometry,maxY:1.7})),THREE);
 return {types,lenses};
}
async function load(THREE,url='city/street-lamps.glb'){
 if(cache.has(THREE))return cache.get(THREE);
 const p=new Promise((resolve,reject)=>new THREE.GLTFLoader().load(url,resolve,undefined,reject)).then(g=>prepare(g,THREE));
 cache.set(THREE,p);try{return await p;}catch(e){cache.delete(THREE);throw Error('Chiroq modeli yuklanmadi: '+(e?.message||e));}
}
root.CityLamps={prepare,load};
})(window);
