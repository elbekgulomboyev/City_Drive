const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('./city-collision.js');
const {validate,CityCollision}=globalThis.CityCollision;
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'city-map.json'),'utf8'));
const layout=validate(data),c=new CityCollision(layout);
assert.equal(data.buildings.length,200);assert.equal(layout.bridges.length,3);
for(const b of data.buildings){assert(c.blocked(b.x,b.z,.5),b.id+' collision');}
const b=data.buildings[0],p={x:b.x,z:b.z};assert(c.resolve(p,.5));assert(!c.blocked(p.x,p.z,.5),'resolve moves outside');
assert(!c.blocked(data.spawn.x,data.spawn.z,1.8),'spawn free');
for(const r of layout.bridges){
  const z=r.a.z,mx=(r.a.x+r.b.x)/2;assert(!c.blocked(mx,z,1.8),'bridge deck navigable');
  assert(c.heightAt(mx,z)>5,'deck elevated');assert(Math.abs(c.heightAt(r.a.x,z)-.025)<.001,'ramp starts at ground');
  assert(c.blocked(mx,z+r.width/2+3,1.8),'rail or water blocked');
  let q={x:r.a.x,z};for(let i=0;i<220;i++){q.x+=1;assert(!c.resolve(q,1.8),'drive across bridge step '+i);}
}
for(const z of [-430,-195,-25,170,350])assert(c.blocked(c.riverCenter(z),z,1),'river blocked');
let far={x:10000,z:-10000};assert(c.resolve(far,1));assert(far.x<=data.bounds[2]-1&&far.z>=data.bounds[1]+1);
for(const road of layout.roads){const x=(road.a.x+road.b.x)/2,z=(road.a.z+road.b.z)/2;assert(!c.blocked(x,z,1),'road centre '+road.id);}
console.log('PASS:',data.buildings.length,'building colliders;',layout.roads.length,'road centres;',layout.bridges.length,'drivable bridges; river, map limits and spawn.');
