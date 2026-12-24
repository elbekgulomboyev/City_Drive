/* Two exclusive garage floor services, using the existing economy and renderer. */
(function(root){
'use strict';
const PRICE_PER_DAMAGE=3;
const THUMBS={
 'Ford Mustang Shelby GT500':'mustang-fixed','Lamborghini Aventador':'lambo',
 'Dodge Challenger 2015':'challenger','Nissan 180MX 1994':'nissan180',
 'Dodge Charger':'charger','Humvee':'humvee','Toyota AE86':'ae86',
 'Nissan GT-R':'gtr','Mazda RX-7':'rx7'
};
function layout(h){
 if(!h)return null;
 // Small walk-up service points along the garage's inner dividing wall.
 // Neither marker occupies the central driving lane or the doorway.
 const size=1.8,gap=.7,x=h.x+h.split+1.48;
 if(h.w-h.split<5||h.d<6)return null;
 const z=h.z+h.d*.20;
 const margin=.23;
 const parking={x:h.x+(h.split+h.w)/2,z:h.z,
   width:h.w-h.split-2*margin,length:2*h.d-2*margin};
 const pad=(id,at,color,label)=>({id,x,z:at,width:size,length:size,color,label,parking});
 const repair=pad('repair',z,0xffcb55,'TA’MIRLASH');
 const exchange=pad('exchange',z+size+gap,0x65c7fa,'AVTOSALON / GARAJ');
 // Keep the original vehicle parking position separate from the little
 // interaction point. A newly purchased car must never spawn on a player.
 exchange.spawn={...h.car};
 return {repair,exchange};
}
function contains(zone,p,margin=0){
 return !!zone&&!!p&&Math.abs(p.x-zone.x)<=zone.width/2+margin&&Math.abs(p.z-zone.z)<=zone.length/2+margin&&(p.y??0)<2.8;
}
function fits(zone,c){
 const p=c?.g?.position,m=c?.m;
 if(!zone||!p||!m||c.g.visible===false||(p.y??0)>1.5)return false;
 const bay=zone.parking||zone;
 const a=c.h??c.g.rotation?.y??0,cs=Math.abs(Math.cos(a)),sn=Math.abs(Math.sin(a));
 return Math.abs(p.x-bay.x)+cs*m.W/2+sn*m.L/2<=bay.width/2+.08 &&
   Math.abs(p.z-bay.z)+sn*m.W/2+cs*m.L/2<=bay.length/2+.08;
}
const stopped=c=>!!c&&Math.abs(c.speed||0)<=.65&&!root.CityVehicleJump?.airborne?.(c);
const repairCost=health=>Math.ceil(Math.max(0,Math.min(100,100-(Number.isFinite(health)?health:100))))*PRICE_PER_DAMAGE;
function nearbyCar(zone,state,ownedOnly=false){
 const p=state.player,eco=root.CityEconomy;
 return (state.cars||[]).filter(c=>fits(zone,c)&&stopped(c)&&(!ownedOnly||(!c.fromTraffic&&eco?.owns(c.m.n))))
   .sort((a,b)=>(ownedOnly?Number(b.m.n===state.selected)-Number(a.m.n===state.selected):0)||
     Math.hypot(a.g.position.x-p.x,a.g.position.z-p.z)-Math.hypot(b.g.position.x-p.x,b.g.position.z-p.z))[0]||null;
}
function status(zones,state){
 if(!zones||!state||state.blocked)return null;
 const pos=state.driving?state.vehicle?.g?.position:state.player;
 const zone=[zones.repair,zones.exchange].find(z=>contains(z,pos));
 if(!zone)return null;
 if(state.driving&&(!fits(zone,state.vehicle)||!stopped(state.vehicle)))
   return {zone,car:null,enabled:false,message:'Mashinani garaj ichida to‘xtating'};
 if(zone.id==='repair'){
   const car=state.driving?state.vehicle:nearbyCar(zone,state);
   return {zone,car,enabled:!!car,message:car?'Avtomobilni ta’mirlash':'Avtomobilni garajga qo‘ying'};
 }
 if(state.taxiActive)return {zone,car:null,enabled:false,message:'Avval taksi buyurtmasini tugating'};
 if(state.driving&&(state.vehicle.fromTraffic||!root.CityEconomy?.owns(state.vehicle.m.n)))
   return {zone,car:null,enabled:false,message:'Faqat shaxsiy mashinani almashtiring'};
 return {zone,car:state.driving?state.vehicle:nearbyCar(zone,state,true),enabled:true,message:'Sotib olish yoki almashtirish'};
}
function decorate(T,h,parent){
 const zones=layout(h);if(!zones)return null;
 const group=new T.Group();group.name='Garaj xizmat zonalari';parent.add(group);
 for(const z of Object.values(zones)){
   const x=z.x-h.x,zz=z.z-h.z;
   const tint=new T.MeshBasicMaterial({color:z.color,transparent:true,opacity:.24,depthWrite:false});
   const fill=new T.Mesh(new T.PlaneGeometry(z.width,z.length),tint);
   fill.rotation.x=-Math.PI/2;fill.position.set(x,.069,zz);group.add(fill);
   const line=new T.MeshBasicMaterial({color:z.color});
   const add=(w,d,px,pz)=>{const mesh=new T.Mesh(new T.PlaneGeometry(w,d),line);mesh.rotation.x=-Math.PI/2;mesh.position.set(px,.075,pz);group.add(mesh);};
   const t=.075;for(const side of [-1,1]){
     add(z.width,t,x,zz+side*z.length/2);add(t,z.length,x+side*z.width/2,zz);
   }
   if(root.document?.createElement&&T.CanvasTexture){
     const canvas=root.document.createElement('canvas');canvas.width=768;canvas.height=144;
     const ctx=canvas.getContext('2d');
     if(ctx){
       ctx.fillStyle='#182431';ctx.fillRect(0,0,768,144);
       ctx.fillStyle='#'+z.color.toString(16).padStart(6,'0');ctx.fillRect(0,0,12,144);
       ctx.font='bold 54px sans-serif';ctx.fillText(z.label,34,91);
       const texture=new T.CanvasTexture(canvas);if(T.sRGBEncoding)texture.encoding=T.sRGBEncoding;
       const sign=new T.Mesh(new T.PlaneGeometry(2.15,.40),new T.MeshBasicMaterial({map:texture}));
       sign.position.set(h.split+.17,1.97,zz);sign.rotation.y=Math.PI/2;group.add(sign);
       // Billboard icons float above each marked bay, below the garage roof.
       if(T.Sprite&&T.SpriteMaterial){
         const icon=root.document.createElement('canvas');icon.width=icon.height=128;
         const ic=icon.getContext('2d');
         if(ic){
           ic.fillStyle='#14202e';ic.beginPath();ic.arc(64,64,57,0,Math.PI*2);ic.fill();
           const color='#'+z.color.toString(16).padStart(6,'0');
           ic.strokeStyle=color;ic.lineWidth=5;ic.beginPath();ic.arc(64,64,54,0,Math.PI*2);ic.stroke();
           ic.strokeStyle=color;ic.lineWidth=8;ic.lineCap='round';ic.lineJoin='round';
           if(z.id==='repair'){
             // Wrench with a diagonal handle and open jaw.
             ic.beginPath();ic.moveTo(81,31);ic.lineTo(67,45);ic.lineTo(80,58);ic.lineTo(94,44);
             ic.lineTo(94,57);ic.lineTo(85,70);ic.lineTo(69,73);ic.lineTo(42,100);
             ic.quadraticCurveTo(32,108,25,98);ic.quadraticCurveTo(19,90,29,82);ic.lineTo(56,55);
             ic.lineTo(59,42);ic.lineTo(70,31);ic.closePath();ic.stroke();
           }else{
             // Front view of a vehicle, with wheels and windshield.
             ic.beginPath();ic.moveTo(32,57);ic.lineTo(45,37);ic.lineTo(83,37);ic.lineTo(96,57);
             ic.lineTo(102,65);ic.lineTo(102,87);ic.lineTo(26,87);ic.lineTo(26,65);ic.closePath();ic.stroke();
             ic.beginPath();ic.moveTo(31,57);ic.lineTo(97,57);ic.moveTo(34,87);ic.lineTo(34,95);ic.moveTo(94,87);ic.lineTo(94,95);ic.moveTo(38,72);ic.lineTo(48,72);ic.moveTo(80,72);ic.lineTo(90,72);ic.stroke();
           }
           const iconTexture=new T.CanvasTexture(icon);if(T.sRGBEncoding)iconTexture.encoding=T.sRGBEncoding;
           const sprite=new T.Sprite(new T.SpriteMaterial({map:iconTexture,transparent:true,depthWrite:false}));
           sprite.name=z.id==='repair'?'Ta’mirlash ikonkasi':'Avtosalon ikonkasi';sprite.position.set(x,2.42,zz);sprite.scale.set(.92,.92,1);group.add(sprite);
         }
       }
     }
   }
 }
 return zones;
}
function bind(adapter){
 const doc=root.document,el=id=>doc.getElementById(id);
 const prompt=el('homeServicePrompt'),trigger=el('homeServiceOpen'),hint=el('homeServiceHint'),title=el('homeServiceTitle'),dialog=el('homeServiceDialog');
 const body=el('homeServiceBody'),balance=el('homeServiceBalance'),notice=el('homeServiceNotice'),closeButton=el('homeServiceClose');
 if(!prompt||!trigger||!dialog)return {tick(){}};
 let shown=null,open=false,zoneId='',handling=false;
 const money=v=>root.CityEconomy.money(v);
 function current(){return status(adapter.zones,adapter.state());}
 function tick(){
   if(open){prompt.hidden=true;doc.body.classList.remove('city-home-service-near');return;}
   if(root.cityEconomyPaused||doc.body.classList.contains('city-return-open')||doc.documentElement.hasAttribute('data-cd-update-gate')){prompt.hidden=true;doc.body.classList.remove('city-home-service-near');return;}
   shown=current();
   prompt.hidden=!shown;
   doc.body.classList.toggle('city-home-service-near',!!shown);
   if(!shown)return;
   prompt.dataset.kind=shown.zone.id;
   hint.textContent=shown.zone.label+' · '+shown.message;
   trigger.textContent=shown.zone.id==='repair'?'TA’MIRLASH':'GARAJ';
   trigger.disabled=!shown.enabled;
 }
 function say(msg){notice.textContent=msg||'';notice.hidden=!msg;}
 function button(text,handler,disabled=false){const b=doc.createElement('button');b.type='button';b.textContent=text;b.disabled=disabled;b.onclick=handler;return b;}
 function render(){
   const state=adapter.state(),eco=root.CityEconomy;
   balance.textContent=money(eco.snapshot().balance);
   body.replaceChildren();
   const here=current();if(!here||here.zone.id!==zoneId||!here.enabled){if(notice.hidden)say('Xizmat zonasiga qayting.');return;}
   if(zoneId==='repair'){
     const car=here.car,hp=root.CityDamage.health(car),cost=repairCost(hp),can=eco.snapshot().balance>=cost;
     const box=doc.createElement('div');box.className='home-repair-summary';
     const name=doc.createElement('h3');name.textContent=car.m.n;
     const condition=doc.createElement('strong');condition.textContent='Kuzov: '+hp+'%';
     const bar=doc.createElement('progress');bar.max=100;bar.value=hp;
     const price=doc.createElement('p');price.textContent=cost?'Ta’mirlash narxi: '+money(cost)+' · $3 / 1%':'Mashina soz holatda';
     const pay=button(cost?(can?'TA’MIRLASH · '+money(cost):'PUL YETARLI EMAS'):'TA’MIR KERAK EMAS',()=>{
       if(handling)return;handling=true;
       try{const result=adapter.repair(car);say(result.message);render();}finally{handling=false;}
     },!cost||!can);
     pay.className='home-zone-primary';box.append(name,condition,bar,price,pay);body.append(box);return;
   }
   const list=doc.createElement('div');list.className='home-zone-cars';
   const owned=eco.snapshot().owned,selected=state.selected;
   for(const carName of Object.keys(eco.CAR_PRICES)){
     const have=owned.includes(carName),price=eco.price(carName),isSelected=here.car?.m.n===carName&&selected===carName;
     const card=doc.createElement('article');card.className='home-zone-car';
     const img=doc.createElement('img');img.src='city/garage-thumbs/'+THUMBS[carName]+'.webp';img.alt='';img.loading='lazy';
     const h=doc.createElement('h3');h.textContent=carName;
     const priceEl=doc.createElement('small');priceEl.textContent=have?(isSelected?'Garajda':'Sotib olingan'):money(price);
     const affordable=eco.snapshot().balance>=price;
     const text=isSelected?'TANLANGAN':have?'ALMASHTIRISH':affordable?'SOTIB OLISH · '+money(price):'PUL YETARLI EMAS';
     const pick=button(text,()=>{
       if(handling)return;handling=true;
       try{const result=adapter.select(carName);say(result.message);render();}finally{handling=false;}
     },isSelected||(!have&&!affordable));
     if(!isSelected&&(!have&&affordable||have))pick.className='home-zone-primary';
     card.append(img,h,priceEl,pick);list.append(card);
   }
   body.append(list);
 }
 function show(){
   if(open||root.cityEconomyPaused||doc.body.classList.contains('city-return-open')||doc.documentElement.hasAttribute('data-cd-update-gate'))return;
   const s=current();if(!s?.enabled)return;
   zoneId=s.zone.id;open=true;root.cityEconomyPaused=true;doc.body.classList.add('city-home-service-open');
   root.cityMissionPause?.();dialog.hidden=false;prompt.hidden=true;doc.body.classList.remove('city-home-service-near');
   title.textContent=zoneId==='repair'?'Garaj · Ta’mirlash':'Garaj · Avtosalon';say('');render();closeButton.focus?.();
 }
 function close(){
   if(!open)return;open=false;dialog.hidden=true;doc.body.classList.remove('city-home-service-open');
   root.cityEconomyPaused=false;root.cityMissionResume?.();tick();
 }
 trigger.addEventListener('click',show);closeButton.addEventListener('click',close);
 dialog.addEventListener('click',e=>{if(e.target===dialog)close();});
 doc.addEventListener('keydown',e=>{
   if(open){
     if(e.code==='Escape'){e.preventDefault();close();}
     else if(e.code==='Tab'){
       const buttons=[...dialog.querySelectorAll('button:not([disabled])')];
       if(buttons.length){const i=buttons.indexOf(doc.activeElement);buttons[(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus();}e.preventDefault();
     }else if(!['Space','Enter','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.code))e.preventDefault();
     e.stopImmediatePropagation();return;
   }
   if(e.code==='KeyG'&&!e.repeat&&!root.cityEconomyPaused&&current()?.enabled){e.preventDefault();e.stopImmediatePropagation();show();}
 },true);
 return {tick,close};
}
root.CityHomeZones={layout,contains,fits,stopped,repairCost,nearbyCar,status,decorate,bind};
})(typeof window!=='undefined'?window:globalThis);
