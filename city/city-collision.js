/* City Drive — collision and navigation. Coordinates: metres, X east, Z south, Y up.
   No Three.js dependency: the same logic is tested independently in Node. */
(function(root){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const rect=(x,z,w,d)=>[x-w/2,z-d/2,x+w/2,z+d/2];
  // Convex ground footprints with exact separating axes, used for cars, poles and rails.
  const aabb=poly=>{let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;for(const [x,z] of poly){x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z)}return {x0,z0,x1,z1}};
  const boundsOverlap=(a,b)=>a.x0<b.x1-1e-7&&a.x1>b.x0+1e-7&&a.z0<b.z1-1e-7&&a.z1>b.z0+1e-7;
  const rectangle=(w,l)=>[[-w/2,-l/2],[w/2,-l/2],[w/2,l/2],[-w/2,l/2]];
  function transform(poly,x,z,yaw=0){const c=Math.cos(yaw),s=Math.sin(yaw);return poly.map(([u,v])=>[x+u*c+v*s,z-u*s+v*c]);}
  function hull(points){
    const p=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
    const l=[],u=[];for(const x of p){while(l.length>1&&cross(l[l.length-2],l[l.length-1],x)<=1e-9)l.pop();l.push(x);}
    for(let i=p.length-1;i>=0;i--){const x=p[i];while(u.length>1&&cross(u[u.length-2],u[u.length-1],x)<=1e-9)u.pop();u.push(x);}
    l.pop();u.pop();return l.concat(u);
  }
  function overlapping(a,b){
    if(!boundsOverlap(aabb(a),aabb(b)))return false;
    for(const p of [a,b])for(let i=0;i<p.length;i++){const v=p[i],u=p[(i+1)%p.length],dx=u[1]-v[1],dz=v[0]-u[0],len=Math.hypot(dx,dz);if(len<1e-7)continue;const nx=dx/len,nz=dz/len;
      let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity;
      for(const [x,z] of a){const d=x*nx+z*nz;a0=Math.min(a0,d);a1=Math.max(a1,d);}
      for(const [x,z] of b){const d=x*nx+z*nz;b0=Math.min(b0,d);b1=Math.max(b1,d);}
      if(a1<=b0+1e-7||b1<=a0+1e-7)return false;
    }return true;
  }
  function pointInside(x,z,poly){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
  function intersectsSimple(a,b){
    if(!boundsOverlap(aabb(a),aabb(b)))return false;
    if(a.some(p=>pointInside(p[0],p[1],b))||b.some(p=>pointInside(p[0],p[1],a)))return true;
    const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++){const p=a[i],q=a[(i+1)%a.length],u=b[j],v=b[(j+1)%b.length];if(cross(p,q,u)*cross(p,q,v)<0&&cross(u,v,p)*cross(u,v,q)<0)return true;}
    return false;
  }
  function circleContact(p,r,poly){
    const b=aabb(poly);if(p.x+r<=b.x0||p.x-r>=b.x1||p.z+r<=b.z0||p.z-r>=b.z1)return null;
    let best=Infinity,qx=0,qz=0,ex=1,ez=0;
    for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((p.x-a[0])*dx+(p.z-a[1])*dz)/(dx*dx+dz*dz||1),0,1),x=a[0]+dx*t,z=a[1]+dz*t,d=Math.hypot(p.x-x,p.z-z);if(d<best){best=d;qx=x;qz=z;ex=dx;ez=dz;}}
    const inside=pointInside(p.x,p.z,poly);if(!inside&&best>=r-1e-7)return null;
    let nx,nz;if(best>1e-8){nx=(p.x-qx)/best*(inside?-1:1);nz=(p.z-qz)/best*(inside?-1:1);}else {const d=Math.hypot(ex,ez)||1;nx=ez/d;nz=-ex/d;}
    return {x:qx+nx*(r+.003),z:qz+nz*(r+.003)};
  }
  // Distance from a character's root to the actual solid surface.
  // Convex contact with the minimum translation, including containment.
  // Unlike a radius, angled body footprints can touch at their true surface.
  function polygonContact(p,a,b){
    if(!boundsOverlap(aabb(a),aabb(b)))return null;
    let best=Infinity,ox=0,oz=0;
    for(const poly of [a,b])for(let i=0;i<poly.length;i++){
      const [x,z]=poly[i],[u,v]=poly[(i+1)%poly.length],dx=v-z,dz=x-u,len=Math.hypot(dx,dz);
      if(len<1e-7)continue;
      const nx=dx/len,nz=dz/len;
      let amin=Infinity,amax=-Infinity,bmin=Infinity,bmax=-Infinity;
      for(const q of a){const d=q[0]*nx+q[1]*nz;amin=Math.min(amin,d);amax=Math.max(amax,d);}
      for(const q of b){const d=q[0]*nx+q[1]*nz;bmin=Math.min(bmin,d);bmax=Math.max(bmax,d);}
      const neg=amax-bmin,pos=bmax-amin;
      if(neg<=1e-7||pos<=1e-7)return null;
      const amount=Math.min(neg,pos),sign=pos<neg?1:-1;
      if(amount<best){best=amount;ox=nx*sign;oz=nz*sign;}
    }
    return {x:p.x+ox*(best+.002),z:p.z+oz*(best+.002)};
  }
  // Convex envelope measured directly from the supplied character's skinned
  // Idle_Neutral animation at 48 evenly spaced poses, plus a 2mm tolerance.
  const WALK_BODY_HULL=[[0.24612,0.04811],[0.21784,0.15367],[0.15821,0.25696],[0.15783,0.25733],[0.15106,0.26124],[0.13421,0.26575],[-0.13421,0.26575],[-0.15106,0.26124],[-0.15783,0.25733],[-0.16923,0.24593],[-0.21128,0.17311],[-0.24603,0.04341],[-0.24603,0.02446],[-0.24574,0.0234],[-0.23667,0.00769],[-0.18314,-0.04584],[-0.00327,-0.14969],[-0.00277,-0.14983],[-0.00224,-0.14983],[-0.00173,-0.14969],[0.1903,-0.03882],[0.23688,0.00776],[0.24584,0.02327],[0.24612,0.02434]];
  function walkerContact(p,yaw,radius,poly){
    if(radius>.4)return circleContact(p,radius,poly);
    return polygonContact(p,transform(WALK_BODY_HULL,p.x,p.z,yaw),poly);
  }
  function distanceToPolygon(p,poly){
    if(pointInside(p.x,p.z,poly))return 0;
    let best=Infinity;
    for(let i=0;i<poly.length;i++){
      const [x,z]=poly[i],[u,v]=poly[(i+1)%poly.length],dx=u-x,dz=v-z;
      const t=clamp(((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz||1),0,1);
      best=Math.min(best,Math.hypot(p.x-x-dx*t,p.z-z-dz*t));
    }
    return best;
  }
  // The standing avatar fits a 0.32m disc. Animated limbs have a wider
  // envelope; shorten the stride near a vehicle instead of padding its hull.
  function walkStrideWeight(clearance,radius=.32){return clamp((clearance-radius)/.4,0,1);}
  // Take extremal vertices in 32 directions from the original meshes. This captures
  // rounded bumpers and mirrors; the driver never contributes to the footprint.
  function footprint(parts,THREE){
    const n=32,dirs=Array.from({length:n},(_,i)=>[Math.cos(i*2*Math.PI/n),Math.sin(i*2*Math.PI/n)]),ext=Array.from({length:n},()=>({d:-Infinity,p:null})),v=new THREE.Vector3();
    for(const {geometry,matrix,maxY=Infinity} of parts){const p=geometry?.attributes?.position;if(!p)continue;
      for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);if(matrix)v.applyMatrix4(matrix);if(v.y>maxY)continue;
        for(let j=0;j<n;j++){const d=v.x*dirs[j][0]+v.z*dirs[j][1];if(d>ext[j].d){ext[j].d=d;ext[j].p=[v.x,v.z];}}
      }
    }
    return hull(ext.filter(x=>x.p).map(x=>x.p));
  }
  const cache=new WeakMap();
  function carShape(c,THREE){
    const g=c.g,visual=g.children.find(o=>!o.userData.driver&&!o.userData.clearCabin);
    const saved=cache.get(g);if(saved&&saved.visual===visual)return saved.poly;
    let poly=null;
    if(visual&&THREE){g.updateMatrixWorld(true);const inverse=new THREE.Matrix4().copy(g.matrixWorld).invert(),parts=[];
      g.traverse(o=>{if(!o.isMesh)return;for(let p=o;p&&p!==g;p=p.parent)if(p.userData.driver||p.userData.animVisual)return;
        parts.push({geometry:o.geometry,matrix:new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld)});
      });if(parts.length)poly=footprint(parts,THREE);}
    if(!poly||poly.length<3)poly=rectangle(c.m.W,c.m.L);
    cache.set(g,{visual,poly});return poly;
  }
  // Cached underside sampled from the original mesh triangles, not a flat
  // rectangular collider. Low tyres and the actual chassis have different heights.
  // This is built once per model; no mesh raycasts or vertex traversal per frame.
  const groundCache=new WeakMap();
  function groundProfile(parts,THREE,W,L,step=.16){
    const vertices=new Map(),surface=new Map(),cells=new Map(),v=new THREE.Vector3();
    let minY=Infinity;
    const put=(map,i,j,x,y,z)=>{
      const key=i+','+j,old=map.get(key);
      if(!old||y<old[1])map.set(key,[x,y,z]);
      minY=Math.min(minY,y);
    };
    for(const {geometry,matrix} of parts){
      const p=geometry?.attributes?.position;if(!p)continue;
      const a=new Float32Array(p.count*3);
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i);if(matrix)v.applyMatrix4(matrix);
        a.set([v.x,v.y,v.z],i*3);
        const ix=Math.floor(v.x/step),iz=Math.floor(v.z/step),key=ix+','+iz;
        put(vertices,ix,iz,v.x,v.y,v.z);
        if(step<=.2){
          let b=cells.get(key);if(!b){b=[v.x,v.x,v.y,v.z,v.z];cells.set(key,b);}
          else {b[0]=Math.min(b[0],v.x);b[1]=Math.max(b[1],v.x);b[2]=Math.min(b[2],v.y);b[3]=Math.min(b[3],v.z);b[4]=Math.max(b[4],v.z);}
        }
      }
      const idx=geometry.index,n=idx?idx.count:p.count;
      // Rasterize the lower envelope at a regular sub-metre spacing, including
      // large/low-poly panels whose vertices alone would miss a ridge.
      for(let k=0;k+2<n;k+=3){
        const i=(idx?idx.getX(k):k)*3,j=(idx?idx.getX(k+1):k+1)*3,l=(idx?idx.getX(k+2):k+2)*3,
          x=a[i],y=a[i+1],z=a[i+2],dx=a[j]-x,dz=a[j+2]-z,ex=a[l]-x,ez=a[l+2]-z,den=dx*ez-dz*ex;
        if(Math.abs(den)<1e-10)continue;
        for(let m=Math.ceil(Math.min(x,a[j],a[l])/step);m<=Math.floor(Math.max(x,a[j],a[l])/step);m++){
          const px=m*step-x;
          for(let n=Math.ceil(Math.min(z,a[j+2],a[l+2])/step);n<=Math.floor(Math.max(z,a[j+2],a[l+2])/step);n++){
            const pz=n*step-z,u=(px*ez-pz*ex)/den,t=(dx*pz-dz*px)/den;
            if(u>=-1e-6&&t>=-1e-6&&u+t<=1+1e-6)put(surface,m,n,m*step,y+u*(a[j+1]-y)+t*(a[l+1]-y),n*step);
          }
        }
      }
    }
    const samples=[...vertices.values(),...surface.values()];
    if(!samples.length){minY=0;for(let i=-2;i<=2;i++)for(let j=-3;j<=3;j++)samples.push([i*W/4,0,j*L/6]);}
    // Four actual low tyre regions, with a generic wheelbase only as fallback.
    const wheels=[];
    for(const sz of [-1,1])for(const sx of [-1,1]){
      const quadrant=samples.filter(a=>sx*a[0]>W*.16&&sz*a[2]>L*.13);
      const low=quadrant.reduce((m,a)=>Math.min(m,a[1]),Infinity);
      const tyre=quadrant.filter(a=>a[1]<low+.09);
      const x=tyre.length?tyre.reduce((s,a)=>s+a[0],0)/tyre.length:sx*W*.39;
      const z=tyre.length?tyre.reduce((s,a)=>s+a[2],0)/tyre.length:sz*L*.32;
      wheels.push([x,z]);
    }
    const left=(wheels[0][0]+wheels[2][0])/2,right=(wheels[1][0]+wheels[3][0])/2,
      rear=(wheels[0][1]+wheels[1][1])/2,front=(wheels[2][1]+wheels[3][1])/2;
    // A kerb or abrupt bank edge can fall between the regular samples. The
    // lowest vertex's small cell envelope protects the other vertices too.
    // The extra corner probes are for player vehicles only; traffic stays on road.
    const edges=[];
    for(const [x0,x1,y,z0,z1] of cells.values())if(x1-x0>.008||z1-z0>.008){
      for(const x of [x0,x1])for(const z of [z0,z1])edges.push([x,y,z]);
    }
    return {samples,edges,minY,wheels,track:Math.max(W*.45,right-left),wheelbase:Math.max(L*.4,front-rear)};
  }
  function carGroundProfile(c,THREE){
    const g=c.g,visual=g.children.find(o=>!o.userData.driver&&!o.userData.clearCabin),saved=groundCache.get(g);
    if(saved?.visual===visual&&saved?.profile)return saved.profile;
    const parts=[];
    if(visual&&THREE){
      g.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(g.matrixWorld).invert();
      g.traverse(o=>{
        if(!o.isMesh)return;
        for(let p=o;p&&p!==g;p=p.parent)if(p.userData.driver||p.userData.clearCabin||p.userData.animVisual)return;
        parts.push({geometry:o.geometry,matrix:new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld)});
      });
    }
    const profile=groundProfile(parts,THREE,c.m.W,c.m.L);
    groundCache.set(g,{visual,profile});return profile;
  }
  function groundPose(profile,x,z,yaw,heightAt){
    const c=Math.cos(yaw),s=Math.sin(yaw),w=profile.wheels;
    const h=w.map(([u,v])=>heightAt(x+u*c+v*s,z-u*s+v*c));
    const slopeZ=((h[2]+h[3])-(h[0]+h[1]))/(2*profile.wheelbase),
      slopeX=((h[1]+h[3])-(h[0]+h[2]))/(2*profile.track);
    const pitch=clamp(-Math.atan(slopeZ),-Math.PI/3,Math.PI/3),
      roll=clamp(Math.atan(slopeX*Math.cos(pitch)),-Math.PI/3,Math.PI/3);
    return {y:groundLift(profile,x,z,yaw,pitch,roll,heightAt),pitch,roll};
  }
  function groundLift(profile,x,z,yaw,pitch,roll,heightAt){
    const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
    let lift=-Infinity;
    // Rotate the sampled underside exactly as the Three.js YXZ group rotates.
    // Raise only as much as needed for the highest contact point (crest/curb
    // or a single tyre), rather than averaging and burying half the car.
    for(const points of [profile.samples,profile.edges||[]])for(const [u,v,w] of points){
      const a=u*cr-v*sr,b=u*sr+v*cr,ry=b*cp-w*sp,rz=b*sp+w*cp;
      lift=Math.max(lift,heightAt(x+a*c+rz*s,z-a*s+rz*c)-ry);
    }
    return lift+.018;
  }
  function fitCarGround(c,THREE,heightAt){
    const g=c.g,p=g.position,pose=groundPose(carGroundProfile(c,THREE),p.x,p.z,c.h,heightAt);
    p.y=pose.y;g.rotation.set(pose.pitch,c.h,pose.roll,'YXZ');return pose;
  }
  function carPolygon(c,THREE,x=c.g.position.x,z=c.g.position.z,yaw=c.h){return transform(carShape(c,THREE),x,z,yaw);}
  const radii=new WeakMap();
  function shapeRadius(poly){
    let r=radii.get(poly);if(r===undefined){r=Math.max(...poly.map(([x,z])=>Math.hypot(x,z)));radii.set(poly,r);}return r;
  }
  // Resolve moving or newly loaded solids even when the player is stationary.
  // The collision disc matches the standing body; animation is bounded separately.
  function separateWalker(start,staticRadius,vehicleRadius,resolveStatic,nearby,lastClear,contact=(p,r,poly)=>circleContact(p,r,poly)){
    const free=p=>{
      const probe={x:p.x,z:p.z};
      return !resolveStatic(probe,staticRadius)&&!nearby(p,vehicleRadius).some(poly=>contact(p,vehicleRadius,poly));
    };
    if(free(start))return start;
    const q={...start};
    for(let pass=0;pass<10;pass++){
      resolveStatic(q,staticRadius);
      for(const poly of nearby(q,vehicleRadius)){
        const hit=contact(q,vehicleRadius,poly);if(hit){q.x=hit.x;q.z=hit.z;}
      }
      if(free(q))return q;
    }
    if(lastClear&&Math.hypot(start.x-lastClear.x,start.z-lastClear.z)<12&&free(lastClear))return {...lastClear};
    // Two parked cars or a wall may trap the nearest separating direction.
    // Try the closest solid-free point on expanding rings.
    for(let d=.25;d<=8;d+=.25)for(let i=0;i<24;i++){
      const a=i*Math.PI/12,p={x:start.x+Math.cos(a)*d,z:start.z+Math.sin(a)*d};
      if(free(p))return p;
    }
    return null;
  }
  function sweep(start,end,blocked,radius=3){
    const angle=Math.atan2(Math.sin((end.yaw||0)-(start.yaw||0)),Math.cos((end.yaw||0)-(start.yaw||0))),steps=Math.max(1,Math.ceil((Math.hypot(end.x-start.x,end.z-start.z)+Math.abs(angle)*radius)/.16));
    const at=t=>({x:start.x+(end.x-start.x)*t,z:start.z+(end.z-start.z)*t,yaw:(start.yaw||0)+angle*t});
    let last=0;
    for(let i=1;i<=steps;i++){const t=i/steps,pose=at(t);if(!blocked(pose)){last=t;continue;}
      // Precise contact, not a metre-long safety buffer. Check substeps to
      // prevent thin poles being skipped at highway speed.
      let lo=last,hi=t;for(let j=0;j<10;j++){const m=(lo+hi)/2;if(blocked(at(m)))hi=m;else lo=m;}
      return {...at(lo),hit:true,impact:at(hi)};
    }return {...at(1),hit:false};
  }
  function walk(p,dx,dz,blocked){
    const s={x:p.x,z:p.z,yaw:0},target={x:p.x+dx,z:p.z+dz,yaw:0},q=sweep(s,target,blocked,0);p.x=q.x;p.z=q.z;
    if(q.hit){const remX=target.x-p.x,remZ=target.z-p.z;for(const [x,z] of Math.abs(remX)>Math.abs(remZ)?[[remX,0],[0,remZ]]:[[0,remZ],[remX,0]]){
      const a=sweep({x:p.x,z:p.z,yaw:0},{x:p.x+x,z:p.z+z,yaw:0},blocked,0);p.x=a.x;p.z=a.z;
    }}return q.hit;
  }
  const invalidateCar=c=>{cache.delete(c.g);groundCache.delete(c.g);};
  // Exact constant-acceleration jump; no frame-rate-dependent Euler height.
  function stepJump(y,v,ground,dt,pressed){
    const launch=pressed&&y<=ground+.015&&v<=0;
    if(launch){y=ground;v=6.4;}
    if(!launch&&y<=ground+.0001&&v<=0)return {y:ground,v:0,air:false};
    dt=Math.max(0,Math.min(.12,dt));const gravity=20;
    const next=y+v*dt-.5*gravity*dt*dt;
    return next<=ground&&v-gravity*dt<=0?{y:ground,v:0,air:false}:{y:Math.max(ground,next),v:v-gravity*dt,air:true};
  }
  const physics={stepJump,invalidateCar,aabb,rectangle,transform,hull,overlapping,circleContact,polygonContact,walkerContact,WALK_BODY_HULL,distanceToPolygon,walkStrideWeight,footprint,carShape,carPolygon,groundProfile,carGroundProfile,groundPose,groundLift,fitCarGround,shapeRadius,separateWalker,sweep,walk,pointInside,intersectsSimple};
  function validate(raw){
    if(typeof raw.name!=='string'||!raw.name.trim()||raw.name.length>80)throw Error('Xarita nomi 1–80 belgi bo‘lishi kerak');
    if(raw.version!==1||!Array.isArray(raw.bounds)||raw.bounds.length!==4||raw.bounds.some(v=>!Number.isFinite(v)))throw Error('city-map.json: bounds/version');
    if(raw.bounds.some(v=>Math.abs(v)>10000))throw Error('Xarita chegarasi 10 km dan oshmasin');
    if(raw.bounds[0]>=raw.bounds[2]||raw.bounds[1]>=raw.bounds[3])throw Error('city-map.json: bounds tartibi');
    if(!Array.isArray(raw.nodes)||!Array.isArray(raw.roads)||!raw.roads.length||!Array.isArray(raw.buildings)||!Array.isArray(raw.parks)||!raw.lighting||raw.buildings.length>3000||raw.roads.length>1000||raw.parks.length>200)throw Error('nodes, roads, buildings, parks, lighting kerak');
    for(const p of [...raw.parks,...(raw.plazas||[])])if(![p.x,p.z,p.width,p.depth].every(Number.isFinite)||p.width<1||p.depth<1)throw Error('Noto‘g‘ri park/maydon');
    if(raw.lighting.lampSpacing!==undefined&&(!Number.isFinite(raw.lighting.lampSpacing)||raw.lighting.lampSpacing<12||raw.lighting.lampSpacing>200))throw Error('lampSpacing 12–200 metr bo‘lishi kerak');
    const nodes=new Map();
    for(const n of raw.nodes){if(nodes.has(n.id)||!Number.isFinite(n.x)||!Number.isFinite(n.z)||Math.abs(n.x)>10000||Math.abs(n.z)>10000)throw Error('Noto‘g‘ri chorraha: '+n.id);nodes.set(n.id,n);}
    const roads=raw.roads.map(r=>{
      const a=nodes.get(r.from),b=nodes.get(r.to);
      if(!a||!b||!(r.width>4&&r.width<=60)||![2,4].includes(r.lanes))throw Error('Noto‘g‘ri yo‘l: '+r.id);
      const len=Math.hypot(b.x-a.x,b.z-a.z);
      if(len<1||len>5000||r.bridge&&(r.bridge.ramp<=r.width/2||r.bridge.ramp*2>=len||r.bridge.height<=0))throw Error('Noto‘g‘ri yo‘l uzunligi/ko‘prik: '+r.id);
      return {...r,a,b,len,dx:(b.x-a.x)/len,dz:(b.z-a.z)/len};
    });
    for(const b of raw.buildings)if(![b.x,b.z,b.width,b.depth,b.height].every(Number.isFinite)||b.width<1||b.depth<1||b.height<2)throw Error('Noto‘g‘ri bino: '+b.id);
    if(!raw.river?.points||raw.river.points.length<2||raw.river.width<=0||raw.river.points.some((p,i,a)=>p.length!==2||!p.every(Number.isFinite)||i&&p[1]<=a[i-1][1]))throw Error('Daryo nuqtalari z bo‘yicha o‘sishi kerak');
    const junctionHalf=new Map();for(const r of roads)for(const id of [r.from,r.to])junctionHalf.set(id,Math.max(junctionHalf.get(id)||0,r.width/2));
    for(const r of roads)if(r.bridge){r.bridge={...r.bridge,start:junctionHalf.get(r.from),end:r.len-junctionHalf.get(r.to)};}
    const depth=raw.river.depth??3.2,bank=raw.river.bankWidth??3.4;
    if(!Number.isFinite(depth)||depth<.5||depth>12||!Number.isFinite(bank)||bank<1||bank>15)throw Error('Daryo chuqurligi/sohili');
    return {raw,nodes,roads,bridges:roads.filter(r=>r.bridge),riverDepth:depth,bankWidth:bank};
  }
  class CityCollision{
    constructor(layout,cell=32){
      this.layout=layout;this.cell=cell;this.grid=new Map();this.boxes=[];
      const home=root.CityHome?.layout(layout.raw);for(const b of layout.raw.buildings)if(b!==home?.b)this.addBox(b.x,b.z,b.width,b.depth,b.id);if(home)root.CityHome.colliders(layout.raw,this);
      // Rail dimensions and endpoints are shared with the rendered deck.
      for(const r of layout.bridges){const mid=(r.bridge.start+r.bridge.end)/2,yaw=Math.atan2(r.dx,r.dz);
        for(const side of [-1,1]){const off=side*(r.width/2+2.05);this.addPolygon(transform(rectangle(.14,r.bridge.end-r.bridge.start),r.a.x+r.dx*mid-r.dz*off,r.a.z+r.dz*mid+r.dx*off,yaw),'bridge-rail');}
      }
    }
    addBox(x,z,w,d,id='object'){
      return this.addPolygon(transform(rectangle(w,d),x,z),id);
    }
    addPolygon(poly,id='object'){
      const {x0,z0,x1,z1}=aabb(poly),b={x0,z0,x1,z1,id,poly};this.boxes.push(b);
      for(let i=Math.floor(x0/this.cell);i<=Math.floor(x1/this.cell);i++)for(let j=Math.floor(z0/this.cell);j<=Math.floor(z1/this.cell);j++){
        const k=i+','+j;if(!this.grid.has(k))this.grid.set(k,[]);this.grid.get(k).push(b);
      }return b;
    }
    removeById(id){
      const doomed=new Set(this.boxes.filter(b=>b.id===id));
      this.boxes=this.boxes.filter(b=>!doomed.has(b));
      for(const [k,boxes] of this.grid){const keep=boxes.filter(b=>!doomed.has(b));if(keep.length)this.grid.set(k,keep);else this.grid.delete(k);}
    }
    riverCenter(z){
      const p=this.layout.raw.river.points;
      if(z<=p[0][1])return p[0][0];
      for(let i=1;i<p.length;i++)if(z<=p[i][1]){
        const a=p[i-1],b=p[i],t=(z-a[1])/(b[1]-a[1]);return a[0]+(b[0]-a[0])*t;
      }
      return p[p.length-1][0];
    }
    riverEdges(z){const c=this.riverCenter(z),w=this.layout.raw.river.width/2;return [c-w,c+w];}
    bridgeAt(x,z,extra=0){
      for(const r of this.layout.bridges){
        const px=x-r.a.x,pz=z-r.a.z,t=px*r.dx+pz*r.dz,side=-px*r.dz+pz*r.dx;
        if(t>=-extra&&t<=r.len+extra&&Math.abs(side)<=r.width/2+2.2+extra)return {r,t,side};
      }return null;
    }
    heightAt(x,z){
      const b=this.bridgeAt(x,z);
      if(!b){const [l,r]=this.riverEdges(z),inset=x<l?l-x:x>r?x-r:0;return .025-this.layout.riverDepth*(1-clamp(inset/this.layout.bankWidth,0,1));}
      const {r,t}=b;const approach=r.width/2;return .025+r.bridge.height*clamp((Math.min(t,r.len-t)-approach)/(r.bridge.ramp-approach),0,1);
    }
    neighbors(x,z,r){
      const out=new Set();
      for(let i=Math.floor((x-r)/this.cell);i<=Math.floor((x+r)/this.cell);i++)for(let j=Math.floor((z-r)/this.cell);j<=Math.floor((z+r)/this.cell);j++)for(const b of this.grid.get(i+','+j)||[])out.add(b);
      return out;
    }
    waterBlocked(x,z,r=0){
      const [left,right]=this.riverEdges(z);return x>left-r&&x<right+r&&!this.bridgeAt(x,z,-r);
    }
    blockedPolygon(poly){
      const b=aabb(poly),limits=this.layout.raw.bounds;if(b.x0<limits[0]||b.z0<limits[1]||b.x1>limits[2]||b.z1>limits[3])return true;
      const near=this.neighbors((b.x0+b.x1)/2,(b.z0+b.z1)/2,Math.max(b.x1-b.x0,b.z1-b.z0)/2+.01);
      for(const o of near)if(boundsOverlap(b,o)&&overlapping(poly,o.poly))return true;
      for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],count=Math.max(1,Math.ceil(Math.hypot(p[0]-q[0],p[1]-q[1])/1.2));for(let j=0;j<count;j++)if(this.waterBlocked(p[0]+(q[0]-p[0])*j/count,p[1]+(q[1]-p[1])*j/count))return true;}
      return false;
    }
    resolve(p,r=.45){
      let hit=false;
      for(let pass=0;pass<2;pass++)for(const b of this.neighbors(p.x,p.z,r)){const contact=circleContact(p,r,b.poly);if(contact){p.x=contact.x;p.z=contact.z;hit=true;}}
      if(this.waterBlocked(p.x,p.z,r)){
        const [left,right]=this.riverEdges(p.z),near=this.bridgeAt(p.x,p.z,r+.8);
        if(near&&near.t>=near.r.bridge.start&&near.t<=near.r.bridge.end){const side=Math.sign(near.side)*(near.r.width/2+1.97-r),delta=side-near.side;p.x-=near.r.dz*delta;p.z+=near.r.dx*delta;}
        else p.x=p.x<(left+right)/2?left-r-.004:right+r+.004;
        hit=true;
      }
      const b=this.layout.raw.bounds,nx=clamp(p.x,b[0]+r,b[2]-r),nz=clamp(p.z,b[1]+r,b[3]-r);
      if(nx!==p.x||nz!==p.z){p.x=nx;p.z=nz;hit=true;}return hit;
    }
    blocked(x,z,r=.45){return this.resolve({x,z},r);}
  }
  root.CityPhysics=physics;
  root.CityCollision={validate,CityCollision,rect,clamp};
})(typeof window!=='undefined'?window:globalThis);
