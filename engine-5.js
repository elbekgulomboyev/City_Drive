'use strict';
// Helsinki 6 — official 2017 photogrammetric mesh and OSM navigation; Guliston retained.
(() => {
 if(window.webglUnavailable)return;
 const oldStart=$('go').onclick, oldMini=minimap, oldCollide=collide;
 const ASSET='assets/models/', loader=new THREE.GLTFLoader();
 const carFiles={
 'Chevrolet Gentra':'navy-blue-sedan-car','Chevrolet Nexia 3':'red-sedan-car','Chevrolet Damas':'compact-boxy-minivan',
 'Chevrolet Spark':'cream-hatchback-car','Chevrolet Matiz':'lime-green-hatchback-car','Chevrolet Lacetti':'silver-sedan-car',
 'Chevrolet Malibu 2':'black-luxury-car','Chevrolet Tracker':'silver-crossover-suv','Chevrolet Onix':'orange-sedan-car','Chevrolet Captiva':'black-suv'
 };
 const extraNames=['soviet-panel-apartment-block','stucco-apartment-building','brick-bungalow-house','small-retail-shop-building','bus-stop-shelter','wooden-park-bench','three-lamp-traffic-light','oak-tree'];
 const models=new Map(), warnings=[];
 let streetTraffic=null,trafficAssets=null,trafficView=null,police=null,policeLights=null,policeText='',escapeUntil=0,defeat=null,respawnPoint=null,policeCarDisabled=false,pedAssets=[],pedNetwork=null,pedRoutes=[],startingCarName='Ford Mustang Shelby GT500';
 window.cityPoliceReport=kind=>{if(police&&running&&started&&!window.cityDefeated){police.report(kind);escapeUntil=0;$('policeEscape').hidden=true;}};
 window.cityPoliceCarDisabled=(c,a)=>{if(c===cur&&a?.pursuit&&!window.cityDefeated)policeCarDisabled=true;};
 let procedural=false, generated=null, winter=null, autoDay=false, dayClock=0,photo=false,mapTitle='Guliston',photoTiles=[],groundH=null,surfaceH=null,photoErrors=[],photoPending=new Set();
 const oldGh=gh,ROOT='assets/helsinki/',HN=2001;
 function heightAt(arr,x,z){if(!arr)return 0;const u=clamp(x+1000,0,1999.999),v=clamp(z+1000,0,1999.999),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*HN+i;return ((arr[k]*(1-a)+arr[k+1]*a)*(1-b)+(arr[k+HN]*(1-a)+arr[k+HN+1]*a)*b)/100}
 gh=function(x,z){if(procedural&&generated&&MAPM===2)return generated.heightAt(x,z);if(!photo||!groundH||MAPM!==2)return oldGh(x,z);const g=heightAt(groundH,x,z),h=heightAt(surfaceH,x,z);return (h-g<.85?h:g+.12)+.035;};
 function photoBlocked(x,z){if(!photo||!groundH)return false;const g=heightAt(groundH,x,z),h=heightAt(surfaceH,x,z);return g<.45||h-g>1.7;}
 function photoTint(o){o.traverse(m=>{if(m.isMesh){m.material.color.set(night?0x536782:0xffffff);m.material.fog=true;}})}
 function disposePhoto(o){if(!o)return;o.traverse(m=>{if(m.isMesh){m.geometry.dispose();if(m.material.map)m.material.map.dispose();m.material.dispose();}});o.removeFromParent?.();if(o.parent)o.parent.remove(o);}
 function modelPhoto(ch,hi){
  const k=hi?'hi':'lo',pr=k+'Promise';if(ch[k])return Promise.resolve(ch[k]);if(ch[pr])return ch[pr];
  if(!ch.photo)return Promise.resolve(null);
  const path=ROOT+(hi?'':'low/')+ch.photo.file;
  const job=new Promise(resolve=>localGLB(loader,path,g=>{
   const group=g.scene;photoTint(group);group.traverse(m=>{if(m.isMesh){m.castShadow=false;m.receiveShadow=false;if(m.material.map)m.material.map.anisotropy=4}});
   // Request may finish after the player left this region.
   if(!ch.group){disposePhoto(group);resolve(null);return;}
   ch[k]=group;ch.group.add(group);group.visible=hi?ch.wantHigh:!(ch.wantHigh&&ch.hi);if(hi&&ch.lo&&ch.wantHigh)ch.lo.visible=false;
   resolve(group);
  },e=>{photoErrors.push(path);console.error('Photo tile failed',path,e);resolve(null)}));
  ch[pr]=job;photoPending.add(job);job.finally(()=>{photoPending.delete(job);ch[pr]=null});return job;
 }
 function photoChunk(ch,high){high=high&&!!ch.photo?.detail;if(!ch.group){ch.group=new THREE.Group();city.add(ch.group)}ch.wantHigh=high;ch.group.visible=true;
  modelPhoto(ch,false);if(high)modelPhoto(ch,true);
  if(ch.hi)ch.hi.visible=high;if(ch.lo)ch.lo.visible=!high||!ch.hi;
 }
 function updatePhoto(force){const k=key(P.x,P.z);if(!force&&k===lastChunk)return;lastChunk=k;const cx=Math.floor(P.x/TILE),cz=Math.floor(P.z/TILE),target=new Set(),radius=($('quality').value==='sharp'?'low':$('quality').value)==='low'?1:2,hr=($('quality').value==='sharp'?'low':$('quality').value)==='low'?0:1;
  for(let x=cx-radius;x<=cx+radius;x++)for(let z=cz-radius;z<=cz+radius;z++){const id=x+','+z,ch=chunks.get(id);if(!ch?.photo)continue;target.add(id);photoChunk(ch,Math.max(Math.abs(x-cx),Math.abs(z-cz))<=hr);}
  for(const ch of chunks.values()){if(!ch.group)continue;if(!target.has(ch.k)){ch.group.visible=false;ch.wantHigh=false;}const d=Math.max(Math.abs(ch.x-P.x),Math.abs(ch.z-P.z));
   if(ch.hi&&!ch.wantHigh&&d>450){disposePhoto(ch.hi);ch.hi=null;}if(d>850&&!ch.loPromise&&!ch.hiPromise){disposePhoto(ch.hi);disposePhoto(ch.lo);city.remove(ch.group);ch.group=null;ch.hi=ch.lo=null;}}
  visibleChunks=target;
 }
 const oldNight=setNight;setNight=function(v){oldNight(v);winter?.invalidateLighting?.();CityPedestrians.setNight(pedAssets,v);if(procedural&&generated){generated.setNight(v);dayClock=0;$('dayState').textContent=v?'TUN':'KUN';}if(M){$('bN').textContent=v?'☀':'🌙';$('bN').setAttribute('aria-label',v?'Kunni yoqish':'Tunni yoqish');}if(photo)for(const ch of chunks.values()){if(ch.lo)photoTint(ch.lo);if(ch.hi)photoTint(ch.hi)}};

 let taxi=null,taxiPassenger=null,taxiMarker=null,taxiDropTime=0,taxiHudClock=0,taxiMotion=null,boarding=null,playerDown=null,riseClock=0;
 let data=null, city=null, ready=false, running=false, loading=false, big=false, visibleChunks=new Set(), lastChunk='', pedAgents=[], traffic=[], decor=[], chunks=new Map(), collisionGrid=new Map(), roadSegments=[], miniCanvas=null;
 const TILE=250, CELL=32, v3=new THREE.Vector3(), dummy=new THREE.Object3D();
 const key=(x,z,size=TILE)=>Math.floor(x/size)+','+Math.floor(z/size);
 const display=(title,description,percent)=>{$('loadPane').hidden=false;$('loadTitle').textContent=title;$('loadText').textContent=description;$('loadProgress').value=percent;};
 const sleep=()=>new Promise(r=>setTimeout(r,0));
 const material=(color,opts={})=>new THREE.MeshLambertMaterial({color,...opts});
 function norm(model,w,h,d,rotate=0){
  const outer=new THREE.Group();const inner=model.clone(true);inner.rotation.y=rotate;outer.add(inner);outer.updateMatrixWorld(true);
  const b=new THREE.Box3().setFromObject(outer),size=b.getSize(new THREE.Vector3()),center=b.getCenter(new THREE.Vector3());
  inner.position.set(-center.x,-b.min.y,-center.z);outer.scale.set(w/Math.max(.001,size.x),h/Math.max(.001,size.y),d/Math.max(.001,size.z));return outer;
 }
 const parseModel=name=>new Promise(resolve=>localGLB(loader,ASSET+name+'.glb',g=>{g.scene.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;if(o.material?.isMeshStandardMaterial){o.material.roughness=Math.max(.35,o.material.roughness);o.material.envMapIntensity=.8;}}});models.set(name,g.scene);resolve(true)},e=>{warnings.push(name);console.warn('Model unavailable:',name,e);resolve(false)}));
 // Soft urban daylight environment, used for reflections on downloaded PBR models.
 function env(){
  const c=document.createElement('canvas');c.width=512;c.height=256;const g=c.getContext('2d'),grad=g.createLinearGradient(0,0,0,256);
  grad.addColorStop(0,'#77a5da');grad.addColorStop(.46,'#e8e6d7');grad.addColorStop(.51,'#9c9e91');grad.addColorStop(1,'#6e6253');g.fillStyle=grad;g.fillRect(0,0,512,256);
  g.fillStyle='#fef9db';g.fillRect(145,65,30,12);for(let i=0;i<11;i++){g.fillStyle=i%2?'#7d8891':'#a6a9a6';g.fillRect(i*49,126,22+(i%3)*6,25+(i%4)*8)}
  const tx=new THREE.CanvasTexture(c);tx.mapping=THREE.EquirectangularReflectionMapping;tx.encoding=THREE.sRGBEncoding;const pmrem=new THREE.PMREMGenerator(R);scene.environment=pmrem.fromEquirectangular(tx).texture;tx.dispose();pmrem.dispose();
 }
 function attachCars(){
  for(const c of cars){
   const name=carFiles[c.m.n],model=models.get(name);if(!model)continue;
   // Keep each original handling preset; visual is a generic CC0 counterpart (not exact make).
   const height=/Damas/.test(c.m.n)?1.9:/Tracker|Captiva/.test(c.m.n)?1.67:/Spark|Matiz/.test(c.m.n)?1.52:1.43;
   c.g.clear();delete c.g.userData.wh;c.g.add(norm(model,c.m.W,height,c.m.L,0));c.visualName=name;c.approx=true;
  }
 }
 // Chunk geometry with position, texture coordinates and vertex color.
 const meshData=()=>({p:[],u:[],c:[]});
 const color=new THREE.Color();
 function vertex(a,point,uv,c){a.p.push(...point);a.u.push(...uv);a.c.push(c.r,c.g,c.b)}
 function tri(a,p,q,r,uvs,c){vertex(a,p,uvs[0],c);vertex(a,q,uvs[1],c);vertex(a,r,uvs[2],c)}
 function quad(a,p,q,r,s,uv,c){tri(a,p,q,r,[uv[0],uv[1],uv[2]],c);tri(a,p,r,s,[uv[0],uv[2],uv[3]],c)}
 const flatUV=(x,z)=>[x/8,z/8];
 function flatQuad(a,p,q,r,s,c){quad(a,p,q,r,s,[flatUV(p[0],p[2]),flatUV(q[0],q[2]),flatUV(r[0],r[2]),flatUV(s[0],s[2])],c)}
 function chunk(x,z){const k=key(x,z);let ch=chunks.get(k);if(!ch){ch={k,x:Math.floor(x/TILE)*TILE+TILE/2,z:Math.floor(z/TILE)*TILE+TILE/2,roads:[],buildings:[],areas:[],rails:[],props:[],group:null};chunks.set(k,ch)}return ch}
 function pointIn(x,z,ps){let b=false;for(let i=0,j=ps.length-2;i<ps.length;j=i,i+=2){const a=ps[i],c=ps[i+1],d=ps[j],e=ps[j+1];if((c>z)!=(e>z)&&x<(d-a)*(z-c)/(e-c)+a)b=!b;}return b}
 function bounds(ps){let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;for(let i=0;i<ps.length;i+=2){x0=Math.min(x0,ps[i]);x1=Math.max(x1,ps[i]);z0=Math.min(z0,ps[i+1]);z1=Math.max(z1,ps[i+1]);}return {x0,z0,x1,z1,ps}}
 function register(b){for(let x=Math.floor(b.x0/CELL);x<=Math.floor(b.x1/CELL);x++)for(let z=Math.floor(b.z0/CELL);z<=Math.floor(b.z1/CELL);z++){const k=x+','+z;if(!collisionGrid.has(k))collisionGrid.set(k,[]);collisionGrid.get(k).push(b)}}
 function collideCity(p,r){
  if(procedural&&generated)return generated.resolve(p,r);
  const seen=new Set();let hit=false;for(let X=Math.floor((p.x-r)/CELL);X<=Math.floor((p.x+r)/CELL);X++)for(let Z=Math.floor((p.z-r)/CELL);Z<=Math.floor((p.z+r)/CELL);Z++)for(const b of collisionGrid.get(X+','+Z)||[]){
   if(seen.has(b))continue;seen.add(b);if(p.x<b.x0-r||p.x>b.x1+r||p.z<b.z0-r||p.z>b.z1+r)continue;
   const inside=pointIn(p.x,p.z,b.ps);let best=Infinity,bx=0,bz=0;for(let i=0,j=b.ps.length-2;i<b.ps.length;j=i,i+=2){const x=b.ps[j],z=b.ps[j+1],dx=b.ps[i]-x,dz=b.ps[i+1]-z,a=clamp(((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz||1),0,1),u=x+a*dx,v=z+a*dz,d=Math.hypot(p.x-u,p.z-v);if(d<best){best=d;bx=u;bz=v}}
   if(inside||best<r){let dx=p.x-bx,dz=p.z-bz;if(best<.001){dx=1;dz=0;best=1}const sign=inside?-1:1;p.x=bx+sign*dx/best*(r+.04);p.z=bz+sign*dz/best*(r+.04);hit=true;}
  }return hit;
 }
 collide=function(p,r){if(MAPM!==2)return oldCollide(p,r);return collideCity(p,r)||photoBlocked(p.x,p.z);};
 const oldWorldCarBlocked=worldCarBlocked;
 worldCarBlocked=function(poly){
  if(MAPM!==2)return oldWorldCarBlocked(poly);
  if(procedural&&generated)return generated.collision.blockedPolygon(poly);
  const b=CityPhysics.aabb(poly),limits=data.bounds;
  if(b.x0<limits[0]||b.z0<limits[1]||b.x1>limits[2]||b.z1>limits[3])return true;
  const seen=new Set();
  for(let x=Math.floor(b.x0/CELL);x<=Math.floor(b.x1/CELL);x++)for(let z=Math.floor(b.z0/CELL);z<=Math.floor(b.z1/CELL);z++)for(const o of collisionGrid.get(x+','+z)||[]){
   if(seen.has(o))continue;seen.add(o);if(b.x0>=o.x1||b.x1<=o.x0||b.z0>=o.z1||b.z1<=o.z0)continue;
   const ps=[];for(let i=0;i<o.ps.length;i+=2)ps.push([o.ps[i],o.ps[i+1]]);if(CityPhysics.intersectsSimple(poly,ps))return true;
  }
  return photo&&poly.some(([x,z])=>photoBlocked(x,z));
 };
 worldTrafficPolygons=function(x,z,r){
  if(!streetTraffic)return [];
  const list=[],alpha=streetTraffic.alpha();
  for(const a of streetTraffic.agents){
   if(a.taken)continue;
   const shape=a.damageFootprint||trafficAssets?.get(a.type.id)?.footprint||CityPhysics.rectangle(a.type.W,a.type.L);
   const reach=r+CityPhysics.shapeRadius(shape)+.05,prev=a.prev||a.p;
   // Exact interpolated broad phase: avoid computing trigonometry and polygons
   // for every traffic agent for every pedestrian's collision sweep.
   const px=prev.x+(a.p.x-prev.x)*alpha,pz=prev.z+(a.p.z-prev.z)*alpha;
   if((x-px)**2+(z-pz)**2>reach*reach)continue;
   const pose=CityTraffic.renderPose(a,alpha);
   const poly=CityPhysics.transform(shape,pose.x,pose.z,pose.yaw);poly.vehicle=a;poly.pose=pose;list.push(poly);
  }return list;
 };
 // Active city NPCs include procedural animated people and imported models.
 const oldPedestrians=worldPedestrians;
 worldPedestrians=function(){if(MAPM!==2)return oldPedestrians();const list=pedAgents.filter(a=>a.a&&a.g.visible&&!a.g.userData.combatDown).map(a=>a.g);if(taxiPassenger?.g.visible&&!taxiPassenger.g.userData.combatDown)list.push(taxiPassenger.g);return list;};
 function closestRoad(x,z){let best=null,dist=Infinity;for(const a of roadSegments){if(a.k>3)continue;const t=clamp(((x-a.x)*a.dx+(z-a.z)*a.dz)/a.len,0,1),u=a.x+a.dx*t*a.len,v=a.z+a.dz*t*a.len,d=(x-u)**2+(z-v)**2;if(d<dist){dist=d;best={a,t,x:u,z:v}}}return best}
 function roadLine(a,b,c,d,k,width,name,arr){const len=Math.hypot(c-a,d-b);if(len<.04)return;const dx=(c-a)/len,dz=(d-b)/len;const parts=Math.ceil(len/80);for(let i=0;i<parts;i++){const t=i/parts,u=(i+1)/parts,x=a+(c-a)*t,z=b+(d-b)*t,x1=a+(c-a)*u,z1=b+(d-b)*u;const o={x,z,x1,z1,k,w:width,name,dx,dz,len:len/parts};arr(x,z,x1,z1,o)}}
 function indexMap(){
  if(photo)for(const a of photoTiles)chunk(a.x,a.z).photo=a;
  for(const [k,w,name,ps] of data.roads)for(let i=0;i<ps.length-2;i+=2)roadLine(ps[i],ps[i+1],ps[i+2],ps[i+3],k,w,name,(x,z,u,v,a)=>{chunk((x+u)/2,(z+v)/2).roads.push(a);roadSegments.push(a)});
  for(const b of data.buildings){const a=bounds(b[2]);if(a.x1-a.x0<.2||a.z1-a.z0<.2)continue;a.kind=b[0];a.h=b[1];a.cx=(a.x0+a.x1)/2;a.cz=(a.z0+a.z1)/2;chunk(a.cx,a.cz).buildings.push(a);register(a)}
  for(const [kind,ps] of data.areas){const b=bounds(ps);chunk((b.x0+b.x1)/2,(b.z0+b.z1)/2).areas.push({kind,ps})}
  for(const ps of data.rails)for(let i=0;i<ps.length-2;i+=2)roadLine(ps[i],ps[i+1],ps[i+2],ps[i+3],5,3,'',(x,z,u,v,a)=>chunk((x+u)/2,(z+v)/2).rails.push(a));
  for(const [w,ps] of data.waterways)for(let i=0;i<ps.length-2;i+=2)roadLine(ps[i],ps[i+1],ps[i+2],ps[i+3],6,w,'',(x,z,u,v,a)=>chunk((x+u)/2,(z+v)/2).rails.push(a));
  for(const a of data.points)chunk(a[1],a[2]).props.push(a);
 }
 function texture(kind){
  const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
  if(kind==='asphalt'||kind==='ground'){g.fillStyle=kind==='asphalt'?'#77797c':'#657b51';g.fillRect(0,0,128,128);for(let i=0;i<9000;i++){g.fillStyle=i%2?'#0000000e':'#ffffff11';g.fillRect(Math.random()*128,Math.random()*128,1+Math.random()*2,1+Math.random()*2)}}
  else {g.fillStyle='#e2d9c7';g.fillRect(0,0,128,128);for(let i=0;i<1800;i++){g.fillStyle=i%2?'#00000006':'#ffffff12';g.fillRect(Math.random()*128,Math.random()*128,2,2)}g.fillStyle='#b4aa98';g.fillRect(0,120,128,8);g.fillStyle='#a69f93';g.fillRect(23,19,82,77);g.fillStyle='#303b42';g.fillRect(27,22,74,71);let gr=g.createLinearGradient(27,22,100,94);gr.addColorStop(0,'#b4c9d5');gr.addColorStop(.44,'#7e9aa6');gr.addColorStop(.46,'#495e6d');gr.addColorStop(1,'#243544');g.fillStyle=gr;g.fillRect(30,25,68,65);g.fillStyle='#c9c4b8';g.fillRect(62,24,5,66);g.fillRect(27,91,74,4)}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.encoding=THREE.sRGBEncoding;t.anisotropy=4;return t;
 }
 const mats={
 asphalt:material(0xffffff,{map:texture('asphalt'),vertexColors:true,side:THREE.DoubleSide}),
 basic:material(0xffffff,{vertexColors:true,side:THREE.DoubleSide}),
 wall:material(0xffffff,{map:texture('wall'),vertexColors:true,side:THREE.DoubleSide}),
 ground:material(0xffffff,{map:texture('ground')})
 };
 function makeMesh(a,m,shadow=false){if(!a.p.length)return null;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(a.p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(a.u,2));g.setAttribute('color',new THREE.Float32BufferAttribute(a.c,3));g.computeVertexNormals();g.computeBoundingSphere();const mesh=new THREE.Mesh(g,m);mesh.receiveShadow=true;mesh.castShadow=shadow;return mesh}
 function ribbon(a,seg,w,h,c,start=0,end=1,offset=0){const nx=-seg.dz,nz=seg.dx,x=seg.x+(seg.x1-seg.x)*start+nx*offset,z=seg.z+(seg.z1-seg.z)*start+nz*offset,u=seg.x+(seg.x1-seg.x)*end+nx*offset,v=seg.z+(seg.z1-seg.z)*end+nz*offset;const r=w/2;flatQuad(a,[x+nx*r,h,z+nz*r],[u+nx*r,h,v+nz*r],[u-nx*r,h,v-nz*r],[x-nx*r,h,z-nz*r],c)}
 function area(a,ps,h,c){const pts=[];for(let i=0;i<ps.length;i+=2)pts.push(new THREE.Vector2(ps[i],ps[i+1]));if(pts.length<3)return;for(const f of THREE.ShapeUtils.triangulateShape(pts,[])){const [p,q,r]=f.map(i=>[pts[i].x,h,pts[i].y]);tri(a,p,q,r,[flatUV(p[0],p[2]),flatUV(q[0],q[2]),flatUV(r[0],r[2])],c)}}
 function building(a,roof,b,skip=false){
  const ps=b.ps,h=b.h,seed=Math.abs(Math.round(b.cx*81+b.cz*37))%4;
  const shade=[0xe3cfb0,0xc8c3b6,0xd6bca4,0xc8cecc][seed];const co=new THREE.Color(shade);const rc=new THREE.Color([0x8e8d85,0x94776b,0x9a9890,0x817f76][seed]);
  for(let i=0,j=ps.length-2;i<ps.length;j=i,i+=2){const x=ps[j],z=ps[j+1],u=ps[i],v=ps[i+1],l=Math.hypot(u-x,v-z);quad(a,[x,0,z],[u,0,v],[u,h,v],[x,h,z],[[0,0],[l/3.1,0],[l/3.1,h/3.2],[0,h/3.2]],co)}area(roof,ps,h,rc)
 }
 function boxFree(x,z,r=1){const p={x,z};return !photoBlocked(x,z)&&!collideCity(p,r)}
 function decorateModel(ch,name,x,z,w,h,d,rot=0){const model=models.get(name);if(!model)return null;const o=norm(model,w,h,d,rot);o.position.set(x,0,z);ch.group.add(o);return o}
 function instantiate(ch){
  const group=ch.group=new THREE.Group(),as=meshData(),base=meshData(),wall=meshData(),roof=meshData();
  city.add(group);
  // Ground surface and roads: add joined caps, pavement, lane markings.
  for(const q of ch.roads){
   if(q.k<=2)ribbon(base,q,q.w+1.9,.013,color.set(0xbcbcb0));
   ribbon(as,q,q.w,.026,color.set(q.k===4?0xbdb7a0:q.k===3?0x8e8a7f:0x777b80));
   if(q.k<=1){ribbon(base,q,.1,.038,color.set(0xe6e3d5),0,1,q.w/2-.27);ribbon(base,q,.1,.038,color,0,1,-q.w/2+.27);
    for(let i=2;i<q.len-1;i+=10)ribbon(base,q,.13,.04,color.set(0xe5d7a5),i/q.len,Math.min(1,(i+4)/q.len),0)}
   // Round cap at every road segment to close seams.
   const cap=q.w/2;for(let i=0;i<(($('quality').value==='sharp'?'low':$('quality').value)==='low'?5:10);i++){const a=i*Math.PI/5,b=(i+1)*Math.PI/5;const p=[q.x,.025,q.z],u=[q.x+Math.cos(a)*cap,.025,q.z+Math.sin(a)*cap],v=[q.x+Math.cos(b)*cap,.025,q.z+Math.sin(b)*cap];tri(as,p,u,v,[flatUV(p[0],p[2]),flatUV(u[0],u[2]),flatUV(v[0],v[2])],color.set(q.k>=3?0xa7a096:0x777b80))}
  }
  for(const a of ch.areas)area(base,a.ps,.009,color.set(a.kind===0?0x4c8b9a:0x78935b));
  for(const q of ch.rails){if(q.k===6)ribbon(base,q,q.w,.018,color.set(0x4d8290));else{ribbon(base,q,3.5,.012,color.set(0x807b73));for(const off of [-.75,.75])ribbon(base,q,.12,.038,color.set(0x383c40),0,1,off);for(let i=0;i<q.len;i+=.7)ribbon(base,q,2.1,.031,color.set(0x4d453f),i/q.len,Math.min(1,(i+.19)/q.len))}}
  // The GLBs replace selected plausible footprints without changing OSM positions.
  let modelBudget=($('quality').value==='sharp'?'low':$('quality').value)==='low'?1:2;const near=Math.hypot(ch.x-P.x,ch.z-P.z)<500;
  for(const b of ch.buildings){
   const w=b.x1-b.x0,d=b.z1-b.z0,rect=w*d;
   let model=null;if(near&&modelBudget>0&&rect>75&&rect<1800&&w>5&&d>5&&Math.max(w,d)/Math.min(w,d)<3&&Math.hypot(b.cx-P.x,b.cz-P.z)<300){
    const name=b.kind===2?'small-retail-shop-building':b.h>12?'soviet-panel-apartment-block':b.h>7?'stucco-apartment-building':'brick-bungalow-house';
    model=decorateModel(ch,name,b.cx,b.cz,w*.95,b.h,d*.95);if(model)modelBudget--;
   }
   if(!model)building(wall,roof,b);
  }
  for(const [name,a,b] of [['asphalt',as,false],['basic',base,false],['wall',wall,true],['basic',roof,true]]){const m=makeMesh(a,mats[name],b);if(m)group.add(m)}
  // Actual mapped street objects and sparse decorative street trees, lamps and furniture.
  let propBudget=($('quality').value==='sharp'?'low':$('quality').value)==='low'?3:6;for(const [kind,x,z] of ch.props){if(propBudget--<=0)break;const file=kind==='tree'?'oak-tree':kind==='traffic'?'three-lamp-traffic-light':'bus-stop-shelter';decorateModel(ch,file,x,kind==='traffic'?z+1:z,kind==='tree'?6:kind==='traffic'?.6:4,kind==='tree'?7:kind==='traffic'?3.2:2.8,kind==='tree'?6:kind==='traffic'?.6:1.7)}
  const road=ch.roads.filter(a=>a.k<=2&&a.len>20).slice(0,($('quality').value==='sharp'?'low':$('quality').value)==='low'?1:2);
  for(const [i,q] of road.entries()){const x=(q.x+q.x1)/2-q.dz*(q.w/2+2.9),z=(q.z+q.z1)/2+q.dx*(q.w/2+2.9);if(boxFree(x,z,2.3)){
   decorateModel(ch,'oak-tree',x,z,5.4,7,5.4);
   if(i===0)decorateModel(ch,'wooden-park-bench',x+q.dx*6,z+q.dz*6,1.8,1,0.7,Math.atan2(q.dx,q.dz));
  }}
 }
 function updateChunks(force=false){
  if(procedural){const cx=Math.floor(P.x/TILE),cz=Math.floor(P.z/TILE),here=cx+','+cz;if(!force&&lastChunk===here)return;lastChunk=here;visibleChunks=new Set([...chunks.keys()].filter(k=>{const [x,z]=k.split(',').map(Number);return Math.abs(x-cx)<=2&&Math.abs(z-cz)<=2}));return;}
  if(photo){updatePhoto(force);return;}
  const k=key(P.x,P.z);if(!force&&k===lastChunk)return;lastChunk=k;
  const target=new Set(),cx=Math.floor(P.x/TILE),cz=Math.floor(P.z/TILE);
  const radius=($('quality').value==='sharp'?'low':$('quality').value)==='low'?1:2;for(let x=cx-radius;x<=cx+radius;x++)for(let z=cz-radius;z<=cz+radius;z++){const id=x+','+z,ch=chunks.get(id);if(!ch)continue;target.add(id);if(!ch.group)instantiate(ch);ch.group.visible=true}
  for(const id of visibleChunks)if(!target.has(id)){const ch=chunks.get(id);if(ch?.group)ch.group.visible=false}visibleChunks=target;
  // Retain a ring of nearby chunks; dispose only generated geometry beyond it.
  for(const ch of chunks.values())if(ch.group&&Math.max(Math.abs(ch.x-P.x),Math.abs(ch.z-P.z))>1700){ch.group.traverse(o=>{if(o.isMesh&&Object.values(mats).includes(o.material))o.geometry.dispose()});city.remove(ch.group);ch.group=null}
 }
 function roadHeading(a){return Math.atan2(a.dx,a.dz)}
 function placeCars(){
  const pool=roadSegments.filter(a=>(!procedural||!generated?.collision.bridgeAt((a.x+a.x1)/2,(a.z+a.z1)/2))&&a.k<=2&&a.len>=28&&Math.hypot((a.x+a.x1)/2-(photo?221:0),(a.z+a.z1)/2-(photo?298:0))<460).sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z));
  let spots=[];if(photo||procedural)cars.forEach(c=>c.g.visible=false);for(const a of pool){for(const side of [-1,1])for(let at=8;at<a.len-5;at+=10){const x=a.x+a.dx*at-a.dz*(a.w/2-1.1)*side,z=a.z+a.dz*at+a.dx*(a.w/2-1.1)*side;if(boxFree(x,z,2.5)&&spots.every(s=>Math.hypot(s.x-x,s.z-z)>6))spots.push({x,z,h:roadHeading(a)+(side<0?Math.PI:0),a})}}
  const score=s=>{let n=0;for(const b of chunks.get(key(s.x,s.z))?.buildings||[])if(Math.hypot(b.cx-s.x,b.cz-s.z)<100)n+=b.h>7?3:1;return n-Math.hypot(s.x,s.z)*.025};
  const seeds=spots.filter(s=>s.a.w>=6&&s.a.len>=42&&s.a.name);seeds.sort((a,b)=>score(b)-score(a));const spawn=generated?.layout.raw.spawn;const target=procedural&&spawn&&boxFree(spawn.x,spawn.z,2.5)?{x:spawn.x,z:spawn.z,h:spawn.heading||0,a:closestRoad(spawn.x,spawn.z)?.a}:null;const seed=target||(photo?{x:221,z:298.3,h:4.756,a:closestRoad(221,298.3).a}:seeds[0]||spots[0]);
  const personalCars=cars.filter(c=>!window.CityEconomy||window.CityEconomy.owns(c.m.n)||c.fromTraffic);
  if(seed&&personalCars.length){const h=seed.h;P.set(seed.x-Math.sin(h)*3.6,0,seed.z-Math.cos(h)*3.6);collideCity(P,.5);pa=yaw=h;const first=personalCars.find(c=>c.m.n===(procedural?startingCarName:'Ford Mustang Shelby GT500'))||personalCars[0];const ordered=[first,...personalCars.filter(c=>c!==first)].filter(Boolean);const rest=spots.filter(s=>Math.hypot(s.x-seed.x,s.z-seed.z)>28).sort((a,b)=>Math.hypot(a.x-seed.x,a.z-seed.z)-Math.hypot(b.x-seed.x,b.z-seed.z));const selected=[seed];for(const s of rest){if(selected.length>=ordered.length)break;if(selected.every(q=>Math.hypot(q.x-s.x,q.z-s.z)>16))selected.push(s);if(selected.length===ordered.length)break}selected.forEach((s,i)=>{const c=ordered[i];c.speed=0;c.h=s.h;c.g.rotation.set(0,s.h,0);c.g.position.set(s.x,gh(s.x,s.z),s.z);c.g.visible=true;});}
  else {const s=closestRoad(0,0);P.set(s.x,0,s.z);pa=yaw=roadHeading(s.a);cars.forEach((c,i)=>c.g.position.set(s.x+i*7,0,s.z))}
  if(procedural&&generated?.home){
   const home=generated.home.layout,selected=personalCars.find(c=>c.m.n===startingCarName)||personalCars[0];
   if(selected){const q=home.car;selected.speed=0;selected.h=q.heading;selected.g.rotation.set(0,q.heading,0);selected.g.position.set(q.x,gh(q.x,q.z),q.z);selected.g.visible=true;}
   P.set(home.spawn.x,gh(home.spawn.x,home.spawn.z),home.spawn.z);pa=yaw=home.spawn.heading;generated.home.door.reset();
   if(selected&&window.CityMultiplayer?.joining()){
    const slot=window.CityMultiplayer.slot(),x=-375+slot*9,z=-99,heading=Math.PI/2;
    const poly=CityPhysics.transform(CityPhysics.carShape(selected,THREE),x,z,heading);
    const walker={x,z:z+2.65};
    if(!worldCarBlocked(poly)&&!collideCity(walker,.35)){
     selected.h=heading;selected.g.rotation.set(0,heading,0);selected.g.position.set(x,gh(x,z),z);
     P.set(walker.x,gh(walker.x,walker.z),walker.z);pa=yaw=heading;
    }
   }
  }
  settleWalker();P.y=gh(P.x,P.z);me.position.copy(P);pit=.30;
  const cp=generated?.home?.cameraProfile(P,false,5.8,pit,1.6)||{dist:5.8,elev:pit,hg:1.6};
  cam.position.set(P.x-Math.sin(yaw)*Math.cos(cp.elev)*cp.dist,P.y+cp.hg+Math.sin(cp.elev)*cp.dist,P.z-Math.cos(yaw)*Math.cos(cp.elev)*cp.dist);generated?.home?.limitCamera(P,cam.position);cam.lookAt(P.x,P.y+cp.hg,P.z)
 }
 let homeServices=null;
 function homeServiceState(){
  return {player:P,driving:mode==='car',vehicle:cur,cars,selected:startingCarName,taxiActive:!!taxi?.job,
   blocked:!running||loading||window.cityLoading||window.cityDefeated||boarding||taxiMotion||big||window.cityBoardingBusy||window.cityTaxiBoarding};
 }
 function homeRepair(car){
  const ctx=CityHomeZones.status(generated?.home?.zones,homeServiceState());
  if(!ctx?.enabled||ctx.zone.id!=='repair'||ctx.car!==car)return {ok:false,message:'Mashinani garajda to‘xtating va ta’mirlash zonasiga boring'};
  const cost=CityHomeZones.repairCost(CityDamage.health(car));
  if(!cost)return {ok:false,message:'Mashina allaqachon soz holatda'};
  if(window.CityEconomy.snapshot().balance<cost)return {ok:false,message:'Mablag‘ yetarli emas'};
  if(!window.CityEconomy.payRepair(cost,()=>CityDamage.repair(car)))return {ok:false,message:'Ta’mirlash bajarilmadi'};
  if(cur===car)window.CitySpeedometer?.update(car.speed,100,window.CityTransmission?.label(car)||'D1');
  return {ok:true,message:'Mashina to‘liq ta’mirlandi · '+window.CityEconomy.money(cost)+' to‘landi'};
 }
 function homeSelect(name){
  const eco=window.CityEconomy,ctx=CityHomeZones.status(generated?.home?.zones,homeServiceState());
  if(!ctx?.enabled||ctx.zone.id!=='exchange')return {ok:false,message:'Avtosalon zonasiga qayting'};
  const zone=ctx.zone,spot=zone.spawn||zone,target=cars.find(c=>!c.fromTraffic&&c.m.n===name&&eco.price(name)!==null);
  if(!target)return {ok:false,message:'Avtomobil modeli yuklanmagan'};
  const have=eco.owns(name),price=eco.price(name);
  if(!have&&eco.snapshot().balance<price)return {ok:false,message:'Mablag‘ yetarli emas'};
  const old=ctx.car||cars.find(c=>!c.fromTraffic&&c.m.n===startingCarName&&eco.owns(c.m.n)&&c.g.visible);
  const heading=spot.heading??Math.PI,shape=CityPhysics.carShape(target,THREE);
  const poly=CityPhysics.transform(shape,spot.x,spot.z,heading);
  const others=nearbyVehiclePolygons(spot.x,spot.z,8,target).filter(p=>p.vehicle!==old);
  if(worldCarBlocked(poly)||others.some(p=>CityPhysics.overlapping(poly,p))||
    nearbyPedestrianPolygons(spot.x,spot.z,5).some(p=>CityPhysics.overlapping(poly,p)))
   return {ok:false,message:'Garajdagi mashina turadigan joy band'};
  let foot=null;
  if(mode==='walk'){
   const r=walkVehicleRadius();
   const free=q=>{
    const probe={x:q.x,z:q.z};if(collideCity(probe,r))return false;
    const solids=nearbyVehiclePolygons(q.x,q.z,2,target).filter(p=>p.vehicle!==old).concat(nearbyPedestrianPolygons(q.x,q.z,2),[poly]);
    return !solids.some(p=>CityPhysics.walkerContact(q,pa,r,p));
   };
   if(!free(P)){
    const gap=target.m.W/2+r+.75;
    foot=[{x:spot.x-gap,z:spot.z},{x:spot.x+gap,z:spot.z},{x:spot.x-gap,z:spot.z-2},{x:spot.x+gap,z:spot.z-2},{x:spot.x,z:spot.z-target.m.L/2-r-.5}].find(free);
    if(!foot)return {ok:false,message:'Mashina yonida xavfsiz joy yo‘q'};
   }
  }
  // Validate the parking spot before charging or hiding any owned vehicle.
  if(!have&&!eco.buy(name))return {ok:false,message:'Avtomobil sotib olinmadi'};
  const wasDriving=mode==='car';resetPlayerInput();
  if(wasDriving)CityDriver.detach();
  if(old&&old!==target){old.speed=0;old.gas=0;delete old.bridgeFlight;window.CityDrift?.reset(old);old.g.visible=false;}
  target.speed=0;target.gas=0;target.st=0;delete target.bridgeFlight;window.CityDrift?.reset(target);
  target.h=heading;target.g.rotation.set(0,heading,0);target.g.position.set(spot.x,gh(spot.x,spot.z),spot.z);target.g.visible=true;
  CityPhysics.fitCarGround(target,THREE,gh);window.CityTransmission?.reset(target);
  startingCarName=name;const select=$('driverCar');if(select){select.value=name;select.dispatchEvent(new Event('change'));}
  if(wasDriving){cur=target;P.copy(target.g.position);yaw=target.h;pit=.30;cameraMode='';me.visible=false;CityDriver.attach(THREE,target);window.CityTransmission?.renderSelector(target);window.CitySpeedometer?.update(0,CityDamage.health(target),window.CityTransmission?.label(target)||'D1');}
  else if(foot){P.set(foot.x,gh(foot.x,foot.z),foot.z);me.position.copy(P);lastClearWalk=null;settleWalker();cameraMode='';}
  eco.save();return {ok:true,message:have?'Avtomobil almashtirildi: '+name:'Avtomobil sotib olindi: '+name};
 }
 function initHomeServices(){
  if(procedural&&generated?.home?.zones&&window.CityHomeZones&&!homeServices)
   homeServices=CityHomeZones.bind({zones:generated.home.zones,state:homeServiceState,repair:homeRepair,select:homeSelect});
 }
 function trafficObstacles(){
  const list=cars.filter(c=>c.g.visible&&(window.CityVehicleJump?.range(c)?.bottom??-Infinity)<gh(c.g.position.x,c.g.position.z)+3.25).map(c=>{
   const shape=CityPhysics.carShape(c,THREE),b=CityPhysics.aabb(shape),position=c.g.position,[p]=CityPhysics.transform([[(b.x0+b.x1)/2,(b.z0+b.z1)/2]],position.x,position.z,c.h);
   const o={x:p[0],z:p[1],W:b.x1-b.x0,L:b.z1-b.z0,yaw:c.h};
   if(mode==='car'&&c===cur&&!window.cityDefeated)Object.assign(o,{player:true,kind:'car',vehicle:c,y:position.y,pose:{x:position.x,z:position.z,yaw:c.h},poly:CityPhysics.transform(shape,position.x,position.z,c.h)});
   return o;
  });
  if(mode==='walk'&&!window.cityDefeated)list.push({x:P.x,y:P.y,z:P.z,W:walkVehicleRadius()*2,L:walkVehicleRadius()*2,yaw:pa,player:true,kind:'walk'});
  for(const g of worldPedestrians())list.push({x:g.position.x,z:g.position.z,W:NPC_RADIUS*2,L:NPC_RADIUS*2,yaw:0});
  return list;
 }
 function resetPlayerInput(){
  for(const k in K)K[k]=0;for(const k in pad)pad[k]=0;joy.x=joy.y=0;
  window.cityResetTouch?.();cancelTrafficEntry();jumpHeld=false;vy=0;
 }
 function endPursuit(){
  const wasWalking=mode==='walk';clearBoarding();window.cityDefeated=true;resetPlayerInput();police.clear();escapeUntil=0;$('policeEscape').hidden=true;
  if(big)toggleMap(true);
  if(cur){cur.speed=0;cur.gas=0;CityDriver.detach();cur=null;}
  mode='walk';me.visible=wasWalking;playerDown=wasWalking?{t:0,y:me.position.y}:null;document.body.classList.remove('car');
  document.body.classList.add('defeated');$('bE').textContent='KIRISH';$('hint').style.display='none';
  $('policeStatus').hidden=true;$('defeatPane').hidden=false;
  if(document.pointerLockElement)document.exitPointerLock?.();
 }
 function respawnPlayer(){
  resetPlayerInput();
  const base=respawnPoint||{x:generated.layout.raw.spawn.x,z:generated.layout.raw.spawn.z,heading:0};
  let point=null;
  for(let r=0;r<=45&&!point;r+=1.5){
   for(let i=0;i<(r?16:1);i++){const a=i*Math.PI/8,q={x:base.x+Math.cos(a)*r,z:base.z+Math.sin(a)*r};if(!walkingBlocked(q)){point=q;break;}}
  }
  if(!point){for(const l of streetTraffic.net.lanes){const q=l.at(l.len/2);if(!walkingBlocked(q)){point=q;break;}}}
  point=point||base;P.set(point.x,gh(point.x,point.z),point.z);pa=yaw=base.heading||0;pit=.30;
  playerDown=null;riseClock=.9;lastClearWalk=null;me.rotation.set(0,pa,0);me.visible=true;me.position.copy(P);PP=P.clone();
  window.cityDefeated=false;settleWalker();cameraMode='';lastLook=performance.now();document.body.classList.remove('defeated');$('defeatPane').hidden=true;
  $('policeStatus').hidden=true;policeText='';updateChunks(true);minimap();
 }
 function policeContact(agent,target,pose,poly){
  if(window.cityDefeated||!agent.pursuit)return false;
  if(target.kind==='walk'&&mode==='walk'){
   if(agent.speed<.7)return false;
   return defeat.trigger();
  }
  if(target.kind!=='car'||mode!=='car'||target.vehicle!==cur)return false;
  const hit=CityDamage.strike(agent,cur,pose,target.pose,poly,target.poly,Date.now()/1000,true);
  if(hit){
   CityDamage.refreshVisual(THREE,cur);cur.speed*=.68;toast('Politsiya urildi · Kuzov '+CityDamage.health(cur)+'%');
   if(CityDamage.health(cur)<=0)defeat.trigger();
  }
  return true; // a real contact, reposition briefly before another attempt
 }
 // Taxi passengers are task-specific citizens, separate from ambient pedestrians.
 const taxiButton=$('taxiStart'),taxiDetail=$('taxiGameDetail'),taxiHud=$('taxiHud'),taxiQuick=$('taxiGameOpen');
 function taxiEligible(){return running&&procedural&&mode==='car'&&cur&&!cur.fromTraffic&&window.CityEconomy?.owns(cur.m.n)&&!window.cityDefeated&&$('policeStatus').hidden;}
 function taxiUI(){
  if(!taxiButton)return;
  const job=taxi?.job;
  if(taxiQuick){taxiQuick.setAttribute('aria-pressed',String(!!job));taxiQuick.textContent='TAKSI QILISH';taxiQuick.title=job?'Taksi buyurtmasini bekor qilish':'Taksi qilish';}
  taxiButton.textContent=job?'Bekor qilish':'Buyurtma olish';
  taxiButton.disabled=!job&&!taxiEligible();
  taxiDetail.textContent=job?(job.stage==='pickup'?'Yo‘lovchini olib keting':'Yo‘lovchini manzilga olib boring')+' · '+job.metres+' m · '+window.CityEconomy.money(job.fare):taxiEligible()?'Har 20 metr uchun $1 · eng ko‘pi $50':'Buyurtma olish uchun shaxsiy avtomobilingizga mining';
  if(!job){taxiHud.hidden=true;return;}
  const target=taxi.target,distance=Math.round(Math.hypot(P.x-target.x,P.z-target.z));
  $('taxiHudTitle').textContent=job.stage==='pickup'?'TAKSI · YO‘LOVCHI':'TAKSI · MANZIL';
  $('taxiHudDetail').textContent=(distance<=5?'To‘xtang':distance+' m')+' · '+window.CityEconomy.money(job.fare)+' · '+target.name;
  taxiHud.hidden=false;
 }
 function showTaxiPassenger(point,heading){
  if(!taxiPassenger)return;
  const g=taxiPassenger.g;CityCombat.reset(g);g.position.set(point.x,gh(point.x,point.z),point.z);g.rotation.y=heading;g.visible=true;
 }
 function syncTaxi(){
  const job=taxi?.job;
  if(!job){if(taxiMarker)taxiMarker.visible=false;if(taxiPassenger&&!taxiDropTime)taxiPassenger.g.visible=false;taxiUI();return;}
  const target=taxi.target;
  taxiMarker.position.set(target.x,gh(target.x,target.z)+.08,target.z);taxiMarker.visible=true;
  taxiMarker.material.color.setHex(job.stage==='pickup'?0xffda46:0x62eea0);
  if(job.stage==='pickup'){showTaxiPassenger(job.pickup.passenger,job.pickup.yaw);}else if(taxiPassenger)taxiPassenger.g.visible=false;
  taxiUI();
 }
 function initTaxi(){
  if(!procedural||!generated||!window.CityTaxi||!window.CityEconomy)return;
  taxi=CityTaxi.create(generated.layout,{free:(x,z,r)=>boxFree(x,z,r),onNotice:message=>toast(message),onPay:(fare,job)=>{
   startTaxiMotion(job,false,fare);
  }});
  // Use a single additional animated low-poly citizen and one reused ground marker.
  if(pedAssets.length){taxiPassenger=CityPedestrians.create(THREE,pedAssets[0],3);city.add(taxiPassenger.g);}
  else{const g=person(0xfab742,0x263649);g.visible=false;taxiPassenger={g};city.add(g);}
  const geometry=new THREE.RingGeometry(2.0,2.45,32);geometry.rotateX(-Math.PI/2);
  taxiMarker=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0xffda46,side:THREE.DoubleSide,transparent:true,opacity:.9,depthWrite:false}));taxiMarker.name='Taxi stop';taxiMarker.visible=false;city.add(taxiMarker);
  taxiUI();
 }
 window.cityTaxiRefresh=taxiUI;
 window.cityTaxiToggle=()=>{
  if(big||window.cityBoardingBusy||window.cityTaxiBoarding||window.cityDefeated)return false;
  if(taxi?.job){taxi.cancel();taxiDropTime=0;syncTaxi();return true;}
  if(!taxi||!taxiEligible()){toast('Avval shaxsiy avtomobilga mining');return false;}
  if(!taxi.start(cur,P)){toast('Yaqin atrofda buyurtma topilmadi');return false;}
  taxiDropTime=0;syncTaxi();return true;
 };
 function startTaxiMotion(job,enter,fare=0){
  const c=job.car,g=taxiPassenger?.g;if(!g||!window.CityAnimations){if(!enter)window.CityEconomy.taxiReward(fare);return;}
  const sidewalk=enter?job.pickup.passenger:job.drop.passenger,point=new THREE.Vector3(sidewalk.x,gh(sidewalk.x,sidewalk.z),sidewalk.z);
  const local=c.g.worldToLocal(point.clone()),side=local.x<0?-1:1,door=boardPosition(c,side),seat=c.g.localToWorld(new THREE.Vector3(side*.35,.48,-.1));
  taxiMotion={job,car:c,enter,fare,point,door,seat,side,t:0};window.cityTaxiBoarding=true;c.speed=0;
  if(!enter)showTaxiPassenger(sidewalk,job.drop.yaw);g.visible=true;
 }
 function taxiMotionTick(dt){
  const a=taxiMotion;if(!a)return false;
  const g=taxiPassenger.g,ease=window.CityAnimations.smooth;a.t+=dt;const t=a.t;
  if(window.cityDefeated){window.CityAnimations.closeDoors(THREE,a.car);taxiMotion=null;window.cityTaxiBoarding=false;g.visible=false;if(!a.enter)window.CityEconomy.taxiReward(a.fare);return true;}
  const f=ease(t/1.1),open=ease(t/.32)*(1-ease((t-1.05)/.35));window.CityAnimations.setDoor(THREE,a.car,a.side,open);
  const from=a.enter?a.point:a.seat,to=a.enter?a.seat:a.point;
  const before=g.position.clone(),mid=a.door;
  g.position.lerpVectors(f<.55?from:mid,f<.55?mid:to,f<.55?f/.55:(f-.55)/.45);g.rotation.y=a.car.h+(a.enter?-1:1)*a.side*Math.PI/2;
  if(taxiPassenger.mesh)CityPedestrians.animate(taxiPassenger,dt,Math.hypot(g.position.x-before.x,g.position.z-before.z));else anim(g,t*8,.55);
  g.rotation.x=(a.enter?ease((t-.55)/.48):1-ease(t/.5))*.22;
  if(a.enter&&t>=1.05)g.visible=false;
  if(t>=1.45){window.CityAnimations.closeDoors(THREE,a.car);taxiMotion=null;window.cityTaxiBoarding=false;g.rotation.x=0;
   if(!a.enter){g.position.copy(a.point);g.visible=true;window.CityEconomy.taxiReward(a.fare);taxiDropTime=3;}
   syncTaxi();
  }return true;
 }
 function taxiTick(dt){
  if(!taxi)return;if(taxiMotionTick(dt))return;
  if(taxiDropTime>0){taxiDropTime=Math.max(0,taxiDropTime-dt);if(!taxiDropTime&&!taxi.job)taxiPassenger.g.visible=false;}
  if(taxiPassenger?.g.visible&&taxiPassenger.mesh)CityPedestrians.animate(taxiPassenger,dt,0);
  if(taxi.job){
   if(taxiPassenger?.g.visible&&taxiPassenger.g.userData.combatDown){taxi.cancel('Yo‘lovchi shikastlandi. Buyurtma bekor qilindi');syncTaxi();return;}
   if(big)return;
   const changed=taxi.tick(dt,{car:mode==='car'?cur:null,position:P,speed:cur?.speed||0,defeated:!!window.cityDefeated,wanted:!$('policeStatus').hidden,airborne:!!(cur&&window.CityVehicleJump?.airborne(cur))});
   if(changed==='boarded')startTaxiMotion(taxi.job,true);else if(changed&&!taxiMotion)syncTaxi();
  }
  taxiHudClock+=dt;if(taxiHudClock>=.2){taxiHudClock=0;taxiUI();}
 }
 function initTraffic(){
  if(procedural){
   streetTraffic=CityTraffic.createSimulation(generated.layout,{free:(x,z,r)=>!generated.collision.blocked(x,z,r),obstacles:trafficObstacles(),seed:370,allowPartial:true,signalPhase:generated.signals?.phase,fleet:[...CityTraffic.FLEET,CityPolice.TYPE],blockedPolygon:p=>generated.collision.blockedPolygon(p),shapeFor:a=>a.damageFootprint||trafficAssets.get(a.type.id)?.footprint,heightAt:gh,onPoliceContact:policeContact});
   trafficView=CityTraffic.createRenderer(THREE,trafficAssets,streetTraffic.agents,($('quality').value==='sharp'?'low':$('quality').value));
   city.add(trafficView.group);trafficView.update(P,gh);police=CityPolice.create(streetTraffic);defeat=CityPolice.createDefeat({onStart:endPursuit,onTick:n=>{$('defeatCount').textContent=String(n);},onRespawn:respawnPlayer});policeLights=CityPolice.createLights(THREE,police.patrols);city.add(policeLights.group);
  }
  // Nearby cars drive short real-road segments. They yield to the player and are recycled.
  for(let i=0;i<(AI_TRAFFIC_LIMIT[($('quality').value==='sharp'?'low':$('quality').value)]??AI_TRAFFIC_LIMIT.auto);i++){
   const prototype=cars.filter(c=>c.approx)[i%Math.max(1,cars.filter(c=>c.approx).length)];if(!prototype)break;
   const g=prototype.g.clone(true);city.add(g);traffic.push({g,a:null,t:0,speed:5.5+i%3});
  }
  // New animated citizens replace every block-model and static-pose NPC.
  const count=({low:24,auto:40,high:56})[($('quality').value==='sharp'?'low':$('quality').value)]??40;
  CityPedestrians.setNight(pedAssets,night);
  pedRoutes=procedural?CityPedestrians.walkableRoutes(generated.walkRoutes,(x,z,r)=>boxFree(x,z,r)):[];
  pedNetwork=procedural?CityPedestrians.network(pedRoutes):null;
  for(let i=0;i<count;i++){
   const asset=pedAssets[i%pedAssets.length];if(!asset)continue;
   const a=CityPedestrians.create(THREE,asset,i);city.add(a.g);pedAgents.push(a);
  }
 }
 let shadows=null,shadowTick=0;
 window.cityApplyRenderProfile=p=>{if(generated)generated.setRenderProfile(p,P);trafficView?.setProfile(p);winter?.setProfile(p);shadowTick=0;};
 function initShadows(){
  const cn=document.createElement('canvas');cn.width=cn.height=64;const ctx=cn.getContext('2d'),gr=ctx.createRadialGradient(32,32,4,32,32,32);gr.addColorStop(0,'rgba(0,0,0,.52)');gr.addColorStop(.55,'rgba(0,0,0,.29)');gr.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=gr;ctx.fillRect(0,0,64,64);
  const tex=new THREE.CanvasTexture(cn),geo=new THREE.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);shadows=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),cars.length+traffic.length+(streetTraffic?.agents.length||0)+pedAgents.length);shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);shadows.frustumCulled=false;shadows.renderOrder=1;city.add(shadows);
 }
 function tickShadows(){
  if(!shadows)return;let i=0;for(const o of [...cars,...traffic]){dummy.position.copy(o.g.position);dummy.position.y=gh(dummy.position.x,dummy.position.z)+.065;dummy.rotation.set(0,o.g.rotation.y,0);dummy.scale.set(o.g.visible?(o.m?.W||1.8)*1.6:0,1,o.g.visible?(o.m?.L||4.6)*1.2:0);dummy.updateMatrix();shadows.setMatrixAt(i++,dummy.matrix)}
  if(streetTraffic)for(const a of streetTraffic.agents){if(a.taken)continue;const radius=window.cityQualityProfile?.().traffic||650,visible=Math.hypot(a.p.x-P.x,a.p.z-P.z)<=radius,pose=CityTraffic.renderPose(a,streetTraffic.alpha());
   dummy.position.set(pose.x,visible?gh(pose.x,pose.z)+.032:0,pose.z);dummy.rotation.set(0,pose.yaw,0);dummy.scale.set(visible?a.type.W*1.45:0,1,visible?a.type.L*1.2:0);dummy.updateMatrix();shadows.setMatrixAt(i++,dummy.matrix);}
  for(const a of pedAgents){
   const p=a.g.position,shown=a.g.visible&&(p.x-P.x)**2+(p.z-P.z)**2<10000;
   dummy.position.set(p.x,shown?gh(p.x,p.z)+.025:0,p.z);
   dummy.rotation.set(0,a.g.rotation.y,0);dummy.scale.set(shown?.78:0,1,shown?.92:0);
   dummy.updateMatrix();shadows.setMatrixAt(i++,dummy.matrix);
  }
  shadows.count=i;shadows.instanceMatrix.needsUpdate=true;
 }
 window.cityMovingShadow=()=>cars.some(c=>c.g.visible&&Math.abs(c.speed)>.08&&Math.hypot(c.g.position.x-P.x,c.g.position.z-P.z)<120)||traffic.some(c=>c.g.visible&&Math.abs(c.speed)>.08&&Math.hypot(c.g.position.x-P.x,c.g.position.z-P.z)<100)||!!streetTraffic?.agents.some(a=>!a.taken&&Math.abs(a.speed)>.08&&Math.hypot(a.p.x-P.x,a.p.z-P.z)<100);
 let nearSegments=[],nearWalkSegments=[],streetClock=0;
 function walkOff(q,ped,side){return ped?(q.walk?.36:(q.w/2+1.1)*side):q.w*.24;}
 function recycle(agent,ped){
  const source=ped&&procedural?nearWalkSegments:nearSegments;
  if(!source.length){agent.a=null;agent.g.visible=false;return}
  let pool=source.filter(q=>q.len>(ped?5:30)&&q.k<=2);if(!pool.length)pool=source;
  // Populate the streets the player can actually see, not a random point
  // 200m away. Recycle only outside the active range, never at a path ending.
  if(ped){
   const nearest=q=>{const s=clamp((P.x-q.x)*q.dx+(P.z-q.z)*q.dz,0,q.len);return Math.hypot(q.x+q.dx*s-P.x,q.z+q.dz*s-P.z)};
   const local=pool.filter(q=>nearest(q)<95);if(local.length)pool=local;
  }
  for(let tries=0;tries<(ped?34:12);tries++){
   let a=pool[Math.floor(Math.random()*pool.length)];if(!a)break;
   if(ped&&a.walk&&Math.random()<.5)a=CityPedestrians.reverse(a);
   const f=ped?clamp(((P.x-a.x)*a.dx+(P.z-a.z)*a.dz+(Math.random()-.5)*120)/a.len,.06,.94):Math.random()*.65+.15;
   const off=walkOff(a,ped,agent.side),x=a.x+a.dx*a.len*f-a.dz*off,z=a.z+a.dz*a.len*f+a.dx*off,dist=Math.hypot(x-P.x,z-P.z);
   if(dist<(ped?13:18)||ped&&dist>115||!boxFree(x,z,ped?.4:1.4)||ped&&(npcCarBlocked({x,z})||pedAgents.some(o=>o!==agent&&o.g.visible&&!o.g.userData.combatDown&&Math.hypot(o.g.position.x-x,o.g.position.z-z)<1.5)))continue;
   if(ped)CityCombat.reset(agent.g);agent.a=a;agent.t=f*a.len;agent.g.position.set(x,gh(x,z),z);agent.g.rotation.y=roadHeading(a);agent.g.visible=true;agent.blockedFor=0;return
  }
  agent.g.visible=false;agent.a=null;
 }
 function advancePedestrian(a,dt){
  const q=a.a,off=walkOff(q,true,a.side),next=Math.min(q.len,a.t+a.speed*dt),
        x=q.x+q.dx*next-q.dz*off,z=q.z+q.dz*next+q.dx*off;
  const pos=a.g.position,oldX=pos.x,oldZ=pos.z;
  if(a.g.userData.combatHit>0){a.g.userData.combatHit=Math.max(0,a.g.userData.combatHit-dt);a.g.rotation.z=.12*Math.sin(Math.PI*a.g.userData.combatHit/.23);}
  else if(a.g.rotation.z)a.g.rotation.z=0;
  // Every pose is constrained by actual cars. Walking blends into idle
  // while waiting, instead of cycling feet in place or clipping the vehicle.
  const animate=(distance)=>{
   if(a.mesh&&a.asset){
    const limit=(a.asset.walkRadius+(a.detailed?.012:0))*a.size+.015;
    let clearance=limit;
    for(const poly of nearbyVehiclePolygons(pos.x,pos.z,limit))clearance=Math.min(clearance,CityPhysics.distanceToPolygon(pos,poly));
    for(const o of pedAgents)if(o!==a&&o.g.visible&&!o.g.userData.combatDown)clearance=Math.min(clearance,Math.hypot(o.g.position.x-pos.x,o.g.position.z-pos.z)-(o.g.userData.citizenRadius??.33));
    if(typeof mode!=='undefined'&&mode==='walk'&&Math.abs(P.y-pos.y)<1.6)clearance=Math.min(clearance,Math.hypot(P.x-pos.x,P.z-pos.z)-walkVehicleRadius());
    CityPedestrians.animate(a,dt,distance,clearance);
   }else if(!a.staticPose)anim(a.g,distance?t*7+a.phase:0,distance?.6:0);
  };
  if(npcCarBlocked(pos)){
   const safe=CityPhysics.separateWalker(pos,.35,NPC_RADIUS,(p,r)=>collideCity(p,r),(p,r)=>nearbyVehiclePolygons(p.x,p.z,r),null);
   if(safe)pos.set(safe.x,gh(safe.x,safe.z),safe.z);
   else{a.g.visible=false;a.a=null;return}
  }
  // Limit the actual world movement, including a gradual lateral change when
  // rounding corners/turning back, so no NPC jumps between route segments.
  const len=Math.hypot(x-pos.x,z-pos.z),step=Math.min(1,a.speed*dt/Math.max(len,.00001)),target={x:pos.x+(x-pos.x)*step,z:pos.z+(z-pos.z)*step,yaw:0};
  const body=a.g.userData.citizenRadius??.33;
  const occupied=p=>{
   if(typeof pedAgents!=='undefined'&&pedAgents.some(o=>o!==a&&o.g.visible&&!o.g.userData.combatDown&&Math.hypot(o.g.position.x-p.x,o.g.position.z-p.z)<body+(o.g.userData.citizenRadius??.33)&&Math.abs(o.g.position.y-gh(p.x,p.z))<1.6))return true;
   if(typeof mode==='undefined'||mode!=='walk'||Math.hypot(P.x-p.x,P.z-p.z)>body+walkVehicleRadius()+.08||Math.abs(P.y-gh(p.x,p.z))>=1.6)return false;
   const poly=citizenBodyPolygon(a.g,p.x,p.z);
   return !!CityPhysics.walkerContact(P,pa,walkVehicleRadius(),poly);
  };
  const safe=CityPhysics.sweep({x:pos.x,z:pos.z,yaw:0},target,p=>npcCarBlocked(p)||!boxFree(p.x,p.z,.35)||occupied(p),0);
  pos.set(safe.x,gh(safe.x,safe.z),safe.z);
  const moved=Math.hypot(pos.x-oldX,pos.z-oldZ);
  a.t=clamp((pos.x-q.x)*q.dx+(pos.z-q.z)*q.dz,0,q.len);
  a.blockedFor=safe.hit&&moved<a.speed*dt*.2?(a.blockedFor||0)+dt:0;
  if(moved>.0001&&!safe.hit){
   const angle=Math.atan2(pos.x-oldX,pos.z-oldZ),d=Math.atan2(Math.sin(angle-a.g.rotation.y),Math.cos(angle-a.g.rotation.y));a.g.rotation.y+=d*Math.min(1,dt*9);
  }
  animate(moved);
  const waiting=a.blockedFor>(npcCarBlocked(target)?7:2.5);
  if(a.t>=q.len-.035&&Math.hypot(pos.x-x,pos.z-z)<.08||waiting){
   const reverse=waiting;
   if(a.mesh){
    const n=reverse?CityPedestrians.reverse(q):(pedNetwork?.next(q,(x,z)=>boxFree(x,z,.35))||CityPedestrians.reverse(q));
    if(!q.walk&&q.dx*n.dx+q.dz*n.dz<-.98)a.side=-a.side;
    a.a=n;a.t=reverse?q.len-a.t:0;a.blockedFor=0;
   }else if(a.t>=q.len-.035)recycle(a,true);
  }
 }
 window.realCityTick=function(dt){
  if(!running)return;if(streetTraffic){
   const now=performance.now()/1000;if(policeCarDisabled){policeCarDisabled=false;defeat?.trigger(now);}defeat?.update(now);const obstacles=trafficObstacles();
   if(!window.cityDefeated&&police?.update(P,obstacles,now,mode==='car')==='escaped'){escapeUntil=now+4;$('policeEscape').hidden=false;}
   if(escapeUntil&&now>=escapeUntil){escapeUntil=0;$('policeEscape').hidden=true;}
   streetTraffic.update(dt,obstacles);if(!window.cityDefeated)updatePendingTraffic(dt);generated?.signals?.update(streetTraffic.time());trafficView.update(P,gh,streetTraffic.alpha(),generated?.flatTrafficHeight);policeLights?.update(P,gh,streetTraffic.alpha(),now);
   if(police){const q=police.status(now,false),txt=q.phase==='dispatch'?'POLITSIYA · '+q.remaining+' s':q.phase==='chase'?'POLITSIYA · QUVLASH':'';if(txt!==policeText){policeText=txt;$('policeStatus').textContent=txt;$('policeStatus').hidden=!txt;}}
  }taxiTick(dt);if(procedural&&generated){generated.tick(dt,P);if(autoDay){dayClock+=dt;if(dayClock>(generated.layout.raw.lighting.dayMinutes||4)*30)setNight(!night);}}updateChunks();streetClock+=dt;if(streetClock>.45){streetClock=0;nearSegments=[];nearWalkSegments=procedural&&generated?pedRoutes.filter(q=>Math.hypot((q.x+q.x1)/2-P.x,(q.z+q.z1)/2-P.z)<240):[];for(const id of visibleChunks){const ch=chunks.get(id);if(ch)nearSegments.push(...ch.roads.filter(q=>q.k<=2&&Math.hypot((q.x+q.x1)/2-P.x,(q.z+q.z1)/2-P.z)<240))}const r=closestRoad(P.x,P.z);$('street').textContent=(r?.a.name||mapTitle)+'  •  '+(mode==='car'&&cur?.approx?'o‘xshash 3D kuzov':'Erkin sayohat');}
  for(const [arr,ped] of [[traffic,false],[pedAgents,true]])for(const a of arr){
   if(ped&&a.g.userData.combatDown){
    if(!CityCombat.advanceDown(a.g,dt))continue;
    CityCombat.reset(a.g);a.g.visible=false;a.a=null;
   }
   if(!a.a||(!ped&&a.t>a.a.len-1)||Math.hypot(a.g.position.x-P.x,a.g.position.z-P.z)>(ped?160:250)){recycle(a,ped);if(!a.a)continue}
   if(ped){CityPedestrians.detail(THREE,a,window.cityQualityProfile?.().ped||($('quality').value==='sharp'?'low':$('quality').value),Math.hypot(a.g.position.x-P.x,a.g.position.z-P.z));advancePedestrian(a,dt);continue;}
   const q=a.a,off=walkOff(q,ped,a.side);let x=q.x+q.dx*a.t-q.dz*off,z=q.z+q.dz*a.t+q.dx*off;const blocked=!boxFree(x,z,ped?.35:1.4)||(!ped&&(Math.hypot(x-P.x,z-P.z)<5||cars.some(c=>Math.hypot(x-c.g.position.x,z-c.g.position.z)<4)));
   if(blocked){recycle(a,ped);continue}a.t+=a.speed*dt;a.g.position.set(x,gh(x,z)+(ped&&a.staticPose?Math.abs(Math.sin(t*5+a.phase))*.025:0),z);a.g.rotation.y=roadHeading(q);if(ped&&!a.staticPose)anim(a.g,t*7+a.phase,.6);
  }
  tickShadows();
 };
 function buildMini(){
  const c=document.createElement('canvas');c.width=c.height=1024;const g=c.getContext('2d'),b=data.bounds,s=960/Math.max(b[2]-b[0],b[3]-b[1]),ox=(1024-(b[2]-b[0])*s)/2-b[0]*s,oz=(1024-(b[3]-b[1])*s)/2-b[1]*s;
  g.fillStyle='#182d2e';g.fillRect(0,0,1024,1024);const path=ps=>{g.beginPath();g.moveTo(ox+ps[0]*s,oz+ps[1]*s);for(let i=2;i<ps.length;i+=2)g.lineTo(ox+ps[i]*s,oz+ps[i+1]*s)};
  g.fillStyle='#334b3b';path(data.boundary);g.closePath();g.fill();g.strokeStyle='#7b9a83';g.lineWidth=1.8;g.stroke();
  for(const [k,ps] of data.areas){g.fillStyle=k===0?'#356478':'#496745';path(ps);g.closePath();g.fill()}
  g.fillStyle='#697270';for(const [,h,ps] of data.buildings){path(ps);g.closePath();g.fill()}
  for(const [k,w,name,ps] of data.roads){g.strokeStyle=k===0?'#d9b86e':k===1?'#b2b6b2':'#728183';g.lineWidth=Math.max(k<=1?1.3:.6,w*s);path(ps);g.stroke()}
  for(const [n,x,z] of data.landmarks){g.fillStyle='#f7c52b';g.beginPath();g.arc(ox+x*s,oz+z*s,4,0,Math.PI*2);g.fill();g.font='14px sans-serif';g.fillText(n,ox+x*s+6,oz+z*s)}
  miniCanvas={c,s,ox,oz};
 }
 minimap=function(){
  if(MAPM!==2||!miniCanvas){oldMini();return}const c=$('mm'),size=big?1024:240;if(c.width!==size)c.width=c.height=size;mm.clearRect(0,0,size,size);mm.fillStyle='#172d30';mm.fillRect(0,0,size,size);
  const a=miniCanvas,px=a.ox+P.x*a.s,pz=a.oz+P.z*a.s;let x,y,scale;
  if(big){mm.drawImage(a.c,0,0,size,size);x=px/1024*size;y=pz/1024*size;scale=a.s*size/1024;}
  else{scale=size/250;x=y=size/2;const path=ps=>{mm.beginPath();mm.moveTo(x+(ps[0]-P.x)*scale,y+(ps[1]-P.z)*scale);for(let i=2;i<ps.length;i+=2)mm.lineTo(x+(ps[i]-P.x)*scale,y+(ps[i+1]-P.z)*scale)};
   mm.fillStyle='#334b3b';mm.fillRect(0,0,size,size);
   for(const id of visibleChunks){const ch=chunks.get(id);if(!ch)continue;for(const a of ch.areas){mm.fillStyle=a.kind===0?'#32657c':'#48623b';path(a.ps);mm.closePath();mm.fill()}for(const b of ch.buildings){if(Math.abs(b.cx-P.x)>170||Math.abs(b.cz-P.z)>170)continue;mm.fillStyle='#667676';path(b.ps);mm.closePath();mm.fill()}}
   for(const id of visibleChunks){const ch=chunks.get(id);if(!ch)continue;for(const q of ch.roads){mm.strokeStyle=q.k===0?'#c7b574':q.k===1?'#b5baba':q.k===4?'#687d70':'#829095';mm.lineWidth=Math.max(1,q.w*scale);mm.lineCap='round';mm.beginPath();mm.moveTo(x+(q.x-P.x)*scale,y+(q.z-P.z)*scale);mm.lineTo(x+(q.x1-P.x)*scale,y+(q.z1-P.z)*scale);mm.stroke()}}
  }
  for(const c of cars){if(!c.g.visible)continue;const u=x+(c.g.position.x-P.x)*scale,v=y+(c.g.position.z-P.z)*scale;if(u>3&&u<size-3&&v>3&&v<size-3){mm.fillStyle='#8fe6cf';mm.beginPath();mm.arc(u,v,big?3:4,0,Math.PI*2);mm.fill()}}
  if(police)for(const a of police.patrols){const u=x+(a.p.x-P.x)*scale,v=y+(a.p.z-P.z)*scale;if(u>3&&u<size-3&&v>3&&v<size-3){mm.fillStyle=a.pursuit?'#ff414d':'#63aaff';mm.beginPath();mm.arc(u,v,big?3.5:4,0,Math.PI*2);mm.fill();}}
  window.CityTaxi?.drawMap(mm,taxi,P,x,y,scale,size,big);
  window.CityMultiplayer?.drawMap(mm,P,x,y,scale,size,big);
  mm.save();mm.translate(x,y);mm.rotate(-(mode==='car'?cur.h:pa)+Math.PI);mm.fillStyle='#f7c52b';mm.strokeStyle='#14222c';mm.lineWidth=1.5;mm.beginPath();mm.moveTo(0,-11);mm.lineTo(7,7);mm.lineTo(0,4);mm.lineTo(-7,7);mm.closePath();mm.fill();mm.stroke();mm.restore();
  mm.fillStyle='white';mm.font='bold 13px sans-serif';mm.fillText('N',size/2-5,17);if(big){mm.font='bold 18px sans-serif';mm.fillText(mapTitle.toUpperCase()+(procedural?' • JSON':' • OSM'),16,30)}
 };
 let cameraMode='';const originalUpdate=update;
 const oldToggle=toggleCar;
 let pendingTraffic=null;
 const TRAFFIC_REACH=2.6;
 function trafficDistance(a,max=TRAFFIC_REACH){
  if(a.taken||a.type.id==='police')return Infinity;
  const pose=CityTraffic.renderPose(a,streetTraffic.alpha()),shape=a.damageFootprint||trafficAssets.get(a.type.id)?.footprint||CityPhysics.rectangle(a.type.W,a.type.L);
  if(Math.hypot(P.x-pose.x,P.z-pose.z)>CityPhysics.shapeRadius(shape)+max||Math.abs(P.y-gh(pose.x,pose.z))>1.8)return Infinity;
  return CityPhysics.distanceToPolygon(P,CityPhysics.transform(shape,pose.x,pose.z,pose.yaw));
 }
 function trafficCandidate(){
  if(!streetTraffic||!procedural||mode!=='walk'||big)return null;
  const parked=nearCar();let d=parked?Math.min(TRAFFIC_REACH,CityPhysics.distanceToPolygon(P,CityPhysics.carPolygon(parked,THREE))):TRAFFIC_REACH,best=null;
  for(const a of streetTraffic.agents){const gap=trafficDistance(a);if(gap<d){d=gap;best=a;}}
  return best;
 }
 function cancelTrafficEntry(){
  if(pendingTraffic)streetTraffic.cancelStop(pendingTraffic.agent);
  pendingTraffic=null;
 }
 function resetEntryCamera(before){if(MAPM===2&&mode!==before){yaw=mode==='car'?cur.h:pa;pit=.30;lastLook=performance.now();cameraMode='';}}
 function boardPosition(c,side){
  const local=window.CityAnimations.doorLocation(THREE,c,side),world=c.g.localToWorld(local);world.y=gh(world.x,world.z);return world;
 }
 function clearBoarding(){
  if(boarding){window.CityAnimations?.closeDoors(THREE,boarding.car);window.CityAnimations?.fadeAvatar(me,1);}
  boarding=null;window.cityBoardingBusy=false;window.cityBoardPose=null;
 }
 const boardAngle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
 function beginBoarding(c,enter,done){
  if(!window.CityAnimations||!c?.g)return false;
  if(boarding||taxiMotion||window.cityDefeated||Math.abs(c.speed)>.85||window.CityVehicleJump?.airborne(c))return false;
  if(enter&&P.y>gh(P.x,P.z)+.10){toast('Yerga tushgach mashinaga mining');return false;}
  window.CityAnimations.restoreSuspension(c);c.speed=0;
  const from=P.clone(),local=c.g.worldToLocal(from.clone()),preferred=enter?(local.x<0?-1:1):(c.cityEntrySide||1);
  let side=preferred,door=null,points=null,length=0;
  const clear=(a,b)=>{const n=Math.max(2,Math.ceil(a.distanceTo(b)/.12));for(let i=1;i<=n;i++){const t=i/n;if(walkingBlocked({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}))return false;}return true;};
  for(const candidate of [preferred,-preferred]){
   const q=boardPosition(c,candidate);if(walkingBlocked(q))continue;
   if(!enter){side=candidate;door=q;points=[q];break;}
   if(clear(from,q)){side=candidate;door=q;points=[from,q];break;}
   const mid=c.g.localToWorld(new THREE.Vector3(candidate*(c.m.W/2+.65),0,local.z));mid.y=gh(mid.x,mid.z);
   if(!walkingBlocked(mid)&&clear(from,mid)&&clear(mid,q)){side=candidate;door=q;points=[from,mid,q];break;}
  }
  if(!door){toast(enter?'Eshik yonida joy yo‘q':'Mashinadan tushish uchun joy yo‘q');return false;}
  // Ground-level, distance-based approach. A long approach takes longer
  // instead of teleporting the avatar to the side of the car.
  const segments=[];for(let k=1;k<points.length;k++){const a=points[k-1],b=points[k],len=Math.hypot(b.x-a.x,b.z-a.z);segments.push({a,b,len,start:length});length+=len;}
  const approach=enter?Math.max(.12,length/2.55):0,face=c.h-side*Math.PI/2,outFace=c.h+side*Math.PI/2;
  // Closed, tinted cars have no shared rig for physically opening every door.
  // Keep the avatar on the ground and use a short, simple transfer instead.
  const focus=(enter?from:c.g.position).clone();focus.y+=enter?1.6:1.1;
  boarding={car:c,enter,from,door,side,segments,length,approach,face,outFace,t:0,switched:false,done,focus,camYaw:yaw,camPit:pit};
  window.cityBoardingBusy=true;window.cityBoardPose={crouch:0,reach:0};window.cityResetTouch?.();for(const k in K)K[k]=0;
  $('hint').style.display='none';return true;
 }
 function boardCamera(a,dt){
  if(MAPM!==2)return;
  const t=a.t,transition=a.enter?a.approach+.26:.10,blend=window.CityAnimations.smooth((t-transition)/.60);
  const targetYaw=a.enter?a.car.h:a.outFace;
  yaw=boardAngle(a.camYaw,targetYaw,blend);pit=a.camPit+(.30-a.camPit)*blend;
  const entered=a.enter?blend:1-blend;
  const from=a.enter?(a.switched?a.door:P):a.door;
  const target=from.clone();target.y+=1.6;
  const carTarget=a.car.g.position.clone();carTarget.y+=1.1;target.lerp(carTarget,entered);
  a.focus.lerp(target,1-Math.exp(-dt*12));
  const anchor=mode==='car'?a.car.g.position:P,home=typeof generated!=='undefined'?generated?.home:null,base=(5.8+(8.5-5.8)*entered)*(window.CitySettings?.distance()??1),cp=home?.cameraProfile(anchor,mode==='car',base,pit,1.6)||{dist:base,elev:clamp(pit,.13,.82),indoor:false};
  if(cp.indoor)a.focus.y=Math.min(a.focus.y,anchor.y+cp.hg);const d=cp.dist,elev=cp.elev,desired=new THREE.Vector3(a.focus.x-Math.sin(yaw)*Math.cos(elev)*d,a.focus.y+Math.sin(elev)*d,a.focus.z-Math.cos(yaw)*Math.cos(elev)*d);home?.limitCamera(anchor,desired);
  const probe=new THREE.Vector3(),safe=desired.clone();
  for(let f=.15;f<=1;f+=.05){probe.lerpVectors(a.focus,desired,f);if(collideCity(probe,.24)){safe.lerpVectors(a.focus,desired,Math.max(.16,f-.06));break;}}
  safe.y=Math.max(safe.y,gh(safe.x,safe.z)+.8);cam.position.lerp(safe,1-Math.exp(-dt*12));home?.limitCamera(anchor,cam.position);cam.lookAt(a.focus);cameraMode=mode;
 }
 function finishBoarding(a){
  clearBoarding();for(const k in K)K[k]=0;window.cityResetTouch?.();cameraMode=mode;lastLook=performance.now();
  if(mode==='walk'){me.position.copy(P);me.rotation.y=pa;me.visible=true;}
 }
 function boardingTick(dt){
  const a=boarding;if(!a)return;const c=a.car,ease=window.CityAnimations.smooth;
  if(window.cityDefeated){clearBoarding();return;}
  a.t+=dt;const t=a.t;c.speed=0;
  if(a.enter){
   const phase=t-a.approach;
   if(phase<0){
    const distance=ease(t/a.approach)*a.length;
    const seg=a.segments.find(s=>distance<=s.start+s.len)||a.segments.at(-1);
    if(seg){const q=seg.a.clone().lerp(seg.b,seg.len>1e-5?clamp((distance-seg.start)/seg.len,0,1):1);q.y=gh(q.x,q.z);if(walkingBlocked(q)){toast('Yo‘l to‘sildi');finishBoarding(a);return;}P.copy(q);me.position.copy(P);const direction=Math.atan2(seg.b.x-seg.a.x,seg.b.z-seg.a.z);pa=boardAngle(pa,direction,1-Math.exp(-dt*9));me.rotation.y=pa;}
   }else if(!a.switched){
    P.copy(a.door);me.position.copy(P);pa=boardAngle(pa,a.face,1-Math.exp(-dt*9));me.rotation.y=pa;
    window.CityAnimations.fadeAvatar(me,1-ease((phase-.07)/.27));
    if(phase>=.34){oldToggle(c);if(mode==='car'){c.cityEntrySide=a.side;P.copy(c.g.position);a.switched=true;window.CityAnimations.fadeAvatar(me,1);a.done?.();}else{finishBoarding(a);return;}}
   }
   boardCamera(a,dt);if(t>=a.approach+.94)finishBoarding(a);
  }else{
   if(t>=.12&&!a.switched){
    // Exit at the prechecked door position. There is no visible motion
    // from the roof or through the body, and no fake moving door meshes.
    oldToggle(null,a.door);if(mode!=='walk'){finishBoarding(a);return;}
    a.switched=true;pa=a.outFace;me.position.copy(P);me.rotation.y=pa;window.CityAnimations.fadeAvatar(me,0);
   }
   if(a.switched){me.position.copy(P);me.rotation.y=pa;window.CityAnimations.fadeAvatar(me,ease((t-.12)/.30));}
   boardCamera(a,dt);if(t>=.78)finishBoarding(a);
  }
 }

 function boardTraffic(a){
  if(a.taken||a.speed>.25||trafficDistance(a)>TRAFFIC_REACH)return false;
  const pose=CityTraffic.renderPose(a,streetTraffic.alpha()),asset=trafficAssets.get(a.type.id);
  if(!asset)return false;
  const c=CityTraffic.createDriveable(THREE,asset,a,pose,gh);
  if(!streetTraffic.take(a))return false;
  pendingTraffic=null;city.add(c.g);cars.push(c);
  const before=mode;
  if(window.CityAnimations){c.cityPendingTheft=true;beginBoarding(c,true,()=>{c.cityPendingTheft=false;window.cityPoliceReport?.('theft');});}
  else{oldToggle(c);P.copy(c.g.position);resetEntryCamera(before);if(mode==='car')window.cityPoliceReport?.('theft');}
  // Remove the instance immediately; the new driveable occupies the same spot.
  trafficView.update(P,gh,streetTraffic.alpha());
  return true;
 }
 function updatePendingTraffic(dt){
  if(!pendingTraffic)return;
  const a=pendingTraffic.agent;pendingTraffic.elapsed+=dt;
  if(mode!=='walk'||big||pendingTraffic.elapsed>7||trafficDistance(a,8)>8){cancelTrafficEntry();return;}
  if(a.speed<=.25&&trafficDistance(a)<=TRAFFIC_REACH)boardTraffic(a);
 }
 toggleCar=function(){
  if(window.cityDefeated||boarding||taxiMotion||MAPM===2&&big)return;
  if(MAPM===2&&procedural&&mode==='walk'&&streetTraffic){
   if(pendingTraffic){const a=pendingTraffic.agent;if(a.speed<=.25)boardTraffic(a);return;}
   const a=trafficCandidate();
   if(a){if(a.speed<=.25&&boardTraffic(a))return;
    if(streetTraffic.requestStop(a)){pendingTraffic={agent:a,elapsed:0};toast(a.type.label+' to‘xtayapti');return;}
   }
  }
  cancelTrafficEntry();const before=mode;
  const car=mode==='car'?cur:nearCar();if(car&&window.CityAnimations){if(Math.abs(car.speed)>.85||window.CityVehicleJump?.airborne(car)){toast('Avval avtomobilni to‘xtating');return;}beginBoarding(car,mode==='walk',()=>{if(car.cityPendingTheft){car.cityPendingTheft=false;window.cityPoliceReport?.('theft');}});return;}
  oldToggle();resetEntryCamera(before);
 }
 // Ignore the initial synthetic event after pointer lock is established.
 const oldLook=look;look=function(dx,dy){if(Math.abs(dx)>120||Math.abs(dy)>120)return;oldLook(dx,dy);}

 update=function(dt){homeServices?.tick();if(window.cityDefeated)return;if(procedural&&generated?.home)generated.home.tick(dt,{player:P,walking:mode==='walk',vehicle:mode==='car'?cur:null,cars});if(boarding){boardingTick(dt);return;}if(taxiMotion){if(cur)cur.speed=0;return;}const before=photo&&started?P.clone():null;originalUpdate(dt);if(MAPM!==2)return;
  if(photo&&before){const moving=mode==='car'?cur.g.position:P;if(photoBlocked(moving.x,moving.z)&&!photoBlocked(before.x,before.z)){
    moving.x=before.x;moving.z=before.z;moving.y=gh(moving.x,moving.z);if(mode==='car'){cur.speed*=.26;P.copy(moving)}else me.position.copy(P);
  }}

  if(mode==='walk'&&!big&&procedural&&streetTraffic){
   const a=pendingTraffic?.agent||trafficCandidate();
   if(a){const h=$('hint');h.style.display='block';h.textContent=pendingTraffic?(a.speed>.25?a.type.label+' — to‘xtayapti…':a.type.label+' — yaqinlashing'):(M?'KIRISH':'E')+' — '+a.type.label+(a.speed>.25?'ni to‘xtatish':'ga chiqish');}
  }
  if(window.cityCombatCamera?.(dt)){generated?.home?.limitCamera(P,cam.position);return;}
  const tp=mode==='car'?cur.g.position:P,driving=mode==='car',baseDist=(driving?8.5:5.8)*(window.CitySettings?.distance()??1),baseHg=driving?1.1:1.6,home=generated?.home,profile=home?.cameraProfile(tp,driving,baseDist,pit,baseHg)||{dist:baseDist,elev:clamp(pit,.13,.82),hg:baseHg,indoor:false},hg=profile.hg,dist=profile.dist,elev=profile.elev;
  const ground=driving?tp.y:gh(tp.x,tp.z),cameraY=driving?tp.y:ground+(tp.y-ground)*.28;
  const target=new THREE.Vector3(tp.x,cameraY+hg,tp.z),desired=new THREE.Vector3(tp.x-Math.sin(yaw)*Math.cos(elev)*dist,cameraY+hg+Math.sin(elev)*dist,tp.z-Math.cos(yaw)*Math.cos(elev)*dist);home?.limitCamera(tp,desired);
  // Don't move a third-person camera through buildings or parked cars.
  const test=new THREE.Vector3(),safe=desired.clone();
  for(let f=.15;f<=1;f+=.05){test.lerpVectors(target,desired,f);const probe={x:test.x,z:test.z};const blocked=collideCity(probe,.24)||(photo&&heightAt(surfaceH,test.x,test.z)>test.y-.18)||test.y<gh(test.x,test.z)+2.1&&cars.some(c=>c.g.visible&&c!==cur&&Math.hypot(test.x-c.g.position.x,test.z-c.g.position.z)<c.m.L/2+.4&&CityPhysics.circleContact(test,.24,CityPhysics.carPolygon(c,THREE)));if(blocked){safe.lerpVectors(target,desired,Math.max(.16,f-.06));break}}
  if(photo||procedural)safe.y=Math.max(safe.y,gh(safe.x,safe.z)+.8);if(cameraMode!==mode){cam.position.copy(safe);cameraMode=mode;}else{cam.position.lerp(safe,1-Math.exp(-dt*15));}home?.limitCamera(tp,cam.position);
  if(profile.indoor){const ray=cam.position.clone();for(let f=.12;f<=1;f+=.06){const q=target.clone().lerp(ray,f);if(collideCity(q,.20)){cam.position.lerpVectors(target,ray,Math.max(.10,f-.07));break;}}}cam.lookAt(target);
 };
 addEventListener('keydown',()=>{if(AC?.state==='suspended')AC.resume().catch(()=>{})});addEventListener('pointerdown',()=>{if(AC?.state==='suspended')AC.resume().catch(()=>{})});
 function toggleMap(force=false){if(!started||MAPM!==2||window.cityDefeated&&!force)return;big=!big;document.body.classList.toggle('mapbig',big);$('mapToggle').textContent=big?(M?'YOPISH':'M · YOPISH'):(M?'XARITA':'M · XARITA');if(big)window.cityResetTouch?.();minimap();if(big&&document.pointerLockElement)document.exitPointerLock()}
 $('mapToggle').onclick=()=>toggleMap();addEventListener('keydown',e=>{if(e.code==='KeyM'&&!e.repeat)toggleMap()});
 // Prevent input while expanded map is open.
 addEventListener('keydown',e=>{if(big&&e.code!=='KeyM')K[e.code]=0});
 async function prepare(){
  if(ready)return;if(procedural){display('RIVERSIDE CITY','JSON xaritadan 3D shahar qurilmoqda...',12);await sleep();generated=await CityIntegration.create({THREE,quality:($('quality').value==='sharp'?'low':$('quality').value)});data=generated.data;mapTitle=generated.layout.raw.name||'Riverside City';}else data=await getJSON('assets/map/'+(photo?'helsinki':'guliston')+'.json');
  if(photo){display('HELSINKI 6.0 LITE','Haqiqiy shahar geometriyasi va balandliklari...',14);const [tiles,g,h]=await Promise.all([getJSON(ROOT+'tiles.json'),getHeight(ROOT+'ground.bin'),getHeight(ROOT+'surface.bin')]);photoTiles=tiles;groundH=new Int16Array(g);surfaceH=new Int16Array(h);if(groundH.length!==HN*HN||surfaceH.length!==HN*HN)throw Error('Balandlik xaritasi noto‘g‘ri');}
  indexMap();buildMini();env();R.toneMappingExposure=1.0;
  const all=[...new Set([...cars.map(c=>carFiles[c.m.n]).filter(Boolean),...(procedural?[]:extraNames)])];let n=0;for(let i=0;i<all.length;i+=4){await Promise.all(all.slice(i,i+4).map(parseModel));n=Math.min(i+4,all.length);display(mapTitle+(procedural?' 10.1':' 6.0 LITE'),'3D modellar: '+n+' / '+all.length,20+70*n/all.length)}
  display(mapTitle+' 10.1','Yuradigan 3D odamlar tayyorlanmoqda...',84);
  const citizens=CityPedestrians.load(THREE,undefined,!!window.CityMultiplayer?.joining());
  if(procedural){
   display(mapTitle+' 10.1','Trafik, avtomobillar va 3D piyodalar yuklanmoqda...',91);
   const [trafficModels,newCars,people,policeModel]=await Promise.all([CityTraffic.load(THREE),CityGarage.load(THREE),citizens,CityPolice.load(THREE)]);trafficModels.set(CityPolice.TYPE.id,policeModel);
   pedAssets=people;
   trafficAssets=trafficModels;
   for(const c of newCars){c.g.visible=false;scene.add(c.g);cars.push(c);}
  }
  if(!procedural)pedAssets=await citizens;
  attachCars();ready=true;
 }
 function hideOldCity(){
  const keep=new Set([me,sky,sunBall,...cars.map(c=>c.g),...peds.map(p=>p.g),...npcs.map(p=>p.g)]);
  for(const o of scene.children){if(o.isLight||o===sun.target||o===hl.target||keep.has(o))continue;o.visible=false}
  peds.forEach(p=>p.g.visible=false);npcs.forEach(p=>p.g.visible=false);
 }
 async function startReal(usePhoto=false){
  if(loading||started)return;procedural=usePhoto==='json';startingCarName=$('driverCar')?.value||window.CityEconomy?.FREE||'Ford Mustang Shelby GT500';if(window.CityEconomy&&!window.CityEconomy.owns(startingCarName))startingCarName=window.CityEconomy.FREE;photo=usePhoto===true;window.cityPhotoMode=photo;mapTitle=procedural?'Riverside City':photo?'Helsinki':'Guliston';loading=true;window.cityLoading=true;$('go').disabled=$('go2').disabled=$('goGul').disabled=$('goHel').disabled=true;display(mapTitle+(procedural?' 10.1':' 6.0 LITE'),'Mahalliy xarita o‘qilmoqda...',8);
  try{
   await prepare();await combatAssets;display(mapTitle+(procedural?' 10.1':' 6.0 LITE'),'Shahar va boshqaruv tayyorlanmoqda...',93);await sleep();
   hideOldCity();city=new THREE.Group();scene.add(city);if(procedural){window.cityBridgeLayout=generated.layout;window.citySkidMarks=CityDrift.createMarks(THREE);city.add(window.citySkidMarks.mesh);city.add(generated.group);generated.setNight(night);try{winter=window.CityWinter?.create(THREE,scene,R,generated,sky,sun,gh)||null;}catch(error){console.warn('Winter renderer fallback',error);} $('dayState').hidden=false;$('autoDay').hidden=false;}else{const ground=new THREE.Mesh(new THREE.PlaneGeometry(25000,25000),photo?new THREE.MeshBasicMaterial({color:0x526776}):mats.ground);ground.rotation.x=-Math.PI/2;ground.position.y=photo?-4.8:-.02;if(ground.material.map)ground.material.map.repeat.set(2500,2500);ground.receiveShadow=true;city.add(ground);}
   oldStart();MAPM=2;const initialTime=window.CitySettings?.get('time')||'day';autoDay=procedural&&initialTime==='auto';setNight(initialTime==='night');$('autoDay').textContent=(M?'':'T · ')+(autoDay?'AUTO: ON':'AUTO: OFF');if(photo)R.shadowMap.enabled=false;window.cityBounds=data.bounds;LX=Math.max(Math.abs(data.bounds[0]),Math.abs(data.bounds[2]));LZ=Math.max(Math.abs(data.bounds[1]),Math.abs(data.bounds[3]));document.body.classList.add('realmap');document.body.classList.toggle('procedural-map',procedural);placeCars();initHomeServices();respawnPoint={x:P.x,z:P.z,heading:pa};for(const c of cars)if(c.g.visible)CityPhysics.fitCarGround(c,THREE,gh);updateChunks(true);if(photo){display('HELSINKI 6.0 LITE','Haqiqiy 3D teksturalar yuklanmoqda...',96);await Promise.all([...photoPending]);if(!chunks.get(lastChunk)?.hi&&!chunks.get(lastChunk)?.lo)throw Error('Boshlang‘ich fotomesh yuklanmadi');}initTraffic();initTaxi();initShadows();weather?.set(window.CitySettings?.get('weather')||'snow');winter?.setConditions(weather?.mode==='snow'||weather?.mode==='auto',night);tickShadows();running=true;minimap();$('info').textContent=pname+' · '+mapTitle+(procedural?' · 10.1':' 6.0 LITE');$('street').textContent=mapTitle+' markazi';scene.fog.near=procedural?180:photo?180:110;scene.fog.far=($('quality').value==='sharp'?'low':$('quality').value)==='low'?500:750;if(procedural){R.toneMappingExposure=1.08;sun.shadow.mapSize.set(M?1024:2048,M?1024:2048);R.shadowMap.needsUpdate=true;}window.cityRefreshQuality?.();$('credits').textContent=procedural?'CITY DRIVE · Original JSON xarita':photo?'© City of Helsinki 2017 · CC BY 4.0 / OSM © contributors':'© OpenStreetMap contributors · ODbL';{const logo=document.querySelector('#hud .logo');logo.innerHTML='<b>CITY</b> ';logo.append(document.createTextNode(String(mapTitle).toUpperCase()));}
   if(procedural)window.CityMultiplayer?.attach(THREE,scene,{
    car:n=>cars.find(c=>c.m.n===n&&!c.fromTraffic)?.g||cars.find(c=>c.m.n===n)?.g,
    walker:slot=>pedAssets.length?window.CityMultiplayer.appearance(THREE,pedAssets,slot):null,
    localAppearance:slot=>{
     if(!pedAssets.length)return null;
     // Use the matching full skinned rig locally, retaining the existing
     // player animation system, physics and weapon-hand pose logic.
     const actor=playerAvatar&&PM?window.CityMultiplayer.localModel(THREE,pedAssets,slot):null;
     if(actor){
      const old={avatar:playerAvatar,mixer:PM,actions:PA,visible:playerAvatar.visible};
      window.CityAnimations?.restoreAvatar(old.avatar);old.avatar.visible=false;
      me.add(actor.g);playerAvatar=actor.g;PM=actor.mixer;PA=actor.actions;
      PC='';PP=null;walkLocomotion=null;walkBlend=0;previousAir=false;landBlend=0;PL('Idle_Neutral');
      return {
       tick(){actor.shade();},
       dispose(){
        window.CityAnimations?.fadeAvatar(me,1);window.CityAnimations?.restoreAvatar(actor.g);me.remove(actor.g);actor.dispose();
        playerAvatar=old.avatar;PM=old.mixer;PA=old.actions;old.avatar.visible=old.visible;
        PC='';PP=null;walkLocomotion=null;walkBlend=0;previousAir=false;landBlend=0;PM.stopAllAction();PL('Idle_Neutral');
       }
      };
     }
     // Rare slow-load fallback: the already available baked visual uses
     // the same slot identity while the original rig finishes loading.
     const fallback=window.CityMultiplayer.appearance(THREE,pedAssets,slot);if(!fallback)return null;
     const hidden=new Map();let previous=null;
     const hideRig=()=>{for(const c of me.children)if(c!==fallback.g&&c.name!=='Equipped inventory prop'&&c.visible){if(!hidden.has(c))hidden.set(c,true);c.visible=false;}};
     hideRig();me.add(fallback.g);
     return {
      tick(dt,p){hideRig();fallback.g.visible=true;fallback.onlineMaterial.color.copy(fallback.onlineColor).multiply(fallback.asset.material.color);
       const walk=p.mode==='walk',dist=walk&&previous?Math.min(dt*9,Math.hypot(p.x-previous.x,p.z-previous.z)):0;
       previous=walk?{x:p.x,z:p.z}:null;if(walk)CityPedestrians.animate(fallback,dt,dist,walkVehicleClearance(P,.72));},
      dispose(){window.CityAnimations?.fadeAvatar(me,1);me.remove(fallback.g);fallback.baseDraw.dispose();fallback.onlineMaterial.dispose();
       if(playerAvatar)playerAvatar.visible=true;else for(const [rig,visible] of hidden)rig.visible=visible;}
     };
    }
   });
   $('loadPane').hidden=true;toast(procedural?'Riverside City · kunlik missiyalar va taksi':photo?'Helsinki 3D · haqiqiy fotomodel':'Haqiqiy Guliston xaritasi tayyor');
  }catch(e){window.CityMultiplayer?.fail();console.error(e);$('loadPane').hidden=true;$('assetStatus').textContent='Xarita ochilmadi. Eski xaritadan foydalaning.';$('go').disabled=$('go2').disabled=$('goGul').disabled=$('goHel').disabled=false}
  loading=false;window.cityLoading=false;
 }
 $('go').onclick=()=>startReal('json');$('goHel').onclick=()=>startReal(true);$('goGul').onclick=()=>startReal(false);$('go2').onclick=()=>{if(!loading&&!started)oldStart()};
 $('assetStatus').textContent='JSON xarita tayyor. Oldingi xaritalar ham saqlangan.';
 if(M){$('mapToggle').textContent='XARITA';$('autoDay').textContent='AUTO: OFF';}
 // Inventory is local to this game. Neither the owner nor visitors need
 // permissions or network services to switch and use the supplied props.
 const combat=CityCombat.create(THREE,{scene,player:me,camera:cam,canvas:cv,body:document.body,events:window,
  ui:{select:$('combatSelect'),fire:$('combatFire'),reload:$('combatReload'),hit:$('combatHit')},
  running:()=>running&&started&&!window.cityDefeated&&!window.cityEconomyPaused&&!window.cityBoardingBusy,walking:()=>mode==='walk',mapOpen:()=>big,position:()=>P,yaw:()=>yaw,
  elevation:()=>clamp(pit-.36,-.55,.58),avatar:()=>playerAvatar,audio:()=>AC,
  face:()=>{pa=yaw;me.rotation.y=pa;},
  npcs:()=>worldPedestrians(),
  onShot:()=>window.cityPoliceReport?.('shot'),
  onDown:()=>window.cityPoliceReport?.('shot'),
  cameraBlocked:q=>collideCity({x:q.x,z:q.z},.19)||q.y<gh(q.x,q.z)+.65,
  // Sample the existing static and vehicle collision world, not just the
  // projected NPC box. Prevent the arcade interaction through solid scenery.
  occluded:(from,to)=>{
   const delta=to.clone().sub(from),n=Math.ceil(delta.length()/.22);
   for(let i=1;i<n;i++){
    const f=i/n,q=from.clone().addScaledVector(delta,f),p={x:q.x,z:q.z};
    if(collideCity(p,.055)||q.y<gh(q.x,q.z)-.02)return true;
    if(q.y<gh(q.x,q.z)+2.15&&nearbyVehiclePolygons(q.x,q.z,.045).some(poly=>CityPhysics.circleContact(q,.045,poly)))return true;
   }return false;
  }
 });
 window.cityCombatTick=dt=>{if(!boarding&&!taxiMotion)combat.update(dt);};window.cityCombatCamera=dt=>combat.updateCamera(dt);
 const combatAssets=combat.load();
 const toggleAuto=()=>{if(!procedural||!started||window.cityDefeated)return;autoDay=!autoDay;dayClock=0;$('autoDay').textContent=(M?'':'T · ')+(autoDay?'AUTO: ON':'AUTO: OFF');};$('autoDay').onclick=toggleAuto;addEventListener('keydown',e=>{if(e.code==='KeyT'&&!e.repeat)toggleAuto()});
 const weatherButton=$('weatherToggle'),flashPane=$('weatherFlash');
 const weather=window.CityAnimations?.weather(THREE,scene,{quality:()=>($('quality').value==='sharp'?'low':$('quality').value),onMode:v=>{if(weatherButton){weatherButton.textContent={snow:'❄',clear:'☀',rain:'☂',storm:'ϟ',auto:'↻'}[v];weatherButton.title={snow:'Qor',clear:'Ochiq havo',rain:'Yomg‘ir',storm:'Momaqaldiroq',auto:'Avtomatik ob-havo'}[v];}}});
 const fx=window.CityEffects?.create(THREE,scene);
 weather?.set(window.CitySettings?.get('weather')||'snow');
 window.cityApplyLiveSetting=(key,value)=>{
  if(!started||!running||window.cityLoading)return;
  if(key==='weather'){if(weather?.mode!==value)weather?.set(value);}
  if(key==='time'){
   autoDay=procedural&&value==='auto';dayClock=0;
   if(value!=='auto')setNight(value==='night');
   $('autoDay').textContent=(M?'':'T · ')+(autoDay?'AUTO: ON':'AUTO: OFF');
  }
 };
 const cycleWeather=()=>{if(!weather||!started||window.cityDefeated)return;const modes=['snow','clear','rain','storm','auto'],v=modes[(modes.indexOf(weather.mode)+1)%modes.length];weather.set(v);window.CitySettings?.set('weather',v);toast(weatherButton.title);};
 weatherButton?.addEventListener('click',cycleWeather);addEventListener('keydown',e=>{if(e.code==='KeyV'&&!e.repeat)cycleWeather();});
 let lastWeather=null,onlineLastCar=null;
 window.cityAnimationFrame=dt=>{
  if(running&&procedural&&window.CityMultiplayer?.active()){
   const driving=mode==='car'&&cur,p=driving?cur.g.position:P;
   if(driving)onlineLastCar=cur;
   const personal=cars.find(c=>!c.fromTraffic&&c.m.n===startingCarName&&c.g.visible);
   const parked=c=>c&&c.g.visible&&(!driving||c!==cur)?{x:c.g.position.x,y:c.g.position.y,z:c.g.position.z,h:c.h,car:c.m.n}:null;
   window.CityMultiplayer.tick(dt,{x:p.x,y:p.y,z:p.z,h:driving?cur.h:pa,mode:driving?'car':'walk',car:driving?cur.m.n:'',speed:driving?cur.speed:0,parked:parked(personal),extraParked:onlineLastCar!==personal?parked(onlineLastCar):null});
  }
  if(playerDown){playerDown.t+=dt;me.rotation.x=-Math.PI/2*window.CityAnimations.smooth(playerDown.t/.7);me.position.y=playerDown.y+Math.sin(-me.rotation.x)*.12;}
  if(riseClock>0){riseClock=Math.max(0,riseClock-dt);window.cityRisePose=riseClock/.9;}else window.cityRisePose=0;
  const effect=weather?.tick(dt,P,cam);if(flashPane)flashPane.style.opacity=String(effect?.flash||0);
  if(effect?.actual!==lastWeather){lastWeather=effect?.actual;document.body.classList.toggle('city-rain',!!effect?.rain);document.body.classList.toggle('city-snow',!!effect?.snow);}
  fx?.tick(dt,mode==='car'?cur:null,cars,!!effect?.rain);
  if(winter&&running){const car=mode==='car'&&!boarding&&!taxiMotion&&!window.cityDefeated?cur:null;winter.tick(dt,P,cam,car,!!effect?.snow,night,car?(window.CityPopupLights?.beam(car)??1):0);}
  if(mode==='car'&&cur&&!boarding&&!taxiMotion&&!window.cityDefeated)window.CityAnimations?.suspension(THREE,cur,dt);
 };
 // Expose telemetry for local QA; all game controls still use user input.
 window.gulistonQA=()=>({ready,running,started,mode,winter:winter?.status(),car:cur?.m.n,position:[P.x,P.y,P.z],speed:cur?.speed||0,night,modelCount:models.size,modelWarnings:warnings,vehicleCount:cars.length,vehicles:cars.map(c=>c.m.n),uploadedDriveables:cars.filter(c=>c.uploaded).map(c=>({name:c.m.n,wheels:c.g.userData.wh?.sp.length||0})),visibleVehicleCount:cars.filter(c=>c.g.visible).length,trafficCount:streetTraffic?streetTraffic.activeAgents().length:traffic.length,capturedTrafficCount:cars.filter(c=>c.fromTraffic).length,vehicleDamage:cars.filter(c=>c.damage).map(c=>({name:c.m.n,health:c.damage.health,dents:c.damage.dents.length})),trafficDamage:streetTraffic?.agents.filter(a=>!a.taken&&a.damage).map(a=>({id:a.id,name:a.type.label,health:a.damage.health})),totalVehicleCount:cars.length+(streetTraffic?streetTraffic.activeAgents().length:traffic.length),trafficStats:streetTraffic?.stats(),police:police?.status(),visibleTrafficCount:trafficView?.visible()||0,pedestrianCount:pedAgents.length,visiblePedestrians:pedAgents.filter(a=>a.g.visible).length,animatedPedestrians:pedAgents.filter(a=>a.g.visible&&a.blend>.1).length,citizenModels:pedAssets.map(a=>a.id),combat:combat.stats(),stats:data?.stats,photo,procedural,cityStats:generated?.stats,photoErrors,photoTiles:photoTiles.length,loadedPhoto:[...chunks.values()].filter(ch=>ch.hi||ch.lo).length,highPhoto:[...chunks.values()].filter(ch=>ch.hi).length,groundY:gh(P.x,P.z),activeChunks:visibleChunks.size,render:R.info.render,renderQuality:window.cityRenderQuality?.(),walkOverlap:mode==='walk'&&nearbyVehiclePolygons(P.x,P.z,walkVehicleRadius()).some(poly=>!!CityPhysics.walkerContact(P,pa,walkVehicleRadius(),poly)),playerModel:!!PM,map:MAPM,camera:[cam.position.x,cam.position.y,cam.position.z],yaw,pit});
})();
