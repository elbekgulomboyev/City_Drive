/* Localised, persistent vehicle damage. The original model's triangles are
 * deformed in vehicle metre-space, with private geometry only for damaged cars.
 * Contact is calculated once at the continuous collision's first impact. */
(function(root){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const damageState=e=>e.damage||(e.damage={health:100,revision:0,dents:[]});
const health=e=>e?.damage?.health??100;
const performanceFactor=e=>.42+.58*health(e)/100;
const registry=new WeakMap(),pairTimes=new WeakMap();
const local=(x,z,p)=>{const dx=x-p.x,dz=z-p.z,c=Math.cos(p.yaw),s=Math.sin(p.yaw);return [dx*c-dz*s,dx*s+dz*c];};
function contact(a,b){
 // Minimum separating axis, directed from A toward B; a contact point
 // on the overlap of the two supporting faces (works for rotated cars).
 let best=Infinity,nx=0,nz=0,pa=0,pb=0;
 for(const poly of [a,b])for(let i=0;i<poly.length;i++){
  const u=poly[i],v=poly[(i+1)%poly.length],dx=v[0]-u[0],dz=v[1]-u[1],len=Math.hypot(dx,dz);if(len<1e-7)continue;
  let x=-dz/len,z=dx/len,amin=Infinity,amax=-Infinity,bmin=Infinity,bmax=-Infinity;
  for(const p of a){const d=p[0]*x+p[1]*z;amin=Math.min(amin,d);amax=Math.max(amax,d);}
  for(const p of b){const d=p[0]*x+p[1]*z;bmin=Math.min(bmin,d);bmax=Math.max(bmax,d);}
  const f=amax-bmin,r=bmax-amin;if(f<=0||r<=0)return null;
  if(Math.min(f,r)<best){best=Math.min(f,r);if(f<=r){nx=x;nz=z;pa=amax;pb=bmin;}else{nx=-x;nz=-z;pa=-amin;pb=-bmax;}}
 }
 if(!Number.isFinite(best))return null;
 // Use supporting vertices near the contact planes, not the midpoint of
 // the cars' centres (which is wrong for side hits on buses).
 let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity;
 const tx=-nz,tz=nx,tol=Math.max(.13,best+.04);
 for(const p of a)if(pa-(p[0]*nx+p[1]*nz)<tol){const d=p[0]*tx+p[1]*tz;a0=Math.min(a0,d);a1=Math.max(a1,d);}
 for(const p of b)if((p[0]*nx+p[1]*nz)-pb<tol){const d=p[0]*tx+p[1]*tz;b0=Math.min(b0,d);b1=Math.max(b1,d);}
 let t=(Math.max(a0,b0)+Math.min(a1,b1))/2;
 if(!Number.isFinite(t))t=0;
 const d=(pa+pb)/2;return {x:nx*d+tx*t,z:nz*d+tz*t,nx,nz};
}
function pointFor(e,p,hit,sign,strength){
 const m=e.m||e.type,[x,z]=local(hit.x,hit.z,p),c=Math.cos(p.yaw),s=Math.sin(p.yaw),
  nx=sign*(hit.nx*c-hit.nz*s),nz=sign*(hit.nx*s+hit.nz*c);
 const state=damageState(e);
 const center={x:clamp(x,-m.W*.56,m.W*.56),z:clamp(z,-m.L*.53,m.L*.53),nx,nz,
  amount:clamp(.07+strength*.93,0,1)};
 // Merge repeat strikes in one region and keep bounded deformation cost.
 const d=state.dents.find(d=>Math.hypot((d.x-center.x)/m.W,(d.z-center.z)/m.L)<.19&&d.nx*nx+d.nz*nz>.5);
 if(d){d.amount=Math.min(1,d.amount+center.amount*.65);}
 else if(state.dents.length<10)state.dents.push(center);
 else {const weakest=state.dents.reduce((a,b)=>a.amount<b.amount?a:b);if(weakest.amount<center.amount)Object.assign(weakest,center);}
 state.health=Math.max(0,state.health-Math.round(2+strength*31));state.revision++;
 return state;
}
function strike(a,b,pa,pb,polyA,polyB,now=Date.now()/1000,policeRam=false){
 if(!a||!b||a===b)return null;
 const hit=contact(polyA,polyB);if(!hit)return null;
 const va=a.speed||0,vb=b.speed||0,ah=a.motionHeading??pa.yaw,bh=b.motionHeading??pb.yaw;
 const rx=Math.sin(ah)*va-Math.sin(bh)*vb,rz=Math.cos(ah)*va-Math.cos(bh)*vb,
  closing=rx*hit.nx+rz*hit.nz;
 if(closing<(policeRam ? .55 : 1.45))return null; // resting contact or slow parking scrape
 const last=pairTimes.get(a)?.get(b);if(last!==undefined&&now-last<.32)return null;
 if(!pairTimes.has(a))pairTimes.set(a,new WeakMap());if(!pairTimes.has(b))pairTimes.set(b,new WeakMap());
 pairTimes.get(a).set(b,now);pairTimes.get(b).set(a,now);
 const strength=clamp((closing-1.45)/23,policeRam ? .19 : 0,1);
 pointFor(a,pa,hit,1,strength);pointFor(b,pb,hit,-1,strength);
 return {closing,strength,hit};
}
function excluded(o,g){
 const spins=g.userData.wh?.sp||[];
 for(let p=o;p&&p!==g;p=p.parent)if(p.userData.driver||p.userData.clearCabin||p.userData.damageDetail||p.userData.animVisual||spins.includes(p))return true;
 return /(?:wheel|tyre|tire|rim|brake)[_-]?\d*$/i.test(o.name||'');
}
function deformPoint(v,m,dents){
 const H=m.H||1.55,rx=Math.max(.55,m.W*.65),rz=Math.max(.64,Math.min(1.7,m.L*.24));
 let x=0,z=0;
 // Keep the lowest underbody vertices and tyre contact plane stable.
 const yWeight=clamp((v.y-.16)/.22,0,1)*(1-.28*clamp((v.y-H*.68)/(H*.32),0,1));
 for(const d of dents){
  const dx=(v.x-d.x)/rx,dz=(v.z-d.z)/rz,r2=dx*dx+dz*dz;
  if(r2>=1)continue;
  const wave=.75+.25*Math.cos((v.x*9+v.z*6+v.y*4));
  const fall=(1-r2)*(1-r2)*yWeight*d.amount*wave;
  const depth=Math.min(.39,.23+.17*Math.abs(d.nz));
  x-=d.nx*depth*fall;z-=d.nz*depth*fall;
  // A tiny asymmetric crease instead of a uniform miniature body.
  x+=d.nz*Math.sin(v.z*8+v.y*5)*.025*fall;z-=d.nx*Math.sin(v.x*8+v.y*5)*.025*fall;
 }
 if(Math.abs(x)+Math.abs(z)<.00002)return false;
 v.x+=clamp(x,-.37,.37);v.z+=clamp(z,-.4,.4);return true;
}
function clearMarks(g){
 const old=g.userData.damageMarks;if(!old)return;
 g.remove(old);old.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});delete g.userData.damageMarks;
}
function scuffs(T,c,meshes){
 const g=c.g,m=c.m,dents=c.damage.dents;
 // Surface-conforming short scratch strokes, projected onto the real
 // deformed mesh, rather than floating polygons/decals.
 if(!T.Raycaster||!T.LineSegments)return;
 clearMarks(g);g.updateMatrixWorld(true);
 const rays=new T.Raycaster(),inv=new T.Matrix4().copy(g.matrixWorld).invert(),dark=[],light=[];
 const V=(x,y,z)=>new T.Vector3(x,y,z);
 for(const d of dents){
  if(d.amount<.18)continue;
  const H=m.H||1.55,tX=-d.nz,tZ=d.nx,n=2+Math.floor(d.amount*3);
  const sample=(t,y)=>{
   const start=V(d.x+tX*t+d.nx*2,y,d.z+tZ*t+d.nz*2).applyMatrix4(g.matrixWorld);
   const dir=V(-d.nx,0,-d.nz).transformDirection(g.matrixWorld);rays.set(start,dir);rays.far=3;
   const hit=rays.intersectObjects(meshes,false)[0];if(!hit)return null;
   const pt=hit.point.clone().applyMatrix4(inv);
   if(Math.hypot(pt.x-d.x,pt.z-d.z)>Math.max(.55,m.W*.49))return null;
   pt.x+=d.nx*.009;pt.z+=d.nz*.009;return pt;
  };
  for(let j=0;j<n;j++){
   const span=(.14+d.amount*.38)*(1-j*.12),y=H*(.25+j*.064),bias=(j%2?1:-1)*.025;let prev=null;
   for(let k=0;k<=7;k++){
    const t=(k/7-.5)*span+bias,pt=sample(t,y+Math.sin(k*1.7+j)*.009+k*.003);
    if(pt&&prev&&pt.distanceTo(prev)<.15){dark.push(...prev.toArray(),...pt.toArray());if(j%2===0){const a=prev.clone(),b=pt.clone();a.y+=.009;b.y+=.009;light.push(...a.toArray(),...b.toArray());}}
    prev=pt;
   }
  }
 }
 if(!dark.length)return;
 const marks=new T.Group();marks.userData.damageDetail=true;marks.name='Body surface scuffs';
 for(const [arr,color,opacity] of [[dark,0x23272a,.85],[light,0xb8b6ae,.7]]){
  if(!arr.length)continue;const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(arr,3));
  marks.add(new T.LineSegments(geo,new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false})));
 }
 g.add(marks);g.userData.damageMarks=marks;
}
function refreshVisual(T,c,{marks=true}={}){
 if(!c.damage?.revision||!c.g)return;
 const g=c.g,rev=c.damage.revision;if(g.userData.damageRevision===rev)return;
 g.updateMatrixWorld(true);
 const inverse=new T.Matrix4().copy(g.matrixWorld).invert(),v=new T.Vector3(),meshes=[];
 g.traverse(o=>{
  if(!o.isMesh||excluded(o,g)||!o.geometry?.attributes?.position)return;
  meshes.push(o);
  let info=registry.get(o);if(!info){info={original:o.geometry,owned:null};registry.set(o,info);}
  const src=info.original.attributes.position,rel=new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld),back=rel.clone().invert();
  let changed=false,out=null;
  for(let i=0;i<src.count;i++){
   v.set(src.getX(i),src.getY(i),src.getZ(i)).applyMatrix4(rel);
   if(!deformPoint(v,c.m,c.damage.dents))continue;
   if(!out){out=new Float32Array(src.count*3);for(let k=0;k<src.count;k++){out[k*3]=src.getX(k);out[k*3+1]=src.getY(k);out[k*3+2]=src.getZ(k);}}
   v.applyMatrix4(back);out[i*3]=v.x;out[i*3+1]=v.y;out[i*3+2]=v.z;changed=true;
  }
  if(changed){
   if(!info.owned)info.owned=info.original.clone();
   info.owned.setAttribute('position',new T.BufferAttribute(out,3));info.owned.computeVertexNormals();info.owned.computeBoundingBox();info.owned.computeBoundingSphere();o.geometry=info.owned;
  }else if(info.owned){o.geometry=info.original;info.owned.dispose();info.owned=null;}
 });
 g.userData.damageRevision=rev;root.CityPhysics?.invalidateCar?.(c);
 if(marks)scuffs(T,c,meshes);
}
function disposeVisual(c){
 if(!c?.g)return;clearMarks(c.g);
 c.g.traverse(o=>{const info=registry.get(o);if(info?.owned){info.owned.dispose();o.geometry=info.original;}registry.delete(o);});
}
function repair(c){
 if(!c?.g||health(c)>=100)return false;
 const d=damageState(c);disposeVisual(c);
 d.health=100;d.dents=[];d.revision++;
 c.g.userData.damageRevision=d.revision;
 root.CityPhysics?.invalidateCar?.(c);
 return true;
}
root.CityDamage={health,performanceFactor,contact,strike,refreshVisual,disposeVisual,repair};
})(typeof window!=='undefined'?window:globalThis);
