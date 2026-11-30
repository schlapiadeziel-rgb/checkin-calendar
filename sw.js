// Change this version in the same commit as any change to a cached file.
const cacheName = 'checkin-calendar-v2';
const assets = ['./index.html', './app.js', './style.css', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event=>{
  const requests = assets.map(asset=>new Request(new URL(asset, self.registration.scope), {cache:'reload'}));
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(requests)));
});

self.addEventListener('message', event=>{
  if(event.data?.type==='ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>key.startsWith('checkin-calendar-') && key!==cacheName)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch', event=>{
  if(event.request.method!=='GET') return;
  const url = new URL(event.request.url);
  const scope = new URL(self.registration.scope);
  if(url.origin!==scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const relative = './'+url.pathname.slice(scope.pathname.length);
  if(event.request.mode==='navigate' && (relative==='./' || relative==='./index.html')){
    event.respondWith(caches.open(cacheName).then(cache=>cache.match('./index.html')).then(response=>response || fetch(event.request)));
  }else if(assets.includes(relative)){
    event.respondWith(caches.open(cacheName).then(cache=>cache.match(relative)).then(response=>response || fetch(event.request)));
  }
});
