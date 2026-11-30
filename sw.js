const cacheName = 'checkin-calendar-v1';
const assets = ['./index.html', './app.js', './style.css', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets)));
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
    event.respondWith(fetch(event.request).catch(()=>caches.open(cacheName).then(cache=>cache.match('./index.html'))));
  }else if(assets.includes(relative)){
    event.respondWith(caches.open(cacheName).then(cache=>cache.match(relative)).then(response=>response || fetch(event.request)));
  }
});
