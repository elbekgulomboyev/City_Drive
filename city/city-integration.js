/* Adapter for City Drive and other Three.js games.
   Usage: const city = await CityIntegration.create({THREE, quality:'auto'});
   scene.add(city.group); city.resolve(player.position,.5); player.position.y=city.heightAt(x,z);
   city.tick(dt,player.position); city.setNight(true); */
(function(root){
'use strict';
let selected=null;
function setupImport(){
  const input=document.getElementById('cityJson');if(!input)return;
  const status=document.getElementById('jsonStatus');
  input.addEventListener('change',async()=>{
    const f=input.files[0];if(!f)return;
    try{
      if(f.size>3*1024*1024)throw Error('JSON 3 MB dan oshmasligi kerak');
      const data=JSON.parse(await f.text());root.CityCollision.validate(data);
      if(data.buildings.length>3000||data.roads.length>1000)throw Error('Xarita juda katta (3000 bino / 1000 yo‘l)');
      selected=data;status.textContent=f.name+' — yuklandi';status.style.color='#a7e6c3';
    }catch(e){selected=null;input.value='';status.textContent='JSON xatosi: '+e.message;status.style.color='#ffc4a3';}
  });
}
async function create({THREE,quality='auto',url='city/city-map.json?v=10.5'}){
  if(!selected||root.CityMultiplayer?.joining())return root.CityGenerator.load(url,THREE,quality);
  const [trees,lamps,signals]=await Promise.all([root.CityTrees.load(THREE),root.CityLamps.load(THREE),root.CitySignals.load(THREE)]);
  return root.CityGenerator.generate(selected,THREE,quality,trees,lamps,signals);
}
root.CityIntegration={create,setupImport};
setupImport();
})(window);
