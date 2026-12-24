/* Arcade tyre grip. The body yaw and direction of travel are independent
   during a slide and smoothly converge when road grip returns. */
(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
function requested(c,steer,{mobile=false,brake=false,handbrake=false,air=false,enabled=true}={}){
 if(!enabled||air||c.speed<7.5||Math.abs(steer)<.18)return false;
 return !!handbrake||!!brake||(mobile&&(c.speed>=22||c.motionHeading!==undefined&&c.speed>=15)&&Math.abs(steer)>=.62);
}
function reset(c){delete c.motionHeading;delete c.drifting;delete c.slip;delete c.handbraking;}
function steer(c,dt,input,drift=false,air=false){
 if(air)return;
 dt=clamp(dt,0,.1);input=clamp(input,-1,1);
 const previous=c.h,rate=1.7*clamp(c.speed/8,-1,1)*(1-Math.min(.5,Math.abs(c.speed)/70));
 if(c.speed<5.5){reset(c);c.h-=input*rate*dt;return;}
 if(!drift&&c.motionHeading===undefined){c.h-=input*rate*dt;return;}
 // Handbrake/fast corner releases rear tyre grip, allowing more body rotation.
 if(c.motionHeading===undefined)c.motionHeading=previous;
 c.h-=input*rate*dt*(drift?1.4:1);
 const difference=angle(c.h-c.motionHeading);
 c.motionHeading+=difference*(1-Math.exp(-dt*(drift?1.15:4.6)));
 let slip=angle(c.h-c.motionHeading);
 if(Math.abs(slip)>.86){c.motionHeading=c.h-Math.sign(slip)*.86;slip=angle(c.h-c.motionHeading);}
 c.slip=slip;c.drifting=drift&&Math.abs(slip)>.12;
 if(!drift&&Math.abs(slip)<.025)reset(c);
}
function traction(c,dt,braking=false,handbrake=false){
 // Braking while drifting still slows the vehicle; it does not engage R.
 c.speed*=Math.exp(-(handbrake ? 1.15 : braking ? .72 : .27)*dt);
}
// Ordinary braking and handbrake are independent inputs. Keyboard S only
// becomes reverse after stopping, including when the player ends a drift.
function drive(c,dt,st,{mobile=false,gas=0,brake=0,handbrake=false,air=false,condition=1,enabled=root.CitySettings?.get('drift')!==false}={}){
 const normalBrake=brake>.05&&(mobile||c.speed>0||gas>.05);
 const drift=requested(c,st,{mobile,brake:normalBrake,handbrake,air,enabled});
 if(!enabled&&!air)reset(c);
 const holding=!!handbrake&&!air;
 c.handbraking=holding;
 if(air){c.gas=0;c.speed*=Math.exp(-.025*dt);return false;}
 const tx=root.CityTransmission;
 if(drift){
  tx.applyPedals(c,dt,normalBrake||handbrake?0:gas,0,condition);
  traction(c,dt,normalBrake,handbrake);
 }else if(mobile)tx.applyPedals(c,dt,gas,brake,condition,handbrake);
 else tx.applyKeyboard(c,dt,gas,brake,condition,handbrake);
 steer(c,dt,st,drift,air);
 c.handbraking=holding;
 return drift;
}
function wheelLocked(car,w,spin){
 if(!car.handbraking||!w.fr?.length)return false;
 // The steer pivots own their front-wheel spin groups on all imported cars.
 for(let node=spin;node&&node!==car.g;node=node.parent)if(w.fr.includes(node))return false;
 return true;
}
// Small reusable tyre-smoke pool: one draw call, no new mesh per drift.
function createSmoke(T,capacity=24){
 const positions=new Float32Array(capacity*3),sizes=new Float32Array(capacity),opacity=new Float32Array(capacity),age=new Float32Array(capacity);
 age.fill(2);
 const geometry=new T.BufferGeometry();
 for(const [key,data,components] of [['position',positions,3],['size',sizes,1],['opacity',opacity,1]]){
  geometry.setAttribute(key,new T.BufferAttribute(data,components).setUsage(T.DynamicDrawUsage));
 }
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:'attribute float size; attribute float opacity; varying float vOpacity; void main(){vOpacity=opacity; vec4 p=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*p; gl_PointSize=clamp(size*340.0/max(1.0,-p.z),2.0,38.0);}',
  fragmentShader:'varying float vOpacity; void main(){float r=length(gl_PointCoord-vec2(.5))*2.0; float a=1.0-smoothstep(.08,1.0,r); if(a*vOpacity<.005)discard; gl_FragColor=vec4(.76,.78,.80,a*vOpacity);}'
 });
 const mesh=new T.Points(geometry,material);mesh.name='Pooled rear tyre smoke';mesh.frustumCulled=false;mesh.visible=false;
 let next=0,delay=0,active=0;
 function update(points,heightAt,dt){
  dt=clamp(dt||.025,0,.1);delay=Math.max(0,delay-dt);
  if(points&&delay===0){
   delay=.105;
   for(const {x,z} of points){
    const i=next;next=(next+1)%capacity;
    age[i]=0;positions[i*3]=x;positions[i*3+1]=heightAt(x,z)+.2;positions[i*3+2]=z;
   }
  }
  if(!points&&!active)return;
  active=0;
  for(let i=0;i<capacity;i++){
   if(age[i]>=1.05){opacity[i]=0;continue;}
   age[i]+=dt;const life=age[i]/1.05;
   positions[i*3+1]+=.5*dt;sizes[i]=.26+life*.62;opacity[i]=Math.max(0,(1-life)*.33);
   if(opacity[i]>0)active++;
  }
  mesh.visible=active>0;
  for(const attr of Object.values(geometry.attributes))attr.needsUpdate=true;
 }
 return {mesh,update,stats:()=>({active,capacity})};
}
// Two rear-tyre strips in one reusable mesh. A bounded ring buffer retains
// old skid marks in world space without allocating a new mesh per frame.
function createMarks(T,{capacity=1100,wheelPoints=null}={}){
 const xyz=new Float32Array(capacity*6*3);
 const geometry=new T.BufferGeometry(),attr=new T.BufferAttribute(xyz,3);
 attr.setUsage(T.DynamicDrawUsage);geometry.setAttribute('position',attr);geometry.setDrawRange(0,0);
 const material=new T.MeshBasicMaterial({color:0x171a1c,transparent:true,opacity:.60,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
 const mesh=new T.Mesh(geometry,material);mesh.name='Persistent drift tyre marks';mesh.frustumCulled=false;
 const smoke=createSmoke(T);mesh.add(smoke.mesh);
 let write=0,count=0,last=null,owner=null;
 function strip(a,b,h,width=.22){
  const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
  if(len<.07||len>6.5)return false;
  const nx=-dz/len*width/2,nz=dx/len*width/2;
  const points=[[a.x+nx,a.z+nz],[a.x-nx,a.z-nz],[b.x+nx,b.z+nz],[b.x-nx,b.z-nz]];
  let k=write*18;
  for(const i of [0,1,2,2,1,3]){const [x,z]=points[i];xyz[k++]=x;xyz[k++]=h(x,z)+.026;xyz[k++]=z;}
  write=(write+1)%capacity;count=Math.min(capacity,count+1);return true;
 }
 function update(car,heightAt,dt=.025){
  if(!car?.drifting||Math.abs(car.slip||0)<.12||car.speed<5.5||car.bridgeFlight){last=null;owner=null;smoke.update(null,heightAt,dt);return;}
  const p=car.g.position,c=Math.cos(car.h),s=Math.sin(car.h);
  const wheels=wheelPoints?.(car)||root.CityPhysics.carGroundProfile(car,T).wheels.slice(0,2);
  const points=wheels.map(([x,z])=>({x:p.x+c*x+s*z,z:p.z-s*x+c*z}));
  smoke.update(points,heightAt,dt);
  if(owner!==car){owner=car;last=points;return;}
  if(last&&Math.hypot(points[0].x-last[0].x,points[0].z-last[0].z)>=.18){
   let changed=false;
   for(let i=0;i<points.length;i++)changed=strip(last[i],points[i],heightAt)||changed;
   if(changed){attr.needsUpdate=true;geometry.setDrawRange(0,count*6);}
   last=points;
  }
 }
 return {mesh,update,smoke,stats:()=>({segments:count,capacity,vertices:geometry.drawRange.count})};
}
root.CityDrift={requested,steer,traction,drive,wheelLocked,reset,createMarks};
})(typeof window!=='undefined'?window:globalThis);
