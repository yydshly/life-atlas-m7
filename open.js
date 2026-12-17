// This directory contains an invitation reader and authenticated encrypted resources only.
(async () => {
 const status = document.querySelector('#status');
 const fragment = location.hash.slice(1);
 window.addEventListener('hashchange',()=>{if(location.hash.slice(1)!==fragment)location.reload()});
 if (!/^[A-Za-z0-9_-]{43}$/.test(fragment)) return;
 if (!globalThis.crypto?.subtle) {
   status.textContent = '请将完整邀请链接复制到新版 Safari、Chrome 或 Edge 中打开。';
   return;
 }
 status.textContent = '正在打开体验内容…';
 const fail = () => {
   status.textContent = '暂时无法打开。请检查网络和完整邀请链接，或用手机的系统浏览器重试。';
   const button = document.querySelector('#welcome button');
   button.hidden = false;
   button.onclick = () => location.reload();
 };
 try {
   const bytes = atob(fragment.replaceAll('-', '+').replaceAll('_', '/') + '=');
   const secret = await crypto.subtle.importKey('raw', Uint8Array.from(bytes, c => c.charCodeAt(0)),
     'AES-GCM', false, ['decrypt']);
   async function unpack(id, name) {
     const controller = new AbortController();
     const timeout = setTimeout(() => controller.abort(), 60000);
     try {
       const response = await fetch(id+'.bin',{credentials:'omit',signal:controller.signal});
       if (!response.ok) throw Error('download');
       const raw = new Uint8Array(await response.arrayBuffer());
       const buffer = await crypto.subtle.decrypt({
         name:'AES-GCM', iv:raw.subarray(0,12), additionalData:new TextEncoder().encode(name)
       }, secret, raw.subarray(12));
       return buffer;
     } finally {clearTimeout(timeout)}
   }
   const app = JSON.parse(new TextDecoder().decode(await unpack('entry','entry')));
   const assets = new Map();
   async function fetchAsset(name) {
     const [id,type,gz]=app.files[name];
     const data = await unpack(id,name);
     const blob = gz ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).blob() : data;
     return URL.createObjectURL(new Blob([blob],{type}));
   }
   function asset(name) {
     if(!assets.has(name))assets.set(name,fetchAsset(name).catch(e=>{assets.delete(name);throw e}));
     return assets.get(name);
   }
   const page = new URLSearchParams(location.search).get('topic');
   const home = !['jump','stride','race'].includes(page);
   const style = document.createElement('style');
   style.textContent = app.css;
   document.head.append(style);
   window.trial = {asset, hash:'', pictures:{}, token:'#'+fragment};
   const script=document.createElement('script');
   script.src=URL.createObjectURL(new Blob([app.js],{type:'text/javascript'}));
   document.body.innerHTML=app.html.replaceAll('INVITE_FRAGMENT',fragment);
   document.title=app.title;
   document.head.append(script);
   if(home){
     asset('plate').then(url=>document.querySelector('.plate').style.backgroundImage='url('+url+')').catch(()=>{});
     if(location.search.includes('topics='))document.getElementById('topics').scrollIntoView();
   }
 } catch {fail()}
})();
