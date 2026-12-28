/* Original winter renderer for Three r128. No external network assets.
   HDR radiance, tileable snow, adaptive reflections, tracks and scattering. */
(function(root){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,fract=x=>x-Math.floor(x);
const smooth=t=>t*t*(3-2*t);
function hash(x,y,seed=17){let n=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(seed|0,1274126177);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
function noise(x,y,period,seed=17){
 const i=Math.floor(x),j=Math.floor(y),a=smooth(fract(x)),b=smooth(fract(y)),wrap=n=>((n%period)+period)%period;
 return mix(mix(hash(wrap(i),wrap(j),seed),hash(wrap(i+1),wrap(j),seed),a),mix(hash(wrap(i),wrap(j+1),seed),hash(wrap(i+1),wrap(j+1),seed),a),b);
}
function fbm(u,v,seed=17){let sum=0,weight=0;for(let p=4,a=1;p<=64;p*=2,a*=.52){sum+=noise(u*p,v*p,p,seed)*a;weight+=a;}return sum/weight;}
function rgba(T,data,w,h,{srgb=false,repeat=true}={}){
 const t=new T.DataTexture(data,w,h,T.RGBAFormat,T.UnsignedByteType);
 t.encoding=srgb?T.sRGBEncoding:T.LinearEncoding;t.wrapS=t.wrapT=repeat?T.RepeatWrapping:T.ClampToEdgeWrapping;
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t;
}
function snowMaps(T,size=256,road=false){
 const h=new Float32Array(size*size),color=new Uint8Array(size*size*4),norm=new Uint8Array(color.length);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size,v=y/size,i=y*size+x,coarse=fbm(u,v),grain=noise(u*size,v*size,size,93);
  h[i]=coarse*.74+grain*.26;
  const shade=(road?202:239)+(coarse-.5)*(road?34:21)+(grain-.5)*13;
  color.set([clamp(shade,0,255),clamp(shade+4,0,255),clamp(shade+9,0,255),255],i*4);
 }
 const get=(x,y)=>h[((y+size)%size)*size+((x+size)%size)];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let a=(get(x-1,y)-get(x+1,y))*1.3,b=(get(x,y-1)-get(x,y+1))*1.3,z=1,n=Math.hypot(a,b,z);
  norm.set([(a/n*.5+.5)*255,(b/n*.5+.5)*255,(z/n*.5+.5)*255,255],(y*size+x)*4);
 }
 return {map:rgba(T,color,size,size,{srgb:true}),normal:rgba(T,norm,size,size),height:h};
}
function rutMaps(T,n=64){
 const col=new Uint8Array(n*n*4),normal=new Uint8Array(col.length);
 const rut=(u,v)=>-.10*Math.exp(-Math.pow((u-.5)*6,2))+.020*Math.cos(v*Math.PI*14)*Math.exp(-Math.pow((u-.5)*4,2));
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=x/(n-1),v=y/(n-1),edge=Math.sin(Math.PI*u)**.8*Math.min(1,v*11,(1-v)*11),i=(y*n+x)*4;
  const shade=160+noise(u*16,v*16,16,65)*32;
  col.set([shade,shade+10,shade+20,Math.round(edge*185)],i);
  let dx=(rut(u-.015,v)-rut(u+.015,v))*8,dy=(rut(u,v-.015)-rut(u,v+.015))*7,l=Math.hypot(dx,dy,1);
  normal.set([(dx/l*.5+.5)*255,(dy/l*.5+.5)*255,(1/l*.5+.5)*255,255],i);
 }
 return {map:rgba(T,col,n,n,{srgb:true,repeat:false}),normal:rgba(T,normal,n,n,{repeat:false})};
}
// Generate a real high-dynamic-range equirectangular radiance map using
// shared-exponent RGBE (not a flat LDR backdrop). No external photographs.
function radianceData(w,h,night,snow){
 const data=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=(x+.5)/w,v=(y+.5)/h,vy=Math.sin((v-.5)*Math.PI),theta=(u-.5)*Math.PI*2;
  const horizontal=Math.sqrt(Math.max(0,1-vy*vy)),vx=horizontal*Math.cos(theta),vz=horizontal*Math.sin(theta);
  const elevation=Math.max(0,vy),haze=Math.exp(-elevation*5.5),cloud=clamp((fbm(u*2,v*2,43)-.40)*4.6,0,1)*smooth(clamp(elevation*4,0,1));
  const sunDot=Math.max(0,vx*.49+vy*.76+vz*.42),sun=Math.pow(sunDot,snow?48:320)*(snow?2.8:18);
  let c;
  if(vy<0)c=night?[.035,.047,.078]:snow?[.64,.72,.80]:[.24,.29,.32];
  else if(night){const moon=Math.pow(sunDot,720)*6,star=hash(x,y,44)>.9988&&vy>.25?1.4:0;c=[.018+.09*haze+.016*cloud+moon*.72+star,.035+.10*haze+.023*cloud+moon*.82+star,.082+.14*haze+.041*cloud+moon+star];}
  else if(snow)c=[mix(.48,.96,haze)+cloud*.52+sun,mix(.62,1.04,haze)+cloud*.47+sun*.96,mix(.79,1.13,haze)+cloud*.38+sun*.89];
  else c=[mix(.15,.91,haze)+cloud*.8+sun,mix(.36,1.02,haze)+cloud*.72+sun*.91,mix(.72,1.18,haze)+cloud*.53+sun*.73];
  const mx=Math.max(...c),e=mx>0?Math.ceil(Math.log2(mx)):0,k=255/Math.pow(2,e),i=(y*w+x)*4;
  data.set([clamp(Math.round(c[0]*k),0,255),clamp(Math.round(c[1]*k),0,255),clamp(Math.round(c[2]*k),0,255),e+128],i);
 }
 return data;
}
function hdrTexture(T,night,snow){
 const w=256,h=128,data=radianceData(w,h,night,snow),t=new T.DataTexture(data,w,h,T.RGBAFormat,T.UnsignedByteType);
 t.encoding=T.RGBEEncoding;t.mapping=T.EquirectangularReflectionMapping;t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping;t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;return t;
}
function grade(T){
 const key='tonemapping_pars_fragment',old=T.ShaderChunk[key];
 if(!old||old.includes('cityWinterGrade'))return;
 // ACES curve with cool midtones, neutral snow highlights and mild saturation control.
 T.ShaderChunk[key]=old.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',`vec3 CustomToneMapping( vec3 color ) {
   vec3 cityWinterGrade = ACESFilmicToneMapping(color);
   float l=dot(cityWinterGrade,vec3(0.2126,0.7152,0.0722));
   cityWinterGrade=mix(vec3(l),cityWinterGrade,0.91);
   float mid=4.0*l*(1.0-l);
   cityWinterGrade*=vec3(1.0-0.035*mid,1.0+0.012*mid,1.0+0.055*mid);
   return clamp(cityWinterGrade,0.0,1.0);
 }`);
}
const budgets=[
 {flakes:280,spray:64,reflection:0,interval:1,tracks:140},
 {flakes:480,spray:96,reflection:256,interval:.65,tracks:220},
 {flakes:780,spray:160,reflection:384,interval:.24,tracks:340},
 {flakes:1150,spray:220,reflection:512,interval:.13,tracks:440}
];
function snowMaterial(T,m,maps,dayLight){
 const s=m.clone();s.color.set(0xffffff);s.map=maps.map;s.normalMap=maps.normal;s.normalScale.set(.38,.38);s.roughness=.93;s.metalness=0;s.envMapIntensity=.48;
 // Cheap single-scattering approximation: grazing translucency + diffuse
 // wrap glow from the snow crystal layer; no costly screen-space SSS pass.
 s.onBeforeCompile=shader=>{
  shader.uniforms.citySnowDay=dayLight;
  shader.fragmentShader='uniform float citySnowDay;\n'+shader.fragmentShader.replace('#include <color_fragment>','').replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    float snowScatter=pow(1.0-abs(dot(normal,normalize(vViewPosition))),2.0);
    totalEmissiveRadiance+=vec3(0.64,0.78,0.96)*citySnowDay*(0.018+snowScatter*0.075)*diffuseColor.rgb;`);
 };
 s.customProgramCacheKey=()=> 'city-snow-scattering-v1';
 return s;
}
function snowfall(T,scene,home){
 const max=budgets[3].flakes,g=new T.BufferGeometry(),pts=new Float32Array(max*3);
 for(let i=0;i<max;i++){pts[i*3]=hash(i,2)*54;pts[i*3+1]=hash(i,3)*22;pts[i*3+2]=hash(i,4)*54;}
 g.setAttribute('position',new T.BufferAttribute(pts,3));
 const bounds=home?new T.Vector4(home.x-home.w-.25,home.z-home.d-.25,home.x+home.w+.25,home.z+home.d+.25):new T.Vector4(1,1,-1,-1);
 const uniforms={center:{value:new T.Vector3()},homeBounds:{value:bounds},elapsed:{value:0},day:{value:1},scale:{value:1}};
 const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,vertexShader:`
  uniform vec3 center;uniform vec4 homeBounds;uniform float elapsed,scale;varying float alpha;
  void main(){float r=fract(sin(position.x*12.17+position.z*6.31)*43758.5453);
   vec3 p=position;
   p.x+=elapsed*(0.55+r*.45)+sin(elapsed*.8+r*6.28)*.65;
   p.z+=elapsed*.18+cos(elapsed*.63+r*6.28)*.48;
   p.y-=elapsed*(.9+r*1.25);
   p.x=center.x+mod(p.x-center.x+27.0,54.0)-27.0;
   p.z=center.z+mod(p.z-center.z+27.0,54.0)-27.0;
   p.y=center.y+mod(p.y-center.y+1.0,22.0)-1.0;
   vec4 q=modelViewMatrix*vec4(p,1.0);float d=max(1.0,-q.z);
   alpha=clamp(d/2.0,0.0,1.0)*(1.0-smoothstep(26.0,39.0,d));
   if(p.y<3.7&&p.x>homeBounds.x&&p.z>homeBounds.y&&p.x<homeBounds.z&&p.z<homeBounds.w)alpha=0.0;
   gl_Position=projectionMatrix*q;gl_PointSize=clamp((27.0+r*35.0)*scale/d,1.45,7.5*scale);
  }`,fragmentShader:`uniform float day;varying float alpha;
   void main(){float d=length(gl_PointCoord-.5)*2.0;float a=1.0-smoothstep(.18,1.0,d);gl_FragColor=vec4(mix(vec3(.48,.61,.79),vec3(.92,.96,1.0),day),a*alpha*.91);}`});
 const p=new T.Points(g,mat);p.name='City procedural snowfall';p.frustumCulled=false;p.visible=false;p.renderOrder=5;scene.add(p);
 return {mesh:p,tick(dt,pos,enabled,night,b,scale){p.visible=enabled;if(!enabled)return;g.setDrawRange(0,b.flakes);uniforms.elapsed.value=(uniforms.elapsed.value+dt)%36000;uniforms.center.value.copy(pos);uniforms.day.value=night?.27:1;uniforms.scale.value=clamp(scale,1,2);}};
}
function tracks(T,scene,ground){
 const capacity=budgets[3].tracks,maps=rutMaps(T),g=new T.PlaneGeometry(1,1);g.rotateX(-Math.PI/2);
 const mat=new T.MeshStandardMaterial({color:0xffffff,map:maps.map,normalMap:maps.normal,normalScale:new T.Vector2(.7,.7),roughness:.78,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
 const mesh=new T.InstancedMesh(g,mat,capacity);mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.visible=false;mesh.name='Snow tire ruts — normal mapped';mesh.renderOrder=2;scene.add(mesh);
 const dummy=new T.Object3D(),up=new T.Vector3(0,1,0),forward=new T.Vector3(),right=new T.Vector3(),normal=new T.Vector3(),m=new T.Matrix4();let cursor=0,count=0,last=null,lastCap=capacity;
 function segment(a,b,width,limit){
  const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.20||len>4.5)return;
  const y0=ground(a.x,a.z),y1=ground(b.x,b.z);if(!Number.isFinite(y0+y1)||Math.abs(y1-y0)>len*.85)return;
  forward.set(dx,y1-y0,dz).normalize();right.crossVectors(up,forward).normalize();normal.crossVectors(forward,right).normalize();
  m.makeBasis(right,normal,forward);dummy.quaternion.setFromRotationMatrix(m);dummy.position.set((a.x+b.x)/2,(y0+y1)/2+.035,(a.z+b.z)/2);dummy.scale.set(width,1,Math.hypot(len,y1-y0)+.035);dummy.updateMatrix();mesh.setMatrixAt(cursor,dummy.matrix);cursor=(cursor+1)%limit;count=Math.min(limit,count+1);mesh.count=count;mesh.instanceMatrix.needsUpdate=true;
 }
 function tick(car,snow,limit){
  mesh.visible=snow;if(limit!==lastCap){count=cursor=0;mesh.count=0;lastCap=limit;last=null;}
  if(!snow){mesh.count=count=cursor=0;last=null;return;}
  if(!car||Math.abs(car.speed||0)<1.1||car.bridgeFlight||!car.g.visible){last=null;return;}
  const p=car.g.position,a=car.h||0,k=car.m||{},w=(k.W||1.8)*.37,z=-(k.L||4.3)*.32,s=Math.sin(a),c=Math.cos(a);
  if(!Number.isFinite(ground(p.x,p.z))||p.y>ground(p.x,p.z)+.7){last=null;return;}
  const next=[-w,w].map(x=>({x:p.x+x*c+z*s,z:p.z-x*s+z*c}));
  if(last){const d=Math.hypot(next[0].x-last[0].x,next[0].z-last[0].z);if(d<.32)return;if(d<=4.5){segment(last[0],next[0],.26,limit);segment(last[1],next[1],.26,limit);}}
  last=next;
 }
 return {mesh,tick};
}
function spray(T,scene,ground){
 const max=budgets[3].spray,g=new T.BufferGeometry(),pos=new Float32Array(max*3),life=new Float32Array(max),vel=new Float32Array(max*3);
 const a=new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage),l=new T.BufferAttribute(life,1).setUsage(T.DynamicDrawUsage);g.setAttribute('position',a);g.setAttribute('life',l);
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{day:{value:1},scale:{value:1}},vertexShader:`attribute float life;uniform float scale;varying float vLife;void main(){vLife=life;vec4 q=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*q;gl_PointSize=clamp((40.0+35.0*(1.0-life))*scale/max(1.0,-q.z),1.0,13.0*scale);}`,fragmentShader:`uniform float day;varying float vLife;void main(){float q=length(gl_PointCoord-.5)*2.0;gl_FragColor=vec4(mix(vec3(.38,.48,.64),vec3(.91,.96,1.0),day),(1.0-smoothstep(.12,1.0,q))*vLife*.63);}`});
 const mesh=new T.Points(g,mat);mesh.name='Tire snow spray';mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=4;scene.add(mesh);
 let idx=0,emit=0;
 function tick(dt,car,snow,night,b,scale){
  mesh.visible=snow;if(!snow){life.fill(0);l.needsUpdate=true;emit=0;return;}
  g.setDrawRange(0,b.spray);mat.uniforms.day.value=night?.32:1;mat.uniforms.scale.value=clamp(scale,1,2);
  for(let i=0;i<b.spray;i++){if(life[i]<=0)continue;const k=i*3;life[i]=Math.max(0,life[i]-dt*1.5);vel[k+1]-=dt*3.3;for(let j=0;j<3;j++)pos[k+j]+=vel[k+j]*dt;}
  if(car?.g.visible&&!car.bridgeFlight&&Math.abs(car.speed||0)>1.5&&Number.isFinite(ground(car.g.position.x,car.g.position.z))&&car.g.position.y<ground(car.g.position.x,car.g.position.z)+.7){
   const speed=Math.abs(car.speed),angle=car.h||0,s=Math.sin(angle),c=Math.cos(angle),p=car.g.position,w=(car.m?.W||1.8)*.37,z=-(car.m?.L||4.3)*.33;
   emit+=dt*clamp(speed*4,9,b.spray*.42);
   while(emit>=1){emit--;const i=idx++%b.spray,k=i*3,side=i%2?1:-1,x=w*side;
    pos.set([p.x+c*x+s*z,ground(p.x,p.z)+.23,p.z-s*x+c*z],k);life[i]=.7+Math.random()*.3;
    const trail=Math.sign(car.speed||1)*(1.3+speed*.10),spread=side*(.7+Math.random()*1.3);
    vel.set([-s*trail+c*spread,1.1+Math.random()*2,-c*trail-s*spread],k);
   }
  }
  a.needsUpdate=l.needsUpdate=true;
 }
 return {mesh,tick};
}
function riverReflection(T,renderer,scene,generated,sky,hidden){
 const mesh=generated.riverMesh,y=generated.waterY;if(!mesh)return {tick(){},active:()=>false};
 const base=mesh.material,mirror=new T.PerspectiveCamera(),matrix=new T.Matrix4(),plane=new T.Plane(),clip=new T.Vector4(),q=new T.Vector4(),pos=new T.Vector3(),target=new T.Vector3(),up=new T.Vector3(),dir=new T.Vector3();
 const uvBias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
 const uni={reflection:{value:null},matrixUV:{value:matrix},hasReflection:{value:0},clock:{value:0},waterColor:{value:new T.Color(0x6896ae)},night:{value:0},...T.UniformsUtils.clone(T.UniformsLib.fog)};
 const water=new T.ShaderMaterial({uniforms:uni,fog:true,side:T.DoubleSide,vertexShader:`
  uniform mat4 matrixUV;varying vec4 vMirror;varying vec3 vWorld;
  #include <fog_pars_vertex>
  void main(){vec4 p=modelMatrix*vec4(position,1.0);vWorld=p.xyz;vMirror=matrixUV*p;
   vec4 mvPosition=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mvPosition;
   #include <fog_vertex>
  }`,fragmentShader:`
  uniform sampler2D reflection;uniform float hasReflection,clock,night;uniform vec3 waterColor;
  varying vec4 vMirror;varying vec3 vWorld;
  #include <fog_pars_fragment>
  void main(){vec3 eye=normalize(cameraPosition-vWorld);vec2 p=vWorld.xz;
   vec2 ripple=vec2(sin(p.x*.77+p.y*.35+clock*.85),cos(p.y*.95-p.x*.57+clock*.65))*.004;
   vec3 n=normalize(vec3(ripple.x*4.0,1.0,ripple.y*4.0));float f=.30+.50*pow(1.0-max(dot(eye,n),0.0),3.0);
   vec3 c=waterColor*(.86+.14*sin(p.x*.78+p.y*.51+clock*.5));
   vec2 uv=vMirror.xy/max(.0001,vMirror.w)+ripple;
   if(hasReflection>.5&&vMirror.w>0.0&&all(greaterThan(uv,vec2(.005)))&&all(lessThan(uv,vec2(.995))))c=mix(c,texture2D(reflection,uv).rgb,f);
   gl_FragColor=vec4(c,1.0);
   #include <tonemapping_fragment>
   #include <encodings_fragment>
   #include <fog_fragment>
  }`});
 let rt=null,size=0,elapsed=99,enabled=false;
 function tick(dt,camera,player,b,night,snow){
  uni.clock.value+=dt;uni.waterColor.value.set(night?0x19334d:snow?0x6794a9:0x4e889e);
  // Only render the second view when the player is near this river.
  const edges=generated.collision.riverEdges(player.z),dist=player.x<edges[0]?edges[0]-player.x:player.x>edges[1]?player.x-edges[1]:0;
  const desired=(dist<135&&camera.position.y>y+.35)?b.reflection:0;
  if(!desired){
   if(mesh.material!==base)mesh.material=base;uni.hasReflection.value=0;enabled=false;elapsed=99;return;
  }
  if(size!==desired){rt?.dispose();rt=new T.WebGLRenderTarget(desired,Math.round(desired*.62),{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true,stencilBuffer:false});rt.texture.encoding=T.LinearEncoding;uni.reflection.value=rt.texture;size=desired;elapsed=99;uni.hasReflection.value=0;}
  mesh.material=water;elapsed+=dt;if(elapsed<b.interval)return;elapsed=0;
  camera.updateMatrixWorld(true);camera.getWorldPosition(pos);camera.getWorldDirection(dir);target.copy(pos).add(dir);
  pos.y=2*y-pos.y;target.y=2*y-target.y;up.set(0,1,0).applyQuaternion(camera.quaternion);up.y=-up.y;
  mirror.position.copy(pos);mirror.up.copy(up);mirror.lookAt(target);mirror.near=camera.near;mirror.far=camera.far;mirror.projectionMatrix.copy(camera.projectionMatrix);mirror.updateMatrixWorld(true);
  // Texture projection and oblique clipping keep the underwater half-plane
  // out of the mirrored render (the standard planar mirror construction).
  matrix.copy(uvBias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
  plane.setFromNormalAndCoplanarPoint(new T.Vector3(0,1,0),new T.Vector3(0,y,0)).applyMatrix4(mirror.matrixWorldInverse);
  clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
  const pr=mirror.projectionMatrix.elements;q.set((Math.sign(clip.x)+pr[8])/pr[0],(Math.sign(clip.y)+pr[9])/pr[5],-1,(1+pr[10])/pr[14]);
  const dot=clip.dot(q);if(Math.abs(dot)<1e-6)return;clip.multiplyScalar(2/dot);pr[2]=clip.x;pr[6]=clip.y;pr[10]=clip.z+1-.003;pr[14]=clip.w;mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
  const previous=renderer.getRenderTarget(),oldTone=renderer.toneMapping,oldShadow=renderer.shadowMap.autoUpdate,oldNeeds=renderer.shadowMap.needsUpdate,oldXr=renderer.xr.enabled,oldV=mesh.visible,oldSky=sky.position.clone(),states=hidden.map(o=>[o,o.visible]);
  try{
   mesh.visible=false;states.forEach(([o])=>o.visible=false);sky.position.copy(mirror.position);
   renderer.xr.enabled=false;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;renderer.toneMapping=T.NoToneMapping;
   renderer.setRenderTarget(rt);renderer.state.buffers.depth.setMask(true);renderer.clear();renderer.render(scene,mirror);
   uni.hasReflection.value=1;enabled=true;
  }catch(e){console.warn('City planar reflection fallback',e);mesh.material=base;uni.hasReflection.value=0;enabled=false;elapsed=-8;}
  finally{renderer.setRenderTarget(previous);renderer.toneMapping=oldTone;renderer.xr.enabled=oldXr;renderer.shadowMap.autoUpdate=oldShadow;renderer.shadowMap.needsUpdate=oldNeeds;mesh.visible=oldV;sky.position.copy(oldSky);states.forEach(([o,v])=>o.visible=v);}
 }
 return {tick,active:()=>enabled};
}
function beams(T,scene){
 const group=new T.Group();group.name='Volumetric headlights — bounded raymarch';group.visible=false;scene.add(group);
 const length=18,box=new T.BoxGeometry(9,5.6,length);box.translate(0,0,length/2);
 const parts=[-1,1].map(side=>{
  const uniforms={eye:{value:new T.Vector3()},intensity:{value:.8},salt:{value:side*.29}};
  const m=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.FrontSide,vertexShader:`varying vec3 vLocal;void main(){vLocal=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,fragmentShader:`
   varying vec3 vLocal;uniform vec3 eye;uniform float intensity,salt;
   void main(){vec3 ray=normalize(vLocal-eye);vec3 inv=1.0/(ray+vec3(.00001));
    vec3 a=(vec3(-4.5,-2.8,0.0)-eye)*inv,b=(vec3(4.5,2.8,18.0)-eye)*inv;
    vec3 lo=min(a,b),hi=max(a,b);float enter=max(0.0,max(lo.x,max(lo.y,lo.z))),exitT=min(hi.x,min(hi.y,hi.z));
    float len=max(0.0,exitT-enter),sum=0.0;
    for(int i=0;i<8;i++){vec3 p=eye+ray*(enter+len*(float(i)+.5)/8.0);
     float z=max(p.z,.15);float radius=length(vec2(p.x/(.16+z*.23),(p.y+z*.037)/(.12+z*.11)));
     float body=(1.0-smoothstep(.22,1.0,radius))*exp(-z*.12)*(1.0-smoothstep(14.0,18.0,z));
     sum+=body*(.88+.12*sin(z*3.0+salt));
    }
    float alpha=clamp(sum*len*.018*intensity,0.0,.34);gl_FragColor=vec4(.96,.91,.76,alpha);
   }`});
  const mesh=new T.Mesh(box,m);mesh.renderOrder=3;group.add(mesh);return {mesh,side,uniforms};
 });
 const p=new T.Vector3();
 function tick(car,camera,night,snow,enabled,light){
  group.visible=!!(car?.g.visible&&night&&enabled&&light>0);if(!group.visible)return;
  group.position.copy(car.g.position);group.rotation.set(0,car.h||0,0);
  const w=car.m?.W||1.8,len=car.m?.L||4.3;for(const part of parts){part.mesh.position.set(part.side*w*.33,.76,len*.46);part.uniforms.intensity.value=(snow?1.18:.60)*light;}
  group.updateMatrixWorld(true);camera.getWorldPosition(p);for(const part of parts)part.uniforms.eye.value.copy(part.mesh.worldToLocal(p.clone()));
 }
 return {mesh:group,tick};
}
function create(T,scene,renderer,generated,sky,sun,ground){
 const oldEnv=scene.environment,dayLight={value:1},maps=snowMaps(T),road=snowMaps(T,256,true),replacements=new Map(),surfaces=[];
 const materials=generated.winterMaterials||{};
 for(const [key,m] of Object.entries(materials)){if(m?.isMeshStandardMaterial)replacements.set(m,snowMaterial(T,m,key==='asphalt'?road:maps,dayLight));}
 generated.group.traverse(o=>{
  if(!o.isMesh)return;
  const a=Array.isArray(o.material)?o.material:[o.material];
  if(a.some(m=>replacements.has(m)))surfaces.push([o,o.material,Array.isArray(o.material)?a.map(m=>replacements.get(m)||m):replacements.get(a[0])]);
 });
 // Exterior private paths use their own Lambert material; do not snow over
 // the garage floor or interior furniture that share it.
 const home=generated.home,h=home?.layout;let roofSnow=null;
 if(h){
  home.group.traverse(o=>{if(o.isMesh&&o.userData.privatePath){const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.94});surfaces.push([o,o.material,snowMaterial(T,m,road,dayLight)]);}});
  if(home.roof){roofSnow=new T.Mesh(new T.PlaneGeometry(h.w*2+.82,h.d*2+.82),snowMaterial(T,new T.MeshStandardMaterial({color:0xffffff}),maps,dayLight));roofSnow.rotation.x=-Math.PI/2;roofSnow.position.y=3.625;roofSnow.receiveShadow=true;roofSnow.visible=false;home.roof.add(roofSnow);}
 }
 const snowGround=(x,z)=>h&&Math.abs(x-h.x)<h.w&&Math.abs(z-h.z)<h.d?Infinity:ground(x,z);
 const weather=snowfall(T,scene,h),tire=tracks(T,scene,snowGround),dust=spray(T,scene,snowGround),headlights=beams(T,scene);
 const reflection=riverReflection(T,renderer,scene,generated,sky,[weather.mesh,tire.mesh,dust.mesh,headlights.mesh]);
 const oldSky=sky.material,hdri=new Map(),skyMaterial=new T.MeshBasicMaterial({side:T.BackSide,depthWrite:false,depthTest:false,fog:false});
 const hemisphere=scene.children.find(o=>o.isHemisphereLight);
 let currentSnow=null,currentNight=null,level=0,environmentOK=false;
 grade(T);
 function setSky(night,snow){
  const k=night+'-'+snow;
  try{
   if(!hdri.has(k)){
    const t=hdrTexture(T,night,snow),background=t.clone();background.mapping=T.UVMapping;background.needsUpdate=true;
    // Keep the sky radiance in the background; meter its IBL separately
    // so bright snow does not wash out vehicle paint or facades.
    const lightData=t.image.data.slice();for(let i=3;i<lightData.length;i+=4)lightData[i]=Math.max(0,lightData[i]-(night?1:2));
    const lightTexture=new T.DataTexture(lightData,t.image.width,t.image.height,T.RGBAFormat,T.UnsignedByteType);lightTexture.encoding=T.RGBEEncoding;lightTexture.mapping=T.EquirectangularReflectionMapping;lightTexture.minFilter=lightTexture.magFilter=T.LinearFilter;lightTexture.needsUpdate=true;
    const pmrem=new T.PMREMGenerator(renderer);let target;
    try{target=pmrem.fromEquirectangular(lightTexture);}finally{pmrem.dispose();lightTexture.dispose();}
    hdri.set(k,{background,target,source:t});
   }
   const entry=hdri.get(k);scene.environment=entry.target.texture;skyMaterial.map=entry.background;skyMaterial.needsUpdate=true;sky.material=skyMaterial;environmentOK=true;
  }catch(e){console.warn('City HDRI fallback',e);sky.material=oldSky;scene.environment=oldEnv;environmentOK=false;}
 }
 function setConditions(snow,night){
  if(snow!==currentSnow){for(const [mesh,normal,winter] of surfaces)mesh.material=snow?winter:normal;if(roofSnow)roofSnow.visible=snow;currentSnow=snow;renderer.shadowMap.needsUpdate=true;}
  if(night===currentNight&&snow===setConditions.snow)return;
  currentNight=night;setConditions.snow=snow;setSky(night,snow);
  dayLight.value=night?.13:1;
  const fog=night?(snow?0x253448:0x101b35):(snow?0xb9cbdc:0xc3d9ea);
  scene.fog?.color.set(fog);scene.background?.set?.(fog);
  sun.color.set(night?0xadc6fa:snow?0xe2ecff:0xffe2ba);sun.intensity=night?.15:snow?.83:1.15;
  if(hemisphere){hemisphere.color.set(night?0xa3bce6:snow?0xe2eeff:0xd6e5ff);hemisphere.groundColor.set(night?0x485b78:snow?0xa9b6c3:0x77705b);hemisphere.intensity=night?.20:snow?.59:.65;}
  renderer.toneMapping=T.CustomToneMapping;renderer.toneMappingExposure=night?.92:snow?.91:1.0;
 }
 function setProfile(p){
  const n=['Yengil','Muvozanat','Yuqori','Ultra'].indexOf(p?.name);level=Math.max(0,n);
  // Keep hardware shadow pass on the existing high quality tiers. Low
  // devices retain the game's inexpensive soft contact shadows.
  renderer.shadowMap.type=T.PCFSoftShadowMap;sun.shadow.normalBias=.035;sun.shadow.bias=-.0003;
  const map=level===3?2048:1024;
  if(sun.shadow.mapSize.x!==map){sun.shadow.mapSize.set(map,map);sun.shadow.map?.dispose();sun.shadow.map=null;renderer.shadowMap.needsUpdate=true;}
  const extent=level===3?85:65,sc=sun.shadow.camera;sc.left=sc.bottom=-extent;sc.right=sc.top=extent;sc.updateProjectionMatrix();
 }
 function tick(dt,p,camera,car,snow,night,beamPower=1){
  setConditions(!!snow,!!night);
  const b=budgets[level],scale=renderer.getPixelRatio();
  weather.tick(dt,p,!!snow,night,b,scale);tire.tick(car,!!snow,b.tracks);dust.tick(dt,car,!!snow,night,b,scale);
  headlights.tick(car,camera,night,snow,true,beamPower);
  reflection.tick(dt,camera,p,b,night,snow);
 }
 return {tick,setProfile,setConditions,invalidateLighting(){currentNight=null;},status:()=>({snow:currentSnow,night:currentNight,hdr:environmentOK,planar:reflection.active(),tier:level,flakes:budgets[level].flakes,snowSurfaces:surfaces.length})};
}
root.CityWinter={create,snowMaps,rutMaps,radianceData,noise,fbm,hdrTexture,budgets,grade};
})(typeof window!=='undefined'?window:globalThis);
