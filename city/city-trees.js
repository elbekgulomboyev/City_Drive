/* Tree.fbx supplied by the project owner. One optimized GLB contains geometry LODs and its original embedded textures.
   The far impostor is a render of the exact model.
   All trees reuse only these meshes, never procedural placeholder trees. */
(function(root){
'use strict';
const cache=new WeakMap();
function prepare(gltf,THREE,farTexture=null){
  const levels=[[],[],[]];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o=>{
    if(!o.isMesh)return;
    const match=o.name.match(/^LOD([012])_/);
    if(!match)return;
    const level=Number(match[1]),geometry=o.geometry.clone();
    geometry.applyMatrix4(o.matrixWorld);geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const material=o.material;
    if(/leaf/i.test(o.name)){
      material.transparent=false;material.alphaTest=.42;material.depthWrite=true;material.side=THREE.DoubleSide;
    }
    if(material.map){material.map.anisotropy=4;}
    const triangles=(geometry.index?geometry.index.count:geometry.attributes.position.count)/3;
    levels[level].push({name:o.name,geometry,material,triangles});
  });
  if(levels.some(l=>l.length!==3))throw Error('Tree.fbx: daraxtning 3 ta detal darajasi to‘liq emas');
  // For distant trees, use three intersecting cards rendered from this exact FBX.
  // This keeps the original canopy silhouette and trunk, rather than sparse reduced branches.
  if(farTexture){
    farTexture.encoding=THREE.sRGBEncoding;farTexture.anisotropy=4;
    const vertices=[],uvs=[],indices=[];
    for(let n=0;n<3;n++){
      const a=n*Math.PI/3,x=Math.cos(a)*.54,z=Math.sin(a)*.54,i=vertices.length/3;
      vertices.push(-x,-.04,-z,x,-.04,z,x,1.04,z,-x,1.04,-z);
      uvs.push(0,0,1,0,1,1,0,1);indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geo.setIndex(indices);geo.computeVertexNormals();geo.computeBoundingSphere();
    const mat=new THREE.MeshLambertMaterial({map:farTexture,alphaTest:.27,transparent:false,side:THREE.DoubleSide,depthWrite:true});
    levels[2]=[{name:'Tree-fbx-impostor',geometry:geo,material:mat,triangles:6}];
  }
  return {levels,triangles:levels.map(l=>l.reduce((s,p)=>s+p.triangles,0))};
}
async function load(THREE,url='city/tree.glb'){
  if(cache.has(THREE))return cache.get(THREE);
  if(!THREE.GLTFLoader)throw Error('Tree.fbx uchun GLTFLoader topilmadi');
  const model=new Promise((resolve,reject)=>new THREE.GLTFLoader().load(url,resolve,undefined,reject));
  const far=new Promise((resolve,reject)=>new THREE.TextureLoader().load(url.replace(/tree\.glb$/,'tree-far.png'),resolve,undefined,reject));
  const pending=Promise.all([model,far]).then(([gltf,texture])=>prepare(gltf,THREE,texture));
  cache.set(THREE,pending);
  try{return await pending;}catch(e){cache.delete(THREE);throw new Error('Daraxt modeli yuklanmadi: '+(e?.message||e));}
}
function create(THREE,asset,placements,quality='auto'){
  if(!asset||!placements.length)throw Error('Daraxt modeli yoki joylari topilmadi');
  const group=new THREE.Group();group.name='Tree.fbx — instanced LOD';
  const buckets=asset.levels.map((parts,level)=>parts.map(p=>{
    const m=new THREE.InstancedMesh(p.geometry,p.material,placements.length);
    m.name='tree-fbx-LOD'+level+'-'+p.name;m.frustumCulled=false;
    // The far LOD drops shadow-map work; nearby foliage still casts natural shadows.
    m.castShadow=level!==2;m.receiveShadow=level!==2;
    m.count=0;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(m);return m;
  }));
  const obj=new THREE.Object3D(),isLow=quality==='low';
  let near=isLow?35:80,mid=isLow?110:175,far=isLow?520:790;
  let lastX=Infinity,lastZ=Infinity,timer=1,counts=[0,0,0,0];
  function update(p,force=false){
    if(!force&&Math.hypot(p.x-lastX,p.z-lastZ)<6)return;
    lastX=p.x;lastZ=p.z;
    const n=[0,0,0,0];
    for(const t of placements){
      const d=Math.hypot(t.x-p.x,t.z-p.z);
      // 3m hysteresis prevents rapid LOD switching when moving around a boundary.
      let level=d<near?0:d<mid?1:d<far?2:3;
      if(Number.isInteger(t.lod)){
        const limits=[near,mid,far];
        if(level>t.lod&&d<limits[t.lod]+3)level=t.lod;
        else if(level<t.lod&&d>limits[level]-3)level=t.lod;
      }
      t.lod=level;const i=n[level]++;
      if(level===3)continue;
      obj.position.set(t.x,t.y,t.z);obj.rotation.set(0,t.rotation,0);
      obj.scale.set(t.height*t.widthVariation,t.height,t.height*t.widthVariation);obj.updateMatrix();
      for(const m of buckets[level])m.setMatrixAt(i,obj.matrix);
    }
    for(let i=0;i<3;i++)for(const m of buckets[i]){m.count=n[i];m.visible=n[i]>0;m.instanceMatrix.needsUpdate=true;}
    counts=n;
  }
  function tick(dt,p){timer+=dt;if(timer<.2)return;timer=0;update(p);}
  function stats(){
    return {count:placements.length,lodCounts:[...counts],trianglesPerTree:[...asset.triangles],renderedTriangles:counts.slice(0,3).reduce((s,n,i)=>s+n*asset.triangles[i],0),drawCalls:buckets.reduce((s,b,i)=>s+(counts[i]?b.length:0),0)};
  }
  function setRange(range,p){[near,mid,far]=range;for(const t of placements)t.lod=undefined;update(p,true);}
  return {group,tick,update,stats,placements,setRange};
}
root.CityTrees={load,prepare,create};
})(typeof window!=='undefined'?window:globalThis);
