/* Original lightweight visual animation layer. Source models and physics stay intact.
   Door pieces are partitioned from the supplied triangle meshes; a closed car uses
   the unchanged original geometry. All effects use fixed-size buffers. */
(function(root){
'use strict';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const rigs=new WeakMap(),poses=new WeakMap(),suspensions=new WeakMap();
function visual(o,g){
 if(!o.isMesh)return false;
 const wheels=g.userData.wh?.sp||[];
 for(let p=o;p&&p!==g;p=p.parent)if(p.userData.animVisual||p.userData.driver||p.userData.damageDetail||p.userData.clearCabin||wheels.includes(p))return false;
 return !/wheel|tyre|tire|rim|brake|headlight|taillight|exhaust|grille|logo|underbody/i.test(o.name||'');
}
function meshes(T,c){
 const g=c.g,inv=new T.Matrix4().copy(g.matrixWorld).invert(),out=[];
 g.updateMatrixWorld(true);inv.copy(g.matrixWorld).invert();
 g.traverse(o=>{if(visual(o,g)&&o.visible&&o.geometry?.attributes.position)out.push({mesh:o,matrix:new T.Matrix4().multiplyMatrices(inv,o.matrixWorld)});});
 return out;
}
function bounds(T,parts){
 const b=new T.Box3(),v=new T.Vector3();
 for(const {mesh,matrix} of parts){const a=mesh.geometry.attributes.position;for(let i=0;i<a.count;i++)b.expandByPoint(v.fromBufferAttribute(a,i).applyMatrix4(matrix));}
 return b;
}
function planeSplit(poly,plane){
 const a=[],b=[];
 for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],dp=plane(p.p),dq=plane(q.p);
  (dp>=-1e-7?a:b).push(p);
  if((dp>=-1e-7)!==(dq>=-1e-7)){
   const t=clamp(dp/(dp-dq)),r={p:p.p.map((v,j)=>v+(q.p[j]-v)*t),a:p.a.map((v,j)=>v.map((w,k)=>w+(q.a[j][k]-w)*t))};
   a.push(r);b.push(r);
  }
 }
 return [a,b];
}
// Convex triangle partition with interpolated positions/normals/UVs; no gaps
// at the hinge when the source car is shown closed.
function partition(T,geometry,matrix,planes){
 const keys=Object.keys(geometry.attributes).filter(k=>['position','normal','uv','uv2','color','tangent'].includes(k)),attrs=keys.map(k=>geometry.attributes[k]),position=geometry.attributes.position;
 const index=geometry.index,count=index?index.count:position.count,cache=new Array(position.count),v=new T.Vector3();
 const vertex=i=>cache[i]||(cache[i]={p:v.fromBufferAttribute(position,i).applyMatrix4(matrix).toArray(),a:attrs.map(a=>Array.from({length:a.itemSize},(_,j)=>a.isInterleavedBufferAttribute?a.data.array[i*a.data.stride+a.offset+j]:a.array[i*a.itemSize+j]))});
 const make=()=>({values:keys.map(()=>[]),groups:[],count:0,last:-1});
 const picked=make(),rest=make();
 function emit(out,poly,material){
  if(poly.length<3)return;
  for(let i=1;i+1<poly.length;i++){
   const tri=[poly[0],poly[i],poly[i+1]];
   const a=tri[0].p,b=tri[1].p,c=tri[2].p;
   if(Math.hypot(...new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).cross(new T.Vector3(c[0]-a[0],c[1]-a[1],c[2]-a[2])).toArray())<1e-10)continue;
   if(out.last!==material){out.groups.push({start:out.count,count:0,materialIndex:material});out.last=material;}
   for(const x of tri)x.a.forEach((vals,j)=>out.values[j].push(...vals));
   out.count+=3;out.groups.at(-1).count+=3;
  }
 }
 let found=false,gi=0;
 for(let k=0;k+2<count;k+=3){
  while(gi+1<geometry.groups.length&&k>=geometry.groups[gi].start+geometry.groups[gi].count)gi++;
  const material=geometry.groups[gi]?.materialIndex??0,triangle=[vertex(index?index.getX(k):k),vertex(index?index.getX(k+1):k+1),vertex(index?index.getX(k+2):k+2)];
  if(planes.some(f=>triangle.every(p=>f(p.p)<-1e-7))){emit(rest,triangle,material);continue;}
  let inside=triangle;
  const outs=[];
  for(const f of planes){const [yes,no]=planeSplit(inside,f);if(no.length>=3)outs.push(no);inside=yes;if(inside.length<3)break;}
  if(inside.length<3){emit(rest,triangle,material);continue;}
  found=true;for(const poly of outs)emit(rest,poly,material);emit(picked,inside,material);
 }
 if(!found||!picked.count)return null;
 function build(out){if(!out.count)return null;const g=new T.BufferGeometry();
  keys.forEach((k,j)=>{const a=attrs[j];g.setAttribute(k,new T.BufferAttribute(new (a.array||a.data.array).constructor(out.values[j]),a.itemSize,a.normalized));});
  if(geometry.groups.length)for(const p of out.groups)g.addGroup(p.start,p.count,p.materialIndex);
  g.computeBoundingBox();g.computeBoundingSphere();return g;
 }
 return {door:build(picked),rest:build(rest)};
}
function profile(T,c,b,side){
 const sz=b.getSize(new T.Vector3()),cx=(b.min.x+b.max.x)/2,cz=(b.min.z+b.max.z)/2,H=b.max.y-b.min.y,lo=b.min.y;
 const name=c.m.id||c.m.n||'',van=/humvee|van|bus|terrano|pickup/i.test(name),lambo=/aventador/i.test(name);
 return {x:cx+side*sz.x*.43,z:cz+sz.z*(van?.13:.16),bottom:lo+H*(van?.37:.29),top:lo+H*(van?.92:.95),rear:cz-sz.z*(van?.15:.19),front:cz+sz.z*(van?.15:.18),middle:cx,side,lambo,H,W:sz.x,L:sz.z,lo};
}
function buildDoor(T,c,side){
 const list=meshes(T,c);if(!list.length)return null;const b=bounds(T,list);if(b.isEmpty())return null;
 // Explicit Mustang nodes can move without any geometric partition.
 const p=profile(T,c,b,side),named=list.filter(o=>/door(?:glass)?[._]/i.test(o.mesh.name)&&(()=>{const a=o.mesh.geometry.boundingBox||new T.Box3().setFromBufferAttribute(o.mesh.geometry.attributes.position);return side*(a.getCenter(new T.Vector3()).applyMatrix4(o.matrix).x-p.middle)>0;})());
 if(named.length){const box=bounds(T,named);p.z=box.max.z;p.x=side>0?box.max.x:box.min.x;p.bottom=box.min.y;p.top=box.max.y;}
 const group=new T.Group(),pivot=new T.Group(),fixed=new T.Group();group.name='Animated side door';group.userData.animVisual=true;group.add(pivot,fixed);pivot.position.set(p.x,p.bottom,p.z);
 const original=[],copies=[];
 const planes=[a=>side*(a[0]-p.middle)-p.W*.22,a=>a[1]-p.bottom,a=>p.top-a[1],a=>a[2]-p.rear,a=>p.front-a[2],a=>side*(a[0]-p.middle)-p.W*(.18+.09*clamp((a[1]-p.bottom)/(p.top-p.bottom)))];
 for(const part of named.length?named:list){
  const m=part.mesh;let result;
  if(named.length)result={door:m.geometry.clone(),rest:null};else result=partition(T,m.geometry,part.matrix,planes);
  if(!result)continue;
  const d=new T.Mesh(result.door,m.material);result.door.applyMatrix4(part.matrix).translate(-p.x,-p.bottom,-p.z);d.castShadow=m.castShadow;d.receiveShadow=m.receiveShadow;pivot.add(d);copies.push(d);
  if(result.rest){result.rest.applyMatrix4(part.matrix);const r=new T.Mesh(result.rest,m.material);r.castShadow=m.castShadow;r.receiveShadow=m.receiveShadow;fixed.add(r);copies.push(r);}
  original.push(m);
 }
 if(!original.length)return null;
 c.g.add(group);group.visible=false;return {group,pivot,original,copies,p,revision:c.damage?.revision||0,open:false};
}
function disposeDoor(r){if(!r)return;for(const m of r.original)m.visible=true;for(const o of r.copies)o.geometry.dispose();r.group.parent?.remove(r.group);}
function setDoor(T,c,side,amount){
 const s=side<0?-1:1;let map=rigs.get(c.g);if(!map){map=new Map();rigs.set(c.g,map);}
 let r=map.get(s);amount=clamp(amount);
 if(!amount){if(r&&r.open){r.original.forEach(m=>m.visible=true);r.group.visible=false;r.open=false;}return r;}
 if(r&&r.revision!==(c.damage?.revision||0)){disposeDoor(r);r=null;map.delete(s);}
 if(!r){r=buildDoor(T,c,s);if(!r)return null;map.set(s,r);}
 if(!r.open){r.original.forEach(m=>m.visible=false);r.group.visible=true;r.open=true;}
 if(r.p.lambo){r.pivot.rotation.set(amount*1.10,s*amount*.16,s*amount*.07,'YXZ');}
 else r.pivot.rotation.set(0,-s*amount*1.06,0);
 return r;
}
function closeDoors(T,c){if(c)for(const s of [-1,1])setDoor(T,c,s,0);}
function doorLocation(T,c,side){
 c.g.updateMatrixWorld(true);const parts=meshes(T,c),b=bounds(T,parts);if(b.isEmpty())return new T.Vector3(side*(c.m.W/2+.5),0,-.1);
 const p=profile(T,c,b,side);return new T.Vector3(p.middle+side*(p.W/2+.48),0,(p.front+p.rear)*.5);
}
// Temporary avatar-only dissolve, used for the simple enter/exit transition.
// Private material clones avoid fading pedestrians or changing vehicle paint.
const avatarFades=new WeakMap();
function fadeAvatar(avatar,opacity=1){
 if(!avatar)return;opacity=clamp(opacity);let list=avatarFades.get(avatar);
 if(opacity>=.999){
  if(list){for(const a of list){a.mesh.material=a.material;a.mesh.castShadow=a.shadow;for(const m of a.clones)m.dispose();}avatarFades.delete(avatar);}
  return;
 }
 if(!list){list=[];avatar.traverse(o=>{
  if(!o.isMesh||!o.visible||!o.material)return;
  const material=o.material,originals=Array.isArray(material)?material:[material],clones=originals.map(m=>{const copy=m.clone();copy.transparent=true;copy.depthWrite=false;return copy;});
  list.push({mesh:o,material,shadow:o.castShadow,clones,opacities:originals.map(m=>m.opacity??1)});o.material=Array.isArray(material)?clones:clones[0];o.castShadow=false;
 });avatarFades.set(avatar,list);}
 for(const a of list)a.clones.forEach((m,i)=>{m.opacity=a.opacities[i]*opacity;});
}
function restoreAvatar(avatar){const a=poses.get(avatar);if(a){for(const [b,q] of a)b.quaternion.copy(q);poses.delete(avatar);}}
function poseAvatar(T,avatar,{jump=0,land=0,board=0,reach=0,rise=0}={}){
 if(!avatar)return;const a=[],angles={UpperLegL:-(jump*.27+land*.24+board*.85+rise*.4),UpperLegR:-(jump*.34+land*.24+board*.85+rise*.4),LowerLegL:jump*.54+land*.48+board*1.25+rise*.7,LowerLegR:jump*.65+land*.48+board*1.25+rise*.7,UpperArmL:-jump*.23-board*.28-reach*.35,UpperArmR:-jump*.28-board*.48-reach*.9,LowerArmL:-jump*.18,LowerArmR:-reach*.45,Head:board*.18};
 // Rig axes differ between mirrored limbs. Use the avatar's lateral axis,
 // converted to each joint's local frame, so knees bend forward/back, not sideways.
 if(!Object.values(angles).some(x=>Math.abs(x)>1e-4))return;
 avatar.updateWorldMatrix(true,true);
 const lateral=new T.Vector3(1,0,0).applyQuaternion(avatar.getWorldQuaternion(new T.Quaternion()));
 const q=new T.Quaternion(),axis=new T.Vector3(),turn=new T.Quaternion();
 for(const [name,x] of Object.entries(angles)){const b=avatar.getObjectByName(name);if(!b||Math.abs(x)<1e-4)continue;
   a.push([b,b.quaternion.clone()]);b.getWorldQuaternion(q);axis.copy(lateral).applyQuaternion(q.invert()).normalize();b.quaternion.multiply(turn.setFromAxisAngle(axis,x));b.updateWorldMatrix(false,true);
 }
 poses.set(avatar,a);
}
function suspensionModel(T,c){
 let s=suspensions.get(c.g);if(s)return s;
 const g=c.g,wheels=g.userData.wh?.sp||[],children=[];
 const includesWheel=o=>wheels.some(w=>{for(let p=w;p&&p!==g;p=p.parent)if(p===o)return true;return false;});
 function scan(o){if(o.userData.driver||o.userData.animVisual||o.userData.damageDetail||o.userData.clearCabin||wheels.includes(o))return;if(!includesWheel(o)){children.push({o,position:o.position.clone(),quaternion:o.quaternion.clone(),scale:o.scale.clone()});return;}for(const k of o.children)scan(k);}
 if(wheels.length)for(const k of g.children)scan(k); // skip one-piece wheel shells rather than shift grounded tyres.
 s={children,pitch:0,roll:0,lastSpeed:c.speed||0,applied:false};suspensions.set(g,s);return s;
}
function restoreSuspension(c){const s=c&&suspensions.get(c.g);if(!s?.applied)return;for(const n of s.children){n.o.position.copy(n.position);n.o.quaternion.copy(n.quaternion);n.o.scale.copy(n.scale);}s.applied=false;}
function suspension(T,c,dt){
 if(!c)return;const s=suspensionModel(T,c);restoreSuspension(c);const g=c.g;
 const speed=c.speed||0,acc=clamp((speed-s.lastSpeed)/Math.max(dt,.001),-20,20);s.lastSpeed=speed;
 const air=!!c.bridgeFlight,targetPitch=air?0:clamp(-acc*.003,-.05,.05),targetRoll=air?0:clamp((c.st||0)*Math.abs(speed)*.003,-.085,.085);
 const mix=1-Math.exp(-dt*7);s.pitch+=(targetPitch-s.pitch)*mix;s.roll+=(targetRoll-s.roll)*mix;
 if(!s.children.length)return;
 g.updateMatrixWorld(true);
 const tilt=new T.Matrix4().makeRotationFromEuler(new T.Euler(s.pitch,0,s.roll,'YXZ')),pivot=new T.Vector3(0,.48,0);
 tilt.setPosition(pivot.clone().sub(pivot.clone().applyMatrix4(tilt)));
 const world=new T.Matrix4().copy(g.matrixWorld).multiply(tilt).multiply(new T.Matrix4().copy(g.matrixWorld).invert());
 for(const n of s.children){if(!n.o.parent)continue;const local=new T.Matrix4().copy(n.o.parent.matrixWorld).invert().multiply(world).multiply(n.o.matrixWorld);local.decompose(n.o.position,n.o.quaternion,n.o.scale);}
 s.applied=true;
}
function weather(T,scene,{quality=()=> 'auto',onMode=()=>{}}={}){
 const max=360,positions=new Float32Array(max*6),geo=new T.BufferGeometry(),attr=new T.BufferAttribute(positions,3);attr.setUsage(T.DynamicDrawUsage);geo.setAttribute('position',attr);
 const rain=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xbfd9f3,transparent:true,opacity:.42,depthWrite:false}));rain.frustumCulled=false;rain.visible=false;scene.add(rain);
 const drops=Array.from({length:max},()=>({x:(Math.random()-.5)*35,y:Math.random()*18,z:(Math.random()-.5)*35}));
 let mode='snow',lightning=0,delay=14,clock=0;
 function set(v){mode=['snow','clear','rain','storm','auto'].includes(v)?v:'snow';rain.visible=mode==='rain'||mode==='storm';onMode(mode);return mode;}
 function tick(dt,p,camera){
  clock+=dt;const actual=mode==='auto'?['snow','clear','rain','storm'][Math.floor(clock/75)%4]:mode;
  rain.visible=actual==='rain'||actual==='storm';const n=quality()==='low'?100:quality()==='high'?max:210;
  if(rain.visible){
   rain.position.set(p.x,p.y,p.z);for(let i=0;i<n;i++){const d=drops[i];d.y-=dt*(actual==='storm'?21:16);d.x-=dt*2;if(d.y<-1||d.x< -18){d.y=17+Math.random()*3;d.x=(Math.random()-.5)*35;d.z=(Math.random()-.5)*35;}const k=i*6;positions.set([d.x,d.y,d.z,d.x+.12,d.y+.65,d.z+.07],k);}
   attr.needsUpdate=true;geo.setDrawRange(0,n*2);
  }
  if(actual==='storm'){delay-=dt;if(delay<=0){lightning=.22;delay=12+Math.random()*14;}}else lightning=0;
  lightning=Math.max(0,lightning-dt);return {rain:rain.visible,snow:actual==='snow',flash:lightning>.01?Math.sin(Math.PI*lightning/.22)*.22:0,actual};
 }
 return {set,tick,get mode(){return mode;},rain};
}
root.CityAnimations={partition,buildDoor,setDoor,closeDoors,doorLocation,poseAvatar,restoreAvatar,fadeAvatar,suspension,restoreSuspension,weather,smooth};
})(typeof window!=='undefined'?window:globalThis);
