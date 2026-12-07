const CACHE="lumina-shell-v1-1";
const REMOTE_ASSET_HOSTS=new Set(["cdn.jsdelivr.net","storage.googleapis.com","tfhub.dev"]);
const CORE=[
  "./","./index.html","./css/styles.css","./js/app.js","./js/camera.js",
  "./js/photo-analysis.js","./js/scene-classifier.js","./js/analysis-history.js",
  "./js/image-editor.js","./js/gallery.js","./manifest.json"
];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(
  caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())
));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET")return;
  const url=new URL(event.request.url);
  if(url.origin===location.origin){
    event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(response=>{
      if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}
      return response;
    })));
    return;
  }
  // Solo se cachean los archivos públicos del runtime y los pesos del modelo. Nunca se
  // interceptan ni se envían las fotografías: la inferencia recibe píxeles locales.
  if(REMOTE_ASSET_HOSTS.has(url.hostname)){
    event.respondWith(caches.open(CACHE).then(async cache=>{
      const cached=await cache.match(event.request);
      if(cached)return cached;
      try{
        const response=await fetch(event.request);
        if(response.ok||response.type==="opaque")cache.put(event.request,response.clone()).catch(()=>{});
        return response;
      }catch(error){if(cached)return cached;throw error;}
    }));
  }
});
