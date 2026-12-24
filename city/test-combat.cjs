/* Test the four supplied game props, real player hand rig, virtual hit/cover,
   inventory UI actions, and non-graphic defeat/respawn. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
global.window=global;global.self=global;global.document={createElementNS:()=>{const e={};return {width:512,height:512,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const T=require('../engine-2.js');global.THREE=T;require('../engine-3.js');require('./city-combat.js');
const C=CityCombat,parse=b=>new Promise((ok,no)=>new T.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',ok,no)),
 read=f=>fs.readFileSync(path.join(__dirname,f)),V=(x,y,z)=>new T.Vector3(x,y,z);
function mockNode(){const callbacks={};return {hidden:false,textContent:'',events:callbacks,addEventListener(k,f){callbacks[k]=f;}};}
(async()=>{
 assert.deepEqual(C.ITEMS.map(i=>i.id),['hands','tayoq','pistak','m416','ak47']);
 assert(!fs.existsSync(path.join(__dirname,'../assets/weapons/boom.glb')));
 const assets=[];
 for(const item of C.ITEMS.slice(1)){const gltf=await parse(read('../assets/weapons/'+item.id+'.glb')),a=C.prepare(T,item,gltf),size=a.bounds.getSize(V(0,0,0));assets.push(a);
  assert(Math.abs(size.z-item.length)<.003,'visual size '+item.id);assert(a.model.children.length>0);assert(a.bounds.min.z<0&&a.bounds.max.z>0);console.log('PASS uploaded model',item.id,size.toArray().map(x=>x.toFixed(3)));
 }
 const src=read('../engine-4.js').toString(),b=Buffer.from(src.slice(src.indexOf('var playerAvatar=null')).match(/atob\("([^"]+)"\)/)[1],'base64'),gltf=await parse(b),player=new T.Group(),avatar=gltf.scene;
 avatar.scale.setScalar(.92);player.add(avatar);const holder=new T.Group();player.add(holder);const mix=new T.AnimationMixer(avatar);mix.clipAction(gltf.animations[0]).play();mix.update(0);player.updateMatrixWorld(true);
 for(let i=1;i<C.ITEMS.length;i++){mix.update(.04);player.rotation.y=i*.3;player.position.set(i,0,2*i);holder.clear();holder.add(assets[i-1].model);C.poseArms(T,player,avatar,holder,C.ITEMS[i],.08,.2,0);player.updateMatrixWorld(true);
  const p=holder.getWorldPosition(V(0,0,0)),w=avatar.getObjectByName('WristR').getWorldPosition(V(0,0,0));assert(p.distanceTo(w)<.04,'prop detached from actual hand '+C.ITEMS[i].id);assert(p.y>.8&&p.y<1.6);
 }
 console.log('PASS all four actual-model grips stay with animated player wrist');
 const makeNPC=(z,x=0)=>{const g=new T.Group();g.position.set(x,0,z);g.userData.citizenHeight=1.75;g.userData.citizenRadius=.3;return g;},one=makeNPC(8),two=makeNPC(12),side=makeNPC(6,3),origin=V(0,1.3,0),dir=V(0,0,1);
 assert.equal(C.pick(T,origin,dir,[two,side,one],30).group,one);assert.equal(C.pick(T,origin,dir,[one],4),null);assert.equal(C.pick(T,origin,dir,[one],30,()=>true),null);
 assert.equal(C.damage(one,50),false);assert.equal(C.damage(one,50),true);assert(one.userData.combatDown);assert.equal(C.pick(T,origin,dir,[one,two],30).group,two);
 for(let i=0;i<12;i++)C.advanceDown(one,.05);assert(Math.abs(one.rotation.x+Math.PI/2)<.002);assert(one.userData.combatDown);
 let expired=false;for(let i=0;i<160;i++)expired=C.advanceDown(one,.05)||expired;assert(expired);C.reset(one);assert(!one.userData.combatDown&&one.userData.combatHP===100&&one.rotation.x===0);console.log('PASS nearest virtual NPC, solid occlusion, non-graphic collapse and reset');
 // Test actual controller without GPU. GLTFLoader load is backed by the
 // same real uploaded file bytes rather than mocks of the models.
 T.GLTFLoader.prototype.load=function(url,ok,_progress,no){const file=path.join(__dirname,'../',url);parse(fs.readFileSync(file)).then(ok,no);};
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(65,1,.1,100),p=new T.Group(),ui={select:mockNode(),fire:mockNode(),reload:mockNode(),hit:mockNode()},canvas=mockNode(),events=mockNode(),npc=makeNPC(7,-.78);
 scene.add(p);let walking=true,map=false,covered=false,classes=new Set(),shots=[],downs=[];
 const ctrl=C.create(T,{scene,player:p,camera:cam,canvas,ui,events,body:{classList:{toggle(k,v){v?classes.add(k):classes.delete(k);}}},running:()=>true,walking:()=>walking,mapOpen:()=>map,position:()=>p.position,yaw:()=>0,elevation:()=>0,avatar:()=>null,audio:()=>null,face:()=>{},npcs:()=>[npc],onShot:i=>shots.push(i.id),onDown:(g,i)=>downs.push([g,i.id]),cameraBlocked:()=>false,occluded:()=>covered});
 assert.equal(await ctrl.load(),4);assert(classes.has('combat-ready'));ctrl.equip(2);assert.equal(ctrl.stats().selected,'pistak');assert(ctrl.updateCamera(.05));ctrl.update(.05);covered=true;ctrl.fire();assert.equal(npc.userData.combatHP,undefined);
 for(let i=0;i<10;i++)ctrl.update(.05);covered=false;ctrl.fire();assert.equal(npc.userData.combatHP,50);
 for(let i=0;i<10;i++)ctrl.update(.05);ctrl.fire();assert(npc.userData.combatDown);assert.deepEqual(downs,[[npc,'pistak']]);assert.equal(ctrl.stats().charge,5);
 ui.reload.events.click();for(let i=0;i<20;i++)ctrl.update(.05);assert.equal(ctrl.stats().charge,8);
 ui.select.events.click();assert.equal(ctrl.stats().selected,'m416');ctrl.cycle();assert.equal(ctrl.stats().selected,'ak47');ctrl.cycle();assert.equal(ctrl.stats().selected,'hands');ctrl.equip(3);walking=false;ctrl.update(.05);assert(!classes.has('combat-armed')&&!ctrl.holder.visible);assert(!ctrl.updateCamera(.05));
 walking=true;map=true;ctrl.update(.05);assert(!ctrl.holder.visible);map=false;ctrl.update(.05);assert(ctrl.holder.visible);ctrl.equip(3);ctrl.fire();ctrl.equip(4);ctrl.fire();assert.deepEqual(shots,['pistak','pistak','pistak','m416','ak47']);
 console.log('PASS inventory switching, fictional charge/reload, hit and cover, disabling while driving or viewing map');
})().catch(e=>{console.error(e);process.exitCode=1});
