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

const CLIENT = String.raw`
(() => {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  let reg, timer, lastCheck = 0, changing = false, current = sw.controller;
  const seen = new WeakSet();
  const panel = document.createElement('div');
  panel.id = 'cd-update-status';
  panel.setAttribute('role', 'status');
  panel.setAttribute('aria-live', 'polite');
  panel.style.cssText = 'position:fixed;z-index:2147483646;top:max(7px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);width:max-content;max-width:92vw;display:none;align-items:center;gap:8px;padding:8px 12px;border:1px solid #536678;background:#14202ff5;color:#fff;font:600 12px/1.4 system-ui,sans-serif;border-radius:9px;box-shadow:0 2px 12px #0005;pointer-events:auto';
  const label = document.createElement('span');
  const button = document.createElement('button');
  button.type = 'button';
  button.style.cssText = 'border:0;background:#f5cb40;color:#17212b;padding:8px 12px;border-radius:6px;font:700 12px system-ui;white-space:nowrap;cursor:pointer';
  panel.append(label, button);
  document.body.append(panel);
  function show(message, action, handler, hideAfter = 0) {
    clearTimeout(timer);
    panel.style.display = 'flex';
    label.textContent = message;
    button.hidden = !action;
    button.textContent = action || '';
    button.onclick = handler || null;
    if (hideAfter) timer = setTimeout(() => panel.style.display = 'none', hideAfter);
  }
  const ready = () => show('Oflayn o‘ynashga tayyor', null, null, 4500);
  const retry = () => { lastCheck = 0; if (reg) check(); else location.reload(); };
  function failed() {
    if (sw.controller) show('Yangilanish tugamadi. Eski versiya saqlandi.', 'Qayta urinish', retry, 8500);
    else show('Oflayn fayllar yuklanmadi. Internetni tekshiring.', 'Qayta urinish', retry);
  }
  function offer() {
    if (!reg || !reg.waiting || changing) return false;
    if (!sw.controller) return false;
    show('Yangi versiya yuklandi.', 'Yangilash', () => {
      if (!reg.waiting) return;
      changing = true;
      show('Yangilanmoqda…');
      reg.waiting.postMessage({type:'CD_ACTIVATE'});
      setTimeout(() => {
        if(changing) { changing = false; offer(); }
      }, 12000);
    });
    return true;
  }
  function watch(worker) {
    if (!worker || seen.has(worker)) return;
    seen.add(worker);
    const update = () => {
      if (worker.state === 'installed') {
        if (sw.controller) setTimeout(offer, 100);
        // First launch is ready only after activation/controllerchange.
      } else if (worker.state === 'redundant' && !reg?.waiting && !changing) {
        failed();
      }
    };
    worker.addEventListener('statechange', update);
    update();
  }
  sw.addEventListener('message', event => {
    const d = event.data || {};
    if (d.type === 'CD_PROGRESS' && !changing && !reg?.waiting) {
      show((sw.controller ? 'Yangilanish' : 'Oflayn fayllar') +
        ' yuklanmoqda: ' + Math.min(100, Math.max(0, d.percent | 0)) + '%');
    } else if (d.type === 'CD_ERROR') failed();
  });
  sw.addEventListener('controllerchange', () => {
    const previous = current;
    current = sw.controller;
    if (previous && previous !== current || changing) {
      changing = false;
      // Never mix a new set of scripts/assets with a running old game.
      location.reload();
    } else if (current) ready();
  });
  async function check() {
    if (!reg || changing || !navigator.onLine || Date.now() - lastCheck < 15000) return;
    lastCheck = Date.now();
    if (offer()) return;
    try {
      await reg.update();
      watch(reg.installing);
      offer();
    } catch (_) {
      if (!sw.controller) failed();
    }
  }
  (async () => {
    try {
      reg = await sw.register('/city-drive-sw.js', {scope:'/', updateViaCache:'none'});
      reg.addEventListener('updatefound', () => {
        show(sw.controller ? 'Yangilanish tekshirilmoqda…' : 'Oflayn fayllar tayyorlanmoqda…');
        watch(reg.installing);
      });
      if (reg.installing) {
        show(sw.controller ? 'Yangilanish tayyorlanmoqda…' : 'Oflayn fayllar tayyorlanmoqda…');
        watch(reg.installing);
      } else if (!offer()) {
        if (!sw.controller && reg.active?.state === 'activated') ready();
        else if (!sw.controller) show('Oflayn fayllar tayyorlanmoqda…');
        check();
      }
      window.addEventListener('online', () => { lastCheck = 0; check(); });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
      setInterval(() => { if (!document.hidden) check(); }, 300000);
      // Request durable storage where supported; failure is harmless.
      document.addEventListener('pointerdown', () => {
        try { navigator.storage?.persist?.()?.catch(() => {}); } catch (_) {}
      }, {once:true, passive:true});
    } catch (_) {
      if (!sw.controller) failed();
    }
  })();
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
  for (const client of await self.clients.matchAll({type:'window', includeUncontrolled:true})) {
    client.postMessage({type, ...fields});
  }
}
async function metadata(cache) {
  try {
    const result = await cache.match(key(META));
    return result ? await result.json() : null;
  } catch (_) { return null; }
}
async function verifiedFetch(f) {
  let error;
  // During an automatic deploy, a CDN edge may briefly return an older file.
  // A version-specific query forces a fresh cache key. Never accept content
  // belonging to another release, even when the network is unreliable.
  for(let attempt=0;attempt<4;attempt++){
    try{
      const url=new URL(key(f.url));
      if(attempt)url.searchParams.set('cdv',f.sha.slice(0,24)+(attempt>1?'-'+attempt:''));
      const response=await fetch(url.href,{cache:'no-store',credentials:'same-origin'});
      if(!response.ok||response.redirected||response.type==='opaque')throw new Error('Download: '+f.url+' ('+response.status+')');
      const bytes=await response.clone().arrayBuffer();
      if(bytes.byteLength!==f.bytes||await digest(bytes)!==f.sha)throw new Error('SHA-256: '+f.url);
      return response;
    }catch(e){
      error=e;
      if(attempt<3)await new Promise(resolve=>setTimeout(resolve,400*(2**attempt)));
    }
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
  await caches.delete(CACHE);
  cache = await caches.open(CACHE);
  const previous = [];
  for (const name of await caches.keys()) {
    if (!name.startsWith(PREFIX) || name === CACHE) continue;
    const old = await caches.open(name), meta = await metadata(old);
    if (meta?.files) previous.push({cache:old, files:meta.files, createdAt:meta.createdAt});
  }
  previous.sort((a,b) => b.createdAt-a.createdAt);
  const total = FILES.reduce((n,f) => n+f.bytes, 0);
  let done = 0, pos = 0, error = null, lastPercent = -1;
  async function progress(bytes) {
    done += bytes;
    const percent = total ? Math.min(100, Math.floor(done/total*100)) : 100;
    if (percent !== lastPercent) { lastPercent = percent; await tell('CD_PROGRESS',{percent}); }
  }
  async function download() {
    while (!error && pos < FILES.length) {
      const f = FILES[pos++];
      try {
        let response;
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
      } catch (e) { error = e; }
    }
  }
  try {
    await progress(0);
    await Promise.all(Array.from({length:4}, download));
    if (error) throw error;
    await cache.put(key(META), new Response(JSON.stringify({
      version:VERSION, createdAt:Date.now(), files:Object.fromEntries(FILES.map(f => [f.url,f.sha]))
    }),{headers:{'Content-Type':'application/json'}}));
    // Do not call skipWaiting here. First install activates normally;
    // later installations wait for the user to press Yangilash.
  } catch (e) {
    await caches.delete(CACHE);
    await tell('CD_ERROR');
    throw e;
  }
})()));
self.addEventListener('message', event => {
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
const injectedHtml = originalHtml.replace(/<\/head\s*>/i, '<script defer src="/'+clientName+'"></script>\n</head>');
async function emit(rel, content) {
  const bytes = Buffer.from(content);
  await fs.writeFile(path.join(out,rel), bytes);
  files.push({url:urlFor(rel),sha:hash(bytes),bytes:bytes.length});
}
await emit('index.html',injectedHtml);
await emit(clientName,CLIENT);
files.sort((a,b) => a.url < b.url ? -1 : a.url > b.url ? 1 : 0);
const version = hash(JSON.stringify(files) + WORKER).slice(0,24);
await fs.writeFile(path.join(out,'city-drive-sw.js'), 'const VERSION = '+JSON.stringify(version)+';\nconst FILES = '+JSON.stringify(files)+';\n'+WORKER);
console.log('CITY DRIVE version:', version);
console.log('Offline files:', files.length, '|', (files.reduce((sum,f) => sum+f.bytes,0)/1048576).toFixed(2), 'MiB');
console.log('Publish Directory:', out);
