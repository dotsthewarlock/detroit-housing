import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {phases,refresh,query,mapHash} from '../refresh.mjs'
import {period,reserve,read,quota,current,migrate,recover,schedule,serve,hash,bytes,save,parse,settle,check} from '../store.mjs'
import worker from '../worker.mjs'
import {select,defaults} from '../public/model.js'
const data=new Map()
let serial=0
const db={
 async get(k){
  const rec=data.get(k)
  if(!rec)return null
  return {etag:rec.etag,json:async()=>parse(rec.value),arrayBuffer:async()=>rec.value}
 },
 async put(k,v,{onlyIf:c}={}){
  if(c&&(c.etagMatches?data.get(k)?.etag!==c.etagMatches:data.has(k)))return null
  const value=typeof v==='string'?bytes(v):v
  const etag='e'+(++serial)
  data.set(k,{etag,value})
  return {etag}
 }}
const start=Date.UTC(2027,0,30,12),day=period/2
const q={schema:56,exclusive:true,external:0,attempts:[{id:'seed',at:start-period}],
 lastSlot:start-period,lastAttempt:start-period,safeAfter:start,busy:null,outcome:'ok',failures:0,hold:null}
const put=(k,x)=>db.put(k,JSON.stringify(x))
const seed=(extra={})=>put(quota,{...q,...extra})
const get=async k=>(await read(db,k)).value
const ledger=()=>get(quota)
const id='inventory-'+(start-period)
const legacy={cycle:'sample',start:start-6*day,end:start+20*day,exclusive:true,external:0,
 busy:null,ids:['initial-v010',id],lastSlot:start-period,lastAttempt:start-period+123,outcome:'ok'}
await assert.rejects(migrate(db,'missing',start))
await put(quota,legacy)
const tag=(await read(db,quota)).etag
await assert.rejects(migrate(db,'wrong',start))
await assert.rejects(migrate(db,tag,start))
await put('history/initial-v010.json',{cycle:'sample',captured:start-5*day})
await put('raw/'+id+'.json',{id,now:legacy.lastAttempt,status:200})
await put(current,{now:{id}})
const migrated=await migrate(db,tag,start)
assert.equal(await migrate(db,tag,start),migrated)
const converted=await ledger()
assert.deepEqual(parse(await check(db,converted.backup)),legacy)
assert.deepEqual(converted.attempts.map(a=>a.at),[start-5*day,legacy.lastAttempt])
assert(!await reserve(db,'early',start,start))
assert(await reserve(db,'later',start,start+123))
await settle(db,'later','ok')
assert.equal(await migrate(db,tag,start+124),(await read(db,quota)).etag)
assert.equal((await ledger()).attempts.length,3)
assert.deepEqual(parse(await check(db,converted.backup)),legacy)
for(const patch of [{busy:'x'},{external:1},{exclusive:false},{ids:['unknown',id]},{outcome:'failed'}]){
 await put(quota,{...legacy,...patch})
 await assert.rejects(migrate(db,(await read(db,quota)).etag,start))
}
data.clear()
console.log('PASS idle migration, exact backup, replay, cooldown, ambiguous imports blocked')

const attempts=Array.from({length:44},(_,i)=>({id:'old-'+i,at:start-period-43+i}))
await seed({attempts})
assert.equal((await Promise.all(Array.from({length:16},(_,i)=>reserve(db,'r'+i,start,start)))).filter(Boolean).length,1)
await settle(db,(await ledger()).busy,'failed')
assert.equal((await ledger()).attempts.length,45)
assert(!await reserve(db,'over',start+period,start+period))
const expiry=attempts[0].at+32*day
assert(!await reserve(db,'edge',expiry-1,expiry-1))
assert(await reserve(db,'edge',expiry,expiry))
assert.equal((await ledger()).attempts[0].id,'old-1')
assert.equal((await ledger()).attempts.length,45)
for(const extra of [{busy:'stuck'},{external:-1},{external:1},{exclusive:false},{attempts:[]},
 {attempts:[...q.attempts,...q.attempts]},{safeAfter:0},{lastSlot:0},{attempts:[null]},{failures:3}]){
 await seed(extra);assert(!await reserve(db,'x',start,start))
}
await seed()
assert(!await reserve(db,'late',start,start+3600000))
assert(await reserve(db,'first',start,start+200))
await settle(db,'first','failed',null,null,start+300)
assert(!await reserve(db,'again',start+period,start+period+299))
assert(await reserve(db,'second',start+period,start+period+300))
await settle(db,'second','ok')
assert.equal((await ledger()).failures,0)
console.log('PASS race, cap 44/45, exact 32-day expiry, delayed actual 48h minimum')

const jobs=[]
let status='running'
const flow={create:async x=>jobs.push(x),get:async key=>{
 assert.equal(key,'pending')
 return {status:async()=>({status})}
}}
const tick=t=>schedule({PRIVATE:db,REFRESH:flow},t,t)
await seed()
await tick(start)
assert.deepEqual(jobs,[{id:'inventory-'+start,params:{slot:start}}])
assert(await reserve(db,'pending',start,start))
for(status of ['running','queued','paused','waiting','unknown','other']){
 await tick(start+4*day)
 assert.equal((await ledger()).busy,'pending')
}
await assert.rejects(recover(db,{get:async()=>{throw Error('offline')}},start+day))
assert.equal((await ledger()).busy,'pending')
status='terminated'
await tick(start+day)
assert.equal((await ledger()).hold,'uncertain')
await tick(start+6*day)
assert.equal(jobs.length,1)
for(const [code,reason] of [[200,null],[429,'rate'],[403,'auth']]){
 await seed()
 assert(await reserve(db,'pending',start,start))
 await put('raw/pending.json',{id:'pending',now:start,status:code})
 status='errored'
 const results=await Promise.allSettled([recover(db,flow,start+day),recover(db,flow,start+day)])
 assert.equal(results.filter(x=>x.value===true).length,1)
 assert.equal((await ledger()).failures,1)
 assert.equal((await ledger()).hold,reason)
 assert.equal((await ledger()).attempts.length,2)
}
await seed()
assert(await reserve(db,'pending',start,start))
status='complete'
const stateRef=await save(db,'state',[]),viewRef=await save(db,'view',[])
await put(current,{now:{schema:51,id:'pending',at:start,state:stateRef,view:viewRef}})
const savedRecord=data.get('view')
data.delete('view')
await assert.rejects(tick(start+day))
assert.equal((await ledger()).busy,'pending')
data.set('view',savedRecord)
await tick(start+day)
assert.equal((await ledger()).outcome,'ok')
await tick(start+2*day)
assert.equal(jobs.length,1)
await tick(start+3*day)
assert.equal(jobs.length,2)
console.log('PASS daily eligibility, verified terminal recovery, CAS, uncertain and corrupt state blocked')
data.clear()
await seed()
const index=JSON.parse(readFileSync('geo/index.json'))
assert.equal(await hash(readFileSync('geo/index.json')),mapHash)
await db.put('geo/'+mapHash+'/64-942',readFileSync('geo/64-942'))
const home=(i,price=3000)=>({id:String(i),formattedAddress:i+' Sample',longitude:-83.15,latitude:42.56,price,bedrooms:4,bathrooms:3,status:'Active',private:'hidden'})
let calls=0,n=0
async function run(rows,total=rows?.length,fault='',status=200){
 const slot=start+n++*period
 const api=phases({db,id:'trial-'+n,slot,clock:()=>slot,bootstrap:()=>[],index:()=>index,request:async url=>{
  assert.equal(url,query);calls++
  if(!rows)throw Error('timeout')
  return Response.json(rows,{status,headers:total===null?{}:{'x-total-count':String(total)}})
 }})
 return refresh(async(op,arg)=>{
  if(op==='promote'&&fault==='cas')await db.put(current,JSON.stringify(await get(current)))
  if(op==='promote'&&fault==='bad')data.delete(arg.view.key)
  return api[op](arg)
 })
}
for(const [status,reason] of [[401,'auth'],[402,'billing'],[403,'auth'],[429,'rate']]){
 await seed()
 await assert.rejects(run([],0,'',status))
 assert.equal((await ledger()).hold,reason)
 const before=calls
 assert.deepEqual(await run([home(1)]),{skipped:true})
 assert.equal(calls,before)
}
await seed()
for(const code of [503,500,502])await assert.rejects(run([],0,'',code))
assert.equal((await ledger()).hold,'repeated')
assert.deepEqual(await run([home(1)]),{skipped:true})
assert.equal(await get(current),null)
console.log('PASS auth, billing, rate and consecutive failures suspend further acquisition')
// Fresh synthetic bucket before reusing trial IDs. Keep create-only writes intact.
data.clear()
await db.put('geo/'+mapHash+'/64-942',readFileSync('geo/64-942'))
await seed()
n=calls=0
const homes=async()=>parse((await serve(db,'')).body).homes
assert.equal((await run([home(1),home(2)])).matched,2)
assert.equal((await homes())[0].change,'New')
const first=await get(current)
for(const args of [[[home(1)],501],[[home(1)],null],[[home(1),home(1)]],[[]],[[{}]],[null],[[home(1)],1,'',429],[[home(1)],1,'bad'],[[home(1)],1,'cas']]){
 await assert.rejects(run(...args))
 assert.deepEqual(await get(current),first)
 assert.equal((await ledger()).attempts.length,calls+1)
 assert.equal((await get(quota)).busy,null)
 assert((await serve(db,'')).warning)
 // Independent fault injections simulate a reviewed release of each test hold.
 if((await ledger()).hold)await put(quota,{...await ledger(),failures:1,hold:null})
}
assert.equal((await run([home(1,3200)])).matched,0)
let h=await homes()
assert.equal(h[0].priceChange,'Up');assert.equal(h[0].previous,3000);assert.equal(h[1].missing,1)
assert.equal(select(h,{...defaults,saved:true,max:1},new Set(['2'])).length,1)
assert.equal(select(h,{...defaults,targets:false},new Set()).length,1)
await run([home(1,2600)])
h=await homes()
assert.equal(h[1].missing,2);assert.equal(h[0].priceChange,'Down')
await run([home(1),home(2)])
assert.equal((await homes())[1].change,'Returned')
assert.equal(calls,n)
assert(!JSON.stringify(await homes()).includes('hidden'))
const token='1'.repeat(48)
const env={PRIVATE:db,LINK_HASH:await hash(bytes(token)),LIMIT:{limit:async()=>({success:true})}}
const ask=(s,options)=>worker.fetch(new Request('https://detroit-housing.dotsthewarlock.workers.dev/'+s,options),env)
assert.equal((await ask('inventory')).status,404)
assert.equal((await ask(token+'/refresh',{method:'POST'})).status,405)
assert.equal((await ask(token+'/quota.json')).status,404)
assert.equal((await ask(token+'/inventory',{headers:{'sec-fetch-site':'cross-site'}})).status,403)
assert.equal((await ask(token+'/inventory')).status,200)
const pointer=await get(current)
await db.put(pointer.now.view.key,'tamper')
assert.deepEqual(await homes(),h)
assert((await serve(db,'')).warning)
const old=bytes('{"homes":[]}'),sha=await hash(old)
await db.put('derived/v0.4.0/'+sha+'.json',old)
data.delete(pointer.previous.view.key)
assert.deepEqual((await serve(db,sha)).body,old)
assert.equal((await ask(token+'/inventory')).status,503)
console.log('PASS incomplete, duplicate, malformed, timeout, 429, write loss, stale CAS, change lifecycle, saved, protected delivery, hash rollback')
await seed()
data.clear()
await seed()
n=0
const tileKey='geo/'+mapHash+'/64-942'
await db.put(tileKey,bytes('tampered'))
await assert.rejects(run([home(1)]),/integrity/)
assert.equal(await get(current),null)
await db.put(tileKey,readFileSync('geo/64-942'))
await run([home(1),{...home(2),longitude:null}])
assert.equal((await homes())[1].confidence,'unknown')
for(let i=0;i<3;i++)await run([home(1)])
assert.equal((await homes()).length,1)
await run([home(1),home(2)])
assert.equal((await homes())[1].change,'Returned')
assert.equal((await homes())[1].confidence,(await homes())[0].confidence)
console.log('PASS damaged map, missing coordinates, extended absence, return')
const {retain}=await import('../refresh.mjs')
const full=i=>Array.from({length:500},(_,j)=>[String(i*500+j),3200,-83.15,42.56,'Troy',true,'high',0])
let state=[]
for(let i=0;i<40;i++){
 const live=full(i)
 state=[...live,...retain(state,new Set(live.map(x=>x[0])))]
 assert(state.length<=2000)
}
assert.deepEqual([0,1,2,3].map(age=>state.filter(x=>x[7]===age).length),[500,500,500,500])
assert.equal(state.at(-1)[0],String(37*500-1))
assert.equal(state.at(-1)[2],null)
let sparse=full(0).slice(0,1)
for(let i=1;i<=15;i++)sparse=retain(sparse,new Set())
assert.equal(sparse[0][7],15)
assert.equal(retain(sparse,new Set()).length,0)
assert.equal(retain(sparse,new Set(['0'])).length,0)
data.clear()
n=0
await seed()
await db.put(tileKey,readFileSync('geo/64-942'))
const page=i=>full(i).map(r=>home(r[0]))
const duplicate=page(0)
duplicate[499].id=duplicate[0].id
await assert.rejects(run(duplicate),/invalid row/)
for(let i=0;i<5;i++){
 const result=await run(page(i))
 assert.equal(result.matched,500)
 const shown=await homes()
 assert.equal(shown.length,Math.min(1500,(i+1)*500))
 assert.equal(new Set(shown.map(h=>h.id)).size,shown.length)
 assert.equal((await get((await get(current)).now.state.key)).length,Math.min((i+1)*500,2000))
}
const returned=await run([...page(4).slice(0,499),home(500,2950)])
assert.equal(returned.matched,1)
assert.equal((await homes())[499].change,'Returned')
assert.equal((await homes())[499].previous,3000)
console.log('PASS 40 simulated turnovers, 15-observation expiry, cross-batch duplicate, five 500-row replacements, bounded state and returning rent')
