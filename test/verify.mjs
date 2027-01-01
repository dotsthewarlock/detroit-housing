import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {phases,refresh,query,mapHash} from '../refresh.mjs'
import {period,reserve,read,quota,current,rollover,serve,hash,bytes,save,parse,settle,check} from '../store.mjs'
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
const start=Date.UTC(2027,0,30,12),end=start+14*period
const q={cycle:'a',start,end,ids:[],external:0,busy:null,exclusive:true}
const seed=(extra={})=>db.put(quota,JSON.stringify({...q,...extra}))
const get=async k=>(await read(db,k)).value
await seed({external:44})
assert.equal((await Promise.all(Array.from({length:16},(_,i)=>reserve(db,'r'+i,start,start)))).filter(Boolean).length,1)
await settle(db,(await get(quota)).busy,'failed')
assert.equal(await reserve(db,'over',start+period,start+period),false)
for(const extra of [{busy:'stuck'},{external:-1},{external:45},{exclusive:false},{ids:['bad']},{end:start+1},{ids:['a','a'],lastSlot:0}]){
 await seed(extra);assert.equal(await reserve(db,'x',start,start),false)
}
await seed()
assert(await reserve(db,'first',start,start+200))
await settle(db,'first','failed')
assert(!await reserve(db,'again',start+period-1,start+period))
assert(await reserve(db,'second',start+period,start+period+100))
await settle(db,'second','ok')
assert(!await reserve(db,'late',end,end))
const next={...q,cycle:'b',start:end,end:end+15*period}
await assert.rejects(rollover(db,'wrong',next,end))
await rollover(db,(await read(db,quota)).etag,next,end)
assert.equal((await get(quota)).lastSlot,start+period)
console.log('PASS race, cap, stale ledger, 48h month boundary, expiry, rollover')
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
const homes=async()=>parse((await serve(db,'')).body).homes
assert.equal((await run([home(1),home(2)])).matched,2)
assert.equal((await homes())[0].change,'New')
const first=await get(current)
for(const args of [[[home(1)],501],[[home(1)],null],[[home(1),home(1)]],[[]],[[{}]],[null],[[home(1)],1,'',429],[[home(1)],1,'bad'],[[home(1)],1,'cas']]){
 await assert.rejects(run(...args))
 assert.deepEqual(await get(current),first)
 assert.equal((await get(quota)).ids.length,calls)
 assert.equal((await get(quota)).busy,null)
 assert((await serve(db,'')).warning)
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
