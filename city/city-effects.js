/* Sparse, reusable weather, windshield and damage effects for mobile rendering. */
(function(root){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),glassRigs=new WeakMap();
function approximateSurface(T,c){
 const g=c.g,meshes=[],wheels=g.userData.wh?.sp||[];
 g.updateMatrixWorld(true);g.traverse(o=>{if(!o.isMesh||!o.visible||!o.geometry?.attributes.position)return;for(let p=o;p&&p!==g;p=p.parent)if(p.userData.animVisual||p.userData.driver||p.userData.damageDetail||wheels.includes(p))return;if(/wheel|tire|tyre|mirror|spoiler|headlight|taillight/i.test(o.name))return;meshes.push(o);});
 const inv=new T.Matrix4().copy(g.matrixWorld).invert(),b=new T.Box3(),v=new T.Vector3();
 for(const o of meshes){const a=o.geometry.attributes.position,m=new T.Matrix4().multiplyMatrices(inv,o.matrixWorld);for(let i=0;i<a.count;i++)b.expandByPoint(v.fromBufferAttribute(a,i).applyMatrix4(m));}
 if(b.isEmpty())return null;
 const s=b.getSize(new T.Vector3()),center=b.getCenter(new T.Vector3()),ray=new T.Raycaster();
 function point(x,z){const o=new T.Vector3(x,b.max.y+2,z),start=g.localToWorld(o),dir=new T.Vector3(0,-1,0).transformDirection(g.matrixWorld);ray.set(start,dir);ray.far=s.y+4;const hit=ray.intersectObjects(meshes,false)[0];return hit?g.worldToLocal(hit.point):null;}
 // Detect the sloping front window on the actual centre profile; the atlas
 // cars need no named/transparent glass material to align a wiper.
 let front=null,top=null,score=-Infinity;
 for(let i=0;i<12;i++){const z=center.z+s.z*(-.04+i*.024),p=point(center.x,z),q=point(center.x,z+s.z*.038);if(!p||!q)continue;const drop=p.y-q.y;if(drop>score&&p.y>b.min.y+s.y*.52&&q.y>b.min.y+s.y*.40){front=q;top=p;score=drop;}}
 if(!front||score<.005){front=point(center.x,center.z+s.z*.15);top=point(center.x,center.z+s.z*.02);}
 if(!front||!top)return null;
 // Trace further toward the top of the windshield to estimate its sweep plane.
 const upper=point(center.x,front.z-s.z*.12);if(upper&&upper.y>front.y+.03)top=upper;
 let up=top.clone().sub(front);if(up.length()<.09||up.y<0)up.set(0,.45,-.55);up.normalize();
 const normal=new T.Vector3(1,0,0).cross(up).normalize();if(normal.y<0)normal.negate();
 return {front,top,up,normal,center,width:s.x,height:s.y,length:s.z,point};
}
// Read the actual tinted glass triangles, including indexed atlas material
// groups. Connected components separate the front glazing from rear/side panes.
function windshield(T,c){
 const g=c.g,triangles=[];g.updateMatrixWorld(true);
 const inv=g.matrixWorld.clone().invert();
 g.traverse(o=>{
  if(!o.isMesh||!o.geometry?.attributes.position)return;
  for(let p=o;p&&p!==g;p=p.parent)if(p.userData.animVisual||p.userData.driver||p.userData.damageDetail)return;
  const mats=Array.isArray(o.material)?o.material:[o.material],geo=o.geometry,a=geo.attributes.position,idx=geo.index,n=idx?idx.count:a.count,m=inv.clone().multiply(o.matrixWorld);
  const groups=Array.isArray(o.material)?geo.groups:[{start:0,count:n,materialIndex:0}];
  for(const part of groups){
   if(!mats[part.materialIndex]?.userData?.cabinTint)continue;
   for(let k=part.start;k+2<Math.min(n,part.start+part.count);k+=3){
    const v=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(a,idx?idx.getX(k+j):k+j).applyMatrix4(m));
    const normal=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])),area=normal.length()/2;
    if(area<1e-8)continue;normal.normalize();const center=v[0].clone().add(v[1]).add(v[2]).divideScalar(3);
    triangles.push({v,normal,area,center});
   }
  }
 });
 if(!triangles.length)return null;
 const high=Math.max(...triangles.flatMap(t=>t.v.map(v=>v.y))),left=triangles.filter(t=>Math.abs(t.normal.z)>.24&&Math.abs(t.normal.x)<.82&&t.center.y>high*.74);
 const components=[],key=v=>v.toArray().map(x=>Math.round(x*10000)).join(',');
 while(left.length){
  const cp=[left.pop()],keys=new Set(cp[0].v.map(key));let changed=true;
  while(changed){changed=false;for(let i=left.length-1;i>=0;i--){const k=left[i].v.map(key);if(k.some(x=>keys.has(x))){cp.push(left.splice(i,1)[0]);k.forEach(x=>keys.add(x));changed=true;}}}
  const box=new T.Box3().setFromPoints(cp.flatMap(t=>t.v)),area=cp.reduce((a,t)=>a+t.area,0),z=(box.min.z+box.max.z)/2;
  if(area>.045&&box.max.x-box.min.x>.18)components.push({cp,box,z,area});
 }
 if(!components.length)return null;
 components.sort((a,b)=>b.z-a.z);const lead=components[0],front=components.filter(a=>Math.abs(a.z-lead.z)<.12).flatMap(a=>a.cp);
 const vertices=front.flatMap(t=>t.v),box=new T.Box3().setFromPoints(vertices),height=box.max.y-box.min.y;
 if(height<.045)return null;
 const avg=vs=>vs.reduce((p,v)=>p.add(v),new T.Vector3()).divideScalar(vs.length);
 const low=avg(vertices.filter(v=>v.y<=box.min.y+height*.25)),top=avg(vertices.filter(v=>v.y>=box.max.y-height*.25));
 let up=top.clone().sub(low);up.x=0;if(up.length()<.02)return null;up.normalize();
 const normal=new T.Vector3(1,0,0).cross(up).normalize();if(normal.z<0)normal.negate();
 const coords=v=>[v.x,v.dot(up)],projected=front.map(t=>({v:t.v,q:t.v.map(coords)}));
 const vv=vertices.map(v=>v.dot(up)),minX=box.min.x,maxX=box.max.x,minV=Math.min(...vv),maxV=Math.max(...vv),width=maxX-minX;
 function sample(x,h){
  let best=null;
  for(const t of projected){
   const [a,b,d]=t.q,ax=b[0]-a[0],ay=b[1]-a[1],bx=d[0]-a[0],by=d[1]-a[1],det=ax*by-ay*bx;if(Math.abs(det)<1e-9)continue;
   const u=((x-a[0])*by-(h-a[1])*bx)/det,v=(ax*(h-a[1])-ay*(x-a[0]))/det;
   if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001){const p=t.v[0].clone().multiplyScalar(1-u-v).addScaledVector(t.v[1],u).addScaledVector(t.v[2],v);if(!best||p.z>best.z)best=p;}
  }return best;
 }
 const center=box.getCenter(new T.Vector3());
 return {front:low,top,up,normal,center,width,height:maxV-minV,length:box.max.z-box.min.z,minX,maxX,minV,maxV,sample,coords,triangles:front.length};
}
function surface(T,c){return windshield(T,c)||approximateSurface(T,c);}
const STEPS=48;
function fittedSweep(T,s,side){
 if(!s.sample)return null;
 const mid=(s.minX+s.maxX)*.5,half=s.width*.5,span=s.maxV-s.minV,margin=Math.min(.020,span*.045);
 const inside=(x,v,m=margin)=>s.sample(x,v)&&s.sample(x-m,v)&&s.sample(x+m,v)&&s.sample(x,v-m)&&s.sample(x,v+m);
 // Each pivot is in the lower portion of its own pane. Humvee's center
 // divider and any curved/narrow edge are handled by the actual triangles.
 let best=null;
 for(const fraction of [.44,.50,.56,.62,.38,.68,.31,.75]){
  const x=mid+side*half*fraction;
  for(let j=1;j<=12;j++){
   const v=s.minV+span*(.03+j*.022);if(!inside(x,v))continue;
   let maxRadius=Math.min(half*.88,span*.70,.56);
   const dir=(f)=>{const angle=.16+f*1.20;return [-side*Math.cos(angle),Math.sin(angle)];};
   for(let k=0;k<=STEPS;k++){
    const [dx,dv]=dir(k/STEPS);
    // Find the FIRST boundary along the radial path, not just the endpoint.
    for(let r=.025;r<=maxRadius+.001;r+=.022){
     if(!inside(x+dx*r,v+dv*r)){maxRadius=Math.min(maxRadius,Math.max(0,r-.024));break;}
    }
   }
   if(maxRadius>.075&&(!best||maxRadius>best.radius))best={x,v,radius:maxRadius,dir};
   break;
  }
 }
 if(!best)return null;
 const {x,v,radius,dir}=best,point=(a,b)=>s.sample(a,b)?.addScaledVector(s.normal,.012),base=point(x,v),frames=[];
 if(!base)return null;
 for(let i=0;i<=STEPS;i++){
  const [dx,dv]=dir(i/STEPS),at=f=>point(x+dx*radius*f,v+dv*radius*f),armEnd=at(.58),bladeStart=at(.42),tip=at(1);
  if(!armEnd||!bladeStart||!tip)return null;
  frames.push({armEnd,bladeStart,tip});
 }
 return {base,frames,radius};
}
function glassRig(T,c){
 let r=glassRigs.get(c.g);if(r)return r;
 const spec=surface(T,c);if(!spec)return null;
 const g=new T.Group();g.name='Windshield effects';g.userData.animVisual=true;c.g.add(g);
 const wipers=[],material=new T.MeshLambertMaterial({color:0x171a1d});
 for(const side of [-1,1]){
  const fit=fittedSweep(T,spec,side);if(!fit)continue;
  const arm=new T.Mesh(new T.BoxGeometry(.014,.014,1),material),blade=new T.Mesh(new T.BoxGeometry(.026,.014,1),material);arm.name='Windshield wiper arm';blade.name='Windshield wiper blade';arm.visible=blade.visible=false;g.add(arm,blade);wipers.push({...fit,arm,blade});
 }
 r={spec,g,wipers,cracked:false};glassRigs.set(c.g,r);return r;
}
function wipers(T,c,on,time){
 if(!c)return;let r=glassRigs.get(c.g);if(!r&&!on)return;if(!r)r=glassRig(T,c);if(!r)return;
 const phase=(.5-.5*Math.cos(time*Math.PI*2/1.5))*STEPS,idx=Math.min(STEPS-1,Math.floor(phase)),f=phase-idx;
 function rod(mesh,a,b){const d=b.clone().sub(a),len=d.length();if(len<.001){mesh.visible=false;return;}mesh.position.copy(a).lerp(b,.5);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),d.divideScalar(len));mesh.scale.z=len;}
 for(const w of r.wipers){w.arm.visible=w.blade.visible=on;if(!on)continue;
  const a=w.frames[idx],b=w.frames[idx+1],at=k=>a[k].clone().lerp(b[k],f);
  rod(w.arm,w.base,at('armEnd'));rod(w.blade,at('bladeStart'),at('tip'));
 }
}
function crack(T,c){
 const r=glassRig(T,c);if(!r||r.cracked)return false;r.cracked=true;
 const {spec}=r,center=spec.front.clone().addScaledVector(spec.up,.22),right=new T.Vector3(1,0,0),v=[];
 function pt(x,y){return center.clone().addScaledVector(right,x).addScaledVector(spec.up,y).addScaledVector(spec.normal,.019);}
 for(let j=0;j<10;j++){
  const a=j*Math.PI*2/10+.11,end=.09+(j%4)*.065;let last=pt(0,0);
  for(let k=1;k<=4;k++){const f=end*k/4,q=pt(Math.cos(a+k*.19)*f,Math.sin(a+k*.19)*f*.70);v.push(...last.toArray(),...q.toArray());last=q;}
 }
 for(let j=0;j<10;j++){const a=j*Math.PI*2/10,b=(j+1)*Math.PI*2/10;v.push(...pt(Math.cos(a)*.12,Math.sin(a)*.08).toArray(),...pt(Math.cos(b)*.13,Math.sin(b)*.09).toArray());}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));const lines=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xcedbe2,transparent:true,opacity:.78,depthWrite:false}));lines.name='Shattered windshield';r.g.add(lines);return true;
}
function create(T,scene){
 const n=48,positions=new Float32Array(n*3),colors=new Float32Array(n),sizes=new Float32Array(n),geometry=new T.BufferGeometry();
 const pos=new T.BufferAttribute(positions,3),alpha=new T.BufferAttribute(colors,1),size=new T.BufferAttribute(sizes,1);[pos,alpha,size].forEach(a=>a.setUsage(T.DynamicDrawUsage));geometry.setAttribute('position',pos);geometry.setAttribute('aAlpha',alpha);geometry.setAttribute('aSize',size);
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{},vertexShader:'attribute float aAlpha;attribute float aSize;varying float vAlpha;void main(){vAlpha=aAlpha;vec4 p=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*p;gl_PointSize=clamp(aSize*280.0/max(1.0,-p.z),2.0,65.0);}',fragmentShader:'varying float vAlpha;void main(){vec2 v=gl_PointCoord-.5;float a=1.0-smoothstep(.07,.5,length(v));gl_FragColor=vec4(vec3(.25),a*vAlpha);}'});
 const smoke=new T.Points(geometry,material);smoke.frustumCulled=false;smoke.visible=false;scene.add(smoke);
 const particles=Array.from({length:n},()=>({life:0,x:0,y:0,z:0}));let spawn=0,next=0,time=0,last=null;
 const rev=new WeakMap();
 const shardN=20,shardPos=new Float32Array(shardN*6),shardGeo=new T.BufferGeometry(),shardAttr=new T.BufferAttribute(shardPos,3);shardAttr.setUsage(T.DynamicDrawUsage);shardGeo.setAttribute('position',shardAttr);
 const shardMat=new T.LineBasicMaterial({color:0xcde9f4,transparent:true,opacity:.8,depthWrite:false}),shards=new T.LineSegments(shardGeo,shardMat);shards.visible=false;shards.frustumCulled=false;scene.add(shards);let sh=[];
 function impact(c){
  const gr=glassRigs.get(c.g);if(!gr)return;
  const start=c.g.localToWorld(gr.spec.front.clone());sh=Array.from({length:shardN},()=>({p:start.clone(),v:new T.Vector3((Math.random()-.5)*3,Math.random()*1.7+.4,(Math.random()-.5)*3),life:.4+Math.random()*.4}));
 }
 function tick(dt,c,cars,rain){
  time+=dt;
  if(last&&last!==c)wipers(T,last,false,time);last=c;
  if(c)wipers(T,c,rain,time);
  for(const o of cars||[]){if(!o.g.visible||!o.damage?.revision||rev.get(o)===o.damage.revision)continue;rev.set(o,o.damage.revision);
   if((o.damage.health<=68||o.damage.dents?.some(d=>d.amount>.68))&&crack(T,o))impact(o);}
  const damaged=(cars||[]).filter(o=>o.g.visible&&(o.damage?.health??100)<=45);
  spawn+=dt;if(damaged.length&&spawn>.15){spawn=0;const o=damaged[next%damaged.length];const p=particles[next++%n],v=o.g.localToWorld(new T.Vector3(0,(o.m.H||1.2)*.7+.25,o.m.L*.32));Object.assign(p,{x:v.x,y:v.y,z:v.z,life:2.0,velocity:(Math.random()-.5)*.25});}
  let visible=false;
  for(let i=0;i<n;i++){const p=particles[i];p.life=Math.max(0,p.life-dt);p.y+=dt*.65;p.x+=dt*(p.velocity||0);p.z+=dt*.18;positions.set([p.x,p.y,p.z],i*3);colors[i]=p.life>0?Math.min(.32,p.life*.20):0;sizes[i]=.25+(2-p.life)*.36;visible||=p.life>0;}
  smoke.visible=visible;if(visible){pos.needsUpdate=alpha.needsUpdate=size.needsUpdate=true;}
  let sn=0;for(const s of sh){s.life-=dt;if(s.life<=0)continue;s.v.y-=dt*6;s.p.addScaledVector(s.v,dt);shardPos.set([...s.p.toArray(),s.p.x+.065,s.p.y+.035,s.p.z+.045],sn++*6);}shards.visible=sn>0;if(sn){shardGeo.setDrawRange(0,sn*2);shardAttr.needsUpdate=true;shardMat.opacity=.6;}else sh=[];
 }
 return {tick,smoke,shards};
}
root.CityEffects={surface,windshield,fittedSweep,wipers,crack,create};
})(typeof window!=='undefined'?window:globalThis);
