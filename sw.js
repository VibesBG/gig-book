// Offline support. The app is saved on the first visit, so it opens at a venue with no internet.
// Pages open at once from the saved copy. The app then asks for the newest page (?gbcheck), which is saved here,
// and offers Update when it changed. Other files: the newest if it comes within 3 s, else the saved copy.
const CACHE='gig-book-v55';
const FILES=['./','welcome.html','manifest.webmanifest','pick-192.png','pick-512.png','pick-180.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(k=>k.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).catch(()=>{}).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&/^(gig-book|chords-sheet|setlists)-/.test(k)).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// only good answers are saved: never an error page or a Wi-Fi login page
const keep=(key,res,font)=>{ if((res.ok&&!res.redirected)||(font&&res.type==='opaque')){ const c=res.clone(); caches.open(CACHE).then(k=>k.put(key,c)); } return res; };
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET') return;
  const u=new URL(r.url), mine=u.origin===location.origin, font=/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  const sdk=u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/');   // the sync code, so it starts offline too
  const pdf=u.hostname==='cdnjs.cloudflare.com'&&u.pathname.startsWith('/ajax/libs/pdf.js/');   // the PDF reader, after the first PDF
  if(!mine&&!font&&!sdk&&!pdf) return;
  if(mine&&u.searchParams.has('gbcheck')){   // the app asking for the newest page: always the network, and saved for next time
    const key=u.origin+u.pathname; e.respondWith(fetch(key,{cache:'no-store'}).then(res=>keep(key,res))); return; }
  if(r.mode==='navigate'){   // opening the app: the saved copy at once
    e.respondWith(caches.match(r,{ignoreSearch:true}).then(hit=>hit||fetch(r).then(res=>keep(u.origin+u.pathname,res)).catch(()=>caches.match('./').then(m=>m||Response.error()))));
    return; }
  e.respondWith(caches.match(r,{ignoreSearch:true}).then(hit=>{
    const net=(mine?fetch(r,{cache:'no-cache'}):fetch(r)).then(res=>keep(r,res,font));
    if(!hit) return net.catch(()=>caches.match('./').then(m=>m||Response.error()));
    return Promise.race([net.then(res=>res.ok?res:hit,()=>hit),new Promise(ok=>setTimeout(()=>ok(hit),3000))]);
  }));
});
