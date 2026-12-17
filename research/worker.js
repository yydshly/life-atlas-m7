const scope=self.registration.scope;
const prefix=scope+'files/';
self.oninstall=e=>e.waitUntil(self.skipWaiting());
self.onactivate=e=>e.waitUntil(self.clients.claim());

async function ownerKey(sid){
  const tabs=await self.clients.matchAll({type:'window'});
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(reject,5000);
    for(const tab of tabs){
      const url=tab.url.split(/[?#]/)[0];
      if(url!==scope && url!==scope+'index.html') continue;
      const channel=new MessageChannel();
      channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data)};
      tab.postMessage(sid,[channel.port2]);
    }
  });
}
async function decrypt(key,path,file){
  const response=await fetch(scope+file,{cache:'no-cache',referrerPolicy:'no-referrer'});
  if(!response.ok) throw Error();
  const data=new Uint8Array(await response.arrayBuffer());
  return crypto.subtle.decrypt({name:'AES-GCM',iv:data.subarray(0,12),
    additionalData:new TextEncoder().encode(path)},key,data.subarray(12));
}
let recent;
async function serve(request){
  const [sid,...parts]=new URL(request.url).pathname.slice(new URL(prefix).pathname.length).split('/');
  const path=decodeURIComponent(parts.join('/'));
  const key=await ownerKey(sid);
  if(recent?.sid!==sid){
    const raw=await decrypt(key,'manifest','manifest.bin');
    recent={sid,files:JSON.parse(new TextDecoder().decode(raw))};
  }
  const session=recent;
  if(!Object.hasOwn(session.files,path)) return new Response('没有此文件',{status:404});
  const [file,type]=session.files[path];
  const data=session.file===file ? session.data : await decrypt(key,path,file);
  // Chromium and Safari both issue multiple byte requests when seeking.
  if(type==='video/mp4') Object.assign(session,{file,data});
  const size=data.byteLength;
  const headers={'Content-Type':type,'Referrer-Policy':'no-referrer','Cache-Control':'no-store',
    'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'};
  const range=/^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range'));
  if(range){
    const start=range[1]?Number(range[1]):Math.max(0,size-Number(range[2]));
    const end=range[1]&&range[2]?Math.min(size-1,Number(range[2])):size-1;
    if(start>end) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
    headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
    headers['Content-Length']=end-start+1;
    return new Response(data.slice(start,end+1),{status:206,headers});
  }
  headers['Content-Length']=size;
  return new Response(data,{headers});
}
self.onfetch=e=>{
  if(e.request.url.startsWith(prefix)) e.respondWith(serve(e.request).catch(()=>
    new Response('请用完整的研究版链接重新打开，并保留研究版主页。',{status:403,
      headers:{'Content-Type':'text/plain;charset=utf-8','Cache-Control':'no-store'}})));
};
