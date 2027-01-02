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
const windowMs=32*86400000
const stamp=t=>Number.isSafeInteger(t)&&t>0
const identifier=id=>typeof id==='string'&&/^[a-z0-9-]{1,80}$/.test(id)
const reasons=['auth','billing','rate','repeated','uncertain']
export function valid(q){
 if(q?.schema!==56||q.exclusive!==true||q.external!==0||!Array.isArray(q.attempts)||
    !q.attempts.length||q.attempts.length>45||!stamp(q.lastSlot)||!stamp(q.lastAttempt)||
    !Number.isInteger(q.failures)||q.failures<0||q.failures>3||
    !(q.hold===null||reasons.includes(q.hold))||(!q.hold&&q.failures===3))return false
 const ids=new Set()
 let last=0
 for(const a of q.attempts){
  if(!identifier(a?.id)||ids.has(a.id)||!stamp(a.at)||a.at<last)return false
  ids.add(a.id);last=a.at
 }
 if(last!==q.lastAttempt||q.lastSlot>last||!stamp(q.safeAfter)||q.safeAfter<last+period)return false
 if(q.busy!==null)return q.busy===q.attempts.at(-1).id&&q.outcome==='pending'&&!q.hold
 return q.outcome==='ok'?q.failures===0&&!q.hold:q.outcome==='failed'&&q.failures>0
}

// Offline G7 helper. The original bytes are write-once and bound to the reviewed ETag.
export async function migrate(db,expected,now){
 const obj=await db.get(quota)
 if(!obj||!expected||!stamp(now))throw Error('missing migration evidence')
 const raw=await obj.arrayBuffer(),q=parse(raw)
 if(valid(q)&&q.migratedFrom===expected){
  await check(db,q.backup)
  return obj.etag
 }
 if(obj.etag!==expected||q.schema!==undefined||q.busy!==null||q.exclusive!==true||
    q.external!==0||q.outcome!=='ok'||!stamp(q.start)||!stamp(q.end)||q.end-q.start>windowMs||
    !q.cycle||!Array.isArray(q.ids)||q.ids.length!==2||q.ids[0]!=='initial-v010'||
    q.ids[1]!=='inventory-'+q.lastSlot||!stamp(q.lastSlot)||!stamp(q.lastAttempt)||
    q.lastAttempt<q.lastSlot||q.lastAttempt>=q.end||q.lastAttempt>now)throw Error('reconcile legacy ledger')
 const initial=(await read(db,'history/initial-v010.json')).value
 const last=(await read(db,'raw/'+q.ids[1]+'.json')).value
 if(initial?.cycle!==q.cycle||!stamp(initial.captured)||initial.captured<q.start||
    q.lastSlot-initial.captured<period||last?.id!==q.ids[1]||last.now!==q.lastAttempt||
    last.status!==200||(await read(db,current)).value?.now?.id!==last.id)throw Error('unverified timestamps')
 const sha=await hash(raw),backup={key:'history/quota-v055-'+sha+'.json',sha}
 if(!await db.get(backup.key))await write(db,backup.key,raw)
 await check(db,backup)
 const next={schema:56,exclusive:true,external:0,migratedFrom:expected,backup,
  attempts:[{id:q.ids[0],at:initial.captured},{id:last.id,at:last.now}],
  busy:null,hold:null,failures:0,outcome:q.outcome,lastSlot:q.lastSlot,lastAttempt:last.now,
  safeAfter:last.now+period}
 if(!valid(next))throw Error('migration refused')
 return write(db,quota,JSON.stringify(next),expected)
}

function eligible(q,slot,now){
 return valid(q)&&!q.busy&&!q.hold&&stamp(now)&&stamp(slot)&&slot<=now&&now-slot<3600000&&
  slot>q.lastSlot&&now>=q.safeAfter&&q.attempts.filter(a=>a.at>now-windowMs).length<45
}
export async function reserve(db,id,slot,now){
 const {etag,value:q}=await read(db,quota)
 if(!eligible(q,slot,now)||!identifier(id)||q.attempts.some(a=>a.id===id))return false
 q.attempts=q.attempts.filter(a=>a.at>now-windowMs)
 q.attempts.push({id,at:now})
 Object.assign(q,{lastAttempt:now,lastSlot:slot,safeAfter:now+period,busy:id,outcome:'pending'})
 try{await write(db,quota,JSON.stringify(q),etag);return true}catch{return false}
}
export function providerHold(status){
 if(status===429)return 'rate'
 if(status===402)return 'billing'
 if(status===401||status===403)return 'auth'
 return null
}
export async function settle(db,id,outcome,hold=null,expected=null,finished=null){
 const {etag,value:q}=await read(db,quota)
 if(!valid(q)||!id||q.busy!==id||(expected!==null&&etag!==expected))throw Error('reservation lost')
 const failures=outcome==='ok'?0:q.failures+1
 // Bound cooldown by receipt/settlement too, including delays in the reservation write.
 if(finished!==null){
  if(!stamp(finished)||finished<q.lastAttempt)throw Error('invalid clock')
  q.safeAfter=finished+period
 }
 Object.assign(q,{busy:null,outcome,failures,hold:hold||(failures>=3?'repeated':null)})
 if(!valid(q))throw Error('invalid settlement')
 await write(db,quota,JSON.stringify(q),etag)
}

// Only the scheduled handler reconciles a previous owner. Never retry its request.
export async function recover(db,workflow,now){
 const {etag,value:q}=await read(db,quota)
 if(!valid(q)||!q.busy||!stamp(now)||now<q.lastAttempt)return false
 const id=q.busy
 const {status}=await (await workflow.get(id)).status()
 if(!['complete','errored','terminated'].includes(status))return false
 const head=(await read(db,current)).value?.now
 if(head?.id===id){
  if(head.schema!==51||head.at!==q.lastAttempt)return false
  await Promise.all([check(db,head.state),check(db,head.view)])
  await settle(db,id,'ok',null,etag,now)
 }else{
  const meta=(await read(db,'raw/'+id+'.json')).value
  const known=meta?.id===id&&meta.now===q.lastAttempt&&Number.isInteger(meta.status)&&meta.status>=100&&meta.status<=599
  const hold=status==='complete'||!known?'uncertain':providerHold(meta.status)
  await settle(db,id,'failed',hold,etag,now)
 }
 return true
}
export async function schedule(env,slot,now){
 const db=env.PRIVATE,workflow=env.REFRESH
 const q=(await read(db,quota)).value
 if(!valid(q))return
 if(q.busy){await recover(db,workflow,now);return}
 if(eligible(q,slot,now))await workflow.create({id:'inventory-'+slot,params:{slot}})
}
export async function serve(db,sha){
 let pointer,warning=false
 try{pointer=(await read(db,current)).value
 const q=(await read(db,quota)).value
 warning=!valid(q)||!!q.busy||!!q.hold||q.outcome==='failed'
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
