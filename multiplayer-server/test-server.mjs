import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from './server.mjs';
import {WebSocket} from 'ws';

test('real WebSocket rooms: remote movement, driving, isolation, capacity, disconnect and validation', async t=>{
 const app=createServer();
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const port=app.server.address().port,url='ws://127.0.0.1:'+port+'/multiplayer';
 const clients=[];
 t.after(async()=>{for(const c of clients)c.ws.terminate();await app.close();});
 const health=await fetch('http://127.0.0.1:'+port+'/health');assert.equal((await health.json()).protocol,1);
 async function connect(){
  const ws=new WebSocket(url,{origin:'https://city-drive-7sw7.onrender.com'});
  const queue=[],pending=[];
  const deliver=m=>{const i=pending.findIndex(p=>p.match(m));if(i>=0){const p=pending.splice(i,1)[0];clearTimeout(p.timer);p.resolve(m);}else {queue.push(m);if(queue.length>120)queue.shift();}};
  ws.on('message',data=>deliver(JSON.parse(data.toString())));
  await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);});
  const c={ws,queue,send:m=>ws.send(JSON.stringify(m)),wait(match){const i=queue.findIndex(match);if(i>=0)return Promise.resolve(queue.splice(i,1)[0]);
    return new Promise((resolve,reject)=>{const p={match,resolve,timer:setTimeout(()=>{const i=pending.indexOf(p);if(i>=0)pending.splice(i,1);reject(Error('Message timeout'));},4000)};pending.push(p);});
  }};clients.push(c);return c;
 }
 const hello=(type,name,code)=>({type,name,code,protocol:1,map:'riverside-v1'});
 const a=await connect();a.send(hello('create','Elbek'));const ar=await a.wait(m=>m.type==='joined');assert.equal(ar.slot,0);assert.match(ar.code,/^[A-HJ-NP-Z2-9]{6}$/);
 const b=await connect();b.send(hello('join','Do‘st',ar.code));const br=await b.wait(m=>m.type==='joined');assert.equal(br.slot,1);assert.notEqual(br.id,ar.id);
 const c=await connect();c.send(hello('create','Other'));const cr=await c.wait(m=>m.type==='joined');assert.notEqual(cr.code,ar.code);
 const d=await connect();d.send({...hello('join','Wrong',ar.code),protocol:0});assert.equal((await d.wait(m=>m.type==='error')).code,'version');
 const walk={x:-330,y:0,z:-99,h:1.4,mode:'walk',speed:3,car:'',parked:{x:-332,y:0,z:-95,h:1.2,car:'Nissan 180MX 1994'}};
 a.send({type:'state',pose:walk});
 const q=await b.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===ar.id));assert.equal(q.players.find(p=>p.id===ar.id).x,-330);assert.equal(q.players.find(p=>p.id===ar.id).slot,0);assert.deepEqual(q.players.find(p=>p.id===ar.id).parked,walk.parked);
 const own=await c.wait(m=>m.type==='snapshot');assert.equal(own.players.length,0);
 const car={...walk,x:-315,mode:'car',car:'Nissan 180MX 1994',speed:27.5,parked:null};b.send({type:'state',pose:car});
 const s=await a.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===br.id&&p.mode==='car'));assert.equal(s.players.find(p=>p.id===br.id).car,car.car);assert.equal(s.players.find(p=>p.id===br.id).slot,1);assert.equal(s.players.find(p=>p.id===br.id).parked,null);
 await new Promise(r=>setTimeout(r,80));b.send({type:'state',pose:{...car,x:9999}});
 await new Promise(r=>setTimeout(r,140));assert.equal(app.rooms.get(ar.code).players.get(br.id).pose.x,-315);
 await new Promise(r=>setTimeout(r,80));b.send({type:'state',pose:{...walk,parked:{...walk.parked,x:9999},extraParked:{...walk.parked,x:-320}}});
 const parked=await a.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===br.id&&p.mode==='walk'));
 assert.equal(parked.players.find(p=>p.id===br.id).parked,null);
 assert.equal(parked.players.find(p=>p.id===br.id).extraParked.x,-320);
 for(let i=2;i<10;i++){const extra=await connect();extra.send(hello('join','Player '+i,ar.code));const res=await extra.wait(m=>m.type==='joined');assert.equal(res.slot,i);}
 const full=await connect();full.send(hello('join','Full',ar.code));assert.equal((await full.wait(m=>m.type==='error')).code,'full');
 b.ws.close();await a.wait(m=>m.type==='roster'&&m.players.length===9);
 const replacement=await connect();replacement.send(hello('join','Replacement',ar.code));assert.equal((await replacement.wait(m=>m.type==='joined')).slot,1);
 const bad=new WebSocket(url,{origin:'https://unrelated.example'});await new Promise(r=>bad.once('error',r));
});
