import http from 'node:http';
import { randomBytes,randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { WebSocketServer,WebSocket } from 'ws';

// Ephemeral, private-by-code arcade rooms. Only player transforms are shared.
const MAP='riverside-v1', PROTOCOL=1, LIMIT=10, MAX_ROOMS=100, MAX_CONNECTIONS=250;
const ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const cleanName=v=>typeof v==='string'?(v.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,24)||'O‘yinchi'):'O‘yinchi';
const number=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const codeOf=()=>Array.from(randomBytes(6),b=>ALPHABET[b%ALPHABET.length]).join('');
const q=n=>Math.round(n*100)/100;
function parkedCar(p){
 if(!p||!number(p.x,-590,590)||!number(p.y,-40,150)||!number(p.z,-510,510)||
    !number(p.h,-100000,100000)||typeof p.car!=='string'||!p.car.trim())return null;
 return {x:q(p.x),y:q(p.y),z:q(p.z),h:q(Math.atan2(Math.sin(p.h),Math.cos(p.h))),car:p.car.slice(0,48)};
}
function pose(p){
 if(!p||!number(p.x,-590,590)||!number(p.z,-510,510)||!number(p.y,-40,150)||!number(p.h,-100000,100000)||
   !['walk','car'].includes(p.mode)||!number(p.speed,-100,100))return null;
 const car=p.mode==='car'&&typeof p.car==='string'?p.car.slice(0,48):'';
 return {x:q(p.x),y:q(p.y),z:q(p.z),h:q(Math.atan2(Math.sin(p.h),Math.cos(p.h))),mode:p.mode,car,speed:q(p.speed),parked:parkedCar(p.parked),extraParked:parkedCar(p.extraParked)};
}
export function createServer({origins=(process.env.ALLOWED_ORIGINS||'https://city-drive-7sw7.onrender.com').split(',').map(s=>s.trim()),maxRooms=MAX_ROOMS}={}){
 const rooms=new Map();
 const server=http.createServer((req,res)=>{
  if(req.method!=='GET'||!['/','/health'].includes(req.url?.split('?')[0])){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify({service:'CITY DRIVE Multiplayer',ok:true,protocol:PROTOCOL,roomLimit:LIMIT}));
 });
 const wss=new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false});
 const clients=new Set();
 const send=(c,obj)=>{if(c.ws.readyState===WebSocket.OPEN&&c.ws.bufferedAmount<512*1024)c.ws.send(JSON.stringify(obj));};
 const roster=r=>Array.from(r.players.values(),p=>({id:p.id,name:p.name,slot:p.slot,ready:!!p.pose}));
 const broadcast=(r,obj)=>{for(const c of r.players.values())send(c,obj);};
 const presence=r=>broadcast(r,{type:'roster',code:r.code,players:roster(r)});
 function leave(c){
  if(!c.room)return;
  const r=c.room;c.room=null;c.pose=null;r.players.delete(c.id);
  if(!r.players.size)rooms.delete(r.code);else presence(r);
 }
 function error(c,code,message){send(c,{type:'error',code,message});}
 server.on('upgrade',(req,socket,head)=>{
  const origin=req.headers.origin;
  const localOrigin=typeof origin==='string'&&/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if(req.url!=='/multiplayer'||clients.size>=MAX_CONNECTIONS||(origin&&!origins.includes(origin)&&!localOrigin)){
   socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;
  }
  wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
 });
 wss.on('connection',ws=>{
  const c={id:randomUUID(),ws,room:null,pose:null,alive:true,name:'',lastPose:0,windowAt:Date.now(),count:0,attempts:0};
  clients.add(c);
  const initial=setTimeout(()=>{if(!c.room)ws.close(1008,'Room required');},25000);initial.unref();
  ws.on('pong',()=>{c.alive=true;});
  ws.on('error',()=>{});
  ws.on('close',()=>{clearTimeout(initial);leave(c);clients.delete(c);});
  ws.on('message',(bytes,binary)=>{
   const now=Date.now();
   if(now-c.windowAt>=1000){c.windowAt=now;c.count=0;}
   if(++c.count>45){ws.close(1008,'Rate limit');return;}
   if(binary)return;
   let m;try{m=JSON.parse(bytes.toString());}catch{return;}
   if(!m||typeof m!=='object')return;
   if(m.type==='create'||m.type==='join'){
    if(c.room){error(c,'already_joined','Siz allaqachon xonadasiz.');return;}
    if(++c.attempts>6){ws.close(1008,'Too many attempts');return;}
    if(m.protocol!==PROTOCOL||m.map!==MAP){error(c,'version','O‘yin versiyasini yangilang.');return;}
    let r;
    if(m.type==='create'){
     if(rooms.size>=maxRooms){error(c,'busy','Server band. Keyinroq urinib ko‘ring.');return;}
     let code;do{code=codeOf();}while(rooms.has(code));
     r={code,players:new Map()};rooms.set(code,r);
    }else{
     r=rooms.get(typeof m.code==='string'?m.code.trim().toUpperCase():'');
     if(!r){error(c,'not_found','Xona topilmadi. Kodni tekshiring.');return;}
    }
    if(r.players.size>=LIMIT){error(c,'full','Xona to‘lgan (10/10).');return;}
    const used=new Set(Array.from(r.players.values(),p=>p.slot));
    c.slot=Array.from({length:LIMIT},(_,i)=>i).find(i=>!used.has(i));
    c.name=cleanName(m.name);c.room=r;r.players.set(c.id,c);
    clearTimeout(initial);
    send(c,{type:'joined',id:c.id,slot:c.slot,code:r.code,players:roster(r),limit:LIMIT});
    presence(r);return;
   }
   if(m.type==='leave'){leave(c);ws.close(1000,'Left');return;}
   if(m.type==='state'&&c.room&&now-c.lastPose>=55){
    const p=pose(m.pose);if(!p)return;
    const first=!c.pose;c.pose=p;c.lastPose=now;if(first)presence(c.room);
   }
  });
 });
 // One compact, bounded snapshot at 10Hz keeps phones and mobile data light.
 const snapshots=setInterval(()=>{
  for(const r of rooms.values()){
   const players=Array.from(r.players.values()).filter(c=>c.pose&&Date.now()-c.lastPose<5000).map(c=>({id:c.id,name:c.name,slot:c.slot,...c.pose}));
   if(players.length)broadcast(r,{type:'snapshot',players});
   else broadcast(r,{type:'snapshot',players:[]});
  }
 },100);snapshots.unref();
 const heartbeat=setInterval(()=>{
  for(const c of clients){if(!c.alive){c.ws.terminate();continue;}c.alive=false;c.ws.ping();}
 },20000);heartbeat.unref();
 const close=()=>{clearInterval(snapshots);clearInterval(heartbeat);for(const c of clients)c.ws.terminate();wss.close();return new Promise(resolve=>server.close(resolve));};
 return {server,close,rooms};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const app=createServer();app.server.listen(Number(process.env.PORT)||10000,'0.0.0.0',()=>console.log('CITY DRIVE multiplayer listening on '+app.server.address().port));
 for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>app.close().then(()=>process.exit(0)));
}
