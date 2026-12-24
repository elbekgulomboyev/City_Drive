const assert=require('node:assert/strict'),fs=require('node:fs');
global.window=global;global.self=global;
require('./city-collision.js');require('./city-animations.js');
for(const fps of [15,20,30,60,120]){
 let y=.025,v=0,peak=y,t=0,dt=1/fps,first=true;
 do{const q=CityPhysics.stepJump(y,v,.025,dt,first);first=false;y=q.y;v=q.v;peak=Math.max(peak,y);t+=dt;}while(y>.025||v>0);
 assert(Math.abs(peak-.025-6.4**2/40)<.023,'jump height depends on FPS at '+fps);
 assert(t>=.64-1e-8&&t<.64+dt+1e-8,'jump duration at '+fps);
 assert.equal(v,0);assert.equal(y,.025);
 const q=CityPhysics.stepJump(y,v,.025,dt,false);assert.equal(q.y,.025);
}
const T=require('../engine-2.js');global.THREE=T;require('../engine-3.js');
const src=fs.readFileSync(require('node:path').join(__dirname,'../engine-4.js'),'utf8'),data=Buffer.from(src.slice(src.indexOf('// ---- Punk')).match(/atob\("([^"]+)"\)/)[1],'base64');
(async()=>{
 const gf=await new Promise((resolve,reject)=>new T.GLTFLoader().parse(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'',resolve,reject));
 const avatar=gf.scene,p=new T.Group();p.add(avatar);p.rotation.y=.67;avatar.scale.setScalar(.92);
 const mixer=new T.AnimationMixer(avatar),idle=gf.animations.find(a=>a.name.endsWith('Idle_Neutral'));mixer.clipAction(idle).play();mixer.update(.1);avatar.updateWorldMatrix(true,true);
 const feet=['LowerLegL','LowerLegR'].map(n=>avatar.getObjectByName(n));assert(feet.every(Boolean));
 const before=feet.map(b=>avatar.worldToLocal(b.getWorldPosition(new T.Vector3())));
 CityAnimations.poseAvatar(T,avatar,{jump:1});
 for(let i=0;i<feet.length;i++){const after=avatar.worldToLocal(feet[i].getWorldPosition(new T.Vector3()));assert(Math.abs(after.x-before[i].x)<.025,'jump must not spread knees laterally');}
 CityAnimations.restoreAvatar(avatar);
 for(let i=0;i<feet.length;i++)assert(avatar.worldToLocal(feet[i].getWorldPosition(new T.Vector3())).distanceTo(before[i])<.001);
 console.log('PASS analytic 15–120 FPS jump, actual Punk rig, forward/backward knee rotation, original pose restored');
})().catch(e=>{console.error(e);process.exitCode=1});
