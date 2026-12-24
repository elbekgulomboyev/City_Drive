/* A lightweight showroom reusing the renderer and original in-game models. */
(function(root){
'use strict';
const doc=root.document;
const el=id=>doc.getElementById(id);
const menu=el('menu'),panel=el('menuPanel'),quality=el('quality');
const actions=el('menuActions'),close=el('closeMenuPanel'),driver=el('driverCar'),name=el('nm');
const settingFields=root.CitySettings?.bind(doc,quality)||[],economy=root.CityEconomy;
const sections=[
 ['Settings','Sozlamalar',[quality,...settingFields]],['Controls','Boshqaruv',[]],
 ['Garage','Garaj',[]],['Tuning','Tuning',[]],['Missions','Missiyalar',economy?.menuFields()||[]],
 ['Shop','Avtosalon',[]],['Multiplayer','Multiplayer',['mpServer','mpName','mpCreate','mpCode','mpJoin','mpCopy','mpInvite','mpLeave','mpStart'].map(el).filter(Boolean)],['Profile','Profil',[name]]
].map(([key,title,fields])=>({title,fields,button:el('open'+key),view:el('menu'+key)}));
const readStore=key=>{try{return root.localStorage.getItem(key);}catch(e){return null;}};
const saveStore=(key,value)=>{try{root.localStorage.setItem(key,String(value));}catch(e){}};
const carNames=Array.from(driver.options||[],o=>o.value);
let playCount=Number(readStore('city-drive-play-count')||0);
if(!Number.isSafeInteger(playCount)||playCount<0)playCount=0;
let focusReturn=null,activeSection=null;
function refreshProfile(){
 el('profileCar').textContent=driver.value;
 el('profilePlayCount').textContent=String(playCount);
}
function open(section){
 focusReturn=section.button;activeSection=section;panel.hidden=false;actions.inert=true;
 el('menuPanelTitle').textContent=section.title;
 panel.classList.toggle('garage-open',section.title==='Garaj');
 panel.classList.toggle('settings-open',section.title==='Sozlamalar');
 panel.classList.toggle('missions-open',section.title==='Missiyalar');
 panel.classList.toggle('shop-open',section.title==='Avtosalon');
 if(section.title==='Avtosalon')refreshShop();
 if(section.title==='Missiyalar')economy?.refreshDay();
 sections.forEach(s=>{s.view.hidden=s!==section;});
 if(section.title==='Profil')refreshProfile();
 close.focus();
}
function dismiss(){panel.hidden=true;panel.classList.remove('garage-open');panel.classList.remove('settings-open');panel.classList.remove('missions-open');panel.classList.remove('shop-open');actions.inert=false;focusReturn?.focus();focusReturn=null;activeSection=null;}
sections.forEach(section=>section.button.addEventListener('click',()=>open(section)));
close.addEventListener('click',dismiss);
panel.addEventListener('click',e=>{if(e.target===panel)dismiss();});
doc.addEventListener('keydown',e=>{
 if(panel.hidden)return;
 if(e.key==='Escape'){e.preventDefault();dismiss();}
 if(e.key==='Tab'){
  const buttons=[close,...(activeSection?.title==='Garaj'?garageButtons:(activeSection?.fields||[]))].filter(b=>!b.disabled&&!b.closest?.('[hidden]'));
  const i=buttons.indexOf(doc.activeElement);
  const next=i<0?(e.shiftKey?buttons.length-1:0):(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length;
  e.preventDefault();buttons[next].focus();
 }
});
const storedQuality=readStore('city-drive-quality');
if(['auto','low','sharp','high'].includes(storedQuality)){quality.value=storedQuality;quality.dispatchEvent(new Event('change'));}
quality.addEventListener('change',()=>saveStore('city-drive-quality',quality.value));
const storedCar=readStore('city-drive-starting-car');
const owned=n=>!economy||economy.owns(n);
if(carNames.includes(storedCar)&&owned(storedCar))driver.value=storedCar;
else if(economy){driver.value=economy.FREE;saveStore('city-drive-starting-car',driver.value);}
const garageButtons=[],garageBadges=[],shopRows=[];
const thumbIds=['mustang-fixed','lambo','challenger','nissan180','charger','humvee','ae86','gtr','rx7'];
function refreshGarage(){
 garageButtons.forEach((b,i)=>{
  const n=carNames[i],locked=!owned(n);
  b.disabled=locked;b.classList.toggle('locked',locked);b.setAttribute('aria-pressed',String(!locked&&n===driver.value));
  garageBadges[i].textContent=locked?'QULFLANGAN':n===economy?.FREE?'BEPUL':economy?'SOTIB OLINGAN':'';
  garageBadges[i].hidden=!economy;
 });
}
function thumbnail(i){
 const img=doc.createElement('img');img.src='city/garage-thumbs/'+thumbIds[i]+'.webp';img.alt='';img.loading='lazy';img.decoding='async';img.width=512;img.height=300;return img;
}
function refreshShop(){
 if(!economy)return;
 const balance=economy.snapshot().balance;
 for(const {carName,button,cost,card} of shopRows){
  const have=owned(carName),price=economy.price(carName);
  const selected=have&&driver.value===carName;
  cost.textContent=price===0?'BEPUL':economy.money(price);
  button.textContent=selected?'TANLANGAN':have?'GARAJDA TANLASH':balance>=price?'SOTIB OLISH':'PUL YETARLI EMAS';
  button.disabled=selected||(!have&&balance<price);
  card.classList.toggle('owned',have);
 }
}
for(const [i,carName] of carNames.entries()){
 const b=doc.createElement('button');b.type='button';b.className='garage-car';
 const label=doc.createElement('span');label.textContent=carName;
 const badge=doc.createElement('small');badge.className='garage-ownership';badge.hidden=!economy;
 b.append(thumbnail(i));b.append(label);b.append(badge);el('garageCars').append(b);garageButtons.push(b);garageBadges.push(badge);
 b.addEventListener('click',()=>{if(!owned(carName))return;driver.value=carName;driver.dispatchEvent(new Event('change'));});
 const li=doc.createElement('li');
 if(economy){
  li.className='shop-car';li.append(thumbnail(i));
  const title=doc.createElement('h3');title.textContent=carName;
  const cost=doc.createElement('strong');cost.className='shop-cost';
  const button=doc.createElement('button');button.type='button';button.className='shop-buy';
  button.addEventListener('click',()=>{
   if(!owned(carName)&&!economy.buy(carName))return;
   driver.value=carName;driver.dispatchEvent(new Event('change'));
   refreshGarage();refreshShop();
  });
  li.append(title);li.append(cost);li.append(button);shopRows.push({carName,button,cost,card:li});
 }else li.textContent=carName;
 el('shopCars').append(li);
}
sections.find(s=>s.title==='Avtosalon').fields.push(...shopRows.map(r=>r.button));
driver.addEventListener('change',()=>{
 if(!owned(driver.value))driver.value=economy.FREE;
 if(carNames.includes(driver.value))saveStore('city-drive-starting-car',driver.value);
 refreshProfile();refreshGarage();refreshShop();
});
root.cityOwnershipChanged=()=>{refreshGarage();refreshShop();};
refreshGarage();refreshShop();
try{if(root.sessionStorage?.getItem('city-open-shop')==='1'){root.sessionStorage.removeItem('city-open-shop');open(sections.find(s=>s.title==='Avtosalon'));}}catch(_){}
const storedName=readStore('city-drive-player-name');
if(storedName&&storedName.trim())name.value=storedName.trim().slice(0,24);
name.addEventListener('input',()=>saveStore('city-drive-player-name',name.value.trim().slice(0,24)));
name.addEventListener('blur',()=>{name.value=name.value.trim().slice(0,24);saveStore('city-drive-player-name',name.value);});
refreshProfile();
// Count a successfully started game, not an attempted Play or a page load.
if(root.MutationObserver){
 let counted=false;
 const observer=new root.MutationObserver(()=>{
  if(!counted&&doc.body.classList.contains('play')){
    counted=true;playCount++;saveStore('city-drive-play-count',playCount);refreshProfile();observer.disconnect();
  }
 });
 observer.observe(doc.body,{attributes:true,attributeFilter:['class']});
}
if(root.webglUnavailable||typeof THREE==='undefined')return;
try{
const stage=new THREE.Scene();
// Muted studio surfaces keep their own colour instead of overexposing under car lights.
const studioColor=hex=>new THREE.Color(hex).convertSRGBToLinear();
stage.background=studioColor(0x25313e);
stage.add(new THREE.HemisphereLight(0xf0f7ff,0x7b8499,.65));
for(const [color,power,x,y,z] of [[0xfff2e1,.95,5,8,4],[0x9ad2ff,.42,-6,5,-4],[0xffffff,.22,0,8,8]]){
 const light=new THREE.DirectionalLight(color,power);light.position.set(x,y,z);stage.add(light);
}
const floor=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshBasicMaterial({color:studioColor(0x303c49),toneMapped:false}));
floor.rotation.x=-Math.PI/2;floor.position.y=-.045;stage.add(floor);
const ring=new THREE.Mesh(new THREE.RingGeometry(3.18,3.21,96),new THREE.MeshBasicMaterial({color:studioColor(0xb59a58),toneMapped:false,transparent:true,opacity:.38,side:THREE.DoubleSide}));
ring.rotation.x=-Math.PI/2;ring.position.y=-.034;stage.add(ring);
const platform=new THREE.Mesh(new THREE.CircleGeometry(3.15,96),new THREE.MeshBasicMaterial({color:studioColor(0x414f5e),toneMapped:false}));
platform.rotation.x=-Math.PI/2;platform.position.y=-.038;stage.add(platform);
const cv=doc.createElement('canvas');cv.width=cv.height=128;
const x=cv.getContext('2d'),g=x.createRadialGradient(64,64,8,64,64,64);
g.addColorStop(0,'rgba(0,0,0,.68)');g.addColorStop(.55,'rgba(0,0,0,.5)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,128,128);
const shadow=new THREE.Mesh(new THREE.PlaneGeometry(3.8,5.9),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv),transparent:true,depthWrite:false}));
shadow.name='showroom-car-shadow';shadow.rotation.x=-Math.PI/2;shadow.position.y=-.025;stage.add(shadow);
const camera=new THREE.OrthographicCamera(-6,6,4,-4,.1,120);camera.position.set(7,2.95,8.2);camera.lookAt(0,.78,0);
const pivot=new THREE.Group();stage.add(pivot);
// The camera never moves. Travel along its horizontal axis, so a car goes
// right-to-left on screen, even though the stage uses an angled 3D camera.
const screenRight=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);
screenRight.y=0;screenRight.normalize();
const clamp01=t=>Math.max(0,Math.min(1,t));
const easeOut=t=>1-Math.pow(1-t,3);
const easeIn=t=>t*t*t;
const garage=root.CityGarage;
const entries=[
 {name:'Ford Mustang Shelby GT500',built:'mustang'},
 {name:'Lamborghini Aventador',built:'lambo'},
 ...['gtr','challenger','rx7','charger','ae86','nissan180'].map(id=>({name:garage.VEHICLES.find(m=>m.id===id).n,model:garage.VEHICLES.find(m=>m.id===id)}))
];
const SWITCH_MS=3000,SLIDE_MS=650,ROTATION_MS=12000;
let current=-1,desired=0,loading=false,pending=null,nextPreview=null,last=0,shown=0,exitAt=null,waitingAt=0,requestId=0,attempts=0;
const reduced=root.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canShow=()=>!root.cityLoading&&!doc.hidden&&menu.style.display!=='none'&&!(doc.body.classList.contains('m')&&!root.matchMedia('(orientation:landscape)').matches);
// Share geometry/materials, but never move or mutate an actual gameplay object.
// Baked relative transforms avoid copying wheel/driver userData references.
function snapshot(car){
 const src=car.g;src.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(src.matrixWorld).invert();
 const model=new THREE.Group();
 // Undo the physics-only, axis-by-axis size normalization for showroom
 // assets. Then apply a single uniform scale to the complete rigid car.
 const original=src.userData.showroomOriginalScale;
 const restore=new THREE.Matrix4();
 if(Array.isArray(original)&&original.length===3&&original.every(n=>Number.isFinite(n)&&n>0))restore.makeScale(...original);
 src.traverse(o=>{
   if(!o.isMesh)return;
   for(let p=o;p&&p!==src;p=p.parent)if(!p.visible)return;
   const mesh=new THREE.Mesh(o.geometry,o.material);mesh.matrixAutoUpdate=false;
   mesh.matrix.multiplyMatrices(inv,o.matrixWorld).premultiply(restore);mesh.matrixWorldNeedsUpdate=true;model.add(mesh);
 });
 model.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(model);if(box.isEmpty())throw Error('Bo‘sh avtomobil');
 const sz=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3()),scale=4.95/Math.max(sz.x,sz.z);
 model.scale.setScalar(scale);model.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
 return model;
}
async function getCar(entry){
 if(entry.built){
  const ready=entry.built==='mustang'?MUS:LAM;
  if(!ready)return null;
  return cars.find(c=>c.m.n===entry.name)||null;
 }
 return garage.loadOne(THREE,entry.model);
}
function show(model,index,now){
 pivot.clear();pivot.add(model);
 current=index;shown=now;exitAt=null;attempts=0;el('menuCarName').textContent=entries[index].name;el('menuCarInfo').hidden=false;
 menu.classList.add('showroom-ready');
 // Prepare the next car, not the stage. At 3 seconds the renderer can
 // replace just the model without changing lights, floor or background.
 nextPreview=null;
 const nextIndex=(index+1)%entries.length;
 getCar(entries[nextIndex]).then(car=>{
  if(car&&current===index&&desired===index&&!root.cityLoading)nextPreview={model:snapshot(car),index:nextIndex};
 }).catch(()=>{});
}
function request(index){
 desired=(index+entries.length)%entries.length;pending=null;exitAt=null;requestId++;loading=false;waitingAt=0;attempts=0;
}
function tryLoad(now){
 if(loading||pending||now<waitingAt)return;
 const id=requestId,index=desired;
 loading=true;
 getCar(entries[index]).then(car=>{
  if(id!==requestId)return;
  if(!car){waitingAt=performance.now()+220;if(++attempts>30)request(index+1);return;}
  pending={model:snapshot(car),index};
 }).catch(e=>{
  if(id!==requestId)return;
  console.warn('Showroom model',entries[index].name,e);request(index+1);
 }).finally(()=>{if(id===requestId)loading=false;});
}
root.cityMenuFrame=now=>{
 if(!canShow())return;
 // Only render at modest frame rates on mobile and stop the moment Play loads.
 const mobile=doc.body.classList.contains('m'),delta=last?now-last:0;
 if(delta&&delta<(mobile?42:33))return;last=now;
 const slide=reduced?0:SLIDE_MS;
 // Hold the current preview in place while the settings/help dialog is open.
 if(!panel.hidden&&current>=0){shown+=delta;if(exitAt!==null)exitAt+=delta;}
 if(panel.hidden&&current>=0&&current===desired&&now-shown>=SWITCH_MS-slide){
   request(current+1);
   if(nextPreview?.index===desired){
     pending=nextPreview;nextPreview=null;
     // Begin departure during the last 650ms of the 3-second cycle.
     exitAt=shown+SWITCH_MS-slide;
   }
 }
 if(current!==desired)tryLoad(now);
 if(pending&&(current<0||panel.hidden)){
   // If a model is delayed, keep the old car visible until the next is ready.
   if(current>=0&&exitAt===null)exitAt=now;
   if(current<0||now-exitAt>=slide){
     const next=pending;pending=null;show(next.model,next.index,now);
   }
 }
 if(current<0)return;
 // Match the rendered canvas itself: mobile browser chrome or safe-area
 // changes must not stretch one axis relative to the other.
 const rect=R.domElement?.getBoundingClientRect?.();
 const w=Math.max(1,rect?.width||root.innerWidth),h=Math.max(1,rect?.height||root.innerHeight),aspect=w/h;
 // Frame the car at the exact center, between the left brand and right icon rail.
 const halfH=Math.max(3.1,5.75/(aspect*.53)/2),halfW=halfH*aspect;
 camera.left=-halfW;camera.right=halfW;camera.top=halfH;camera.bottom=-halfH;camera.updateProjectionMatrix();
 // Move only the car and its shadow. Extra 4 vehicle-metres beyond each
 // viewport edge make the entire model disappear before the swap occurs.
 const age=Math.max(0,now-shown);
 let travel=0;
 if(!reduced){
   if(exitAt!==null)travel=(camera.left-4)*easeIn(clamp01((now-exitAt)/slide));
   else if(age<slide)travel=(camera.right+4)*(1-easeOut(clamp01(age/slide)));
   pivot.rotation.y=-.35+age*Math.PI*2/ROTATION_MS;
 }
 pivot.scale.setScalar(1);
 pivot.position.copy(screenRight).multiplyScalar(travel);
 shadow.position.set(pivot.position.x,-.025,pivot.position.z);
 shadow.rotation.z=pivot.rotation.y;
 // Only dim the showroom exposure; gameplay still uses its own setting.
 const savedExposure=R.toneMappingExposure;
 try{R.toneMappingExposure=.93;R.render(stage,camera);}finally{R.toneMappingExposure=savedExposure;}
};
}catch(e){console.warn('Showroom unavailable',e);}
})(window);
