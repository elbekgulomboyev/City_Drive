const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
require('./city-mobile.js');
(async()=>{
 const calls=[],doc={documentElement:{requestFullscreen(){calls.push('fullscreen');return Promise.resolve();}}},screen={orientation:{lock(mode){calls.push(mode);return Promise.resolve();}}};
 assert(await CityMobile.landscape(doc,screen));assert.deepEqual(calls,['fullscreen','landscape']);
 assert(await CityMobile.landscape({fullscreenElement:true,documentElement:doc.documentElement},screen));assert.deepEqual(calls,['fullscreen','landscape','landscape']);
 assert.equal(await CityMobile.landscape({documentElement:{requestFullscreen(){return Promise.reject(Error('denied'));}}},{orientation:{lock(){return Promise.reject(Error('denied'));}}}),false);
 assert.equal(await CityMobile.landscape({documentElement:{}},{}),false);
 console.log('PASS fullscreen and landscape lock with safe unsupported-browser fallback');
 // Run the real touch handlers independent of WebGL. Verify multi-touch
 // steering + accelerator, pointer capture, and rotation/blur reset.
 const core=fs.readFileSync(path.join(__dirname,'../engine-4.js'),'utf8'),start=core.indexOf('let lp=null;\ncv.addEventListener'),end=core.indexOf('function nearCar(){',start);
 function node(){const handlers={};return {style:{},setAttribute(k,v){this[k]=v;},captures:[],addEventListener(k,f){handlers[k]=f;},setPointerCapture(id){this.captures.push(id);},getBoundingClientRect(){return {width:100,left:0,top:0};},emit(k,id,extra={}){handlers[k]?.({pointerId:id,pointerType:'touch',clientX:50,clientY:50,preventDefault(){},...extra});}};}
 const nodes={},get=id=>nodes[id]||(nodes[id]=node()),events={},window={};
 const env={cv:node(),document:{addEventListener(){},hidden:false},window,started:true,pad:{},joy:{x:0,y:0},night:false,look(){},toggleCar(){},setNight(){},$:get,addEventListener(k,f){events[k]=f;}};
 vm.createContext(env);vm.runInContext(core.slice(start,end),env);
 get('bGas').emit('pointerdown',1);get('bR').emit('pointerdown',2);assert.equal(env.pad.gas,1);assert.equal(env.pad.r,1);
 get('bGas').emit('pointerup',3);assert.equal(env.pad.gas,1);get('bGas').emit('lostpointercapture',1);assert.equal(env.pad.gas,0);assert.equal(env.pad.r,1);
 get('bR').emit('pointercancel',2);assert.equal(env.pad.r,0);
 get('bHand').emit('pointerdown',7);get('bBr').emit('pointerdown',8);get('bL').emit('pointerdown',9);
 assert.equal(env.pad.handbrake,1);assert.equal(env.pad.brake,1);assert.equal(env.pad.l,1);assert.equal(get('bHand')['aria-pressed'],'true');
 get('bHand').emit('pointercancel',7);assert.equal(env.pad.handbrake,0);assert.equal(env.pad.brake,1);assert.equal(env.pad.l,1);
 get('bHand').emit('pointerdown',10);events.orientationchange();assert.equal(env.pad.handbrake,0);assert.equal(env.pad.brake,0);assert.equal(get('bHand')['aria-pressed'],'false');
 get('joy').emit('pointerdown',4,{clientX:75,clientY:10});assert(env.joy.x>0&&env.joy.y>0);get('joy').emit('pointerdown',5,{clientX:0,clientY:50});assert(env.joy.x>0);
 get('bJump').emit('pointerdown',6);events.orientationchange();assert.equal(env.joy.x,0);assert.equal(env.joy.y,0);assert.equal(env.pad.jump,0);
 console.log('PASS multi-touch, captured hold release, joystick, orientation reset');
})().catch(e=>{console.error(e);process.exitCode=1});
