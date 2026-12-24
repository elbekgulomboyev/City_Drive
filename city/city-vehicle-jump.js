/* Bridge crest jump: take-off geometry comes from the original JSON bridges,
   while airborne motion and landings use the car's real underside. */
(function(root){
'use strict';
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const MIN_SPEED=25,GRAVITY=11.5;
function crossing(layout,start,end,speed,width=2){
 if(!layout?.bridges||Math.abs(speed)<MIN_SPEED)return null;
 const dx=end.x-start.x,dz=end.z-start.z,travel=Math.hypot(dx,dz);
 if(travel<.001)return null;
 for(const r of layout.bridges){
  const along=(p)=>(p.x-r.a.x)*r.dx+(p.z-r.a.z)*r.dz;
  const side=(p)=>-(p.x-r.a.x)*r.dz+(p.z-r.a.z)*r.dx;
  const a=along(start),b=along(end),step=b-a;
  if(Math.abs(step)<travel*.85)continue;
  // Both transitions at the raised deck can launch the car.  On the
  // descending side the road falls away, so the lift is slightly smaller.
  // The normal ramp bottom, sidewalk and rail never launch it.
  const entry=step>0?r.bridge.ramp:r.len-r.bridge.ramp,exit=r.len-entry;
  for(const [crest,kind] of [[entry,'uphill'],[exit,'downhill']]){
   if(!((step>0&&a<crest&&b>=crest)||(step<0&&a>crest&&b<=crest)))continue;
   const f=(crest-a)/step,p={x:start.x+dx*f,z:start.z+dz*f};
   if(Math.abs(side(p))>r.width/2-width/2-.25)continue;
   return {f,p,bridge:r,kind,slope:r.bridge.height/(r.bridge.ramp-r.width/2)};
  }
 }
 return null;
}
const airborne=c=>!!c?.bridgeFlight;
function configureLaunch(speed,slope,kind="uphill"){
 // Arcade lift keeps the bridge jump visible. The slope contributes to
 // the launch velocity, but a hard cap prevents excessive flight.
 const v=Math.abs(speed);
 return kind==="downhill"?clamp(v*slope*.46+1.5,3.2,6.0):clamp(v*slope+1.8,5.2,10.0);
}
function range(c,dt=0){
 if(!airborne(c))return null;
 const a=c.bridgeFlight,m=c.m,p=c.g.position,dy=a.vy*dt-.5*GRAVITY*dt*dt,
  clearance=Math.abs(Math.sin(c.g.rotation.x))*(m.L||4.7)/2+Math.abs(Math.sin(c.g.rotation.z))*(m.W||2)/2;
 return {bottom:p.y+Math.min(0,dy)+(a.minY||0)-clearance,top:p.y+Math.max(0,dy)+(m.H||1.8)+clearance};
}
function step(c,T,heightAt,layout,start,end,dt,allowLaunch=true,blocked=false){
 const F=root.CityPhysics,g=c.g,p=g.position,profile=F.carGroundProfile(c,T);
 const ground=F.groundPose(profile,p.x,p.z,c.h,heightAt);
 const apply=(pose)=>{p.y=pose.y;g.rotation.set(pose.pitch,c.h,pose.roll,'YXZ');return pose;};
 if(!c.bridgeFlight){
  const hit=allowLaunch&&!blocked?crossing(layout,start,end,c.speed,c.m.W):null;
  if(!hit)return apply(ground);
  const impulse=configureLaunch(c.speed,hit.slope,hit.kind);
  const crestPose=F.groundPose(profile,hit.p.x,hit.p.z,c.h,heightAt);
  const sign=c.speed>=0?1:-1,elapsed=dt*(1-hit.f);
  const pitch=hit.kind==="downhill"?sign*clamp(Math.atan(hit.slope)*.45,.045,.14):-sign*clamp(Math.atan(hit.slope)+.065,.12,.30);
  const y=crestPose.y+impulse*elapsed-.5*GRAVITY*elapsed*elapsed;
  const safeY=F.groundLift(profile,p.x,p.z,c.h,pitch,crestPose.roll,heightAt);
  c.bridgeFlight={vy:impulse-GRAVITY*elapsed,time:elapsed,pitch,roll:crestPose.roll,minY:profile.minY,launchSpeed:c.speed,bridge:hit.bridge.id,kind:hit.kind};
  return apply({y:Math.max(y,safeY+.035),pitch,roll:crestPose.roll,airborne:true,launched:true});
 }
 const a=c.bridgeFlight;
 const vy=a.vy-GRAVITY*dt,proposedY=p.y+a.vy*dt-.5*GRAVITY*dt*dt;
 a.time+=dt;
 // Align toward the road before landing, instead of snapping upright.
 const altitude=Math.max(0,p.y-ground.y);
 const blend=vy<0?clamp((1.5-altitude)/1.5,0,1):0;
 const desiredPitch=ground.pitch*blend+(-Math.sign(a.launchSpeed)*clamp(vy/Math.max(Math.abs(a.launchSpeed),12)*.4,-.14,.20))*(1-blend);
 const pitch=a.pitch+(desiredPitch-a.pitch)*(1-Math.exp(-dt*4.5)),roll=a.roll+(ground.roll-a.roll)*(1-Math.exp(-dt*5));
 const safeY=F.groundLift(profile,p.x,p.z,c.h,pitch,roll,heightAt);
 if(vy<=0&&proposedY<=Math.max(ground.y,safeY)+.02){
  delete c.bridgeFlight;
  // The real terrain-fitting pose keeps every tyre/body point above the deck.
  const landing=apply(ground);landing.landed=true;
  c.speed*=.91;return landing;
 }
 a.vy=vy;a.pitch=pitch;a.roll=roll;
 // Solid terrain still prevents sinking if the car meets a rising deck.
 return apply({y:Math.max(proposedY,safeY+.018),pitch,roll,airborne:true});
}
root.CityVehicleJump={MIN_SPEED,GRAVITY,crossing,configureLaunch,airborne,range,step};
})(typeof window!=='undefined'?window:globalThis);
