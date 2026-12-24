/* Arcade wanted system: fifteen uploaded-model patrol cars share the road
   network, collision and lane reservations of normal city traffic. */
(function(root){
'use strict';
const TYPE=Object.freeze({id:'police',label:'Politsiya',count:15,L:4.8,W:2.0,H:1.9,speed:17,yaw:0});
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function project(l,p){
 const s=clamp((p.x-l.a.x)*l.dx+(p.z-l.a.z)*l.dz,0,l.len),q=l.at(s);
 return {s,d:distance(p,q),q};
}
async function load(T){
 const model=await new Promise((resolve,reject)=>new T.GLTFLoader().load('assets/traffic/police.glb',resolve,undefined,reject));
 return root.CityTraffic.prepare(T,TYPE,model);
}
function create(sim){
 const patrols=sim.agents.filter(a=>a.type.id===TYPE.id);
 const predecessors=new Map(sim.net.lanes.map(l=>[l,[]]));
 for(const l of sim.net.lanes)for(const c of l.next)predecessors.get(c.to)?.push(c);
 let phase='idle',reportedAt=0,reason='',reported=0,chaseStarted=0,lastRoute=-Infinity,outSince=null,lastDispatch=-Infinity,responders=[];
 let target=null,costs=null;
 function routeCosts(p){
  const points=sim.net.lanes.map(l=>({l,...project(l,p)}));
  const nearest=Math.min(...points.map(q=>q.d)),out=new Map(),open=[];
  for(const q of points)if(q.d<=nearest+7){
   const cost=q.s+q.d*3;
   out.set(q.l,cost);open.push({l:q.l,cost});
  }
  while(open.length){
   open.sort((a,b)=>b.cost-a.cost);
   const cur=open.pop();if(cur.cost!==out.get(cur.l))continue;
   for(const c of predecessors.get(cur.l)||[]){
    const v=cur.cost+c.len+c.from.len;
    if(v<(out.get(c.from)??Infinity)){out.set(c.from,v);open.push({l:c.from,cost:v});}
   }
  }
  return out;
 }
 function report(kind,now=performance.now()/1000){
  if(!['impact','shot','theft'].includes(kind))return false;
  reported++;reason=kind;outSince=null;
  if(phase==='idle'){phase='dispatch';reportedAt=now;chaseStarted=0;}
  return true;
 }
 function assign(a){a.pursuit=true;a.chaseCosts=costs;a.pursuitTarget=target;if(!a.lock)a.next=null;}
 function dispatch(p,obstacles,now){
  target={x:p.x,z:p.z};costs=routeCosts(target);
  const ranked=[...patrols].sort((a,b)=>distance(a.p,p)-distance(b.p,p));
  responders=ranked.slice(0,3);
  // If no patrol is within response range, reuse one distant patrol at a
  // clear nearby road point. Count remains exactly fifteen; no duplicate.
  if(ranked.length&&!ranked.some(a=>distance(a.p,p)<=48&&(p.x-a.p.x)*a.p.dx+(p.z-a.p.z)*a.p.dz>=-8)){
   const unit=[...ranked].reverse().find(a=>distance(a.p,p)>100)||ranked[0];
   const candidates=[];
   for(const l of sim.net.lanes){
    const q=project(l,p);
    for(const off of [-40,-28,-16,0,16,28,40]){
     const s=clamp(q.s+off,TYPE.L/2+2,l.len-TYPE.L/2-2),pos=l.at(s),d=distance(pos,p);
     if(d>=19&&d<=80)candidates.push({l,s,score:Math.abs(d-35)+((p.x-pos.x)*l.dx+(p.z-pos.z)*l.dz< -2?30:0)+(costs.has(l)?0:300)});
    }
   }
   candidates.sort((a,b)=>a.score-b.score);
   for(const q of candidates)if(sim.relocatePatrol(unit,q.l,q.s,obstacles)){
    responders=[unit,...ranked.filter(a=>a!==unit).slice(0,2)];break;
   }
  }
  for(const a of patrols){if(responders.includes(a))assign(a);else{a.pursuit=false;a.chaseCosts=null;a.pursuitTarget=null;}}
  phase='chase';chaseStarted=now;lastRoute=now;lastDispatch=now;outSince=null;
 }
 function clear(){
  for(const a of patrols){a.pursuit=false;a.pursuitTarget=null;a.chaseCosts=null;if(!a.lock)a.next=null;}
  phase='idle';responders=[];outSince=null;target=null;costs=null;
 }
 function update(p,obstacles,now=performance.now()/1000,driving=false){
  if(phase==='idle')return;
  if(phase==='dispatch'){if(now-reportedAt>=2.5)dispatch(p,obstacles,now);return;}
  const near=Math.min(...responders.map(a=>distance(a.p,p)));
  // A driver escapes immediately when ALL active pursuers are at least
  // 150 metres away (not unrelated patrolling units). Walking keeps the
  // previous sustained-distance rule.
  if(driving){
   outSince=null;
   if(responders.length&&near>=150){clear();return 'escaped';}
  }else if(near>130){
   if(outSince===null)outSince=now;
   if(now-outSince>=22){clear();return 'escaped';}
  }else outSince=null;
  if(now-lastRoute>=.45){target={x:p.x,z:p.z};costs=routeCosts(target);lastRoute=now;for(const a of responders){a.chaseCosts=costs;a.pursuitTarget=target;}}
 }
 function status(now=performance.now()/1000,detail=true){
  return {phase,count:patrols.length,responding:responders.length,remaining:phase==='dispatch'?Math.max(0,Math.ceil(2.5-(now-reportedAt))):0,reported,reason,delay:chaseStarted?chaseStarted-reportedAt:null,patrols:detail?patrols.map(a=>({id:a.id,x:a.p.x,z:a.p.z,speed:a.speed,pursuit:!!a.pursuit})):undefined,lastDispatch};
 }
 return {report,update,status,patrols,responders:()=>responders,clear};
}
// One outcome and a wall-clock ten-second restart, independent of frame rate.
function createDefeat({onStart=()=>{},onTick=()=>{},onRespawn=()=>{}}={}){
 let until=null,last=null;
 function trigger(now=performance.now()/1000){
  if(until!==null)return false;
  until=now+10;last=10;onStart();onTick(10);return true;
 }
 function update(now=performance.now()/1000){
  if(until===null)return false;
  const left=Math.max(0,Math.ceil(until-now));
  if(left!==last){last=left;onTick(left);}
  if(now>=until){until=null;last=null;onRespawn();return false;}
  return true;
 }
 return {trigger,update,active:()=>until!==null,remaining:(now=performance.now()/1000)=>until===null?0:Math.max(0,Math.ceil(until-now))};
}
function createLights(T,patrols){
 const group=new T.Group(),geo=new T.BoxGeometry(.33,.13,.22),dummy=new T.Object3D();
 group.name='Police emergency lights';
 const red=new T.InstancedMesh(geo,new T.MeshBasicMaterial({color:0xff243b}),patrols.length),blue=new T.InstancedMesh(geo,new T.MeshBasicMaterial({color:0x2788ff}),patrols.length);
 for(const m of [red,blue]){m.count=0;m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(m);}
 function update(player,heightAt,alpha,now){
  let n=0;
  for(const a of patrols){if(!a.pursuit||distance(a.p,player)>350)continue;
   const p=root.CityTraffic.renderPose(a,alpha);
   for(const [m,x] of [[red,.40],[blue,-.40]]){
    dummy.position.set(p.x+Math.cos(p.yaw)*x-Math.sin(p.yaw)*.32,heightAt(p.x,p.z)+1.50,p.z-Math.sin(p.yaw)*x-Math.cos(p.yaw)*.32);
    dummy.rotation.set(0,p.yaw,0);dummy.scale.setScalar(1);dummy.updateMatrix();m.setMatrixAt(n,dummy.matrix);
   }n++;
  }
  const flicker=Math.floor(now*7)%2===0;
  red.count=n;blue.count=n;red.visible=n>0&&flicker;blue.visible=n>0&&!flicker;
  red.instanceMatrix.needsUpdate=true;blue.instanceMatrix.needsUpdate=true;
 }
 return {group,update};
}
root.CityPolice={TYPE,load,create,createLights,createDefeat,project};
})(typeof window!=='undefined'?window:globalThis);
