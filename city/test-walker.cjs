/* The real skin should fit the close-contact hull across its idle animation.
   Blended locomotion must never extend past the allowed vehicle clearance. */
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
global.window=global;global.self=global;global.document={createElementNS:()=>{const e={};return{width:1024,height:1024,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const T=require('../engine-2.js');global.THREE=T;require('../engine-3.js');require('./city-collision.js');const F=CityPhysics;
const core=fs.readFileSync(path.join(__dirname,'../engine-4.js'),'utf8'),b=Buffer.from(core.slice(core.indexOf('// ---- Punk')).match(/atob\("([^"]+)"\)/)[1],'base64');
(async()=>{
 const g=await new Promise((r,j)=>new T.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',r,j)),md=g.scene;
 md.scale.setScalar(.92);md.updateMatrixWorld(true);
 const mixer=new T.AnimationMixer(md),clips=Object.fromEntries(g.animations.map(a=>[a.name.split('|').pop(),a])),idle=mixer.clipAction(clips.Idle_Neutral);
 function checkPose(checkHull){
  md.updateMatrixWorld(true);md.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.update()});
  let max=0;md.traverse(o=>{if(!o.isMesh)return;const pos=o.geometry.attributes.position,v=new T.Vector3();
   for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i);if(o.isSkinnedMesh)o.boneTransform(i,v);v.applyMatrix4(o.matrixWorld);
    max=Math.max(max,Math.hypot(v.x,v.z));
    if(checkHull)assert(F.pointInside(v.x,v.z,F.WALK_BODY_HULL)||F.distanceToPolygon({x:v.x,z:v.z},F.WALK_BODY_HULL)<.0003,'idle skin outside close-contact envelope');
   }
  });return max;
 }
 idle.reset().play();for(let i=0;i<73;i++){mixer.setTime(clips.Idle_Neutral.duration*i/73);checkPose(true);}
 for(const n of ['Walk','Run'])for(let i=0;i<=10;i++){
  const w=i/10,clearance=.32+.4*w;
  mixer.stopAllAction();idle.reset().setEffectiveWeight(1-w).play();const a=mixer.clipAction(clips[n]).reset().setEffectiveWeight(w).play();
  for(let j=0;j<16;j++)for(let k=0;k<4;k++){idle.time=clips.Idle_Neutral.duration*k/4;a.time=clips[n].duration*j/16;mixer.update(0);assert(checkPose(false)<clearance,'animated limb extends into car');}
  assert(Math.abs(F.walkStrideWeight(clearance)-w)<1e-8);
 }
 // Every direction can approach a straight edge until the body itself meets it.
 for(let i=0;i<24;i++){const yaw=i*Math.PI/12,wall=F.transform(F.rectangle(10,1),0,.5),p={x:0,z:-2};
  F.walk(p,0,4,q=>F.walkerContact(q,yaw,.32,wall));
  assert(!F.walkerContact(p,yaw,.32,wall));
  assert(F.walkerContact({x:p.x,z:p.z+.003},yaw,.32,wall),'gap more than 3mm');
 }
 console.log('PASS real neutral skin envelope, 24 contact directions within 3mm, and blended walk/run limits');
})().catch(e=>{console.error(e);process.exitCode=1});
