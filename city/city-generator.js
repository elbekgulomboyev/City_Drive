/* Original JSON city runtime. Uses the Three.js instance already loaded by City Drive.
   Geometry is batched by material and repeated meshes are drawn with InstancedMesh. */
(function(root){
'use strict';
const {validate,CityCollision,clamp}=root.CityCollision;
const rect=(x,z,w,d)=>[x-w/2,z-d/2,x+w/2,z-d/2,x+w/2,z+d/2,x-w/2,z+d/2];
const lerp=(a,b,t)=>a+(b-a)*t;
function rng(seed){let n=seed>>>0;return()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296);}
function generate(raw,THREE,quality='auto',treeAsset,lampAsset,signalAsset){
  const layout=validate(raw),collision=new CityCollision(layout),group=new THREE.Group();
  group.name=raw.name;const rand=rng(raw.seed||27),tiles=new Map(),instances=new Map(),meshBatches=new Map(),geos=new Map(),positions=[],facades=[],areaData=[],lightPoints=[],signalHeads=[],treePositions=[],sidewalks=[],walkRoutes=[],lampPositions=[],parkLampRequests=[];
  if(!lampAsset)throw Error("Street.Lighting modellari yuklanmagan");
  const low=quality==='low',X=raw.bounds,cell=240;
  const color=c=>new THREE.Color(c);
  const tileKey=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
  function tile(x,z){const k=tileKey(x,z);if(!tiles.has(k)){const g=new THREE.Group();g.name='city-tile '+k;group.add(g);tiles.set(k,g);}return tiles.get(k);}
  function canvas(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return c;}
  function tex(c){const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.encoding=THREE.sRGBEncoding;t.anisotropy=low?4:8;return t;}
  function noise(base,amount=14){
    return tex(canvas(256,256,(g,w,h)=>{g.fillStyle=base;g.fillRect(0,0,w,h);for(let i=0;i<17000;i++){
      const a=rand()*.12;g.fillStyle=rand()<.5?'rgba(255,255,255,'+a+')':'rgba(0,0,0,'+a+')';let k=.5+rand()*2.2;g.fillRect(rand()*w,rand()*h,k,k);
    }if(amount>20){for(let i=0;i<70;i++){g.fillStyle='rgba(30,45,30,.05)';g.beginPath();g.ellipse(rand()*w,rand()*h,4+rand()*15,2+rand()*7,0,0,Math.PI*2);g.fill();}}}));
  }
  const material=(c,opt={})=>new THREE.MeshStandardMaterial({color:c,roughness:.86,...opt});
  const mats={
    asphalt:material(0xffffff,{map:noise('#656970'),roughness:.92}), concrete:material(0xffffff,{map:noise('#c5c0b5')}),
    grass:material(0xffffff,{map:noise('#657f4a',25)}), paving:material(0xffffff,{map:tex(canvas(128,128,(g)=>{g.fillStyle='#b5aea2';g.fillRect(0,0,128,128);g.strokeStyle='#8c877d';g.lineWidth=1.4;for(let y=0;y<=128;y+=32){g.beginPath();g.moveTo(0,y);g.lineTo(128,y);g.stroke();for(let x=(y%64?16:0);x<128;x+=32){g.beginPath();g.moveTo(x,y);g.lineTo(x,y+32);g.stroke();}}}))}),
    paint:material('#e8e7db'),yellow:material('#e8b653'),steel:material('#535e66',{metalness:.58,roughness:.48}),dark:material('#26343b'),trim:material('#b1b2ad'),roof:material('#797b79'),brick:material('#987762'),wood:material('#80624a'),
    lamp:material('#cdd7df',{emissive:0x000000}),fountain:material('#c8c6b8'),signalRed:material('#c63f31',{emissive:0xaa150a,emissiveIntensity:.6}),signalGreen:material('#44a85d',{emissive:0x229944,emissiveIntensity:.6})
  };
  const glowTex=tex(canvas(64,64,(g)=>{let gr=g.createRadialGradient(32,32,1,32,32,31);gr.addColorStop(0,'rgba(255,211,126,.8)');gr.addColorStop(.35,'rgba(255,195,93,.45)');gr.addColorStop(1,'rgba(255,195,93,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);}));
  mats.glow=new THREE.MeshBasicMaterial({map:glowTex,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
  const style={
    apartment:['#d4ccbb','#797f84','#a6b5bd',.14],historic:['#c8b398','#796f63','#7795a5',.21],
    office:['#9faeb7','#657780','#a2c6d9',.07],tower:['#7895a4','#405d70','#9dc0d3',.05],
    shop:['#b3b1a9','#58636a','#91b7c8',.1],house:['#d2c1ab','#857163','#8da8b6',.22],
    warehouse:['#a4a5a0','#777d80','#b5cbd4',.22]
  };
  function facade(type){
    const [wall,frame,glass,inset]=style[type]||style.apartment;
    const glassy=type==='office'||type==='tower',dark=type==='warehouse';
    const cd=canvas(512,512,(g)=>{
      g.fillStyle=wall;g.fillRect(0,0,512,512);
      for(let i=0;i<4;i++)for(let j=0;j<4;j++){
        const x=i*128,y=j*128,p=Math.round(128*inset),v=glassy?8:20,hh=glassy?106:83;
        g.fillStyle='rgba(0,0,0,.12)';g.fillRect(x,y+121,128,7);
        g.fillStyle='rgba(255,255,255,.15)';g.fillRect(x+2,y+3,124,3);
        g.fillStyle=frame;g.fillRect(x+p-3,y+v-3,128-p*2+6,hh+6);
        let gr=g.createLinearGradient(x,y+v,x+85,y+v+hh);gr.addColorStop(0,glass);gr.addColorStop(.45,glassy?'#748d9c':'#69808b');gr.addColorStop(1,dark?'#50606a':'#344e61');g.fillStyle=gr;g.fillRect(x+p,y+v,128-p*2,hh);
        g.fillStyle='rgba(240,250,255,.18)';g.fillRect(x+p+1,y+v+3,128-p*2-2,4);
        g.fillStyle=frame;g.fillRect(x+62,y+v,4,hh);g.fillRect(x+p,y+v+hh*.55,128-p*2,glassy?2:4);
        if(type==='historic'||type==='house'){g.fillStyle='#e2d9c7';g.fillRect(x+p-5,y+v+hh+2,128-p*2+10,6);}
        if(type==='apartment'&&j%2===0){g.fillStyle='#93918a';g.fillRect(x+p-4,y+v+hh+2,128-p*2+8,8);g.strokeStyle='#777b7a';g.lineWidth=2;for(let a=x+p;a<x+128-p;a+=12){g.beginPath();g.moveTo(a,y+v+hh);g.lineTo(a,y+v+hh-19);g.stroke();}}
        if(type==='shop'){g.fillStyle=['#bf4e37','#356b83','#567653','#b6a572'][i];g.fillRect(x+3,y+6,122,10);}
      }
      for(let i=0;i<16000;i++){g.fillStyle=rand()<.5?'#00000009':'#ffffff08';g.fillRect(rand()*512,rand()*512,1+rand()*2,1+rand()*2);}
    });
    const em=canvas(512,512,(g)=>{g.fillStyle='#000';g.fillRect(0,0,512,512);for(let i=0;i<4;i++)for(let j=0;j<4;j++)if(rand()>.40){
      const x=i*128,y=j*128,p=Math.round(128*inset),v=glassy?8:20,hh=glassy?106:83;
      g.fillStyle=rand()>.45?'#e5b575':'#b8d5e0';g.fillRect(x+p+3,y+v+4,128-p*2-6,hh-8);g.fillStyle='#181d23';g.fillRect(x+62,y+v,4,hh);
    }});
    const m=material(0xffffff,{map:tex(cd),emissive:0xffffff,emissiveMap:tex(em),emissiveIntensity:0,roughness:glassy?.49:.83,metalness:glassy?.17:.02});
    facades.push(m);return m;
  }
  for(const t of Object.keys(style))mats[t]=facade(t);
  function geometry(key,make){if(!geos.has(key))geos.set(key,make());return geos.get(key);}
  const box=geometry('box',()=>new THREE.BoxGeometry(1,1,1)),pole=geometry('pole',()=>new THREE.CylinderGeometry(.5,.5,1,8)),
    dome=geometry('dome',()=>new THREE.SphereGeometry(1,12,6)),disc=geometry('disc',()=>{const g=new THREE.PlaneGeometry(1,1);g.rotateX(-Math.PI/2);return g;});
  function instance(key,geo,mat,x,y,z,sx=1,sy=1,sz=1,ry=0,tint=null,shadow=true,rx=0,rz=0){
    const id='shared|'+key;let b=instances.get(id);
    if(!b){b={geo,mat,tile:group,items:[],shadow};instances.set(id,b);}
    b.items.push([x,y,z,sx,sy,sz,ry,tint,rx,rz]);
  }
  const at=(r,t,off=0)=>[r.a.x+r.dx*t-r.dz*off,r.a.z+r.dz*t+r.dx*off];
  const h=(x,z)=>collision.heightAt(x,z);
  function batch(kind,x,z){const terrain=kind.startsWith('terrain-'),k=(terrain?'permanent':tileKey(x,z))+'|'+kind;if(!meshBatches.has(k))meshBatches.set(k,{kind:terrain?kind.slice(8):kind,tile:terrain?group:tile(x,z),p:[],uv:[]});return meshBatches.get(k);}
  function tri(kind,a,b,c,repeat=8){
    const t=batch(kind,(a[0]+b[0]+c[0])/3,(a[2]+b[2]+c[2])/3);
    t.p.push(...a,...b,...c);for(const q of [a,b,c])t.uv.push(q[0]/repeat,q[2]/repeat);
  }
  function quad(kind,a,b,c,d,repeat=8){tri(kind,a,b,c,repeat);tri(kind,a,c,d,repeat);}
  function flat(kind,x,z,w,d,y,repeat=8){quad(kind,[x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],repeat);}
  function ribbon(r,kind,start,end,width,offset=0,dy=0){
    if(end<=start)return;
    const segments=Math.max(1,Math.ceil((end-start)/8));
    for(let i=0;i<segments;i++){
      const a=start+(end-start)*i/segments,b=start+(end-start)*(i+1)/segments;
      const p=at(r,a,offset-width/2),q=at(r,b,offset-width/2),s=at(r,b,offset+width/2),u=at(r,a,offset+width/2);
      quad(kind,[p[0],h(...p)+dy,p[1]],[q[0],h(...q)+dy,q[1]],[s[0],h(...s)+dy,s[1]],[u[0],h(...u)+dy,u[1]],kind==='asphalt'?7:4);
    }
  }
  // Road network: joined crossings, curb strips, lane markings and pedestrian crossings.
  const bridgeSpans=[],curbHeight=.15,walkWidth=r=>r.bridge?2.2:3,walkRise=(t,a,b)=>curbHeight*clamp(Math.min(t-a,b-t)/2.0,0,1);
  const corners=[];
  function walkRoute(x,z,x1,z1){
    const len=Math.hypot(x1-x,z1-z);if(len<4)return;
    // Divide long paths for nearby pedestrian selection; directions alternate by side.
    const steps=Math.ceil(len/70);
    for(let i=0;i<steps;i++){const a=i/steps,b=(i+1)/steps;walkRoutes.push({x:lerp(x,x1,a),z:lerp(z,z1,a),x1:lerp(x,x1,b),z1:lerp(z,z1,b),dx:(x1-x)/len,dz:(z1-z)/len,len:len/steps,k:1,w:0,walk:true});}
  }
  function sidewalk(r,start,end,s){
    if(end<=start)return;
    const width=walkWidth(r),inner=s*r.width/2,outer=s*(r.width/2+width);
    if(s===1)sidewalks.push({r,start,end,width});
    const breaks=new Set([start,end,Math.min(end,start+2),Math.max(start,end-2)]);
    for(let t=start+8;t<end;t+=8)breaks.add(t);
    const samples=[...breaks].sort((a,b)=>a-b);
    const point=(t,off,raised)=>{const [x,z]=at(r,t,off);return [x,h(x,z)+(raised?walkRise(t,start,end):0),z];};
    for(let i=1;i<samples.length;i++){
      const a=samples[i-1],b=samples[i],p=point(a,inner,true),q=point(b,inner,true),u=point(a,outer,true),v=point(b,outer,true);
      quad('paving',p,q,v,u,2);
      quad('concrete',point(a,inner,false),point(b,inner,false),q,p,2);
      quad('concrete',u,v,point(b,outer,false),point(a,outer,false),2);
      // Light concrete strip at the curb edge: distinguishes walkway from travel lanes.
      const c=point(a,inner+s*.18,true),d=point(b,inner+s*.18,true);
      quad('concrete',[p[0],p[1]+.007,p[2]],[q[0],q[1]+.007,q[2]],[d[0],d[1]+.007,d[2]],[c[0],c[1]+.007,c[2]],2);
    }
    const off=s*(r.width/2+(r.bridge?.90:1.5)),a=at(r,start+.4,off),b=at(r,end-.4,off);
    if(s>0)walkRoute(...a,...b);else walkRoute(...b,...a);
  }
  let heightTiles=null;
  const heightCell=24;
  function walkHeightAt(x,z){
    let rise=0;
    const tile=heightTiles?.get(Math.floor(x/heightCell)+','+Math.floor(z/heightCell));
    for(const w of heightTiles?(tile?.walks||[]):sidewalks){
      const r=w.r,px=x-r.a.x,pz=z-r.a.z,t=px*r.dx+pz*r.dz,side=Math.abs(-px*r.dz+pz*r.dx);
      if(t>=w.start&&t<=w.end&&side>=r.width/2&&side<=r.width/2+w.width)rise=Math.max(rise,walkRise(t,w.start,w.end));
    }
    for(const c of heightTiles?(tile?.corners||[]):corners)if(Math.abs(x-c.x)<=c.w/2&&Math.abs(z-c.z)<=c.w/2)rise=Math.max(rise,curbHeight);
    return h(x,z)+rise;
  }
  const junctions=new Map(raw.nodes.map(n=>[n.id,{...n,half:0,edges:[]}]));
  for(const r of layout.roads)for(const id of [r.from,r.to]){const n=junctions.get(id);n.half=Math.max(n.half,r.width/2);n.edges.push(r);}
  for(const n of junctions.values()){
    const w=n.half*2;if(!w)continue;flat('asphalt',n.x,n.z,w,w,.029,7);
    for(const sideX of [-1,1])for(const sideZ of [-1,1]){
      const cx=n.x+sideX*(n.half+1.5),cz=n.z+sideZ*(n.half+1.5);
      flat('paving',cx,cz,3,3,.175,2);corners.push({x:cx,z:cz,w:3});
    }
  }
  // Preserve old spatial reservations until tree generation has completed; the original
  // FBX trees then keep exactly the same map coordinates and RNG sequence.
  function reserveOldLamp(x,z){collision.addBox(x,z,.23,.23,'old-lamp-reservation');}
  function placeLamp(type,x,z,y,yaw,scale,area){
    const proto=lampAsset.types[type],cos=Math.cos(yaw),sin=Math.sin(yaw);
    for(const part of proto.parts)instance('fbx-lamp-'+type+'-'+part.name,part.geometry,part.material,x,y,z,scale,scale,scale,yaw,null,!part.lens);
    for(const p of proto.lights){
      const lx=x+(p.x*cos+p.z*sin)*scale,lz=z+(-p.x*sin+p.z*cos)*scale,ly=y+p.y*scale;
      const size=type===2?14:8.5;
      instance('lamp-glow',disc,mats.glow,lx,walkHeightAt(lx,lz)+.032,lz,size,1,size,0,null,false);
      lightPoints.push({x:lx,y:ly-.08,z:lz,type});
    }
    // Only the real low pole/base, not the overhead lamp arm, blocks a car.
    const footprint=proto.footprint;
    const shape=footprint?.length>=3?footprint.map(([u,v])=>[u*scale,v*scale]):root.CityPhysics.rectangle(.3*scale,.3*scale);
    collision.addPolygon(root.CityPhysics.transform(shape,x,z,yaw),'lamp-'+type);
    lampPositions.push({type,x,z,y,yaw,scale,area});
  }
  function clearLamp(x,z,r=.52,bridge=false){
    if(!bridge)return !collision.blocked(x,z,r);
    // The raised bridge's outer edge is intentionally outside the walking collision envelope.
    for(const b of collision.neighbors(x,z,r))if(b.id!=='bridge-rail'&&x+r>b.x0&&x-r<b.x1&&z+r>b.z0&&z-r<b.z1)return false;
    return true;
  }
  for(const r of layout.roads){
    const start=junctions.get(r.from).half,end=r.len-junctions.get(r.to).half,w=r.width;
    ribbon(r,'asphalt',start,end,w,0,0);
    for(const s of [-1,1]){
      sidewalk(r,start,end,s);
      ribbon(r,'paint',start+1,end-1,.115,s*(w/2-.36),.014);
      for(let t=start+14;t<end-7;t+=raw.lighting.lampSpacing||38){
        const [x,z]=at(r,t,s*(w/2+1.45));reserveOldLamp(x,z);
      }
      // Pedestrian crossing at each connected intersection.
      for(const t of [start+2,end-2]){
        for(let off=-w/2+.95;off<w/2-.45;off+=1.4)ribbon(r,'paint',t-1.1,t+1.1,.72,off,.019);
      }
    }
    for(const off of (r.lanes===4?[-w/4,0,w/4]:[0])){
      if(off===0&&r.lanes===4){ribbon(r,'yellow',start+5,end-5,.12,-.16,.017);ribbon(r,'yellow',start+5,end-5,.12,.16,.017);}
      else for(let t=start+6;t<end-5;t+=11)ribbon(r,off===0?'yellow':'paint',t,Math.min(t+5,end-5),.13,off,.016);
    }
    // Deck and rails have exactly the same endpoints as the bridge road,
    // stopping before the junctions; ramp breakpoints keep every beam aligned.
    if(r.bridge){
      const yaw=Math.atan2(r.dx,r.dz),a=r.bridge.start,b=r.bridge.end;
      const breaks=[a,r.bridge.ramp,r.len-r.bridge.ramp,b].filter(t=>t>=a&&t<=b).sort((x,y)=>x-y);
      bridgeSpans.push({id:r.id,start:a,end:b,length:b-a,width:w+4.4});
      for(let k=1;k<breaks.length;k++){
        const lo=breaks[k-1],hi=breaks[k],pieces=Math.max(1,Math.ceil((hi-lo)/5));
        for(let i=0;i<pieces;i++){
          const t=lo+(hi-lo)*i/pieces,t1=lo+(hi-lo)*(i+1)/pieces,mid=(t+t1)/2,[x,z]=at(r,mid),y=h(x,z);
          const rise=h(...at(r,t1))-h(...at(r,t)),length=Math.hypot(t1-t,rise),pitch=-Math.atan2(rise,t1-t);
          instance('bridge-deck',box,mats.trim,x,y-.44,z,w+4.4,.78,length,yaw,null,true,pitch);
          for(const side of [-1,1]){
            const [u,v]=at(r,mid,side*(w/2+2.05)),gy=h(u,v)+walkRise(mid,a,b);
            instance('bridge-rail',box,mats.steel,u,gy+.99,v,.13,.15,length,yaw,null,true,pitch);
            instance('bridge-post',box,mats.steel,u,gy+.55,v,.14,1.1,.14,yaw);
            instance('bridge-rail-low',box,mats.steel,u,gy+.42,v,.10,.10,length,yaw,null,true,pitch);
          }
        }
      }
      // Piers extend below the new water surface to the riverbed.
      for(let t=r.bridge.ramp+12;t<r.len-r.bridge.ramp;t+=36){
        const [x,z]=at(r,t),bottom=-layout.riverDepth-1.5,top=h(x,z)-.35;
        instance('pier',box,mats.concrete,x,(bottom+top)/2,z,4.3,top-bottom,5.5,yaw);
      }
    }
  }
  // Install the owner's original cantilever model at every junction approach.
  // Reserve the exact ground-level pole footprint before vegetation and lamps.
  const signals=signalAsset?root.CitySignals.install(THREE,layout,collision,walkHeightAt,signalAsset):null;
  if(signals)group.add(signals.group);
  // Building prototypes: instancing shares actual dimensions + materials and facade UVs.
  function buildGeo(b){
    const k='building:'+b.width+':'+b.depth+':'+b.height;
    return geometry(k,()=>{
      const g=new THREE.BoxGeometry(b.width,b.height,b.depth),uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++){const face=Math.floor(i/4);let w=face<2?b.depth:b.width,d=face===2||face===3?b.depth:b.height;
        // One 4×4 texture tile covers four 3.3 m facade cells / floors.
        uv.setXY(i,uv.getX(i)*w/13.2,uv.getY(i)*d/13.2);
      }uv.needsUpdate=true;const idx=Array.from(g.index.array),ordered=[];for(const face of [0,1,4,5,2,3])ordered.push(...idx.slice(face*6,face*6+6));g.setIndex(ordered);g.clearGroups();g.addGroup(0,24,0);g.addGroup(24,12,1);return g;
    });
  }
  const home=root.CityHome?.create(THREE,raw,collision);if(home)group.add(home.group);
  for(const b of raw.buildings){
    if(home&&b===home.layout.b)continue;
    const {x,z,width:w,depth:d,height:f,type:t}=b,key=[t,w,d,f].join(':');
    const mat=mats[t]||mats.apartment,geo=buildGeo(b);
    const tint=b.color||'#ffffff';
    // Paved building aprons / courtyards, small driveways and planted residential lots.
    flat(t==='house'||t==='apartment'?'paving':'concrete',x,z,w+4.4,d+5.2,.004,4);
    if(t==='office'||t==='tower'||t==='warehouse'){
      flat('asphalt',x,z+d/2+4.7,Math.min(w+3,32),4.1,.009,7);
      for(let a=-Math.min(w,30)/2+1.4;a<Math.min(w,30)/2;a+=2.65)flat('paint',x+a,z+d/2+4.7,.10,3.25,.022,4);
    }
    instance('bld:'+key,geo,[mat,mats.roof],x,f/2+.2,z,1,1,1,0,tint,true);
    instance('base',box,mats.trim,x,.26,z,w+.45,.52,d+.45);
    instance('roof-edge',box,mats.trim,x,f+.27,z,w+.4,.51,d+.4);
    if(t==='office'||t==='tower'){
      instance('crown',box,mats.dark,x,f+1.45,z,w*.63,2.6,d*.65);
      instance('hvac',box,mats.steel,x+w*.21,f+.74,z-d*.18,w*.22,1.15,d*.28);
    }else if(t==='house'||t==='historic'){
      const roofGeo=geometry('hip-roof',()=>new THREE.ConeGeometry(1,1,4,1,false,Math.PI/4));
      instance('hip-roof',roofGeo,mats.brick,x,f+1.65,z,w*.76,3.0,d*.76);
    }else if(t==='shop'){
      instance('shop-awning',box,mats.steel,x,3.1,z+d/2+.65,w*.78,.19,1.7);
    }
    // Ground-floor entry, shadowed glazing and canopy add recognizable street-scale detail.
    instance('entry',box,mats.dark,x,1.6,z+d/2+.055,Math.min(w*.21,4.5),3.0,.13);
    instance('canopy',box,mats.steel,x,3.35,z+d/2+.45,Math.min(w*.34,6),.16,1.3);
  }
  // Park paths, benches, lamps, fountains, trees.
  function tree(x,z,scale=1){
    if(collision.blocked(x,z,.9))return;
    const y=h(x,z),height=(4.8+rand()*2.7)*scale,rad=(1.6+rand()*.75)*scale;
    // Keep the previous random sequence intact so every tree retains its exact map position.
    let rotation=0,widthVariation=1;
    for(let k=0;k<(low?3:5);k++){const a=rand(),b=rand();if(k===0){rotation=a*Math.PI*2;widthVariation=.94+b*.12;}}
    treePositions.push({x,y,z,height,rotation,widthVariation});
    collision.addBox(x,z,.45*scale,.45*scale,'tree');
  }
  function bench(x,z,y,angle){
    instance('bench-seat',box,mats.wood,x,y+.53,z,2,.15,.56,angle);
    instance('bench-back',box,mats.wood,x-Math.sin(angle)*.22,y+.92,z-Math.cos(angle)*.22,2,.49,.11,angle);
    for(const s of [-1,1])instance('bench-leg',box,mats.steel,x+Math.cos(angle)*s*.66,y+.26,z-Math.sin(angle)*s*.66,.12,.52,.47,angle);
    collision.addBox(x,z,angle? .7:2,angle?2:.7,'bench');
  }
  function fountain(x,z,r=6){
    const cy=geometry('fountain-cylinder',()=>new THREE.CylinderGeometry(1,1,1,32));
    instance('fountain-base',cy,mats.fountain,x,.35,z,r,.7,r);
    instance('fountain-water',cy,waterMat,x,.72,z,r*.84,.06,r*.84,0,null,false);
    instance('fountain-middle',cy,mats.fountain,x,1.16,z,r*.12,1.0,r*.12);
    collision.addBox(x,z,r*1.45,r*1.45,'fountain');
  }
  const waterTexture=tex(canvas(256,256,(g,w,h)=>{g.fillStyle='#518fa3';g.fillRect(0,0,w,h);
    for(let i=0;i<650;i++){g.strokeStyle=rand()<.5?'#9ec5cc30':'#124e672a';g.lineWidth=.6+rand()*1.5;const x=rand()*w,y=rand()*h;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+8,y-2,x+10+rand()*20,y+2);g.stroke();}
  }));
  const waterMat=material('#83b4c3',{map:waterTexture,roughness:.3,metalness:.24,transparent:false,side:THREE.DoubleSide});
  mats.water=waterMat;
  for(const p of raw.parks){
    flat('grass',p.x,p.z,p.width,p.depth,.03,5);areaData.push([1,rect(p.x,p.z,p.width,p.depth)]);
    flat('paving',p.x,p.z,Math.max(2.3,p.width*.055),p.depth,.045,4);
    flat('paving',p.x,p.z,p.width,Math.max(2.5,p.depth*.048),.046,4);
    const gap=p.fountain?5.3:0;
    walkRoute(p.x,p.z-p.depth/2+1,p.x,p.z-gap);walkRoute(p.x,p.z+gap,p.x,p.z+p.depth/2-1);
    walkRoute(p.x-p.width/2+1,p.z,p.x-gap,p.z);walkRoute(p.x+gap,p.z,p.x+p.width/2-1,p.z);
    parkLampRequests.push(p);
    if(p.fountain)fountain(p.x,p.z,5.8);
    for(let i=0;i<Math.min(200,Math.max(0,Number(p.trees)||0));i++){
      for(let tries=0;tries<12;tries++){
        const x=p.x+(rand()-.5)*(p.width-5),z=p.z+(rand()-.5)*(p.depth-5);
        if(Math.abs(x-p.x)<3.9||Math.abs(z-p.z)<4.2||(p.fountain&&Math.hypot(x-p.x,z-p.z)<9))continue;
        tree(x,z,.8+rand()*.4);break;
      }
    }
    if(p.width>25)for(const s of [-1,1]){bench(p.x+s*7,p.z+5,.03,0);bench(p.x+s*7,p.z-5,.03,Math.PI);reserveOldLamp(p.x+s*7,p.z+8);}
  }
  for(const p of raw.plazas||[]){
    flat('paving',p.x,p.z,p.width,p.depth,.035,4);areaData.push([2,rect(p.x,p.z,p.width,p.depth)]);fountain(p.x,p.z,9);
    for(let i=0;i<12;i++){const a=i*Math.PI/6;tree(p.x+Math.cos(a)*p.width*.37,p.z+Math.sin(a)*p.depth*.37,.9);if(i%3===0)bench(p.x+Math.cos(a)*p.width*.30,p.z+Math.sin(a)*p.depth*.30,.035,0);}
  }
  // Sparse curb trees; skip intersections, bridge ramps, lamp poles and narrow verges.
  for(const r of layout.roads)if(!r.bridge){
    for(const s of [-1,1])for(let t=junctions.get(r.from).half+22;t<r.len-junctions.get(r.to).half-18;t+=32){
      const [x,z]=at(r,t,s*(r.width/2+4));if(!root.CityHome?.reserved(raw,x,z)&&!collision.blocked(x,z,2.5)&&!raw.parks.some(p=>Math.abs(p.x-x)<p.width/2&&Math.abs(p.z-z)<p.depth/2))tree(x,z,.72+rand()*.24);
    }
  }
  // Actual lamps: outside the clear sidewalk, arm facing the asphalt. Bridge poles sit against the railing.
  collision.removeById('old-lamp-reservation');
  for(const r of layout.roads){
    const start=junctions.get(r.from).half,end=r.len-junctions.get(r.to).half,w=r.width;
    for(const s of [-1,1])for(let t=start+14;t<end-7;t+=raw.lighting.lampSpacing||38){
      const off=s*(w/2+(r.bridge?1.78:walkWidth(r)+.40));
      for(const delta of [0,3,-3,6,-6,9,-9]){
        if(t+delta<start+4||t+delta>end-4)continue;
        const [x,z]=at(r,t+delta,off);
        if(root.CityHome?.reserved(raw,x,z)||!clearLamp(x,z,r.bridge?.42:.62,!!r.bridge))continue;
        const yaw=Math.atan2(r.dx*s,r.dz*s);
        placeLamp(2,x,z,r.bridge?walkHeightAt(x,z):h(x,z),yaw,r.bridge?1.15:1.35,'street');break;
      }
    }
  }
  // Parks use both decorative models beside, not in, the path. Seek unoccupied verge positions.
  for(const p of parkLampRequests){
    const wide=Math.max(2.3,p.width*.055),deep=Math.max(2.5,p.depth*.048);
    const targetSpacing=25;
    let index=0;
    const tryPark=(along,t,s)=>{
      const type=index++%2===0?1:3;
      for(const shift of [0,2,-2,4,-4,6,-6])for(const extra of [0,.7,1.4]){
        const x=along?p.x+s*(wide/2+.85+extra):p.x+t+shift,
          z=along?p.z+t+shift:p.z+s*(deep/2+.85+extra);
        if(Math.abs(x-p.x)>p.width/2-.7||Math.abs(z-p.z)>p.depth/2-.7||p.fountain&&Math.hypot(x-p.x,z-p.z)<6.2||!clearLamp(x,z,.7))continue;
        // Orient each single lantern towards the path; double model lights both sides.
        const yaw=along?(s>0?Math.PI:0):(s>0?Math.PI/2:-Math.PI/2);
        placeLamp(type,x,z,h(x,z),yaw,1,'park');return;
      }
    };
    for(let t=-p.depth/2+6;t<p.depth/2-4;t+=targetSpacing)if(Math.abs(t)>5)tryPark(true,t,index%2?1:-1);
    for(let t=-p.width/2+6;t<p.width/2-4;t+=targetSpacing)if(Math.abs(t)>5)tryPark(false,t,index%2?1:-1);
    // Short parks still receive both styles on opposite sides of the central walkway.
    if(index<2){tryPark(true,-p.depth*.26,-1);tryPark(true,p.depth*.26,1);}
  }
  // River with a genuine cut in the terrain: no flat grass plane covering
  // the lowered water. Sloped banks are continuous along the city.
  const riverPoly=[],rightPoly=[],waterY=-layout.riverDepth+.025,bank=layout.bankWidth,w=raw.river.width/2,landY=-.055;
  for(const [cx,z] of raw.river.points){riverPoly.push(cx-w,z);rightPoly.unshift(cx+w,z);}
  const points=[[raw.river.points[0][0],-2500],...raw.river.points,[raw.river.points.at(-1)[0],2500]];
  for(let i=1;i<points.length;i++){
    const [cx,z]=points[i-1],[cx2,z2]=points[i];
    quad('terrain-water',[cx-w,waterY,z],[cx2-w,waterY,z2],[cx2+w,waterY,z2],[cx+w,waterY,z],10);
    quad('terrain-grass',[-2500,landY,z],[-2500,landY,z2],[cx2-w-bank,landY,z2],[cx-w-bank,landY,z],8);
    quad('terrain-grass',[cx+w+bank,landY,z],[cx2+w+bank,landY,z2],[2500,landY,z2],[2500,landY,z],8);
    for(const side of [-1,1]){
      const x=cx+side*w,x2=cx2+side*w;
      quad('terrain-concrete',[x,waterY-.12,z],[x2,waterY-.12,z2],[x2+side*bank,landY,z2],[x+side*bank,landY,z],5);
    }
  }
  // The minimap still uses the original city boundary and shoreline coordinates.
  const riverPS=riverPoly.concat(rightPoly);areaData.unshift([0,riverPS]);
  // Flush batched static surfaces and instanced geometry. Exact clones share draw calls.
  const obj=new THREE.Object3D(),renderBatches=[];let riverMesh=null;
  let instanceCount=signals?signals.placements.length*4:0,instanceDraws=signals?4:0,buildingDraws=0;
  for(const [id,b] of instances){
    const m=new THREE.InstancedMesh(b.geo,b.mat,b.items.length);m.name=id;m.castShadow=b.shadow;m.receiveShadow=id.includes('glow')?false:true;
    for(let i=0;i<b.items.length;i++){const [x,y,z,sx,sy,sz,ry,tint,rx,rz]=b.items[i];obj.position.set(x,y,z);obj.scale.set(sx,sy,sz);obj.rotation.set(rx,ry,rz,'YXZ');obj.updateMatrix();m.setMatrixAt(i,obj.matrix);if(tint)m.setColorAt(i,color(tint));}
    m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;
    // Three.js r128 does not compute an instance bounding sphere from all transforms.
    m.frustumCulled=false;b.tile.add(m);renderBatches.push({mesh:m,items:b.items,matrices:m.instanceMatrix.array.slice(),colors:m.instanceColor?.array.slice()});instanceCount+=b.items.length;instanceDraws+=Array.isArray(b.mat)?b.mat.length:1;if(id.includes('|bld:'))buildingDraws++;
  }
  for(const b of meshBatches.values()){
    if(!b.p.length)continue;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));g.computeVertexNormals();g.computeBoundingSphere();
    const m=new THREE.Mesh(g,mats[b.kind]);m.name=b.tile===group?'terrain-'+b.kind:'surface-'+b.kind;m.material.side=THREE.DoubleSide;m.receiveShadow=true;b.tile.add(m);if(b.tile===group&&b.kind==='water')riverMesh=m;
  }
  const treeSystem=treePositions.length?root.CityTrees.create(THREE,treeAsset,treePositions,quality):null;
  if(treeSystem){group.add(treeSystem.group);treeSystem.update(raw.spawn||{x:0,z:0},true);}
  const roadData=layout.roads.map(r=>[r.lanes===4?0:1,r.width,r.name,[r.a.x,r.a.z,r.b.x,r.b.z]]);
  const mapData={bounds:raw.bounds,boundary:rect((X[0]+X[2])/2,(X[1]+X[3])/2,X[2]-X[0],X[3]-X[1]),roads:roadData,
    buildings:raw.buildings.map(b=>[0,b.height,rect(b.x,b.z,b.width,b.depth)]),areas:areaData,points:[],rails:[],waterways:[],landmarks:[...raw.parks.filter(p=>p.width>25).map(p=>[p.name,p.x,p.z]),...(home?[['UY',home.layout.x,home.layout.z]]:[])],stats:{buildings:raw.buildings.length,roads:layout.roads.length,bridges:layout.bridges.length,riverDepth:layout.riverDepth,parks:raw.parks.length,instances:instanceCount,instanceDraws,buildingBatches:buildingDraws,tiles:tiles.size,trees:treePositions.length,treeModel:'Tree.fbx',sidewalkMetres:Math.round(sidewalks.reduce((n,w)=>n+(w.end-w.start)*2,0)),walkRoutes:walkRoutes.length,lamps:lampPositions.length,signalJunctions:signals?signals.junctions.size:0,signals:signals?signals.placements.length:0,lampCounts:[1,2,3].map(n=>lampPositions.filter(p=>p.type===n).length),treeLOD:treeSystem?.stats()||null}};
  const lights=new root.CityLighting(group,THREE,lightPoints,{facades,lenses:lampAsset.lenses,glow:mats.glow},quality);lights.setNight(false);
  let viewDistance=low?620:890,tileTimer=1,staticRange=Infinity,staticX=Infinity,staticZ=Infinity;
  // Compact shared instance buffers instead of rendering every distant lamp,
  // bench and building. Original transforms/colliders remain intact.
  function cullStatics(p,force=false){
    if(!force&&Math.hypot(p.x-staticX,p.z-staticZ)<18)return;
    staticX=p.x;staticZ=p.z;let visible=0;
    for(const b of renderBatches){
      const m=b.mesh,arr=m.instanceMatrix.array,col=m.instanceColor?.array;
      let n=0;for(let i=0;i<b.items.length;i++){
        const [x,,z,sx,,sz]=b.items[i],r=staticRange+Math.max(55,sx/2,sz/2);
        if((x-p.x)**2+(z-p.z)**2>r*r)continue;
        arr.set(b.matrices.subarray(i*16,i*16+16),n*16);
        if(col&&b.colors)col.set(b.colors.subarray(i*3,i*3+3),n*3);
        n++;
      }
      m.count=n;m.visible=n>0;m.instanceMatrix.needsUpdate=true;
      if(m.instanceColor)m.instanceColor.needsUpdate=true;
      visible+=n;
    }
    mapData.stats.renderedStaticInstances=visible;
  }
  function setRenderProfile(profile,p){
    viewDistance=profile.fog+180;staticRange=profile.fog+40;
    treeSystem?.setRange(profile.tree,p);lights.setBudget(profile.lights);
    cullStatics(p,true);tileTimer=1;
  }
  function tick(dt,p){
    if(treeSystem){treeSystem.tick(dt,p);}lights.update(dt,p);waterTexture.offset.x=(waterTexture.offset.x+dt*.013)%1;waterTexture.offset.y=(waterTexture.offset.y+dt*.007)%1;
    // Keep skyline visible, cull geometry groups beyond the configured fog range.
    tileTimer+=dt;if(tileTimer<.18)return;tileTimer=0;cullStatics(p);mapData.stats.treeLOD=treeSystem?.stats()||null;
    for(const [k,g] of tiles){const [x,z]=k.split(',').map(Number);const d=Math.hypot((x+.5)*cell-p.x,(z+.5)*cell-p.z);g.visible=d<viewDistance;}
  }
  // Build only after all paths exist. During generation the same function
  // uses the original lists; in gameplay each height probe checks nearby paths.
  heightTiles=new Map();
  function indexHeight(kind,item,x0,z0,x1,z1){
    for(let i=Math.floor(x0/heightCell);i<=Math.floor(x1/heightCell);i++)for(let j=Math.floor(z0/heightCell);j<=Math.floor(z1/heightCell);j++){
      const key=i+','+j;if(!heightTiles.has(key))heightTiles.set(key,{walks:[],corners:[]});
      heightTiles.get(key)[kind].push(item);
    }
  }
  for(const w of sidewalks){
    const r=w.r,points=[at(r,w.start,-r.width/2-w.width),at(r,w.start,r.width/2+w.width),at(r,w.end,-r.width/2-w.width),at(r,w.end,r.width/2+w.width)];
    indexHeight('walks',w,Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1])));
  }
  for(const c of corners)indexHeight('corners',c,c.x-c.w/2,c.z-c.w/2,c.x+c.w/2,c.z+c.w/2);
  // Conservative proof that every underside probe is on the same flat
  // terrain. If nearby bank, bridge, pavement or corner exists, use full physics.
  const riverSlope=raw.river.points.slice(1).reduce((m,q,i)=>Math.max(m,Math.abs((q[0]-raw.river.points[i][0])/Math.max(1e-6,Math.abs(q[1]-raw.river.points[i][1])))),0);
  function flatTrafficHeight(x,z,r){
    if(collision.bridgeAt(x,z,r))return null;
    const [left,right]=collision.riverEdges(z),margin=layout.bankWidth+r*(1+riverSlope);
    if(x>=left-margin&&x<=right+margin)return null;
    for(let i=Math.floor((x-r)/heightCell);i<=Math.floor((x+r)/heightCell);i++)for(let j=Math.floor((z-r)/heightCell);j<=Math.floor((z+r)/heightCell);j++){
      const tile=heightTiles.get(i+','+j);if(!tile)continue;
      for(const w of tile.walks){const road=w.r,px=x-road.a.x,pz=z-road.a.z,t=px*road.dx+pz*road.dz,side=Math.abs(-px*road.dz+pz*road.dx);
        if(t+r>=w.start&&t-r<=w.end&&side+r>=road.width/2&&side-r<=road.width/2+w.width)return null;}
      for(const c of tile.corners)if(Math.abs(x-c.x)<=c.w/2+r&&Math.abs(z-c.z)<=c.w/2+r)return null;
    }
    return .025;
  }
  return {group,layout,collision,home,data:mapData,tick,setRenderProfile,flatTrafficHeight,setNight:v=>lights.setNight(v),heightAt:walkHeightAt,walkRoutes,lampPositions,sidewalks,bridgeSpans,waterY,riverMesh,winterMaterials:{asphalt:mats.asphalt,grass:mats.grass,paving:mats.paving,concrete:mats.concrete,roof:mats.roof,brick:mats.brick},resolve:(p,r)=>collision.resolve(p,r),stats:mapData.stats,treeSystem,signals};
}
root.CityGenerator={generate,load:async(url,THREE,quality)=>{const res=await fetch(url);if(!res.ok)throw Error('city-map.json topilmadi');const [raw,treeAsset,lampAsset,signalAsset]=await Promise.all([res.json(),root.CityTrees.load(THREE),root.CityLamps.load(THREE),root.CitySignals.load(THREE)]);return generate(raw,THREE,quality,treeAsset,lampAsset,signalAsset);}};
})(window);
