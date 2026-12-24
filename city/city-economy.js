/* CITY DRIVE: fictional local wallet and daily missions and taxi rewards.
   No real currency, network, passive income, or payments. */
(function(root){
'use strict';
const KEY='city-drive-economy-v1',START=5000,LIMIT=999999999,FREE='Nissan 180MX 1994';
const CAR_PRICES=Object.freeze({
 'Nissan 180MX 1994':0,'Toyota AE86':6000,'Mazda RX-7':8000,'Dodge Charger':9000,'Humvee':11000,
 'Dodge Challenger 2015':13000,'Nissan GT-R':14000,'Ford Mustang Shelby GT500':18000,'Lamborghini Aventador':25000
});
const DAY=86400000,OFFSET=5*3600000;
const dayNumber=(now=Date.now())=>Math.floor((now+OFFSET)/DAY);
const variants={
 drive:[[1000,500],[1500,750],[2000,1000],[800,400],[1200,600],[1800,900],[2500,1250]],
 walk:[[300,250],[450,375],[600,500],[250,210],[400,330],[500,420],[750,625]],
 drift:[[15,750],[20,1000],[25,1250],[12,600],[18,900],[22,1100],[30,1500]]
};
function dailyMissions(day){
 const item=(id,title,unit,offset,desc)=>{
  const list=variants[id],[target,reward]=list[((day+offset)%list.length+list.length)%list.length];
  return Object.freeze({id,title,unit,target,reward,description:desc(target)});
 };
 return Object.freeze([
  item('drive','Shahar sayohati','m',0,n=>'Avtomobilda '+n.toLocaleString('en-US').replace(/,/g,' ')+' metr masofa bosib o‘ting.'),
  item('walk','Piyoda sayr','m',2,n=>'Shahar bo‘ylab piyoda '+n+' metr yuring.'),
  item('drift','Drift ustasi','s',4,n=>'Haqiqiy drift holatida jami '+n+' soniya yuring.')
 ]);
}
let missions=dailyMissions(dayNumber());
const mission=id=>missions.find(m=>m.id===id)||null;
const integer=(v,def=0)=>typeof v==='number'&&Number.isFinite(v)?Math.round(Math.max(0,Math.min(LIMIT,v))):def;
function load(){
 let raw={};try{raw=JSON.parse(root.localStorage?.getItem(KEY)||'{}')||{};}catch(_){}
 const today=dayNumber(),day=Number.isSafeInteger(raw.day)?Math.max(today,Math.min(raw.day,today+366)):today;
 missions=dailyMissions(day);
 const same=raw.day===day,done=same&&Array.isArray(raw.done)?[...new Set(raw.done.filter(id=>!!mission(id)))]:[];
 const active=same&&!done.includes(raw.active)?mission(raw.active):null,progress=typeof raw.progress==='number'&&Number.isFinite(raw.progress)?Math.max(0,raw.progress):0;
 return {balance:integer(raw.balance,START),earned:integer(raw.earned),completed:integer(raw.completed),taxiTrips:integer(raw.taxiTrips),day,done,
  active:active?.id||null,progress:active?Math.min(active.target-.001,progress):0,
  owned:[FREE,...new Set(Array.isArray(raw.owned)?raw.owned.filter(n=>n!==FREE&&Object.prototype.hasOwnProperty.call(CAR_PRICES,n)):[])]};
}
let state=load(),saveTimer=0,refreshTimer=0,rewardTime=0,gameOpen=false,ui=null;
function save(){try{root.localStorage?.setItem(KEY,JSON.stringify(state));}catch(_){}}
function money(value){return '$ '+Math.round(value).toLocaleString('en-US').replace(/,/g,' ');}
function refreshDay(now=Date.now()){
 const next=dayNumber(now);if(next<=state.day)return false;
 state.day=next;state.done=[];state.active=null;state.progress=0;missions=dailyMissions(next);save();render(true);return true;
}
function active(){return mission(state.active);}
function snapshot(){refreshDay();return {...state,owned:state.owned.slice(),done:state.done.slice()};}
function owns(name){return state.owned.includes(name);}
function price(name){return Object.prototype.hasOwnProperty.call(CAR_PRICES,name)?CAR_PRICES[name]:null;}
function buy(name){
 const cost=price(name);
 if(cost===null||owns(name)||state.balance<cost)return false;
 state.balance-=cost;state.owned.push(name);save();render(true);
 root.cityOwnershipChanged?.(name);
 return true;
}
// Charge only after a real repair succeeds: no double payments or negative wallet.
function payRepair(amount,perform){
 if(!Number.isSafeInteger(amount)||amount<=0||amount>300||state.balance<amount||typeof perform!=='function')return false;
 if(perform()!==true)return false;
 state.balance-=amount;save();render(true);return true;
}
function start(id){
 refreshDay();if(!mission(id)||state.active===id||state.done.includes(id))return false;
 state.active=id;state.progress=0;save();render(true);return true;
}
function cancel(){
 if(!state.active)return false;
 state.active=null;state.progress=0;save();render(true);return true;
}
function finish(m){
 // Clear the mission before crediting. Repeated frames cannot pay it twice.
 state.active=null;state.progress=0;state.done.push(m.id);
 state.balance=Math.min(LIMIT,state.balance+m.reward);
 state.earned=Math.min(LIMIT,state.earned+m.reward);
 state.completed=Math.min(LIMIT,state.completed+1);
 rewardTime=4;save();render(true,'Missiya bajarildi! +'+money(m.reward));
}
function track(mode,distance,dt,{walkingInput=false,drifting=false}={}){
 dt=Math.max(0,Math.min(.05,Number(dt)||0));if(!dt||gameOpen)return false;
 if(rewardTime>0){rewardTime=Math.max(0,rewardTime-dt);if(!rewardTime&&ui?.reward)ui.reward.hidden=true;}
 refreshDay();const m=active();if(!m)return false;
 // Use actual displacement, rejecting teleports/respawns and stationary input.
 const metres=Number(distance);
 if(!Number.isFinite(metres)||metres<0||metres>(mode==='car'?100:12)*dt+.15)return false;
 const amount=m.id==='drive'&&mode==='car'?metres:m.id==='walk'&&mode==='walk'&&walkingInput?metres:m.id==='drift'&&mode==='car'&&drifting&&metres>.01?dt:0;
 if(amount<=0)return false;
 state.progress+=amount;
 if(state.progress+1e-6>=m.target){finish(m);return true;}
 saveTimer+=dt;refreshTimer+=dt;
 if(saveTimer>=1){saveTimer=0;save();}
 if(refreshTimer>=.15){refreshTimer=0;render();}
 return false;
}
// Taxi payment is invoked once, only after the job reaches its drop-off state.
function taxiReward(fare){
 if(!Number.isSafeInteger(fare)||fare<1||fare>50)return false;
 state.balance=Math.min(LIMIT,state.balance+fare);state.earned=Math.min(LIMIT,state.earned+fare);state.taxiTrips=Math.min(LIMIT,state.taxiTrips+1);
 rewardTime=4;save();render(true,'Yo‘lovchi yetkazildi! +'+money(fare));return true;
}
function bind(doc){
 if(ui)return ui.menuFields;
 const el=id=>doc.getElementById(id),menuFields=[],boards=[];
 const makeBoard=(container,fields)=>{
  if(!container)return;
  const rows=missions.map(m=>{
   const card=doc.createElement('article');card.className='mission-card';
   const text=doc.createElement('div');text.className='mission-details';
   const title=doc.createElement('h3');title.textContent=m.title;
   const description=doc.createElement('p');description.textContent=m.description;
   const progress=doc.createElement('progress');progress.max=m.target;progress.value=0;progress.setAttribute('aria-label',m.title+' jarayoni');progress.hidden=true;
   const status=doc.createElement('small');status.className='mission-progress';status.hidden=true;
   text.append(title,description,progress,status);
   const action=doc.createElement('div');action.className='mission-action';
   const reward=doc.createElement('strong');reward.className='mission-reward';reward.textContent='+'+money(m.reward);
   const button=doc.createElement('button');button.type='button';button.className='mission-start';
   button.addEventListener('click',()=>{if(state.active===m.id)cancel();else start(m.id);});
   action.append(reward,button);card.append(text,action);container.append(card);fields.push(button);
   return {id:m.id,card,title,description,reward,progress,status,button};
  });
  boards.push(rows);
 };
 makeBoard(el('missionMenuList'),menuFields);
 const gameFields=[];makeBoard(el('missionGameList'),gameFields);
 ui={doc,boards,menuFields,gameFields,gameDialog:el('missionGameDialog'),gameClose:el('missionGameClose'),goShop:el('missionGoShop'),gameButton:el('missionGameOpen'),
  balances:['menuMoney','hudMoney','profileBalance','missionMenuBalance','missionGameBalance','shopBalance'].map(el).filter(Boolean),
  earned:el('profileEarned'),completed:el('profileMissions'),taxiTrips:el('profileTaxiTrips'),dailyLabels:['dailyMenuStatus','dailyGameStatus'].map(el).filter(Boolean),hudText:el('missionHudText'),reward:el('missionReward')};
 const closeGame=()=>{
  if(!gameOpen)return;
  gameOpen=false;doc.body.classList.remove('city-mission-open');ui.gameDialog.hidden=true;root.cityEconomyPaused=false;root.cityMissionResume?.();
  if(doc.body.classList.contains('m'))ui.gameButton.focus?.();
 };
 const openGame=()=>{
  if(gameOpen){closeGame();return;}
  const b=doc.body;
  if(!b.classList.contains('play')||b.classList.contains('mapbig')||b.classList.contains('defeated')||root.cityLoading||root.cityBoardingBusy||root.cityTaxiBoarding)return;
  if(el('policeStatus')&&!el('policeStatus').hidden){root.cityMissionNotice?.('Quvlash tugagach missiyani oching');return;}
  gameOpen=true;doc.body.classList.add('city-mission-open');root.cityEconomyPaused=true;root.cityMissionPause?.();
  ui.gameDialog.hidden=false;refreshDay();render(true);root.cityTaxiRefresh?.();ui.gameClose.focus?.();
 };
 ui.gameButton?.addEventListener('click',openGame);ui.gameClose?.addEventListener('click',closeGame);
 ui.goShop?.addEventListener('click',()=>{save();try{root.sessionStorage?.setItem('city-open-shop','1');}catch(_){}root.location?.reload();});
 ui.gameDialog?.addEventListener('click',e=>{if(e.target===ui.gameDialog)closeGame();});
 doc.addEventListener('keydown',e=>{
  if(gameOpen){
   if(e.code==='Escape'||e.code==='KeyJ'){e.preventDefault();closeGame();}
   else if(e.code==='Tab'){
    const fields=[ui.goShop,ui.gameClose,...ui.gameFields,el('taxiStart')].filter(b=>b&&!b.disabled),i=fields.indexOf(doc.activeElement);
    e.preventDefault();fields[(i+(e.shiftKey?-1:1)+fields.length)%fields.length]?.focus();
   }else if(!['Space','Enter'].includes(e.code)){e.preventDefault();}
   e.stopImmediatePropagation();return;
  }
  if(e.code==='KeyJ'&&!e.repeat&&doc.body.classList.contains('play')){e.preventDefault();e.stopImmediatePropagation();openGame();}
 },true);
 root.addEventListener?.('pagehide',save);doc.addEventListener('visibilitychange',()=>{if(doc.hidden)save();else refreshDay();});
 root.setInterval?.(()=>{refreshDay();renderClock();},1000);
 const quickTaxi=el('taxiGameOpen');quickTaxi?.addEventListener('click',()=>{if(!gameOpen&&doc.body.classList.contains('play')&&!doc.body.classList.contains('mapbig')&&!doc.body.classList.contains('defeated'))root.cityTaxiToggle?.();});
 const taxi=el('taxiStart');if(taxi){taxi.addEventListener('click',()=>{if(root.cityTaxiToggle?.())closeGame();});}
 // Initialize the wallet once even if the player has not chosen a mission.
 save();render(true);return menuFields;
}
function renderClock(){
 if(!ui)return;
 const seconds=Math.max(0,Math.ceil(((state.day+1)*DAY-OFFSET-Date.now())/1000));
 const clock=[Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
 for(const label of ui.dailyLabels)label.textContent='Kunlik: '+state.done.length+'/3 · Yangilanish '+clock+' (Toshkent)';
}
function render(full=false,notice=null){
 if(!ui)return;
 const m=active(),progress=m?Math.min(m.target,Math.floor(state.progress)):0;
 if(full){
  for(const el of ui.balances)el.textContent=money(state.balance);
  if(ui.earned)ui.earned.textContent=money(state.earned);
  if(ui.completed)ui.completed.textContent=String(state.completed);
  if(ui.taxiTrips)ui.taxiTrips.textContent=String(state.taxiTrips);renderClock();
 }
 if(ui.hudText)ui.hudText.textContent=m?progress+'/'+m.target+' '+m.unit:'MISSIYA';
 if(ui.gameButton)ui.gameButton.setAttribute('aria-label',m?m.title+': '+progress+' / '+m.target+' '+m.unit:'Missiyalar');
 for(const rows of ui.boards)for(const row of rows){
  const offer=mission(row.id),done=state.done.includes(row.id),chosen=m?.id===row.id;
  if(!offer)continue;
  if(full){
   row.title.textContent=offer.title;row.description.textContent=offer.description;row.reward.textContent='+'+money(offer.reward);row.progress.max=offer.target;
   row.card.classList.toggle('active',chosen);row.card.classList.toggle('done',done);row.progress.hidden=row.status.hidden=!chosen;
   row.button.disabled=done;row.button.textContent=done?'BAJARILDI':chosen?'Bekor qilish':m?'Almashtirish':'Boshlash';
   row.button.setAttribute('aria-pressed',String(chosen));
  }
  if(chosen){row.progress.value=state.progress;row.status.textContent=progress+' / '+m.target+' '+m.unit;}
 }
 if(notice&&ui.reward){ui.reward.textContent=notice;ui.reward.hidden=false;}
}
root.CityEconomy={get MISSIONS(){refreshDay();return missions;},START,FREE,CAR_PRICES,dayNumber,dailyMissions,refreshDay,active,snapshot,start,cancel,track,taxiReward,save,bind,money,owns,price,buy,payRepair,menuFields:()=>ui?.menuFields||[]};
if(root.document)bind(root.document);
})(typeof window!=='undefined'?window:globalThis);
