/* Four owner-supplied Quaternius citizens. Bake the ORIGINAL skinned walk/idle
   poses once into a shared indexed, vertex-colored mesh. Each citizen uses
   one draw call, CPU-interpolated poses and independent, distance-driven gait.
   Phones render ordinary buffers, not the fragile morph-normal GPU path. */
(function(root){
'use strict';
const MODELS=[
 {id:'man',height:1.79},{id:'woman',height:1.68},{id:'casual',height:1.65},{id:'business',height:1.83}
],WALK_FRAMES=24,IDLE_FRAMES=6,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function prepare(T,spec,gltf,keepPlayerSource=false){
 const model=gltf.scene,walk=gltf.animations.find(c=>/(?:^|[|_])Walk$/.test(c.name)),idle=gltf.animations.find(c=>/(?:^|[|_])Idle(?:_Neutral)?$/.test(c.name));
 if(!walk||!idle)throw Error('Piyoda animatsiyasi yo‘q: '+spec.id);
 model.updateMatrixWorld(true);
 const parts=[],indices=[],colors=[];let total=0;
 model.traverse(o=>{
  if(!o.isMesh)return;
  const geo=o.geometry,p=geo.attributes.position,n=geo.attributes.normal;
  if(!p||!n)throw Error('Piyoda normalari yo‘q: '+spec.id);
  const c=o.material.color||new T.Color(0xffffff);
  parts.push({o,p,n,offset:total,mat:o.material.name||''});
  for(let i=0;i<p.count;i++)colors.push(c.r,c.g,c.b);
  const index=geo.index;
  for(let i=0;i<(index?index.count:p.count);i++)indices.push(total+(index?index.getX(i):i));
  total+=p.count;
 });
 if(!total)throw Error('Piyoda modeli bo‘sh: '+spec.id);
 const mixer=new T.AnimationMixer(model),v=new T.Vector3(),tip=new T.Vector3(),n=new T.Vector3();
 const foots=[];model.traverse(o=>{if(o.isBone&&/^Foot[LR]$/i.test(o.name))foots.push(o)});
 function capture(){
  model.updateMatrixWorld(true);for(const {o} of parts)if(o.isSkinnedMesh)o.skeleton.update();
  const pos=new Float32Array(total*3),norm=new Float32Array(total*3);let minY=Infinity,maxY=-Infinity,minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(const {o,p,n:normal,offset} of parts)for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i);tip.copy(v).addScaledVector(n.fromBufferAttribute(normal,i),.01);
   if(o.isSkinnedMesh){o.boneTransform(i,v);o.boneTransform(i,tip);}
   v.applyMatrix4(o.matrixWorld);tip.applyMatrix4(o.matrixWorld).sub(v).normalize();
   const k=(offset+i)*3;pos.set([v.x,v.y,v.z],k);norm.set(tip.toArray(),k);
   minX=Math.min(minX,v.x);maxX=Math.max(maxX,v.x);minY=Math.min(minY,v.y);maxY=Math.max(maxY,v.y);minZ=Math.min(minZ,v.z);maxZ=Math.max(maxZ,v.z);
  }
  return {pos,norm,minY,maxY,minX,maxX,minZ,maxZ,feet:foots.map(o=>o.getWorldPosition(new T.Vector3()).z)};
 }
 mixer.clipAction(idle).play();mixer.setTime(0);const base=capture(),scale=spec.height/(base.maxY-base.minY),cx=(base.minX+base.maxX)/2,cz=(base.minZ+base.maxZ)/2;
 // Weld coincident surfaces of the same material for smooth lighting without
 // increasing triangle count. Preserve sharp seams and authored details.
 const weld=new Map(),neighbors=Array.from({length:total},()=>null);
 for(const {p,offset,mat} of parts)for(let i=0;i<p.count;i++){
  const k=(offset+i)*3,key=mat+':'+[0,1,2].map(j=>Math.round(base.pos[k+j]*scale/0.00018)).join(',');
  let list=weld.get(key);if(!list)weld.set(key,list=[]);list.push(offset+i);
 }
 for(const list of weld.values())if(list.length>1)for(const i of list){
  const a=i*3,ok=list.filter(j=>{const b=j*3;return base.norm[a]*base.norm[b]+base.norm[a+1]*base.norm[b+1]+base.norm[a+2]*base.norm[b+2]>.32;});
  if(ok.length>1)neighbors[i]=ok;
 }
 let idleRadius=0,walkRadius=0,footMin=Infinity,footMax=-Infinity;
 function normalized(frame,walking){
  const p=frame.pos,n=frame.norm,smooth=new Float32Array(n);
  for(let i=0;i<total;i++){
   const k=3*i;p[k]=(p[k]-cx)*scale;p[k+1]=(p[k+1]-frame.minY)*scale;p[k+2]=(p[k+2]-cz)*scale;
   const r=Math.hypot(p[k],p[k+2]);if(walking)walkRadius=Math.max(walkRadius,r);else idleRadius=Math.max(idleRadius,r);
   const list=neighbors[i];if(!list)continue;
   let x=0,y=0,z=0;for(const j of list){x+=n[j*3];y+=n[j*3+1];z+=n[j*3+2];}const len=Math.hypot(x,y,z)||1;smooth.set([x/len,y/len,z/len],k);
  }
  if(walking)for(const z of frame.feet){footMin=Math.min(footMin,z);footMax=Math.max(footMax,z);}
  return {pos:new T.BufferAttribute(p,3),normal:new T.BufferAttribute(smooth,3)};
 }
 const frames=[];
 for(const [clip,count,walking] of [[idle,IDLE_FRAMES,false],[walk,WALK_FRAMES,true]]){
  mixer.stopAllAction();mixer.clipAction(clip).reset().play();
  for(let i=0;i<count;i++){mixer.setTime(clip.duration*i/count);frames.push(normalized(capture(),walking));}
 }
 mixer.stopAllAction();
 const geo=new T.BufferGeometry();geo.setAttribute('position',frames[0].pos);geo.setAttribute('normal',frames[0].normal);geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);
 geo.morphAttributes.position=frames.map(f=>f.pos);geo.morphAttributes.normal=frames.map(f=>f.normal);geo.morphTargetsRelative=false;
 geo.computeBoundingBox();geo.computeBoundingSphere();
 // Neutral vertex lighting preserves the authored clothing/skin on GPUs
 // where the old animated Phong shader produced an entirely black silhouette.
 // The rendered mesh has ordinary position/color attributes, not morph inputs.
 const material=new T.MeshBasicMaterial({name:'Citizen · original colors',vertexColors:true,color:0xffffff,toneMapped:false});
 const stride=clamp(Number.isFinite(footMin)?2*(footMax-footMin)*scale:1.45,1.1,1.95);
 return {id:spec.id,geometry:geo,material,height:spec.height,idleRadius,walkRadius,stride,idleDuration:idle.duration,walkDuration:walk.duration,triangles:indices.length/3,playerSource:keepPlayerSource?{model,idle,walk,scale,cx,cz,bottom:base.minY}:null};
}
async function load(T,base='assets/pedestrians/',keepPlayerSource=false){
 return Promise.all(MODELS.map(async spec=>{
  const gltf=await new Promise((res,rej)=>new T.GLTFLoader().load(base+spec.id+'.glb',res,undefined,rej));
  return prepare(T,spec,gltf,keepPlayerSource);
 }));
}
// Refine the near-view silhouette using curved edge midpoints. The original
// vertex locations, garment colors and sharp material borders remain intact.
// Only near-camera people use this shared higher-detail geometry.
function refine(T,asset){
 const src=asset.geometry,pos=src.attributes.position.array,norm=src.attributes.normal.array,col=src.attributes.color.array,baseCount=pos.length/3,idx=src.index.array;
 const point=i=>[0,1,2].map(j=>Math.round(pos[i*3+j]*100000)).join(',');
 const ids=new Map(),physical=new Map(),edges=[],newIndices=[];
 function addEdge(a,b){
  const key=a<b?a+':'+b:b+':'+a;
  if(ids.has(key))return ids.get(key);
  const ka=point(a),kb=point(b),flip=ka>kb,pkey=flip?kb+'|'+ka:ka+'|'+kb;
  const e={a:flip?b:a,b:flip?a:b,index:baseCount+edges.length};edges.push(e);ids.set(key,e.index);
  const group=physical.get(pkey)||[];group.push(e);physical.set(pkey,group);return e.index;
 }
 for(let i=0;i<idx.length;i+=3){const a=idx[i],b=idx[i+1],c=idx[i+2],ab=addEdge(a,b),bc=addEdge(b,c),ca=addEdge(c,a);newIndices.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);}
 const total=baseCount+edges.length,newColor=new Float32Array(total*3);newColor.set(col);
 for(const e of edges)for(let k=0;k<3;k++)newColor[e.index*3+k]=(col[e.a*3+k]+col[e.b*3+k])*.5;
 const groups=[...physical.values()].map(group=>{
  const e=group[0],a=e.a*3,b=e.b*3;let smooth=true;
  const dot=(i,j)=>norm[i]*norm[j]+norm[i+1]*norm[j+1]+norm[i+2]*norm[j+2];
  if(dot(a,b)<.28)smooth=false;
  for(const q of group)for(const [i,j] of [[a,q.a*3],[b,q.b*3]]){
   if(dot(i,j)<.85||Math.abs(col[i]-col[j])+Math.abs(col[i+1]-col[j+1])+Math.abs(col[i+2]-col[j+2])>.025)smooth=false;
  }
  return {group,e,smooth};
 });
 const frames=src.morphAttributes.position.map((attr,f)=>{
  const p=attr.array,n=src.morphAttributes.normal[f].array,out=new Float32Array(total*3),ns=new Float32Array(total*3);out.set(p);ns.set(n);
  for(const {group,e,smooth} of groups){
   const a=e.a*3,b=e.b*3,dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2];
   let x=(p[a]+p[b])*.5,y=(p[a+1]+p[b+1])*.5,z=(p[a+2]+p[b+2])*.5;
   if(smooth){
    const da=.5*(dx*n[a]+dy*n[a+1]+dz*n[a+2]),db=-.5*(dx*n[b]+dy*n[b+1]+dz*n[b+2]);
    let ux=-.32*(da*n[a]+db*n[b]),uy=-.32*(da*n[a+1]+db*n[b+1]),uz=-.32*(da*n[a+2]+db*n[b+2]);
    const l=Math.hypot(ux,uy,uz),s=Math.min(1,.012/Math.max(l,1e-8));x+=ux*s;y+=uy*s;z+=uz*s;
   }
   for(const q of group){const i=q.index*3,a=q.a*3,b=q.b*3,nx=n[a]+n[b],ny=n[a+1]+n[b+1],nz=n[a+2]+n[b+2],l=Math.hypot(nx,ny,nz)||1;
    out.set([x,Math.max(0,y),z],i);ns.set([nx/l,ny/l,nz/l],i);}
  }
  return {p:new T.BufferAttribute(out,3),n:new T.BufferAttribute(ns,3)};
 });
 const geo=new T.BufferGeometry();geo.setAttribute('position',frames[0].p);geo.setAttribute('normal',frames[0].n);geo.setAttribute('color',new T.BufferAttribute(newColor,3));geo.setIndex(newIndices);
 geo.morphAttributes.position=frames.map(f=>f.p);geo.morphAttributes.normal=frames.map(f=>f.n);geo.computeBoundingBox();geo.computeBoundingSphere();return geo;
}
// Baked diffuse lighting from the smoothed rest-pose normals. The color
// attribute is independent of skeletal pose and shadow/lighting state.
function renderColors(T,src){
 if(src.userData.renderColors)return src.userData.renderColors;
 const c=src.attributes.color.array,n=src.attributes.normal.array,out=new Float32Array(c.length);
 for(let k=0;k<c.length;k+=3){
  const light=.78+.25*Math.max(0,n[k]*-.36+n[k+1]*.83+n[k+2]*.42)+.07*Math.max(0,n[k]*.68+n[k+1]*.28-n[k+2]*.35);
  for(let j=0;j<3;j++){
   const v=clamp(c[k+j]*light,0,1);
   // The game uses the engine's default linear framebuffer. Encode the
   // glTF linear base factor once for display, without crushing dark colors.
   out[k+j]=v<=.0031308?v*12.92:1.055*Math.pow(v,1/2.4)-.055;
  }
 }
 return src.userData.renderColors=new T.BufferAttribute(out,3);
}
function makeDrawGeometry(T,src){
 const g=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(src.attributes.position.array),3);
 p.setUsage(T.DynamicDrawUsage);g.setAttribute('position',p);g.setAttribute('color',renderColors(T,src));g.setIndex(src.index);
 // Animation frames are always inside this conservative local-space sphere.
 g.boundingSphere=new T.Sphere(new T.Vector3(0,.94,0),1.26);
 return g;
}
function updatePose(a){
 const f=a.source.morphAttributes.position,i=((a.idleClock/a.asset.idleDuration%1+1)%1)*IDLE_FRAMES,w=((a.phase%1+1)%1)*WALK_FRAMES;
 const i0=Math.floor(i),i1=(i0+1)%IDLE_FRAMES,w0=Math.floor(w),w1=(w0+1)%WALK_FRAMES;
 const q=i-i0,r=w-w0,s=a.blend,ia=f[i0].array,ib=f[i1].array,wa=f[IDLE_FRAMES+w0].array,wb=f[IDLE_FRAMES+w1].array,
       p=a.mesh.geometry.attributes.position,o=p.array;
 const x=(1-s)*(1-q),y=(1-s)*q,z=s*(1-r),v=s*r;
 for(let k=0;k<o.length;k++)o[k]=ia[k]*x+ib[k]*y+wa[k]*z+wb[k]*v;
 p.needsUpdate=true;a.poseClock=0;
}
function detail(T,a,quality,distance){
 a.poseInterval=quality==='low'?(distance<16?1/24:distance<38?1/12:distance<75?1/7:1/4):(distance<22?1/30:distance<55?1/20:1/12);
 const high=quality!=='low'&&distance<(quality==='high'?(a.detailed?40:30):(a.detailed?23:17));
 if(high===!!a.detailed)return;
 const src=high?(a.asset.detailGeometry||(a.asset.detailGeometry=refine(T,a.asset))):a.asset.geometry;
 a.source=src;
 // Separate dynamic positions per actor, shared indices/colors per model.
 // Keep both meshes' geometry objects so switching LOD doesn't re-upload assets.
 const key=high?'detailDraw':'baseDraw';
 a.mesh.geometry=a[key]||(a[key]=makeDrawGeometry(T,src));a.detailed=high;
 updatePose(a);
}
function create(T,asset,index=0){
 const baseDraw=makeDrawGeometry(T,asset.geometry),g=new T.Group(),mesh=new T.Mesh(baseDraw,asset.material);
 g.name='Animated citizen: '+asset.id;mesh.name=asset.id+' · animated';g.add(mesh);
 const size=.97+(index%5)*.015;g.scale.setScalar(size);g.visible=false;
 g.userData.citizen=asset.id;g.userData.citizenHeight=asset.height*size;
 // Actual standing body (rather than the entire outstretched walk cycle).
 g.userData.citizenRadius=clamp(asset.idleRadius*size,.25,.39);
 const actor={g,mesh,asset,size,source:asset.geometry,baseDraw,poseClock:Infinity,poseInterval:1/30,phase:(index*.317)%1,idleClock:index*.24,blend:0,a:null,t:0,speed:1.22+(index%5)*.10,side:index%2?1:-1,blockedFor:0};
 animate(actor,0,0,Infinity);return actor;
}
// Retain the original skeleton only for the local online player. Other
// players and ordinary citizens still use the lightweight baked draw path.
function createPlayer(T,asset,index,tint){
 const source=asset.playerSource;if(!source||source.inUse)return null;
 source.inUse=true;
 const {model,idle,walk,scale,cx,cz,bottom}=source;
 const g=new T.Group(),fit=new T.Group(),materials=[];
 g.name='Online local player: '+asset.id;g.userData.onlineSlot=index;
 g.scale.setScalar(.97+(index%5)*.015);
 fit.scale.setScalar(scale);fit.position.set(-cx*scale,-bottom*scale,-cz*scale);g.add(fit);fit.add(model);
 model.traverse(o=>{
  if(!o.isMesh)return;
  const previous=o.material,base=previous.color.clone().convertLinearToSRGB().multiply(tint);
  const material=new T.MeshBasicMaterial({color:base,skinning:!!o.isSkinnedMesh,toneMapped:false});
  materials.push({o,previous,base,material,frustum:o.frustumCulled});
  o.material=material;o.frustumCulled=false;
 });
 // Older citizen skeletons call the wrist PalmR/L; use aliases without
 // renaming actual bones (which would break their animation tracks).
 const lookup=g.getObjectByName.bind(g);
 g.getObjectByName=name=>lookup(name)||(name==='WristR'?lookup('PalmR'):name==='WristL'?lookup('PalmL'):undefined);
 const mixer=new T.AnimationMixer(model),actions={Idle_Neutral:mixer.clipAction(idle),Walk:mixer.clipAction(walk),Run:mixer.clipAction(walk.clone()).setEffectiveTimeScale(1.65)};
 return {g,mixer,actions,
  shade(){for(const {material,base} of materials)material.color.copy(base).multiply(asset.material.color);},
  dispose(){mixer.stopAllAction();mixer.uncacheRoot(model);fit.remove(model);for(const {o,previous,material,frustum} of materials){o.material=previous;o.frustumCulled=frustum;material.dispose();}source.inUse=false;}
 };
}
function animate(a,dt,distance,clearance=Infinity){
 a.idleClock+=dt;a.poseClock+=dt;
 if(distance>0)a.phase=(a.phase+distance/(a.asset.stride*a.size))%1;
 const moving=distance>Math.max(.00005,dt*.12),target=moving?1:0;
 const extra=a.detailed?.012:0,idle=(a.asset.idleRadius+extra)*a.size,walk=(a.asset.walkRadius+extra)*a.size,
  safe=clamp((clearance-idle-.003)/Math.max(.001,walk-idle),0,1),old=a.blend;
 a.blend=Math.min(safe,clamp(a.blend+clamp(target-a.blend,-dt*8,dt*7),0,1));
 // At collision boundaries switch pose immediately; otherwise near 30fps
 // and distance-adaptive updates avoid needless GPU bandwidth on phones.
 if(a.poseClock>=a.poseInterval||a.blend<old-.01)updatePose(a);
}
function setNight(assets,night){
 for(const a of assets)a.material.color.setRGB(night?.53:1,night?.59:1,night?.72:1);
}
function reverse(q){return {...q,x:q.x1??q.x+q.dx*q.len,z:q.z1??q.z+q.dz*q.len,x1:q.x,z1:q.z,dx:-q.dx,dz:-q.dz};}
// Split pavement paths around permanent poles, trees and other colliders.
// Both walking lanes and the connecting strip must be free before an agent
// is assigned a route; this prevents dead-end waiting against street props.
function walkableRoutes(routes,free){
 const result=[];
 for(const q of routes){
  const steps=Math.ceil(q.len/.40),step=q.len/steps;let start=null;
  const clear=s=>[-.36,0,.36].every(off=>free(q.x+q.dx*s-q.dz*off,q.z+q.dz*s+q.dx*off,.56));
  const add=(a,b)=>{
   if(b-a<7)return;
   result.push({...q,x:q.x+q.dx*a,z:q.z+q.dz*a,x1:q.x+q.dx*b,z1:q.z+q.dz*b,len:b-a});
  };
  for(let i=0;i<=steps;i++){
   const s=i*step;
   if(clear(s)){if(start===null)start=s;}
   else if(start!==null){add(start,Math.max(start,s-step));start=null;}
  }
  if(start!==null)add(start,q.len);
 }
 return result;
}
function network(routes){
 const starts=new Map(),key=(x,z)=>Math.round(x*20)+','+Math.round(z*20);
 for(const route of routes)for(const q of [route,reverse(route)]){
  const k=key(q.x,q.z);if(!starts.has(k))starts.set(k,[]);starts.get(k).push(q);
 }
 return {next(q,free=()=>true){
  const x=q.x1??q.x+q.dx*q.len,z=q.z1??q.z+q.dz*q.len,
   list=(starts.get(key(x,z))||[]).filter(n=>n.dx*q.dx+n.dz*q.dz>-.98&&Math.hypot(n.x-x,n.z-z)<.06&&free(n.x+n.dx*.25,n.z+n.dz*.25));
  // Continue on the connected pavement; turn around at a genuine dead end.
  return list.length?list[Math.floor(Math.random()*list.length)]:reverse(q);
 }};
}
root.CityPedestrians={MODELS,WALK_FRAMES,IDLE_FRAMES,prepare,load,create,createPlayer,animate,network,reverse,walkableRoutes,refine,detail,setNight};
})(typeof window!=='undefined'?window:globalThis);
