/* Model-specific retractable headlights. All coordinates are in the normalized
   vehicle's metre-space, with +Z forward. The original separate light meshes
   on the RX-7 and 180MX are retained and hinged; the AE86's actual atlas
   hood triangles become the lids. */
(function(root){
'use strict';
const DURATION=1.55;
const CONFIG={
 rx7:{parts:/^Headlights_[12]$/,lens:/^Headlights_2$/,x:.56,y:.674,z:1.695,angle:.52},
 nissan180:{parts:/^Plane001_[1-4]$/,angle:.64},
 ae86:{angle:.94}
};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>t*t*(3-2*t);
function triangleGeometry(T,source,triangles){
 const attrs=source.attributes,g=new T.BufferGeometry();
 // Copy only the selected vertices: unused opposite-side vertices must not
 // distort a hinge's bounds or the vehicle collision footprint.
 for(const [name,attr] of Object.entries(attrs)){
  const array=new attr.array.constructor(triangles.length*attr.itemSize);
  for(let i=0;i<triangles.length;i++)for(let j=0;j<attr.itemSize;j++)array[i*attr.itemSize+j]=attr.array[triangles[i]*attr.itemSize+j];
  g.setAttribute(name,new T.BufferAttribute(array,attr.itemSize,attr.normalized));
 }
 g.computeBoundingBox();g.computeBoundingSphere();return g;
}
function trianglesBySide(g,sign){
 const p=g.attributes.position,idx=g.index,n=idx?idx.count:p.count,out=[];
 for(let i=0;i<n;i+=3){const ids=[0,1,2].map(k=>idx?idx.getX(i+k):i+k);if(sign*(p.getX(ids[0])+p.getX(ids[1])+p.getX(ids[2]))>0)out.push(...ids)}
 return out;
}
function quad(T,points,material,uv=[.5,.5]){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
 g.setAttribute('uv',new T.Float32BufferAttribute([...uv,...uv,...uv,...uv],2));
 // vertices ordered counterclockwise from above
 g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();g.computeBoundingSphere();
 return new T.Mesh(g,material);
}
function glowMaterial(T,source){
 const m=source.clone();
 // These are headlight lenses only, not the cabin windows.
 if(m.emissive){m.emissive.setHex(0xffefd6);m.emissiveIntensity=0;}
 else return new T.MeshStandardMaterial({color:0xdedede,emissive:0xffefd6,emissiveIntensity:0,metalness:.12,roughness:.28});
 return m;
}
// The Nissan's supplied raised unit lacked a correctly animated closure:
// the fixed red cover remained over the opening and the lens used a shared
// `Windows` material. Build a single hinge around its measured hood recess,
// using the original body paint, complete dark sidewalls and a separate lens.
function attachNissan(T,c,spec){
 const pieces=[];c.g.traverse(o=>{if(o.isMesh&&spec.parts.test(o.name))pieces.push(o)});
 const paintSource=pieces.find(o=>o.name==='Plane001_1')?.material;
 if(!paintSource||pieces.length!==4)throw Error('Nissan original headlight parts missing');
 const paint=paintSource.clone();paint.side=T.DoubleSide;
 const dark=new T.MeshStandardMaterial({name:'Nissan pop-up housing',color:0x222326,roughness:.75,metalness:.08,side:T.DoubleSide});
 const lensMat=new T.MeshStandardMaterial({name:'Nissan pop-up lens',color:0xcad1d5,emissive:0xffefd6,emissiveIntensity:0,roughness:.32,metalness:.04,side:T.DoubleSide});
 const ribMat=new T.MeshStandardMaterial({name:'Nissan headlight glass flutes',color:0x9ca4a8,roughness:.4,metalness:.06,side:T.DoubleSide});
 const state={progress:0,amount:0,hinges:[],lenses:[lensMat],kind:'nissan-integrated'};
 const V=(x,y,z)=>new T.Vector3(x,y,z),axis=V(1,0,0),angle=spec.angle;
 // Four rows follow the actual inner and outer painted edges of the
 // factory recess. The leading chamfer follows the original bumper seam.
 const rows=[
  [[.33085,.72511,1.84466],[.60579,.70554,1.81123]],
  [[.32609,.65351,2.02126],[.5835,.6100,2.02126]],
  [[.32609,.63453,2.07632],[.5756,.5885,2.07632]],
  [[.32609,.57703,2.10898],[.57198,.57703,2.10898]]
 ];
 for(const sign of [-1,1]){
  const pairs=rows.map(pair=>pair.map(([x,y,z])=>V(sign*x,y,z)).sort((a,b)=>a.x-b.x));
  const [rearL,rearR]=pairs[0], [frontL,frontR]=pairs.at(-1);
  const anchor=new T.Group(),pivot=new T.Group(),housing=new T.Group();
  anchor.name='Nissan factory rear headlight hinge';pivot.name='Nissan integrated pop-up headlight';housing.name='Nissan complete dark lamp housing';
  const center=rearL.clone().add(rearR).multiplyScalar(.5);
  anchor.position.copy(center);anchor.quaternion.setFromUnitVectors(axis,rearR.clone().sub(rearL).normalize());c.g.add(anchor);anchor.add(pivot);pivot.add(housing);
  const inv=anchor.quaternion.clone().invert();
  const base=p=>p.clone().sub(center).applyQuaternion(inv),open=p=>base(p).applyAxisAngle(axis,-angle).applyQuaternion(anchor.quaternion).add(center),
    local=p=>base(p).applyAxisAngle(axis,angle);
  const panels=new Map();
  const panel=(pts,mat,parent,convert)=>{
   if(!panels.has(mat))panels.set(mat,{vertices:[],indices:[],parent});
   const b=panels.get(mat),i=b.vertices.length/3;b.vertices.push(...pts.flatMap(p=>convert(p).toArray()));b.indices.push(i,i+1,i+2,i,i+2,i+3);
  };
  for(let j=0;j<pairs.length-1;j++){
   const [a,b]=pairs[j],[d,e]=pairs[j+1];panel([a,d,e,b],paint,pivot,base);
  }
  const [fL,fR]=pairs.at(-1).map(open),rL=open(rearL),rR=open(rearR);
  const left=fL.x,right=fR.x,lr=x=>clamp((x-left)/(right-left),0,1),
    topY=x=>fL.y+(fR.y-fL.y)*lr(x),frontZ=x=>fL.z+(fR.z-fL.z)*lr(x)-.003;
  const bottomY=Math.max(frontL.y,frontR.y)+.018;
  const top=x=>V(x,topY(x)-.003,frontZ(x)),bottom=x=>V(x,bottomY,frontZ(x));
  // Closed skin rotates up around the original rear edge. Both sidewalls
  // join every contour vertex, taper into the hinge, and completely wrap
  // around the lamp, leaving no side-view white triangular holes.
  for(let side=0;side<2;side++){
   const vertices=pairs.map(pair=>open(pair[side])),rear=vertices[0],front=vertices.at(-1);
   const lower=(p,j)=>V(p.x,(rear.y-.025)+(bottomY-(rear.y-.025))*((p.z-rear.z)/(front.z-rear.z||1)),p.z-(j===vertices.length-1?.003:0));
   for(let j=0;j<vertices.length-1;j++)panel([vertices[j],vertices[j+1],lower(vertices[j+1],j+1),lower(vertices[j],j)],dark,housing,local);
  }
  const rearBottomL=rL.clone().add(V(0,-.025,0)),rearBottomR=rR.clone().add(V(0,-.025,0));
  panel([rL,rR,rearBottomR,rearBottomL],dark,housing,local);
  panel([rearBottomL,rearBottomR,bottom(right),bottom(left)],dark,housing,local);
  panel([fL,fR,top(right),top(left)],dark,housing,local);
  // Full-width rectangular lens on front, with integrated frame.
  const l=left+.014,r=right-.014,hi=Math.min(fL.y,fR.y)-.012,lo=bottomY+.012;
  const at=(x,y,d=0)=>V(x,y,frontZ(x)+d);
  panel([top(left),top(right),at(r,hi,.001),at(l,hi,.001)],dark,housing,local);
  panel([at(l,lo,.001),at(r,lo,.001),bottom(right),bottom(left)],dark,housing,local);
  panel([top(left),at(l,hi,.001),at(l,lo,.001),bottom(left)],dark,housing,local);
  panel([at(r,hi,.001),top(right),bottom(right),at(r,lo,.001)],dark,housing,local);
  panel([at(l,lo,.002),at(r,lo,.002),at(r,hi,.002),at(l,hi,.002)],lensMat,housing,local);
  for(let j=1;j<7;j++){
   const y=lo+(hi-lo)*j/7;
   panel([at(l+.002,y-.00055,.003),at(r-.002,y-.00055,.003),at(r-.002,y+.00055,.003),at(l+.002,y+.00055,.003)],ribMat,housing,local);
  }
  for(let j=1;j<11;j++){
   const x=l+(r-l)*j/11;
   panel([at(x-.00045,lo+.002,.003),at(x+.00045,lo+.002,.003),at(x+.00045,hi-.002,.003),at(x-.00045,hi-.002,.003)],ribMat,housing,local);
  }
  for(const [mat,b] of panels){
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.vertices,3));g.setIndex(b.indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
   const m=new T.Mesh(g,mat);m.name=mat===paint?'Nissan moving body-colour headlight lid':mat===dark?'Nissan sealed pop-up side housing':mat===lensMat?'Nissan rectangular headlight lens':'Nissan lens flutes';
   m.castShadow=m.receiveShadow=mat===paint||mat===dark;b.parent.add(m);
  }
  state.hinges.push({pivot,anchor,closed:0,open:-angle,hideClosed:false,housing});
 }
 for(const o of pieces){o.parent.remove(o);o.geometry.dispose();}
 return state;
}
function attachOriginal(T,c,spec){
 const pieces=[];c.g.traverse(o=>{if(o.isMesh&&spec.parts.test(o.name))pieces.push(o)});
 if(!pieces.length)throw Error('Pop-up lamp geometry not found: '+c.m.id);
 const state={progress:0,amount:0,hinges:[],lenses:[],kind:'original'};
 const paint=pieces[0].material;
 for(const sign of [-1,1]){
  const pivot=new T.Group();pivot.name='Pop-up headlight '+(sign<0?'R':'L');pivot.position.set(sign*spec.x,spec.y,spec.z);c.g.add(pivot);
  for(const original of pieces){
   const ids=trianglesBySide(original.geometry,sign);if(!ids.length)continue;
   const geo=triangleGeometry(T,original.geometry,ids);geo.translate(-pivot.position.x,-pivot.position.y,-pivot.position.z);geo.computeBoundingBox();geo.computeBoundingSphere();
   let material=original.material;
   if(spec.lens.test(original.name)){material=glowMaterial(T,material);state.lenses.push(material)}
   const mesh=new T.Mesh(geo,material);mesh.name=original.name+' hinged';mesh.castShadow=mesh.receiveShadow=true;pivot.add(mesh);
  }
  state.hinges.push({pivot,closed:spec.angle,open:0,hideClosed:true});
  if(c.m.id==='rx7'){
   // The original closed Plane013 lids have tiny gaps at their outer edges.
   // A shallow matching panel underneath seals them while retaining the lid.
   const x0=sign<0?-.705:.415,x1=sign<0?-.415:.705;
   const under=quad(T,[[x0,.65,1.695],[x0,.565,1.987],[x1,.565,1.987],[x1,.65,1.695]],paint);
   under.name='RX7 recessed light well';under.receiveShadow=true;c.g.add(under);
  }
 }
 for(const o of pieces){o.parent.remove(o);o.geometry.dispose();}
 // RX-7's original Plane013 is the flush closure surface and is retained.
 return state;
}
// The supplied Toyota already contains eight painted triangles inside each
// factory headlight seam. Select those ORIGINAL surfaces by their exact atlas
// swatch and local bounds, instead of cutting a guessed rectangle in the hood.
function extractToyotaLids(T,mesh){
 const source=mesh.geometry,p=source.attributes.position,uv=source.attributes.uv,idx=source.index;
 const lids=[[],[]],rest=[];
 for(let i=0;i<(idx?idx.count:p.count);i+=3){
  const ids=[0,1,2].map(k=>idx?idx.getX(i+k):i+k);
  const sign=Math.sign(p.getX(ids[0]));
  const isLid=ids.every(j=>{
   const x=sign*p.getX(j),y=p.getY(j),z=p.getZ(j),u=uv.getX(j),v=uv.getY(j);
   return x>.34&&x<.615&&y>.68&&y<.80&&z>1.82&&z<2.03&&u>.170&&u<.172&&v>.061&&v<.064;
  });
  (isLid?lids[sign<0?0:1]:rest).push(...ids);
 }
 if(lids.some(v=>v.length!==24))throw Error('AE86 original headlight cover triangles not found');
 const result=lids.map(ids=>triangleGeometry(T,source,ids));
 mesh.geometry=triangleGeometry(T,source,rest);source.dispose();return result;
}
function boundaryOf(T,g){
 const p=g.attributes.position,verts=new Map(),edges=new Map();
 const key=i=>{const v=new T.Vector3().fromBufferAttribute(p,i),k=v.toArray().map(n=>n.toFixed(5)).join(',');if(!verts.has(k))verts.set(k,v);return k;};
 for(let i=0;i<p.count;i+=3){const k=[key(i),key(i+1),key(i+2)];
  for(let j=0;j<3;j++){const a=k[j],b=k[(j+1)%3],id=[a,b].sort().join('|'),old=edges.get(id);if(old)old.count++;else edges.set(id,{a,b,count:1});}
 }
 const boundary=[...edges.values()].filter(e=>e.count===1).map(e=>[verts.get(e.a),verts.get(e.b)]);
 return {boundary,vertices:[...new Set(boundary.flat())]};
}
function attachToyota(T,c,spec){
 const body=c.g.getObjectByName('Car');if(!body)throw Error('AE86 hood mesh missing');
 const lids=extractToyotaLids(T,body),state={progress:0,amount:0,hinges:[],lenses:[],kind:'original-lid'};
 const dark=new T.MeshStandardMaterial({color:0x27282a,roughness:.76,metalness:.1,side:T.DoubleSide});
 const ribMat=new T.MeshStandardMaterial({color:0xa6aeb1,roughness:.38,metalness:.1,side:T.DoubleSide});
 const angle=spec.angle;
 for(let i=0;i<2;i++){
  const geo=lids[i],outline=boundaryOf(T,geo),v=outline.vertices;
  const byX=(a,b)=>a.x-b.x,rear=v.filter(p=>p.z<1.85).sort(byX),front=v.filter(p=>p.z>2.010).sort(byX);
  if(rear.length!==3||front.length!==3)throw Error('AE86 original seam contour lost');
  const rearL=rear[0],rearR=rear.at(-1),frontL=front[0],frontR=front.at(-1),center=rearL.clone().add(rearR).multiplyScalar(.5);
  // Align the hinge along each model's real slightly skewed rear seam.
  const anchor=new T.Group();anchor.name='Original AE86 rear headlight hinge';
  anchor.position.copy(center);anchor.quaternion.setFromUnitVectors(new T.Vector3(1,0,0),rearR.clone().sub(rearL).normalize());c.g.add(anchor);
  const inverse=anchor.quaternion.clone().invert(),axis=new T.Vector3(1,0,0),pivot=new T.Group();pivot.name='AE86 factory pop-up headlight '+(i?'L':'R');anchor.add(pivot);
  const open=p=>p.clone().sub(center).applyQuaternion(inverse).applyAxisAngle(axis,-angle).applyQuaternion(anchor.quaternion).add(center);
  const local=p=>p.clone().sub(center).applyQuaternion(inverse).applyAxisAngle(axis,angle);
  const toPoint=(x,y,z)=>new T.Vector3(x,y,z);
  const lid=new T.Mesh(geo,body.material);lid.name='Original hood skin';lid.castShadow=lid.receiveShadow=true;
  geo.translate(-center.x,-center.y,-center.z);geo.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(inverse));geo.computeBoundingBox();geo.computeBoundingSphere();pivot.add(lid);
  // Retain the surrounding original black seams, indicators and grille.
  const x0=Math.min(...v.map(p=>p.x)),x1=Math.max(...v.map(p=>p.x)),z0=Math.min(...v.map(p=>p.z)),z1=Math.max(...v.map(p=>p.z));
  const well=quad(T,[[x0,.55,z0],[x0,.55,z1],[x1,.55,z1],[x1,.55,z0]],dark);well.name='Recessed headlight well';c.g.add(well);
  const housing=new T.Group();housing.name='AE86 original-cover integrated housing';pivot.add(housing);
  const fL=open(frontL),fR=open(frontR),rL=open(rearL),rR=open(rearR),left=fL.x,right=fR.x;
  const f=(x)=>clamp((x-left)/(right-left),0,1);
  const fZ=x=>fL.z+(fR.z-fL.z)*f(x)-.0035;
  const fY=x=>fL.y+(fR.y-fL.y)*f(x);
  const bottomY=Math.max(frontL.y,frontR.y)+.008,topY=Math.min(fL.y,fR.y)-.008;
  const topFace=x=>toPoint(x,fY(x)-.004,fZ(x)),bottomFace=x=>toPoint(x,bottomY,fZ(x));
  const batches=new Map();
  function panel(points,mat=dark){
   if(!batches.has(mat))batches.set(mat,{vertices:[],indices:[]});
   const b=batches.get(mat),start=b.vertices.length/3;b.vertices.push(...points.flatMap(p=>local(p).toArray()));
   b.indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  function lower(p){
   const openP=open(p),t=clamp((p.z-(rearL.z+(rearR.z-rearL.z)*f(openP.x)))/((frontL.z+(frontR.z-frontL.z)*f(openP.x))-(rearL.z+(rearR.z-rearL.z)*f(openP.x))),0,1);
   const r=rL.clone().lerp(rR,f(openP.x));r.y-=.012;
   return r.lerp(bottomFace(openP.x),t);
  }
  // Match every real contour edge. The front bezel fills the leading edge;
  // the remaining edges taper into the original seam without a floating box.
  for(const [a,b] of outline.boundary){
   if(a.z>2.010&&b.z>2.010){
    const p=open(a),q=open(b);panel([p,q,topFace(q.x),topFace(p.x)]);continue;
   }
   panel([open(a),open(b),lower(b),lower(a)]);
  }
  panel([rL,rR,bottomFace(right),bottomFace(left)]);
  const l=left+.011,r=right-.011,hi=topY-.007,lo=bottomY+.012;
  const bezel=(x,y,offset=0)=>toPoint(x,y,fZ(x)+offset);
  panel([topFace(left),topFace(right),bezel(r,hi,.001),bezel(l,hi,.001)]);
  panel([bezel(l,lo,.001),bezel(r,lo,.001),bottomFace(right),bottomFace(left)]);
  panel([topFace(left),bezel(l,hi,.001),bezel(l,lo,.001),bottomFace(left)]);
  panel([bezel(r,hi,.001),topFace(right),bottomFace(right),bezel(r,lo,.001)]);
  const lensMat=new T.MeshStandardMaterial({color:0xd4d9da,emissive:0xffefd6,emissiveIntensity:0,roughness:.3,metalness:.04,side:T.DoubleSide});
  panel([bezel(l,lo,.0015),bezel(r,lo,.0015),bezel(r,hi,.0015),bezel(l,hi,.0015)],lensMat);
  for(let j=1;j<7;j++){
   const y=lo+(hi-lo)*j/7;
   panel([bezel(l+.002,y-.00065,.0023),bezel(r-.002,y-.00065,.0023),bezel(r-.002,y+.00065,.0023),bezel(l+.002,y+.00065,.0023)],ribMat);
  }
  // Fine vertical glass prisms, not bars.
  for(let j=1;j<10;j++){
   const x=l+(r-l)*j/10;
   panel([bezel(x-.00045,lo+.002,.0022),bezel(x+.00045,lo+.002,.0022),bezel(x+.00045,hi-.002,.0022),bezel(x-.00045,hi-.002,.0022)],ribMat);
  }
  for(const [mat,b] of batches){
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.vertices,3));g.setIndex(b.indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
   const obj=new T.Mesh(g,mat);obj.name=mat===dark?'AE86 tapered integrated housing':mat===lensMat?'AE86 rectangular glass lens':'Headlight glass flutes';obj.castShadow=obj.receiveShadow=mat===dark;housing.add(obj);
  }
  state.hinges.push({pivot,anchor,closed:0,open:-angle,hideClosed:false,housing});state.lenses.push(lensMat);
 }
 return state;
}
function apply(state){
 const q=smooth(state.progress);state.amount=q;
 for(const h of state.hinges){
  h.pivot.rotation.x=h.closed+(h.open-h.closed)*q;
  h.pivot.visible=!h.hideClosed||state.progress>0;
  if(h.housing){h.housing.visible=state.progress>0;}
 }
 const lit=state.target?clamp((q-.25)/.65,0,1):0;
 for(const m of state.lenses)m.emissiveIntensity=2.3*lit;
 state.beam=lit;
}
function install(T,c){
 const spec=CONFIG[c.m.id];if(!spec||c.popupLights)return c.popupLights||null;
 const state=c.m.id==='ae86'?attachToyota(T,c,spec):c.m.id==='nissan180'?attachNissan(T,c,spec):attachOriginal(T,c,spec);
 c.popupLights=state;state.target=false;apply(state);return state;
}
function update(c,night,dt){
 const state=c.popupLights;if(!state)return;
 state.target=!!night;
 const target=night?1:0,step=Math.max(0,dt)/DURATION;
 state.progress=clamp(state.progress+(target>state.progress?step:target<state.progress?-step:0),0,1);
 // Make large time steps finish cleanly and reversible at any point.
 apply(state);
}
function beam(c){return c.popupLights?c.popupLights.beam:1;}
root.CityPopupLights={install,update,beam,DURATION,CONFIG};
})(typeof window!=='undefined'?window:globalThis);
