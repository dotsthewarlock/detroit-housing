import {save,read,write,check,parse,providerHold,settle,reserve,current,quota} from './store.mjs'
import {key,revision} from './projection.mjs'
import {normalize} from './inventory.mjs'
import {miles,band} from './distance.mjs'
import {match,locate} from './spatial.mjs'
export const mapHash='34eb36a29cf24d4c886c0e9d6840d2f0c09f3da9fa97c8bfcd735db26c563463'
export const query='https://api.rentcast.io/v1/listings/rental/long-term?latitude=42.50&longitude=-83.22&radius=30&price=2500:5000&bedrooms=3:*&bathrooms=2.5:*&status=Active&limit=500&includeTotalCount=true'
export const batchSize=10,pageSize=125
// Compact private comparison rows: id, rent, longitude, latitude, district,
// target, confidence, consecutive misses. The active page precedes history.
export function retain(previous,ids){
 const recent=[],older=[]
 for(const r of previous){
  if(ids.has(r[0]))continue
  const age=r[7]+1
  if(age<=2)recent.push([...r.slice(0,7),age])
  else if(age<=15&&older.length<500)older.push([r[0],r[1],null,null,null,null,null,age])
 }
 return [...recent,...older]
}
export function phases({db,id,slot,clock,request,index,bootstrap}){
 const raw='raw/'+id,dir='derived/v0.5.0/'+id+'/'
 const load=async ref=>parse(await check(db,ref))
 async function baseline(){
  if(bootstrap)return bootstrap()
  const data=await load({key,sha:revision})
  return data.inventory.map(r=>[r.id,r.monthlyUSD,...r.location,
   data.districts[r.district.primary]?.[1]??'Unknown',r.district.target,r.district.status,0])
 }
 return {
  async collect(){
   const now=clock()
   if(!await reserve(db,id,slot,now))return null
   let hold=null
   try{
    const r=await request(query)
    hold=providerHold(r.status)
    if(hold)throw Error("provider hold")
    const body=await r.arrayBuffer()
    const ref=await save(db,raw+'.body',body)
    const meta={id,ref,query,now,total:r.headers.get('x-total-count'),offset:r.headers.get('x-offset'),status:r.status,size:body.byteLength}
    await write(db,raw+'.json',JSON.stringify(meta))
    return meta
   }catch{await settle(db,id,'failed',hold,null,clock());throw Error('collection failed')}
  },
  async extract(meta){
   if(meta.status!==200||meta.size>4194304||!['0',null].includes(meta.offset))throw Error('response rejected')
   const list=await load(meta.ref)
   if(!Array.isArray(list)||!list.length||list.length>500||String(list.length)!==meta.total)throw Error('incomplete')
   // Discard extraneous fields before repeated reads. Keep raw evidence intact.
   const thin=list.map(r=>[r.id,r.price,r.longitude,r.latitude,r.formattedAddress,r.city,r.bedrooms,
    r.bathrooms,r.squareFootage,r.propertyType,r.yearBuilt,r.listedDate,r.lastSeenDate,r.status])
   return save(db,raw+'.thin',thin)
  },
  async prior(){
   const {value,etag}=await read(db,current)
   if(etag&&(value?.now?.map!==mapHash||value.now.schema!==51))throw Error('invalid baseline')
   return {etag,previous:value?.now??null,ref:value?.now?.state??await save(db,raw+'.base',await baseline())}
  },
  async compare({prior,thin}){
   const old=await load(prior.ref)
   if(old.length>2000)throw Error('invalid history')
   const prev=new Map(old.map(r=>[r[0],r])),ids=new Set(),delta=[],points=[]
   const list=await load(thin)
   const active=list.map(([id,rent,x,y,address,,beds,baths,,,,,,status],ordinal)=>{
    if(typeof id!=='string'||!id.trim()||ids.has(id.trim())||typeof address!=='string'||!address.trim()||
     status!=='Active'||![rent,beds,baths].every(Number.isFinite)||rent<2500||rent>5000||beds<3||baths<2.5)throw Error('invalid row')
    id=id.trim()
    ids.add(id)
    const b=prev.get(id)
    delta.push([!b?'New':b[7]?'Returned':null,b&&b[1]!==rent?b[1]:null])
    x=Number.isFinite(x)?x:null;y=Number.isFinite(y)?y:null
    if(b&&b[7]<=2&&x===b[2]&&y===b[3])return [id,rent,x,y,b[4],b[5],b[6],0]
    points.push([ordinal,[x,y]])
    return [id,rent,x,y,null,null,null,0]
   })
   const past=retain(old,ids)
   return {count:points.length,rows:await save(db,raw+'.diff',{active,past,delta,points})}
  },
  async group(diff){
   const {points}=await load(diff.rows),groups=new Map(),batches=[]
   for(const pair of points){
    const key=locate(pair[1])?.[0]??'outside'
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(pair)
   }
   for(const group of groups.values())for(let i=0;i<group.length;i+=batchSize)batches.push(group.slice(i,i+batchSize))
   return {tiles:groups.size,batches:batches.length,points:await save(db,raw+'.points',batches)}
  },
  async spatial({plan,start}){
   const points=(await load(plan.points))[start],manifest=await index()
   const hits=await match(points.map(x=>x[1]),async tile=>new Float32Array(await check(db,{key:'geo/'+mapHash+'/'+tile,sha:manifest.tiles[tile]})))
   return hits.map((d,i)=>[points[i][0],manifest.names[d.primary]??'Unknown',d.target,d.status])
  },
  async merge({diff,hits}){
   const {active,past,delta}=await load(diff.rows)
   for(const group of hits)for(const [i,name,target,status] of group){
    const r=active[i];r[4]=name;r[5]=target;r[6]=status
   }
   if(active.some(r=>!r[6]))throw Error('missing match')
   const state=await save(db,dir+'state',[...active,...past])
   return {state,display:await save(db,raw+'.display',active.map((r,i)=>[r[4],r[5],r[6],...delta[i]])),
    missing:past.some(r=>r[7]<=2)}
  },
  async normalizeRows({thin,display,start}){
   const list=await load(thin),labels=await load(display)
   const rows=list.slice(start,start+pageSize).map((r,i)=>{
    const [id,price,longitude,latitude,formattedAddress,city,bedrooms,bathrooms,squareFootage,propertyType,yearBuilt,listedDate,lastSeenDate,status]=r
    const a=normalize({id,price,longitude,latitude,formattedAddress,city,bedrooms,bathrooms,squareFootage,propertyType,yearBuilt,listedDate,lastSeenDate,status},i,null)
    const [district,target,confidence,change,previous]=labels[start+i]
    const mi=miles(a.location)
    const h={id:a.id,address:a.address,city:a.city,rent:a.monthlyUSD,beds:a.beds,baths:a.baths,sqft:a.sqft,type:a.type,year:a.yearBuilt,listed:a.listed,seen:a.seen,miles:mi,band:band(mi),district,target,confidence}
    if(change)h.change=change
    if(previous!==null){h.previous=previous;h.priceChange=price>previous?'Up':'Down'}
    return h
   })
   return save(db,raw+'.part'+start,rows)
  },
  async missing({state,prior}){
   const ages=new Map((await load(state)).filter(r=>r[7]===1||r[7]===2).map(r=>[r[0],r[7]]))
   const homes=prior.previous?(await load(prior.previous.view)).homes:(await load({key,sha:revision})).inventory.map(r=>{
    const d=r.district,mi=miles(r.location)
    return {id:r.id,address:r.address,city:r.city,rent:r.monthlyUSD,beds:r.beds,baths:r.baths,sqft:r.sqft,type:r.type,year:r.yearBuilt,listed:r.listed,seen:r.seen,miles:mi,band:band(mi),district:index().names[d.primary]??'Unknown',target:d.target,confidence:d.status}
   })
   const rows=homes.filter(h=>ages.has(h.id))
   if(rows.length!==ages.size)throw Error('missing history')
   for(const h of rows){
    delete h.change;delete h.previous;delete h.priceChange
    h.missing=ages.get(h.id)
   }
   return save(db,raw+'.absent',rows)
  },
  async project({parts,now}){
   // Join hash-checked, internally generated nonempty JSON arrays without reparsing.
   const arrays=await Promise.all(parts.map(async ref=>new TextDecoder().decode(await check(db,ref)).slice(1,-1)))
   const body='{"snapshot":"'+new Date(now).toISOString()+'","homes":['+arrays.join(',')+']}'
   return save(db,dir+'view',new TextEncoder().encode(body).buffer)
  },
  async promote({plan,state,view,meta}){
   if((await read(db,quota)).value.busy!==id)throw Error('lost lease')
   await check(db,state);await check(db,view)
   const now={schema:51,id,map:mapHash,state,view,source:meta.ref,at:meta.now}
   await write(db,current,JSON.stringify({now,previous:plan.previous}),plan.etag)
   return {count:Number(meta.total),matched:plan.count,tiles:plan.tiles,bytes:meta.size}
  },
  async close(outcome){await settle(db,id,outcome,null,null,clock());return true}
 }
}
export async function refresh(run){
 const meta=await run('collect')
 if(!meta)return {skipped:true}
 let result
 try{
  const thin=await run('extract',meta),prior=await run('prior')
  const diff=await run('compare',{thin,prior}),plan=await run('group',diff),hits=[]
  for(let start=0;start<plan.batches;start++)hits.push(await run('spatial',{plan,start},start))
  const {state,display,missing}=await run('merge',{diff,hits}),parts=[]
  for(let start=0;start<Number(meta.total);start+=pageSize)parts.push(await run('normalizeRows',{thin,display,start},start))
  if(missing)parts.push(await run('missing',{state,prior}))
  const view=await run('project',{parts,now:meta.now})
  result=await run('promote',{plan:{etag:prior.etag,previous:prior.previous,count:diff.count,tiles:plan.tiles},state,view,meta})
 }catch(e){await run('close','failed');throw e}
 await run('close','ok')
 return result
}
