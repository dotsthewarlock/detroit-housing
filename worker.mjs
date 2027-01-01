import {serve} from './store.mjs'
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
 'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
 'X-Robots-Tag':'noindex, nofollow, noarchive, nosnippet'}
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
export default {
 async fetch(request,env){
  const deny=status=>new Response(null,{status,headers})
  try{
   const url=new URL(request.url)
   if(url.hostname!=='detroit-housing.dotsthewarlock.workers.dev'||url.protocol!=='https:')return deny(404)
   if(!['GET','HEAD'].includes(request.method))return deny(405)
   if(url.pathname==='/robots.txt')return new Response('User-agent: *\nDisallow: /\n',{headers})
   const match=/^\/([a-f0-9]{48})\/(|app\.js|style\.css|model\.js|inventory)$/.exec(url.pathname)
   if(!match||await hash(new TextEncoder().encode(match[1]))!==env.LINK_HASH)return deny(404)
   if(request.headers.get('sec-fetch-site')==='cross-site'&&match[2])return deny(403)
   if(match[2]==='inventory'){
    const ip=request.headers.get('CF-Connecting-IP')||'unknown'
    if(!(await env.LIMIT.limit({key:ip})).success)return deny(429)
    const {body,warning}=await serve(env.PRIVATE,env.DATA_HASH)
    return new Response(request.method==='HEAD'?null:body,{headers:{...headers,'X-Refresh-State':warning?'delayed':'ok','Content-Type':'application/json; charset=utf-8'}})
   }
   const file=await env.ASSETS.fetch(new URL('/'+match[2],url.origin).href)
   if(file.status!==200)return deny(503)
   const res=new Response(request.method==='HEAD'?null:file.body,file)
   for(const [k,v] of Object.entries(headers))res.headers.set(k,v)
   return res
  }catch{return deny(503)}
 }
}
