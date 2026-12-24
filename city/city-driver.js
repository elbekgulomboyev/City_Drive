/* A seated copy of the actual player model, attached in vehicle-local space.
   The walking avatar and its animation mixer remain unchanged. */
(function(root){
'use strict';
const seats={
 'Ford Mustang Shelby GT500':{x:.44,z:.32,top:1.45,s:.82},
 'Lamborghini Aventador':{x:.43,z:.03,top:1.08,s:.69},
 challenger:{x:.38,z:-.13,top:1.36,s:.78},
 nissan180:{x:.367,z:-.16,top:1.21,s:.70},
 charger:{x:.40,z:-.22,top:1.37,s:.80},
 humvee:{x:.48,z:.10,top:1.77,s:.85},
 ae86:{x:.35,z:-.18,top:1.25,s:.73},
 gtr:{x:.39,z:-.22,top:1.27,s:.74},
 rx7:{x:.38,z:-.25,top:1.14,s:.66}
};
let avatar=null,driver=null,current=null;
function bake(T,model){
 model.updateMatrixWorld(true);
 const bones=new Map(),skins=[],snap=[];
 model.traverse(o=>{if(o.isBone){bones.set(o.name,o);snap.push([o,o.position.clone(),o.quaternion.clone(),o.scale.clone()]);}if(o.isSkinnedMesh)skins.push(o)});
 if(!skins.length||!bones.has('Body'))return null;
 const skeletons=new Set(skins.map(o=>o.skeleton));for(const s of skeletons)s.pose();
 model.updateMatrixWorld(true);
 const v=(x,y,z)=>new T.Vector3(x,y,z),pos=o=>o.getWorldPosition(new T.Vector3()),q=o=>o.getWorldQuaternion(new T.Quaternion());
 const aim=(name,child,direction)=>{
  const bone=bones.get(name);if(!bone)return;
  const old=q(bone),from=child?pos(bones.get(child)).sub(pos(bone)).normalize():v(0,1,0).applyQuaternion(old).normalize();
  const next=new T.Quaternion().setFromUnitVectors(from,direction.normalize()).multiply(old);
  bone.quaternion.copy(q(bone.parent).invert().multiply(next));model.updateMatrixWorld(true);
 };
 for(const [side,sign] of [['L',1],['R',-1]]){
  aim('UpperLeg'+side,'LowerLeg'+side,v(sign*.08,-.18,1));
  aim('LowerLeg'+side,null,v(0,-1,.32));
  const foot=bones.get('Foot'+side),knee=bones.get('LowerLeg'+side);
  if(foot&&knee){const point=pos(knee).add(v(0,-.39,.12));foot.position.copy(foot.parent.worldToLocal(point));model.updateMatrixWorld(true);}
  aim('UpperArm'+side,'LowerArm'+side,v(sign*.40,-.62,.57));
  aim('LowerArm'+side,'Wrist'+side,v(-sign*.10,.03,1));
 }
 const hip=pos(bones.get('Body')),out=new T.Group(),point=new T.Vector3();
 for(const o of skins){
  const geo=o.geometry.clone(),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){point.fromBufferAttribute(o.geometry.attributes.position,i);o.boneTransform(i,point);point.applyMatrix4(o.matrixWorld).sub(hip);p.setXYZ(i,point.x,point.y,point.z)}
  geo.deleteAttribute('skinIndex');geo.deleteAttribute('skinWeight');p.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
  const material=o.material.clone();material.skinning=false;
  const m=new T.Mesh(geo,material);m.name=o.name;m.castShadow=false;out.add(m);
 }
 for(const [o,p,r,s] of snap){o.position.copy(p);o.quaternion.copy(r);o.scale.copy(s)}model.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(out);out.userData.top=bounds.max.y;out.name='Seated player';return out;
}
function fallback(T){
 const g=new T.Group(),skin=new T.MeshLambertMaterial({color:0xd8a47f}),shirt=new T.MeshLambertMaterial({color:0x1565c0}),pants=new T.MeshLambertMaterial({color:0x263238}),hair=new T.MeshLambertMaterial({color:0x232323});
 const mesh=(geo,mat,x,y,z)=>{const m=new T.Mesh(geo,mat);m.position.set(x,y,z);g.add(m);return m};
 const limb=(a,b,r,mat)=>{a=new T.Vector3(...a);b=new T.Vector3(...b);const d=b.clone().sub(a);const m=mesh(new T.CylinderGeometry(r,r,d.length(),8),mat,0,0,0);m.position.copy(a.add(b).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize())};
 mesh(new T.BoxGeometry(.43,.48,.26),shirt,0,.30,0);mesh(new T.SphereGeometry(.14,10,8),skin,0,.70,.035);mesh(new T.SphereGeometry(.145,10,6,0,Math.PI*2,0,Math.PI*.48),hair,0,.74,.035);
 for(const s of [-1,1]){limb([s*.11,0,0],[s*.11,-.09,.37],.09,pants);limb([s*.11,-.09,.37],[s*.11,-.44,.46],.075,pants);limb([s*.23,.45,0],[s*.27,.29,.23],.065,shirt);limb([s*.27,.29,.23],[s*.18,.35,.46],.055,skin);mesh(new T.SphereGeometry(.06,6,5),skin,s*.18,.35,.46);}
 g.name='Seated player';g.userData.top=.885;return g;
}
function installAvatar(T,model){avatar=bake(T,model);if(avatar&&current){const c=current;detach();attach(T,c)}}
// Respect the original model's materials. An opaque atlas/closed shell
// intentionally hides the seated avatar rather than cutting holes in the body
// or turning painted windows into transparent glass.
function hasTransparentCabin(c){
 if(c.g.userData.tintedCabin)return false;
 let visible=false;
 c.g.traverse(o=>{
  if(!o.isMesh||o.userData.driver)return;
  for(let p=o.parent;p&&p!==c.g;p=p.parent)if(p.userData.driver)return;
  const name=(o.name||'').toLowerCase(),materials=Array.isArray(o.material)?o.material:[o.material];
  if(/headlight|taillight|tailight|brakelight|sidelight|lamp|mirror/.test(name))return;
  for(const m of materials){
   if(!m)continue;
   const named=(name+' '+(m.name||'')).toLowerCase();
   if(/glass|window|windshield|windscreen|backlight/.test(named)&&(m.transparent||m.transmission>0))visible=true;
  }
 });
 return visible;
}
function attach(T,c){
 if(current===c&&driver?.parent===c.g)return driver;
 detach();current=c;const transparentCabin=hasTransparentCabin(c);
 const spec=seats[c.m.id]||seats[c.m.n]||{x:c.m.W*.22,z:-.15,top:1.4,s:.8};
 driver=(avatar||fallback(T)).clone(true);driver.name='Seated player';driver.userData.driver=true;driver.visible=transparentCabin;
 driver.scale.setScalar(spec.s);driver.position.set(spec.x,spec.top-driver.userData.top*spec.s,spec.z);
 c.g.add(driver);return driver;
}
function detach(){if(driver?.parent)driver.parent.remove(driver);driver=null;current=null}
root.CityDriver={seats,bake,fallback,installAvatar,hasTransparentCabin,attach,detach,active:()=>driver};
})(typeof window!=='undefined'?window:globalThis);
