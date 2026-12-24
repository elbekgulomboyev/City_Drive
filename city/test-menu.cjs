const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
global.window=global;global.self=global;
const paint=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
function node(){
 const listeners={},classes=new Set(),attrs={};
 return {hidden:false,textContent:'',value:'auto',style:{},children:[],listeners,classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),toggle(k,v){if(v)classes.add(k);else classes.delete(k);}},
 append(c){this.children.push(c);},setAttribute(k,v){attrs[k]=v;},getAttribute(k){return attrs[k];},addEventListener(k,f){listeners[k]=f;},focus(){document.activeElement=this;},dispatchEvent(e){listeners[e.type]?.(e);},getContext:()=>paint};
}
const nodes={},el=id=>nodes[id]??=node();
global.document={hidden:false,body:node(),activeElement:null,getElementById:el,createElement:node,addEventListener(){},createElementNS(){const e={};return {width:1024,height:1024,addEventListener:(k,f)=>e[k]=f,removeEventListener:k=>delete e[k],set src(v){setImmediate(()=>e.load?.call(this));}}}};
const THREE=require('../engine-2.js');global.THREE=THREE;require('../engine-3.js');
require('./city-popup-lights.js');require('./city-tint.js');require('./city-garage.js');
const core=fs.readFileSync(path.join(__dirname,'../engine-4.js'),'utf8');
const parse=b=>new Promise((res,rej)=>new THREE.GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',res,rej));
const urls=[];
THREE.GLTFLoader.prototype.load=function(file,res,p,rej){urls.push(file);parse(fs.readFileSync(path.join(__dirname,'..',file))).then(res,rej);};
const flush=()=>new Promise(res=>setImmediate(res));
(async()=>{
 const names=['Ford Mustang Shelby GT500','Lamborghini Aventador'];
 const cars=[];
 for(const [i,key] of ['// ---- Ford Mustang Shelby GT500','// ---- Lamborghini Aventador'].entries()){
  const chunk=core.slice(core.indexOf(key));const b64=chunk.match(/atob\("([A-Za-z0-9+/=]+)"\)/)[1];
  const raw=await parse(Buffer.from(b64,'base64'));
  raw.scene.position.set(12,0,-8);cars.push({g:raw.scene,m:{n:names[i]}});
 }
 let now=40,renders=0,fixedStage=null,screenX=0,spin=0,modelBounds=null;
 const rigidLengths=new Map();
 const rendererRect={width:900,height:400};
 const renderer={toneMappingExposure:1.15,domElement:{getBoundingClientRect:()=>rendererRect},render(scene,camera){
  renders++;assert(scene.children.some(x=>x.isGroup),'preview pivot exists');assert(camera.right>camera.left);
  assert.equal(renderer.toneMappingExposure,.93,'only showroom exposure reduced');
  const lights=scene.children.filter(x=>x.isLight);
  assert(lights.reduce((n,x)=>n+x.intensity,0)<2.3,'studio lighting stays softly lit');
  for(const mesh of scene.children.filter(x=>x.isMesh&&x.name!=='showroom-car-shadow')){
   assert(mesh.material.isMeshBasicMaterial&&!mesh.material.toneMapped,'studio surfaces cannot be blown out by lighting or tone mapping');
   const color=mesh.material.color.clone().convertLinearToSRGB();
   assert(Math.max(color.r,color.g,color.b)<.72,'studio surface retains a muted color');
  }
  const fixed={background:scene.background.getHex(),camera:camera.position.toArray(),projection:camera.projectionMatrix.toArray(),floor:scene.children.filter(x=>x.isMesh&&x.name!=='showroom-car-shadow').map(x=>[x.uuid,x.position.toArray(),x.material.color.getHex()]),lights:scene.children.filter(x=>x.isLight).map(x=>[x.uuid,x.color.getHex(),x.intensity,x.position.toArray()])};
  if(fixedStage)assert.deepEqual(fixed,fixedStage,'background, lighting, floor and camera must not change across car swaps');else fixedStage=fixed;
  const pivot=scene.children.find(x=>x.isGroup),shadow=scene.getObjectByName('showroom-car-shadow');
  camera.updateMatrixWorld(true);screenX=pivot.position.clone().project(camera).x;spin=pivot.rotation.y;
  scene.updateMatrixWorld(true);
  assert(camera.isOrthographicCamera);
  assert(Math.abs((camera.right-camera.left)/(camera.top-camera.bottom)-rendererRect.width/rendererRect.height)<1e-9,'use actual canvas aspect');
  assert.deepEqual(pivot.scale.toArray(),[1,1,1]);
  const model=pivot.children[0];assert(model.scale.x===model.scale.y&&model.scale.y===model.scale.z,'uniform preview scale');
  modelBounds=new THREE.Box3();
  for(const mesh of model.children){mesh.geometry.computeBoundingBox();modelBounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrix));}
  const b=modelBounds,c=b.getCenter(new THREE.Vector3()),s=b.getSize(new THREE.Vector3());
  const corners=[new THREE.Vector3(b.min.x,c.y,b.min.z),new THREE.Vector3(b.max.x,c.y,b.min.z),new THREE.Vector3(b.min.x,c.y,b.max.z),new THREE.Vector3(b.max.x,c.y,b.max.z)].map(p=>p.applyMatrix4(model.matrixWorld));
  const distances=[corners[0].distanceTo(corners[1]),corners[0].distanceTo(corners[2]),corners[0].distanceTo(corners[3])];
  const last=rigidLengths.get(model.uuid);
  if(last)distances.forEach((d,i)=>assert(Math.abs(d-last[i])<1e-5,'rigid dimensions do not change as car turns'));else rigidLengths.set(model.uuid,distances);
  const projected=corners.map(p=>p.clone().project(camera));
  const pixels=(a,b)=>Math.hypot((a.x-b.x)*rendererRect.width/2,(a.y-b.y)*rendererRect.height/2);
  assert(Math.abs(pixels(projected[0],projected[1])-pixels(projected[2],projected[3]))<1e-4,'equal lengths at front and rear project equally, not perspective stretched');
  assert(Math.abs(pivot.position.x-shadow.position.x)<1e-6&&Math.abs(pivot.position.z-shadow.position.z)<1e-6,'shadow travels with the car');
 }};
 const storage=new Map([['city-drive-quality','low'],['city-drive-starting-car','Nissan GT-R'],['city-drive-player-name','Elbek'],['city-drive-play-count','2']]);
 let countObserver=null;
 Object.assign(global,{innerWidth:1200,innerHeight:400,matchMedia:q=>({matches:q.includes('landscape')}),localStorage:{getItem(k){return storage.get(k)||null;},setItem(k,v){storage.set(k,v);}},MutationObserver:class{constructor(f){countObserver=f;}observe(){}disconnect(){}},Event:class Event{constructor(type){this.type=type;}}});
 el('driverCar').options=['Ford Mustang Shelby GT500','Lamborghini Aventador',...CityGarage.VEHICLES.map(m=>m.n)].map(value=>({value}));
 el('driverCar').value='Ford Mustang Shelby GT500';el('nm').value='';
 const context=vm.createContext({window:global,THREE,MUS:true,LAM:true,cars,R:renderer,console,Event:global.Event,performance:{now:()=>now}});
 el('menuPanel').hidden=true;el('menuCarInfo').hidden=true;
 vm.runInContext(fs.readFileSync(path.join(__dirname,'city-menu.js'),'utf8'),context);
 assert.equal(el('quality').value,'low');
 el('openSettings').listeners.click();assert.equal(el('menuPanel').hidden,false);assert.equal(el('menuSettings').hidden,false);
 el('closeMenuPanel').listeners.click();assert.equal(el('menuPanel').hidden,true);
 assert.equal(el('driverCar').value,'Nissan GT-R');assert.equal(el('nm').value,'Elbek','stored user-entered name is restored');
 for(const [key,title] of [['Garage','Garaj'],['Tuning','Tuning'],['Missions','Missiyalar'],['Shop','Avtosalon'],['Multiplayer','Multiplayer'],['Profile','Profil']]){
  el('open'+key).listeners.click();assert(!el('menuPanel').hidden);assert.equal(el('menuPanelTitle').textContent,title);assert(!el('menu'+key).hidden);assert(el('menuActions').inert);
  el('closeMenuPanel').listeners.click();assert(el('menuPanel').hidden);assert(!el('menuActions').inert);
 }
 el('openGarage').listeners.click();assert.equal(el('garageCars').children.length,9);assert.equal(el('garageCars').children[7].getAttribute('aria-pressed'),'true');el('garageCars').children[8].listeners.click();assert.equal(el('garageCars').children[8].getAttribute('aria-pressed'),'true');assert.equal(el('garageCars').children[7].getAttribute('aria-pressed'),'false');assert.equal(el('driverCar').value,'Mazda RX-7');assert.equal(storage.get('city-drive-starting-car'),'Mazda RX-7');el('closeMenuPanel').listeners.click();
 el('openProfile').listeners.click();assert.equal(el('profileCar').textContent,'Mazda RX-7');el('nm').value='Elbek Test';el('nm').listeners.input();assert.equal(storage.get('city-drive-player-name'),'Elbek Test');assert.equal(el('profilePlayCount').textContent,'2');el('nm').value='   ';el('nm').listeners.blur();assert.equal(el('nm').value,'');assert.equal(storage.get('city-drive-player-name'),'');el('closeMenuPanel').listeners.click();
 assert.equal(el('shopCars').children.length,9);
 document.body.classList.add('play');countObserver();countObserver();assert.equal(storage.get('city-drive-play-count'),'3');document.body.classList.remove('play');
 async function frame(t){now=t;global.cityMenuFrame(now);assert.equal(renderer.toneMappingExposure,1.15,'game exposure restored');await flush();}
 await frame(40);await frame(400);
 assert.equal(el('menuCarName').textContent,names[0]);assert.equal(el('menuCarInfo').hidden,false);
 // The first car enters from outside the right edge, rotates on the stage,
 // leaves the left edge, and the next enters from the right at 3 seconds.
 assert(screenX>1.1,'first car starts outside right side');
 await frame(700);assert(screenX>0&&screenX<1.1,'smooth entry from right');
 await frame(1050);assert(Math.abs(screenX)<.001,'first car centered');
 function assertProportions(original,label){
  const originalSize=new THREE.Box3().setFromObject(original).getSize(new THREE.Vector3()),size=modelBounds.getSize(new THREE.Vector3());
  assert(Math.abs(size.x/size.z-originalSize.x/originalSize.z)<.002,label+' original width/length');
  assert(Math.abs(size.y/size.z-originalSize.y/originalSize.z)<.002,label+' original height/length');
 }
 assertProportions(cars[0].g,'Mustang');
 const yaw=spin;await frame(2000);assert(Math.abs((spin-yaw)-950*Math.PI*2/12000)<1e-9,'slow turntable rotates at 30 degrees per second');
 assert(Math.abs(screenX)<.001,'turntable position remains centered');
 await frame(2750);assert.equal(el('menuCarName').textContent,names[0]);
 await frame(3075);assert(screenX<0,'first car travels left');
 await frame(3360);assert(screenX<-.8,'first car nearly off left edge');
 await frame(3400);assert.equal(el('menuCarName').textContent,names[1]);
 assert(screenX>1.1,'second car enters from outside right side');
 await frame(4050);assert(Math.abs(screenX)<.001,'second car centered');assertProportions(cars[1].g,'Lamborghini');
 assert.equal(urls.filter(s=>s.endsWith('gtr.glb')).length,1,'next car preloaded');
 const cached=await CityGarage.loadOne(THREE,CityGarage.VEHICLES.find(m=>m.id==='gtr'));
 assert.equal(urls.filter(s=>s.endsWith('gtr.glb')).length,1);
 await frame(5750);assert.equal(el('menuCarName').textContent,names[1]);
 await frame(6075);assert(screenX<0,'second car leaves left');
 await frame(6360);assert(screenX<-.8,'second car nearly off left edge');
 await frame(6400);
 assert.equal(el('menuCarName').textContent,'Nissan GT-R');assert(screenX>1.1,'third car enters right');
 await frame(7050);
 assertProportions((await parse(fs.readFileSync(path.join(__dirname,'../assets/garage/gtr.glb')))).scene,'Nissan GT-R');
 // Compare the complained-about Dodge Challenger with its original GLB.
 const challengerSpec=CityGarage.VEHICLES.find(m=>m.id==='challenger');
 const challenger=await CityGarage.loadOne(THREE,challengerSpec);
 const originalChallenger=await parse(fs.readFileSync(path.join(__dirname,'../assets/garage/challenger.glb')));
 const originalSize=new THREE.Box3().setFromObject(originalChallenger.scene).getSize(new THREE.Vector3());
 const gameSize=new THREE.Box3().setFromObject(challenger.g).getSize(new THREE.Vector3());
 assert(Math.abs(gameSize.x-challengerSpec.W)<.002&&Math.abs(gameSize.z-challengerSpec.L)<.002,'game collider dimensions preserved');
 await frame(8750);await frame(9075);await frame(9360);await frame(9400);
 assert.equal(el('menuCarName').textContent,'Dodge Challenger 2015');
 await frame(10050);
 const previewSize=modelBounds.getSize(new THREE.Vector3());
 assert(Math.abs(previewSize.x/previewSize.z-originalSize.x/originalSize.z)<.002,'showroom preserves original Challenger width/length');
 assert(Math.abs(previewSize.y/previewSize.z-originalSize.y/originalSize.z)<.002,'showroom preserves original Challenger height/length');
 await frame(10400);await frame(11000);await frame(11700);
 // The remaining four carousel cars use precisely the same model-only path.
 let nextShown=9400;
 for(const id of ['rx7','charger','ae86','nissan180']){
  const spec=CityGarage.VEHICLES.find(m=>m.id===id);
  const original=await parse(fs.readFileSync(path.join(__dirname,'../assets/garage/'+id+'.glb')));
  const game=await CityGarage.loadOne(THREE,spec);
  await frame(nextShown+2350);await frame(nextShown+2700);await frame(nextShown+2960);
  nextShown+=3000;await frame(nextShown);
  assert.equal(el('menuCarName').textContent,spec.n);
  await frame(nextShown+650);assertProportions(original.scene,spec.n);
  await frame(nextShown+1250);await frame(nextShown+1850);
  const dims=new THREE.Box3().setFromObject(game.g).getSize(new THREE.Vector3());
  assert(Math.abs(dims.x-spec.W)<.002&&Math.abs(dims.z-spec.L)<.002,spec.n+' driving dimensions unchanged');
 }
 assert.equal(cached.g.parent,null);assert.deepEqual(cars[0].g.position.toArray(),[12,0,-8]);
 // Preview must stop in portrait, hidden tabs and loading, resume in landscape.
 document.body.classList.add('m');global.matchMedia=()=>({matches:false});let before=renders;await frame(26000);assert.equal(renders,before);
 global.matchMedia=q=>({matches:q.includes('landscape')});global.cityLoading=true;await frame(26500);assert.equal(renders,before);global.cityLoading=false;
 await frame(27000);assert(renders>before);
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'city-menu.css'),'utf8');
 assert.equal((html.match(/id="open(?:Garage|Tuning|Missions|Shop|Multiplayer|Profile|Settings|Controls)"/g)||[]).length,8);assert(css.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));assert(/garage-open \.menu-panel-card\{[^}]*overflow:hidden/.test(css),'garage card clips overflowing content');assert(/garage-open #menuGarage\{[^}]*overflow-y:auto/.test(css),'only the garage content scrolls');assert(css.includes('left:var(--menu-left);bottom:var(--menu-bottom)'));for(const card of el('garageCars').children){assert(fs.existsSync(path.join(__dirname,'..',card.children[0].src)));}assert.equal((html.match(/id="driverCar"/g)||[]).length,1);assert.equal((html.match(/id="nm"/g)||[]).length,1);assert(html.includes('id="nm" type="text" placeholder="Ism kiriting..." value=""'));assert(core.includes("$('nm').value.trim()||'Mehmon'"));assert(!html.includes('portraitContinue'));assert(!html.includes('menuFade'));assert(!css.includes('menuFade'));assert(!/id="menu(?:Prev|Next|CarDots)"/.test(html));assert.equal((html.match(/id="quality"/g)||[]).length,1);assert(css.includes('body.m #menu{visibility:hidden!important}'));
 assert(core.includes("M&&innerHeight>=innerWidth"));assert(core.includes("window.cityMenuFrame?.(now)"));
 console.log('PASS eight icon dialogs and visual garage cards, garage/profile persistence, catalog and play counter; original proportions of all eight GLB cars, rigid dimensions and equal front/rear orthographic projection; 3-second slide-left/right and rotation with invariant background and prefetch, automatic Nissan change without switch buttons, shared cache, settings, portrait/loading pause');
})().catch(e=>{console.error(e);process.exitCode=1});
