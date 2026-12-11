const CACHE='qlog-v4.3.79';
const ASSETS=["./","favicon.png","splash.js","firebase-config.js","icon-512.png","fb-carregar.js","tema.js","teste-carregar.js","index.html","icon-192.png","icon-180.png","zxing/zxing.min.js","nuvem.js","icone.png","fb-firestore.js","manifest.webmanifest","splash.webp","splash0.png","ocr/worker.min.js","ocr/eng.traineddata.gz","ocr/tesseract.min.js","ocr/tesseract-core-simd-lstm.wasm.js","ocr/tesseract-core-lstm.wasm.js","fb-auth.js","marca-txt.png","marca.png","logic.js","app.js","logo.png","fb-app.js","scripts-painel.js","style.css"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(async c=>{for(const u of ASSETS){try{await c.add(u);}catch(x){}}}).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||e.request.url.includes('version.json'))return;
  const u=new URL(e.request.url);
  const path=u.pathname;
  const netFirst=e.request.mode==='navigate'||/\.(html?|js|css)$/i.test(path)||path.endsWith('/')||/\/index\.html?$/i.test(path);
  if(netFirst){
    e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).catch(()=>caches.match('./index.html'))));
});
