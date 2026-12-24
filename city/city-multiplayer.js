/* Optional online free-roam. No socket or network requests in offline mode.
   Local NPCs, economy and physics remain independent. */
(function(root){
'use strict';
const PROTOCOL=1,MAP='riverside-v1',LIMIT=10,KEY='city-drive-online-server-v1';
const doc=root.document,el=id=>doc.getElementById(id);
const server=el('mpServer'),name=el('mpName'),code=el('mpCode'),create=el('mpCreate'),join=el('mpJoin'),start=el('mpStart'),leave=el('mpLeave'),copy=el('mpCopy'),status=el('mpStatus'),room=el('mpRoom'),roster=el('mpRoster'),form=el('mpFields'),hud=el('mpHud'),hudText=el('mpHudText');
if(!server||!root.WebSocket)return;
let socket=null,session=null,players=[],targets=new Map(),view=null,started=false,launching=false,connecting=false,timeout=null,lastSent=-Infinity,lastPose=null;
const message=(s,error=false)=>{status.textContent=s;status.classList.toggle('mp-error',error);};
const store=(k,v)=>{try{root.localStorage.setItem(k,v);}catch{}};
const read=k=>{try{return root.localStorage.getItem(k)||'';}catch{return '';}};
function endpoint(value){
 const u=new URL(value.trim());
 if(u.username||u.password||u.search||u.hash||!['https:','wss:','http:','ws:'].includes(u.protocol))throw Error('Server havolasi noto‘g‘ri.');
 const local=['localhost','127.0.0.1','[::1]'].includes(u.hostname);
 if(!local&&!['https:','wss:'].includes(u.protocol))throw Error('Server uchun HTTPS havolasi kerak.');
 if(!['/','/multiplayer'].includes(u.pathname))throw Error('Faqat serverning asosiy havolasini kiriting.');
 u.protocol=u.protocol==='http:'||u.protocol==='ws:'?'ws:':'wss:';u.pathname='/multiplayer';return u.href;
}
const params=new URLSearchParams(root.location.search);
server.value=params.get('server')||read(KEY)||root.CITY_DRIVE_MULTIPLAYER_URL||'';
name.value=el('nm')?.value||read('city-drive-player-name')||'';
code.value=(params.get('room')||'').toUpperCase().slice(0,6);
function render(){
 const active=!!session;
 form.hidden=active;room.hidden=!active;
 create.disabled=join.disabled=connecting;
 start.disabled=!active||!!el('go')?.disabled||launching||started;
 hud.hidden=!started||!active;
 if(active){
  el('mpRoomCode').textContent=session.code;
  el('mpCount').textContent=players.length+'/'+LIMIT;
  roster.replaceChildren();
  for(const p of players){const li=doc.createElement('li');li.textContent=p.name+(p.id===session.id?' (siz)':'')+(p.ready?' · o‘yinda':'');roster.append(li);}
 }
 if(started)hudText.textContent=active?'ONLINE · '+session.code+' · '+players.length+'/'+LIMIT:'OFFLINE · aloqa uzildi';
}
function clearRemote(){targets.clear();view?.clear();}
function drop(reason='',local=false){
 const old=socket;socket=null;clearTimeout(timeout);connecting=false;session=null;players=[];clearRemote();
 if(old){try{old.close(1000,'Leave');}catch{}}
 if(!started)launching=false;
 if(reason){message(reason,!local);if(started)root.cityMissionNotice?.(reason);}
 render();
}
function connect(kind){
 if(connecting||session||started)return;
 let url;try{url=endpoint(server.value);}catch(e){message(e.message||'Server havolasini kiriting.',true);return;}
 const entered=code.value.trim().toUpperCase();
 if(kind==='join'&&!/^[A-HJ-NP-Z2-9]{6}$/.test(entered)){message('6 belgili xona kodini kiriting.',true);return;}
 const playerName=name.value.trim().slice(0,24)||'Mehmon';
 store(KEY,server.value.trim());store('city-drive-player-name',playerName);
 const profile=el('nm');if(profile){profile.value=playerName;profile.dispatchEvent(new Event('input'));}
 connecting=true;message('Serverga ulanmoqda…');render();
 let ws;try{ws=new root.WebSocket(url);}catch{drop('Serverga ulanib bo‘lmadi.');return;}socket=ws;
 timeout=setTimeout(()=>{if(socket===ws&&!session)drop('Ulanish vaqti tugadi. Serverni tekshirib qayta urining.');},65000);
 ws.addEventListener('open',()=>{if(socket===ws)ws.send(JSON.stringify({type:kind,protocol:PROTOCOL,map:MAP,code:entered,name:playerName}));});
 ws.addEventListener('message',e=>{
  if(socket!==ws||typeof e.data!=='string')return;
  let m;try{m=JSON.parse(e.data);}catch{return;}
  if(m.type==='error'){drop(typeof m.message==='string'?m.message:'Server xatosi');return;}
  if(m.type==='joined'&&typeof m.id==='string'&&/^[A-HJ-NP-Z2-9]{6}$/.test(m.code)&&Number.isInteger(m.slot)&&m.slot>=0&&m.slot<LIMIT){
   clearTimeout(timeout);connecting=false;session={id:m.id,code:m.code,slot:m.slot,url};players=Array.isArray(m.players)?m.players.slice(0,LIMIT):[];
   message('Xona tayyor. Do‘stlaringizga kodni yuboring.');render();return;
  }
  if(!session)return;
  if(m.type==='roster'&&m.code===session.code&&Array.isArray(m.players)){
   players=m.players.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string').slice(0,LIMIT);render();
  }
  if(m.type==='snapshot'&&Array.isArray(m.players)){
   const next=new Map();
   for(const p of m.players.slice(0,LIMIT)){
    if(!p||p.id===session.id||typeof p.id!=='string'||typeof p.name!=='string'||!['walk','car'].includes(p.mode)||![p.x,p.y,p.z,p.h,p.speed].every(Number.isFinite)||Math.abs(p.x)>590||Math.abs(p.z)>510||p.y<-40||p.y>150)continue;
    next.set(p.id,p);
   }
   targets=next;
  }
 });
 ws.addEventListener('close',()=>{if(socket===ws)drop(started?'Aloqa uzildi. Offline rejimda davom etishingiz mumkin.':'Server bilan aloqa uzildi. Qayta urining.');});
 ws.addEventListener('error',()=>{if(socket===ws)drop('Serverga ulanib bo‘lmadi. Server ishga tushganini tekshiring.');});
}
create.addEventListener('click',()=>connect('create'));join.addEventListener('click',()=>connect('join'));
leave.addEventListener('click',()=>drop('Xonadan chiqdingiz.',true));
copy.addEventListener('click',async()=>{
 if(!session)return;
 const link=root.location.origin==='null'?new URL('https://city-drive-7sw7.onrender.com/'):new URL(root.location.pathname,root.location.origin);
 link.searchParams.set('server',server.value.trim());link.searchParams.set('room',session.code);
 try{await root.navigator.clipboard.writeText(link.href);message('Taklif havolasi nusxalandi.');}
 catch{el('mpInvite').hidden=false;el('mpInvite').value=link.href;el('mpInvite').select();message('Havolani nusxalab yuboring.');}
});
start.addEventListener('click',()=>{
 if(!session||launching||started||el('go').disabled)return;
 launching=true;render();el('closeMenuPanel').click();el('go').click();
});
el('go').addEventListener('click',()=>{if(!launching&&session)drop('Offline rejim tanlandi.',true);},true);
el('openMultiplayer').addEventListener('click',()=>{if(!session){name.value=el('nm')?.value||name.value;}render();});
el('mpDisconnect').addEventListener('click',()=>drop('Offline rejimda davom etyapsiz.',true));
root.addEventListener('pagehide',()=>drop('',true));
if(params.has('room'))root.addEventListener('DOMContentLoaded',()=>el('openMultiplayer').click(),{once:true});
render();
// Three.js: use meshes already loaded by the existing game. Never download
// user-provided URLs, add remote actors to local physics, or dispose shared assets.
function createView(T,scene,options){
 const remotes=new Map(),group=new T.Group();group.name='Online players';scene.add(group);
 function label(p){
  const canvas=doc.createElement('canvas');canvas.width=384;canvas.height=80;
  const c=canvas.getContext('2d');c.fillStyle='#142739dd';c.fillRect(0,7,384,66);
  c.font='bold 31px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#d2f5ff';c.fillText(p.name.slice(0,24),192,40,360);
  const texture=new T.CanvasTexture(canvas);if(T.sRGBEncoding)texture.encoding=T.sRGBEncoding;
  const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,depthTest:true,depthWrite:false,transparent:true}));
  sprite.scale.set(2.9,.60,1);sprite.position.y=2.45;return sprite;
 }
 function cloneVisual(o){
  if(o.isLight||o.isSprite||o.isSkinnedMesh||o.isBone||!o.visible)return null;
  let result;
  if(o.isMesh)result=new T.Mesh(o.geometry,o.material);
  else result=new T.Group();
  result.name=o.name;result.position.copy(o.position);result.quaternion.copy(o.quaternion);result.scale.copy(o.scale);
  for(const child of o.children){const v=cloneVisual(child);if(v)result.add(v);}
  return result;
 }
 function avatar(r,p){
  if(p.mode==='walk'){
   const a=options.walker?.();if(a){r.actor=a;r.visual=a.g;r.visual.visible=true;return;}
   r.visual=new T.Group();
   const body=new T.Mesh(new T.CylinderGeometry(.23,.27,1.4,8),new T.MeshLambertMaterial({color:0x4587bc}));body.position.y=.75;r.visual.add(body);r.own=[body];
  }else{
   const model=options.car(p.car);
   r.visual=new T.Group();
   if(model){
    for(const child of model.children){const v=cloneVisual(child);if(v)r.visual.add(v);}
   }else{
    const body=new T.Mesh(new T.BoxGeometry(1.9,1.15,4.3),new T.MeshLambertMaterial({color:0x487cb5}));body.position.y=.75;r.visual.add(body);r.own=[body];
   }
  }
 }
 function clearVisual(r){
  if(r.visual)r.g.remove(r.visual);
  for(const o of r.own||[]){o.geometry.dispose();o.material.dispose();}
  if(r.actor)r.actor.baseDraw?.dispose();
  r.actor=null;r.visual=null;r.own=null;
 }
 function remove(id){const r=remotes.get(id);if(!r)return;clearVisual(r);r.label.material.map.dispose();r.label.material.dispose();group.remove(r.g);remotes.delete(id);}
 return {
  clear(){for(const id of remotes.keys())remove(id);},
  tick(dt,local){
   for(const id of remotes.keys())if(!targets.has(id))remove(id);
   for(const [id,p] of targets){
    let r=remotes.get(id);
    const distance=Math.hypot(p.x-local.x,p.z-local.z);
    if(distance>220){if(r)r.g.visible=false;continue;}
    if(!r){const g=new T.Group(),tag=label(p);g.add(tag);group.add(g);g.position.set(p.x,p.y,p.z);g.rotation.y=p.h;r={g,label:tag,visual:null,key:'',lastX:p.x,lastZ:p.z};remotes.set(id,r);}
    r.g.visible=true;
    const key=p.mode+'|'+(p.mode==='car'?p.car:'');
    if(r.key!==key){clearVisual(r);avatar(r,p);r.g.add(r.visual);r.key=key;}
    const beforeX=r.g.position.x,beforeZ=r.g.position.z,delta=Math.hypot(p.x-beforeX,p.z-beforeZ),f=delta>24?1:1-Math.exp(-dt*12);
    r.g.position.x+=(p.x-beforeX)*f;r.g.position.y+=(p.y-r.g.position.y)*f;r.g.position.z+=(p.z-beforeZ)*f;
    r.g.rotation.y+=Math.atan2(Math.sin(p.h-r.g.rotation.y),Math.cos(p.h-r.g.rotation.y))*f;
    if(r.actor)root.CityPedestrians?.animate(r.actor,dt,Math.min(3,Math.hypot(r.g.position.x-beforeX,r.g.position.z-beforeZ)));
   }
  }
 };
}
root.CityMultiplayer={
 joining:()=>!!session&&launching,slot:()=>session?.slot??-1,
 attach(T,scene,options){if(!session||!launching)return;view=createView(T,scene,options);started=true;launching=false;render();},
 fail(){if(launching)drop('O‘yin yuklanmadi. Qayta urinib ko‘ring.');},
 tick(dt,p){
  if(!started||!session)return;
  view?.tick(dt,p);
  const now=root.performance.now();
  if(now-lastSent<100||socket?.readyState!==root.WebSocket.OPEN||socket.bufferedAmount>65536)return;
  const speed=p.mode==='car'?p.speed:(lastPose?Math.hypot(p.x-lastPose.x,p.z-lastPose.z)/Math.max(.1,(now-lastSent)/1000):0);
  const pose={x:p.x,y:p.y,z:p.z,h:p.h,mode:p.mode,car:p.car,speed:Math.max(-100,Math.min(100,speed))};
  socket.send(JSON.stringify({type:'state',pose}));lastSent=now;lastPose=p;
 },
 drawMap(ctx,local,x,y,scale,size,big){
  if(!session)return;
  ctx.save();for(const p of targets.values()){const u=x+(p.x-local.x)*scale,v=y+(p.z-local.z)*scale;if(u<4||v<4||u>size-4||v>size-4)continue;
   ctx.fillStyle='#62caff';ctx.strokeStyle='#14273b';ctx.lineWidth=1;ctx.beginPath();ctx.arc(u,v,big?5:5,0,Math.PI*2);ctx.fill();ctx.stroke();
   if(big){ctx.font='bold 12px sans-serif';ctx.fillText(p.name.slice(0,24),u+8,v-5);}
  }ctx.restore();
 }
};
})(window);
