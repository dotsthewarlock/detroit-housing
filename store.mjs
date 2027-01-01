export const period=48*3600000, current='derived/v0.5.0/current.json', quota='quota.json'
export const bytes=x=>new TextEncoder().encode(x)
export const hash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',x)),v=>v.toString(16).padStart(2,'0')).join('')
export const parse=x=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(x))
export async function read(db,key){
 const obj=await db.get(key)
 return obj?{etag:obj.etag,value:await obj.json()}:{etag:null,value:null}
}
export async function write(db,key,value,etag=null){
 const obj=await db.put(key,value,{onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:'*'}})
 if(!obj)throw Error('write conflict')
 return obj.etag
}
export async function check(db,{key,sha}){
 const obj=await db.get(key)
 if(!obj)throw Error('missing')
 const body=await obj.arrayBuffer()
 if(!sha||await hash(body)!==sha)throw Error('integrity')
 return body
}
export async function save(db,key,data){
 const body=data instanceof ArrayBuffer?data:bytes(JSON.stringify(data))
 const ref={key,sha:await hash(body)}
 await write(db,key,body)
 return ref
}
const valid=q=>q&&typeof q.cycle==='string'&&q.cycle.length&&q.exclusive===true&&
 Number.isSafeInteger(q.external)&&q.external>=0&&Number.isSafeInteger(q.start)&&Number.isSafeInteger(q.end)&&
 q.start<q.end&&q.end-q.start<=32*86400000&&Array.isArray(q.ids)&&q.ids.every(x=>typeof x==='string'&&x)&&
 q.ids.length===new Set(q.ids).size&&q.busy===null
export async function rollover(db,expected,next,now){
 const {etag,value:q}=await read(db,quota)
 if(!valid(q)||etag!==expected||!valid(next)||next.cycle===q.cycle||next.start<q.end||now<next.start||
 now>=next.end||next.ids.length||!Number.isSafeInteger(q.lastAttempt))throw Error('reconcile cycle')
 return write(db,quota,JSON.stringify({...next,lastAttempt:q.lastAttempt,lastSlot:q.lastSlot,outcome:q.outcome}),etag)
}
export async function reserve(db,id,slot,now){
 const {etag,value:q}=await read(db,quota)
 if(!valid(q)||!Number.isSafeInteger(now)||!Number.isSafeInteger(slot)||slot>now||now-slot>=3600000||
 slot<q.start||now+60000>=q.end||q.external+q.ids.length>=45||q.ids.includes(id)||!/^[a-z0-9-]{1,80}$/.test(id))return false
 const initial=q.ids.length===1&&q.ids[0]==='initial-v010'&&q.cycle==='dec30-2026'
 const last=q.lastSlot??(initial?1798662243698:q.ids.length?NaN:0)
 if(!Number.isSafeInteger(last)||slot-last<period)return false
 q.ids.push(id)
 Object.assign(q,{lastAttempt:now,lastSlot:slot,busy:id,outcome:'pending'})
 try{await write(db,quota,JSON.stringify(q),etag);return true}catch{return false}
}
export async function settle(db,id,outcome){
 const {etag,value:q}=await read(db,quota)
 if(q.busy!==id)throw Error('reservation lost')
 await write(db,quota,JSON.stringify({...q,busy:null,outcome}),etag)
}
export async function serve(db,sha){
 let pointer,warning=false
 try{pointer=(await read(db,current)).value
 const q=(await read(db,quota)).value
 warning=!q||!!q.busy||q.outcome==='failed'||Date.now()>=q.end
 }catch{warning=true}
 for(const ref of [pointer?.now?.view,pointer?.previous?.view,{key:'derived/v0.4.0/'+sha+'.json',sha}]){
  if(!ref)continue
  try{
   if(!/^derived\/v0\.[45]\.0\/(?:[a-z0-9-]+\/view|[a-f0-9]{64}\.json)$/.test(ref.key))throw Error()
   return {body:await check(db,ref),warning}
  }catch{warning=true}
 }
 throw Error('unavailable')
}
