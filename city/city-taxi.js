/* Original in-game taxi jobs on the actual connected street network.
   Quoted fare is based on shortest road distance, never extra loops. */
(function(root){
'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const fareFor=metres=>Math.min(50,Math.max(1,Math.round(metres/20))); // $1 per 20 route metres, $50 cap
function stops(layout,free){
 const out=[];
 for(const r of layout.roads){
  if(r.bridge||r.len<48)continue;
  for(const t of [.32,.68])for(const side of [-1,1]){
   const offset=r.width/2-1.7,c={x:r.a.x+r.dx*r.len*t,z:r.a.z+r.dz*r.len*t};
   const stop={x:c.x-r.dz*offset*side,z:c.z+r.dx*offset*side,road:r,t,center:c,
    passenger:{x:c.x-r.dz*(r.width/2+1.15)*side,z:c.z+r.dx*(r.width/2+1.15)*side},
    yaw:Math.atan2(r.dz*side,-r.dx*side),name:r.name||'Riverside City'};
   if(free(stop.x,stop.z,1.25)&&free(stop.passenger.x,stop.passenger.z,.4))out.push(stop);
  }
 }
 return out;
}
function paths(layout,from){
 const nodes=new Map(),links=new Map();
 for(const r of layout.roads){
  nodes.set(r.from,r.a);nodes.set(r.to,r.b);
  for(const [u,v] of [[r.from,r.to],[r.to,r.from]]){if(!links.has(u))links.set(u,[]);links.get(u).push({to:v,len:r.len});}
 }
 const d=new Map([[from.road.from,from.road.len*from.t],[from.road.to,from.road.len*(1-from.t)]]),prev=new Map(),seen=new Set();
 while(true){
  let u=null,best=Infinity;
  for(const [id,n] of d)if(!seen.has(id)&&n<best){u=id;best=n;}
  if(u===null)break;seen.add(u);
  for(const edge of links.get(u)||[]){const next=best+edge.len;if(next<(d.get(edge.to)??Infinity)){d.set(edge.to,next);prev.set(edge.to,u);}}
 }
 return to=>{
  const a=(d.get(to.road.from)??Infinity)+to.road.len*to.t,b=(d.get(to.road.to)??Infinity)+to.road.len*(1-to.t);
  let n=a<=b?to.road.from:to.road.to,length=Math.min(a,b);
  const direct=from.road===to.road?from.road.len*Math.abs(from.t-to.t):Infinity;
  if(direct<=length)return {metres:direct,points:[from,from.center,to.center,to]};
  if(!Number.isFinite(length))return null;
  const chain=[];while(n!=null){chain.push(nodes.get(n));n=prev.get(n);}
  return {metres:length,points:[from,from.center,...chain.reverse(),to.center,to]};
 };
}
function create(layout,{free=()=>true,random=Math.random,onPay=()=>{},onNotice=()=>{}}={}){
 const places=stops(layout,free);let job=null,wait=0,lastDrop=null;
 const pick=arr=>arr[Math.min(arr.length-1,Math.floor(random()*arr.length))];
 function start(car,pos){
  if(job||!car||!pos)return false;
  let nearby=places.filter(p=>dist(pos,p)>24&&dist(pos,p)<160&&(!lastDrop||dist(lastDrop,p)>24));
  if(!nearby.length)nearby=places.filter(p=>dist(pos,p)>20).sort((a,b)=>dist(pos,a)-dist(pos,b)).slice(0,10);
  // Try multiple nearby stops so unusual imported layouts don't create unreachable jobs.
  for(let tries=0;tries<Math.min(12,nearby.length);tries++){
   const pickup=pick(nearby),route=paths(layout,pickup);
   const options=places.map(drop=>({drop,route:route(drop)})).filter(o=>o.route&&o.route.metres>=250&&o.route.metres<=950&&dist(o.drop,pickup)>120);
   if(!options.length)continue;
   const {drop,route:trip}=pick(options),metres=Math.round(trip.metres);
   job={stage:'pickup',car,pickup,drop,route:trip.points,metres,fare:fareFor(metres)};wait=0;return true;
  }
  return false;
 }
 function cancel(reason='Taksi buyurtmasi bekor qilindi'){if(!job)return false;job=null;wait=0;onNotice(reason);return true;}
 function tick(dt,{car,position,speed=0,defeated=false,wanted=false,airborne=false}={}){
  if(!job)return null;
  if(defeated||wanted||car!==job.car){cancel(wanted?'Politsiya sababli buyurtma bekor qilindi':undefined);return 'cancelled';}
  if(!position)return null;
  const target=job.stage==='pickup'?job.pickup:job.drop;
  if(airborne||Math.abs(speed)>.8||dist(position,target)>4.5){wait=0;return null;}
  wait+=Math.max(0,Math.min(.05,dt||0));if(wait<.65)return null;
  wait=0;
  if(job.stage==='pickup'){job.stage='dropoff';onNotice('Yo‘lovchi mindi — manzilga olib boring');return 'boarded';}
  const complete=job;job=null;lastDrop=complete.drop;
  onPay(complete.fare,complete);return 'delivered';
 }
 return {start,cancel,tick,get job(){return job;},get target(){return job&&(job.stage==='pickup'?job.pickup:job.drop);},places};
}
function drawMap(ctx,taxi,position,x,y,scale,size,big){
 const job=taxi?.job,target=taxi?.target;if(!job||!target)return;
 const xy=p=>[x+(p.x-position.x)*scale,y+(p.z-position.z)*scale];
 ctx.save();ctx.strokeStyle='#ffd34b';ctx.lineWidth=big?5:3;ctx.lineJoin='round';ctx.lineCap='round';
 if(job.stage==='dropoff'&&job.route.length){ctx.beginPath();job.route.forEach((p,i)=>{const [u,v]=xy(p);if(i)ctx.lineTo(u,v);else ctx.moveTo(u,v);});ctx.stroke();}
 let [u,v]=xy(target);if(!big){const dx=u-size/2,dy=v-size/2,mag=Math.hypot(dx,dy),rad=size/2-17;if(mag>rad){u=size/2+dx*rad/mag;v=size/2+dy*rad/mag;}}
 ctx.beginPath();ctx.arc(u,v,big?13:10,0,Math.PI*2);ctx.fillStyle=job.stage==='pickup'?'#ffd34b':'#6ff0ac';ctx.fill();ctx.strokeStyle='#16222f';ctx.lineWidth=2;ctx.stroke();
 ctx.font='bold '+(big?16:12)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#14202b';ctx.fillText(job.stage==='pickup'?'T':'M',u,v);ctx.restore();
}
root.CityTaxi={create,stops,paths,fareFor,drawMap};
})(typeof window!=='undefined'?window:globalThis);
