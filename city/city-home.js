/* Accessible player house and garage in the original city plot. */
(function(root){
'use strict';
function layout(raw){
 const b=raw.home&&raw.buildings.find(b=>b.id===raw.home.building);
 if(!b||b.width<21||b.depth<14)return null;
 const x=b.x,z=b.z,w=b.width/2-.3,d=b.depth/2-.3,split=1.9,wall=.26,front=-d,back=d;
 const walls=[],add=(u,v,width,depth)=>walls.push({x:x+u,z:z+v,width,depth});
 const span=(a,b,v)=>{if(b>a)add((a+b)/2,v,b-a,wall);};
 span(-w,w,back);add(-w,0,wall,2*d);add(w,0,wall,2*d);
 // Front door and wide drive-through garage opening.
 span(-w,-7.4,front);span(-5.5,split,front);span(split,3.1,front);span(w-1.2,w,front);
 add(split,(-d-2.1)/2,wall,d-2.1);add(split,(d-.15)/2,wall,d+.15);
 return {b,x,z,w,d,front,back,split,walls,gate:{x:x+(3.1+w-1.2)/2,z:z+front,width:w-1.2-3.1,height:2.64},spawn:{x:x-6.4,z:z+2,heading:Math.PI},car:{x:x+(split+w)/2,z:z+d/2,heading:Math.PI}};
}
function reserved(raw,x,z){const h=layout(raw);return !!h&&Math.abs(x-h.x-(h.split+h.w)/2)<5.5&&z>h.z-h.d-35&&z<h.z+1;}
function colliders(raw,collision){const h=layout(raw);if(!h)return null;for(const w of h.walls)collision.addBox(w.x,w.z,w.width,w.depth,'home-wall');for(const [x,z,w,d] of [[-9,4.8,3,1.02],[-8,3,1.2,.8],[-1.3,5.2,2.3,3],[-10.6,-4.5,2.3,.3]])collision.addBox(h.x+x,h.z+z,w,d,'home-furniture');return h;}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),ease=x=>x*x*(3-2*x);
function inside(h,p,margin=0){return !!p&&Math.abs(p.x-h.x)<=h.w+margin&&Math.abs(p.z-h.z)<=h.d+margin&&(p.y??0)<3.24;}
function cameraProfile(h,p,driving,distance,elevation,targetHeight){
 const indoor=inside(h,p,.16);
 if(!indoor)return {dist:distance,elev:clamp(elevation,.13,.82),hg:targetHeight,indoor:false};
 const dist=Math.min(distance,driving?4.25:3.35),hg=Math.max(.45,Math.min(targetHeight,driving?1.14:1.36,2.80-(p.y||0)));
 const maxElev=Math.asin(clamp((2.91-(p.y||0)-hg)/Math.max(.3,dist),.045,1));
 return {dist,elev:Math.min(clamp(elevation,.07,driving?.24:.23),maxElev),hg,indoor:true};
}
function limitCamera(h,p,v){
 if(inside(h,p,.16)){v.x=clamp(v.x,h.x-h.w+.22,h.x+h.w-.22);v.z=clamp(v.z,h.z-h.d+.22,h.z+h.d-.22);v.y=Math.min(v.y,2.94);}
 return v;
}
// Automatic garage sensor. The gate has a real collision polygon whenever
// it is not fully raised; never lower on a car or person in the opening.
function doorController(h,collision,paint){
 const gate=h.gate,id='home-garage-door';
 let progress=0,hold=0,solid=false;
 function blocker(on){if(on===solid)return;solid=on;if(!collision)return;if(on)collision.addBox(gate.x,gate.z,gate.width,.22,id);else collision.removeById(id);}
 function footprint(c){const p=c?.g?.position;if(!p||c.g.visible===false||!c.m)return null;const yaw=c.h??c.g.rotation.y??0,cs=Math.abs(Math.cos(yaw)),sn=Math.abs(Math.sin(yaw)),wx=cs*c.m.W/2+sn*c.m.L/2,wz=sn*c.m.W/2+cs*c.m.L/2;
  return {p,wx,wz,dx:p.x-gate.x,dz:p.z-gate.z,velocityZ:Math.cos(c.motionHeading??yaw)*(c.speed||0)};
 }
 const aligned=(a,extra=.12)=>Math.abs(a.dx)<gate.width/2+a.wx+extra;
 const overlap=a=>aligned(a)&&Math.abs(a.dz)<=a.wz+.30;
 function reset(){progress=0;hold=0;blocker(true);paint(0);}
 function tick(dt,{player=null,walking=false,vehicle=null,cars=[]}={}){
  dt=clamp(Number(dt)||0,0,.10);let occupied=false;
  for(const c of cars){const a=footprint(c);if(a&&overlap(a)){occupied=true;break;}}
  const a=footprint(vehicle);if(a&&overlap(a))occupied=true;
  const ped=walking&&player&&Math.abs(player.x-gate.x)<gate.width/2+.15&&Math.abs(player.z-gate.z)<1.35;
  const towards=a&&a.dz*a.velocityZ<-.025;
  const approach=a&&aligned(a,.6)&&towards&&Math.abs(a.dz)<=a.wz+Math.max(3.2,Math.abs(a.velocityZ)*1.0+1.2);
  if(occupied||ped||approach)hold=.82;else hold=Math.max(0,hold-dt);
  const open=occupied||ped||approach||hold>0,old=progress;
  progress=clamp(progress+(open?dt/.86:-dt/1.12),0,1);
  // Keep the full-height barrier until every vehicle fits. An occupied
  // opening always gets priority, including a car parked across the sill.
  blocker(progress<.999);
  if(progress!==old)paint(ease(progress));
  return progress;
 }
 reset();return {tick,reset,get progress(){return progress;},get blocked(){return solid;}};
}
// Trim each private path against the real road + sidewalk envelope.  The
// entire width (not just the centerline) must stop before public paving.
function pathEnd(h,roads,x,width,fallback){
 const start=h.z+h.front,lo=x-width/2,hi=x+width/2,reach=35,margin=.045;
 function cut(poly,axis,bound,keepGreater){
  const out=[];for(let i=0;i<poly.length;i++){
   const a=poly[i],b=poly[(i+1)%poly.length],da=(a[axis]-bound)*(keepGreater?1:-1),db=(b[axis]-bound)*(keepGreater?1:-1);
   if(da>=-1e-9)out.push(a);if((da>=-1e-9)!==(db>=-1e-9)){const t=da/(da-db);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  }return out;
 }
 let nearest=-Infinity;
 for(const r of roads||[]){
  const half=r.width/2+(r.bridge?2.2:3),dx=r.dx,dz=r.dz;
  // Road segments and the matching walkable strip have this same half width.
  const poly=[[r.a.x-dz*half,r.a.z+dx*half],[r.b.x-dz*half,r.b.z+dx*half],[r.b.x+dz*half,r.b.z-dx*half],[r.a.x+dz*half,r.a.z-dx*half]];
  const part=cut(cut(cut(poly,0,lo,true),0,hi,false),1,start,false);
  for(const p of part)nearest=Math.max(nearest,p[1]);
 }
 // The fallback remains confined to the plot if there is no road ahead.
 if(!Number.isFinite(nearest)||nearest<start-reach)return start-Math.min(fallback,reach);
 return Math.min(start,nearest+margin);
}
function create(T,raw,collision){
 const h=layout(raw);if(!h)return null;
 const g=new T.Group(),roof=new T.Group();g.name='O‘yinchi uyi';roof.name='Doimiy uy tomi';g.position.set(h.x,0,h.z);g.add(roof);
 const mat=col=>new T.MeshLambertMaterial({color:col}),walls=mat(0xe1d9cc),edge=mat(0x35424e),floor=mat(0xab947b),asphalt=mat(0xa5a8a6),wood=mat(0x72543b),sofa=mat(0x28706c),glass=mat(0x7fa0b1),bed=mat(0xacc9c7),trim=mat(0xe7ecee);
 function box(parent,w,y,d,x,cy,z,material){const mesh=new T.Mesh(new T.BoxGeometry(w,y,d),material);mesh.position.set(x,cy,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
 box(g,h.w*2,.06,h.d*2,0,.015,0,floor);box(g,h.w-h.split,.065,h.d*2,(h.w+h.split)/2,.022,0,asphalt);
 for(const a of h.walls)box(g,a.width,3.2,a.depth,a.x-h.x,1.6,a.z-h.z,walls);
 const zones=root.CityHomeZones?.decorate(T,h,g)||null;
 const aperture=h.w-1.2-3.1;box(g,aperture,.55,.35,(3.1+h.w-1.2)/2,2.95,h.front,edge);
 box(g,1.9,.63,.3,-6.45,2.91,h.front,walls);
 const roads=collision?.layout?.roads||[];
 function privatePath(name,x,width,fallback,y){
  const start=h.z+h.front,end=pathEnd(h,roads,h.x+x,width,fallback),len=start-end;
  if(len>.03){const mesh=box(g,width,.04,len,x,y,(start+end)/2-h.z,asphalt);mesh.name=name;mesh.userData.privatePath=true;}
 }
 // No overlapping strip on top of the street or the sidewalk. Public
 // pavement and its curb are left untouched by the home geometry.
 privatePath('Garaj kirish yo‘lagi',h.gate.x-h.x,Math.max(6,aperture),29,.017);
 privatePath('Uy kirish yo‘lagi',-6.45,2.75,16,.023);
 // Animated overhead roller door: slats retract into a fixed steel housing
 // rather than disappearing or moving through the roof.
 const gateCenter=h.gate.x-h.x,gateHeight=h.gate.height,slatCount=10,slatHeight=gateHeight/slatCount;
 const shutter=new T.Group();shutter.name='Avtomatik garaj eshigi';shutter.position.set(gateCenter,0,h.front);g.add(shutter);
 const steel=mat(0x64737e),seam=mat(0x404c57),slats=[];
 for(let i=0;i<slatCount;i++){
  const part=new T.Group();part.name='Garaj eshigi '+(i+1);shutter.add(part);
  box(part,aperture-.08,slatHeight-.018,.095,0,0,0,steel);
  box(part,aperture-.08,.018,.10,0,-slatHeight/2+.009,-.008,seam);slats.push(part);
 }
 box(g,aperture+.07,.32,.38,gateCenter,2.80,h.front+.03,edge);
 for(const u of [3.1,h.w-1.2])box(g,.105,gateHeight,.13,u,gateHeight/2,h.front,edge);
 const controller=doorController(h,collision,amount=>{
  const shift=amount*gateHeight;
  for(let i=0;i<slats.length;i++){
   const bottom=i*slatHeight+shift,top=Math.min(gateHeight,bottom+slatHeight),visible=Math.max(0,top-bottom),part=slats[i];
   part.visible=visible>.001;if(part.visible){part.position.y=bottom+visible/2;part.scale.y=visible/slatHeight;}
  }
 });
 box(roof,2*h.w+.65,.28,2*h.d+.65,0,3.38,0,edge);box(roof,2*h.w+.82,.14,2*h.d+.82,0,3.55,0,edge);
 // Interior furniture (kept along walls, leaving the spawn and both doors clear).
 box(g,3.0,.45,1.02,-9,.28,4.8,sofa);box(g,3,.70,.23,-9,.78,5.24,sofa);
 box(g,1.2,.36,.8,-8,.22,3.0,wood);box(g,2.1,.025,2.8,-8,.055,2.9,mat(0x99907d));
 box(g,2.3,.42,3.0,-1.3,.28,5.2,wood);box(g,2.16,.20,2.85,-1.3,.59,5.2,bed);
 box(g,1.7,.16,.6,-1.3,.76,6.2,trim);
 box(g,2.3,1.8,.3,-10.6,.95,-4.5,wood);box(g,2.4,.12,.4,-10.6,1.92,-4.5,edge);
 box(g,2.6,1.05,.055,-2.6,1.85,h.front+.18,glass);box(g,2.6,1.05,.055,-2.6,1.85,h.front-.18,glass);
 box(g,.055,1.0,2.6,-h.w-.15,1.85,0,glass);
 // Small exterior porch and path marker.
 const sign=box(g,1.5,.52,.07,-6.45,2.66,h.front-.2,edge);sign.name='Home entrance';
 // A single shadow-free indoor light lights the room or garage after the
 // roof is always retained; no additional shadow map on mobile.
 const bulb=new T.PointLight(0xffe8cb,1.65,15,1);bulb.position.set(-4,2.98,0);bulb.castShadow=false;bulb.visible=false;g.add(bulb);
 const fixture=mat(0xe2d7b4);fixture.emissive=new T.Color(0xffe0ab);fixture.emissiveIntensity=.55;
 for(const u of [-4,(h.w+h.split)/2])box(g,1.25,.075,.23,u,3.13,0,fixture);
 return {group:g,layout:h,zones,roof,door:controller,cameraProfile:(p,driving,d,e,hg)=>cameraProfile(h,p,driving,d,e,hg),limitCamera:(p,v)=>limitCamera(h,p,v),
  tick(dt,state={}){controller.tick(dt,state);roof.visible=true;const p=state.player;bulb.visible=inside(h,p,1.2);if(bulb.visible)bulb.position.x=p.x-h.x>h.split?(h.w+h.split)/2:-4;}};

}
root.CityHome={layout,reserved,colliders,create,inside,cameraProfile,limitCamera,doorController,pathEnd};
})(typeof window!=='undefined'?window:globalThis);
