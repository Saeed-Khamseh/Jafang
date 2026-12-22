import { RhymeEngine, parseManifest } from './engine/index.ts';
const base = new URL(import.meta.env.BASE_URL,location.origin);
const manifestURL = new URL('dictionary/manifest.json',base).href;
const dictionaryCache = 'jafang-dictionary-v1';
type Loaded = {engine:RhymeEngine; persisted:boolean; cached:boolean};
async function openCache(): Promise<Cache | undefined> {
  try { return await caches.open(dictionaryCache); } catch { return undefined; }
}
async function fromManifest(raw:unknown, cache:Cache|undefined, allowDownload:boolean):Promise<Loaded> {
  const manifest = parseManifest(raw);
  const url = new URL('dictionary/'+manifest.file,base).href;
  // Include checksum in the cache key so a changed artifact cannot overwrite a working version.
  const key = url+'?sha256='+manifest.sha256;
  const hit = await cache?.match(key);
  if (hit) {
    try {
      const engine = await RhymeEngine.fromGzip(new Uint8Array(await hit.arrayBuffer()),manifest);
      let persisted = true;
      try { await cache!.put(manifestURL,new Response(JSON.stringify(raw),{headers:{'Content-Type':'application/json'}})); }
      catch { persisted=false; }
      return {engine,persisted,cached:true};
    } catch { /* Corrupt cached bytes: try network, retain the previous manifest. */ }
  }
  if (!allowDownload) throw new Error('No valid cached dictionary');
  const response = await fetch(url);
  if (!response.ok) throw new Error('Dictionary unavailable');
  const bytes = await response.arrayBuffer();
  const engine = await RhymeEngine.fromGzip(new Uint8Array(bytes),manifest);
  let persisted = false;
  try {
    if (cache) {
      await cache.put(key,new Response(bytes,{headers:{'Content-Type':'application/octet-stream'}}));
      await cache.put(manifestURL,new Response(JSON.stringify(raw),{headers:{'Content-Type':'application/json'}}));
      persisted = true;
      // Only remove obsolete blobs after committing the validated manifest.
      for (const old of await cache.keys()) if(old.url!==key && old.url!==manifestURL) await cache.delete(old);
    }
  } catch { /* Quota/private mode must not prevent online search. */ }
  return {engine,persisted,cached:false};
}
export async function loadDictionary():Promise<Loaded> {
  const cache = await openCache();
  // Network manifest is tiny; if offline, corrupt, or incompatible, use last validated version.
  try {
    const res = await fetch(manifestURL,{cache:'no-cache',signal:AbortSignal.timeout(6000)});
    if (!res.ok) throw new Error('Manifest unavailable');
    return await fromManifest(await res.json(),cache,true);
  } catch (error) {
    const last = await cache?.match(manifestURL);
    if (!last) throw error;
    return fromManifest(await last.json(),cache,false);
  }
}
interface InstallEvent extends Event {prompt:()=>Promise<unknown>; userChoice:Promise<{outcome:string}>}
export function setupPwa(status:HTMLElement, install:HTMLButtonElement) {
  let dictionaryReady=false, shellReady=false;
  function refresh() {
    status.textContent = dictionaryReady && shellReady ? 'آمادهٔ استفادهٔ آفلاین' : '';
    status.classList.toggle('offline-ready',dictionaryReady && shellReady);
  }
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.register(new URL('sw.js',base)).then(()=>navigator.serviceWorker.ready).then(()=>{shellReady=true;refresh();}).catch(()=>{});
  }
  let installEvent:InstallEvent|undefined;
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault(); installEvent=event as InstallEvent;install.hidden=false;
  });
  install.addEventListener('click',async ()=>{
    if(!installEvent)return;
    const event=installEvent;installEvent=undefined;install.hidden=true;
    try {await event.prompt();await event.userChoice;}catch{/* browser controls installation */}
  });
  window.addEventListener('appinstalled',()=>{install.hidden=true;installEvent=undefined;});
  return (persisted:boolean)=>{dictionaryReady=persisted;refresh();};
}
