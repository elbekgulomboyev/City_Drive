/* Shared emissive windows + lamp heads, nearby light pool, no per-lamp shadows. */
(function(root){
  'use strict';
  class CityLighting{
    constructor(scene,THREE,positions,materials,quality='auto'){
      this.scene=scene;this.positions=positions;this.materials=materials;this.night=false;this.timer=0;
      const total=quality==='low'?3:7;this.lights=[];this.budget=total;
      for(let i=0;i<total;i++){
        const l=new THREE.PointLight(0xffd49b,0,27,1.7);l.visible=false;scene.add(l);this.lights.push(l);
      }
    }
    setNight(value){
      this.night=!!value;
      for(const m of this.materials.facades)m.emissiveIntensity=this.night?.75:0;
      for(const lens of this.materials.lenses){
        lens.emissive.set(this.night?0xffbd72:0x000000);
        lens.emissiveIntensity=this.night?2.5:0;
      }
      if(this.materials.glow)this.materials.glow.opacity=this.night?.56:0;
      for(const l of this.lights){l.visible=this.night;l.intensity=this.night?1.65:0;}
      this.timer=1;
    }
    update(dt,p){
      if(!this.night)return;this.timer+=dt;if(this.timer<.25)return;this.timer=0;
      const nearest=this.positions.map(v=>({v,d:(v.x-p.x)**2+(v.z-p.z)**2})).sort((a,b)=>a.d-b.d).slice(0,this.lights.length);
      this.lights.forEach((l,i)=>{const item=nearest[i];l.visible=i<this.budget&&!!item&&item.d<110*110;if(l.visible){l.position.set(item.v.x,item.v.y,item.v.z);l.distance=item.v.type===2?27:18;l.intensity=item.v.type===2?2.7:1.7;}});
    }
    setBudget(n){this.budget=Math.min(this.lights.length,n);this.timer=1;for(let i=this.budget;i<this.lights.length;i++)this.lights[i].visible=false;}
    dispose(){for(const l of this.lights)this.scene.remove(l);}
  }
  root.CityLighting=CityLighting;
})(window);
