const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'city-economy.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const storage=new Map(),KEY='city-drive-economy-v1';
let clock=Date.parse('2026-12-22T18:59:58Z');const NativeDate=Date;class FakeDate extends NativeDate{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}}
function node(){
 const handlers={},classes=new Set();return {hidden:false,disabled:false,textContent:'',value:'',style:{},children:[],handlers,
 classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),toggle(k,v){if(v)classes.add(k);else classes.delete(k);}},
 append(...c){this.children.push(...c);},setAttribute(k,v){this[k]=v;},getAttribute(k){return this[k];},addEventListener(k,f){handlers[k]=f;},focus(){},dispatchEvent(e){handlers[e.type]?.(e);}};
}
function create(withUI=false){
 const context={Date:FakeDate,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},Event:class{constructor(type){this.type=type}},addEventListener(){}};
 const nodes={},el=id=>nodes[id]??=node();
 if(withUI)Object.assign(context,{document:{hidden:false,body:node(),getElementById:el,createElement:node,addEventListener(){}},webglUnavailable:true});
 context.window=context;vm.createContext(context);vm.runInContext(script,context);return {context,E:context.CityEconomy,el};
}
let {E}=create();
assert.equal(E.snapshot().balance,5000);assert.deepEqual(Array.from(E.snapshot().owned),['Nissan 180MX 1994']);
assert.equal(Object.keys(E.CAR_PRICES).length,9);assert.equal(E.price(E.FREE),0);
for(const n of Object.keys(E.CAR_PRICES))if(n!==E.FREE)assert(E.price(n)>0&&!E.owns(n));
assert(!E.buy('Ford Mustang Shelby GT500'));assert(!E.buy('unknown'));assert(!E.buy(E.FREE));
for(let i=0;i<2500;i++)E.track('car',1,.05,{drifting:true});
assert.equal(E.snapshot().balance,5000,'no passive earnings without an accepted mission');
const [drive,walk,drift]=E.MISSIONS;
assert(E.start('drive'));assert(!E.start('drive'));assert(!E.track('car',150,.05),'teleports rejected');
for(let i=0;i<400;i++)E.track('car',1,.05);
assert.equal(E.snapshot().progress,400);E.save();({E}=create());
assert.equal(E.snapshot().progress,400);assert.equal(E.active().id,'drive');
for(let i=400;i<drive.target;i++)E.track('car',1,.05);
assert.equal(E.snapshot().balance,5000+drive.reward);assert.equal(E.snapshot().completed,1);assert.equal(E.active(),null);
assert(!E.start('drive'),'daily mission cannot restart after completion');
for(let i=0;i<300;i++)E.track('car',1,.05);
assert.equal(E.snapshot().balance,5000+drive.reward,'completion cannot pay twice');
assert(E.start('drift'));for(let i=0;i<330;i++)E.track('car',0,.05,{drifting:true});assert.equal(E.snapshot().progress,0,'stationary drift not counted');
for(let i=0;i<drift.target*20;i++)E.track('car',1,.05,{drifting:true});assert.equal(E.snapshot().balance,5000+drive.reward+drift.reward);
assert(E.start('walk'));for(let i=0;i<180;i++)E.track('walk',.25,.05,{walkingInput:false});assert.equal(E.snapshot().progress,0);
for(let i=0;i<walk.target*4;i++)E.track('walk',.25,.05,{walkingInput:true});assert.equal(E.snapshot().balance,5000+drive.reward+drift.reward+walk.reward);assert.equal(E.snapshot().completed,3);
assert.equal(E.snapshot().done.length,3);
const balance=E.snapshot().balance;assert(!E.taxiReward(51));assert(!E.taxiReward(-3));assert(E.taxiReward(50));assert.equal(E.snapshot().balance,balance+50);
assert(E.buy('Toyota AE86'));assert(E.owns('Toyota AE86'));assert(!E.buy('Toyota AE86'));const remaining=E.snapshot().balance;
({E}=create());assert(E.owns('Toyota AE86'));assert.equal(E.snapshot().balance,remaining);assert.equal(E.snapshot().done.length,3);
assert(!E.start('drive'));const yesterday=E.snapshot().day;clock+=2000;assert(E.refreshDay());assert.equal(E.snapshot().day,yesterday+1);assert.equal(E.snapshot().done.length,0);
assert.notEqual(E.MISSIONS[0].target,drive.target);assert.equal(E.snapshot().balance,remaining);
assert(E.start('drive'));E.track('car',1,.05);assert(E.start('walk'));assert.equal(E.snapshot().progress,0);
assert(E.cancel());assert.equal(E.active(),null);assert.equal(E.snapshot().balance,remaining);
assert(E.start('drive'));E.track('car',1,.05);clock+=86400000;({E}=create());assert.equal(E.active(),null);assert.equal(E.snapshot().progress,0);assert.equal(E.snapshot().day,yesterday+2);
console.log('PASS daily missions rotate at midnight Tashkent; completion lock, persistence, physical movement, taxi cap and ownership retained');
storage.clear();
const {context,E:game,el}=create(true);
const names=['Ford Mustang Shelby GT500','Lamborghini Aventador','Dodge Challenger 2015','Nissan 180MX 1994','Dodge Charger','Humvee','Toyota AE86','Nissan GT-R','Mazda RX-7'];
el('driverCar').options=names.map(value=>({value}));el('driverCar').value=names[0];el('menuPanel').hidden=true;
storage.set('city-drive-starting-car','Ford Mustang Shelby GT500');
vm.runInContext(fs.readFileSync(path.join(__dirname,'city-menu.js'),'utf8'),context);
assert.equal(el('driverCar').value,game.FREE,'existing unowned selection is reset to free car');
const cards=el('garageCars').children,shop=el('shopCars').children;
assert.equal(cards.length,9);assert.equal(shop.length,9);
for(let i=0;i<cards.length;i++)assert.equal(cards[i].disabled,names[i]!==game.FREE);
cards[0].handlers.click();assert.equal(el('driverCar').value,game.FREE);
assert.equal(el('menuMoney').textContent,'$ 5 000');assert.equal(el('missionMenuList').children.length,3);
assert(shop[6].children.at(-1).disabled,'not enough money for AE86');
const expected=game.snapshot().balance;for(const m of game.MISSIONS){game.start(m.id);const count=m.id==='drift'?m.target*20:m.id==='walk'?m.target*4:m.target;for(let i=0;i<count;i++)game.track(m.id==='walk'?'walk':'car',m.id==='walk'?.25:1,.05,{walkingInput:true,drifting:true});}
assert(game.snapshot().balance>=6000);const beforeBuy=game.snapshot().balance;assert(el('missionMenuList').children.every(c=>c.children[1].children[1].disabled));
el('openShop').handlers.click();assert(!shop[6].children.at(-1).disabled);
shop[6].children.at(-1).handlers.click();assert.equal(game.snapshot().balance,beforeBuy-6000);assert.equal(el('driverCar').value,'Toyota AE86');assert(!cards[6].disabled);assert(cards[0].disabled);
assert.equal(el('hudMoney').textContent,game.money(beforeBuy-6000));assert.equal(el('profileBalance').textContent,game.money(beforeBuy-6000));
assert(html.includes('id="missionGameDialog"')&&html.includes('id="missionGameOpen"'));
const eng=fs.readFileSync(path.join(__dirname,'../engine-5.js'),'utf8'),core=fs.readFileSync(path.join(__dirname,'../engine-4.js'),'utf8');
assert(eng.includes('const personalCars=cars.filter(c=>!window.CityEconomy||window.CityEconomy.owns(c.m.n)||c.fromTraffic)'));
assert(core.includes('window.CityEconomy?.track(mode,Math.hypot(P.x-previousX,P.z-previousZ)'));
console.log('PASS free Nissan selected initially, eight locked cars, shop affordability, purchase unlock/selection, synced wallet and game integration');
