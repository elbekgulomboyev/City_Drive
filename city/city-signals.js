/* Owner-supplied Traffic Light by Quaternius. Preserve all original geometry
   and atlas except the three original signal lenses, lit by synchronized phases.
   One instanced body + three instanced lens meshes for the entire town. */
(function(root){
'use strict';
const COLORS=['red','yellow','green'],active=[0xff221b,0xffc52a,0x3dff58],
 inactive=[0x39100b,0x3c310c,0x0b2912],CYCLE=34,cache=new WeakMap();
function prepare(gltf,T){
 gltf.scene.updateMatrixWorld(true);
 let mesh;gltf.scene.traverse(o=>{if(o.isMesh&&!mesh)mesh=o});
 if(!mesh)throw Error('Svetofor GLB geometriyasi topilmadi');
 const geo=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);geo.computeBoundingBox();
 geo.translate(0,-geo.boundingBox.min.y,0);geo.computeBoundingBox();
 const uv=geo.attributes.uv,ids=geo.index,parts=[[],[],[],[]],lensX=[.17085448,.20450753,.23509619];
 // The supplied GLB uses constant atlas coordinates for the actual lens faces.
 // Split exactly those triangle indices; do not replace the model or overlay discs.
 for(let i=0;i<(ids?ids.count:geo.attributes.position.count);i+=3){
  const a=ids?ids.getX(i):i,b=ids?ids.getX(i+1):i+1,c=ids?ids.getX(i+2):i+2;
  const x=(uv.getX(a)+uv.getX(b)+uv.getX(c))/3;
  const k=lensX.findIndex(v=>Math.abs(v-x)<.00015);
  parts[k+1].push(a,b,c);
 }
 if(parts.slice(1).some(p=>p.length!==72))throw Error('Svetofor qizil/sariq/yashil linzalari aniqlanmadi');
 const slice=indices=>{const g=geo.clone();g.setIndex(indices);g.clearGroups();g.computeBoundingSphere();return g;};
 const body=slice(parts[0]),lenses=parts.slice(1).map(slice),footprint=root.CityPhysics.footprint([{geometry:body,maxY:1.65}],T);
 if(footprint.length<3)throw Error('Svetofor ustuni aniqlanmadi');
 return {body,lenses,material:mesh.material,footprint,triangleCount:parts.map(p=>p.length/3)};
}
async function load(T,url='city/traffic-light.glb'){
 if(!cache.has(T))cache.set(T,new Promise((resolve,reject)=>new T.GLTFLoader().load(url,resolve,undefined,reject)).then(g=>prepare(g,T)));
 try{return await cache.get(T)}catch(e){cache.delete(T);throw e;}
}
function hash(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
function plan(layout){
 const junctions=new Map();
 for(const r of layout.roads)for(const [id,p,dx,dz] of [[r.from,r.a,-r.dx,-r.dz],[r.to,r.b,r.dx,r.dz]]){
  if(!junctions.has(id))junctions.set(id,{id,x:p.x,z:p.z,half:0,approaches:[]});
  const n=junctions.get(id);n.half=Math.max(n.half,r.width/2);
  n.approaches.push({road:r,dx,dz});
 }
 for(const [id,n] of junctions){
  if(n.approaches.length<3){junctions.delete(id);continue;}
  // Opposite approaches share a green phase. Perpendicular approaches never
  // share green. Deterministic offset reduces simultaneous queueing citywide.
  const a=n.approaches[0];n.offset=(hash(id)%CYCLE);
  for(const b of n.approaches)b.axis=Math.abs(a.dx*b.dx+a.dz*b.dz)>.7?0:1;
 }
 function phase(id,roadId,time){
  const n=junctions.get(id),a=n?.approaches.find(x=>x.road.id===roadId);if(!a)return null;
  const t=((time+n.offset)%CYCLE+CYCLE)%CYCLE,group=t<17?0:1,local=t%17;
  if(local>=15||group!==a.axis)return 'red';
  return local<12?'green':'yellow';
 }
 return {junctions,phase};
}
function install(T,layout,collision,heightAt,asset){
 const network=plan(layout),placements=[],unplaced=[];
 for(const n of network.junctions.values())for(const a of n.approaches){
  const r=a.road,yaw=Math.atan2(-a.dx,-a.dz),scale=r.width>=20?1.33:1.20;
  // Near-side right verge. Face the inbound cars; the original -X cantilever
  // then reaches left over the approaching carriageway, never over the pavement.
  let placed=null;
  for(const along of [1.4,2.5,3.6,4.8,6,8,11,13]){for(const setback of [1.05,1.6,2.15,.65,2.6]){
   const x=n.x-a.dx*(n.half+along)-a.dz*(r.width/2+setback),z=n.z-a.dz*(n.half+along)+a.dx*(r.width/2+setback);
   if(collision.blocked(x,z,.34*scale))continue;
   const y=heightAt(x,z),poly=root.CityPhysics.transform(asset.footprint.map(p=>p.map(v=>v*scale)),x,z,yaw);
   if(collision.blockedPolygon(poly))continue;
   collision.addPolygon(poly,'traffic-signal');
   placed={nodeId:n.id,roadId:r.id,x,y,z,yaw,scale,dx:a.dx,dz:a.dz,axis:a.axis};break;
  }if(placed)break;}
  if(placed)placements.push(placed);else unplaced.push({nodeId:n.id,roadId:r.id});
 }
 const group=new T.Group();group.name='Quaternius traffic lights';
 const body=new T.InstancedMesh(asset.body,asset.material,placements.length);body.name='traffic-signal-original-body';body.castShadow=true;body.receiveShadow=true;body.frustumCulled=false;group.add(body);
 const lamps=asset.lenses.map((geo,i)=>{const m=new T.InstancedMesh(geo,new T.MeshBasicMaterial({color:0xffffff,toneMapped:false}),placements.length);m.name='traffic-signal-'+COLORS[i]+'-lens';m.frustumCulled=false;group.add(m);return m;});
 const dummy=new T.Object3D(),colors=active.map(c=>new T.Color(c)),off=inactive.map(c=>new T.Color(c)),current=[];
 placements.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.rotation.y=p.yaw;dummy.scale.setScalar(p.scale);dummy.updateMatrix();body.setMatrixAt(i,dummy.matrix);for(const m of lamps)m.setMatrixAt(i,dummy.matrix);});
 for(const m of [body,...lamps])m.instanceMatrix.needsUpdate=true;
 function update(time){
  let changed=false;
  for(let i=0;i<placements.length;i++){const p=placements[i],state=network.phase(p.nodeId,p.roadId,time);if(current[i]===state)continue;current[i]=state;changed=true;for(let c=0;c<3;c++)lamps[c].setColorAt(i,COLORS[c]===state?colors[c]:off[c]);}
  if(changed)for(const m of lamps)m.instanceColor.needsUpdate=true;
 }
 update(0);
 // If a custom map leaves no room for a pole, do not create an invisible red signal.
 const visible=new Set(placements.map(p=>p.nodeId+'|'+p.roadId));
 return {group,placements,unplaced,junctions:network.junctions,update,phase:(id,road,time)=>visible.has(id+'|'+road)?network.phase(id,road,time):null,body,lamps,states:()=>current.slice()};
}
root.CitySignals={load,prepare,plan,install,CYCLE};
})(typeof window!=='undefined'?window:globalThis);
