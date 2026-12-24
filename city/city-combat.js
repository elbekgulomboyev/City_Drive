/* CITY DRIVE — arcade-only inventory, cosmetic models, simple virtual NPC
   contact and non-graphic defeat / respawn. All values are fictional game
   balance, not real equipment specifications. */
(function(root){
'use strict';
const ITEMS=[
 {id:'hands',label:'Qo‘llar',kind:'empty'},
 {id:'tayoq',label:'Tayoq',kind:'strike',length:.64,rotate:[Math.PI/2,0,0],anchor:.13,height:.5,capacity:0,delay:.65,power:45,range:1.9},
 {id:'pistak',label:'Pistolet',kind:'arcade',length:.25,rotate:[0,-Math.PI/2,0],anchor:.22,height:.28,capacity:8,delay:.36,power:50,range:38},
 {id:'m416',label:'M416',kind:'arcade',length:.66,rotate:[0,-Math.PI/2,0],anchor:.36,height:.32,capacity:18,delay:.14,power:35,range:48},
 {id:'ak47',label:'AK-47',kind:'arcade',length:.68,rotate:[0,-Math.PI/2,0],anchor:.40,height:.28,capacity:16,delay:.18,power:40,range:48}
];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Convert only the supplied visual meshes to an artistically sized, +Z-facing
// game prop, with the pivot near the player's palm.
function prepare(T,item,gltf){
 const model=gltf.scene,oriented=new T.Group();oriented.rotation.set(...item.rotate);oriented.add(model);
 oriented.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(oriented),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
 if(!Number.isFinite(size.z)||size.z<=0)throw Error('Model bo‘sh: '+item.id);
 const scale=item.length/size.z,pivot=new T.Vector3(center.x,bounds.min.y+size.y*item.height,bounds.min.z+size.z*item.anchor);
 const shifted=new T.Group();shifted.add(oriented);oriented.position.sub(pivot);shifted.scale.setScalar(scale);
 // Keep original materials / textures, use the same dependable vertex-light
 // palette as the player model on the game's default linear framebuffer.
 model.traverse(o=>{if(!o.isMesh)return;const materials=Array.isArray(o.material)?o.material:[o.material];
  const mapped=materials.map(m=>{
   const c=(m.color||new T.Color(0xffffff)).clone().convertLinearToSRGB();
   return new T.MeshLambertMaterial({name:m.name,color:c,map:m.map||null,side:T.DoubleSide,vertexColors:!!m.vertexColors});
  });o.material=Array.isArray(o.material)?mapped:mapped[0];o.castShadow=false;
 });
 shifted.name='Inventory prop: '+item.label;shifted.updateMatrixWorld(true);
 return {item,model:shifted,front:item.length*(1-item.anchor),bounds:new T.Box3().setFromObject(shifted)};
}
async function load(T,base='assets/weapons/'){
 const list=await Promise.all(ITEMS.slice(1).map(async item=>{
  try{const gltf=await new Promise((ok,no)=>new T.GLTFLoader().load(base+item.id+'.glb',ok,undefined,no));return prepare(T,item,gltf);}
  catch(e){console.warn('Qurol modeli yuklanmadi:',item.id,e);return null;}
 }));
 return new Map(list.filter(Boolean).map(a=>[a.item.id,a]));
}
// Virtual ray against the visible animated character's broad game envelope.
function pick(T,origin,dir,groups,range,occluded=()=>false){
 const ray=new T.Ray(origin,dir),point=new T.Vector3();let best=null;
 for(const g of groups){
  if(!g.visible||g.userData.combatDown)continue;
  const p=g.position,h=g.userData.citizenHeight??1.7,r=Math.max(.28,g.userData.citizenRadius??.32);
  const b=new T.Box3(new T.Vector3(p.x-r,p.y+.04,p.z-r),new T.Vector3(p.x+r,p.y+h,p.z+r));
  if(!ray.intersectBox(b,point))continue;
  const d=point.distanceTo(origin);if(d>range||best&&d>=best.distance)continue;
  if(occluded(point))continue;
  best={group:g,point:point.clone(),distance:d};
 }
 return best;
}
function damage(g,power){
 if(!g.visible||g.userData.combatDown)return false;
 const u=g.userData;u.combatHP=Math.max(0,(u.combatHP??100)-power);u.combatHit=.23;
 if(u.combatHP<=0){u.combatDown=true;u.combatTime=0;u.combatGround=g.position.y;return true;}
 return false;
}
// Arcade vehicle contact reuses the same non-graphic fall/respawn state.
function vehicleImpact(g,dx,dz){
 if(!damage(g,100))return false;
 const u=g.userData;u.combatFallStart=g.rotation.y;
 const yaw=Math.atan2(-dx,-dz);u.combatFallDelta=Math.atan2(Math.sin(yaw-u.combatFallStart),Math.cos(yaw-u.combatFallStart));
 return true;
}
function advanceDown(g,dt){
 const u=g.userData;if(!u.combatDown)return false;
 u.combatTime+=dt;const f=clamp(u.combatTime/.58,0,1),rise=clamp(u.combatTime-7,0,1),angle=Math.PI/2*(f*f*(3-2*f))*(1-rise*rise*(3-2*rise));
 g.rotation.order='YXZ';g.rotation.x=-angle;g.rotation.z=0;
 if(Number.isFinite(u.combatFallDelta))g.rotation.y=u.combatFallStart+u.combatFallDelta*(f*f*(3-2*f));
 g.position.y=u.combatGround+Math.sin(angle)*.15;
 return u.combatTime>=8;
}
function reset(g){const u=g.userData;u.combatHP=100;u.combatHit=0;u.combatTime=0;u.combatDown=false;delete u.combatFallStart;delete u.combatFallDelta;g.rotation.x=0;g.rotation.z=0;}
function poseArms(T,player,avatar,holder,item,elev,recoil,swing,reloadMotion=0){
 if(!avatar)return;
 player.updateMatrixWorld(true);
 const V=(x,y,z)=>new T.Vector3(x,y,z),world=o=>o.getWorldPosition(new T.Vector3()),quat=o=>o.getWorldQuaternion(new T.Quaternion());
 const bones=avatar.userData.cityCombatBones||(avatar.userData.cityCombatBones=Object.fromEntries(['UpperArmR','LowerArmR','WristR','UpperArmL','LowerArmL','WristL'].map(n=>[n,avatar.getObjectByName(n)])));
 if(!bones.WristR)return;
 const strike=item.kind==='strike',swingAngle=strike?swing*1.5:0;
 const right=V(-.16,strike?1.00+swing*.25:1.18-elev*.10-reloadMotion*.20,strike?.23+swing*.12:.35-recoil*.06-reloadMotion*.11);
 const left=V(-.035,1.19-elev*.10-reloadMotion*.26,.34-recoil*.05-reloadMotion*.10);
 const setDirection=(bone,child,direction)=>{
  const from=world(child).sub(world(bone)).normalize(),current=quat(bone),
    next=new T.Quaternion().setFromUnitVectors(from,direction.clone().normalize()).multiply(current);
  bone.quaternion.copy(quat(bone.parent).invert().multiply(next));player.updateMatrixWorld(true);
 };
 const solve=(side,target)=>{
  const upper=bones['UpperArm'+side],lower=bones['LowerArm'+side],wrist=bones['Wrist'+side];
  if(!upper||!lower||!wrist)return;
  const shoulder=world(upper),b=world(lower),c=world(wrist),l1=b.distanceTo(shoulder),l2=c.distanceTo(b);
  const end=player.localToWorld(target.clone()),delta=end.clone().sub(shoulder),len=clamp(delta.length(),.05,l1+l2-.003),axis=delta.normalize();
  const pole=V(side==='R'?-.7:.7,-1,.1).applyQuaternion(quat(player));
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  const along=(l1*l1-l2*l2+len*len)/(2*len),h=Math.sqrt(Math.max(0,l1*l1-along*along)),
    elbow=shoulder.clone().addScaledVector(axis,along).addScaledVector(pole,h),goal=shoulder.clone().addScaledVector(axis,len);
  setDirection(upper,lower,elbow.clone().sub(shoulder));setDirection(lower,wrist,goal.sub(world(lower)));
 };
 solve('R',right);if(!strike)solve('L',left);
 const hand=player.worldToLocal(world(bones.WristR));holder.position.copy(hand).add(V(0,.015,.025-recoil*.025));
 holder.rotation.set(strike?-.35-swingAngle:elev-recoil*.12+reloadMotion*.33,strike?-swing*.6:reloadMotion*.22,strike?-.20:-reloadMotion*.30,'YXZ');
}
function create(T,opts){
 const {scene,player,camera,canvas,ui}=opts,holder=new T.Group();holder.name='Equipped inventory prop';holder.visible=false;player.add(holder);
 let assets=new Map(),selected=0,loaded=false,press=false,cooldown=0,reload=0,recoil=0,swing=0,notice=0,tracerTime=0,flashTime=0,lastText='',cameraReady=false;
 const ammo=new Map(ITEMS.map(i=>[i.id,i.capacity||0]));let active=null;
 const lineGeo=new T.BufferGeometry();lineGeo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(6),3));
 const tracer=new T.Line(lineGeo,new T.LineBasicMaterial({color:0xffe8b2,transparent:true,opacity:.7,depthWrite:false}));tracer.visible=false;tracer.frustumCulled=false;scene.add(tracer);
 const flash=new T.Mesh(new T.SphereGeometry(.085,8,6),new T.MeshBasicMaterial({color:0xffdc84,transparent:true,opacity:.9,depthWrite:false}));flash.visible=false;scene.add(flash);
 const dir=new T.Vector3(),origin=new T.Vector3(),target=new T.Vector3();
 const item=()=>ITEMS[selected],canUse=()=>opts.running()&&opts.walking()&&!opts.mapOpen();
 function refresh(){
  const i=item(),enabled=loaded&&canUse(),armed=enabled&&selected!==0&&!!active;
  opts.body.classList.toggle('combat-ready',enabled);opts.body.classList.toggle('combat-armed',armed);
  holder.visible=armed;const text=i.label+(i.capacity?' · '+(reload>0?'Zaryadlanmoqda':ammo.get(i.id)+'/'+i.capacity):'')+'  ›';
  if(text!==lastText){ui.select.textContent=text;lastText=text;}
  ui.fire.textContent=i.kind==='strike'?'URISH':'OTISH';ui.reload.hidden=!i.capacity;
  if(!armed){press=false;ui.hit.hidden=true;}
  return armed;
 }
 function equip(index){
  if(!loaded||!canUse())return;
  const n=(index+ITEMS.length)%ITEMS.length;if(n&& !assets.has(ITEMS[n].id))return;
  selected=n;press=false;reload=0;cooldown=0;recoil=0;swing=0;holder.clear();
  active=assets.get(item().id)||null;if(active)holder.add(active.model);
  refresh();
 }
 function cycle(){for(let j=1;j<=ITEMS.length;j++){const n=(selected+j)%ITEMS.length;if(!n||assets.has(ITEMS[n].id)){equip(n);return;}}}
 function startReload(){
  if(!canUse()||!selected||!item().capacity||ammo.get(item().id)===item().capacity||reload>0)return;
  reload=.85;press=false;refresh();
 }
 function sound(i){
  try{const ac=opts.audio?.();if(!ac||ac.state!=='running')return;const volume=root.CitySettings?.volume('effects')??1;if(volume===0)return;const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;
   o.type=i.kind==='strike'?'sine':'triangle';o.frequency.setValueAtTime(480,t);o.frequency.exponentialRampToValueAtTime(65,t+.10);g.gain.setValueAtTime(.045*volume,t);g.gain.exponentialRampToValueAtTime(.001*volume,t+.12);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+.13);
  }catch(_){}
 }
 function line(from,to){
  const a=lineGeo.attributes.position;a.setXYZ(0,from.x,from.y,from.z);a.setXYZ(1,to.x,to.y,to.z);a.needsUpdate=true;tracerTime=.075;tracer.visible=true;
 }
 function fire(){
  const i=item();if(!canUse()||!active||cooldown>0||reload>0)return;
  if(i.capacity&&!ammo.get(i.id)){startReload();return;}
  if(i.capacity){ammo.set(i.id,ammo.get(i.id)-1);opts.onShot?.(i);}cooldown=i.delay;recoil=1;swing=i.kind==='strike'?1:0;sound(i);
  opts.face();camera.updateMatrixWorld(true);camera.getWorldDirection(dir);
  const p=opts.position(),from=new T.Vector3(p.x,p.y+1.15,p.z);
  origin.copy(i.kind==='strike'?from:camera.position);
  if(i.kind==='strike'){const yaw=opts.yaw();dir.set(Math.sin(yaw),0,Math.cos(yaw));}
  const hit=pick(T,origin,dir,opts.npcs(),i.range+(i.kind==='strike'?0:3),point=>point.clone().sub(from).dot(dir)<.04||opts.occluded(from,point));
  if(hit){const down=damage(hit.group,i.power);if(down)opts.onDown?.(hit.group,i);ui.hit.textContent=down?'NPC yiqildi':'Tegdi';ui.hit.hidden=false;notice=.65;}
  if(i.kind!=='strike'){
   holder.updateMatrixWorld(true);const muzzle=holder.localToWorld(new T.Vector3(0,.04,active.front));flash.position.copy(muzzle);flash.visible=true;flashTime=.09;
   target.copy(hit?hit.point:origin.clone().addScaledVector(dir,i.range));line(muzzle,target);
  }
  refresh();
 }
 function update(dt){
  const armed=refresh();cooldown=Math.max(0,cooldown-dt);recoil=Math.max(0,recoil-dt*7);swing=Math.max(0,swing-dt*2.9);
  if(notice>0&&(notice-=dt)<=0){ui.hit.hidden=true;}
  if(tracerTime>0&&(tracerTime-=dt)<=0)tracer.visible=false;
  if(flashTime>0&&(flashTime-=dt)<=0)flash.visible=false;
  if(!armed)return;
  opts.face();poseArms(T,player,opts.avatar(),holder,item(),opts.elevation(),recoil,swing,reload>0?Math.sin(Math.PI*clamp(1-reload/.85,0,1)):0);
  if(reload>0){reload-=dt;if(reload<=0){reload=0;ammo.set(item().id,item().capacity);refresh();}}
  if(press)fire();
 }
 function updateCamera(dt){
  if(!canUse()||!selected||!active){cameraReady=false;return false;}
  const p=opts.position(),yaw=opts.yaw(),elev=opts.elevation(),fx=Math.sin(yaw),fz=Math.cos(yaw),direction=new T.Vector3(fx*Math.cos(elev),-Math.sin(elev),fz*Math.cos(elev));
  const center=new T.Vector3(p.x,p.y+1.38,p.z),desired=new T.Vector3(p.x-fx*2.55-Math.cos(yaw)*.78,p.y+1.68+Math.sin(elev)*.6,p.z-fz*2.55+Math.sin(yaw)*.78);
  // Keep the shoulder camera inside the playable space.
  let safe=desired.clone();for(let f=.22;f<=1;f+=.1){const q=center.clone().lerp(desired,f);if(opts.cameraBlocked(q)){safe=center.clone().lerp(desired,Math.max(.14,f-.1));break;}}
  if(!cameraReady){camera.position.copy(safe);cameraReady=true;}else camera.position.lerp(safe,1-Math.exp(-dt*18));
  camera.lookAt(camera.position.clone().addScaledVector(direction,25));return true;
 }
 const keys=e=>{
  if(!canUse())return;
  if(!e.repeat&&/^Digit[0-4]$/.test(e.code)){equip(Number(e.code.slice(-1)));e.preventDefault();}
  else if(!e.repeat&&e.code==='KeyQ'){cycle();e.preventDefault();}
  else if(!e.repeat&&e.code==='KeyR'){startReload();e.preventDefault();}
  else if(e.code==='KeyF'&&selected){press=true;if(!e.repeat)fire();e.preventDefault();}
 };
 const release=()=>{press=false};
 opts.events.addEventListener('keydown',keys);opts.events.addEventListener('keyup',e=>{if(e.code==='KeyF')release()});opts.events.addEventListener('blur',release);
 canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0&&canUse()&&selected){press=true;fire();}});opts.events.addEventListener('pointerup',release);opts.events.addEventListener('pointercancel',release);
 ui.select.addEventListener('click',cycle);ui.reload.addEventListener('click',startReload);
 ui.fire.addEventListener('pointerdown',e=>{if(!canUse()||!selected)return;e.preventDefault();e.stopPropagation();ui.fire.setPointerCapture?.(e.pointerId);press=true;fire();});
 ui.fire.addEventListener('pointerup',release);ui.fire.addEventListener('pointercancel',release);ui.fire.addEventListener('lostpointercapture',release);
 return {async load(){assets=await load(T);loaded=true;refresh();return assets.size;},equip,cycle,fire,update,updateCamera,refresh,stats:()=>({loaded:assets.size,selected:item().id,charge:ammo.get(item().id),ready:loaded}),holder};
}
root.CityCombat={ITEMS,prepare,load,pick,damage,vehicleImpact,advanceDown,reset,poseArms,create};
})(typeof window!=='undefined'?window:globalThis);
