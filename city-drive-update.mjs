/**
 * CITY DRIVE — Internet orqali yangilanish va oflayn rejim.
 * Render Static Site settings:
 * Build Command: node city-drive-update.mjs
 * Publish Directory: city-drive-public
 * Keep the existing Render service URL. No npm packages required.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const root = path.resolve(process.argv[2] || '.');
const out = path.join(root, 'city-drive-public');
const hash = data => createHash('sha256').update(data).digest('hex');
const urlFor = rel => '/' + rel.split('/').map(encodeURIComponent).join('/');
const originalHtml = await fs.readFile(path.join(root, 'index.html'), 'utf8');
if (!/<\/head\s*>/i.test(originalHtml)) throw new Error('index.html: </head> topilmadi');

const GATE_HEAD = '<meta name="city-drive-build" content="__CITY_DRIVE_BUILD__">\n' + String.raw`
<style>
html[data-cd-update-gate] #menu{visibility:hidden!important;pointer-events:none!important}
#cd-update-status{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;padding:max(14px,env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));background:linear-gradient(90deg,#08121bf5,#08121bd9),url('/city/menu-hero.webp') center/cover no-repeat;color:#f8fafc;font-family:system-ui,sans-serif;touch-action:none;overscroll-behavior:none}
#cd-update-status[hidden],#cd-update-status [hidden]{display:none!important}
.cd-update-card{width:min(480px,94vw);max-height:100%;overflow:auto;text-align:center;display:grid;gap:clamp(10px,3vh,20px);justify-items:center;padding:clamp(15px,4.5vh,30px) clamp(18px,4vw,34px);border:1px solid #c9d5e22e;border-radius:15px;background:#101c29ed;box-shadow:0 16px 54px #0007}
.cd-update-logo{font:950 italic clamp(26px,5vw,42px)/1 system-ui,sans-serif;letter-spacing:-.055em;white-space:nowrap}.cd-update-logo b{color:#ffd040}
#cd-update-title{font:800 clamp(19px,4.5vw,27px)/1.14 system-ui;margin:0}
#cd-update-detail{font:500 clamp(13px,2.7vw,16px)/1.44 system-ui;color:#b7c8da;margin:0;max-width:380px}
#cd-update-action{width:100%;border:0;border-radius:8px;background:#ffd040;color:#111820;font:800 16px system-ui;padding:13px 20px;min-height:44px;cursor:pointer;touch-action:manipulation}
#cd-update-alternate{width:100%;border:1px solid #8ba2b85c;border-radius:8px;background:#1e3042;color:#e4edf6;font:700 14px system-ui;padding:10px 14px;min-height:42px;cursor:pointer;touch-action:manipulation}
#cd-update-action:active{transform:scale(.985)}
#cd-update-action:focus-visible{outline:3px solid white;outline-offset:3px}
#cd-update-meter{width:100%;display:flex;align-items:center;gap:10px}
#cd-update-meter progress{flex:1;min-width:0;accent-color:#ffd040;height:10px}
#cd-update-meter strong{color:#ffd040;font:800 15px system-ui;min-width:40px;font-variant-numeric:tabular-nums}
@media(max-height:420px) and (orientation:landscape){.cd-update-card{gap:10px;padding:15px 25px}.cd-update-logo{font-size:27px}#cd-update-title{font-size:20px}#cd-update-detail{font-size:13px}#cd-update-action{min-height:42px;padding:8px 15px}}
</style>
<script>setTimeout(()=>{if(!window.__cdGateStarted)document.documentElement.removeAttribute('data-cd-update-gate')},12000)</script>
`;

const CLIENT = String.raw`
(() => {
  const root = document.documentElement;
  const sw = navigator.serviceWorker;
  const local = document.querySelector('meta[name="city-drive-build"]')?.content || '';
  const ACCEPTED = 'city-drive-accepted-release-v1';
  window.__cdGateStarted = true;
  if (!sw || !local) { root.removeAttribute('data-cd-update-gate'); return; }
  let reg, expected = '', approved = false, busy = false, completed = false;
  let gateOpen = true, known = false, percent = 0, firstInstall = !sw.controller;
  let current = sw.controller, watchTimer, restartTimer, lastError = false, cycle = 0, bypassed = false;
  const seen = new WeakSet();
  const panel = document.createElement('section');
  panel.id = 'cd-update-status';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'cd-update-title');
  panel.innerHTML = '<div class="cd-update-card"><div class="cd-update-logo"><b>CITY</b> DRIVE</div><h1 id="cd-update-title"></h1><p id="cd-update-detail" role="status"></p><div id="cd-update-meter" hidden><progress max="100" value="0" aria-label="Yangilanish yuklanishi"></progress><strong>0%</strong></div><button type="button" id="cd-update-action" hidden></button><button type="button" id="cd-update-alternate" hidden></button></div>';
  document.body.append(panel);
  const title = panel.querySelector('h1'), detail = panel.querySelector('p');
  const meter = panel.querySelector('#cd-update-meter'), bar = meter.querySelector('progress');
  const amount = meter.querySelector('strong'), button = panel.querySelector('#cd-update-action'), alternate = panel.querySelector('#cd-update-alternate');
  const getAccepted = () => { try { return localStorage.getItem(ACCEPTED)||''; } catch (_) { return ''; } };
  function saveAccepted(version) { if (version) try { localStorage.setItem(ACCEPTED, version); } catch (_) {} }
  function draw(heading, description, action, handler, showProgress = false) {
    if(bypassed)return;
    alternate.hidden=true;alternate.onclick=null;
    gateOpen = true;
    root.setAttribute('data-cd-update-gate','');
    panel.hidden = false;
    title.textContent = heading;
    detail.textContent = description;
    meter.hidden = !showProgress;
    bar.value = percent;
    amount.textContent = percent+'%';
    button.hidden = !action;
    button.textContent = action||'';
    button.onclick = handler||null;
  }
  function release() {
    if (known || completed) return;
    clearTimeout(watchTimer);
    gateOpen = false;
    panel.hidden = true;
    root.removeAttribute('data-cd-update-gate');
  }
  // A failed offline download must not prevent playing a complete older
  // version, or the current online version on a first installation.
  function continuePlaying() {
    bypassed=true;cycle++;busy=false;approved=false;known=false;
    clearTimeout(watchTimer);clearTimeout(restartTimer);
    gateOpen=false;panel.hidden=true;root.removeAttribute('data-cd-update-gate');
  }
  function checking() {
    draw('Yangilanish tekshirilmoqda', 'Iltimos, biroz kuting…');
  }
  function progress() {
    draw(firstInstall ? 'O‘yin fayllari yuklanmoqda' : 'Yangilanmoqda',
      'Yuklash tugaguncha ilovani yopmang.', null, null, true);
  }
  function failure(info) {
    if (completed || bypassed || (lastError&&!info?.reason)) return;
    lastError = true; busy = false; approved = false;
    clearTimeout(watchTimer);clearTimeout(restartTimer);
    if (!gateOpen && document.body.classList.contains('play')) return;
    if (!known && sw.controller && !firstInstall) { release(); return; }
    const hasOld=Boolean(sw.controller);
    const reasons={
      storage:'Qurilmada oflayn fayllar uchun joy yetarli emas yoki brauzer saqlashni cheklagan.',
      integrity:'Serverdagi fayl versiyasi tekshiruvdan o‘tmadi.',
      timeout:'Fayl yuklanishi belgilangan vaqtda tugamadi.',
      network:'Fayllardan biri to‘liq yuklanmadi.',
      activation:'Yangilangan o‘yin bilan ulanishga vaqt yetmadi.'
    };
    let why=reasons[info?.reason]||'Yangilanish fayllari to‘liq tayyorlanmadi.';
    if(info?.file)why+=' Fayl: '+String(info.file).split('/').pop().slice(0,70)+'.';
    draw('Yangilanish tugamadi',why+' Yuklangan fayllar imkon qadar saqlanadi. Qayta urinib ko‘ring.',
      'Qayta urinish', () => startCheck(true));
    alternate.hidden=false;
    alternate.textContent=hasOld?'Oldingi versiyada o‘ynash':'Internet orqali o‘ynash';
    alternate.onclick=continuePlaying;
  }
  function finish(version) {
    if(completed||bypassed) return;
    completed=true;known=true;busy=false;percent=100;approved=false;
    clearTimeout(watchTimer);clearTimeout(restartTimer);
    saveAccepted(version);
    draw('Yangilanish muvaffaqiyatli yakunlandi!',
      'Internetni o‘chirib, o‘yinni qayta oching.',
      'Qayta ochish', () => location.reload(), true);
  }
  function tellVersion(worker) {
    return new Promise(resolve => {
      if(!worker || typeof MessageChannel === 'undefined') { resolve(null); return; }
      const channel = new MessageChannel();
      let done = false;
      const end = v => { if(done)return; done=true; clearTimeout(timer);channel.port1.close();resolve(v); };
      const timer = setTimeout(() => end(null),10000);
      channel.port1.onmessage = e => end(e.data?.type==='CD_VERSION' && e.data.ready ? e.data.version : null);
      try { worker.postMessage({type:'CD_GET_VERSION'},[channel.port2]); } catch (_) { end(null); }
    });
  }
  function scheduleWatch() {
    clearTimeout(watchTimer);
    if (!busy || completed || bypassed) return;
    watchTimer=setTimeout(async()=>{
      if (completed||!busy||bypassed) return;
      if (reg?.waiting) { activate(); return; }
      if (reg?.installing) { scheduleWatch(); return; }
      // A deploy edge can still serve the previous worker briefly.
      try { await reg?.update(); } catch (_) {}
      if (reg?.waiting) { activate(); return; }
      if (reg?.installing) { watch(reg.installing); scheduleWatch(); return; }
      failure();
    },20000);
  }
  function activate() {
    if(!approved || !reg?.waiting || completed || bypassed) return;
    busy=true;percent=Math.max(percent,99);progress();
    try { reg.waiting.postMessage({type:'CD_ACTIVATE'}); }
    catch (_) { failure(); return; }
    clearTimeout(watchTimer);
    clearTimeout(restartTimer);
    restartTimer=setTimeout(async()=>{ if(completed||bypassed)return;const v=await tellVersion(sw.controller);if(v&&v!==local&&(!expected||expected===v))finish(v);else failure({reason:"activation"}); },90000);
  }
  async function beginUpdate() {
    if(completed||busy||bypassed)return;
    approved=true;busy=true;lastError=false;progress();
    if(reg?.waiting) {activate();return;}
    if(reg?.installing) {watch(reg.installing);scheduleWatch();return;}
    // The browser may already have activated an update when the old app
    // closed. It still requires a visible acknowledgement before entering.
    const activeVersion=await tellVersion(sw.controller||reg?.active);
    if(completed)return;
    if(activeVersion && (expected?expected===activeVersion:activeVersion===local) && (getAccepted()!==activeVersion||activeVersion!==local)) {
      finish(activeVersion);return;
    }
    try {await reg?.update();}catch(_){failure();return;}
    if(reg?.waiting)activate();
    else if(reg?.installing){watch(reg.installing);scheduleWatch();}
    else scheduleWatch();
  }
  function offer() {
    if(completed||busy||bypassed)return;
    known=true;lastError=false;
    draw('Yangi versiya mavjud', 'O‘yinga kirishdan oldin yangilang.', 'Yangilash',beginUpdate);
  }
  function watch(worker) {
    if(!worker||seen.has(worker))return;
    seen.add(worker);
    const update=()=>{
      if(completed||bypassed)return;
      if(worker.state==='installed') {
        if(!firstInstall) {
          known=true;
          if(approved) setTimeout(activate,100);
          else if(gateOpen||!document.body.classList.contains('play')) offer();
        }
      }else if(worker.state==='redundant'){
        if(approved||firstInstall)failure();
        else if(known&&gateOpen)offer();
      }
    };
    worker.addEventListener('statechange',update);update();
  }
  function handleWorker() {
    if(bypassed)return false;
    if(reg?.installing)watch(reg.installing);
    if(!firstInstall&&(reg?.waiting||reg?.installing)){
      known=true;
      if(approved){if(reg.waiting)activate();else scheduleWatch();}
      else if(gateOpen||!document.body.classList.contains('play'))offer();
      return true;
    }
    return false;
  }
  sw.addEventListener('message',event=>{
    const d=event.data||{};
    if(bypassed)return;
    if(d.version&&expected&&d.version!==expected&&d.version!==local)return;
    if(d.type==='CD_PROGRESS'&&!completed){
      if(!firstInstall&&!reg?.installing&&!reg?.waiting&&!known)return;
      percent=Math.max(percent,Math.max(0,Math.min(100,d.percent|0)));
      if(approved||firstInstall)progress();
    }else if(d.type==='CD_ERROR'&&(approved||firstInstall||lastError))failure(d);
  });
  sw.addEventListener('controllerchange',async()=>{
    const before=current;current=sw.controller;
    if(!current||completed||bypassed)return;
    let newVersion=await tellVersion(current);
    if(!newVersion&&!bypassed)newVersion=await tellVersion(current);
    if(!newVersion){failure({reason:"activation"});return;}
    if(before||newVersion!==local||approved) {
      // Another tab may have activated the release. Still ask before
      // entering, unless the user already accepted it in this browser.
      firstInstall=false;expected=newVersion;
      if(approved||getAccepted()===newVersion)finish(newVersion);
      else {busy=false;offer();}
      return;
    }
    // First-ever installation with no older release.
    firstInstall=false;busy=false;
    saveAccepted(newVersion);known=false;release();
  });
  async function serverVersion() {
    const controller=new AbortController();
    const deadline=setTimeout(()=>controller.abort(),15000);
    try{
      const response=await fetch('/city-drive-release.json?t='+Date.now(),{
        cache:'no-store',credentials:'same-origin',signal:controller.signal
      });
      if(!response.ok)return null;
      const answer=await response.json();
      return /^[a-f0-9]{24}$/.test(answer.version)?answer.version:null;
    }catch(_){return null;}finally{clearTimeout(deadline);}
  }
  async function startCheck(retry=false){
    if(completed||bypassed)return;
    const id=++cycle;
    lastError=false;busy=false;approved=false;percent=0;
    clearTimeout(watchTimer);clearTimeout(restartTimer);
    checking();
    // The version endpoint is never served from the offline cache.
    const latestPromise=serverVersion();
    try{
      if(!reg||retry)reg=await sw.getRegistration('/')||await sw.register('/city-drive-sw.js',{scope:'/',updateViaCache:'none'});
      if(id!==cycle||completed)return;
      if(!reg.__cdWatching){
        reg.__cdWatching=true;
        reg.addEventListener('updatefound',()=>{
          if(completed||bypassed)return;
          if(firstInstall){watch(reg.installing);if(!lastError)progress();}
          else handleWorker();
        });
      }
      const latest=await latestPromise;
      if(id!==cycle||completed)return;
      expected=latest||expected;
      if(firstInstall&&!sw.controller){
        // A hard reload can bypass an existing controller. Don't leave
        // the user stuck waiting for an installation that already finished.
        if(reg.active&&!reg.installing){
          const activeVersion=await tellVersion(reg.active);
          if(activeVersion&&(!latest||activeVersion===latest)){finish(activeVersion);return;}
        }
        busy=true;progress();watch(reg.installing);
        if(!reg.installing&&!reg.active)try{await reg.update();watch(reg.installing);if(!reg.installing&&!reg.active)failure();}catch(_){failure();}
        return;
      }
      if(firstInstall&&sw.controller){
        const activeVersion=await tellVersion(sw.controller);
        if(completed||id!==cycle)return;
        if(activeVersion===local&&(!latest||latest===local)){
          firstInstall=false;saveAccepted(local);known=false;release();return;
        }
        firstInstall=false;
      }
      known=Boolean(latest&&latest!==local)||Boolean(reg.waiting||reg.installing)||getAccepted()!==local;
      // A normal offline launch of an already accepted build is not blocked.
      if(known){
        offer();handleWorker();return;
      }
      release();
    }catch(_){
      const latest=await latestPromise;
      if(id!==cycle||completed)return;
      if(latest&&latest!==local){expected=latest;known=true;}
      if(sw.controller&&!known){release();return;}
      failure();
    }
  }
  const atMenu=()=>!document.body.classList.contains('play');
  window.addEventListener('online',()=>{
    if(!bypassed&&!completed&&!busy&&(gateOpen||atMenu()))startCheck();
  });
  document.addEventListener('visibilitychange',()=>{
    if(bypassed||document.hidden||completed||busy||!atMenu()||!navigator.onLine)return;
    if(!known)startCheck();
  });
  document.addEventListener('pointerdown',()=>{
    try { navigator.storage?.persist?.()?.catch(()=>{}); } catch (_) {}
  },{once:true,passive:true});
  startCheck();
})();
`;

const WORKER = String.raw`
const PREFIX = 'city-drive-offline-v4-';
const CACHE = PREFIX + VERSION;
const META = '/__city_drive_complete_v4__';
const entries = new Map(FILES.map(f => [f.url, f]));
const key = url => new URL(url, self.location.origin).href;
const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2,'0')).join('');
async function tell(type, fields = {}) {
  // A closed or sleeping WebView must never cause the whole install to fail.
  try {
    for (const client of await self.clients.matchAll({type:'window', includeUncontrolled:true})) {
      try {client.postMessage({type,version:VERSION,...fields});} catch (_) {}
    }
  } catch (_) {}
}
function issue(reason,file,cause) {
  const e=new Error(reason+': '+(file||'')+' '+String(cause||''));e.reason=reason;e.file=file;return e;
}
function kind(error) {
  if(error?.reason)return error.reason;
  const msg=String(error?.name||'')+' '+String(error?.message||'');
  return /quota|storage|disk|cache|securityerror/i.test(msg)?'storage':'network';
}
async function validResponse(response,f) {
  if(!response?.ok)return false;
  const bytes=await response.clone().arrayBuffer();
  return bytes.byteLength===f.bytes&&await digest(bytes)===f.sha;
}
async function metadata(cache) {
  try {
    const result = await cache.match(key(META));
    return result ? await result.json() : null;
  } catch (_) { return null; }
}
async function verifiedFetch(f) {
  let error;
  // Keep a finite per-file deadline and retry transient CDN/network failures.
  // The original bytes must still match both the manifest length and SHA-256.
  for(let attempt=0;attempt<5;attempt++){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),60000);
    try{
      const url=new URL(key(f.url));
      if(attempt)url.searchParams.set('cdv',f.sha.slice(0,24)+'-'+attempt);
      const response=await fetch(url.href,{cache:'no-store',credentials:'same-origin',signal:controller.signal});
      if(!response.ok||response.type==='opaque'||(response.url&&new URL(response.url).origin!==self.location.origin))
        throw issue('network',f.url,'HTTP '+response.status);
      if(!await validResponse(response,f))throw issue('integrity',f.url);
      clearTimeout(timer);return response;
    }catch(e){
      error=e?.reason?e:issue(controller.signal.aborted?'timeout':'network',f.url,e);
    }finally{clearTimeout(timer);}
    if(attempt<4)await new Promise(resolve=>setTimeout(resolve,Math.min(6000,750*(2**attempt))));
  }
  console.warn('CITY DRIVE update verification failed:',String(error));
  throw error;
}
self.addEventListener('install', event => event.waitUntil((async () => {
  let cache = await caches.open(CACHE);
  if (await metadata(cache)) {
    const present = await Promise.all(FILES.map(f => cache.match(key(f.url))));
    if (present.every(Boolean)) return;
  }
  // Do not wipe the staging cache on retry. Each entry is checked again
  // against the manifest before it can be reused. The ready marker is
  // written only when every required file is verified.
  await cache.delete(key(META));
  const previous = [];
  for (const name of await caches.keys()) {
    if (!name.startsWith(PREFIX) || name === CACHE) continue;
    const old = await caches.open(name), meta = await metadata(old);
    if (meta?.files) previous.push({cache:old, files:meta.files, createdAt:meta.createdAt});
    else await caches.delete(name); // abandoned, incomplete older releases
  }
  previous.sort((a,b) => b.createdAt-a.createdAt);
  const total = FILES.reduce((n,f) => n+f.bytes, 0);
  let done = 0, pos = 0, error = null, lastPercent = -1;
  async function progress(bytes) {
    done += bytes;
    const percent = total ? Math.min(100, Math.floor(done/total*100)) : 100;
    if (percent !== lastPercent) { lastPercent = percent; await tell('CD_PROGRESS',{percent,version:VERSION}); }
  }
  async function download() {
    while (!error && pos < FILES.length) {
      const f = FILES[pos++];
      try {
        let response=await cache.match(key(f.url));
        if(response){
          if(await validResponse(response,f)){await progress(f.bytes);continue;}
          await cache.delete(key(f.url));response=null;
        }
        for (const prev of previous) {
          if (prev.files[f.url] === f.sha) {
            response = await prev.cache.match(key(f.url));
            if (response?.ok) break;
            response = null;
          }
        }
        if (!response) response = await verifiedFetch(f);
        await cache.put(key(f.url), response);
        await progress(f.bytes);
      } catch (e) { error = e?.reason?e:issue(kind(e),f.url,e); }
    }
  }
  try {
    await progress(0);
    const slow=/^(2g|slow-2g|3g)$/.test(self.navigator.connection?.effectiveType||'');
    await Promise.all(Array.from({length:slow?2:3}, download));
    if (error) throw error;
    await cache.put(key(META), new Response(JSON.stringify({
      version:VERSION, createdAt:Date.now(), files:Object.fromEntries(FILES.map(f => [f.url,f.sha]))
    }),{headers:{'Content-Type':'application/json'}}));
    // Do not call skipWaiting here. First install activates normally;
    // later installations wait for the user to press Yangilash.
  } catch (e) {
    // Preserve verified downloads for a later attempt and keep the previous
    // completed build untouched. Never mark an incomplete release ready.
    try {await cache.delete(key(META));} catch (_) {}
    await tell('CD_ERROR',{reason:kind(e),file:e?.file||''});
    throw e;
  }
})().catch(async e=>{
  await tell('CD_ERROR',{reason:kind(e),file:e?.file||''});
  throw e;
})));
self.addEventListener('message', event => {
  if(event.data?.type==='CD_GET_VERSION'&&event.ports?.[0]){
    event.waitUntil((async()=>{
      let ready=false;
      try {ready=Boolean(await metadata(await caches.open(CACHE)));} catch (_) {}
      event.ports[0].postMessage({type:'CD_VERSION',version:VERSION,ready});
    })());
    return;
  }
  if (event.data?.type === 'CD_ACTIVATE') event.waitUntil((async () => {
    if (await metadata(await caches.open(CACHE))) await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.clients.claim();
  // Keep one previous complete version. Never delete unrelated caches.
  const old = [];
  for (const name of await caches.keys()) {
    if (!name.startsWith(PREFIX) || name === CACHE) continue;
    const meta = await metadata(await caches.open(name));
    if (meta) old.push({name,date:meta.createdAt});
    else await caches.delete(name);
  }
  old.sort((a,b) => b.date-a.date);
  await Promise.all(old.slice(1).map(v => caches.delete(v.name)));
})()));
async function rangeResponse(request, response) {
  const range = request.headers.get('Range');
  if (!range) return response;
  const bytes = await response.arrayBuffer(), max = bytes.byteLength;
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  let start, end;
  if (match && (match[1] || match[2])) {
    if (!match[1]) { start = Math.max(0,max-Number(match[2])); end=max-1; }
    else { start=Number(match[1]); end=match[2]?Math.min(Number(match[2]),max-1):max-1; }
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start<0 || end<start || start>=max)
    return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+max}});
  const headers = new Headers(response.headers);
  headers.delete('Content-Encoding');
  headers.set('Content-Range','bytes '+start+'-'+end+'/'+max);
  headers.set('Content-Length',String(end-start+1));
  headers.set('Accept-Ranges','bytes');
  return new Response(bytes.slice(start,end+1),{status:206,headers});
}
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
  const f = entries.get(pathname);
  // Update service worker and download/ are always network requests.
  if (!f) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    let response = await cache.match(key(f.url));
    if (!response) {
      try {
        response = await verifiedFetch(f);
        await cache.put(key(f.url), response.clone());
      } catch (_) {
        return new Response('O‘yin fayli mavjud emas. Internetga qayta ulaning.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
      }
    }
    return rangeResponse(req, response);
  })());
});
`;

// Only web directories are published. Keep APK delivery pages available
// online, but do NOT download APK parts or test sources into offline storage.
await fs.rm(out, {recursive:true, force:true});
await fs.mkdir(out,{recursive:true});
const files = [];
async function copyFile(rel, offline) {
  const src = path.join(root, rel);
  if (!(await fs.lstat(src)).isFile()) return;
  const dest = path.join(out, rel);
  const bytes = await fs.readFile(src);
  await fs.mkdir(path.dirname(dest),{recursive:true});
  await fs.writeFile(dest, bytes);
  if (offline) files.push({url:urlFor(rel), sha:hash(bytes), bytes:bytes.length});
}
async function walk(rel, offline) {
  const source = path.join(root, rel);
  for (const entry of await fs.readdir(source,{withFileTypes:true})) {
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
    const next = rel + '/' + entry.name;
    if (entry.isDirectory()) await walk(next, offline);
    else if (entry.isFile()) {
      // Explicit allowlist prevents accidentally publishing key stores etc.
      if (!/\.(?:html?|[cm]?js|css|json|webmanifest|png|jpe?g|webp|avif|gif|svg|ico|glb|gltf|bin|pack|wasm|woff2?|ttf|otf|mp3|ogg|wav|m4a|mp4|webm|ktx2|hdr|dds|basis|txt|md|obj|mtl|apk)$/i.test(entry.name)) continue;
      await copyFile(next, offline && !/^test-/i.test(entry.name) && !/\.cjs$/i.test(entry.name));
    }
  }
}
for (const name of (await fs.readdir(root)).sort()) {
  if (/^engine-\d+\.js$/.test(name)) await copyFile(name,true);
}
for (const dir of ['assets','city','download']) {
  try { await walk(dir,dir !== 'download'); }
  catch (e) { if (e.code !== 'ENOENT' || dir !== 'download') throw e; }
}
const clientName = 'city-drive-update-client.js';
const injectedHtml = originalHtml.replace(/<html(?=\s|>)/i,'<html data-cd-update-gate')
  .replace(/<\/head\s*>/i,GATE_HEAD+'\n<script defer src="/'+clientName+'"></script>\n</head>');
async function emit(rel, content) {
  const bytes = Buffer.from(content);
  await fs.writeFile(path.join(out,rel), bytes);
  files.push({url:urlFor(rel),sha:hash(bytes),bytes:bytes.length});
}
await emit('index.html',injectedHtml);
await emit(clientName,CLIENT);
files.sort((a,b) => a.url < b.url ? -1 : a.url > b.url ? 1 : 0);
const version = hash(JSON.stringify(files) + WORKER).slice(0,24);
// The version derives from the template (before its self-reference is filled).
// Cache integrity hashes always cover the final emitted HTML bytes.
const finalHtml = injectedHtml.replace('__CITY_DRIVE_BUILD__',version);
const htmlBytes = Buffer.from(finalHtml);
await fs.writeFile(path.join(out,'index.html'),htmlBytes);
const htmlEntry = files.find(f=>f.url==='/index.html');
Object.assign(htmlEntry,{sha:hash(htmlBytes),bytes:htmlBytes.length});
await fs.writeFile(path.join(out,'city-drive-release.json'),JSON.stringify({
  version,files:files.length,bytes:files.reduce((sum,f)=>sum+f.bytes,0)
})+'\n');
await fs.writeFile(path.join(out,'city-drive-sw.js'), 'const VERSION = '+JSON.stringify(version)+';\nconst FILES = '+JSON.stringify(files)+';\n'+WORKER);
console.log('CITY DRIVE version:', version);
console.log('Offline files:', files.length, '|', (files.reduce((sum,f) => sum+f.bytes,0)/1048576).toFixed(2), 'MiB');
console.log('Publish Directory:', out);
