const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const T=require('../engine-2.js');require('./city-winter.js');const W=global.CityWinter;
const near=(a,b,t=1e-8)=>Math.abs(a-b)<t;
for(const u of [0,.125,.34,.875,1]){assert(near(W.fbm(u,0),W.fbm(u,1)));assert(near(W.fbm(0,u),W.fbm(1,u)));}
const snow=W.snowMaps(T,32),road=W.snowMaps(T,32,true);
assert.equal(snow.map.image.data.length,32*32*4);assert.equal(snow.normal.encoding,T.LinearEncoding);assert.equal(snow.map.encoding,T.sRGBEncoding);
assert(snow.map.image.data[0]>road.map.image.data[0]);assert(snow.height.some((v,i)=>i>0&&v!==snow.height[0]));
const n=snow.normal.image.data;
for(let i=0;i<n.length;i+=4){const l=Math.hypot(n[i]/127.5-1,n[i+1]/127.5-1,n[i+2]/127.5-1);assert(Math.abs(l-1)<.02);}
const rut=W.rutMaps(T,32);assert.equal(rut.map.image.data[3],0);assert(rut.map.image.data[(16*32+16)*4+3]>150);assert(rut.normal.image.data.some((v,i)=>i%4===0&&v!==127));
const hdri=W.hdrTexture(T,false,true);assert.equal(hdri.encoding,T.RGBEEncoding);assert.equal(hdri.mapping,T.EquirectangularReflectionMapping);
const data=hdri.image.data;let peak=0;for(let i=0;i<data.length;i+=4)peak=Math.max(peak,Math.max(data[i],data[i+1],data[i+2])/255*2**(data[i+3]-128));assert(peak>1.5,'radiance includes values greater than LDR white');
assert.notDeepEqual(W.radianceData(32,16,false,true),W.radianceData(32,16,true,true));
assert.equal(W.budgets[0].reflection,0);assert(W.budgets.every((b,i)=>!i||b.flakes>W.budgets[i-1].flakes));
const ctx={THREE:T,localStorage:{value:JSON.stringify({weather:'clear',master:63}),getItem(){return this.value},setItem(k,v){this.value=v}}};ctx.window=ctx;vm.createContext(ctx);
const settings=fs.readFileSync(path.join(__dirname,'city-settings.js'),'utf8');vm.runInContext(settings,ctx);assert.equal(ctx.CitySettings.get('weather'),'snow');assert.equal(ctx.CitySettings.get('master'),63);ctx.CitySettings.set('weather','clear');vm.runInContext(settings,ctx);assert.equal(ctx.CitySettings.get('weather'),'clear');
W.grade(T);assert(T.ShaderChunk.tonemapping_pars_fragment.includes('cityWinterGrade'));
console.log('PASS winter procedural noise seams, snow and rut normal maps, true RGBE HDR radiance, performance budgets, weather migration, grade');
