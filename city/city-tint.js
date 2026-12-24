/* Opaque cabin tint. Keep the supplied model's paint, lamps and geometry.
   Shared palette models use the real UV swatches of the window triangles. */
(function(root){
'use strict';
const named={challenger:/^windows(?:\.|$)/i,nissan180:/^windows(?:\.|$)/i,charger:/^glass$/i,gtr:/^glass$/i,rx7:/^glass$/i,taxi:/^windows$/i,terrano:/^Color_M05$/i};
const atlas={
 ae86:{cols:8,rows:8,cells:['2,1','3,1']},
 van:{cols:4,rows:2,cells:['0,0'],filter:p=>Math.abs(p.x)<.90},
 bus:{cols:4,rows:2,cells:['1,0']},
 pickup:{cols:32,rows:32,cells:['1,26'],filter:p=>p.y>1.04},
 sports:{cols:32,rows:32,cells:['1,28']}
};
const cache=new WeakMap();
function cabinMaterial(T){
 let m=cache.get(T);if(!m){m=new T.MeshPhongMaterial({name:'Opaque black cabin tint',color:0x030405,specular:0x181b20,shininess:85,side:T.DoubleSide,transparent:false,opacity:1,depthWrite:true});m.userData.cabinTint=true;cache.set(T,m);}
 return m;
}
// Two indexed draw groups share the original vertex buffers and UVs, so atlas
// surfaces outside the actual windows are never recolored or retextured.
function split(T,geometry,material,select){
 const pos=geometry.attributes.position,uv=geometry.attributes.uv,index=geometry.index,n=index?index.count:pos.count,body=[],glass=[];
 for(let i=0;i<n;i+=3){
  const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j),p={x:0,y:0,z:0,u:0,v:0};
  for(const j of ids){p.x+=pos.getX(j)/3;p.y+=pos.getY(j)/3;p.z+=pos.getZ(j)/3;if(uv){p.u+=uv.getX(j)/3;p.v+=uv.getY(j)/3;}}
  (select(p,ids,pos)?glass:body).push(...ids);
 }
 if(!glass.length)return null;
 if(!body.length)return cabinMaterial(T);
 geometry.setIndex(body.concat(glass));geometry.clearGroups();geometry.addGroup(0,body.length,0);geometry.addGroup(body.length,glass.length,1);
 return [material,cabinMaterial(T)];
}
function materialFor(T,id,geometry,material,name=''){
 if(!material||Array.isArray(material)||material.userData?.cabinTint)return material;
 if(/headlight|tail.?light|brakelight|sidelight|lamp/i.test(name))return material;
 if(named[id]?.test(material.name||''))return cabinMaterial(T);
 const a=atlas[id];
 if(!a||!material.map||!geometry.attributes.uv||/wheel|rim|hinged|headlight/i.test(name))return material;
 return split(T,geometry,material,p=>a.cells.includes(Math.floor(p.u*a.cols)+','+Math.floor(p.v*a.rows))&&(!a.filter||a.filter(p)))||material;
}
// The supplied Humvee has actual open window frames but no glass geometry.
// Fill only the six openings, using the measured inner frame coordinates
// in the already normalized model (metres). Keep the solid military rear.
function humveePanes(T){
 const vertices=[],indices=[];
 const quad=(a,b,c,d)=>{const i=vertices.length/3;vertices.push(...a,...b,...c,...d);indices.push(i,i+1,i+2,i,i+2,i+3);};
 quad([-.088,1.387,.787],[.750,1.387,.787],[.623,1.779,.737],[-.088,1.779,.737]);
 quad([-1.032,1.387,.787],[-.189,1.387,.787],[-.189,1.779,.737],[-.899,1.779,.737]);
 for(const side of [-1,1]){
  const x=v=>side===1?v:-.277-v;
  for(const [z0,z1] of [[.027,.595],[-.808,-.290]])quad([x(.819),1.305,z0],[x(.819),1.305,z1],[x(.783),1.686,z1],[x(.783),1.686,z0]);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
 const m=new T.Mesh(g,cabinMaterial(T));m.name='Humvee fitted cabin window panes';m.castShadow=m.receiveShadow=true;return m;
}
function garage(T,c){
 c.g.traverse(o=>{if(o.isMesh)o.material=materialFor(T,c.m.id,o.geometry,o.material,o.name);});
 if(c.m.id==='humvee')c.g.children[0].add(humveePanes(T));
 c.g.userData.tintedCabin=true;
}
function lamboGlass(T,o){
 // GLB combines cabin windows and both headlamp covers into one mesh.
 // The headlamp components are under y=69 in the model's raw units.
 const lens=new T.MeshLambertMaterial({name:'Original headlamp glass',color:0x0b0f14,transparent:true,opacity:.7});
 return split(T,o.geometry,lens,(_p,ids,pos)=>ids.every(i=>pos.getY(i)>74))||lens;
}
function mustangCabin(name,materialName){
 return materialName==='front_glass'||(/Backlight|DoorGlass|SideGlass|Windshield/.test(name)&&/glass/i.test(materialName));
}
root.CityTint={cabinMaterial,materialFor,garage,lamboGlass,mustangCabin,humveePanes};
})(typeof window!=='undefined'?window:globalThis);
