import {WorkflowEntrypoint} from 'cloudflare:workers'
import {refresh,phases,mapHash} from './refresh.mjs'
import {reserve,period,read,quota,current,serve} from './store.mjs'
import {tiles,manifest} from './fixture.mjs'
const start=Date.UTC(2027,0,1)
export default {async fetch(request,env){
 if(new URL(request.url).hostname!=='proof.invalid'||request.method!=='POST')return new Response(null,{status:404})
 const {run,n,op,arg}=await request.json()
 if(!/^proof[a-z0-9]*$/.test(run))throw Error()
 return perform(env,run,n,op,arg)
}}
async function perform(env,run,n,op,arg){
 const prefix='synthetic/v056-'+run+'/',bucket=env.PRIVATE
 const db={get:k=>bucket.get(prefix+k),put:(k,...args)=>bucket.put(prefix+k,...args)}
 const slot=start+n*period
 if(op==='mock'){
  const centers=[[-83.15,42.56],[-83.18,42.61],[-83.12,42.66],[-83.18,42.49],[-83.05,42.45],[-82.92,42.39],[-83.48,42.48],[-83.38,42.42],[-83.34,42.51],[-83.25,42.32],[-83.23,42.56],[-83.29,42.64]]
  const list=Array.from({length:500},(_,i)=>{
   const j=n&&i>=475?i+25:i,[x,y]=centers[(j+(n&&i>=1&&i<=12?1:0))%12]
   return {id:'example-'+j+'-Sample-Avenue-Unit-'+j+'-MI',formattedAddress:j+' Sample Avenue Unit '+j+', MI',city:'Sample',status:'Active',propertyType:['Townhouse','Single Family','Condo'][j%3],price:3000+j%1500-(n&&j%7===0?100:0),bedrooms:3+j%3,bathrooms:2.5+j%2,squareFootage:1450+j,yearBuilt:1980+j%40,listedDate:'2026-12-15T00:00:00.000Z',lastSeenDate:'2026-12-31T00:00:00.000Z',longitude:x+(j%41-20)*.00018,latitude:y+(j%17-8)*.00009,privateField:'x'.repeat(780)}
  })
  await db.put('mock-'+n,JSON.stringify(list))
  return Response.json(true)
 }
 if(op==='seed'){
  for(const [k,v] of Object.entries(tiles).slice(arg,arg+4))await db.put('geo/'+mapHash+'/'+k,Uint8Array.from(atob(v),c=>c.charCodeAt(0)))
  return Response.json(true)
 }
 if(op==='init'){
  const q={schema:56,exclusive:true,external:0,attempts:[{id:'seed',at:start-period}],busy:null,
   failures:0,hold:null,outcome:'ok',lastSlot:start-period,lastAttempt:start-period,safeAfter:start}

  await db.put(quota,JSON.stringify(q))
  const wins=(await Promise.all([0,1,2,3].map(i=>reserve(db,'race-'+i,start,start)))).filter(Boolean).length
  if(wins!==1)throw Error('race')
  await db.put(quota,JSON.stringify(q))
  return Response.json(wins)
 }
 if(op==='inspect'){
  const {body,warning}=await serve(db,'')
  const homes=JSON.parse(new TextDecoder().decode(body)).homes
  const q=(await read(db,quota)).value
  return Response.json({homes:homes.length,warning,charged:q.attempts.filter(a=>a.id!=='seed').length,price:homes[0].priceChange,missing:homes.at(-1).missing,busy:q.busy})
 }
 const api=phases({db,id:'test-'+n,slot,clock:()=>slot,bootstrap:()=>[],index:()=>manifest,request:async()=>{
  const obj=await db.get('mock-'+n)
  return new Response(obj.body,{headers:{'x-total-count':'500'}})
 }})
 return Response.json(await api[op](arg))
}
export class Proof extends WorkflowEntrypoint{
 async run(event,step){
  const execute=n=>(op,arg,i='')=>step.do(n+'-'+op+i,{retries:{limit:0,delay:'1 second'}},async()=>{
   if(event.payload.direct||['init','mock','seed','inspect'].includes(op)||(op==='spatial'?i%3!==event.payload.part:n!==event.payload.part))return (await perform(this.env,event.instanceId,n,op,arg)).json()
   const r=await this.env.SELF.fetch('https://proof.invalid/'+op,{method:'POST',body:JSON.stringify({run:event.instanceId,n,op,arg})})
   if(!r.ok)throw Error(op)
   return r.json()
  })
  for(const i of [0,4,8])await execute(0)('seed',i,i)
  const wins=await execute(0)('init')
  await execute(0)('mock');await execute(1)('mock')
  const cold=await refresh(execute(0)),warm=await refresh(execute(1)),summary=await execute(1)('inspect')
  if(wins!==1||cold.matched!==500||cold.tiles!==12||warm.tiles!==12||warm.matched!==37||summary.homes!==525||summary.charged!==2||summary.price!=='Down'||summary.missing!==1||summary.busy!==null)throw Error('unexpected outcome')
  return {wins,cold,warm,summary}
 }
}
