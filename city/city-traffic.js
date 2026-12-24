/* Original continuous traffic system — six owner-supplied GLB models.
 * Simulation is independent of Three.js and survives render-distance changes.
 * Directional lanes, smooth intersection connectors, right-hand traffic,
 * headway braking and exclusive intersection reservations. */
(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const FLEET=Object.freeze([
 {id:'van',label:'Van',count:12,L:4.8,W:2.0,H:2.05,speed:10.5,yaw:0},
 {id:'pickup',label:'Pickup',count:12,L:5.05,W:2.05,H:1.8,speed:12,yaw:0},
 {id:'sports',label:'Sports Car',count:12,L:4.55,W:2.0,H:1.35,speed:15,yaw:0},
 {id:'terrano',label:'Terrano',count:12,L:4.45,W:1.9,H:1.82,speed:11.5,yaw:-Math.PI/2},
 {id:'taxi',label:'Taxi',count:14,L:4.4,W:1.8,H:1.5,speed:12.7,yaw:0},
 {id:'bus',label:'Bus',count:6,L:10.0,W:2.55,H:3.15,speed:8.8,yaw:0}
]);
const TOTAL=FLEET.reduce((n,t)=>n+t.count,0);
function seeded(seed){let v=seed>>>0;return()=>((v=(Math.imul(v,1664525)+1013904223)>>>0)/4294967296);}
function makeLine(a,b){const len=dist(a,b),dx=(b.x-a.x)/len,dz=(b.z-a.z)/len;return {len,at:s=>({x:a.x+dx*s,z:a.z+dz*s,dx,dz,yaw:Math.atan2(dx,dz)})};}
function curve(a,b,dx,dz,ex,ez,handle){
 const p=[a,{x:a.x+dx*handle,z:a.z+dz*handle},{x:b.x-ex*handle,z:b.z-ez*handle},b],points=[];let len=0;
 for(let i=0;i<=32;i++){const t=i/32,u=1-t,x=u*u*u*p[0].x+3*u*u*t*p[1].x+3*u*t*t*p[2].x+t*t*t*p[3].x,z=u*u*u*p[0].z+3*u*u*t*p[1].z+3*u*t*t*p[2].z+t*t*t*p[3].z;
  const tx=3*u*u*(p[1].x-p[0].x)+6*u*t*(p[2].x-p[1].x)+3*t*t*(p[3].x-p[2].x),tz=3*u*u*(p[1].z-p[0].z)+6*u*t*(p[2].z-p[1].z)+3*t*t*(p[3].z-p[2].z),m=Math.hypot(tx,tz)||1;
  if(i)len+=Math.hypot(x-points[i-1].x,z-points[i-1].z);points.push({x,z,s:len,dx:tx/m,dz:tz/m});
 }
 return {len,points,at(s){let j=1;while(j<points.length-1&&points[j].s<s)j++;const a=points[j-1],b=points[j],f=clamp((s-a.s)/Math.max(.0001,b.s-a.s),0,1),dx=a.dx+(b.dx-a.dx)*f,dz=a.dz+(b.dz-a.dz)*f,m=Math.hypot(dx,dz)||1;return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,dx:dx/m,dz:dz/m,yaw:Math.atan2(dx,dz)};}};
}
function graph(layout,free){
 const nodes=new Map(),lanes=[];
 for(const r of layout.roads)for(const [id,p] of [[r.from,r.a],[r.to,r.b]]){if(!nodes.has(id))nodes.set(id,{id,x:p.x,z:p.z,half:0,in:[],out:[]});const n=nodes.get(id);n.half=Math.max(n.half,r.width/2);}
 for(const r of layout.roads)for(const rev of [false,true]){
  const from=nodes.get(rev?r.to:r.from),to=nodes.get(rev?r.from:r.to),dx=r.dx*(rev?-1:1),dz=r.dz*(rev?-1:1);
  const offset=r.width*(r.lanes===4?.125:.21),trimA=Math.min(from.half,r.len*.26),trimB=Math.min(to.half,r.len*.26);
  const a={x:from.x+dx*trimA-dz*offset,z:from.z+dz*trimA+dx*offset},b={x:to.x-dx*trimB-dz*offset,z:to.z-dz*trimB+dx*offset};
  if(dist(a,b)<5)continue;
  const line=makeLine(a,b),lane={id:r.id+(rev?'<':'>'),road:r,from,to,dx,dz,a,b,...line,next:[]};
  let unobstructed=true;if(free)for(let s=0;s<=lane.len;s+=Math.max(1,Math.min(4,lane.len/5)))if(!free(lane.at(s).x,lane.at(s).z,1.35)){unobstructed=false;break;}
  if(!unobstructed)continue;
  lanes.push(lane);from.out.push(lane);to.in.push(lane);
 }
 for(const l of lanes){
  for(const n of l.to.out){
   const reverse=n.road===l.road,dot=l.dx*n.dx+l.dz*n.dz;
   const handle=reverse?l.to.half*1.2:dot>.9?l.to.half*.67:l.to.half*.86;
   const c=curve(l.b,n.a,l.dx,l.dz,n.dx,n.dz,Math.max(2,handle));
   if(c.len<.5||free&&c.points.some(p=>!free(p.x,p.z,1.35)))continue;
   l.next.push({from:l,to:n,node:l.to,reverse,dot,...c});
  }
 }
 // Remove dead-end directed lanes that cannot lead back into the road network.
 // Real cul-de-sacs retain a U-turn connector where geometry permits it.
 let live=new Set(lanes),changed=true;
 while(changed){changed=false;for(const l of live)if(!l.next.some(t=>live.has(t.to))){live.delete(l);changed=true;}}
 for(const l of live)l.next=l.next.filter(t=>live.has(t.to));
 return {lanes:[...live],nodes};
}
function createSimulation(layout,{free=null,obstacles=[],seed=2026,fleet=FLEET,allowPartial=false,signalPhase=null,blockedPolygon=null,shapeFor=null,onPoliceContact=null,heightAt=null}={}){
 const net=graph(layout,free),rand=seeded(seed),agents=[],reservations=new Map();let clock=0,acc=0;
 if(!net.lanes.length&&!allowPartial)throw Error('Trafik uchun yo‘l topilmadi');
 const templates=[];for(const t of fleet)for(let i=0;i<t.count;i++)templates.push(t);
 // Shuffle the vehicle types, keeping the exact configured counts.
 for(let i=templates.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[templates[i],templates[j]]=[templates[j],templates[i]];}
 const lanes=[...net.lanes];for(let i=lanes.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[lanes[i],lanes[j]]=[lanes[j],lanes[i]];}
 const pose=a=>(a.turn||a.lane).at(a.s);
 function clearance(p,t,others,min=3){
  return others.every(o=>dist(p,o)>min+(t.L+(o.L||4.5))/2);
 }
 for(const t of templates){
  let placed=null;
  // Start across the entire city, not only near the player. Prefer large roads for buses.
  const candidates=lanes.filter(l=>l.len>t.L+12&&(! (t.id==='bus')||l.road.lanes===4));
  const pool=candidates.length?candidates:lanes,offset=Math.floor(rand()*pool.length);
  for(let attempt=0;attempt<pool.length*4&&!placed;attempt++){
   const l=pool[(offset+attempt)%pool.length],s=clamp(l.len*(.16+rand()*.68),t.L/2+2,l.len-t.L/2-2),p=l.at(s);
   if((!free||free(p.x,p.z,t.W/2+.2))&&clearance(p,t,obstacles,4)&&clearance(p,t,agents.map(a=>({...a.p,L:a.type.L})),3))placed={lane:l,s,p};
  }
  if(!placed){if(allowPartial)continue;throw Error('Trafik avtomobillari uchun joy yetarli emas');}
  agents.push({id:agents.length,type:t,lane:placed.lane,s:placed.s,p:placed.p,turn:null,next:null,lock:null,speed:t.speed*(.65+rand()*.25),cruise:t.speed*(.82+rand()*.22),distance:0,stops:0,turns:0});
 }
 const choose=(a,occupancy)=>{
  if(a.pursuit&&a.chaseCosts){
   const routes=a.lane.next.filter(t=>a.chaseCosts.has(t.to));
   if(routes.length)return routes.reduce((best,t)=>!best||t.len+a.chaseCosts.get(t.to)<best.len+a.chaseCosts.get(best.to)?t:best,null);
  }
  let options=a.lane.next.filter(t=>!t.reverse);if(a.type.id==='bus'){const big=options.filter(t=>t.to.road.lanes===4);if(big.length)options=big;else{const u=a.lane.next.filter(t=>t.reverse&&t.to.road.lanes===4);if(u.length)options=u;}}
  if(!options.length)options=a.lane.next;
  // Prefer uncongested exits; mostly continue straight with occasional turns.
  const scored=options.map(t=>({t,score:rand()*(t.dot>.85?1.35:1)+(t.dot>.85?.15:0)-(occupancy.get(t.to)?.length||0)*.13}));
  scored.sort((a,b)=>b.score-a.score);return scored[0]?.t||null;
 };
 const activeAgents=()=>agents.filter(a=>!a.taken);
 const known=a=>!!a&&agents[a.id]===a&&!a.taken;
 function requestStop(a){if(!known(a)||a.type.id==='police')return false;a.stopRequested=true;return true;}
 function cancelStop(a){if(!known(a))return false;a.stopRequested=false;return true;}
 function take(a){
  if(!known(a)||a.type.id==='police'||a.speed>.25)return false;
  a.taken=true;a.stopRequested=false;
  for(const [node,holder] of reservations)if(holder===a)reservations.delete(node);
  a.lock=null;return true;
 }
 // Dispatch reuses a distant existing patrol, never creates another unit.
 function relocatePatrol(a,l,s,obstacles=[]){
  if(!known(a)||a.type.id!=='police'||!net.lanes.includes(l))return false;
  s=clamp(s,a.type.L/2+2,l.len-a.type.L/2-2);const p=l.at(s);
  if(!clearance(p,a.type,obstacles,2)||!clearance(p,a.type,activeAgents().filter(o=>o!==a).map(o=>({...o.p,L:o.type.L})),2)||free&&!free(p.x,p.z,a.type.W/2+.2))return false;
  for(const [node,holder] of reservations)if(holder===a)reservations.delete(node);
  a.engage=null;a.lane=l;a.s=s;a.p=p;a.prev=p;a.turn=null;a.next=null;a.lock=null;a.speed=a.type.speed*.65;
  return true;
 }
 // Short-range pursuit uses the actual vehicle footprint, rather than a
 // lane headway rule. It is only enabled for responding police units.
 const physics=()=>root.CityPhysics;
 const shapeOf=a=>shapeFor?.(a)||physics().rectangle(a.type.W,a.type.L);
 const polyOf=(o)=>o.poly||physics().transform(physics().rectangle(o.W||.7,o.L||.7),o.x,o.z,o.yaw||0);
 function directStep(a,dt,obstacles,active){
  const P=physics(),target=obstacles.find(o=>o.player),emergency=a.pursuit&&a.type.id==='police';
  if(!P||!onPoliceContact)return false;
  const d=target?dist(a.p,target):Infinity;
  if(!a.engage){
   if(!emergency||!target||d>30||a.turn||a.lock||clock<(a.engageCooldown||0))return false;
   // Don't leave the road to drive straight through an intervening building.
   const dx=target.x-a.p.x,dz=target.z-a.p.z;
   for(let j=2;j<d-2;j+=2)if(free&&!free(a.p.x+dx*j/d,a.p.z+dz*j/d,a.type.W/2+.08))return false;
   a.engage={anchor:a.lane.at(a.s),returning:false,retreat:0,blocked:0};
  }
  const st=a.engage;
  if(!emergency||!target||d>48||st.blocked>2.5)st.returning=true;
  if(st.returning&&st.blocked>3.5&&clock>=(st.retryAt||0)){
   st.retryAt=clock+1.5;
   const choices=[];
   for(const l of net.lanes){
    const s=clamp((a.p.x-l.a.x)*l.dx+(a.p.z-l.a.z)*l.dz,a.type.L/2+2,l.len-a.type.L/2-2);
    for(const at of [s,s-6,s+6]){
     if(at<a.type.L/2+2||at>l.len-a.type.L/2-2)continue;
     const q=l.at(at),d=dist(a.p,q);if(d<55)choices.push({l,s:at,q,d});
    }
   }
   choices.sort((x,y)=>x.d-y.d);
   for(const c of choices){
    if(!clearance(c.q,a.type,obstacles,1)||!clearance(c.q,a.type,active.filter(o=>o!==a).map(o=>({...o.p,L:o.type.L})),1))continue;
    let clear=true;for(let j=1;j<c.d&&clear;j+=1.5)if(free&&!free(a.p.x+(c.q.x-a.p.x)*j/c.d,a.p.z+(c.q.z-a.p.z)*j/c.d,a.type.W/2+.1))clear=false;
    if(clear){st.anchor=c.q;st.blocked=0;a.lane=c.l;a.s=c.s;break;}
   }
  }
  const goal=st.returning?st.anchor:target,distGoal=dist(a.p,goal);
  if(st.returning&&distGoal<.75){
   // Rejoin the same reserved-safe road segment after close pursuit.
   const anchor=st.anchor,poly=P.transform(shapeOf(a),anchor.x,anchor.z,anchor.yaw);
   if(!active.some(o=>o!==a&&dist(o.p,anchor)<o.type.L/2+a.type.L/2+1)&&
      !obstacles.some(o=>dist(o,anchor)<a.type.L/2+(o.L||.7)/2+.5&&P.overlapping(poly,polyOf(o)))){
    a.prev=a.p=anchor;a.engage=null;a.speed=0;a.engageCooldown=clock+1.2;return true;
   }
  }
  const shape=shapeOf(a),radius=P.shapeRadius(shape),start={...a.p},angle=Math.atan2(goal.x-start.x,goal.z-start.z);
  const diff=Math.atan2(Math.sin(angle-start.yaw),Math.cos(angle-start.yaw));
  let backwards=st.retreat>clock&&!st.returning;
  // A slow three-point turn is preferable to a long orbit around a close target.
  if(st.returning&&Math.abs(diff)>Math.PI*.7)backwards=true;
  const desired=st.retreat>clock&&!st.returning?0:backwards?Math.atan2(Math.sin(angle+Math.PI-start.yaw),Math.cos(angle+Math.PI-start.yaw)):diff;
  const yaw=start.yaw+clamp(desired,-dt*2.4,dt*2.4);
  const speedTarget=backwards?4.5:st.returning?Math.min(8,distGoal*3):Math.min(28,Math.max(6,distGoal*1.8));
  const sp=st.retreat>clock&&!st.returning?4.5:Math.abs(desired)>1.25?Math.min(3,speedTarget):speedTarget;
  a.speed=clamp(sp,Math.max(0,a.speed-24*dt),Math.max(0,a.speed)+14*dt);
  const signed=a.speed*(backwards?-1:1);
  const end={x:start.x+Math.sin(yaw)*signed*dt,z:start.z+Math.cos(yaw)*signed*dt,yaw};
  const targetHit=(q,poly)=>target&&(!heightAt||Math.abs((target.y??heightAt(target.x,target.z))-heightAt(q.x,q.z))<1.5)&&
   (target.kind==='walk'?!!P.walkerContact(target,target.yaw||0,(target.W||.65)/2,poly):P.overlapping(poly,polyOf(target)));
  const worldHit=(q,poly)=>blockedPolygon?blockedPolygon(poly):free&&!free(q.x,q.z,a.type.W/2);
  const othersHit=(q,poly)=>{
   for(const o of obstacles)if(o!==target&&dist(q,o)<radius+Math.hypot(o.W||.7,o.L||.7)/2+.2&&P.overlapping(poly,polyOf(o)))return true;
   for(const o of active)if(o!==a&&dist(q,o.p)<radius+Math.hypot(o.type.W,o.type.L)/2+.35&&P.overlapping(poly,P.transform(shapeOf(o),o.p.x,o.p.z,o.p.yaw)))return true;
   return false;
  };
  const safe=P.sweep(start,end,q=>{const poly=P.transform(shape,q.x,q.z,q.yaw);return worldHit(q,poly)||othersHit(q,poly)||targetHit(q,poly);},radius);
  a.prev=start;a.p={x:safe.x,z:safe.z,yaw:safe.yaw,dx:Math.sin(safe.yaw),dz:Math.cos(safe.yaw)};
  const moved=dist(start,a.p);a.distance+=moved;
  if(safe.hit){
   const q=safe.impact,poly=P.transform(shape,q.x,q.z,q.yaw);
   if(emergency&&!st.returning&&!backwards&&targetHit(q,poly)&&!worldHit(q,poly)&&!othersHit(q,poly)&&clock>=(st.nextImpact||0)){
    const hit=onPoliceContact(a,target,q,poly,clock);
    if(hit!==false){st.nextImpact=clock+.9;st.retreat=clock+.85;st.blocked=0;}
   }else if(moved<.02)st.blocked+=dt;
   a.speed=0;
  }else{st.blocked=Math.max(0,st.blocked-dt*2);}
  return true;
 }
 function step(dt,obstacles){
  clock+=dt;const occupancy=new Map(),active=activeAgents();
  for(const a of active)if(!a.turn&&!a.engage){if(!occupancy.has(a.lane))occupancy.set(a.lane,[]);occupancy.get(a.lane).push(a);}
  for(const list of occupancy.values())list.sort((a,b)=>b.s-a.s);
  // Process leading cars first for each lane. Cars in connectors are also advanced.
  const ordered=[...active.filter(a=>a.engage||a.turn),...Array.from(occupancy.values()).flat()];
  const directObstacles=active.filter(o=>o.engage).map(o=>({...o.p,W:o.type.W,L:o.type.L,agent:o}));
  const allObstacles=obstacles.concat(directObstacles);
  for(const a of ordered){
   if((a.engage||a.pursuit)&&directStep(a,dt,obstacles,active))continue;
   const emergency=a.type.id==='police'&&a.pursuit;let allowed=Infinity,target=(emergency?72:a.cruise)*(root.CityDamage?.performanceFactor(a)??1),remaining=(a.turn||a.lane).len-a.s;
   if(a.lock&&!a.turn&&a.lock===a.lane.from&&a.s>a.type.L/2+2){if(reservations.get(a.lock)===a)reservations.delete(a.lock);a.lock=null;}
   if(!a.turn){
    const list=occupancy.get(a.lane)||[],self=list.indexOf(a),front=self>0&&list[self-1].lane===a.lane&&!list[self-1].turn?list[self-1]:null;
    if(front){const gap=front.s-a.s-(a.type.L+front.type.L)/2-2.7;allowed=Math.min(allowed,Math.max(0,gap));}
    if(remaining<Math.max(25,a.type.L+15)){
     if(!a.next||emergency&&!a.lock)a.next=choose(a,occupancy);
     const phase=emergency?null:signalPhase?.(a.lane.to.id,a.lane.road.id,clock),stopOffset=phase?3.7:1.2;
     const lineGap=remaining-a.type.L/2-stopOffset;
     // A reservation acquired on green may clear on yellow. On red, release it
     // if the vehicle is still behind the crossing; a committed car clears safely.
     if(phase==='red'&&a.next&&reservations.get(a.next.node)===a&&lineGap>0){
      reservations.delete(a.next.node);a.lock=null;
     }
     if(!front&&a.next&&(!phase||phase==='green')&&remaining<(phase?Math.max(17,a.type.L/2+12):Math.max(13,a.type.L/2+9))){
      const occupied=reservations.get(a.next.node),entry=(occupancy.get(a.next.to)||[]).at(-1);
      const enough=!entry||entry.s>(a.type.L+entry.type.L)/2+5;
      if((!occupied||occupied===a)&&enough){reservations.set(a.next.node,a);a.lock=a.next.node;}
     }
     if(!a.next||reservations.get(a.next.node)!==a)allowed=Math.min(allowed,Math.max(0,lineGap));
     else target=Math.min(target,emergency?17:a.type.id==='bus'?6:8.4);
    }
      if(emergency&&a.pursuitTarget){
      const p=a.pursuitTarget,along=(p.x-a.lane.a.x)*a.lane.dx+(p.z-a.lane.a.z)*a.lane.dz,
        lateral=Math.abs((p.x-a.lane.a.x)*a.lane.dz-(p.z-a.lane.a.z)*a.lane.dx);
      // Hold a believable following distance while the player is nearby.
      if(lateral<9&&along>a.s&&along<=a.lane.len+3)allowed=Math.min(allowed,Math.max(0,along-a.s-6.8));
    }
   }else target=Math.min(target,emergency?14:a.type.id==='bus'?5.3:7.3);
   // Yield to the player's character and both driveable cars. Obstacle projection
   // excludes vehicles parked on the other side of a lane.
   for(const o of allObstacles){
    if(o.agent===a)continue;
    const px=o.x-a.p.x,pz=o.z-a.p.z,forward=px*a.p.dx+pz*a.p.dz,side=Math.abs(-px*a.p.dz+pz*a.p.dx);
    if(forward<-.25||forward>32||side>a.type.W/2+((o.W||.7)+(o.L||.7))/2+.16)continue;
    const angle=(o.yaw??a.p.yaw)-a.p.yaw,cos=Math.abs(Math.cos(angle)),sin=Math.abs(Math.sin(angle));
    const lateral=((o.W||.7)*cos+(o.L||.7)*sin)/2,longitudinal=((o.L||.7)*cos+(o.W||.7)*sin)/2;
    if(forward<-.25||forward>32||side>a.type.W/2+lateral+.16)continue;
    const gap=forward-a.type.L/2-longitudinal-1.3;allowed=Math.min(allowed,Math.max(0,gap));
   }
   if(Number.isFinite(allowed))target=Math.min(target,Math.sqrt(2*(emergency?9:3.8)*allowed));
   if(a.stopRequested)target=0;
   a.speed=clamp(target,a.speed-(a.stopRequested?28:emergency?14:5.5)*dt,a.speed+(emergency?13:2.2)*dt);
   let advance=Math.min(a.speed*dt,allowed,remaining);
   if(advance<.000001){advance=0;if(target===0)a.speed=0;a.stops++;}
   a.s+=advance;a.distance+=advance;
   if(a.s>=(a.turn||a.lane).len-.00001){
    if(a.turn){a.lane=a.turn.to;a.turn=null;a.next=null;a.s=0;a.turns++;}
    else if(a.next&&reservations.get(a.next.node)===a){a.turn=a.next;a.s=0;}
   }
   a.prev=a.p;a.p=pose(a);
  }
 }
 function update(dt,obstacles=[]){
  acc+=clamp(dt,0,.25);while(acc>=.025){step(.025,obstacles);acc-=.025;}
 }
 function resolve(p,r=.5){
  let hit=false;
  for(const a of agents){if(a.taken)continue;const dx=p.x-a.p.x,dz=p.z-a.p.z;if(Math.hypot(dx,dz)>a.type.L/2+a.type.W/2+r)continue;
   const x=-dx*a.p.dz+dz*a.p.dx,z=dx*a.p.dx+dz*a.p.dz,hx=a.type.W/2,hz=a.type.L/2,cx=clamp(x,-hx,hx),cz=clamp(z,-hz,hz),ox=x-cx,oz=z-cz,d=Math.hypot(ox,oz);
   if(d>=r)continue;
   let nx=x,nz=z;if(d>1e-5){nx=cx+ox/d*(r+.02);nz=cz+oz/d*(r+.02);}else if(hx-Math.abs(x)<hz-Math.abs(z))nx=(x<0?-1:1)*(hx+r+.02);else nz=(z<0?-1:1)*(hz+r+.02);
   p.x+=-(nx-x)*a.p.dz+(nz-z)*a.p.dx;p.z+=(nx-x)*a.p.dx+(nz-z)*a.p.dz;hit=true;
  }
  return hit;
 }
 return {agents,net,update,resolve,activeAgents,requestStop,cancelStop,take,relocatePatrol,time:()=>clock,alpha:()=>clamp(acc/.025,0,1),stats:()=>({count:agents.length,active:activeAgents().length,taken:agents.length-activeAgents().length,types:Object.fromEntries(fleet.map(t=>[t.id,agents.filter(a=>a.type.id===t.id).length])),moved:agents.filter(a=>a.distance>1).length,turns:agents.reduce((n,a)=>n+a.turns,0),distance:Math.round(agents.reduce((n,a)=>n+a.distance,0)),time:clock})};
}
async function load(THREE,base='assets/traffic/'){
 const assets=new Map();
 await Promise.all(FLEET.map(async type=>{
  const gltf=await new Promise((res,rej)=>new THREE.GLTFLoader().load(base+type.id+'.glb',res,undefined,rej));
  assets.set(type.id,prepare(THREE,type,gltf));
 }));
 return assets;
}
function prepare(THREE,type,gltf){
 gltf.scene.updateMatrixWorld(true);
 const rotation=new THREE.Matrix4().makeRotationY(type.yaw),parts=[],box=new THREE.Box3(),wheelBoxes=new Map();
 gltf.scene.traverse(o=>{
  if(!o.isMesh)return;
  const geo=o.geometry.clone();geo.applyMatrix4(o.matrixWorld);geo.applyMatrix4(rotation);geo.computeBoundingBox();
  box.union(geo.boundingBox);
  const name=o.parent?.name||o.name, wheel=/wheel/i.test(o.name)?( /wheel/i.test(name)?name:o.name):type.id==='terrano'&&/^Mesh[2-5]_/.test(o.name)?name:null;
  parts.push({geo,material:o.material,name:o.name,wheel});
 });
 if(!parts.length||box.isEmpty())throw Error('GLB geometriyasi yo‘q: '+type.id);
 const b=box.getSize(new THREE.Vector3()),c=box.getCenter(new THREE.Vector3()),normal=new THREE.Matrix4().makeTranslation(-c.x,-box.min.y,-c.z);
 const scale=new THREE.Matrix4().makeScale(type.W/b.x,type.H/b.y,type.L/b.z);normal.premultiply(scale);
 for(const p of parts){
  p.geo.applyMatrix4(normal);p.geo.computeBoundingSphere();p.geo.computeBoundingBox();
  if(p.wheel){if(!wheelBoxes.has(p.wheel))wheelBoxes.set(p.wheel,new THREE.Box3());wheelBoxes.get(p.wheel).union(p.geo.boundingBox);}
  if(p.material.map)p.material.map.anisotropy=4;
  if(!p.wheel&&root.CityTint)p.material=root.CityTint.materialFor(THREE,type.id,p.geo,p.material,p.name);
 }
 for(const p of parts)if(p.wheel){const b=wheelBoxes.get(p.wheel);p.pivot=b.getCenter(new THREE.Vector3());p.radius=Math.max(.18,(b.max.y-b.min.y)/2);}
 const footprint=root.CityPhysics?.footprint(parts.map(p=>({geometry:p.geo})),THREE);
 const ground=root.CityPhysics?.groundProfile(parts.map(p=>({geometry:p.geo})),THREE,type.W,type.L,.38);
 return {parts,footprint,ground,dimensions:{L:type.L,W:type.W,H:type.H}};
}
function renderPose(a,alpha=1){
 const p=a.prev||a.p;return {x:p.x+(a.p.x-p.x)*alpha,z:p.z+(a.p.z-p.z)*alpha,yaw:p.yaw+Math.atan2(Math.sin(a.p.yaw-p.yaw),Math.cos(a.p.yaw-p.yaw))*alpha};
}
// Transfer the very same normalized meshes and materials, not a replacement car.
function createDriveable(THREE,asset,a,pose,heightAt){
 const type=a.type,g=new THREE.Group(),body=new THREE.Group(),wheels=new Map(),wh={sp:[],fr:[],radii:[]};
 g.name='captured-traffic-'+a.id;g.add(body);
 for(const part of asset.parts){
  let parent=body,geo=part.geo;
  if(part.pivot){
   const key=part.wheel;let wheel=wheels.get(key);
   if(!wheel){
    const steer=new THREE.Group(),spin=new THREE.Group();steer.position.copy(part.pivot);steer.add(spin);body.add(steer);
    spin.rotation.x=a.distance/part.radius;wh.sp.push(spin);wh.radii.push(part.radius);if(part.pivot.z>0)wh.fr.push(steer);
    wheel={spin};wheels.set(key,wheel);
   }
   parent=wheel.spin;geo=geo.clone().translate(-part.pivot.x,-part.pivot.y,-part.pivot.z);
  }
  const mesh=new THREE.Mesh(geo,part.material);mesh.name=part.name;mesh.userData.trafficPrivateGeometry=!!part.pivot;mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);
 }
 g.userData.wh=wh;g.userData.sourceModel=type.id;g.userData.tintedCabin=true;
 const m={id:type.id,n:type.label,W:type.W,L:type.L,H:type.H,max:type.speed*(type.id==='bus'?1.8:2.5),ac:type.id==='bus'?4.5:8,c:0};
 const c={g,m,h:pose.yaw,speed:0,st:0,uploaded:true,fromTraffic:true,trafficId:a.id,trafficAsset:asset};
 g.position.set(pose.x,0,pose.z);g.rotation.y=pose.yaw;
 if(a.damage){c.damage=a.damage;root.CityDamage?.refreshVisual(THREE,c);}
 root.CityPhysics.fitCarGround(c,THREE,heightAt);
 return c;
}
function createRenderer(THREE,assets,agents,quality='auto'){
 const group=new THREE.Group();group.name='Continuous uploaded-model road traffic';const batches=new Map(),dummy=new THREE.Object3D(),mat=new THREE.Matrix4(),local=new THREE.Matrix4(),rot=new THREE.Matrix4(),back=new THREE.Matrix4();
 for(const type of new Map(agents.map(a=>[a.type.id,a.type])).values()){
  const count=agents.filter(a=>a.type.id===type.id).length,asset=assets.get(type.id);if(!count)continue;
  if(!asset)throw Error('Trafik modeli yuklanmagan: '+type.id);
  batches.set(type.id,{count,ground:asset.ground,probeRadius:asset.ground.samples.reduce((r,p)=>Math.max(r,Math.hypot(p[0],p[2])),0)+.03,parts:asset.parts.map(p=>{
   const mesh=new THREE.InstancedMesh(p.geo,p.material,count);mesh.name='uploaded-traffic-'+type.id+'-'+p.name;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;mesh.castShadow=quality!=='low';mesh.receiveShadow=true;mesh.count=0;group.add(mesh);return {...p,mesh};
  })});
 }
 let radius=quality==='low'?320:650;const damaged=new Map();
 let visible=0;
 function removeDamaged(a,c){
  group.remove(c.g);root.CityDamage?.disposeVisual(c);
  c.g.traverse(o=>{if(o.isMesh&&o.userData.trafficPrivateGeometry)o.geometry.dispose();});damaged.delete(a);
 }
 function update(player,heightAt,alpha=1,flatAt=null){
  const counts=new Map();visible=0;
  for(const [a,c] of damaged){if(a.taken)removeDamaged(a,c);else c.g.visible=false;}
  for(const a of agents){
   if(a.taken||Math.hypot(a.p.x-player.x,a.p.z-player.z)>radius)continue;
   const list=batches.get(a.type.id);if(!list)continue;visible++;
   const {x,z,yaw}=renderPose(a,alpha);
   const flat=flatAt?.(x,z,list.probeRadius);
   const pose=flat==null?root.CityPhysics.groundPose(list.ground,x,z,yaw,heightAt):{y:flat-list.ground.minY+.018,pitch:0,roll:0};
   // Undamaged cars remain instanced. Only individually damaged agents
   // receive their own mesh, retaining the original geometry and materials.
   if(a.damage?.revision&&root.CityDamage){
    let c=damaged.get(a);if(!c){c=createDriveable(THREE,assets.get(a.type.id),a,{x,z,yaw},heightAt);damaged.set(a,c);group.add(c.g);}
    c.damage=a.damage;c.h=yaw;c.g.position.set(x,pose.y,z);c.g.rotation.set(pose.pitch,yaw,pose.roll,'YXZ');c.g.visible=true;
    for(let i=0;i<c.g.userData.wh.sp.length;i++)c.g.userData.wh.sp[i].rotation.x=a.distance/c.g.userData.wh.radii[i];
    root.CityDamage.refreshVisual(THREE,c);a.damageFootprint=root.CityPhysics.carShape(c,THREE);
    continue;
   }
   const n=counts.get(a.type.id)||0;counts.set(a.type.id,n+1);
   dummy.position.set(x,pose.y,z);dummy.rotation.set(pose.pitch,yaw,pose.roll,'YXZ');dummy.updateMatrix();
   for(const p of list.parts){
    mat.copy(dummy.matrix);
    if(p.pivot){const v=p.pivot;local.makeTranslation(v.x,v.y,v.z);rot.makeRotationX(a.distance/p.radius);back.makeTranslation(-v.x,-v.y,-v.z);mat.multiply(local).multiply(rot).multiply(back);}
    p.mesh.setMatrixAt(n,mat);
   }
  }
  for(const [id,b] of batches)for(const p of b.parts){p.mesh.count=counts.get(id)||0;p.mesh.visible=p.mesh.count>0;p.mesh.instanceMatrix.needsUpdate=true;}
 }
 return {group,update,setProfile:p=>{radius=p.traffic;},visible:()=>visible,damagedCount:()=>damaged.size};
}
root.CityTraffic={FLEET,TOTAL,graph,createSimulation,load,prepare,createRenderer,renderPose,createDriveable};
})(typeof window!=='undefined'?window:globalThis);
